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

// "a, b/ ,c" -> ['a', 'b', 'c']: trimmed, no trailing slash (browsers send the
// Origin header without one, so 'https://x.com/' would never match).
const originList = (v) =>
  String(v || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const frontendUrls = originList(process.env.FRONTEND_URL);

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

    // --- Admin-panel tunables (can all be changed live from /admin) --------
    // Max numbers one player may hold per round (0 = unlimited). Derived from
    // oneNumberPerUser at boot; the admin panel can set any value.
    maxNumbersPerUser: null,
    // true  = the winner is drawn from the numbers players bought (someone
    //         always wins when at least one ticket is sold).
    // false = draw from the whole grid, sold or not; an unsold number means
    //         nobody wins that round.
    drawFromSoldOnly: process.env.DRAW_FROM_SOLD_ONLY !== 'false',
    // true  = the round ends (winner drawn) as soon as every number on the
    //         grid is sold; the grid does not grow.
    // false = the grid grows when sold out and the round runs until its timer.
    endWhenSoldOut: process.env.END_WHEN_SOLD_OUT === 'true',
    // Global kill switch for buying numbers.
    purchasesEnabled: true,
    // How long the winner animation runs before the board resets (ms).
    winnerRevealDelayMs: toInt(process.env.WINNER_REVEAL_DELAY_MS, 5000),
    // Pin the LKR-per-chip exchange rate (0 = use the live rate).
    lkrPerChipOverride: 0,
    // Pay a fixed number of chips instead of converting prizeLkr (0 = off).
    prizeChipsOverride: 0,
    // 'fixed' = prize is prizeLkr / prizeChipsOverride.
    // 'pool'  = prize is poolSeedChips + ticket sales * poolPercent%.
    prizeMode: process.env.PRIZE_MODE === 'pool' ? 'pool' : 'fixed',
    // Share of ticket sales paid to the winner in pool mode (rest = house cut).
    poolPercent: toInt(process.env.POOL_PERCENT, 90),
    // Starting prize in chips for a pool-mode round (guaranteed minimum).
    poolSeedChips: toInt(process.env.POOL_SEED_CHIPS, 0),
  },

  wallet: {
    baseUrl: process.env.WALLET_API_BASE_URL || '',
    apiKey: process.env.WALLET_API_KEY || '',
    balancePath: process.env.WALLET_BALANCE_PATH || '/wallet/balance',
    debitPath: process.env.WALLET_DEBIT_PATH || '/wallet/debit',
    creditPath: process.env.WALLET_CREDIT_PATH || '/wallet/credit',
  },

  // First FRONTEND_URL entry is the game's public URL (used in join links).
  frontendUrl: frontendUrls[0] || 'http://localhost:5173',
  // Origins allowed by both Express CORS and Socket.io: the game frontend and
  // the admin panel (dev + prod), plus anything in FRONTEND_URL,
  // ADMIN_PANEL_URL and SOCKET_IO_CORS_ORIGIN (comma-separated).
  socketCorsOrigin: [
    ...new Set([
      // game frontend (dev)
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      // admin panel (dev; Vite moves to 5175 if 5174 is busy)
      'http://localhost:5174',
      'http://127.0.0.1:5174',
      'http://localhost:5175',
      'http://127.0.0.1:5175',
      'http://localhost:3000',
      'https://lottery.xcodelab.xyz',
      'https://mega.xcodelab.xyz',
      'https://app.gameonworld.ai',
      'https://gameonworld.ai',
      'https://dev.gameonworld.ai',
      ...frontendUrls,
      ...originList(process.env.ADMIN_PANEL_URL),
      ...originList(process.env.SOCKET_IO_CORS_ORIGIN),
    ]),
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

if (config.game.maxNumbersPerUser == null) {
  config.game.maxNumbersPerUser = config.game.oneNumberPerUser ? 1 : 0;
}

module.exports = config;
