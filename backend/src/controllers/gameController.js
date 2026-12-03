const gameService = require('../services/gameService');
const GameHistory = require('../models/GameHistory');
const GameSession = require('../models/GameSession');

async function getCurrent(req, res) {
  const { gameSessionUuid } = req.query;
  if (!gameSessionUuid) {
    return res.status(400).json({ status: false, message: 'gameSessionUuid is required' });
  }
  const found = await gameService.getActiveStateBySessionUuid(gameSessionUuid);
  if (!found) {
    return res.status(404).json({ status: false, message: 'Session not found' });
  }
  res.json({
    status: true,
    payload: gameService.buildPublicState(found.session, found.state),
  });
}

// Latest active round across all sessions — used by spectators arriving
// without uuid/gameSessionUuid query params.
async function getLatest(req, res) {
  const found = await gameService.getSpectatorState();
  if (!found) {
    return res.status(404).json({ status: false, message: 'No active round found' });
  }
  res.json({
    status: true,
    payload: gameService.buildPublicState(found.session, found.state),
  });
}

// Sessions players can switch between (admin "Show in game"), plus the
// caller's own (possibly unlisted) rooms: ?include=a,b
async function listSessions(req, res) {
  const include =
    typeof req.query.include === 'string'
      ? req.query.include.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5)
      : [];
  res.json({ status: true, payload: await gameService.listPublicSessions(include) });
}

async function purchase(req, res) {
  const io = req.app.get('io');
  const { gameSessionUuid, uuid, sessionToken, number } = req.body || {};
  // uuid is NOT required — sessionToken supersedes it, and gameService resolves
  // whichever identity it is allowed to trust.
  if (!gameSessionUuid || number === undefined) {
    return res.status(400).json({
      status: false,
      message: 'gameSessionUuid and number are required',
    });
  }
  try {
    const result = await gameService.purchaseNumber({
      gameSessionUuid,
      userUuid: uuid,
      sessionToken,
      number,
      io,
    });
    const room = `game_session_${gameSessionUuid}`;
    io.to(room).emit('game:update', gameService.buildPublicState(result.session, result.state));
    res.json({
      status: true,
      message: 'Purchase successful',
      payload: {
        number: Number(number),
        balance: result.balance,
        poolAmount: result.state.poolAmount,
        deadline: result.state.deadline,
      },
    });
  } catch (err) {
    res.status(err.status || 500).json({
      status: false,
      message: err.message,
      code: err.code,
    });
  }
}

// Operator action: settle the current round now (draw a winner and pay out,
// exactly as when the deadline passes) and start a fresh round.
async function endRound(req, res) {
  const io = req.app.get('io');
  let { gameSessionUuid } = req.body || {};
  if (!gameSessionUuid) {
    const latest = await gameService.getLatestActiveState();
    if (!latest) {
      return res.status(404).json({ status: false, message: 'No active round found' });
    }
    gameSessionUuid = latest.session.gameSessionUuid;
  }

  const result = await gameService.pickWinnerAndComplete({ gameSessionUuid, io, force: true });
  if (!result) {
    return res.status(404).json({ status: false, message: 'Session or active round not found' });
  }
  res.json({
    status: true,
    message: 'Round ended and a new round started',
    payload: {
      gameSessionUuid,
      endedRoundId: result.endedRoundId,
      winner: result.winner,
      winningNumber: result.winningNumber,
      poolAmount: result.poolAmount,
      newRound: result.newRound,
    },
  });
}

async function history(req, res) {
  const { gameSessionUuid, limit = 20, winnersOnly } = req.query;
  const filter = gameSessionUuid ? { gameSessionUuid } : {};
  // Filter before the limit, so a run of empty rounds can't push every
  // winner out of the page. Keeps open draws that hit an unsold number.
  if (winnersOnly === '1' || winnersOnly === 'true') {
    filter.$or = [{ winnerUuid: { $ne: null } }, { winningNumber: { $ne: null } }];
  }
  const records = await GameHistory.find(filter)
    .sort({ completedAt: -1 })
    .limit(Math.min(Number(limit) || 20, 100));
  res.json({ status: true, payload: records });
}

async function getStatus(req, res) {
  const GameState = require('../models/GameState');

  const state = await GameState.findOne({ completed: false }).sort({ createdAt: -1 });
  if (!state) {
    return res.status(404).json({ status: false, message: 'No active round found' });
  }

  const remainingMs = gameService.remainingMsFor(state);

  res.json({
    status: true,
    payload: {
      gameSessionUuid: state.gameSessionUuid,
      roundId: state.roundId,
      poolAmount: state.poolAmount,
      deadline: state.deadline,
      remainingMs,
      remainingSeconds: remainingMs != null ? Math.ceil(remainingMs / 1000) : null,
      timerStarted: state.timerStarted,
      paused: Boolean(state.paused),
    },
  });
}

async function getTopWinner(req, res) {
  const record = await GameHistory.findOne({ winnerUuid: { $ne: null } })
    .sort({ poolAmount: -1, completedAt: -1 });
  if (!record) {
    return res.status(404).json({ status: false, message: 'No winners yet' });
  }

  const session = await GameSession.findOne(
    { gameSessionUuid: record.gameSessionUuid, 'players.uuid': record.winnerUuid },
    { 'players.$': 1 }
  );
  const profileImage = session?.players?.[0]?.profileImage || '';

  res.json({
    status: true,
    payload: {
      winnerUuid: record.winnerUuid,
      winnerName: record.winnerName,
      profileImage,
      winningNumber: record.winningNumber,
      poolAmount: record.poolAmount,
      prizeLkr: record.prizeLkr,
      roundId: record.roundId,
      gameSessionUuid: record.gameSessionUuid,
      completedAt: record.completedAt,
    },
  });
}

module.exports = { getCurrent, getLatest, listSessions, purchase, history, getStatus, getTopWinner, endRound };
