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

let sessionToken = null;
let resolveSessionToken;

/** Resolves with the sessionToken once the ticket has been exchanged. */
export const sessionTokenPromise = new Promise((resolve) => {
  resolveSessionToken = resolve;
});

/**
 * The language and currency the platform wants this launch rendered in, exactly
 * as they arrived (lowercased); either is null when the message omitted it.
 *
 * @typedef {{ language: string | null, currency: string | null }} PlatformPrefs
 */

/** @type {PlatformPrefs | null} */
let latestPrefs = null;
const prefsListeners = new Set();

/**
 * Subscribes to the platform's launch preferences. Fires immediately if a launch
 * message already arrived (the listener is attached at module load, so it
 * usually has), and again for every later message.
 *
 * The platform is the authority on every launch: whatever it sends wins over the
 * player's in-game menu choice, so leaving the game and coming back always
 * restores the account's own language and currency. A callback rather than a
 * promise because the platform may post more than once per launch, and the last
 * word has to be the one that sticks.
 *
 * @param {(prefs: PlatformPrefs) => void} cb
 * @returns {() => void} unsubscribe
 */
export function onPlatformPrefs(cb) {
  prefsListeners.add(cb);
  if (latestPrefs) cb(latestPrefs);
  return () => {
    prefsListeners.delete(cb);
  };
}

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

  // Handled before the ticket check so a message carrying only a language or
  // currency still applies.
  const language = typeof data.language === 'string' ? data.language.toLowerCase() : null;
  const currency = typeof data.currency === 'string' ? data.currency.toLowerCase() : null;
  if (language || currency) {
    latestPrefs = { language, currency };
    for (const cb of prefsListeners) cb(latestPrefs);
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
