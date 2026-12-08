import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { TopBar } from './components/TopBar';
import { PromoBanner } from './components/PromoBanner';
import { Hero } from './components/Hero';
import { Sidebar } from './components/Sidebar';
import { NumberGrid } from './components/NumberGrid';
import { PurchaseModal } from './components/PurchaseModal';
import { WinnerModal } from './components/WinnerModal';
import { LoserModal } from './components/LoserModal';
import { Toasts } from './components/Toasts';
import { JoinPrompt } from './components/JoinPrompt';
import { AdminBanner } from './components/AdminBanner';
import { SessionSwitcher } from './components/SessionSwitcher';
import { useLotteryGame } from './hooks/useLotteryGame';
import { useToasts } from './hooks/useToasts';
import { readSessionParams } from './utils/url';
import { getSessions } from './services/api';
import { useT } from './i18n/index.jsx';
import { useCurrency } from './currency/index.jsx';
import { isWeeklySession, WEEKLY_BANNER_SRC } from './utils/weekly';

const APP_NAME = import.meta.env.VITE_APP_NAME || 'Lottery Game';
const LOGIN_REDIRECT_URL =
  import.meta.env.VITE_LOGIN_REDIRECT_URL ||
  'https://gameonworld.ai/?showLogin=true&callbackUrl=%2Fgame%2F40';

// Asks the host page to open the gameonworld login.
function goToLogin() {
  window.parent.postMessage({ type: 'showLogin', url: LOGIN_REDIRECT_URL }, '*');
}

function GameRoom({ uuid, gameSessionUuid: initialSession, homeId, spectator = false }) {
  const t = useT();
  // The session being played/watched; the switcher changes it without a reload.
  const [gameSessionUuid, setGameSessionUuid] = useState(initialSession || null);
  const { fmt, fmtLkr } = useCurrency();
  const [purchaseTarget, setPurchaseTarget] = useState(null);
  const [winnerInfo, setWinnerInfo] = useState(null);
  const [testModal, setTestModal] = useState(null);
  const [sessionError, setSessionError] = useState(null);
  const { toasts, push, dismiss } = useToasts();
  // Whether this is the Weekly game — kept in state because the winner toast
  // handler is created before the game state it depends on.
  const [weekly, setWeekly] = useState(false);

  const handleWinner = useCallback(
    (info) => {
      setWinnerInfo(info);
      setPurchaseTarget(null);
      const isYou = info?.winner?.uuid === uuid;
      push({
        type: isYou ? 'success' : 'info',
        title: isYou ? t('app.youWon') : t('app.roundComplete'),
        message: info?.winner
          ? t('app.tookHome', {
              name: isYou ? t('common.you') : info.winner.name,
              amount: weekly
                ? t('prize.goldCoin')
                : info.prizeLkr != null
                ? fmtLkr(info.prizeLkr)
                : fmt(info.poolAmount),
            })
          : info?.winningNumber != null
          ? t('winner.unsoldNumberDrawn', { number: info.winningNumber })
          : t('app.noTicketsPurchased'),
        duration: 5000,
      });
    },
    [uuid, push, t, fmt, fmtLkr, weekly]
  );

  const handlePurchaseError = useCallback(
    (err) => {
      push({
        type: 'error',
        title: t('app.purchaseFailed'),
        message: err?.message || t('app.somethingWrong'),
      });
    },
    [push, t]
  );

  const handlePurchaseSuccess = useCallback(
    (info) => {
      push({
        type: 'success',
        title: t('app.ticketLockedIn'),
        message: t('app.youBoughtNumber', { number: info.number }),
      });
    },
    [push, t]
  );

  const handleSessionMissing = useCallback((reason) => {
    // Spectators have no credentials; the hook keeps polling for the latest
    // round instead of surfacing a join error.
    if (spectator) return;
    if (reason === 'missing_credentials') {
      setSessionError(t('app.missingCredentials'));
    } else if (reason === 'user_not_in_session') {
      setSessionError(t('app.userNotInSession'));
    } else {
      setSessionError(t('app.sessionNotFound'));
    }
  }, [spectator, t]);

  const handlePlayerJoined = useCallback(
    (player) => {
      if (player.uuid === uuid) return;
      push({
        type: 'info',
        title: t('app.newPlayerJoined'),
        message: player.name || t('app.challengerAppeared'),
        duration: 2500,
      });
    },
    [uuid, push, t]
  );

  const game = useLotteryGame({
    uuid,
    gameSessionUuid: gameSessionUuid || undefined,
    spectator,
    onWinner: handleWinner,
    onPurchaseError: handlePurchaseError,
    onPurchaseSuccess: handlePurchaseSuccess,
    onSessionMissing: handleSessionMissing,
    onPlayerJoined: handlePlayerJoined,
  });

  const isWeekly = isWeeklySession(game.state?.roomName);
  useEffect(() => setWeekly(isWeekly), [isWeekly]);

  // Spectators without a chosen session watch whatever /game/latest picked.
  const currentSession = gameSessionUuid || game.state?.gameSessionUuid || null;
  // Just switched: the board still shows the previous session until the
  // new one's state arrives — don't let anyone buy from it.
  const switching = Boolean(gameSessionUuid && game.state && game.state.gameSessionUuid !== gameSessionUuid);

  const switchSession = useCallback(
    (id) => {
      if (!id || id === currentSession) return;
      setGameSessionUuid(id);
      setPurchaseTarget(null);
      setWinnerInfo(null);
      setSessionError(null);
      // Keep the choice on reload / when the link is shared.
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('gameSessionUuid', id);
        // The launch ?type= picked the first game only; the switch wins now.
        url.searchParams.delete('type');
        window.history.replaceState(null, '', url);
      } catch {
        // URL API unavailable — the switch still works, it just isn't remembered.
      }
    },
    [currentSession]
  );

  const me = useMemo(
    () => game.state?.players?.find((p) => p.uuid === uuid),
    [game.state, uuid]
  );

  const handleSelect = useCallback(
    (tile) => {
      if (tile.purchased || switching) return;
      if (spectator) {
        goToLogin();
        return;
      }
      if (game.paused || game.state?.purchasesEnabled === false) {
        push({
          type: 'error',
          title: game.paused ? t('app.roundPaused') : t('app.salesPaused'),
          message: game.paused ? t('app.roundPausedMessage') : t('app.salesPausedMessage'),
        });
        return;
      }
      const maxPerUser =
        game.state?.maxNumbersPerUser ?? (game.state?.oneNumberPerUser ? 1 : 0);
      const owned = (game.state?.numbers || []).filter(
        (n) => n.purchased && n.owner?.uuid === uuid
      ).length;
      if (maxPerUser > 0 && owned >= maxPerUser) {
        push({
          type: 'error',
          title: maxPerUser === 1 ? t('app.oneNumberLimit') : t('app.maxNumbersLimit'),
          message:
            maxPerUser === 1
              ? t('app.oneNumberLimitMessage')
              : t('app.maxNumbersLimitMessage', { count: maxPerUser }),
        });
        return;
      }
      if ((game.state?.numberPrice ?? 0) > 0 && game.balance != null && game.balance < game.state.numberPrice) {
        push({
          type: 'error',
          title: t('app.insufficientBalance'),
          message: t('app.topUpWallet'),
        });
        return;
      }
      setPurchaseTarget(tile);
    },
    [spectator, switching, uuid, game.balance, game.state, game.paused, push, t]
  );

  const handleConfirmPurchase = useCallback(() => {
    if (!purchaseTarget) return;
    // purchase() is async (it may have to wait on the platform session token);
    // it reports its own failures through onPurchaseError.
    Promise.resolve(game.purchase(purchaseTarget.number)).catch(() => {});
    setPurchaseTarget(null);
  }, [purchaseTarget, game]);

  if (sessionError) {
    return (
      <JoinPrompt
        defaultUuid={uuid}
        defaultSession={gameSessionUuid}
        error={sessionError}
        onSubmit={({ uuid: u, gameSessionUuid: g }) => {
          window.location.search = `?uuid=${encodeURIComponent(u)}&gameSessionUuid=${encodeURIComponent(g)}`;
        }}
      />
    );
  }

  if (!game.state) {
    return (
      <div className="center-stage">
        <div className="center-card">
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 24,
              background: '#ffffff',
              margin: '0 auto 24px',
              display: 'grid',
              placeItems: 'center',
              fontSize: 32,
              fontWeight: 800,
              color: '#ff3b00',
              boxShadow: '0 12px 24px rgba(0,0,0,0.1)'
            }}
          >
            7
          </div>
          <h1>{t('app.connecting')}</h1>
          <span className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#ffffff', width: 24, height: 24 }} />
        </div>
      </div>
    );
  }

  const didIPlay = winnerInfo 
    ? winnerInfo.purchasedUserUuids?.includes(uuid)
    : (game.state?.numbers || []).some(n => n.purchased && n.owner?.uuid === uuid);
  const amILoser = Boolean(winnerInfo) && didIPlay && winnerInfo?.winner?.uuid !== uuid;

  return (
    <div className="app-shell">
      <div className="top-row">
        <PromoBanner
          price={game.state?.numberPrice}
          prizeLkr={game.state?.prizeLkr}
          poolAmount={game.state?.poolAmount}
          image={isWeekly ? WEEKLY_BANNER_SRC : undefined}
        />
        <TopBar
          roomName={game.state?.roomName}
          connected={game.connected}
          onlineCount={game.onlineCount}
          appName={APP_NAME}
          user={me || { uuid }}
          balance={game.balance}
          spectator={spectator}
          onLogin={goToLogin}
        />
      </div>

      <div className="main-grid">
        <div className={`game-main-col ${switching ? 'is-switching' : ''}`}>
          <SessionSwitcher
            activeId={currentSession}
            homeId={homeId || initialSession}
            onSwitch={switchSession}
            live={
              switching || !game.state
                ? null
                : {
                    remainingMs: game.remainingMs,
                    paused: game.paused,
                    poolAmount: game.state.poolAmount,
                    prizeLkr: game.state.prizeLkr,
                  }
            }
          />
          <AdminBanner
            announcement={game.announcement}
            paused={game.paused}
            purchasesEnabled={game.state?.purchasesEnabled}
          />
          <Hero state={game.state} remainingMs={game.remainingMs} />
          <NumberGrid
            numbers={game.state?.numbers}
            currentUuid={uuid}
            pendingNumbers={game.pendingNumbers}
            recentlyPurchased={game.recentlyPurchased}
            onSelect={handleSelect}
            numberCount={game.state?.numberCount}
          />
        </div>
        <Sidebar
          user={me || { uuid }}
          numbers={game.state?.numbers}
          players={game.state?.players}
          gameSessionUuid={currentSession}
          roundId={game.state?.roundId}
        />
      </div>

      <PurchaseModal
        open={Boolean(purchaseTarget)}
        number={purchaseTarget?.number}
        price={purchaseTarget?.price}
        balance={game.balance}
        submitting={
          // Also held while the platform session token is still being
          // exchanged — confirming before it lands would only queue behind
          // that wait anyway.
          !game.sessionReady ||
          Boolean(purchaseTarget && game.pendingNumbers.has(purchaseTarget.number))
        }
        onConfirm={handleConfirmPurchase}
        onClose={() => setPurchaseTarget(null)}
      />

      <WinnerModal
        open={(Boolean(winnerInfo) && !amILoser) || testModal === 'win'}
        winner={testModal ? { uuid, name: 'Test Winner' } : winnerInfo?.winner}
        winningNumber={testModal ? 77 : winnerInfo?.winningNumber}
        poolAmount={testModal ? 500 : winnerInfo?.poolAmount}
        prizeLkr={testModal ? 10000 : winnerInfo?.prizeLkr}
        isYou={testModal ? testModal === 'win' : winnerInfo?.winner?.uuid === uuid}
        goldCoin={isWeekly}
        skipDrawing={Boolean(testModal)}
        onClose={() => { setWinnerInfo(null); setTestModal(null); }}
      />

      <LoserModal
        open={(Boolean(winnerInfo) && amILoser) || testModal === 'lose'}
        winner={testModal ? { uuid: 'other', name: 'Lucky Bob' } : winnerInfo?.winner}
        winningNumber={testModal ? 77 : winnerInfo?.winningNumber}
        poolAmount={testModal ? 500 : winnerInfo?.poolAmount}
        prizeLkr={testModal ? 10000 : winnerInfo?.prizeLkr}
        skipDrawing={Boolean(testModal)}
        onClose={() => { setWinnerInfo(null); setTestModal(null); }}
      />

      <Toasts toasts={toasts} onDismiss={dismiss} />

      {/* <div style={{ position: 'fixed', bottom: 16, left: 16, display: 'flex', gap: 8, zIndex: 9999 }}>
        <button className="btn btn-primary" style={{ padding: '8px 12px', fontSize: 12, borderRadius: 8, opacity: 0.8 }} onClick={() => setTestModal('win')}>
          Test Win Modal
        </button>
        <button className="btn btn-ghost-alt" style={{ padding: '8px 12px', fontSize: 12, borderRadius: 8, background: '#4b6cb7', color: '#fff', borderColor: '#3a5494', opacity: 0.8 }} onClick={() => setTestModal('lose')}>
          Test Lose Modal
        </button>
      </div> */}
    </div>
  );
}

// Give up on the default-game lookup after this long and open the link as-is.
const DEFAULT_LOOKUP_TIMEOUT_MS = 2000;

const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

/**
 * Opening a GameOn session that has several games lands on:
 *   1. the game named by ?type= (e.g. type=Daily), if the session has one;
 *   2. otherwise the one the admin picked as "Opens first".
 * A link to a specific game opens that game.
 */
function DefaultGameRoom({ uuid, gameSessionUuid, type, spectator }) {
  const [resolved, setResolved] = useState(gameSessionUuid ? null : '');

  useEffect(() => {
    if (!gameSessionUuid) return undefined;
    let done = false;
    const finish = (id) => {
      if (done) return;
      done = true;
      setResolved(id);
    };
    const timer = setTimeout(() => finish(gameSessionUuid), DEFAULT_LOOKUP_TIMEOUT_MS);
    getSessions([gameSessionUuid])
      .then((list) => {
        const here = list.find((s) => s.gameSessionUuid === gameSessionUuid);
        const platformId = here?.platformSessionUuid || gameSessionUuid;
        const group = list.filter((s) => s.platformSessionUuid === platformId);
        const byType = type ? group.find((s) => sameName(s.name, type)) : null;
        const def = group.find((s) => s.isDefault && platformId === gameSessionUuid);
        finish(byType?.gameSessionUuid || def?.gameSessionUuid || gameSessionUuid);
      })
      .catch(() => finish(gameSessionUuid));
    return () => {
      done = true;
      clearTimeout(timer);
    };
  }, [gameSessionUuid, type]);

  if (resolved === null) return null;
  return (
    <GameRoom
      uuid={uuid}
      spectator={spectator}
      gameSessionUuid={resolved || undefined}
      homeId={gameSessionUuid}
    />
  );
}

export default function App() {
  const initial = readSessionParams();

  if (!initial.uuid || !initial.gameSessionUuid) {
    // No player credentials — show the latest round as a spectator. Any
    // attempt to place a bet posts a showLogin message to the parent
    // window so the host page can open the gameonworld login.
    // ?gameSessionUuid=<id> alone watches that session (each session runs
    // its own timeline); with nothing, the most active session is shown.
    return <DefaultGameRoom spectator gameSessionUuid={initial.gameSessionUuid || undefined} type={initial.type} />;
  }

  return <DefaultGameRoom uuid={initial.uuid} gameSessionUuid={initial.gameSessionUuid} type={initial.type} />;
}
