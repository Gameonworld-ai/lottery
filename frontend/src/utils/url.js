export function readSessionParams() {
  if (typeof window === 'undefined') return { uuid: null, gameSessionUuid: null };
  const params = new URLSearchParams(window.location.search);
  return {
    uuid: params.get('uuid'),
    gameSessionUuid: params.get('gameSessionUuid'),
  };
}

export function formatTime(ms) {
  if (ms == null || Number.isNaN(ms)) return '--:--';
  const total = Math.max(Math.ceil(ms / 1000), 0);
  const mm = Math.floor(total / 60).toString().padStart(2, '0');
  const ss = (total % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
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
