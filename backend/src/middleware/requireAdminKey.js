const crypto = require('crypto');
const config = require('../config');

/** Requires `X-Admin-Key: <ADMIN_API_KEY>`. Disabled (503) when no key is set. */
function requireAdminKey(req, res, next) {
  const expected = config.adminApiKey;
  if (!expected) {
    return res.status(503).json({ status: false, message: 'Admin endpoints are not configured' });
  }
  const provided = String(req.headers['x-admin-key'] || '');
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  if (!provided || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ status: false, message: 'Invalid admin key' });
  }
  next();
}

module.exports = requireAdminKey;
