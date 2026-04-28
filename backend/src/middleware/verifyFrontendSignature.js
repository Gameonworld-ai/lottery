const crypto = require('crypto');
const config = require('../config');

/**
 * Verifies HMAC-SHA256 signature sent by the frontend on every API call.
 *
 * Expected headers:
 *   X-Signature  – HMAC-SHA256 hex of the timestamp string
 *   X-Timestamp  – Unix epoch in milliseconds (as a string)
 *
 * Rejects with 401 if the timestamp is older than 5 minutes.
 * Rejects with 403 if the HMAC does not match.
 */
function verifyFrontendSignature(req, res, next) {
  const signature = req.headers['x-signature'];
  const timestamp = req.headers['x-timestamp'];

  if (!signature || !timestamp) {
    return res.status(401).json({ success: false, message: 'Missing signature' });
  }

  const now = Date.now();
  if (Math.abs(now - parseInt(timestamp, 10)) > 5 * 60 * 1000) {
    return res.status(401).json({ success: false, message: 'Timestamp expired' });
  }

  const secret = config.frontendSecretKey;
  if (!secret) {
    console.error('[auth] FRONTEND_SECRET_KEY is not configured – rejecting all requests');
    return res.status(500).json({ success: false, message: 'Server misconfiguration' });
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(timestamp.toString())
    .digest('hex');

  // Use timingSafeEqual to prevent timing-based side-channel attacks
  const expectedBuf = Buffer.from(expected, 'hex');
  const receivedBuf = Buffer.from(signature, 'hex');

  if (
    expectedBuf.length !== receivedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, receivedBuf)
  ) {
    return res.status(403).json({ success: false, message: 'Invalid signature' });
  }

  next();
}

module.exports = verifyFrontendSignature;
