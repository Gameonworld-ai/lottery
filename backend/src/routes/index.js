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
const admin = require('../controllers/adminController');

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

// Admin panel API — every route needs X-Admin-Key. Rate-limited per IP so the
// key can't be brute-forced.
const adminLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: false, message: 'Too many admin requests' },
});
const adminRouter = express.Router();
adminRouter.use(adminLimiter, requireAdminKey);
adminRouter.get('/verify', admin.verify);
adminRouter.get('/overview', admin.overview);
adminRouter.get('/sessions/:gameSessionUuid', admin.sessionDetail);
adminRouter.get('/settings', admin.getSettings);
adminRouter.put('/settings', admin.updateSettings);
adminRouter.post('/settings/reset', admin.resetSettings);
adminRouter.post('/announcement', admin.setAnnouncement);
adminRouter.get('/history', admin.history);
adminRouter.get('/players/:uuid', admin.player);
adminRouter.get('/audit-log', admin.auditLog);

adminRouter.post('/round/end', admin.endRound);
adminRouter.post('/round/restart', admin.restartRound);
adminRouter.post('/round/adjust-time', admin.adjustTime);
adminRouter.post('/round/set-time', admin.setTime);
adminRouter.post('/round/pause', admin.pauseRound);
adminRouter.post('/round/resume', admin.resumeRound);
adminRouter.post('/round/prize', admin.setRoundPrize);
adminRouter.post('/round/forced-winner', admin.setRiggedWinner);
adminRouter.post('/round/lock-purchases', admin.lockPurchases);
adminRouter.post('/round/remove-purchase', admin.removePurchase);
adminRouter.post('/round/grant-number', admin.grantNumber);

adminRouter.post('/sessions', admin.createSession);
adminRouter.post('/sessions/rename', admin.renameSession);
adminRouter.post('/sessions/close', admin.closeSession);
adminRouter.post('/sessions/reopen', admin.reopenSession);
adminRouter.post('/sessions/settings', admin.updateSessionSettings);
adminRouter.post('/sessions/listed', admin.setSessionListed);
adminRouter.post('/sessions/default', admin.setDefaultGame);
adminRouter.post('/players/add', admin.addPlayer);
adminRouter.post('/players/remove', admin.removePlayer);
adminRouter.post('/players/rename', admin.renamePlayer);
router.use('/admin', adminRouter);

// All routes below require a valid HMAC-SHA256 frontend signature
router.use(verifyFrontendSignature);

// Called once per iframe load, before any purchase can happen.
router.post('/exchange-launch-ticket', asyncHandler(sessionController.exchangeLaunchTicket));

router.get('/game/current', asyncHandler(gameController.getCurrent));
router.get('/game/latest', asyncHandler(gameController.getLatest));
router.get('/game/sessions', asyncHandler(gameController.listSessions));
router.post('/game/purchase', purchaseLimiter, asyncHandler(gameController.purchase));
router.get('/game/history', asyncHandler(gameController.history));
router.get('/wallet/balance', asyncHandler(walletController.getBalance));

module.exports = router;
