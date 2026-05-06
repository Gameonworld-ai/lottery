import React from 'react';
import { formatTime } from '../utils/url';

function PoolStat({ pool, children, mobileBar }) {
  return (
    <div className="stat-card hero-main-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', padding: '24px' }}>
      <div className="pool-content-wrapper" style={{ flex: 1, minWidth: '280px' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', marginBottom: 8 }}>
          <div className="stat-label" style={{ textTransform: 'capitalize', color: 'rgba(255,255,255,0.9)', fontSize: 16 }}>Prize Pool</div>
        </div>
        
        <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center' }}>
          <div>
            <div className="stat-value gold" style={{ textAlign: 'left', marginBottom: 12 }}>${pool ?? 0}</div>
            <div className="hero-badges-row" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ padding: '6px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.2)', fontSize: 13, fontWeight: 600 }}>
                Winner takes all ✨
              </div>
              <div style={{ padding: '6px 14px', borderRadius: 999, background: '#ffffff', color: '#ff3b00', fontSize: 13, fontWeight: 700, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
                ✦ Boost
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile compact inline stats */}
      {mobileBar}
      
      {/* Desktop side cards */}
      <div className="hero-side-cards" style={{ display: 'flex', gap: '12px', flex: 1, minWidth: '280px' }}>
        {children}
      </div>
    </div>
  );
}

function MobileInlineStats({ pool, remainingMs, intervalMs, started, purchased, total }) {
  const danger = remainingMs != null && remainingMs <= 30_000;
  const display = !started || remainingMs == null ? 'Ready' : formatTime(remainingMs);
  const pct = remainingMs != null && intervalMs ? Math.max(0, Math.min(100, (remainingMs / intervalMs) * 100)) : 0;
  return (
    <div className="hero-mobile-inline">
      <div className="hero-mobile-stat">
        <span className="hero-mobile-label">Pool</span>
        <span className="hero-mobile-value">${pool ?? 0}</span>
      </div>
      <div className="hero-mobile-divider" />
      <div className={`hero-mobile-stat ${danger ? 'danger-active' : ''}`}>
        <span className={`hero-mobile-label ${danger ? 'danger-text' : ''}`}>Time Left</span>
        <span className={`hero-mobile-value ${danger ? 'danger-text' : ''}`}>{display}</span>
        <div className="hero-mobile-timer-bar">
          <div className="hero-mobile-timer-fill" style={{ width: `${pct}%`, background: danger ? '#ff3b30' : undefined }} />
        </div>
      </div>
      <div className="hero-mobile-divider" />
      <div className="hero-mobile-stat">
        <span className="hero-mobile-label">Sold</span>
        <span className="hero-mobile-value">{purchased ?? 0}/{total ?? 50}</span>
      </div>
    </div>
  );
}

function TimerStat({ remainingMs, intervalMs, started }) {
  const danger = remainingMs != null && remainingMs <= 30_000;
  const pct = remainingMs != null && intervalMs ? Math.max(0, Math.min(100, (remainingMs / intervalMs) * 100)) : 0;
  const display = !started || remainingMs == null ? 'Ready' : formatTime(remainingMs);
  return (
    <div className={`stat-card timer-card ${danger ? 'danger' : ''}`} style={{ flex: 1, minWidth: '150px', textAlign: 'left', background: danger ? '#ffe5e5' : '#ffffff', padding: '16px 20px', borderRadius: '16px', border: danger ? '1px solid #ff3b30' : 'none', transition: 'background 0.3s ease, border 0.3s ease' }}>
      <div className="stat-label" style={{ color: danger ? '#ff3b30' : undefined }}>Time Left</div>
      <div className={`stat-value ${danger ? '' : 'gradient'}`} style={{ fontSize: 'clamp(20px, 2.5vw, 28px)', marginTop: '2px', color: danger ? '#ff3b30' : undefined, WebkitTextFillColor: danger ? '#ff3b30' : undefined }}>{display}</div>
      <div className="stat-sub" style={{ marginTop: '2px', color: danger ? '#ff3b30' : undefined }}>
        {!started ? 'Timer starts on first ticket' : danger ? 'Hurry — draw is imminent!' : 'Counting down'}
      </div>
      <div className="timer-bar" style={{ marginTop: '8px' }}>
        <div className="timer-bar-fill" style={{ width: `${pct}%`, background: danger ? '#ff3b30' : undefined }} />
      </div>
    </div>
  );
}

function NumbersStat({ purchased, total }) {
  return (
    <div className="stat-card" style={{ flex: 1, minWidth: '150px', textAlign: 'left', background: '#ffffff', padding: '16px 20px', borderRadius: '16px' }}>
      <div className="stat-label">Tickets Sold</div>
      <div className="stat-value gradient" style={{ fontSize: 'clamp(20px, 2.5vw, 28px)', marginTop: '2px' }}>{purchased ?? 0}/{total ?? 50}</div>
      <div className="stat-sub" style={{ marginTop: '2px' }}>
        {(total ?? 50) - (purchased ?? 0)} numbers still available
      </div>
    </div>
  );
}

export function Hero({ state, remainingMs }) {
  const purchased = state?.numbers?.filter((n) => n.purchased).length || 0;
  return (
    <section className="hero" style={{ display: 'block', padding: '16px' }}>
      <PoolStat
        pool={state?.poolAmount}
        mobileBar={
          <MobileInlineStats
            pool={state?.poolAmount}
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
