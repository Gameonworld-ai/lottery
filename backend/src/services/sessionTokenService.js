/**
 * Platform launch-ticket / session-token bridge.
 *
 * This is the seam every money-moving path MUST go through before trusting a
 * client-supplied identity field (`uuid`) for anything — game logic, purchase
 * records, or the wallet.
 *
 * verifyFrontendSignature only proves a request came from this frontend within a
 * time window; it does not sign the body, so a player can freely edit `uuid` in
 * devtools (or in a socket payload) and buy tickets as somebody else. The
 * sessionToken is the only value in the request that the platform itself
 * vouches for.
 *
 * Flow:
 *   1. Platform frontend postMessage's a single-use launch ticket into this
 *      game's iframe (`GAMEON_LAUNCH_TICKET`).
 *   2. This game's frontend relays it to POST /api/exchange-launch-ticket
 *      (below) — it never calls gaming-app-backend directly.
 *   3. We exchange the ticket for a longer-lived sessionToken and hand it back.
 *   4. The frontend sends that token with every purchase; we resolve it here to
 *      the platform-verified uuid.
 */
const axios = require('axios');
const config = require('../config');

const PLATFORM_TIMEOUT_MS = 8000;

class InvalidSessionTokenError extends Error {
  constructor(message = 'Invalid or expired session token') {
    super(message);
    this.name = 'InvalidSessionTokenError';
    this.status = 401;
    this.code = 'INVALID_SESSION_TOKEN';
  }
}

/**
 * Exchanges a launch ticket for a sessionToken.
 * Returns null if the ticket is missing / expired / already used.
 */
async function exchangeLaunchTicket(launchTicket) {
  if (!launchTicket || typeof launchTicket !== 'string') return null;

  if (!config.session.platformConfigured) {
    // Local dev with no platform configured — mirrors the mock wallet in
    // walletService. The ticket doubles as the sessionToken, which
    // resolveSessionToken then echoes back as the uuid.
    console.log('[session] dev stub: no GAMEON_BACKEND_URL, echoing launchTicket as sessionToken');
    return launchTicket;
  }

  let response;
  try {
    response = await axios.post(
      `${config.gameonBackendUrl}/api/sdk/v1/game-session/exchange-launch-ticket`,
      { launchTicket },
      { timeout: PLATFORM_TIMEOUT_MS }
    );
  } catch (err) {
    console.error('[session] exchange-launch-ticket failed:', err?.response?.data || err.message);
    return null;
  }

  const sessionToken = response.data?.content?.sessionToken;
  return response.data?.status && sessionToken ? sessionToken : null;
}

/**
 * Resolves a sessionToken to the uuid the platform minted it for.
 * Throws InvalidSessionTokenError if it is missing, expired, or unverifiable.
 */
async function resolveSessionToken(sessionToken) {
  if (!sessionToken || typeof sessionToken !== 'string') throw new InvalidSessionTokenError();

  if (!config.session.platformConfigured) {
    console.log('[session] dev stub: no GAMEON_BACKEND_URL, echoing sessionToken as uuid');
    return sessionToken;
  }

  let response;
  try {
    response = await axios.post(
      `${config.gameonBackendUrl}/api/sdk/v1/game-session/validate-session-token`,
      { sessionToken },
      { timeout: PLATFORM_TIMEOUT_MS }
    );
  } catch (err) {
    console.error('[session] validate-session-token failed:', err?.response?.data || err.message);
    throw new InvalidSessionTokenError();
  }

  const uuid = response.data?.content?.uuid;
  if (!response.data?.status || !uuid) throw new InvalidSessionTokenError();
  return uuid;
}

/**
 * The single choke point for "who is this request really from?".
 *
 * With a sessionToken, the platform-verified uuid wins and the client-claimed
 * one is ignored (a mismatch is logged — it means either a stale join link or a
 * tampered payload).
 *
 * Without one, behaviour depends on config.session.requireSessionToken: on by
 * default in production, off in development so the README's join-link / curl
 * flows keep working against a mock wallet.
 */
async function resolvePlayerUuid({ sessionToken, uuid }) {
  if (sessionToken) {
    const verified = await resolveSessionToken(sessionToken);
    if (uuid && uuid !== verified) {
      console.warn(
        `[session] claimed uuid ${uuid} does not match token-verified uuid ${verified} — using the verified one`
      );
    }
    return verified;
  }

  if (config.session.requireSessionToken) {
    throw new InvalidSessionTokenError('sessionToken is required');
  }

  if (!uuid) {
    const err = new Error('uuid is required');
    err.status = 400;
    err.code = 'MISSING_UUID';
    throw err;
  }

  console.warn(
    `[session] accepting unverified uuid ${uuid} (REQUIRE_SESSION_TOKEN is off — development only)`
  );
  return uuid;
}

module.exports = {
  InvalidSessionTokenError,
  exchangeLaunchTicket,
  resolveSessionToken,
  resolvePlayerUuid,
};
