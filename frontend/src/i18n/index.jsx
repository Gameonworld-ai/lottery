import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { onPlatformPrefs } from '../services/session';
import { en } from './en';
import { si } from './si';
import { ta } from './ta';

export const LANGS = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'si', label: 'සිංහල', short: 'සිං' },
  { code: 'ta', label: 'தமிழ்', short: 'தமி' },
];

const DICTS = { en, si, ta };
const STORAGE_KEY = 'lottery_lang';

function isLang(code) {
  return LANGS.some((l) => l.code === code);
}

/** True when the URL carries a usable `?lang=`. Such an explicit request wins
 *  over the platform's launch-ticket language — otherwise there'd be no way to
 *  preview a language from inside the real embed. */
function hasLangParam() {
  if (typeof window === 'undefined') return false;
  return isLang(new URLSearchParams(window.location.search).get('lang'));
}

function detectLang() {
  if (typeof window === 'undefined') return 'en';
  const params = new URLSearchParams(window.location.search);
  const fromParam = params.get('lang');
  if (fromParam && isLang(fromParam)) return fromParam;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && isLang(stored)) return stored;
  } catch {
    // storage blocked (partitioned iframe) — fall through
  }

  const navLang = (navigator.language || '').slice(0, 2);
  if (isLang(navLang)) return navLang;

  return 'en';
}

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(detectLang);

  const setLang = useCallback((code) => {
    if (!isLang(code)) return;
    setLangState(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // storage blocked — the in-memory state still updates for this session
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // The platform sends the player's account language on the launch ticket, and
  // it wins over an in-game override on every launch. It arrives asynchronously
  // — and possibly before React mounted, which is why session.js listens at
  // module load and replays what it caught to late subscribers.
  useEffect(() => {
    if (hasLangParam()) return;
    return onPlatformPrefs(({ language }) => {
      if (isLang(language)) setLang(language);
    });
  }, [setLang]);

  const t = useMemo(() => {
    const dict = DICTS[lang] || DICTS.en;
    return (key, vars) => {
      let str = dict[key] ?? DICTS.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          str = str.replace(`{${k}}`, v);
        }
      }
      return str;
    };
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}

export function useT() {
  return useI18n().t;
}
