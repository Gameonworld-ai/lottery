/**
 * LKR-per-USD exchange rate, with a three-layer fallback chain so the game
 * never shows a broken/zero amount:
 *   1. FALLBACK_LKR_PER_USD — compiled-in constant, used if nothing else works.
 *   2. localStorage cache (readCachedRate) — used as the initial value so the
 *      first paint is already correct; ignored once older than TTL_MS.
 *   3. A live fetch on CurrencyProvider mount, which refreshes the cache.
 */

// Platform backend host — differs between dev and prod, so it comes from the
// environment rather than being compiled in.
const GAMEON_BACKEND_URL =
  import.meta.env.VITE_GAMEON_BACKEND_URL || 'https://backend-api.gameonworld.ai';

const RATE_URL = `${GAMEON_BACKEND_URL.replace(/\/+$/, '')}/api/open/v1/exchange-rate/latest?currency=USD`;

const TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const STORAGE_KEY = 'lottery_fx_rate';
export const FALLBACK_LKR_PER_USD = 332;

function isSaneRate(rate) {
  return typeof rate === 'number' && Number.isFinite(rate) && rate > 0;
}

export function readCachedRate() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const { rate, at } = JSON.parse(raw);
    if (!isSaneRate(rate) || Date.now() - at > TTL_MS) return null;
    return rate;
  } catch {
    return null;
  }
}

function writeCachedRate(rate) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ rate, at: Date.now() }));
  } catch {
    // storage blocked — the fetched rate is still used for this session
  }
}

/** One chip == one USD by design; this resolves the LKR-per-chip rate. */
export async function fetchLkrPerUsd() {
  try {
    const r = await fetch(RATE_URL);
    if (!r.ok) return null;
    const body = await r.json();
    const rate = body?.content?.rate;
    if (!isSaneRate(rate)) return null;
    writeCachedRate(rate);
    return rate;
  } catch {
    return null;
  }
}
