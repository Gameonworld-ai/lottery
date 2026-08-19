import React from 'react';
import { useCurrency } from './index';

/** Single point of chip→display conversion — never format currency anywhere else. */
export function Money({ amount, short, iconSize = 18, style }) {
  const { currency, fmt } = useCurrency();
  if (amount == null) {
    return <span style={style}>—</span>;
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, ...style }}>
      {currency === 'chips' && (
        <img src="/Coin G.png" alt="" style={{ width: iconSize, height: iconSize }} />
      )}
      {fmt(amount, { short })}
    </span>
  );
}
