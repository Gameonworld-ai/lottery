const { randomInt } = require('crypto');
const { v4: uuidv4 } = require('uuid');
const GameSession = require('../models/GameSession');
const GameState = require('../models/GameState');
const GameHistory = require('../models/GameHistory');
const NumberPurchase = require('../models/NumberPurchase');
const walletService = require('./walletService');
const sessionTokenService = require('./sessionTokenService');
const config = require('../config');
const settingsService = require('./settingsService');
const axios = require('axios');

// --- Prize: fixed LKR amount, settled in chips (1 chip = 1 USD) -------------
const FALLBACK_LKR_PER_USD = 332;
const RATE_TTL_MS = 6 * 60 * 60 * 1000;
let cachedRate = null;

async function getLkrPerChip(cfg = config.game) {
  if (cfg.lkrPerChipOverride > 0) return cfg.lkrPerChipOverride;
  if (cachedRate && Date.now() - cachedRate.at < RATE_TTL_MS) return cachedRate.rate;
  try {
    const { data } = await axios.get(
      `${config.gameonBackendUrl}/api/open/v1/exchange-rate/latest?currency=USD`,
      { timeout: 5000 }
    );
    const rate = data?.content?.rate;
    if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
      cachedRate = { rate, at: Date.now() };
      return rate;
    }
  } catch (err) {
    console.error('[gameService] exchange rate fetch failed:', err.message);
  }
  return cachedRate?.rate || FALLBACK_LKR_PER_USD;
}

// Prize fields for a new round (spread into the GameState).
// Pool mode: starts at the seed and grows with ticket sales (see recalcPool).
// Fixed mode: a fixed chip override wins over the LKR amount; otherwise LKR
// is converted at the rate.
// `cfg` is a session's effective config (settingsService.effectiveFor).
async function computePrize(cfg = config.game) {
  const prizeLkr = cfg.prizeLkr;
  const rate = await getLkrPerChip(cfg);
  if (cfg.prizeMode === 'pool') {
    const seed = cfg.poolSeedChips;
    return {
      prizeMode: 'pool',
      poolPercent: cfg.poolPercent,
      poolSeed: seed,
      lkrPerChip: rate,
      poolAmount: seed,
      prizeLkr: Math.round(seed * rate),
    };
  }
  if (cfg.prizeChipsOverride > 0) {
    const chips = cfg.prizeChipsOverride;
    return { prizeMode: 'fixed', lkrPerChip: rate, poolAmount: chips, prizeLkr: Math.round(chips * rate) };
  }
  return {
    prizeMode: 'fixed',
    lkrPerChip: rate,
    poolAmount: Math.round((prizeLkr / rate) * 100) / 100,
    prizeLkr,
  };
}

// Recompute a pool-mode round's prize from what is stored in MongoDB, as one
// atomic pipeline update — concurrent purchases can't leave a stale total.
async function recalcPool(stateId) {
  const lkrRate = { $ifNull: ['$lkrPerChip', FALLBACK_LKR_PER_USD] };
  const pool = {
    $round: [
      { $add: ['$poolSeed', { $multiply: ['$ticketRevenue', { $divide: ['$poolPercent', 100] }] }] },
      2,
    ],
  };
  await GameState.updateOne({ _id: stateId, prizeMode: 'pool' }, [
    { $set: { poolAmount: pool } },
    { $set: { prizeLkr: { $round: [{ $multiply: ['$poolAmount', lkrRate] }, 0] } } },
  ]);
  return GameState.findById(stateId);
}

const sessionTimers = new Map();
const tickIntervals = new Map();

// Per-user purchase lock. Serializes purchases for the same user+session so
// nonstop rapid clicking can't race past validation or double-process a bet.
const purchaseLocks = new Map();

function runExclusive(key, task) {
  const prev = purchaseLocks.get(key) || Promise.resolve();
  const run = prev.then(task, task); // run after prev, whether it resolved or rejected
  const tail = run.catch(() => {}); // non-rejecting tail for chaining + cleanup
  purchaseLocks.set(key, tail);
  tail.then(() => {
    if (purchaseLocks.get(key) === tail) purchaseLocks.delete(key);
  });
  return run;
}

function buildJoinLinks(gameSessionUuid, players) {
  return (players || []).map(
    (p) =>
      `${config.frontendUrl}/?uuid=${encodeURIComponent(p.uuid)}&gameSessionUuid=${encodeURIComponent(
        gameSessionUuid
      )}`
  );
}

// Current grid size for a round: starts at NUMBER_COUNT and grows by
// NUMBER_INCREMENT each time every available number has been bought.
// With endWhenSoldOut on the grid never grows: selling it out ends the round.
function getNumberCount(state, cfg = config.game) {
  const { numberCount: base, numberIncrement: step } = cfg;
  const purchased = state?.purchasedNumbers?.length || 0;
  const count =
    cfg.endWhenSoldOut || purchased < base
      ? base
      : base + (Math.floor((purchased - base) / step) + 1) * step;
  // Never hide a sold number if the admin shrinks the grid mid-round.
  const highest = (state?.purchasedNumbers || []).reduce((m, p) => Math.max(m, p.number), -1);
  return Math.max(count, highest + 1);
}

function remainingMsFor(state) {
  if (!state) return null;
  if (state.paused) return Math.max(state.pausedRemainingMs || 0, 0);
  if (!state.deadline) return null;
  return Math.max(new Date(state.deadline).getTime() - Date.now(), 0);
}

function buildTimerPayload(gameSessionUuid, state) {
  const remainingMs = remainingMsFor(state);
  return {
    gameSessionUuid,
    deadline: state.deadline,
    remainingMs,
    remainingSeconds: remainingMs != null ? Math.ceil(remainingMs / 1000) : null,
    paused: Boolean(state.paused),
  };
}

function buildGridState(state, cfg = config.game) {
  const taken = new Map();
  for (const p of state.purchasedNumbers) taken.set(p.number, p);
  const numbers = [];
  const count = getNumberCount(state, cfg);
  for (let n = 0; n < count; n += 1) {
    const purchase = taken.get(n);
    numbers.push({
      number: n,
      price: cfg.numberPrice,
      purchased: Boolean(purchase),
      owner: purchase ? { uuid: purchase.userUuid, name: purchase.userName } : null,
    });
  }
  return numbers;
}

async function createRoundState(gameSessionUuid, io, session = null) {
  const owner = session || (await GameSession.findOne({ gameSessionUuid }));
  const cfg = settingsService.effectiveFor(owner);
  const deadline = new Date(Date.now() + cfg.intervalMs);
  const prize = await computePrize(cfg);
  const state = await GameState.create({
    gameSessionUuid,
    roundId: uuidv4(),
    purchasedNumbers: [],
    deadline,
    sessionStartTime: new Date(),
    ...prize,
    timerStarted: true,
    completed: false,
  });
  if (io) {
    scheduleSessionTimer({ gameSessionUuid, deadline: state.deadline, io });
    startBroadcastTicker({ gameSessionUuid, io });
  }
  return state;
}

function buildPublicState(session, state) {
  const cfg = settingsService.effectiveFor(session);
  return {
    gameSessionUuid: session.gameSessionUuid,
    roomName: session.name,
    gameStateId: state._id,
    roundId: state.roundId,
    deadline: state.deadline,
    sessionStartTime: state.sessionStartTime,
    poolAmount: state.poolAmount,
    prizeLkr: state.prizeLkr ?? cfg.prizeLkr,
    prizeMode: state.prizeMode || 'fixed',
    poolPercent: state.prizeMode === 'pool' ? state.poolPercent : undefined,
    timerStarted: state.timerStarted,
    paused: Boolean(state.paused),
    remainingMs: remainingMsFor(state),
    purchasesEnabled: cfg.purchasesEnabled && !state.purchasesLocked,
    maxNumbersPerUser: cfg.maxNumbersPerUser,
    announcement: settingsService.getAnnouncement(),
    numbers: buildGridState(state, cfg),
    players: session.players,
    intervalMs: cfg.intervalMs,
    numberPrice: cfg.numberPrice,
    numberCount: getNumberCount(state, cfg),
    numberIncrement: cfg.numberIncrement,
    oneNumberPerUser: cfg.oneNumberPerUser,
  };
}

function normalizePlayers(players = []) {
  return players
    .filter((p) => p && p.uuid)
    .map((p) => ({
      name: p.name || 'Player',
      uuid: p.uuid,
      profileImage: p.profileImage || '',
      ready: p.ready === true || p.ready === 'true',
    }));
}

async function createRoomV2({ room, players = [], io }) {
  const incomingPlayers = normalizePlayers(players);

  // Idempotent on gameSessionUuid: if the session already exists, merge any
  // new players into it. Same session ID = same room, so repeated calls with
  // additional players just add seats.
  const existing = await GameSession.findOne({ gameSessionUuid: room.gameSessionUuid });
  if (existing) {
    let added = false;
    for (const p of incomingPlayers) {
      if (!existing.players.find((existingPlayer) => existingPlayer.uuid === p.uuid)) {
        existing.players.push(p);
        added = true;
      }
    }
    if (added) await existing.save();

    let state = await GameState.findOne({
      gameSessionUuid: existing.gameSessionUuid,
      completed: false,
    }).sort({ createdAt: -1 });
    if (!state) {
      state = await createRoundState(existing.gameSessionUuid, io, existing);
      existing.gameStateId = state._id;
      await existing.save();
    } else if (!state.timerStarted && io) {
      const deadline = new Date(Date.now() + settingsService.effectiveFor(existing).intervalMs);
      state = await GameState.findByIdAndUpdate(
        state._id,
        { $set: { timerStarted: true, deadline, sessionStartTime: new Date() } },
        { new: true }
      );
      scheduleSessionTimer({ gameSessionUuid: existing.gameSessionUuid, deadline, io });
      startBroadcastTicker({ gameSessionUuid: existing.gameSessionUuid, io });
    }

    return {
      gameSessionUuid: existing.gameSessionUuid,
      gameStateId: state._id.toString(),
      name: existing.name,
      createDate: existing.createDate,
      links: buildJoinLinks(existing.gameSessionUuid, incomingPlayers),
      session: existing,
      state,
      merged: true,
    };
  }

  const session = await GameSession.create({
    gameSessionUuid: room.gameSessionUuid,
    name: room.name,
    players: incomingPlayers,
    status: 'active',
  });

  const state = await createRoundState(session.gameSessionUuid, io, session);

  session.gameStateId = state._id;
  await session.save();

  return {
    gameSessionUuid: session.gameSessionUuid,
    gameStateId: state._id.toString(),
    name: session.name,
    createDate: session.createDate,
    links: buildJoinLinks(session.gameSessionUuid, incomingPlayers),
    session,
    state,
    merged: false,
  };
}

async function getLatestActiveState() {
  const state = await GameState.findOne({ completed: false }).sort({ createdAt: -1 });
  if (!state) return null;
  const session = await GameSession.findOne({ gameSessionUuid: state.gameSessionUuid });
  if (!session) return null;
  return { session, state };
}

// The round shown to logged-out spectators. Every session runs its own round
// and they all roll over together, so "newest round" is effectively random —
// usually an idle test room. Prefer the configured session, then the active
// session players bet in most recently, then the newest round.
async function getSpectatorState() {
  if (config.game.spectatorSessionUuid) {
    const pinned = await getActiveStateBySessionUuid(config.game.spectatorSessionUuid);
    if (pinned) return pinned;
  }

  const active = await GameState.find({ completed: false }).sort({ createdAt: -1 });
  if (active.length === 0) return null;

  let state = active[0];
  if (active.length > 1) {
    const lastBet = await NumberPurchase.findOne(
      { gameSessionUuid: { $in: active.map((s) => s.gameSessionUuid) } },
      { gameSessionUuid: 1 }
    ).sort({ createdAt: -1 });
    if (lastBet) {
      state = active.find((s) => s.gameSessionUuid === lastBet.gameSessionUuid) || state;
    }
  }

  const session = await GameSession.findOne({ gameSessionUuid: state.gameSessionUuid });
  if (!session) return null;
  return { session, state };
}

/**
 * Seat `uuid` in a listed session. Only a uuid already registered in some
 * session (by the platform or an admin) qualifies, so random ids can't be
 * stuffed into a room; the name is carried over from that registration.
 * Returns the player, or null if they may not join.
 */
async function ensureListedMember(session, uuid) {
  const existing = session.players.find((p) => p.uuid === uuid);
  if (existing) return existing;
  if (!uuid || session.status !== 'active') return null;
  const platformId = session.platformSessionUuid;
  if (!session.listed && !platformId) return null;
  // A game linked to a GameOn session admits that session's players even when
  // it is not listed; a listed game admits any registered player.
  const scope = session.listed
    ? { 'players.uuid': uuid }
    : {
        'players.uuid': uuid,
        $or: [{ gameSessionUuid: platformId }, { platformSessionUuid: platformId }],
      };
  const other = await GameSession.findOne(scope, { 'players.$': 1 });
  const known = other?.players?.[0];
  if (!known) return null;
  const player = { name: known.name || 'Player', uuid, profileImage: known.profileImage || '', ready: true };
  // $ne guard: two tabs joining at once can't seat the player twice.
  await GameSession.updateOne(
    { _id: session._id, 'players.uuid': { $ne: uuid } },
    { $push: { players: player } }
  );
  session.players.push(player);
  return player;
}

/** The GameOn gameSessionUuid a game's bets are registered against. */
function platformIdOf(session) {
  return session?.platformSessionUuid || session?.gameSessionUuid;
}

/** Sessions shown in the game's switcher, plus `include` ids (if active). */
async function listPublicSessions(include = []) {
  const or = [{ listed: true }];
  if (include.length) {
    or.push({ gameSessionUuid: { $in: include } });
    // Every game sharing the player's GameOn session, listed or not.
    const linked = await GameSession.find(
      { gameSessionUuid: { $in: include } },
      { gameSessionUuid: 1, platformSessionUuid: 1 }
    );
    const platformIds = [...new Set(linked.map(platformIdOf))];
    or.push({ platformSessionUuid: { $in: platformIds } });
    or.push({ gameSessionUuid: { $in: platformIds } });
  }
  const sessions = await GameSession.find({ status: 'active', $or: or }).sort({ createDate: 1 });
  const states = await GameState.find({
    gameSessionUuid: { $in: sessions.map((s) => s.gameSessionUuid) },
    completed: false,
  });
  const byId = new Map(states.map((s) => [s.gameSessionUuid, s]));
  // Default game per GameOn session (stored on the main session).
  const roots = await GameSession.find(
    { gameSessionUuid: { $in: [...new Set(sessions.map(platformIdOf))] } },
    { gameSessionUuid: 1, defaultGameUuid: 1 }
  );
  const defaultOf = new Map(roots.map((r) => [r.gameSessionUuid, r.defaultGameUuid || r.gameSessionUuid]));
  return sessions
    .filter((s) => byId.has(s.gameSessionUuid))
    .map((session) => {
      const state = byId.get(session.gameSessionUuid);
      const cfg = settingsService.effectiveFor(session);
      return {
        gameSessionUuid: session.gameSessionUuid,
        name: session.name,
        listed: Boolean(session.listed),
        platformSessionUuid: platformIdOf(session),
        isDefault: defaultOf.get(platformIdOf(session)) === session.gameSessionUuid,
        roundId: state.roundId,
        deadline: state.deadline,
        remainingMs: remainingMsFor(state),
        paused: Boolean(state.paused),
        intervalMs: cfg.intervalMs,
        numberPrice: cfg.numberPrice,
        poolAmount: state.poolAmount,
        prizeLkr: state.prizeLkr ?? cfg.prizeLkr,
        prizeMode: state.prizeMode || 'fixed',
        ticketsSold: state.purchasedNumbers.length,
        numberCount: getNumberCount(state, cfg),
      };
    });
}

async function getActiveStateBySessionUuid(gameSessionUuid) {
  const session = await GameSession.findOne({ gameSessionUuid });
  if (!session) return null;
  const state = await GameState.findOne({
    gameSessionUuid,
    completed: false,
  }).sort({ createdAt: -1 });
  if (!state) return null;
  return { session, state };
}

// Resolves the caller's real identity, then serializes per user+session so
// rapid clicks can't race past validation.
//
// The uuid is resolved BEFORE the lock key is built: keying the lock on a
// client-supplied uuid would let someone bypass serialization entirely by
// varying it, and every downstream side effect (debit, purchase record,
// winner eligibility) hangs off this value.
async function purchaseNumber(params) {
  const userUuid = await sessionTokenService.resolvePlayerUuid({
    sessionToken: params.sessionToken,
    uuid: params.userUuid,
  });
  const key = `${params.gameSessionUuid}:${userUuid}`;
  const result = await runExclusive(key, () => purchaseNumberInner({ ...params, userUuid }));
  maybeEndSoldOut(result, params.io);
  return result;
}

function isSoldOut(state, cfg) {
  return (state?.purchasedNumbers?.length || 0) >= getNumberCount(state, cfg);
}

// endWhenSoldOut: the purchase that fills the last number ends the round.
// Deferred a tick so the caller's purchase:success / game:update go out first.
function maybeEndSoldOut({ session, state }, io) {
  const cfg = settingsService.effectiveFor(session);
  if (!cfg.endWhenSoldOut || !isSoldOut(state, cfg)) return;
  const { gameSessionUuid } = session;
  setImmediate(() => {
    pickWinnerAndComplete({ gameSessionUuid, io, soldOut: true }).catch((err) => {
      console.error(`[gameService] sold-out round end failed for ${gameSessionUuid}`, err);
    });
  });
}

async function purchaseNumberInner({ gameSessionUuid, userUuid, sessionToken, number, io }) {
  const found = await getActiveStateBySessionUuid(gameSessionUuid);
  if (!found) {
    const err = new Error('Session not found or no active round');
    err.status = 404;
    throw err;
  }
  const { session, state } = found;
  const cfg = settingsService.effectiveFor(session);

  // Verified buyer: in a listed session they are seated on their first bet.
  const player = await ensureListedMember(session, userUuid);
  if (!player) {
    const err = new Error('User does not belong to this session');
    err.status = 403;
    throw err;
  }

  if (!cfg.purchasesEnabled || state.purchasesLocked) {
    const err = new Error('Ticket sales are paused right now');
    err.status = 423;
    err.code = 'PURCHASES_DISABLED';
    throw err;
  }
  if (state.paused) {
    const err = new Error('This round is paused');
    err.status = 423;
    err.code = 'ROUND_PAUSED';
    throw err;
  }

  const numericNumber = Number(number);
  const numberCount = getNumberCount(state, cfg);
  if (
    !Number.isInteger(numericNumber) ||
    numericNumber < 0 ||
    numericNumber >= numberCount
  ) {
    const err = new Error(`Number must be between 0 and ${numberCount - 1}`);
    err.status = 400;
    throw err;
  }

  if (state.purchasedNumbers.some((p) => p.number === numericNumber)) {
    const err = new Error('Number already purchased');
    err.status = 409;
    throw err;
  }

  // Safe against double-clicks: purchases for the same user+session are
  // serialized by runExclusive, so this check sees any prior purchase.
  const maxPerUser = cfg.maxNumbersPerUser;
  if (
    maxPerUser > 0 &&
    state.purchasedNumbers.filter((p) => p.userUuid === userUuid).length >= maxPerUser
  ) {
    const err = new Error(
      maxPerUser === 1
        ? 'You can only buy one number per round'
        : `You can only buy ${maxPerUser} numbers per round`
    );
    err.status = 409;
    err.code = maxPerUser === 1 ? 'ONE_NUMBER_PER_USER' : 'MAX_NUMBERS_PER_USER';
    throw err;
  }

  // Validate/register the bet with GameOn BEFORE committing any side effects.
  // Fail-closed: if validation fails or the API is unreachable, reject the bet
  // so it is never placed in the game without backend validation.
  //
  // When we have a sessionToken we send that instead of userUuid — the platform
  // derives the payer from the token itself and does not trust a plain uuid,
  // since that is exactly the field a player can spoof client-side.
  //
  // Each bet gets its own betUuid, sent as sessionUuid here and reused when the
  // bet is settled so GameOn can match the settlement to this exact bet.
  const betUuid = uuidv4();
  const platformSessionUuid = platformIdOf(session);
  // Which game the bet is for (several games can share one GameOn session).
  // The Weekly game is reported to GameOn as "Gold Pawn".
  const gameType = /weekly/i.test(session.name || '') ? 'Gold Pawn' : session.name || 'Lottery';
  const validationPayload = sessionToken
    ? {
        sessionUuid: betUuid,
        sessionToken,
        gameSessionUuid: platformSessionUuid,
        amount: cfg.numberPrice,
        type: gameType,
      }
    : {
        sessionUuid: betUuid,
        userUuid,
        gameSessionUuid: platformSessionUuid,
        amount: cfg.numberPrice,
        type: gameType,
      };
  try {
    await axios.post(
      `${config.gameonBackendUrl}/api/sdk/v1/game-session/create-user-game-sessionv2`,
      validationPayload
    );
  } catch (apiErr) {
    console.error('[gameService] create-user-game-sessionv2 validation failed, rejecting bet:', {
      message: apiErr.message,
      status: apiErr.response?.status,
      statusText: apiErr.response?.statusText,
      data: apiErr.response?.data,
      // sessionToken is a live credential — never log it.
      requestPayload: { ...validationPayload, sessionToken: sessionToken ? '[redacted]' : undefined },
      url: `${config.gameonBackendUrl}/api/sdk/v1/game-session/create-user-game-sessionv2`,
    });
    const err = new Error('Bet validation failed');
    err.status = apiErr.response?.status || 502;
    err.code = 'VALIDATION_FAILED';
    throw err;
  }

  // Free entry: nothing to debit, just report the current balance.
  const debitResult =
    cfg.numberPrice > 0
      ? await walletService.debit(userUuid, cfg.numberPrice, {
          gameSessionUuid: platformSessionUuid,
          gameId: gameSessionUuid,
          roundId: state.roundId,
          number: numericNumber,
          reason: 'lottery_ticket',
        })
      : await walletService.getBalance(userUuid);

  let purchaseRecord;
  try {
    purchaseRecord = await NumberPurchase.create({
      gameSessionUuid,
      roundId: state.roundId,
      number: numericNumber,
      betUuid,
      userUuid,
      userName: player.name,
      amount: cfg.numberPrice,
    });
  } catch (e) {
    console.error('[gameService] purchase failed, rolling back:', {
      message: e.message,
      code: e.code,
      name: e.name,
      keyValue: e.keyValue,
      gameSessionUuid,
      roundId: state.roundId,
      number: numericNumber,
      userUuid,
    });
    if (purchaseRecord?._id) {
      await NumberPurchase.deleteOne({ _id: purchaseRecord._id }).catch((delErr) =>
        console.error('[gameService] failed to delete orphan NumberPurchase', delErr.message)
      );
    }
    if (cfg.numberPrice > 0) {
      await walletService.credit(userUuid, cfg.numberPrice, {
        gameSessionUuid,
        roundId: state.roundId,
        reason: 'rollback_purchase_failed',
      });
    }
    const isDuplicate = e.code === 11000;
    const err = new Error(
      isDuplicate ? 'Number was just purchased by another user' : 'Failed to record purchase'
    );
    err.status = isDuplicate ? 409 : 500;
    throw err;
  }

  const update = {
    $push: {
      purchasedNumbers: {
        number: numericNumber,
        betUuid,
        userUuid,
        userName: player.name,
        purchasedAt: new Date(),
      },
    },
  };

  update.$inc = { ticketRevenue: cfg.numberPrice };
  let updatedState = await GameState.findByIdAndUpdate(state._id, update, { new: true });
  if (updatedState.prizeMode === 'pool') updatedState = await recalcPool(state._id);

  return {
    state: updatedState,
    session,
    purchase: purchaseRecord,
    balance: debitResult.balance,
    // The token-verified buyer — callers should echo this back rather than
    // whatever uuid the client claimed.
    userUuid,
  };
}

// Round completion is serialized per session: the deadline timer and a manual
// end-round request can arrive together, and only one of them may settle.
const roundLocks = new Map();

// Options (admin): winningNumber / winnerUuid force the result, noWinner ends
// the round without a draw. Without them a pre-set state.forcedWinningNumber is
// honoured, else the winner is random.
function pickWinnerAndComplete(opts) {
  const key = `round:${opts.gameSessionUuid}`;
  const prev = roundLocks.get(key) || Promise.resolve();
  const task = () => pickWinnerAndCompleteInner(opts);
  const run = prev.then(task, task);
  const tail = run.catch(() => {});
  roundLocks.set(key, tail);
  tail.then(() => {
    if (roundLocks.get(key) === tail) roundLocks.delete(key);
  });
  return run;
}

async function pickWinnerAndCompleteInner({
  gameSessionUuid,
  io,
  force = false,
  winningNumber: forcedNumber = null,
  winnerUuid: forcedUuid = null,
  noWinner = false,
  soldOut = false,
}) {
  const found = await getActiveStateBySessionUuid(gameSessionUuid);
  if (!found) return null;
  const { session, state } = found;
  const cfg = settingsService.effectiveFor(session);

  // A paused round never ends on its own.
  if (!force && state.paused) return null;

  if (soldOut) {
    // Re-check: an admin end or the timer may already have started a fresh
    // round, or the setting may have been switched off meanwhile.
    if (!cfg.endWhenSoldOut || !isSoldOut(state, cfg)) return null;
  } else if (!force && state.deadline && new Date(state.deadline).getTime() - Date.now() > 1000) {
    // A timer-driven call that lost the race to a manual end finds the fresh
    // round here, whose deadline is still ahead — leave it alone.
    // (1s of slack so a timer firing a hair early still settles its own round.)
    return null;
  }

  const entries = state.purchasedNumbers;
  let idx = -1;
  // Set when an open draw (drawFromSoldOnly off) lands on an unsold number.
  let drawnNumber = null;
  let endedBy = force ? 'admin' : soldOut ? 'sold_out' : 'timer';
  if (noWinner) {
    endedBy = 'void';
  } else if (forcedNumber != null) {
    idx = entries.findIndex((p) => p.number === Number(forcedNumber));
    if (idx < 0) {
      const err = new Error(`Number ${forcedNumber} has not been bought this round`);
      err.status = 400;
      throw err;
    }
    endedBy = 'admin_forced';
  } else if (forcedUuid) {
    const mine = entries.map((p, i) => (p.userUuid === forcedUuid ? i : -1)).filter((i) => i >= 0);
    if (mine.length === 0) {
      const err = new Error('That player holds no number this round');
      err.status = 400;
      throw err;
    }
    idx = mine[randomInt(mine.length)];
    endedBy = 'admin_forced';
  } else if (entries.length > 0) {
    const rigged =
      state.forcedWinningNumber != null
        ? entries.findIndex((p) => p.number === state.forcedWinningNumber)
        : -1;
    if (rigged >= 0) {
      idx = rigged;
      endedBy = force ? 'admin_forced' : soldOut ? 'sold_out_forced' : 'timer_forced';
    } else if (cfg.drawFromSoldOnly === false) {
      // Open draw: any number on the grid can come up, sold or not.
      const drawn = randomInt(getNumberCount(state, cfg));
      idx = entries.findIndex((p) => p.number === drawn);
      if (idx < 0) drawnNumber = drawn;
    } else {
      idx = randomInt(entries.length);
    }
  }

  // Stop the old round's timer before settling so it can't fire mid-payout.
  stopSessionTimer(gameSessionUuid);

  let winner = null;
  let winningNumber = drawnNumber;
  if (idx < 0 && entries.length > 0) {
    // Voided round, or an open draw that hit an unsold number: every bet is
    // settled as a loss, nobody is paid.
    try {
      for (const p of entries) {
        if (p.adminGranted) continue;
        await walletService.updateUserCoinAction(
          p.userUuid,
          'CAPTURE',
          cfg.numberPrice,
          p.betUuid || state.roundId
        );
      }
    } catch (apiErr) {
      console.error('[gameService] GameOn SDK usercoin-action failed', apiErr.message);
    }
  }
  if (idx >= 0) {
    const winningEntry = entries[idx];
    winner = { uuid: winningEntry.userUuid, name: winningEntry.userName };
    winningNumber = winningEntry.number;

    try {
      await walletService.credit(winner.uuid, state.poolAmount, {
        gameSessionUuid: platformIdOf(session),
        gameId: gameSessionUuid,
        roundId: state.roundId,
        reason: 'lottery_winnings',
      });
    } catch (err) {
      console.error('[gameService] credit winner failed', err.message);
    }

    // Settle each bet individually against the betUuid it was registered with.
    // Entry is free and the prize is fixed, so the winning bet wins the whole
    // prize (pool minus a stake of 0) and every other bet captures nothing.
    try {
      for (const [i, p] of state.purchasedNumbers.entries()) {
        // Admin-granted numbers were never registered with GameOn.
        if (p.adminGranted) continue;
        // Bets placed before betUuid existed fall back to the round id.
        const betUuid = p.betUuid || state.roundId;
        if (i === idx) {
          const amountWon = state.poolAmount - cfg.numberPrice;
          await walletService.updateUserCoinAction(p.userUuid, 'WIN', amountWon, betUuid);
        } else {
          await walletService.updateUserCoinAction(
            p.userUuid,
            'CAPTURE',
            cfg.numberPrice,
            betUuid
          );
        }
      }
    } catch (apiErr) {
      console.error('[gameService] GameOn SDK usercoin-action failed', apiErr.message);
    }
  }

  await GameHistory.create({
    gameSessionUuid,
    roundId: state.roundId,
    winnerUuid: winner?.uuid || null,
    winnerName: winner?.name || '',
    winningNumber,
    poolAmount: state.poolAmount,
    prizeLkr: state.prizeLkr ?? cfg.prizeLkr,
    totalPurchases: state.purchasedNumbers.length,
    purchases: state.purchasedNumbers,
    endedBy,
    prizeMode: state.prizeMode || 'fixed',
    ticketRevenue: state.ticketRevenue || 0,
    voided: noWinner,
    // Weekly games pay a gold pawn coin (matched on name, like the frontend).
    goldCoin: /weekly/i.test(session.name || ''),
    completedAt: new Date(),
  });

  state.completed = true;
  await state.save();

  stopSessionTimer(gameSessionUuid);
  stopBroadcastTicker(gameSessionUuid);

  const newState = await createRoundState(gameSessionUuid, io, session);

  session.gameStateId = newState._id;
  await session.save();

  if (io) {
    const room = `game_session_${gameSessionUuid}`;
    io.to(room).emit('game:winner', {
      gameSessionUuid,
      winner,
      winningNumber,
      poolAmount: state.poolAmount,
      prizeLkr: state.prizeLkr ?? cfg.prizeLkr,
      roundId: state.roundId,
      purchasedUserUuids: state.purchasedNumbers.map((n) => n.userUuid),
    });

    setTimeout(async () => {
      const fresh = await getActiveStateBySessionUuid(gameSessionUuid);
      if (!fresh) return;
      io.to(room).emit('game:reset', buildPublicState(fresh.session, fresh.state));
    }, cfg.winnerRevealDelayMs);
  }

  return {
    winner,
    winningNumber,
    poolAmount: state.poolAmount,
    endedBy,
    endedRoundId: state.roundId,
    newRound: buildPublicState(session, newState),
  };
}

function scheduleSessionTimer({ gameSessionUuid, deadline, io }) {
  stopSessionTimer(gameSessionUuid);
  const ms = new Date(deadline).getTime() - Date.now();
  const handle = setTimeout(() => {
    pickWinnerAndComplete({ gameSessionUuid, io }).catch((err) => {
      console.error(`[gameService] winner selection failed for ${gameSessionUuid}`, err);
    });
  }, Math.max(ms, 0));
  sessionTimers.set(gameSessionUuid, handle);
}

function stopSessionTimer(gameSessionUuid) {
  const handle = sessionTimers.get(gameSessionUuid);
  if (handle) {
    clearTimeout(handle);
    sessionTimers.delete(gameSessionUuid);
  }
}

function startBroadcastTicker({ gameSessionUuid, io }) {
  stopBroadcastTicker(gameSessionUuid);
  const room = `game_session_${gameSessionUuid}`;
  const handle = setInterval(async () => {
    const found = await getActiveStateBySessionUuid(gameSessionUuid).catch(() => null);
    if (!found || !found.state.deadline || found.state.paused) {
      stopBroadcastTicker(gameSessionUuid);
      return;
    }
    const payload = buildTimerPayload(gameSessionUuid, found.state);
    io.to(room).emit('game:timer', payload);
    if (payload.remainingMs <= 0) {
      stopBroadcastTicker(gameSessionUuid);
    }
  }, 1000);
  tickIntervals.set(gameSessionUuid, handle);
}

function stopBroadcastTicker(gameSessionUuid) {
  const handle = tickIntervals.get(gameSessionUuid);
  if (handle) {
    clearInterval(handle);
    tickIntervals.delete(gameSessionUuid);
  }
}

async function rehydrateTimers(io) {
  const activeStates = await GameState.find({ completed: false });
  for (const state of activeStates) {
    if (state.paused) continue; // stays frozen until an admin resumes it
    if (!state.timerStarted || !state.deadline) {
      const owner = await GameSession.findOne({ gameSessionUuid: state.gameSessionUuid });
      const deadline = new Date(Date.now() + settingsService.effectiveFor(owner).intervalMs);
      await GameState.findByIdAndUpdate(state._id, {
        $set: { timerStarted: true, deadline, sessionStartTime: new Date() },
      });
      scheduleSessionTimer({ gameSessionUuid: state.gameSessionUuid, deadline, io });
      startBroadcastTicker({ gameSessionUuid: state.gameSessionUuid, io });
    } else {
      const ms = new Date(state.deadline).getTime() - Date.now();
      if (ms <= 0) {
        pickWinnerAndComplete({ gameSessionUuid: state.gameSessionUuid, io }).catch((err) =>
          console.error('[gameService] rehydrate winner failed', err)
        );
      } else {
        scheduleSessionTimer({ gameSessionUuid: state.gameSessionUuid, deadline: state.deadline, io });
        startBroadcastTicker({ gameSessionUuid: state.gameSessionUuid, io });
      }
    }
  }
  console.log(`[gameService] rehydrated ${activeStates.length} active round(s)`);
}

async function addPlayerToSession({ gameSessionUuid, player }) {
  const session = await GameSession.findOne({ gameSessionUuid });
  if (!session) return null;
  if (!session.players.find((p) => p.uuid === player.uuid)) {
    session.players.push({
      name: player.name || `Player ${session.players.length + 1}`,
      uuid: player.uuid,
      profileImage: player.profileImage || '',
      ready: true,
    });
    await session.save();
  }
  return session;
}

module.exports = {
  createRoomV2,
  createRoundState,
  computePrize,
  recalcPool,
  getLkrPerChip,
  getNumberCount,
  remainingMsFor,
  buildTimerPayload,
  stopSessionTimer,
  stopBroadcastTicker,
  getActiveStateBySessionUuid,
  getLatestActiveState,
  getSpectatorState,
  purchaseNumber,
  maybeEndSoldOut,
  pickWinnerAndComplete,
  scheduleSessionTimer,
  startBroadcastTicker,
  rehydrateTimers,
  addPlayerToSession,
  ensureListedMember,
  listPublicSessions,
  platformIdOf,
  buildPublicState,
  buildJoinLinks,
};
