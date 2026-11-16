import React from 'react';
import { useT } from '../i18n/index.jsx';
import { useCurrency } from '../currency/index.jsx';

// Cash prize advertised in the banner, in LKR. In LKR mode it shows as rupees;
// otherwise as its USD/chip equivalent at the live rate.
const PROMO_PRIZE_LKR = Number(import.meta.env.VITE_PROMO_PRIZE_LKR) || 10000;

/** Top promo strip — Figma "Gameon" node 39347:17529. */
export function PromoBanner() {
  const t = useT();
  const { currency, rate } = useCurrency();
  const isLkr = currency === 'lkr';
  const amount = isLkr
    ? PROMO_PRIZE_LKR.toLocaleString('en-US')
    : (PROMO_PRIZE_LKR / rate).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

  return (
    <div className="promo-wrap">
      <section
        className="promo-banner"
        aria-label={`${t('promo.free')} ${t('promo.entry')} — ${t('promo.win')} ${isLkr ? 'LKR' : 'USD'} ${amount}`}
      >
        <img className="promo-art" src="/promo-balls.webp" alt="" aria-hidden="true" />

        <span className="promo-entry" aria-hidden="true">
          <span className="promo-free">{t('promo.free')}</span>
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
