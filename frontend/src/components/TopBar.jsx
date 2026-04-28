import React from 'react';
import { initials } from '../utils/url';

export function TopBar({ roomName, connected, onlineCount, appName, user, balance }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: -10 }}>
      <div className="chip" style={{ background: 'rgba(199,255,95,0.15)', borderColor: 'rgba(199,255,95,0.3)', color: 'var(--accent-lime)', fontWeight: 700, fontSize: 16, padding: '10px 20px' }}>
        <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, opacity: 0.8, marginRight: 6, color: 'var(--ink-mute)' }}>Wallet</span>
        <img src="/Coin G.png" alt="G Coin" style={{ width: 20, height: 20, marginRight: 4 }} />
        {balance == null ? '—' : Number(balance).toFixed(2)}
      </div>
    </div>
  );
}
