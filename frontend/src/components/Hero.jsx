import React from 'react';
import { formatTime } from '../utils/url';
import { useT } from '../i18n/index.jsx';
import { Money } from '../currency/Money.jsx';
import { isWeeklySession, GOLD_COIN_SRC } from '../utils/weekly';

function PoolStat({ pool, prizeLkr, prizeMode, goldCoin, children, mobileBar }) {
  const t = useT();
  return (
    <div className="stat-card hero-main-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', padding: '24px' }}>
      <div className="pool-content-wrapper" style={{ flex: 1, minWidth: '280px' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', marginBottom: 8 }}>
          <div className="stat-label" style={{ textTransform: 'capitalize', color: 'rgba(255,255,255,0.9)', fontSize: 16 }}>{goldCoin ? t('promo.win') : t('hero.prizePool')}</div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center' }}>
          <div>
            {goldCoin ? (
              // Weekly: the prize is a gold coin, not an amount.
              <div className="hero-gold-prize">
                <img className="hero-gold-coin" src={GOLD_COIN_SRC} alt="" />
                <div className="hero-gold-text">
                  <span className="hero-gold-amount">{t('prize.goldCoinShort')}</span>
                  <span className="hero-gold-name">{t('prize.goldCoinKind')}</span>
                </div>
              </div>
            ) : (
              <div className="stat-value gold" style={{ textAlign: 'left', marginBottom: 12 }}><Money amount={pool ?? 0} lkr={prizeLkr} /></div>
            )}
            <div className="hero-badges-row" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ padding: '6px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.2)', fontSize: 13, fontWeight: 600 }}>
                {t('hero.winnerTakesAll')}
              </div>
              {prizeMode === 'pool' && (
                <div style={{ padding: '6px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.2)', fontSize: 13, fontWeight: 600 }}>
                  {t('hero.poolGrows')}
                </div>
              )}
              <div style={{ padding: '6px 14px', borderRadius: 999, background: '#ffffff', color: '#ff3b00', fontSize: 13, fontWeight: 700, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
                {t('hero.boost')}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile compact inline stats */}
      {mobileBar}

      {/* Desktop side cards */}
      <div className="hero-side-cards" style={{ display: 'flex', gap: '8px', flex: 1, minWidth: '280px' }}>
        {children}
      </div>
    </div>
  );
}

function MobileInlineStats({ pool, prizeLkr, goldCoin, remainingMs, intervalMs, started, purchased, total }) {
  const t = useT();
  const danger = remainingMs != null && remainingMs <= 30_000;
  const display = !started || remainingMs == null ? t('hero.ready') : formatTime(remainingMs);
  const pct = remainingMs != null && intervalMs ? Math.max(0, Math.min(100, (remainingMs / intervalMs) * 100)) : 0;
  return (
    <div className="hero-mobile-inline">
      <div className="hero-mobile-stat">
        <span className="hero-mobile-label">{goldCoin ? t('promo.win') : t('hero.pool')}</span>
        <span className="hero-mobile-value"><Money amount={pool ?? 0} lkr={prizeLkr} goldCoin={goldCoin} /></span>
      </div>
      <div className="hero-mobile-divider" />
      <div className={`hero-mobile-stat ${danger ? 'danger-active' : ''}`}>
        <span className={`hero-mobile-label ${danger ? 'danger-text' : ''}`}>{t('hero.timeLeft')}</span>
        <span className={`hero-mobile-value ${danger ? 'danger-text' : ''}`}>{display}</span>
        <div className="hero-mobile-timer-bar">
          <div className="hero-mobile-timer-fill" style={{ width: `${pct}%`, background: danger ? '#ff3b30' : undefined }} />
        </div>
      </div>
      <div className="hero-mobile-divider" />
      <div className="hero-mobile-stat">
        <span className="hero-mobile-label">{t('hero.sold')}</span>
        <span className="hero-mobile-value">{purchased ?? 0}/{total ?? 50}</span>
      </div>
    </div>
  );
}

function TimerStat({ remainingMs, intervalMs, started }) {
  const t = useT();
  const danger = remainingMs != null && remainingMs <= 30_000;
  const pct = remainingMs != null && intervalMs ? Math.max(0, Math.min(100, (remainingMs / intervalMs) * 100)) : 0;
  const display = !started || remainingMs == null ? t('hero.ready') : formatTime(remainingMs);
  return (
    <div className={`stat-card timer-card ${danger ? 'danger' : ''}`} style={{ flex: 1, minWidth: '150px', textAlign: 'left', background: danger ? '#ffe5e5' : '#ffffff', padding: '12px 18px', borderRadius: '16px', border: danger ? '1px solid #ff3b30' : 'none', transition: 'background 0.3s ease, border 0.3s ease' }}>
      <div className="stat-label" style={{ color: danger ? '#ff3b30' : undefined }}>{t('hero.timeLeft')}</div>
      <div className={`stat-value ${danger ? '' : 'gradient'}`} style={{ fontSize: 'clamp(20px, 2.5vw, 28px)', marginTop: '2px', color: danger ? '#ff3b30' : undefined, WebkitTextFillColor: danger ? '#ff3b30' : undefined }}>{display}</div>
      <div className="stat-sub" style={{ marginTop: '2px', color: danger ? '#ff3b30' : undefined }}>
        {!started ? t('hero.timerStartsOnFirstTicket') : danger ? t('hero.hurryImminent') : t('hero.countingDown')}
      </div>
      <div className="timer-bar" style={{ marginTop: '6px' }}>
        <div className="timer-bar-fill" style={{ width: `${pct}%`, background: danger ? '#ff3b30' : undefined }} />
      </div>
    </div>
  );
}

function NumbersStat({ purchased, total }) {
  const t = useT();
  return (
    <div className="stat-card" style={{ flex: 1, minWidth: '150px', textAlign: 'left', background: '#ffffff', padding: '12px 18px', borderRadius: '16px' }}>
      <div className="stat-label">{t('hero.ticketsSold')}</div>
      <div className="stat-value gradient" style={{ fontSize: 'clamp(20px, 2.5vw, 28px)', marginTop: '2px' }}>{purchased ?? 0}/{total ?? 50}</div>
      <div className="stat-sub" style={{ marginTop: '2px' }}>
        {t('hero.numbersAvailable', { count: (total ?? 50) - (purchased ?? 0) })}
      </div>
    </div>
  );
}

export function Hero({ state, remainingMs }) {
  const purchased = state?.numbers?.filter((n) => n.purchased).length || 0;
  const goldCoin = isWeeklySession(state?.roomName);
  return (
    <section className="hero" style={{ display: 'block', padding: '16px' }}>
      <PoolStat
        pool={state?.poolAmount}
        prizeLkr={state?.prizeLkr}
        prizeMode={state?.prizeMode}
        goldCoin={goldCoin}
        mobileBar={
          <MobileInlineStats
            pool={state?.poolAmount}
            prizeLkr={state?.prizeLkr}
            goldCoin={goldCoin}
            remainingMs={remainingMs}
            intervalMs={state?.intervalMs}
            started={state?.timerStarted}
            purchased={purchased}
            total={state?.numberCount}
          />
        }
      >
        <TimerStat
          remainingMs={remainingMs}
          intervalMs={state?.intervalMs}
          started={state?.timerStarted}
        />
        <NumbersStat purchased={purchased} total={state?.numberCount} />
      </PoolStat>
    </section>
  );
}
