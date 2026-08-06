import { exchangeLaunchTicket } from './api';

/**
 * Platform launch-ticket handshake.
 *
 * The listener is attached at module load — before React mounts — because the
 * platform fires GAMEON_LAUNCH_TICKET once, unprompted, as soon as this iframe
 * loads. A listener registered inside a component's useEffect (which only runs
 * after the bundle has downloaded, parsed, and React has committed) can lose
 * that race, leaving the session token unresolved forever.
 *
 * Import this module before rendering (see main.jsx).
 */

const DEFAULT_GRACE_MS = 8000;
const PLATFORM_LANG_KEY = 'lottery_platform_lang';

let sessionToken = null;
let resolveSessionToken;
let resolvePlatformLanguage;

/** Resolves with the sessionToken once the ticket has been exchanged. */
export const sessionTokenPromise = new Promise((resolve) => {
  resolveSessionToken = resolve;
});

/**
 * Resolves with the platform's account language (e.g. 'en'/'si'/'ta') the
 * first time it's sent, or null if the platform never sends one, or sends
 * the same value already stored from a previous load (so a manual in-game
 * language choice isn't clobbered by a re-fire on remount).
 */
export const platformLanguagePromise = new Promise((resolve) => {
  resolvePlatformLanguage = resolve;
});

/** The token if we already have one, else null. Never throws. */
export function getSessionToken() {
  return sessionToken;
}

/** True only when the platform injected BOTH uuid and gameSessionUuid params. */
export function hasPlatformSession() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return Boolean(params.get('uuid') && params.get('gameSessionUuid'));
}

/**
 * True when a launch ticket should actually be expected — i.e. we are embedded
 * in the platform's frame, not a join link opened straight in a browser tab.
 *
 * This is the difference between "the token is late, wait for it" and "no
 * ticket is ever coming, don't hang".
 */
export function expectsPlatformTicket() {
  if (typeof window === 'undefined') return false;
  return hasPlatformSession() && window.parent !== window;
}

/**
 * Waits out the exchange if it is still in flight — the player can easily click
 * a number before the round trip finishes. Resolves null when no ticket is
 * coming at all, or when it has not arrived within the grace period.
 */
export function waitForSessionToken(timeoutMs = DEFAULT_GRACE_MS) {
  if (sessionToken) return Promise.resolve(sessionToken);
  if (!expectsPlatformTicket()) return Promise.resolve(null);
  return Promise.race([
    sessionTokenPromise,
    new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs)),
  ]);
}

function handleMessage(event) {
  if (event.source !== window.parent) return;
  const data = event.data;
  if (!data || data.type !== 'GAMEON_LAUNCH_TICKET') return;

  if (typeof data.language === 'string') {
    let previous = null;
    try {
      previous = localStorage.getItem(PLATFORM_LANG_KEY);
      localStorage.setItem(PLATFORM_LANG_KEY, data.language);
    } catch {
      // storage blocked in a partitioned iframe — still resolve for this load
    }
    resolvePlatformLanguage(data.language === previous ? null : data.language);
  }

  if (typeof data.ticket !== 'string') return;

  exchangeLaunchTicket(data.ticket)
    .then((token) => {
      sessionToken = token;
      resolveSessionToken(token);
    })
    .catch((err) => console.warn('[session] launch ticket exchange failed:', err?.message));
}

if (typeof window !== 'undefined' && hasPlatformSession()) {
  window.addEventListener('message', handleMessage);

  // Signals readiness for whenever the platform adopts a wait-for-ready
  // handshake instead of firing the ticket unconditionally on load.
  if (window.parent !== window) {
    window.parent.postMessage({ type: 'GAMEON_GAME_READY' }, '*');
  }
}
