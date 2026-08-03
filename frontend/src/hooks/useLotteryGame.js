import { useCallback, useEffect, useRef, useState } from 'react';
import { getSocket } from '../services/socket';
import { getCurrentGame, getLatestGame, getWalletBalance } from '../services/api';
import {
  expectsPlatformTicket,
  getSessionToken,
  sessionTokenPromise,
  waitForSessionToken,
} from '../services/session';

export function useLotteryGame({ uuid, gameSessionUuid, spectator = false, onWinner, onPurchaseError, onPurchaseSuccess, onSessionMissing, onPlayerJoined }) {
  const [connected, setConnected] = useState(false);
  const [state, setState] = useState(null);
  const [remainingMs, setRemainingMs] = useState(null);
  const [balance, setBalance] = useState(null);
  const [onlineCount, setOnlineCount] = useState(1);
  const [pendingNumbers, setPendingNumbers] = useState(new Set());
  const [recentlyPurchased, setRecentlyPurchased] = useState(null);
  // Nothing to wait for outside the platform iframe, so treat that as ready.
  const [sessionReady, setSessionReady] = useState(
    () => !expectsPlatformTicket() || Boolean(getSessionToken())
  );
  const onWinnerRef = useRef(onWinner);
  const onPurchaseErrorRef = useRef(onPurchaseError);
  const onPurchaseSuccessRef = useRef(onPurchaseSuccess);
  const onSessionMissingRef = useRef(onSessionMissing);
  const onPlayerJoinedRef = useRef(onPlayerJoined);

  useEffect(() => {
    onWinnerRef.current = onWinner;
    onPurchaseErrorRef.current = onPurchaseError;
    onPurchaseSuccessRef.current = onPurchaseSuccess;
    onSessionMissingRef.current = onSessionMissing;
    onPlayerJoinedRef.current = onPlayerJoined;
  });

  useEffect(() => {
    if (sessionReady) return undefined;
    let cancelled = false;
    sessionTokenPromise.then(() => {
      if (!cancelled) setSessionReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [sessionReady]);

  const refreshBalance = useCallback(async () => {
    if (!uuid) return;
    try {
      const b = await getWalletBalance(uuid);
      setBalance(b);
    } catch (err) {
      console.warn('balance fetch failed', err.message);
    }
  }, [uuid]);

  useEffect(() => {
    if (!spectator && (!uuid || !gameSessionUuid)) return undefined;

    const socket = getSocket();
    let cancelled = false;
    // In spectator mode the session uuid is discovered from /game/latest.
    const watchTarget = { current: gameSessionUuid || null };

    const watchSession = (sid) => {
      socket.emit('session:watch', { gameSessionUuid: sid }, (resp) => {
        if (resp?.status && resp.state && !cancelled) setState(resp.state);
      });
    };

    const handleConnect = () => {
      setConnected(true);
      if (spectator) {
        if (watchTarget.current) watchSession(watchTarget.current);
        return;
      }
      socket.emit(
        'session:join',
        { uuid, gameSessionUuid },
        (resp) => {
          if (!resp?.status) {
            onSessionMissingRef.current?.(resp?.message || 'session_not_found');
          } else if (resp.state) {
            setState(resp.state);
          }
        }
      );
    };

    const handleDisconnect = () => setConnected(false);
    const handleSessionJoined = ({ state: s }) => { if (s) setState(s); };
    const handleSessionMissing = (info) => onSessionMissingRef.current?.(info?.reason || 'session_not_found');
    const handleUpdate = (next) => {
      setState(next);
      setPendingNumbers((prev) => {
        if (prev.size === 0) return prev;
        const cloned = new Set(prev);
        next.numbers
          .filter((n) => n.purchased)
          .forEach((n) => cloned.delete(n.number));
        return cloned;
      });
    };
    const handleTimer = ({ remainingMs: ms }) => setRemainingMs(ms);
    const handleWinner = (info) => {
      onWinnerRef.current?.(info);
      refreshBalance();
    };
    const handleReset = (next) => {
      setState(next);
      setRemainingMs(null);
      setPendingNumbers(new Set());
      setRecentlyPurchased(null);
    };
    const handleConnCount = ({ count }) => setOnlineCount(count);
    const handlePurchaseSuccess = (info) => {
      setRecentlyPurchased(info.number);
      setBalance(info.balance);
      setPendingNumbers((prev) => {
        const cloned = new Set(prev);
        cloned.delete(info.number);
        return cloned;
      });
      onPurchaseSuccessRef.current?.(info);
      setTimeout(() => setRecentlyPurchased(null), 1500);
    };
    const handlePurchaseError = (err) => {
      setPendingNumbers((prev) => {
        if (err?.number == null) return prev;
        const cloned = new Set(prev);
        cloned.delete(err.number);
        return cloned;
      });
      onPurchaseErrorRef.current?.(err);
    };
    const handlePlayerJoined = (player) => onPlayerJoinedRef.current?.(player);

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('session:joined', handleSessionJoined);
    socket.on('session:not_found', handleSessionMissing);
    socket.on('game:update', handleUpdate);
    socket.on('game:timer', handleTimer);
    socket.on('game:winner', handleWinner);
    socket.on('game:reset', handleReset);
    socket.on('connection:count', handleConnCount);
    socket.on('purchase:success', handlePurchaseSuccess);
    socket.on('purchase:error', handlePurchaseError);
    socket.on('player:joined', handlePlayerJoined);

    if (!socket.connected) socket.connect();
    else handleConnect();

    let retryId = null;
    if (spectator) {
      const fetchLatest = () => {
        if (watchTarget.current) {
          if (retryId) { clearInterval(retryId); retryId = null; }
          return;
        }
        getLatestGame()
          .then((s) => {
            if (!s || cancelled) return;
            if (retryId) { clearInterval(retryId); retryId = null; }
            watchTarget.current = s.gameSessionUuid;
            setState((prev) => prev || s);
            if (socket.connected) watchSession(s.gameSessionUuid);
          })
          .catch(() => {});
      };
      fetchLatest();
      // No active round yet — keep checking until one starts.
      retryId = setInterval(fetchLatest, 10000);
    } else {
      getCurrentGame(gameSessionUuid)
        .then((s) => { if (s && !cancelled) setState((prev) => prev || s); })
        .catch(() => {});
      refreshBalance();
    }

    return () => {
      cancelled = true;
      if (retryId) clearInterval(retryId);
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('session:joined', handleSessionJoined);
      socket.off('session:not_found', handleSessionMissing);
      socket.off('game:update', handleUpdate);
      socket.off('game:timer', handleTimer);
      socket.off('game:winner', handleWinner);
      socket.off('game:reset', handleReset);
      socket.off('connection:count', handleConnCount);
      socket.off('purchase:success', handlePurchaseSuccess);
      socket.off('purchase:error', handlePurchaseError);
      socket.off('player:joined', handlePlayerJoined);
    };
  }, [uuid, gameSessionUuid, spectator, refreshBalance]);

  // local 1s tick to smooth out timer between server pushes
  useEffect(() => {
    if (remainingMs == null) return undefined;
    if (remainingMs <= 0) return undefined;
    const id = setInterval(() => {
      setRemainingMs((prev) => (prev == null ? prev : Math.max(prev - 1000, 0)));
    }, 1000);
    return () => clearInterval(id);
  }, [remainingMs]);

  const purchase = useCallback(
    async (number) => {
      const socket = getSocket();
      setPendingNumbers((prev) => new Set(prev).add(number));

      // The ticket exchange may still be in flight if the player clicks right
      // after load — wait it out rather than sending a purchase the backend
      // can't attribute to anyone.
      const sessionToken = await waitForSessionToken();
      if (!sessionToken && expectsPlatformTicket()) {
        setPendingNumbers((prev) => {
          const cloned = new Set(prev);
          cloned.delete(number);
          return cloned;
        });
        onPurchaseErrorRef.current?.({
          number,
          code: 'SESSION_NOT_READY',
          message: 'Could not verify your GameOn session. Please reload the game.',
        });
        return;
      }

      socket.emit(
        'purchase:request',
        { uuid, sessionToken, gameSessionUuid, number },
        () => {}
      );
    },
    [uuid, gameSessionUuid]
  );

  return {
    connected,
    state,
    remainingMs,
    balance,
    onlineCount,
    pendingNumbers,
    recentlyPurchased,
    sessionReady,
    purchase,
    refreshBalance,
  };
}
