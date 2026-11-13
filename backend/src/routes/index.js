const express = require('express');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const asyncHandler = require('../middleware/asyncHandler');
const verifyFrontendSignature = require('../middleware/verifyFrontendSignature');
const requireAdminKey = require('../middleware/requireAdminKey');
const roomController = require('../controllers/roomController');
const gameController = require('../controllers/gameController');
const walletController = require('../controllers/walletController');
const sessionController = require('../controllers/sessionController');

const router = express.Router();

const purchaseLimiter = rateLimit({
  windowMs: config.rateLimit.purchaseWindowMs,
  max: config.rateLimit.purchaseMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: false, message: 'Too many purchase requests, please slow down.' },
});

router.get('/health', (req, res) =>
  res.json({ status: true, message: 'ok', uptime: process.uptime() })
);

// Public routes
router.post('/createRoomV2', asyncHandler(roomController.createRoomV2));
router.get('/game/status', asyncHandler(gameController.getStatus));
router.get('/game/top-winner', asyncHandler(gameController.getTopWinner));

// Operator routes — guarded by the server-only ADMIN_API_KEY, not the
// frontend signature (whose secret ships in the client bundle).
router.post('/game/end-round', requireAdminKey, asyncHandler(gameController.endRound));

// All routes below require a valid HMAC-SHA256 frontend signature
router.use(verifyFrontendSignature);

// Called once per iframe load, before any purchase can happen.
router.post('/exchange-launch-ticket', asyncHandler(sessionController.exchangeLaunchTicket));

router.get('/game/current', asyncHandler(gameController.getCurrent));
router.get('/game/latest', asyncHandler(gameController.getLatest));
router.post('/game/purchase', purchaseLimiter, asyncHandler(gameController.purchase));
router.get('/game/history', asyncHandler(gameController.history));
router.get('/wallet/balance', asyncHandler(walletController.getBalance));

module.exports = router;
