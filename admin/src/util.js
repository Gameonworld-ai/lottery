import { useCallback, useEffect, useRef, useState } from 'react';

export function fmtDuration(ms) {
  if (ms == null) return '—';
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString();
}

export const fmtNum = (n, digits = 2) =>
  n == null ? '—' : Number(n).toLocaleString(undefined, { maximumFractionDigits: digits });

/** ms -> { d, h, m } and back, for the interval editor. */
export const splitMs = (ms) => {
  const totalMin = Math.round((ms || 0) / 60000);
  return { d: Math.floor(totalMin / 1440), h: Math.floor((totalMin % 1440) / 60), m: totalMin % 60 };
};
export const joinMs = ({ d, h, m, s = 0 }) =>
  ((Number(d) || 0) * 1440 + (Number(h) || 0) * 60 + (Number(m) || 0)) * 60000 + (Number(s) || 0) * 1000;

/** Poll a loader every `ms`, exposing { data, error, loading, reload }. */
export function usePoll(loader, ms, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const ref = useRef(loader);
  ref.current = loader;
  const reload = useCallback(async () => {
    try {
      const d = await ref.current();
      setData(d);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    setLoading(true);
    reload();
    if (!ms) return undefined;
    const id = setInterval(reload, ms);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, ms, ...deps]);
  return { data, error, loading, reload };
}

/** Ticks every second so countdowns move between polls. */
export function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Live remaining ms for a round, extrapolated from the last poll. */
export function liveRemaining(round, fetchedAt, now) {
  if (!round || round.remainingMs == null) return null;
  if (round.paused) return round.remainingMs;
  return Math.max(round.remainingMs - (now - fetchedAt), 0);
}

export const go = (page, param) => {
  window.location.hash = param ? `#/${page}/${encodeURIComponent(param)}` : `#/${page}`;
};
