/**
 * HMAC-SHA256 request signing utility (browser Web Crypto API).
 *
 * The frontend and backend share a secret key (`VITE_FRONTEND_SECRET_KEY`).
 * Every outgoing API request attaches two headers:
 *   X-Timestamp – current epoch milliseconds (string)
 *   X-Signature – HMAC-SHA256(secret, timestamp) as a hex string
 *
 * The backend verifies these headers and rejects stale (>5 min) or tampered
 * requests before they ever reach a controller.
 */

const SECRET_KEY = import.meta.env.VITE_FRONTEND_SECRET_KEY || '';

// Cache the imported CryptoKey so we only call importKey() once per session.
let _cryptoKey = null;

async function getCryptoKey() {
  if (_cryptoKey) return _cryptoKey;

  if (!SECRET_KEY) {
    console.error('[signature] VITE_FRONTEND_SECRET_KEY is not set – requests will be rejected by the backend');
  }

  const keyMaterial = new TextEncoder().encode(SECRET_KEY);
  _cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'HMAC', hash: 'SHA-256' },
    false,           // not extractable
    ['sign']
  );

  return _cryptoKey;
}

/**
 * Returns an object with the two auth headers that must be attached to every
 * API request.
 *
 * @returns {Promise<{ 'X-Timestamp': string, 'X-Signature': string }>}
 */
export async function buildAuthHeaders() {
  const timestamp = Date.now().toString();
  const key = await getCryptoKey();
  const data = new TextEncoder().encode(timestamp);
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, data);

  // Convert ArrayBuffer → hex string (matches Node's .digest('hex'))
  const hexSignature = Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return {
    'X-Timestamp': timestamp,
    'X-Signature': hexSignature,
  };
}
