const adminService = require('../services/adminService');
const settingsService = require('../services/settingsService');
const { getAllConnectionCounts, getConnectionCount } = require('../sockets');

const operatorOf = (req) => String(req.headers['x-admin-name'] || 'admin').slice(0, 60);

/**
 * Wrap a write action: run it with { io, ...body }, record it in the audit
 * log (success or failure) and reply with { status, payload }.
 */
function action(name, fn) {
  return async (req, res) => {
    const io = req.app.get('io');
    const body = req.body || {};
    const params = { ...req.params, ...body };
    try {
      const payload = await fn({ io, ...params }, req);
      adminService.writeLog({
        action: name,
        operator: operatorOf(req),
        gameSessionUuid: params.gameSessionUuid || (params.all ? 'ALL' : null),
        params,
        ok: true,
        ip: req.ip,
      });
      res.json({ status: true, payload });
    } catch (err) {
      adminService.writeLog({
        action: name,
        operator: operatorOf(req),
        gameSessionUuid: params.gameSessionUuid || null,
        params,
        ok: false,
        message: err.message,
        ip: req.ip,
      });
      res.status(err.status || 500).json({ status: false, message: err.message, details: err.details });
    }
  };
}

const read = (fn) => async (req, res) => {
  try {
    res.json({ status: true, payload: await fn(req) });
  } catch (err) {
    res.status(err.status || 500).json({ status: false, message: err.message });
  }
};

module.exports = {
  // reads
  verify: read(async (req) => ({ ok: true, operator: operatorOf(req) })),
  overview: read(() => adminService.overview(getAllConnectionCounts())),
  sessionDetail: read((req) =>
    adminService.sessionDetail(req.params.gameSessionUuid, getConnectionCount(req.params.gameSessionUuid))
  ),
  getSettings: read(async () => ({
    effective: settingsService.getEffective(),
    overrides: await settingsService.getOverrides(),
    defaults: Object.fromEntries(settingsService.EDITABLE_KEYS.map((k) => [k, settingsService.DEFAULTS[k]])),
    announcement: settingsService.getAnnouncement(),
  })),
  history: read((req) => adminService.history(req.query)),
  player: read((req) => adminService.playerLookup({ uuid: req.params.uuid })),
  auditLog: read((req) => adminService.auditLog(req.query)),

  // round control
  endRound: action('round.end', adminService.endRound),
  restartRound: action('round.restart', adminService.restartRound),
  adjustTime: action('round.adjust_time', adminService.adjustTime),
  setTime: action('round.set_time', adminService.setTime),
  pauseRound: action('round.pause', adminService.pauseRound),
  resumeRound: action('round.resume', adminService.resumeRound),
  setRoundPrize: action('round.set_prize', adminService.setRoundPrize),
  setRiggedWinner: action('round.set_forced_winner', adminService.setRiggedWinner),
  lockPurchases: action('round.lock_purchases', adminService.lockPurchases),
  removePurchase: action('purchase.remove', adminService.removePurchase),
  grantNumber: action('purchase.grant', adminService.grantNumber),

  // players & sessions
  addPlayer: action('player.add', adminService.addPlayer),
  removePlayer: action('player.remove', adminService.removePlayer),
  renamePlayer: action('player.rename', adminService.renamePlayer),
  createSession: action('session.create', adminService.createSession),
  renameSession: action('session.rename', adminService.renameSession),
  closeSession: action('session.close', adminService.closeSession),
  reopenSession: action('session.reopen', adminService.reopenSession),

  // global
  updateSettings: action('settings.update', ({ io, patch, applyToCurrentRounds }) =>
    adminService.updateSettings({ io, patch, applyToCurrentRounds })
  ),
  resetSettings: action('settings.reset', adminService.resetSettings),
  updateSessionSettings: action('session.settings', adminService.updateSessionSettings),
  setSessionListed: action('session.listed', adminService.setSessionListed),
  setDefaultGame: action('session.default', adminService.setDefaultGame),
  setAnnouncement: action('announcement.set', adminService.setAnnouncement),
};
