const express = require('express');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const asyncHandler = require('../middleware/asyncHandler');
const verifyFrontendSignature = require('../middleware/verifyFrontendSignature');
const roomController = require('../controllers/roomController');
const gameController = require('../controllers/gameController');
const walletController = require('../controllers/walletController');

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

// All routes below require a valid HMAC-SHA256 frontend signature
router.use(verifyFrontendSignature);

router.get('/game/current', asyncHandler(gameController.getCurrent));
router.get('/game/latest', asyncHandler(gameController.getLatest));
router.post('/game/purchase', purchaseLimiter, asyncHandler(gameController.purchase));
router.get('/game/history', asyncHandler(gameController.history));
router.get('/wallet/balance', asyncHandler(walletController.getBalance));

module.exports = router;
