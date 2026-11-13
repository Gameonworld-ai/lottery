import React, { useState } from 'react';
import { useI18n, LANGS } from '../i18n/index.jsx';
import { useCurrency, CURRENCIES } from '../currency/index.jsx';

const CURRENCY_LABEL = { chips: 'Chips', lkr: 'LKR' };

export function LanguageCurrencyMenu() {
  const [open, setOpen] = useState(false);
  const { lang, setLang, t } = useI18n();
  const { currency, setCurrency } = useCurrency();

  const activeLang = LANGS.find((l) => l.code === lang) || LANGS[0];

  return (
    <div className="lang-currency-menu">
      <button
        type="button"
        className="chip lang-currency-trigger"
        onClick={() => setOpen((v) => !v)}
      >
        <span>{activeLang.short}</span>
        <span className="lang-currency-sep">·</span>
        <span>{CURRENCY_LABEL[currency]}</span>
      </button>

      {open && (
        <>
          <div className="lang-currency-backdrop" onClick={() => setOpen(false)} />
          <div className="lang-currency-popover">
            <div className="lang-currency-section-title">{t('settings.language')}</div>
            <div className="lang-currency-options">
              {LANGS.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  className={`lang-currency-option ${l.code === lang ? 'active' : ''}`}
                  lang={l.code}
                  onClick={() => setLang(l.code)}
                >
                  <span>{l.label}</span>
                  {l.code === lang && <span>✓</span>}
                </button>
              ))}
            </div>

            <div className="lang-currency-section-title">{t('settings.currency')}</div>
            <div className="lang-currency-options">
              {CURRENCIES.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  className={`lang-currency-option ${c.code === currency ? 'active' : ''}`}
                  onClick={() => setCurrency(c.code)}
                >
                  <span>{CURRENCY_LABEL[c.code]}</span>
                  {c.code === currency && <span>✓</span>}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
