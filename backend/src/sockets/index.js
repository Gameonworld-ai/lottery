const { Server } = require('socket.io');
const config = require('../config');
const gameService = require('../services/gameService');
const GameSession = require('../models/GameSession');

const sessionConnections = new Map();

function bumpCount(gameSessionUuid, delta) {
  const next = (sessionConnections.get(gameSessionUuid) || 0) + delta;
  if (next <= 0) sessionConnections.delete(gameSessionUuid);
  else sessionConnections.set(gameSessionUuid, next);
  return Math.max(next, 0);
}

function attachSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: config.socketCorsOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingInterval: 20000,
    pingTimeout: 25000,
  });

  io.on('connection', (socket) => {
    let joinedSession = null;
    let userUuid = null;

    // A socket follows ONE session at a time: switching sessions in the game
    // leaves the previous room, so its broadcasts stop arriving here.
    const leaveCurrent = (exceptId) => {
      for (const r of socket.rooms) {
        if (r.startsWith('game_session_') && r !== `game_session_${exceptId}`) socket.leave(r);
      }
      if (joinedSession && joinedSession !== exceptId) {
        const prev = joinedSession;
        const count = bumpCount(prev, -1);
        io.to(`game_session_${prev}`).emit('connection:count', { gameSessionUuid: prev, count });
        io.to(`game_session_${prev}`).emit('player:left', { uuid: userUuid });
        joinedSession = null;
      }
    };

    socket.on('session:join', async (payload, ack) => {
      try {
        const { uuid, gameSessionUuid, name, profileImage } = payload || {};
        if (!uuid || !gameSessionUuid) {
          socket.emit('session:not_found', { reason: 'missing_credentials' });
          if (ack) ack({ status: false, message: 'uuid and gameSessionUuid are required' });
          return;
        }
        const session = await GameSession.findOne({ gameSessionUuid });
        if (!session) {
          socket.emit('session:not_found', { gameSessionUuid });
          if (ack) ack({ status: false, message: 'session_not_found' });
          return;
        }

        // Listed sessions seat any already-registered player on join.
        const player = await gameService.ensureListedMember(session, uuid);
        if (!player) {
          // Players must be pre-registered via createRoomV2.
          socket.emit('session:not_found', { reason: 'user_not_in_session', gameSessionUuid });
          if (ack) ack({ status: false, message: 'user_not_in_session' });
          return;
        }

        const room = `game_session_${gameSessionUuid}`;
        const rejoin = joinedSession === gameSessionUuid;
        leaveCurrent(gameSessionUuid);
        socket.join(room);
        joinedSession = gameSessionUuid;
        userUuid = uuid;
        const count = rejoin ? sessionConnections.get(gameSessionUuid) || 1 : bumpCount(gameSessionUuid, 1);

        const found = await gameService.getActiveStateBySessionUuid(gameSessionUuid);
        const publicState = found
          ? gameService.buildPublicState(found.session, found.state)
          : null;

        if (publicState && (found.state.deadline || found.state.paused)) {
          socket.emit('game:timer', gameService.buildTimerPayload(gameSessionUuid, found.state));
        }

        socket.emit('session:joined', { uuid, gameSessionUuid, state: publicState });
        io.to(room).emit('player:joined', { uuid, name: player.name, profileImage: player.profileImage });
        io.to(room).emit('connection:count', { gameSessionUuid, count });

        if (ack) ack({ status: true, state: publicState });
      } catch (err) {
        console.error('[socket] session:join error', err);
        if (ack) ack({ status: false, message: err.message });
      }
    });

    // Spectator join: receives live room broadcasts (game:update, game:timer,
    // game:winner, game:reset) without being a registered player. Spectators
    // are excluded from the connection count and player:joined/left events.
    socket.on('session:watch', async (payload, ack) => {
      try {
        const { gameSessionUuid } = payload || {};
        if (!gameSessionUuid) {
          if (ack) ack({ status: false, message: 'gameSessionUuid is required' });
          return;
        }
        const found = await gameService.getActiveStateBySessionUuid(gameSessionUuid);
        if (!found) {
          socket.emit('session:not_found', { gameSessionUuid });
          if (ack) ack({ status: false, message: 'session_not_found' });
          return;
        }

        leaveCurrent(gameSessionUuid);
        socket.join(`game_session_${gameSessionUuid}`);
        const publicState = gameService.buildPublicState(found.session, found.state);

        if (found.state.deadline || found.state.paused) {
          socket.emit('game:timer', gameService.buildTimerPayload(gameSessionUuid, found.state));
        }

        if (ack) ack({ status: true, state: publicState });
      } catch (err) {
        console.error('[socket] session:watch error', err);
        if (ack) ack({ status: false, message: err.message });
      }
    });

    socket.on('purchase:request', async (payload, ack) => {
      try {
        const { uuid, sessionToken, gameSessionUuid, number } = payload || {};
        // A socket payload is as forgeable as an HTTP body, so `uuid` alone
        // proves nothing — gameService resolves the real buyer from
        // sessionToken and only falls back to uuid when configured to.
        if (!gameSessionUuid || number === undefined) {
          const msg = 'gameSessionUuid and number are required';
          socket.emit('purchase:error', { message: msg, number });
          if (ack) ack({ status: false, message: msg });
          return;
        }
        const result = await gameService.purchaseNumber({
          gameSessionUuid,
          userUuid: uuid,
          sessionToken,
          number,
          io,
        });
        const room = `game_session_${gameSessionUuid}`;
        io.to(room).emit(
          'game:update',
          gameService.buildPublicState(result.session, result.state)
        );
        socket.emit('purchase:success', {
          number: Number(number),
          balance: result.balance,
          poolAmount: result.state.poolAmount,
          deadline: result.state.deadline,
        });
        if (ack)
          ack({
            status: true,
            balance: result.balance,
            poolAmount: result.state.poolAmount,
          });
      } catch (err) {
        socket.emit('purchase:error', {
          message: err.message,
          code: err.code,
          number: payload?.number,
        });
        if (ack) ack({ status: false, message: err.message, code: err.code });
      }
    });

    socket.on('disconnect', () => {
      if (joinedSession) {
        const count = bumpCount(joinedSession, -1);
        const room = `game_session_${joinedSession}`;
        io.to(room).emit('connection:count', { gameSessionUuid: joinedSession, count });
        io.to(room).emit('player:left', { uuid: userUuid });
      }
    });
  });

  return io;
}

function getConnectionCount(gameSessionUuid) {
  return sessionConnections.get(gameSessionUuid) || 0;
}

function getAllConnectionCounts() {
  return Object.fromEntries(sessionConnections);
}

module.exports = { attachSocket, getConnectionCount, getAllConnectionCounts };
