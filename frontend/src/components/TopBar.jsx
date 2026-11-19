import React from 'react';
import { useT } from '../i18n/index.jsx';
import { Money } from '../currency/Money.jsx';
import { LanguageCurrencyMenu } from './LanguageCurrencyMenu.jsx';

export function TopBar({ roomName, connected, onlineCount, appName, user, balance, spectator = false, onLogin }) {
  const t = useT();
  if (spectator) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <button className="btn btn-primary" onClick={onLogin} style={{ padding: '10px 20px', fontSize: 15 }}>
          {t('topbar.login')}
        </button>
        <LanguageCurrencyMenu />
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div className="chip" style={{ background: 'rgba(199,255,95,0.15)', borderColor: 'rgba(199,255,95,0.3)', color: 'var(--accent-lime)', fontWeight: 700, fontSize: 16, padding: '10px 20px' }}>
        <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, opacity: 0.8, marginRight: 6, color: 'var(--ink-mute)' }}>
          <span className="wallet-label-short">{t('topbar.wallet')}</span>
          <span className="wallet-label-long">{t('topbar.walletBalance')}</span>
        </span>
        <Money amount={balance == null ? null : balance} iconSize={20} />
      </div>
      <LanguageCurrencyMenu />
    </div>
  );
}
