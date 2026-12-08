const { v4: uuidv4 } = require('uuid');
const config = require('../config');
const GameSession = require('../models/GameSession');
const GameState = require('../models/GameState');
const GameHistory = require('../models/GameHistory');
const NumberPurchase = require('../models/NumberPurchase');
const AdminLog = require('../models/AdminLog');
const gameService = require('./gameService');
const walletService = require('./walletService');
const settingsService = require('./settingsService');

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const room = (id) => `game_session_${id}`;

async function requireActive(gameSessionUuid) {
  if (!gameSessionUuid) throw httpError(400, 'gameSessionUuid is required');
  const found = await gameService.getActiveStateBySessionUuid(gameSessionUuid);
  if (!found) throw httpError(404, 'Session or active round not found');
  return found;
}

/** Push the fresh state + timer of a session to every connected client. */
async function broadcastSession(io, gameSessionUuid) {
  if (!io) return;
  const found = await gameService.getActiveStateBySessionUuid(gameSessionUuid);
  if (!found) return;
  io.to(room(gameSessionUuid)).emit('game:update', gameService.buildPublicState(found.session, found.state));
  io.to(room(gameSessionUuid)).emit('game:timer', gameService.buildTimerPayload(gameSessionUuid, found.state));
}

async function broadcastAll(io) {
  const active = await GameState.find({ completed: false }, { gameSessionUuid: 1 });
  await Promise.all(active.map((s) => broadcastSession(io, s.gameSessionUuid)));
}

/** Resolve a target: one session, or every session with an active round. */
async function resolveTargets({ gameSessionUuid, all }) {
  if (all) {
    const active = await GameState.find({ completed: false }, { gameSessionUuid: 1 });
    return [...new Set(active.map((s) => s.gameSessionUuid))];
  }
  if (!gameSessionUuid) throw httpError(400, 'gameSessionUuid (or all: true) is required');
  return [gameSessionUuid];
}

function summarizeRound(session, state) {
  const cfg = settingsService.effectiveFor(session);
  const remainingMs = gameService.remainingMsFor(state);
  const players = new Set(state.purchasedNumbers.map((p) => p.userUuid));
  return {
    gameSessionUuid: session.gameSessionUuid,
    name: session.name,
    status: session.status,
    listed: Boolean(session.listed),
    platformSessionUuid: session.platformSessionUuid || null,
    playerCount: session.players.length,
    roundId: state.roundId,
    gameStateId: state._id,
    deadline: state.deadline,
    sessionStartTime: state.sessionStartTime,
    remainingMs,
    paused: state.paused,
    purchasesLocked: state.purchasesLocked,
    forcedWinningNumber: state.forcedWinningNumber,
    poolAmount: state.poolAmount,
    prizeLkr: state.prizeLkr ?? cfg.prizeLkr,
    prizeMode: state.prizeMode || 'fixed',
    poolPercent: state.poolPercent,
    poolSeed: state.poolSeed,
    ticketRevenue: state.ticketRevenue || 0,
    ticketsSold: state.purchasedNumbers.length,
    uniqueBuyers: players.size,
    numberCount: gameService.getNumberCount(state, cfg),
    intervalMs: cfg.intervalMs,
    customSettings: Object.keys(settingsService.sessionOverrides(session)),
  };
}

// ---------------------------------------------------------------- overview

async function overview(connectionCounts = {}) {
  const [sessions, activeStates, totalRounds, totalTickets, payoutAgg, rate, salesAgg] = await Promise.all([
    GameSession.find({}).sort({ updatedAt: -1 }),
    GameState.find({ completed: false }),
    GameHistory.countDocuments({}),
    NumberPurchase.countDocuments({}),
    GameHistory.aggregate([
      { $match: { winnerUuid: { $ne: null } } },
      { $group: { _id: null, chips: { $sum: '$poolAmount' }, lkr: { $sum: '$prizeLkr' }, n: { $sum: 1 } } },
    ]),
    gameService.getLkrPerChip(),
    NumberPurchase.aggregate([{ $group: { _id: null, total: { $sum: '$amount' } } }]),
  ]);
  const stateBySession = new Map(activeStates.map((s) => [s.gameSessionUuid, s]));
  const rows = sessions.map((session) => {
    const state = stateBySession.get(session.gameSessionUuid);
    const base = state
      ? summarizeRound(session, state)
      : {
          gameSessionUuid: session.gameSessionUuid,
          name: session.name,
          status: session.status,
          listed: Boolean(session.listed),
          platformSessionUuid: session.platformSessionUuid || null,
          playerCount: session.players.length,
          roundId: null,
          intervalMs: settingsService.effectiveFor(session).intervalMs,
          customSettings: Object.keys(settingsService.sessionOverrides(session)),
        };
    return { ...base, online: connectionCounts[session.gameSessionUuid] || 0 };
  });
  const payouts = payoutAgg[0] || { chips: 0, lkr: 0, n: 0 };
  return {
    serverTime: new Date(),
    stats: {
      sessions: sessions.length,
      activeRounds: activeStates.length,
      ticketsInPlay: activeStates.reduce((n, s) => n + s.purchasedNumbers.length, 0),
      onlinePlayers: Object.values(connectionCounts).reduce((a, b) => a + b, 0),
      totalRounds,
      totalTickets,
      roundsWithWinner: payouts.n,
      totalPaidChips: Math.round(payouts.chips * 100) / 100,
      totalPaidLkr: payouts.lkr,
      lkrPerChip: rate,
      totalTicketSales: Math.round((salesAgg[0]?.total || 0) * 100) / 100,
    },
    settings: settingsService.getEffective(),
    announcement: settingsService.getAnnouncement(),
    sessions: rows,
  };
}

/** The games sharing this session's GameOn id, and which one loads first. */
async function gameGroup(session) {
  const rootId = gameService.platformIdOf(session);
  const [root, games] = await Promise.all([
    GameSession.findOne({ gameSessionUuid: rootId }, { defaultGameUuid: 1 }),
    GameSession.find(
      { $or: [{ gameSessionUuid: rootId }, { platformSessionUuid: rootId }] },
      { gameSessionUuid: 1, name: 1, status: 1 }
    ).sort({ createDate: 1 }),
  ]);
  const defaultGameUuid = root?.defaultGameUuid || rootId;
  return {
    isDefault: defaultGameUuid === session.gameSessionUuid,
    defaultGameUuid,
    groupGames: games.map((g) => ({ gameSessionUuid: g.gameSessionUuid, name: g.name, status: g.status })),
  };
}

async function sessionDetail(gameSessionUuid, online = 0) {
  const session = await GameSession.findOne({ gameSessionUuid });
  if (!session) throw httpError(404, 'Session not found');
  const state = await GameState.findOne({ gameSessionUuid, completed: false }).sort({ createdAt: -1 });
  const recent = await GameHistory.find({ gameSessionUuid }).sort({ completedAt: -1 }).limit(10);
  return {
    session: {
      gameSessionUuid: session.gameSessionUuid,
      name: session.name,
      status: session.status,
      listed: Boolean(session.listed),
      platformSessionUuid: session.platformSessionUuid || null,
      ...(await gameGroup(session)),
      createDate: session.createDate,
      players: session.players,
      joinLinks: gameService.buildJoinLinks(session.gameSessionUuid, session.players),
      spectatorLink: `${config.frontendUrl}/?gameSessionUuid=${encodeURIComponent(session.gameSessionUuid)}`,
    },
    settings: sessionSettingsView(session),
    online,
    round: state
      ? {
          ...summarizeRound(session, state),
          purchases: [...state.purchasedNumbers]
            .sort((a, b) => a.number - b.number)
            .map((p) => ({
              number: p.number,
              userUuid: p.userUuid,
              userName: p.userName,
              betUuid: p.betUuid,
              purchasedAt: p.purchasedAt,
              adminGranted: Boolean(p.adminGranted),
            })),
        }
      : null,
    recentRounds: recent,
  };
}

// ------------------------------------------------------------ round control

async function endRound({ io, gameSessionUuid, all, winningNumber, winnerUuid, noWinner }) {
  if (all && (winningNumber != null || winnerUuid)) {
    throw httpError(400, 'A forced winner can only be set for one session at a time');
  }
  const targets = await resolveTargets({ gameSessionUuid, all });
  const results = [];
  for (const id of targets) {
    const r = await gameService.pickWinnerAndComplete({
      gameSessionUuid: id,
      io,
      force: true,
      winningNumber: winningNumber === '' ? null : winningNumber,
      winnerUuid: winnerUuid || null,
      noWinner: Boolean(noWinner),
    });
    results.push(
      r
        ? {
            gameSessionUuid: id,
            endedRoundId: r.endedRoundId,
            winner: r.winner,
            winningNumber: r.winningNumber,
            poolAmount: r.poolAmount,
            endedBy: r.endedBy,
          }
        : { gameSessionUuid: id, skipped: 'no active round' }
    );
  }
  return results;
}

/** Shift the deadline by +/- minutes (or seconds). */
async function adjustTime({ io, gameSessionUuid, all, deltaMs }) {
  const delta = Number(deltaMs);
  if (!Number.isFinite(delta) || delta === 0) throw httpError(400, 'deltaMs must be a non-zero number');
  const targets = await resolveTargets({ gameSessionUuid, all });
  const out = [];
  for (const id of targets) {
    const { state } = await requireActive(id);
    if (state.paused) {
      state.pausedRemainingMs = Math.max((state.pausedRemainingMs || 0) + delta, 1000);
      await state.save();
    } else {
      const base = state.deadline ? new Date(state.deadline).getTime() : Date.now();
      const next = new Date(Math.max(base + delta, Date.now() + 1000));
      await setDeadlineInternal(io, id, state, next);
    }
    await broadcastSession(io, id);
    out.push({ gameSessionUuid: id, remainingMs: gameService.remainingMsFor(await GameState.findById(state._id)) });
  }
  return out;
}

async function setDeadlineInternal(io, id, state, deadline) {
  state.deadline = deadline;
  state.timerStarted = true;
  await state.save();
  if (io) {
    gameService.scheduleSessionTimer({ gameSessionUuid: id, deadline, io });
    gameService.startBroadcastTicker({ gameSessionUuid: id, io });
  }
}

/** Set the round to end at an exact time, or after N ms from now. */
async function setTime({ io, gameSessionUuid, all, deadline, remainingMs }) {
  let target;
  if (deadline) {
    target = new Date(deadline);
    if (Number.isNaN(target.getTime())) throw httpError(400, 'deadline is not a valid date');
  } else if (remainingMs != null) {
    const ms = Number(remainingMs);
    if (!Number.isFinite(ms) || ms < 1000) throw httpError(400, 'remainingMs must be >= 1000');
    target = new Date(Date.now() + ms);
  } else {
    throw httpError(400, 'deadline or remainingMs is required');
  }
  if (target.getTime() < Date.now() + 1000) throw httpError(400, 'The new end time must be in the future');
  const targets = await resolveTargets({ gameSessionUuid, all });
  for (const id of targets) {
    const { state } = await requireActive(id);
    if (state.paused) {
      state.pausedRemainingMs = target.getTime() - Date.now();
      await state.save();
    } else {
      await setDeadlineInternal(io, id, state, target);
    }
    await broadcastSession(io, id);
  }
  return { deadline: target, sessions: targets };
}

async function pauseRound({ io, gameSessionUuid, all }) {
  const targets = await resolveTargets({ gameSessionUuid, all });
  for (const id of targets) {
    const { session, state } = await requireActive(id);
    if (state.paused) continue;
    gameService.stopSessionTimer(id);
    gameService.stopBroadcastTicker(id);
    state.pausedRemainingMs =
      gameService.remainingMsFor(state) ?? settingsService.effectiveFor(session).intervalMs;
    state.paused = true;
    await state.save();
    await broadcastSession(io, id);
  }
  return { paused: targets };
}

async function resumeRound({ io, gameSessionUuid, all }) {
  const targets = await resolveTargets({ gameSessionUuid, all });
  for (const id of targets) {
    const { state } = await requireActive(id);
    if (!state.paused) continue;
    const deadline = new Date(Date.now() + Math.max(state.pausedRemainingMs || 0, 1000));
    state.paused = false;
    state.pausedRemainingMs = null;
    await setDeadlineInternal(io, id, state, deadline);
    await broadcastSession(io, id);
  }
  return { resumed: targets };
}

/** Throw away the current round (no draw, nothing paid) and start fresh. */
async function restartRound({ io, gameSessionUuid }) {
  return endRound({ io, gameSessionUuid, noWinner: true });
}

/**
 * Change the current round's prize.
 *  - prizeLkr or poolAmount  -> switch the round to a FIXED prize of that size
 *  - prizeMode: 'pool' (+ poolPercent, poolSeed in chips) -> prize becomes
 *    seed + ticket sales * percent and keeps growing as tickets sell.
 */
async function setRoundPrize({ io, gameSessionUuid, all, prizeLkr, poolAmount, prizeMode, poolPercent, poolSeed }) {
  const targets = await resolveTargets({ gameSessionUuid, all });
  const blank = (v) => v === undefined || v === null || v === '';
  if (prizeMode !== 'pool' && blank(poolAmount) && blank(prizeLkr)) {
    throw httpError(400, 'prizeLkr, poolAmount or prizeMode: "pool" is required');
  }
  // Built per session: blanks fall back to that session's own settings.
  const buildUpdate = async (cfg) => {
    const rate = await gameService.getLkrPerChip(cfg);
    if (prizeMode === 'pool') {
      const pct = blank(poolPercent) ? cfg.poolPercent : Number(poolPercent);
      const seed = blank(poolSeed) ? cfg.poolSeedChips : Number(poolSeed);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw httpError(400, 'poolPercent must be 0-100');
      if (!Number.isFinite(seed) || seed < 0) throw httpError(400, 'poolSeed must be >= 0');
      return { prizeMode: 'pool', poolPercent: pct, poolSeed: seed, lkrPerChip: rate };
    }
    if (!blank(poolAmount)) {
      const chips = Number(poolAmount);
      if (!Number.isFinite(chips) || chips < 0) throw httpError(400, 'poolAmount must be >= 0');
      return { prizeMode: 'fixed', poolAmount: chips, prizeLkr: Math.round(chips * rate) };
    }
    const lkr = Number(prizeLkr);
    if (!Number.isFinite(lkr) || lkr < 0) throw httpError(400, 'prizeLkr must be >= 0');
    return { prizeMode: 'fixed', prizeLkr: lkr, poolAmount: Math.round((lkr / rate) * 100) / 100 };
  };
  const results = [];
  let first = null;
  for (const id of targets) {
    const { session, state } = await requireActive(id);
    const update = await buildUpdate(settingsService.effectiveFor(session));
    first = first || update;
    await GameState.updateOne({ _id: state._id }, { $set: update });
    const fresh = await gameService.recalcPool(state._id);
    results.push({ gameSessionUuid: id, prizeMode: fresh.prizeMode, poolAmount: fresh.poolAmount, prizeLkr: fresh.prizeLkr });
    await broadcastSession(io, id);
  }
  return { ...first, poolAmount: results[0]?.poolAmount, prizeLkr: results[0]?.prizeLkr, sessions: results };
}

/** Pre-set the number that wins when this round is drawn (null clears it). */
async function setRiggedWinner({ io, gameSessionUuid, winningNumber }) {
  const { state } = await requireActive(gameSessionUuid);
  let value = null;
  if (winningNumber !== null && winningNumber !== undefined && winningNumber !== '') {
    value = Number(winningNumber);
    if (!Number.isInteger(value) || value < 0) throw httpError(400, 'winningNumber must be a whole number >= 0');
  }
  state.forcedWinningNumber = value;
  await state.save();
  return {
    forcedWinningNumber: value,
    currentlyOwned: value == null ? null : state.purchasedNumbers.some((p) => p.number === value),
  };
}

async function lockPurchases({ io, gameSessionUuid, all, locked }) {
  const targets = await resolveTargets({ gameSessionUuid, all });
  await GameState.updateMany(
    { gameSessionUuid: { $in: targets }, completed: false },
    { $set: { purchasesLocked: Boolean(locked) } }
  );
  for (const id of targets) await broadcastSession(io, id);
  return { locked: Boolean(locked), sessions: targets };
}

// --------------------------------------------------------------- purchases

async function removePurchase({ io, gameSessionUuid, number, refund }) {
  const { state } = await requireActive(gameSessionUuid);
  const n = Number(number);
  const entry = state.purchasedNumbers.find((p) => p.number === n);
  if (!entry) throw httpError(404, `Number ${n} is not sold in this round`);
  const record = await NumberPurchase.findOne({ gameSessionUuid, roundId: state.roundId, number: n });
  await GameState.updateOne({ _id: state._id }, { $pull: { purchasedNumbers: { number: n } } });
  if (record) await NumberPurchase.deleteOne({ _id: record._id });
  let refunded = 0;
  if (refund && record?.amount > 0) {
    await walletService.credit(entry.userUuid, record.amount, {
      gameSessionUuid,
      roundId: state.roundId,
      reason: 'admin_refund',
    });
    refunded = record.amount;
    // Refunded money leaves the pool.
    await GameState.updateOne({ _id: state._id }, { $inc: { ticketRevenue: -record.amount } });
    await gameService.recalcPool(state._id);
  }
  if (state.forcedWinningNumber === n) {
    await GameState.updateOne({ _id: state._id }, { $set: { forcedWinningNumber: null } });
  }
  await broadcastSession(io, gameSessionUuid);
  return { removed: n, userUuid: entry.userUuid, refunded };
}

/** Give a player a number for free (no GameOn bet, no debit). */
async function grantNumber({ io, gameSessionUuid, number, userUuid, userName }) {
  const { session, state } = await requireActive(gameSessionUuid);
  const n = Number(number);
  if (!Number.isInteger(n) || n < 0) throw httpError(400, 'number must be a whole number >= 0');
  if (!userUuid) throw httpError(400, 'userUuid is required');
  if (state.purchasedNumbers.some((p) => p.number === n)) throw httpError(409, `Number ${n} is already taken`);
  let player = session.players.find((p) => p.uuid === userUuid);
  if (!player) {
    await gameService.addPlayerToSession({ gameSessionUuid, player: { uuid: userUuid, name: userName } });
    player = { uuid: userUuid, name: userName || 'Player' };
  }
  try {
    await NumberPurchase.create({
      gameSessionUuid,
      roundId: state.roundId,
      number: n,
      userUuid,
      userName: player.name,
      amount: 0,
    });
  } catch (e) {
    if (e.code === 11000) throw httpError(409, `Number ${n} is already taken`);
    throw e;
  }
  await GameState.updateOne(
    { _id: state._id },
    {
      $push: {
        purchasedNumbers: {
          number: n,
          userUuid,
          userName: player.name,
          purchasedAt: new Date(),
          adminGranted: true,
        },
      },
    }
  );
  await broadcastSession(io, gameSessionUuid);
  return { granted: n, userUuid, userName: player.name };
}

// ----------------------------------------------------------------- players

async function addPlayer({ io, gameSessionUuid, uuid, name, profileImage }) {
  if (!uuid) throw httpError(400, 'uuid is required');
  const session = await gameService.addPlayerToSession({
    gameSessionUuid,
    player: { uuid, name, profileImage },
  });
  if (!session) throw httpError(404, 'Session not found');
  await broadcastSession(io, gameSessionUuid);
  return { players: session.players, joinLink: gameService.buildJoinLinks(gameSessionUuid, [{ uuid }])[0] };
}

async function removePlayer({ io, gameSessionUuid, uuid, removeNumbers }) {
  const session = await GameSession.findOne({ gameSessionUuid });
  if (!session) throw httpError(404, 'Session not found');
  const before = session.players.length;
  session.players = session.players.filter((p) => p.uuid !== uuid);
  if (session.players.length === before) throw httpError(404, 'Player not in session');
  await session.save();
  let removed = [];
  if (removeNumbers) {
    const state = await GameState.findOne({ gameSessionUuid, completed: false });
    if (state) {
      removed = state.purchasedNumbers.filter((p) => p.userUuid === uuid).map((p) => p.number);
      await GameState.updateOne({ _id: state._id }, { $pull: { purchasedNumbers: { userUuid: uuid } } });
      await NumberPurchase.deleteMany({ gameSessionUuid, roundId: state.roundId, userUuid: uuid });
    }
  }
  if (io) {
    // Drop their live sockets out of the room.
    io.to(room(gameSessionUuid)).emit('player:left', { uuid });
  }
  await broadcastSession(io, gameSessionUuid);
  return { removed: uuid, numbersRemoved: removed };
}

async function renamePlayer({ io, gameSessionUuid, uuid, name }) {
  if (!name) throw httpError(400, 'name is required');
  const res = await GameSession.updateOne(
    { gameSessionUuid, 'players.uuid': uuid },
    { $set: { 'players.$.name': name } }
  );
  if (!res.matchedCount) throw httpError(404, 'Player not in session');
  await GameState.updateOne(
    { gameSessionUuid, completed: false },
    { $set: { 'purchasedNumbers.$[p].userName': name } },
    { arrayFilters: [{ 'p.userUuid': uuid }] }
  );
  await broadcastSession(io, gameSessionUuid);
  return { uuid, name };
}

// ---------------------------------------------------------------- sessions

async function createSession({ io, name, gameSessionUuid, players, settings, listed = true, platformSessionUuid }) {
  // Validate before creating anything, so a bad value can't leave a half-made room.
  const clean = settings && Object.keys(settings).length ? settingsService.validateSession(settings) : null;
  // Another game on an existing GameOn session: it gets its own internal id
  // (own rounds, timer, settings) but bets go to GameOn under the shared id.
  platformSessionUuid = String(platformSessionUuid || '').trim() || null;
  if (platformSessionUuid) {
    if (gameSessionUuid === platformSessionUuid) gameSessionUuid = null;
    const parent = await GameSession.findOne({ gameSessionUuid: platformSessionUuid });
    // Point at the root GameOn id even if a linked game was picked.
    if (parent?.platformSessionUuid) platformSessionUuid = parent.platformSessionUuid;
  }
  if (clean || platformSessionUuid) {
    // Saved first so the very first round already uses the session's settings.
    const id = gameSessionUuid || uuidv4();
    gameSessionUuid = id;
    const exists = await GameSession.exists({ gameSessionUuid: id });
    if (exists) throw httpError(409, 'A session with this gameSessionUuid already exists — edit its settings instead');
    await GameSession.create({
      gameSessionUuid: id,
      name: name || `Room ${new Date().toISOString().slice(0, 16)}`,
      players: [],
      status: 'active',
      settings: clean || {},
      listed: listed !== false,
      platformSessionUuid,
    });
  }
  const result = await gameService.createRoomV2({
    room: { name: name || `Room ${new Date().toISOString().slice(0, 16)}`, gameSessionUuid: gameSessionUuid || uuidv4() },
    players: players || [],
    io,
  });
  const created = clean || platformSessionUuid ? true : !result.merged;
  if (io) setImmediate(() => io.emit('sessions:changed'));
  // Sessions made from the admin panel show in the game's switcher by default.
  if (created && !clean && !platformSessionUuid) {
    await GameSession.updateOne({ gameSessionUuid: result.gameSessionUuid }, { $set: { listed: listed !== false } });
  }
  return { gameSessionUuid: result.gameSessionUuid, name: result.name, links: result.links, merged: !created };
}

/**
 * Make this game the one players land on when they open its GameOn session
 * (?gameSessionUuid=<main id>). `isDefault: false` goes back to the main game.
 */
async function setDefaultGame({ io, gameSessionUuid, isDefault = true }) {
  const session = await GameSession.findOne({ gameSessionUuid });
  if (!session) throw httpError(404, 'Session not found');
  const rootId = gameService.platformIdOf(session);
  const value = isDefault && rootId !== gameSessionUuid ? gameSessionUuid : null;
  const root = await GameSession.findOneAndUpdate({ gameSessionUuid: rootId }, { $set: { defaultGameUuid: value } }, { new: true });
  if (!root) throw httpError(404, `Main GameOn session ${rootId} not found`);
  if (io) io.emit('sessions:changed');
  return { platformSessionUuid: rootId, defaultGameUuid: value || rootId };
}

/** Show / hide a session in the game's session switcher. */
async function setSessionListed({ io, gameSessionUuid, listed }) {
  const s = await GameSession.findOneAndUpdate({ gameSessionUuid }, { $set: { listed: Boolean(listed) } }, { new: true });
  if (!s) throw httpError(404, 'Session not found');
  if (io) io.emit('sessions:changed');
  return { gameSessionUuid, listed: s.listed };
}

async function renameSession({ io, gameSessionUuid, name }) {
  if (!name) throw httpError(400, 'name is required');
  const s = await GameSession.findOneAndUpdate({ gameSessionUuid }, { $set: { name } }, { new: true });
  if (!s) throw httpError(404, 'Session not found');
  if (io) io.emit('sessions:changed');
  await broadcastSession(io, gameSessionUuid);
  return { gameSessionUuid, name };
}

/** Close a session: cancel its round (no draw) and stop its timers. */
async function closeSession({ io, gameSessionUuid }) {
  const session = await GameSession.findOne({ gameSessionUuid });
  if (!session) throw httpError(404, 'Session not found');
  const state = await GameState.findOne({ gameSessionUuid, completed: false });
  gameService.stopSessionTimer(gameSessionUuid);
  gameService.stopBroadcastTicker(gameSessionUuid);
  if (state) {
    await GameHistory.create({
      gameSessionUuid,
      roundId: state.roundId,
      poolAmount: state.poolAmount,
      prizeLkr: state.prizeLkr ?? settingsService.effectiveFor(session).prizeLkr,
      totalPurchases: state.purchasedNumbers.length,
      purchases: state.purchasedNumbers,
      endedBy: 'void',
      voided: true,
    });
    state.completed = true;
    await state.save();
  }
  session.status = 'cancelled';
  await session.save();
  if (io) {
    io.to(room(gameSessionUuid)).emit('session:closed', { gameSessionUuid });
    io.emit('sessions:changed');
  }
  return { closed: gameSessionUuid };
}

/** Reopen a closed session (or a session with no active round). */
async function reopenSession({ io, gameSessionUuid }) {
  const session = await GameSession.findOne({ gameSessionUuid });
  if (!session) throw httpError(404, 'Session not found');
  let state = await GameState.findOne({ gameSessionUuid, completed: false });
  if (!state) {
    state = await gameService.createRoundState(gameSessionUuid, io, session);
    session.gameStateId = state._id;
  }
  session.status = 'active';
  await session.save();
  if (io) {
    io.to(room(gameSessionUuid)).emit('game:reset', gameService.buildPublicState(session, state));
    io.emit('sessions:changed');
  }
  return { reopened: gameSessionUuid, roundId: state.roundId };
}

// ----------------------------------------------------------------- history

async function history({ gameSessionUuid, winnerUuid, page = 1, limit = 25 }) {
  const filter = {};
  if (gameSessionUuid) filter.gameSessionUuid = gameSessionUuid;
  if (winnerUuid) filter.winnerUuid = winnerUuid;
  const lim = Math.min(Math.max(Number(limit) || 25, 1), 200);
  const pg = Math.max(Number(page) || 1, 1);
  const [items, total] = await Promise.all([
    GameHistory.find(filter).sort({ completedAt: -1 }).skip((pg - 1) * lim).limit(lim),
    GameHistory.countDocuments(filter),
  ]);
  return { items, total, page: pg, limit: lim };
}

async function playerLookup({ uuid }) {
  if (!uuid) throw httpError(400, 'uuid is required');
  const [sessions, wins, tickets] = await Promise.all([
    GameSession.find({ 'players.uuid': uuid }, { gameSessionUuid: 1, name: 1, status: 1, 'players.$': 1 }),
    GameHistory.find({ winnerUuid: uuid }).sort({ completedAt: -1 }).limit(50),
    NumberPurchase.find({ userUuid: uuid }).sort({ createdAt: -1 }).limit(100),
  ]);
  return {
    uuid,
    name: sessions[0]?.players?.[0]?.name || '',
    sessions: sessions.map((s) => ({ gameSessionUuid: s.gameSessionUuid, name: s.name, status: s.status })),
    wins,
    totalWonChips: wins.reduce((n, w) => n + (w.poolAmount || 0), 0),
    recentTickets: tickets,
  };
}

async function auditLog({ page = 1, limit = 50 }) {
  const lim = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const pg = Math.max(Number(page) || 1, 1);
  const [items, total] = await Promise.all([
    AdminLog.find({}).sort({ createdAt: -1 }).skip((pg - 1) * lim).limit(lim),
    AdminLog.countDocuments({}),
  ]);
  return { items, total, page: pg, limit: lim };
}

async function writeLog(entry) {
  try {
    await AdminLog.create(entry);
  } catch (err) {
    console.error('[admin] audit log write failed', err.message);
  }
}

// ---------------------------------------------------------------- settings

const PRIZE_KEYS = ['prizeLkr', 'prizeChipsOverride', 'lkrPerChipOverride', 'prizeMode', 'poolPercent', 'poolSeedChips'];

/**
 * Re-apply round length / prize to a session's running round after its
 * settings changed. `keys` = the settings that changed for this session.
 */
async function applySettingsToRound(io, session, state, keys) {
  const cfg = settingsService.effectiveFor(session);
  if (keys.includes('intervalMs') && !state.paused) {
    const start = new Date(state.sessionStartTime || Date.now()).getTime();
    const deadline = new Date(Math.max(start + cfg.intervalMs, Date.now() + 1000));
    await setDeadlineInternal(io, state.gameSessionUuid, state, deadline);
  }
  if (PRIZE_KEYS.some((k) => keys.includes(k))) {
    // ticketRevenue is kept, so a round switched to pool mode counts the
    // tickets already sold.
    await GameState.updateOne({ _id: state._id }, { $set: await gameService.computePrize(cfg) });
    await gameService.recalcPool(state._id);
  }
  // Switched on (or the grid shrunk) while every number is already taken.
  if (keys.includes('endWhenSoldOut') || keys.includes('numberCount')) {
    gameService.maybeEndSoldOut({ session, state }, io);
  }
}

async function updateSettings({ io, patch, applyToCurrentRounds }) {
  const before = settingsService.getEffective();
  const effective = await settingsService.update(patch);
  if (applyToCurrentRounds) {
    const active = await GameState.find({ completed: false });
    const sessions = await GameSession.find({ gameSessionUuid: { $in: active.map((s) => s.gameSessionUuid) } });
    const byId = new Map(sessions.map((s) => [s.gameSessionUuid, s]));
    for (const state of active) {
      const session = byId.get(state.gameSessionUuid);
      // A session with its own value for a key ignores the global change.
      const own = settingsService.sessionOverrides(session);
      const keys = Object.keys(patch || {}).filter((k) => !(k in own));
      if (keys.length) await applySettingsToRound(io, session, state, keys);
    }
  }
  // Price, grid size, limits, sales switch etc. show up on the next state push.
  await broadcastAll(io);
  return { before, effective };
}

function sessionSettingsView(session) {
  const global = settingsService.getEffective();
  const effective = settingsService.effectiveFor(session);
  return {
    keys: settingsService.SESSION_KEYS,
    overrides: settingsService.sessionOverrides(session),
    effective: Object.fromEntries(settingsService.SESSION_KEYS.map((k) => [k, effective[k]])),
    global: Object.fromEntries(settingsService.SESSION_KEYS.map((k) => [k, global[k]])),
  };
}

/**
 * Change one session's own settings. `patch` sets overrides, `reset` (array
 * of keys, or true for all) drops overrides so those keys follow global again.
 */
async function updateSessionSettings({ io, gameSessionUuid, patch, reset, applyToCurrentRound }) {
  const session = await GameSession.findOne({ gameSessionUuid });
  if (!session) throw httpError(404, 'Session not found');
  const clean = patch && Object.keys(patch).length ? settingsService.validateSession(patch) : {};
  const before = settingsService.effectiveFor(session);
  const next = { ...settingsService.sessionOverrides(session), ...clean };
  const resetKeys = reset === true ? Object.keys(next) : Array.isArray(reset) ? reset : [];
  for (const k of resetKeys) delete next[k];
  session.settings = next;
  session.markModified('settings');
  await session.save();

  const after = settingsService.effectiveFor(session);
  const changed = settingsService.SESSION_KEYS.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  if (applyToCurrentRound && changed.length) {
    const state = await GameState.findOne({ gameSessionUuid, completed: false }).sort({ createdAt: -1 });
    if (state) await applySettingsToRound(io, session, state, changed);
  }
  await broadcastSession(io, gameSessionUuid);
  return { changed, settings: sessionSettingsView(session) };
}

async function resetSettings({ io, keys }) {
  const effective = await settingsService.reset(keys);
  await broadcastAll(io);
  return { effective };
}

async function setAnnouncement({ io, message, type, active }) {
  const ann = await settingsService.setAnnouncement({ message, type, active });
  if (io) io.emit('game:announcement', ann);
  return ann;
}

module.exports = {
  setDefaultGame,
  overview,
  sessionDetail,
  endRound,
  adjustTime,
  setTime,
  pauseRound,
  resumeRound,
  restartRound,
  setRoundPrize,
  setRiggedWinner,
  lockPurchases,
  removePurchase,
  grantNumber,
  addPlayer,
  removePlayer,
  renamePlayer,
  createSession,
  setSessionListed,
  renameSession,
  closeSession,
  reopenSession,
  history,
  playerLookup,
  auditLog,
  writeLog,
  updateSettings,
  updateSessionSettings,
  resetSettings,
  setAnnouncement,
  broadcastSession,
};
