import React, { useEffect, useState } from 'react';
import { getSessions } from '../services/api';
import { getSocket } from '../services/socket';
import { formatTime } from '../utils/url';
import { useT } from '../i18n/index.jsx';
import { Money } from '../currency/Money.jsx';
import { isWeeklySession } from '../utils/weekly';

const REFRESH_MS = 20000;

/**
 * Tabs for every live game (sessions the admin marked "Show in game"), each
 * with its own countdown and prize. Hidden when there is only one game.
 * The active tab uses the live numbers from the room the player is in.
 */
export function SessionSwitcher({ activeId, homeId, onSwitch, live }) {
  const t = useT();
  const [sessions, setSessions] = useState([]);
  const [fetchedAt, setFetchedAt] = useState(Date.now());
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      getSessions([homeId, activeId])
        .then((list) => {
          if (cancelled) return;
          setSessions(list);
          setFetchedAt(Date.now());
        })
        .catch(() => {});
    load();
    const id = setInterval(load, REFRESH_MS);
    // Admin created / closed / listed a session: refresh right away.
    const socket = getSocket();
    socket.on('sessions:changed', load);
    socket.on('game:reset', load);
    return () => {
      cancelled = true;
      clearInterval(id);
      socket.off('sessions:changed', load);
      socket.off('game:reset', load);
    };
  }, [activeId, homeId]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (sessions.length < 2) return null;

  return (
    <div className="session-switcher" role="tablist" aria-label={t('sessions.title')}>
      <div className="session-switcher-label">{t('sessions.title')}</div>
      <div className="session-switcher-tabs">
        {sessions.map((s) => {
          const active = s.gameSessionUuid === activeId;
          const src = active && live ? { ...s, ...live } : s;
          const remaining =
            active && live
              ? live.remainingMs
              : src.remainingMs == null
                ? null
                : src.paused
                  ? src.remainingMs
                  : Math.max(src.remainingMs - (now - fetchedAt), 0);
          const soon = remaining != null && remaining <= 60_000 && !src.paused;
          return (
            <button
              key={s.gameSessionUuid}
              type="button"
              role="tab"
              aria-selected={active}
              className={`session-tab ${active ? 'active' : ''}`}
              onClick={() => !active && onSwitch(s.gameSessionUuid)}
            >
              <span className="session-tab-name">{s.name || t('sessions.untitled')}</span>
              <span className="session-tab-prize">
                <Money amount={src.poolAmount ?? 0} lkr={src.prizeLkr} goldCoin={isWeeklySession(s.name)} />
              </span>
              <span className={`session-tab-time ${soon ? 'soon' : ''}`}>
                {src.paused ? t('sessions.paused') : remaining == null ? '--:--:--' : formatTime(remaining)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
