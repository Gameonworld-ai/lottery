import React from 'react';
import { useCurrency } from './index';

/** Single point of chip→display conversion — never format currency anywhere else. */
export function Money({ amount, lkr, short, iconSize = 18, style }) {
  const { currency, fmt, fmtLkr, rate } = useCurrency();
  // A fixed LKR prize: rupees in LKR mode, otherwise its chip (USD) equivalent.
  if (lkr != null) amount = Number(lkr) / rate;
  if (amount == null) {
    return <span style={style}>—</span>;
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, ...style }}>
      {currency === 'chips' && (
        <img src="/Coin G.png" alt="" style={{ width: iconSize, height: iconSize }} />
      )}
      {currency === 'lkr' && lkr != null ? fmtLkr(lkr) : fmt(amount, { short })}
    </span>
  );
}
