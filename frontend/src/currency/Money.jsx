import React from 'react';
import { useCurrency } from './index';
import { useT } from '../i18n/index.jsx';
import { GOLD_COIN_SRC } from '../utils/weekly';

/** Single point of chip→display conversion — never format currency anywhere else. */
// goldCoin: true = compact "1 Pawn" (lists, tabs), 'full' = "1 Pawn Gold Coin".
export function Money({ amount, lkr, short, iconSize = 18, style, goldCoin = false }) {
  const { currency, fmt, fmtLkr, rate } = useCurrency();
  const t = useT();
  // Weekly game: the prize is a gold pawn coin, shown instead of an amount.
  if (goldCoin) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, ...style }}>
        <img src={GOLD_COIN_SRC} alt="" style={{ width: iconSize * 1.3, height: 'auto', flexShrink: 0 }} />
        <span style={{ whiteSpace: 'nowrap' }}>{t(goldCoin === 'full' ? 'prize.goldCoin' : 'prize.goldCoinShort')}</span>
      </span>
    );
  }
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
