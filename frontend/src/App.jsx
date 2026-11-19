import React, { useCallback, useMemo, useState } from 'react';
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
import { useLotteryGame } from './hooks/useLotteryGame';
import { useToasts } from './hooks/useToasts';
import { readSessionParams } from './utils/url';
import { useT } from './i18n/index.jsx';
import { useCurrency } from './currency/index.jsx';

const APP_NAME = import.meta.env.VITE_APP_NAME || 'Lottery Game';
const LOGIN_REDIRECT_URL =
  import.meta.env.VITE_LOGIN_REDIRECT_URL ||
  'https://gameonworld.ai/?showLogin=true&callbackUrl=%2Fgame%2F40';

// Asks the host page to open the gameonworld login.
function goToLogin() {
  window.parent.postMessage({ type: 'showLogin', url: LOGIN_REDIRECT_URL }, '*');
}

function GameRoom({ uuid, gameSessionUuid, spectator = false }) {
  const t = useT();
  const { fmt, fmtLkr } = useCurrency();
  const [purchaseTarget, setPurchaseTarget] = useState(null);
  const [winnerInfo, setWinnerInfo] = useState(null);
  const [testModal, setTestModal] = useState(null);
  const [sessionError, setSessionError] = useState(null);
  const { toasts, push, dismiss } = useToasts();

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
              amount: info.prizeLkr != null ? fmtLkr(info.prizeLkr) : fmt(info.poolAmount),
            })
          : t('app.noTicketsPurchased'),
        duration: 5000,
      });
    },
    [uuid, push, t, fmt, fmtLkr]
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
    gameSessionUuid,
    spectator,
    onWinner: handleWinner,
    onPurchaseError: handlePurchaseError,
    onPurchaseSuccess: handlePurchaseSuccess,
    onSessionMissing: handleSessionMissing,
    onPlayerJoined: handlePlayerJoined,
  });

  const me = useMemo(
    () => game.state?.players?.find((p) => p.uuid === uuid),
    [game.state, uuid]
  );

  const handleSelect = useCallback(
    (tile) => {
      if (tile.purchased) return;
      if (spectator) {
        goToLogin();
        return;
      }
      if (
        game.state?.oneNumberPerUser &&
        (game.state.numbers || []).some((n) => n.purchased && n.owner?.uuid === uuid)
      ) {
        push({
          type: 'error',
          title: t('app.oneNumberLimit'),
          message: t('app.oneNumberLimitMessage'),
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
    [spectator, uuid, game.balance, game.state, push, t]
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
        <PromoBanner />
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
        <div className="game-main-col">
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
          gameSessionUuid={gameSessionUuid || game.state?.gameSessionUuid}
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

export default function App() {
  const initial = readSessionParams();

  if (!initial.uuid || !initial.gameSessionUuid) {
    // No player credentials — show the latest round as a spectator. Any
    // attempt to place a bet posts a showLogin message to the parent
    // window so the host page can open the gameonworld login.
    return <GameRoom spectator />;
  }

  return <GameRoom uuid={initial.uuid} gameSessionUuid={initial.gameSessionUuid} />;
}
