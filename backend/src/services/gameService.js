const { v4: uuidv4 } = require('uuid');
const GameSession = require('../models/GameSession');
const GameState = require('../models/GameState');
const GameHistory = require('../models/GameHistory');
const NumberPurchase = require('../models/NumberPurchase');
const walletService = require('./walletService');
const config = require('../config');
const axios = require('axios');

const sessionTimers = new Map();
const tickIntervals = new Map();

function buildJoinLinks(gameSessionUuid, players) {
  return (players || []).map(
    (p) =>
      `${config.frontendUrl}/?uuid=${encodeURIComponent(p.uuid)}&gameSessionUuid=${encodeURIComponent(
        gameSessionUuid
      )}`
  );
}

function buildGridState(state) {
  const taken = new Map();
  for (const p of state.purchasedNumbers) taken.set(p.number, p);
  const numbers = [];
  for (let n = 1; n <= config.game.numberCount; n += 1) {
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

function buildPublicState(session, state) {
  return {
    gameSessionUuid: session.gameSessionUuid,
    roomName: session.name,
    gameStateId: state._id,
    roundId: state.roundId,
    deadline: state.deadline,
    sessionStartTime: state.sessionStartTime,
    poolAmount: state.poolAmount,
    timerStarted: state.timerStarted,
    numbers: buildGridState(state),
    players: session.players,
    intervalMs: config.game.intervalMs,
    numberPrice: config.game.numberPrice,
    numberCount: config.game.numberCount,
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

async function createRoomV2({ room, players = [] }) {
  if (!room?.name || !room?.gameSessionUuid) {
    const err = new Error('room.name and room.gameSessionUuid are required');
    err.status = 400;
    throw err;
  }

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
      state = await GameState.create({
        gameSessionUuid: existing.gameSessionUuid,
        roundId: uuidv4(),
        purchasedNumbers: [],
        deadline: null,
        sessionStartTime: new Date(),
        poolAmount: 0,
        timerStarted: false,
        completed: false,
      });
      existing.gameStateId = state._id;
      await existing.save();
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

  const state = await GameState.create({
    gameSessionUuid: session.gameSessionUuid,
    roundId: uuidv4(),
    purchasedNumbers: [],
    deadline: null,
    sessionStartTime: new Date(),
    poolAmount: 0,
    timerStarted: false,
    completed: false,
  });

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

async function purchaseNumber({ gameSessionUuid, userUuid, number, io }) {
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
  if (
    !Number.isInteger(numericNumber) ||
    numericNumber < 1 ||
    numericNumber > config.game.numberCount
  ) {
    const err = new Error(`Number must be between 1 and ${config.game.numberCount}`);
    err.status = 400;
    throw err;
  }

  if (state.purchasedNumbers.some((p) => p.number === numericNumber)) {
    const err = new Error('Number already purchased');
    err.status = 409;
    throw err;
  }

  const debitResult = await walletService.debit(userUuid, config.game.numberPrice, {
    gameSessionUuid,
    roundId: state.roundId,
    number: numericNumber,
    reason: 'lottery_ticket',
  });

  let purchaseRecord;
  try {
    purchaseRecord = await NumberPurchase.create({
      gameSessionUuid,
      roundId: state.roundId,
      number: numericNumber,
      userUuid,
      userName: player.name,
      amount: config.game.numberPrice,
    });

    try {
      const payload = {
        sessionUuid: state.roundId,
        userUuid,
        gameSessionUuid,
        amount: config.game.numberPrice,
      };
      await axios.post(
        `${config.gameonBackendUrl}/api/sdk/v1/game-session/create-user-game-sessionv2`,
        payload
      );
    } catch (apiErr) {
      console.error('[gameService] game-session/create-user-game-sessionv2 API call failed:', apiErr.message);
    }
  } catch (e) {
    await walletService.credit(userUuid, config.game.numberPrice, {
      gameSessionUuid,
      roundId: state.roundId,
      reason: 'rollback_purchase_failed',
    });
    const err = new Error('Number was just purchased by another user');
    err.status = 409;
    throw err;
  }

  const update = {
    $push: {
      purchasedNumbers: {
        number: numericNumber,
        userUuid,
        userName: player.name,
        purchasedAt: new Date(),
      },
    },
    $inc: { poolAmount: config.game.numberPrice },
  };

  let timerJustStarted = false;
  if (!state.timerStarted) {
    update.$set = {
      timerStarted: true,
      sessionStartTime: new Date(),
      deadline: new Date(Date.now() + config.game.intervalMs),
    };
    timerJustStarted = true;
  }

  const updatedState = await GameState.findByIdAndUpdate(state._id, update, { new: true });

  if (timerJustStarted && io) {
    scheduleSessionTimer({ gameSessionUuid, deadline: updatedState.deadline, io });
    startBroadcastTicker({ gameSessionUuid, io });
  }

  return {
    state: updatedState,
    session,
    purchase: purchaseRecord,
    balance: debitResult.balance,
    timerStarted: timerJustStarted,
  };
}

async function pickWinnerAndComplete({ gameSessionUuid, io }) {
  const found = await getActiveStateBySessionUuid(gameSessionUuid);
  if (!found) return null;
  const { session, state } = found;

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

    try {
      const userBets = {};
      for (const p of state.purchasedNumbers) {
        if (!userBets[p.userUuid]) userBets[p.userUuid] = 0;
        userBets[p.userUuid] += config.game.numberPrice;
      }

      const bettorUuids = Object.keys(userBets);
      if (bettorUuids.length === 1) {
        await walletService.updateUserCoinAction(bettorUuids[0], 'WON', 0, state.roundId);
      } else {
        for (const [uuid, betAmount] of Object.entries(userBets)) {
          if (uuid === winner.uuid) {
            const amountWon = state.poolAmount - betAmount;
            await walletService.updateUserCoinAction(uuid, 'WON', amountWon, state.roundId);
          } else {
            await walletService.updateUserCoinAction(uuid, 'CAPTURE', betAmount, state.roundId);
          }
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
    totalPurchases: state.purchasedNumbers.length,
    purchases: state.purchasedNumbers,
    completedAt: new Date(),
  });

  state.completed = true;
  await state.save();

  const newState = await GameState.create({
    gameSessionUuid,
    roundId: uuidv4(),
    purchasedNumbers: [],
    deadline: null,
    sessionStartTime: new Date(),
    poolAmount: 0,
    timerStarted: false,
    completed: false,
  });

  session.gameStateId = newState._id;
  await session.save();

  if (io) {
    const room = `game_session_${gameSessionUuid}`;
    io.to(room).emit('game:winner', {
      winner,
      winningNumber,
      poolAmount: state.poolAmount,
      roundId: state.roundId,
    });

    setTimeout(async () => {
      const fresh = await getActiveStateBySessionUuid(gameSessionUuid);
      if (!fresh) return;
      io.to(room).emit('game:reset', buildPublicState(fresh.session, fresh.state));
    }, 5000);
  }

  stopSessionTimer(gameSessionUuid);
  stopBroadcastTicker(gameSessionUuid);

  return { winner, winningNumber, poolAmount: state.poolAmount };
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
  const activeStates = await GameState.find({ completed: false, timerStarted: true });
  for (const state of activeStates) {
    if (!state.deadline) continue;
    const ms = new Date(state.deadline).getTime() - Date.now();
    if (ms <= 0) {
      pickWinnerAndComplete({ gameSessionUuid: state.gameSessionUuid, io }).catch((err) =>
        console.error('[gameService] rehydrate winner failed', err)
      );
    } else {
      scheduleSessionTimer({
        gameSessionUuid: state.gameSessionUuid,
        deadline: state.deadline,
        io,
      });
      startBroadcastTicker({ gameSessionUuid: state.gameSessionUuid, io });
    }
  }
  console.log(`[gameService] rehydrated ${activeStates.length} active timer(s)`);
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
  purchaseNumber,
  pickWinnerAndComplete,
  scheduleSessionTimer,
  startBroadcastTicker,
  rehydrateTimers,
  addPlayerToSession,
  buildPublicState,
  buildJoinLinks,
};
