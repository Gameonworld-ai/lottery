const BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const KEY_STORE = 'lottery_admin_key';
const NAME_STORE = 'lottery_admin_name';

function store() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export const auth = {
  get key() {
    return store()?.getItem(KEY_STORE) || '';
  },
  get name() {
    return store()?.getItem(NAME_STORE) || '';
  },
  save(key, name) {
    store()?.setItem(KEY_STORE, key);
    store()?.setItem(NAME_STORE, name || 'admin');
  },
  clear() {
    store()?.removeItem(KEY_STORE);
    store()?.removeItem(NAME_STORE);
  },
};

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, body, keyOverride) {
  const res = await fetch(`${BASE}/api/admin${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Key': keyOverride ?? auth.key,
      'X-Admin-Name': auth.name || 'admin',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // non-JSON
  }
  if (!res.ok || data?.status === false) {
    if (res.status === 401) window.dispatchEvent(new Event('admin:unauthorized'));
    throw new ApiError(data?.message || `Request failed (${res.status})`, res.status);
  }
  return data?.payload;
}

const qs = (o) => {
  const p = new URLSearchParams();
  Object.entries(o || {}).forEach(([k, v]) => v !== undefined && v !== '' && v !== null && p.set(k, v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const api = {
  verify: (key) => request('GET', '/verify', null, key),
  overview: () => request('GET', '/overview'),
  session: (id) => request('GET', `/sessions/${encodeURIComponent(id)}`),
  settings: () => request('GET', '/settings'),
  updateSettings: (patch, applyToCurrentRounds) => request('PUT', '/settings', { patch, applyToCurrentRounds }),
  resetSettings: (keys) => request('POST', '/settings/reset', { keys }),
  announcement: (body) => request('POST', '/announcement', body),
  history: (q) => request('GET', `/history${qs(q)}`),
  player: (uuid) => request('GET', `/players/${encodeURIComponent(uuid)}`),
  auditLog: (q) => request('GET', `/audit-log${qs(q)}`),

  endRound: (body) => request('POST', '/round/end', body),
  restartRound: (body) => request('POST', '/round/restart', body),
  adjustTime: (body) => request('POST', '/round/adjust-time', body),
  setTime: (body) => request('POST', '/round/set-time', body),
  pause: (body) => request('POST', '/round/pause', body),
  resume: (body) => request('POST', '/round/resume', body),
  setPrize: (body) => request('POST', '/round/prize', body),
  forcedWinner: (body) => request('POST', '/round/forced-winner', body),
  lockPurchases: (body) => request('POST', '/round/lock-purchases', body),
  removePurchase: (body) => request('POST', '/round/remove-purchase', body),
  grantNumber: (body) => request('POST', '/round/grant-number', body),

  createSession: (body) => request('POST', '/sessions', body),
  renameSession: (body) => request('POST', '/sessions/rename', body),
  closeSession: (body) => request('POST', '/sessions/close', body),
  reopenSession: (body) => request('POST', '/sessions/reopen', body),
  sessionSettings: (body) => request('POST', '/sessions/settings', body),
  setListed: (body) => request('POST', '/sessions/listed', body),
  setDefaultGame: (body) => request('POST', '/sessions/default', body),
  addPlayer: (body) => request('POST', '/players/add', body),
  removePlayer: (body) => request('POST', '/players/remove', body),
  renamePlayer: (body) => request('POST', '/players/rename', body),
};
