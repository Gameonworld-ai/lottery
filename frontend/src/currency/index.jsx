import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { platformLanguagePromise } from '../services/session';
import { fetchLkrPerUsd, readCachedRate, FALLBACK_LKR_PER_USD } from './rate';

export const CURRENCIES = [
  { code: 'chips', short: 'G' },
  { code: 'lkr', short: 'Rs' },
];

const STORAGE_KEY = 'lottery_currency';

// 1 chip == 1 USD by design — selecting/being detected as Sinhala defaults
// the display to LKR; every other language defaults to raw chips.
export function currencyForLanguage(lang) {
  return lang === 'si' ? 'lkr' : 'chips';
}

function isCurrency(code) {
  return CURRENCIES.some((c) => c.code === code);
}

function hasCurrencyParam() {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).has('currency');
}

function detectCurrency() {
  if (typeof window === 'undefined') return 'chips';
  const params = new URLSearchParams(window.location.search);
  const fromParam = params.get('currency');
  if (fromParam && isCurrency(fromParam)) return fromParam;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && isCurrency(stored)) return stored;
  } catch {
    // storage blocked — fall through to default
  }

  return 'chips';
}

const CurrencyContext = createContext(null);

export function CurrencyProvider({ children }) {
  const [currency, setCurrencyState] = useState(detectCurrency);
  const [rate, setRate] = useState(() => readCachedRate() || FALLBACK_LKR_PER_USD);

  const setCurrency = (code) => {
    if (!isCurrency(code)) return;
    setCurrencyState(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // storage blocked — in-memory state still updates for this session
    }
  };

  useEffect(() => {
    document.documentElement.dataset.currency = currency;
  }, [currency]);

  useEffect(() => {
    fetchLkrPerUsd().then((liveRate) => {
      if (liveRate) setRate(liveRate);
    });
  }, []);

  // Platform-driven default: only applies when there's no explicit
  // ?currency= override, so a manual in-game choice always wins on reload.
  useEffect(() => {
    if (hasCurrencyParam()) return;
    let cancelled = false;
    platformLanguagePromise.then((platformLang) => {
      if (!cancelled && platformLang) setCurrency(currencyForLanguage(platformLang));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const fmt = useMemo(() => {
    return (chips, opts = {}) => {
      const amount = Number(chips) || 0;
      if (currency === 'lkr') {
        return `Rs ${Math.round(amount * rate).toLocaleString('en-US')}`;
      }
      return opts.short ? amount.toFixed(0) : amount.toFixed(2);
    };
  }, [currency, rate]);

  const value = useMemo(
    () => ({ currency, setCurrency, rate, fmt }),
    [currency, rate, fmt]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error('useCurrency must be used within CurrencyProvider');
  return ctx;
}

export function useMoney() {
  return useCurrency().fmt;
}
