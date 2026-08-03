const sessionTokenService = require('../services/sessionTokenService');

/**
 * POST /api/exchange-launch-ticket
 *
 * Relay for the single-use ticket this game's frontend receives via
 * postMessage from the platform parent frame. The frontend never talks to
 * gaming-app-backend directly — same reasoning as the wallet routes.
 *
 * Returns a longer-lived sessionToken the frontend then sends with every
 * ticket purchase.
 */
async function exchangeLaunchTicket(req, res) {
  const { launchTicket } = req.body || {};
  if (!launchTicket) {
    return res.status(400).json({ status: false, message: 'launchTicket is required' });
  }

  const sessionToken = await sessionTokenService.exchangeLaunchTicket(launchTicket);
  if (!sessionToken) {
    return res.status(400).json({ status: false, message: 'Invalid or expired launch ticket' });
  }

  res.json({ status: true, payload: { sessionToken } });
}

module.exports = { exchangeLaunchTicket };
