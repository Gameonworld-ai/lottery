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

export async function getWalletBalance(uuid) {
  const { data } = await api.get('/wallet/balance', { params: { uuid } });
  return data?.payload?.balance ?? 0;
}

export async function getCurrentGame(gameSessionUuid) {
  const { data } = await api.get('/game/current', { params: { gameSessionUuid } });
  return data?.payload || null;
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
    params: gameSessionUuid ? { gameSessionUuid } : {},
  });
  return data?.payload || [];
}
