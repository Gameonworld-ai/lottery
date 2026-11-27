const { v4: uuidv4 } = require('uuid');
const GameSession = require('../models/GameSession');
const GameState = require('../models/GameState');
const GameHistory = require('../models/GameHistory');
const NumberPurchase = require('../models/NumberPurchase');
const walletService = require('./walletService');
const sessionTokenService = require('./sessionTokenService');
const config = require('../config');
const axios = require('axios');

// --- Prize: fixed LKR amount, settled in chips (1 chip = 1 USD) -------------
const FALLBACK_LKR_PER_USD = 332;
const RATE_TTL_MS = 6 * 60 * 60 * 1000;
let cachedRate = null;

async function getLkrPerChip() {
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

async function prizeInChips() {
  const rate = await getLkrPerChip();
  return Math.round((config.game.prizeLkr / rate) * 100) / 100;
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
function getNumberCount(state) {
  const { numberCount: base, numberIncrement: step } = config.game;
  const purchased = state?.purchasedNumbers?.length || 0;
  if (purchased < base) return base;
  return base + (Math.floor((purchased - base) / step) + 1) * step;
}

function buildGridState(state) {
  const taken = new Map();
  for (const p of state.purchasedNumbers) taken.set(p.number, p);
  const numbers = [];
  const count = getNumberCount(state);
  for (let n = 0; n < count; n += 1) {
    const purchase = taken.get(n);
    numbers.push({
      number: n,
      price: config.game.numberPrice,
      purchased: Boolean(purchase),
      owner: purchase ? { uuid: purchase.userUuid, name: purchase.userName } : null,
    });
  }
  return numbers;
}

async function createRoundState(gameSessionUuid, io) {
  const deadline = new Date(Date.now() + config.game.intervalMs);
  const state = await GameState.create({
    gameSessionUuid,
    roundId: uuidv4(),
    purchasedNumbers: [],
    deadline,
    sessionStartTime: new Date(),
    poolAmount: await prizeInChips(),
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
  return {
    gameSessionUuid: session.gameSessionUuid,
    roomName: session.name,
    gameStateId: state._id,
    roundId: state.roundId,
    deadline: state.deadline,
    sessionStartTime: state.sessionStartTime,
    poolAmount: state.poolAmount,
    prizeLkr: config.game.prizeLkr,
    timerStarted: state.timerStarted,
    numbers: buildGridState(state),
    players: session.players,
    intervalMs: config.game.intervalMs,
    numberPrice: config.game.numberPrice,
    numberCount: getNumberCount(state),
    numberIncrement: config.game.numberIncrement,
    oneNumberPerUser: config.game.oneNumberPerUser,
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
      state = await createRoundState(existing.gameSessionUuid, io);
      existing.gameStateId = state._id;
      await existing.save();
    } else if (!state.timerStarted && io) {
      const deadline = new Date(Date.now() + config.game.intervalMs);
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

  const state = await createRoundState(session.gameSessionUuid, io);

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
  return runExclusive(key, () => purchaseNumberInner({ ...params, userUuid }));
}

async function purchaseNumberInner({ gameSessionUuid, userUuid, sessionToken, number, io }) {
  const found = await getActiveStateBySessionUuid(gameSessionUuid);
  if (!found) {
    const err = new Error('Session not found or no active round');
    err.status = 404;
    throw err;
  }
  const { session, state } = found;

  const player = session.players.find((p) => p.uuid === userUuid);
  if (!player) {
    const err = new Error('User does not belong to this session');
    err.status = 403;
    throw err;
  }

  const numericNumber = Number(number);
  const numberCount = getNumberCount(state);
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
  if (
    config.game.oneNumberPerUser &&
    state.purchasedNumbers.some((p) => p.userUuid === userUuid)
  ) {
    const err = new Error('You can only buy one number per round');
    err.status = 409;
    err.code = 'ONE_NUMBER_PER_USER';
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
  const validationPayload = sessionToken
    ? {
        sessionUuid: betUuid,
        sessionToken,
        gameSessionUuid,
        amount: config.game.numberPrice,
      }
    : {
        sessionUuid: betUuid,
        userUuid,
        gameSessionUuid,
        amount: config.game.numberPrice,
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
    config.game.numberPrice > 0
      ? await walletService.debit(userUuid, config.game.numberPrice, {
          gameSessionUuid,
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
      amount: config.game.numberPrice,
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
    if (config.game.numberPrice > 0) {
      await walletService.credit(userUuid, config.game.numberPrice, {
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

  const updatedState = await GameState.findByIdAndUpdate(state._id, update, { new: true });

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

function pickWinnerAndComplete({ gameSessionUuid, io, force = false }) {
  const key = `round:${gameSessionUuid}`;
  const prev = roundLocks.get(key) || Promise.resolve();
  const run = prev.then(
    () => pickWinnerAndCompleteInner({ gameSessionUuid, io, force }),
    () => pickWinnerAndCompleteInner({ gameSessionUuid, io, force })
  );
  const tail = run.catch(() => {});
  roundLocks.set(key, tail);
  tail.then(() => {
    if (roundLocks.get(key) === tail) roundLocks.delete(key);
  });
  return run;
}

async function pickWinnerAndCompleteInner({ gameSessionUuid, io, force }) {
  const found = await getActiveStateBySessionUuid(gameSessionUuid);
  if (!found) return null;
  const { session, state } = found;

  // A timer-driven call that lost the race to a manual end finds the fresh
  // round here, whose deadline is still ahead — leave it alone.
  // (1s of slack so a timer firing a hair early still settles its own round.)
  if (!force && state.deadline && new Date(state.deadline).getTime() - Date.now() > 1000) {
    return null;
  }

  // Stop the old round's timer before settling so it can't fire mid-payout.
  stopSessionTimer(gameSessionUuid);

  let winner = null;
  let winningNumber = null;
  if (state.purchasedNumbers.length > 0) {
    const idx = Math.floor(Math.random() * state.purchasedNumbers.length);
    const winningEntry = state.purchasedNumbers[idx];
    winner = { uuid: winningEntry.userUuid, name: winningEntry.userName };
    winningNumber = winningEntry.number;

    try {
      await walletService.credit(winner.uuid, state.poolAmount, {
        gameSessionUuid,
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
        // Bets placed before betUuid existed fall back to the round id.
        const betUuid = p.betUuid || state.roundId;
        if (i === idx) {
          const amountWon = state.poolAmount - config.game.numberPrice;
          await walletService.updateUserCoinAction(p.userUuid, 'WIN', amountWon, betUuid);
        } else {
          await walletService.updateUserCoinAction(
            p.userUuid,
            'CAPTURE',
            config.game.numberPrice,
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
    prizeLkr: config.game.prizeLkr,
    totalPurchases: state.purchasedNumbers.length,
    purchases: state.purchasedNumbers,
    completedAt: new Date(),
  });

  state.completed = true;
  await state.save();

  stopSessionTimer(gameSessionUuid);
  stopBroadcastTicker(gameSessionUuid);

  const newState = await createRoundState(gameSessionUuid, io);

  session.gameStateId = newState._id;
  await session.save();

  if (io) {
    const room = `game_session_${gameSessionUuid}`;
    io.to(room).emit('game:winner', {
      winner,
      winningNumber,
      poolAmount: state.poolAmount,
      prizeLkr: config.game.prizeLkr,
      roundId: state.roundId,
      purchasedUserUuids: state.purchasedNumbers.map((n) => n.userUuid),
    });

    setTimeout(async () => {
      const fresh = await getActiveStateBySessionUuid(gameSessionUuid);
      if (!fresh) return;
      io.to(room).emit('game:reset', buildPublicState(fresh.session, fresh.state));
    }, 5000);
  }

  return {
    winner,
    winningNumber,
    poolAmount: state.poolAmount,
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
    if (!found || !found.state.deadline) {
      stopBroadcastTicker(gameSessionUuid);
      return;
    }
    const remainingMs = Math.max(new Date(found.state.deadline).getTime() - Date.now(), 0);
    io.to(room).emit('game:timer', {
      gameSessionUuid,
      deadline: found.state.deadline,
      remainingMs,
      remainingSeconds: Math.ceil(remainingMs / 1000),
    });
    if (remainingMs <= 0) {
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
    if (!state.timerStarted || !state.deadline) {
      const deadline = new Date(Date.now() + config.game.intervalMs);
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
  getActiveStateBySessionUuid,
  getLatestActiveState,
  getSpectatorState,
  purchaseNumber,
  pickWinnerAndComplete,
  scheduleSessionTimer,
  startBroadcastTicker,
  rehydrateTimers,
  addPlayerToSession,
  buildPublicState,
  buildJoinLinks,
};
