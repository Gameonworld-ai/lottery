export function readSessionParams() {
  if (typeof window === 'undefined') return { uuid: null, gameSessionUuid: null, type: null };
  const params = new URLSearchParams(window.location.search);
  return {
    uuid: params.get('uuid'),
    gameSessionUuid: params.get('gameSessionUuid'),
    // Optional game name (e.g. "Daily") to open within a GameOn session that
    // runs several games. Same value the backend sends GameOn as a bet's type.
    type: params.get('type'),
  };
}

export function formatTime(ms) {
  if (ms == null || Number.isNaN(ms)) return '--:--:--';
  const total = Math.max(Math.ceil(ms / 1000), 0);
  const days = Math.floor(total / 86400);
  const hh = Math.floor((total % 86400) / 3600).toString().padStart(2, '0');
  const mm = Math.floor((total % 3600) / 60).toString().padStart(2, '0');
  const ss = (total % 60).toString().padStart(2, '0');
  return days > 0 ? `${days}d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}

export function initials(name) {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}
