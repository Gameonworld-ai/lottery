import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useT } from '../i18n/index.jsx';

function RainDrop({ count = 30 }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 2,
        duration: 0.8 + Math.random() * 0.7,
      })),
    [count]
  );
  return (
    <div className="confetti" style={{ overflow: 'hidden' }}>
      {pieces.map((p) => (
        <span
          key={p.id}
          style={{
            position: 'absolute',
            left: `${p.left}%`,
            top: '-20px',
            width: '2px',
            height: '30px',
            background: 'linear-gradient(to bottom, rgba(255,255,255,0), rgba(255,255,255,0.6))',
            animation: `rain-fall ${p.duration}s linear ${p.delay}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

export function LoserModal({ open, winner, winningNumber, poolAmount, prizeLkr, skipDrawing, onClose }) {
  const t = useT();
  const [isDrawing, setIsDrawing] = React.useState(true);
  const [spinNumber, setSpinNumber] = React.useState(0);

  React.useEffect(() => {
    // Spin whenever a number was drawn, even one nobody held.
    if (open && !skipDrawing && (winner || winningNumber != null)) {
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
    } else if (open) {
      setIsDrawing(false);
    } else if (!open) {
      setIsDrawing(true);
    }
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
            className="modal loser-modal"
            style={{ padding: 0 }}
            initial={{ y: 30, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 280, damping: 22 }}
          >
            {isDrawing ? (
              <div style={{ padding: '60px 20px', background: 'var(--grad-primary)', color: 'white', height: '100%' }}>
                <div className="sunburst-bg" />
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
                  <RainDrop />
                  <div className="winner-trophy" style={{ filter: 'grayscale(100%)', opacity: 0.8 }}>😔</div>
                  <h2 className="winner-title" style={{ fontSize: 28 }}>
                    {t('loser.betterLuckNextTime')}
                  </h2>
                  <p style={{ margin: 0, opacity: 0.9 }}>
                    {winner
                      ? t('loser.wonPoolWithNumber', { name: winner.name, number: winningNumber })
                      : winningNumber != null
                      ? t('winner.unsoldNumberDrawn', { number: winningNumber })
                      : t('loser.noOneWon')}
                  </p>
                </div>

                <div className="winner-bottom-section">
                  <p style={{ color: '#666', fontSize: 13, margin: '4px 0 0 0' }}>
                    {t('loser.dontGiveUp')}
                  </p>

                  <div className="modal-actions" style={{ flexDirection: 'column', gap: 10, marginTop: 24 }}>
                    <button className="btn btn-primary-alt" onClick={onClose}>
                      {t('loser.tryAgain')}
                    </button>
                    <button className="btn btn-ghost-alt" onClick={onClose}>
                      {t('common.close')}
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
