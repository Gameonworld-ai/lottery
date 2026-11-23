require('dotenv').config();

const toInt = (v, fallback) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
};

const hours = toInt(process.env.GAME_INTERVAL_HOURS, 168);
const minutes = toInt(process.env.GAME_INTERVAL_MINUTES, 0);
const intervalMs = (hours * 60 + minutes) * 60 * 1000;

// Toggle: limit each player to a single number per round.
const ONE_NUMBER_PER_USER = true;

const env = process.env.NODE_ENV || 'development';

const config = {
  env,
  port: toInt(process.env.PORT, 5000),

  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/lottery-game',

  game: {
    intervalMs: intervalMs > 0 ? intervalMs : 2 * 60 * 60 * 1000,
    intervalHours: hours,
    intervalMinutes: minutes,
    // Numbers shown when a round starts. Once every number is taken the grid
    // grows by NUMBER_INCREMENT (e.g. 100 -> 110 -> 120 ...).
    numberCount: toInt(process.env.NUMBER_COUNT, 50),
    numberIncrement: Math.max(toInt(process.env.NUMBER_INCREMENT, 10), 1),
    numberPrice: toInt(process.env.NUMBER_PRICE, 0), // free entry
    // Fixed cash prize per round, in LKR (paid out in chips at the live rate).
    prizeLkr: toInt(process.env.PRIZE_LKR, 10000),
    // When true, each player may hold at most ONE number per round.
    // Flip this constant to turn the rule on/off, or override at deploy time
    // with ONE_NUMBER_PER_USER=true|false.
    oneNumberPerUser: process.env.ONE_NUMBER_PER_USER
      ? process.env.ONE_NUMBER_PER_USER === 'true'
      : ONE_NUMBER_PER_USER,
    // Optional: the session logged-out spectators are shown. When unset they
    // see whichever active session players bet in most recently.
    spectatorSessionUuid: process.env.SPECTATOR_GAME_SESSION_UUID || '',
  },

  wallet: {
    baseUrl: process.env.WALLET_API_BASE_URL || '',
    apiKey: process.env.WALLET_API_KEY || '',
    balancePath: process.env.WALLET_BALANCE_PATH || '/wallet/balance',
    debitPath: process.env.WALLET_DEBIT_PATH || '/wallet/debit',
    creditPath: process.env.WALLET_CREDIT_PATH || '/wallet/credit',
  },

  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  socketCorsOrigin: [
    'http://localhost:5173',
    'https://lottery.xcodelab.xyz',
    'https://mega.xcodelab.xyz',
    'https://app.gameonworld.ai',
    'https://gameonworld.ai',
    'https://dev.gameonworld.ai',
    'http://localhost:3000',
    ...(process.env.SOCKET_IO_CORS_ORIGIN ? process.env.SOCKET_IO_CORS_ORIGIN.split(',') : []),
  ],

  rateLimit: {
    purchaseWindowMs: toInt(process.env.PURCHASE_RATE_LIMIT_WINDOW_MS, 10000),
    purchaseMax: toInt(process.env.PURCHASE_RATE_LIMIT_MAX, 15),
  },

  gameonBackendUrl: process.env.GAMEON_BACKEND_URL || 'https://backend.xcodelab.xyz',

  session: {
    // Only a real GAMEON_BACKEND_URL makes the launch-ticket / session-token
    // endpoints reachable; without one they are stubbed for local dev.
    platformConfigured: Boolean(process.env.GAMEON_BACKEND_URL),

    // When on, a purchase without a platform-verified sessionToken is rejected
    // outright — a client-supplied `uuid` is never trusted. Defaults to on in
    // production; off in development so the README's join-link and curl flows
    // still work without a platform parent frame to postMessage a ticket.
    requireSessionToken: process.env.REQUIRE_SESSION_TOKEN
      ? process.env.REQUIRE_SESSION_TOKEN === 'true'
      : env === 'production',
  },

  // Shared secret for frontend → backend HMAC-SHA256 request signing
  frontendSecretKey: process.env.FRONTEND_SECRET_KEY || '',

  // Server-only key for operator endpoints (e.g. force-ending a round). Never
  // ship this to the frontend; when unset those endpoints are disabled.
  adminApiKey: process.env.ADMIN_API_KEY || '',
};

module.exports = config;
