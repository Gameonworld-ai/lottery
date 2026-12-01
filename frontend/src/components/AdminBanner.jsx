import React from 'react';
import { useT } from '../i18n/index.jsx';

const COLORS = {
  info: { bg: '#eef4ff', border: '#9db8ff', fg: '#1d3a8a' },
  success: { bg: '#ecfbef', border: '#8fd9a0', fg: '#14562a' },
  warning: { bg: '#fff6e5', border: '#ffc46b', fg: '#7a4a00' },
  error: { bg: '#ffecec', border: '#ff8f8f', fg: '#8a1414' },
};

function Bar({ type = 'info', title, children }) {
  const c = COLORS[type] || COLORS.info;
  return (
    <div
      role="status"
      style={{
        background: c.bg,
        border: `1px solid ${c.border}`,
        color: c.fg,
        borderRadius: 14,
        padding: '10px 16px',
        fontSize: 14,
        lineHeight: 1.4,
        fontWeight: 500,
      }}
    >
      {title && <strong style={{ marginRight: 6 }}>{title}</strong>}
      {children}
    </div>
  );
}

/** Messages driven from the admin panel: announcement, pause, sales lock. */
export function AdminBanner({ announcement, paused, purchasesEnabled }) {
  const t = useT();
  const items = [];
  if (announcement?.active && announcement.message) {
    items.push(
      <Bar key="ann" type={announcement.type}>
        {announcement.message}
      </Bar>
    );
  }
  if (paused) {
    items.push(
      <Bar key="paused" type="warning" title={t('app.roundPaused')}>
        {t('app.roundPausedMessage')}
      </Bar>
    );
  } else if (purchasesEnabled === false) {
    items.push(
      <Bar key="sales" type="warning" title={t('app.salesPaused')}>
        {t('app.salesPausedMessage')}
      </Bar>
    );
  }
  if (!items.length) return null;
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>{items}</div>;
}
