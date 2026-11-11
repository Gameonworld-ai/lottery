import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { onPlatformPrefs } from '../services/session';
import { fetchLkrPerUsd, readCachedRate, FALLBACK_LKR_PER_USD } from './rate';

export const CURRENCIES = [
  { code: 'chips', short: 'G' },
  { code: 'lkr', short: 'LKR' },
];

const STORAGE_KEY = 'lottery_currency';

/**
 * Which display unit a platform currency code maps onto. The platform talks in
 * real-world currencies; anything that isn't rupees renders in chips, which is
 * the platform's own unit (1 chip = 1 USD) and the only other thing we can draw.
 * So `LKR` → rupees, `USD` (or anything else) → GameOn chips.
 */
export function currencyForPlatform(code) {
  return String(code).toLowerCase() === 'lkr' ? 'lkr' : 'chips';
}

// Fallback for a platform old enough to send only a language: Sinhala implies a
// Sri Lankan player, so rupees. Used only when no `currency` came with it.
export function currencyForLanguage(lang) {
  return lang === 'si' ? 'lkr' : 'chips';
}

function isCurrency(code) {
  return CURRENCIES.some((c) => c.code === code);
}

/** An explicit `?currency=` beats the platform's launch ticket, so a currency
 *  can still be previewed from inside the real embed. */
function hasCurrencyParam() {
  if (typeof window === 'undefined') return false;
  return isCurrency(new URLSearchParams(window.location.search).get('currency'));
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

  const setCurrency = useCallback((code) => {
    if (!isCurrency(code)) return;
    setCurrencyState(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // storage blocked — in-memory state still updates for this session
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.currency = currency;
  }, [currency]);

  useEffect(() => {
    fetchLkrPerUsd().then((liveRate) => {
      if (liveRate) setRate(liveRate);
    });
  }, []);

  // The platform's launch ticket carries the account's currency, and that wins
  // on every launch — a player who switched units in the menu is back on the
  // platform's own currency the next time they open the game. The language is
  // only consulted when the message carried no currency at all.
  //
  // Goes through `setCurrency`, not the raw state setter, so the unit is already
  // right on the first paint of the *next* launch, before the message lands.
  useEffect(() => {
    if (hasCurrencyParam()) return;
    return onPlatformPrefs(({ language, currency: platformCurrency }) => {
      if (platformCurrency) setCurrency(currencyForPlatform(platformCurrency));
      else if (language) setCurrency(currencyForLanguage(language));
    });
  }, [setCurrency]);

  const fmt = useMemo(() => {
    return (chips, opts = {}) => {
      const amount = Number(chips) || 0;
      if (currency === 'lkr') {
        return `LKR ${Math.round(amount * rate).toLocaleString('en-US')}`;
      }
      return opts.short ? amount.toFixed(0) : amount.toFixed(2);
    };
  }, [currency, rate]);

  // A fixed LKR amount (the cash prize): shown as rupees in LKR mode, and as its
  // chip (USD) equivalent in chips mode.
  const fmtLkr = useMemo(() => {
    return (lkr, opts = {}) =>
      currency === 'lkr'
        ? `LKR ${Math.round(Number(lkr) || 0).toLocaleString('en-US')}`
        : fmt((Number(lkr) || 0) / rate, opts);
  }, [currency, rate, fmt]);

  const value = useMemo(
    () => ({ currency, setCurrency, rate, fmt, fmtLkr }),
    [currency, rate, fmt, fmtLkr]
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
