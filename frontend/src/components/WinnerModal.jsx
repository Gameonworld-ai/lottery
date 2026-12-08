import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useT } from '../i18n/index.jsx';
import { Money } from '../currency/Money.jsx';

const COLORS = ['#ff5fa2', '#a259ff', '#37d6ff', '#c7ff5f', '#ffb547', '#ff7e5f'];

function Confetti({ count = 60 }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 1.5,
        duration: 2.5 + Math.random() * 2.5,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        rotate: Math.random() * 360,
      })),
    [count]
  );
  return (
    <div className="confetti">
      {pieces.map((p) => (
        <span
          key={p.id}
          style={{
            left: `${p.left}%`,
            background: p.color,
            transform: `rotate(${p.rotate}deg)`,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}
    </div>
  );
}

function FloatingStars() {
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0 }}>
      <div style={{ position: 'absolute', top: '15%', left: '20%', fontSize: 24, animation: 'pulse-dot 2s infinite' }}>⭐</div>
      <div style={{ position: 'absolute', top: '25%', right: '15%', fontSize: 32, animation: 'pulse-dot 2.5s infinite 0.5s' }}>⭐</div>
      <div style={{ position: 'absolute', top: '45%', left: '10%', fontSize: 20, animation: 'pulse-dot 1.8s infinite 1s' }}>✨</div>
      <div style={{ position: 'absolute', top: '55%', right: '25%', fontSize: 28, animation: 'pulse-dot 2.2s infinite 0.2s' }}>✨</div>
    </div>
  );
}

export function WinnerModal({ open, winner, winningNumber, poolAmount, prizeLkr, isYou, skipDrawing, onClose, goldCoin = false }) {
  const t = useT();
  const [isDrawing, setIsDrawing] = React.useState(true);
  const [spinNumber, setSpinNumber] = React.useState(0);

  React.useEffect(() => {
    if (!open) {
      setIsDrawing(true);
      return;
    }

    if (skipDrawing) {
      setIsDrawing(false);
      return;
    }

    if (winner || winningNumber != null) {
      setIsDrawing(true);
      const spinInterval = setInterval(() => {
        setSpinNumber(Math.floor(Math.random() * 50) + 1);
      }, 50);

      const timeout = setTimeout(() => {
        clearInterval(spinInterval);
        setIsDrawing(false);
      }, 3000);

      return () => {
        clearInterval(spinInterval);
        clearTimeout(timeout);
      };
    }

    // No winner this round (no tickets were purchased) — there's nothing to
    // draw, so skip straight to the result instead of spinning forever, and
    // auto-dismiss after 5s since no one needs to confirm/act on this one.
    // onClose is intentionally left out of the deps below: it's a fresh
    // function every parent render, and re-arming this timer on every
    // unrelated re-render would mean it could never fire.
    setIsDrawing(false);
    const closeTimeout = setTimeout(() => onClose(), 5000);
    return () => clearTimeout(closeTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, winner, winningNumber, skipDrawing]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="modal winner-modal"
            style={{ padding: 0 }}
            initial={{ y: 30, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 280, damping: 22 }}
          >
            {/* Hidden while the winner is being drawn — nothing to dismiss yet. */}
            {!isDrawing && (
              <button
                type="button"
                className="winner-close-btn"
                onClick={onClose}
                aria-label={t('common.close')}
              >
                ✕
              </button>
            )}

            {isDrawing ? (
              <div style={{ padding: '60px 20px', background: 'var(--grad-primary)', color: 'white', height: '100%' }}>
                <div className="sunburst-bg" />
                <FloatingStars />
                <h2 style={{ fontSize: 32, marginBottom: 40, position: 'relative', zIndex: 1 }}>{t('winner.drawingWinner')}</h2>
                <div style={{ 
                  fontSize: 80, fontWeight: 800, background: 'white', color: '#ff8c00', 
                  width: 160, height: 160, borderRadius: 32, display: 'grid', placeItems: 'center', 
                  margin: '0 auto', boxShadow: '0 20px 40px rgba(0,0,0,0.2)', position: 'relative', zIndex: 1 
                }}>
                  {spinNumber}
                </div>
              </div>
            ) : (
              <>
                <div className="winner-top-section">
                  <div className="sunburst-bg" />
                  <FloatingStars />
                  <Confetti />
                  <div className="winner-trophy">🏆</div>
                  <h2 className="winner-title" style={{ fontSize: 28 }}>
                    {isYou ? t('winner.amazingWork') : winner ? t('winner.winnerAnnounced') : t('winner.noWinner')}
                  </h2>
                  <p style={{ margin: 0, opacity: 0.9 }}>
                    {winner
                      ? isYou
                        ? t('winner.masteredDraw')
                        : t('winner.tookHomePool', { name: winner.name })
                      : winningNumber != null
                      ? t('winner.unsoldNumberDrawn', { number: winningNumber })
                      : t('winner.noTicketsRound')}
                  </p>
                </div>

                <div className="winner-bottom-section">
                  <div className="reward-header">{isYou ? t('winner.rewardEarned') : t('winner.roundResults')}</div>
                  <p style={{ color: '#666', fontSize: 13, margin: '4px 0 0 0' }}>
                    {isYou
                      ? t('winner.keepUpGoodWork')
                      : winner
                      ? t('winner.winningNumberLabel', { number: winningNumber })
                      : t('winner.betterLuckNextTime')}
                  </p>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: 24, marginBottom: 16 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                      <span style={{ fontSize: 40, fontWeight: 800, color: 'var(--accent-lime)', lineHeight: 1 }}>
                        {!goldCoin && '+'}<Money amount={poolAmount ?? 0} lkr={prizeLkr} iconSize={40} goldCoin={goldCoin && 'full'} />
                      </span>
                    </div>
                  </div>

                  <div className="modal-actions" style={{ flexDirection: 'column', gap: 10, marginTop: 16 }}>
                    <button className="btn btn-primary-alt" onClick={onClose}>
                      {t('winner.nextRound')}
                    </button>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
