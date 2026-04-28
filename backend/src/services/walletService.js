const axios = require('axios');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { generateSignedRequest } = require('gameon-sdk-auth');

const GAMEON_BACKEND_URL = process.env.GAMEON_BACKEND_URL || 'http://localhost:5000';
const DEVELOPER_ID = process.env.DEVELOPER_ID;
const privateKeyPath = process.env.PRIVATE_KEY_PATH || path.join(__dirname, "../../private_key.pem");
let privateKey = null;
try {
  privateKey = process.env.PRIVATE_KEY || fs.readFileSync(privateKeyPath, "utf8");
} catch (e) {
  console.warn("Could not load private key from", privateKeyPath);
}

const MOCK_WALLETS = new Map();
const MOCK_DEFAULT_BALANCE = 100;

function mockBalance(userUuid) {
  if (!MOCK_WALLETS.has(userUuid)) MOCK_WALLETS.set(userUuid, MOCK_DEFAULT_BALANCE);
  return MOCK_WALLETS.get(userUuid);
}

function mockDebit(userUuid, amount) {
  const current = mockBalance(userUuid);
  if (current < amount) {
    const err = new Error('Insufficient balance');
    err.code = 'INSUFFICIENT_BALANCE';
    throw err;
  }
  MOCK_WALLETS.set(userUuid, current - amount);
  return MOCK_WALLETS.get(userUuid);
}

function mockCredit(userUuid, amount) {
  const current = mockBalance(userUuid);
  MOCK_WALLETS.set(userUuid, current + amount);
  return MOCK_WALLETS.get(userUuid);
}

function isExternalEnabled() {
  return Boolean(config.wallet.baseUrl);
}

function client() {
  return axios.create({
    baseURL: config.wallet.baseUrl,
    timeout: 8000,
    headers: config.wallet.apiKey
      ? { Authorization: `Bearer ${config.wallet.apiKey}` }
      : {},
  });
}

async function getBalance(userUuid) {
  if (DEVELOPER_ID && privateKey) {
    try {
      const payload = {userUuid};
      const { signature } = generateSignedRequest(payload, privateKey);
      
      const response = await axios.get(
        `${GAMEON_BACKEND_URL}/api/sdk/v1/game-session/get-user-coin-balance?userUuid=${userUuid}`,
        {
          headers: {
            "X-Developer-ID": DEVELOPER_ID,
            "X-Signature": signature,
          },
        }
      );
      
      console.log("GameOn SDK getBalance Response Data:", JSON.stringify(response.data, null, 2));

      return { 
        balance: Number(response.data?.content ?? 0), 
        mock: false 
      };
    } catch (err) {
      console.error("GameOn SDK getBalance error:", err?.response?.data || err.message);
    }
  } else {
    console.warn("DEVELOPER_ID or privateKey is missing. DEVELOPER_ID:", DEVELOPER_ID, "privateKey loaded:", !!privateKey);
  }

  if (!isExternalEnabled()) {
    return { balance: mockBalance(userUuid), mock: true };
  }
  const { data } = await client().get(config.wallet.balancePath, {
    params: { userUuid },
  });
  return { balance: Number(data?.balance ?? data?.payload?.balance ?? 0), mock: false };
}

async function debit(userUuid, amount, meta = {}) {
  if (DEVELOPER_ID && privateKey) {
    const res = await getBalance(userUuid);
    if (res.balance < amount) {
      const err = new Error('Insufficient balance');
      err.code = 'INSUFFICIENT_BALANCE';
      throw err;
    }
    return { success: true, balance: res.balance - amount, mock: false };
  }

  if (!isExternalEnabled()) {
    const newBalance = mockDebit(userUuid, amount);
    return { success: true, balance: newBalance, mock: true };
  }
  const { data } = await client().post(config.wallet.debitPath, {
    userUuid,
    amount,
    ...meta,
  });
  return { success: true, balance: Number(data?.balance ?? 0), mock: false, raw: data };
}

async function credit(userUuid, amount, meta = {}) {
  if (DEVELOPER_ID && privateKey) {
    const res = await getBalance(userUuid);
    return { success: true, balance: res.balance + amount, mock: false };
  }

  if (!isExternalEnabled()) {
    const newBalance = mockCredit(userUuid, amount);
    return { success: true, balance: newBalance, mock: true };
  }
  const { data } = await client().post(config.wallet.creditPath, {
    userUuid,
    amount,
    ...meta,
  });
  return { success: true, balance: Number(data?.balance ?? 0), mock: false, raw: data };
}

async function updateUserCoinAction(uuid, actionType, amount, sessionUuid) {
  if (DEVELOPER_ID && privateKey) {
    try {
      const payload = {
        uuid,
        actionType,
        amount,
        sessionUuid: sessionUuid,
      };
      const { signature } = generateSignedRequest(payload, privateKey);

      const response = await axios.post(
        `${GAMEON_BACKEND_URL}/api/sdk/v1/game-session/usercoin-action/update`,
        payload,
        {
          headers: {
            "Content-Type": "application/json",
            "X-Developer-ID": DEVELOPER_ID,
            "X-Signature": signature,
          }
        }
      );
      console.log(`[walletService] GameOn SDK updateUserCoinAction SUCCESS for ${uuid} (${actionType}):`, response.data);
      return response.data;
    } catch (err) {
      console.error("GameOn SDK updateUserCoinAction error:", err?.response?.data || err.message);
    }
  } else {
    console.warn("DEVELOPER_ID or privateKey is missing for updateUserCoinAction.");
  }
}

module.exports = {
  getBalance,
  debit,
  credit,
  updateUserCoinAction,
  isExternalEnabled,
};
