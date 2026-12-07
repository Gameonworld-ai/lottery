import React, { useState } from 'react';
import { useT } from '../i18n/index.jsx';
import { useCurrency } from '../currency/index.jsx';

// Fallback prize (LKR) until the session's own prize has loaded.
const PROMO_PRIZE_LKR = Number(import.meta.env.VITE_PROMO_PRIZE_LKR) || 10000;

/**
 * Top promo strip — Figma "Gameon" node 39347:17529. Shows the current
 * session's own ticket price and prize, so each game advertises its settings.
 */
export function PromoBanner({ price = 0, prizeLkr, poolAmount, image }) {
  const t = useT();
  // A session-specific banner picture (e.g. the Weekly game's). If it fails
  // to load, fall back to the standard strip below.
  const [imageFailed, setImageFailed] = useState(false);
  const { currency, rate, fmt } = useCurrency();
  const isLkr = currency === 'lkr';
  const lkr = prizeLkr ?? (poolAmount != null ? poolAmount * rate : PROMO_PRIZE_LKR);
  const chips = poolAmount ?? lkr / rate;
  const amount = isLkr
    ? Math.round(lkr).toLocaleString('en-US')
    : chips.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
  const free = !(price > 0);
  const entryLabel = free ? t('promo.free') : fmt(price);

  if (image && !imageFailed) {
    return (
      <div className="promo-wrap">
        <img
          className="promo-banner-image"
          src={image}
          alt={`${entryLabel} ${t('promo.entry')} — ${t('promo.win')} ${isLkr ? 'LKR' : 'USD'} ${amount}`}
          onError={() => setImageFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className="promo-wrap">
      <section
        className="promo-banner"
        aria-label={`${entryLabel} ${t('promo.entry')} — ${t('promo.win')} ${isLkr ? 'LKR' : 'USD'} ${amount}`}
      >
        <img className="promo-art" src="/promo-balls.webp" alt="" aria-hidden="true" />

        <span className="promo-entry" aria-hidden="true">
          <span className="promo-free">{entryLabel}</span>
          <span className="promo-entry-word">{t('promo.entry')}</span>
        </span>

        <span className="promo-win" aria-hidden="true">
          {t('promo.win')}
          {isLkr ? (
            <span className="promo-currency">LKR</span>
          ) : (
            <img className="promo-coin" src="/Coin G.png" alt="" />
          )}
          {amount}
        </span>
      </section>
    </div>
  );
}
