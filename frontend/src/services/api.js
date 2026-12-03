import axios from 'axios';
import { buildAuthHeaders } from '../utils/signature';

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

export const api = axios.create({
  baseURL: `${baseURL}/api`,
  timeout: 10000,
});

/**
 * Attach HMAC-SHA256 signature headers to every outgoing request.
 * The interceptor is async so Axios will wait for the promise before sending.
 */
api.interceptors.request.use(async (config) => {
  const authHeaders = await buildAuthHeaders();
  config.headers = {
    ...config.headers,
    ...authHeaders,
  };
  return config;
});

/**
 * Exchanges the platform launch ticket for a sessionToken, which ticket
 * purchases carry instead of a bare uuid — the backend can't verify that a
 * plain uuid was really us, but it can verify this. Relayed through our own
 * backend; we never call the GameOn backend directly.
 */
export async function exchangeLaunchTicket(launchTicket) {
  const { data } = await api.post('/exchange-launch-ticket', { launchTicket });
  const sessionToken = data?.payload?.sessionToken;
  if (!data?.status || !sessionToken) {
    throw new Error(data?.message || 'Failed to exchange launch ticket');
  }
  return sessionToken;
}

export async function getWalletBalance(uuid) {
  const { data } = await api.get('/wallet/balance', { params: { uuid } });
  return data?.payload?.balance ?? 0;
}

export async function getCurrentGame(gameSessionUuid) {
  const { data } = await api.get('/game/current', { params: { gameSessionUuid } });
  return data?.payload || null;
}

// Sessions the player can switch between. `include` (ids) adds the player's
// own rooms even when the admin hasn't listed them.
export async function getSessions(include = []) {
  const ids = [...new Set(include.filter(Boolean))];
  const { data } = await api.get('/game/sessions', { params: ids.length ? { include: ids.join(',') } : {} });
  return data?.payload || [];
}

export async function getLatestGame() {
  const { data } = await api.get('/game/latest');
  return data?.payload || null;
}

export async function createRoom(payload) {
  const { data } = await api.post('/createRoomV2', payload);
  return data;
}

export async function getHistory(gameSessionUuid) {
  const { data } = await api.get('/game/history', {
    params: { ...(gameSessionUuid ? { gameSessionUuid } : {}), winnersOnly: 1 },
  });
  return data?.payload || [];
}
