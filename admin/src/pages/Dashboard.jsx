import React, { useState } from 'react';
import { api } from '../api';
import { Badge, Card, Empty, Field, Stat, useUi } from '../ui.jsx';
import { fmtDuration, fmtNum, go, joinMs, liveRemaining, useNow, usePoll } from '../util';
import TimeControls from './TimeControls.jsx';

export default function Dashboard() {
  const { run, confirm } = useUi();
  const [fetchedAt, setFetchedAt] = useState(Date.now());
  const { data, error, reload } = usePoll(async () => {
    const d = await api.overview();
    setFetchedAt(Date.now());
    return d;
  }, 3000);
  const now = useNow();
  const [filter, setFilter] = useState('');
  const [newName, setNewName] = useState('');
  const [newUuid, setNewUuid] = useState('');
  const [newPlatform, setNewPlatform] = useState('');
  // Optional own round length for the new session ({d,h,m}; all empty = global).
  const [newLen, setNewLen] = useState({ d: '', h: '', m: '' });

  if (error && !data) return <div className="error">{error}</div>;
  if (!data) return <div className="muted">Loading…</div>;
  const { stats, sessions, settings } = data;

  const all = { all: true };
  const bulk = async (title, fn, msg, danger) => {
    if (!(await confirm({ title, danger, confirmLabel: 'Yes, do it' }))) return;
    const r = await run(fn, msg);
    if (r) reload();
  };

  const createSession = async (e) => {
    e.preventDefault();
    const r = await run(
      () => {
        const ms = joinMs(newLen);
        return api.createSession({
          name: newName || undefined,
          gameSessionUuid: newUuid || undefined,
          platformSessionUuid: newPlatform || undefined,
          // A second game on a GameOn session is reached through that session.
          listed: newPlatform ? false : undefined,
          settings: ms > 0 ? { intervalMs: ms } : undefined,
        });
      },
      (p) => `Session ${p.name} ${p.merged ? 'already existed' : 'created'}`
    );
    if (r) {
      setNewName('');
      setNewUuid('');
      setNewPlatform('');
      setNewLen({ d: '', h: '', m: '' });
      reload();
    }
  };

  const rows = sessions.filter(
    (s) =>
      !filter ||
      s.name?.toLowerCase().includes(filter.toLowerCase()) ||
      s.gameSessionUuid.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="stack lg">
      <header className="page-head">
        <h1>Dashboard</h1>
        <div className="row">
          {!settings.purchasesEnabled && <Badge tone="warn">Ticket sales OFF</Badge>}
          <span className="muted small">Live · refreshes every 3s</span>
        </div>
      </header>

      <div className="stats">
        <Stat label="Active rounds" value={stats.activeRounds} sub={`${stats.sessions} sessions total`} />
        <Stat label="Players online" value={stats.onlinePlayers} />
        <Stat label="Tickets in play" value={stats.ticketsInPlay} />
        <Stat label="Rounds played" value={stats.totalRounds} sub={`${stats.roundsWithWinner} with a winner`} />
        <Stat
          label="Total paid out"
          value={`${fmtNum(stats.totalPaidChips)} chips`}
          sub={`≈ LKR ${fmtNum(stats.totalPaidLkr, 0)}`}
        />
        <Stat
          label="Ticket sales"
          value={`${fmtNum(stats.totalTicketSales)} chips`}
          sub={settings.prizeMode === 'pool' ? `Prize: ${settings.poolPercent}% of sales` : 'Prize: fixed'}
        />
        <Stat label="LKR per chip" value={fmtNum(stats.lkrPerChip)} sub={settings.lkrPerChipOverride ? 'pinned' : 'live rate'} />
      </div>

      <Card title="All sessions – bulk controls">
        <div className="stack">
          <div className="row wrap">
            <button
              className="btn danger"
              onClick={() =>
                bulk('End EVERY active round now and draw winners?', () => api.endRound(all), 'All rounds ended', true)
              }
            >
              End all rounds
            </button>
            <button
              className="btn"
              onClick={() =>
                bulk('End every round with NO winner and restart?', () => api.endRound({ ...all, noWinner: true }), 'All rounds restarted', true)
              }
            >
              Restart all (no winner)
            </button>
            <button className="btn warn" onClick={() => bulk('Pause every round timer?', () => api.pause(all), 'All timers paused')}>
              Pause all
            </button>
            <button className="btn" onClick={() => bulk('Resume every paused round?', () => api.resume(all), 'All timers resumed')}>
              Resume all
            </button>
            <button
              className="btn"
              onClick={() => bulk('Lock ticket sales in every round?', () => api.lockPurchases({ ...all, locked: true }), 'Sales locked')}
            >
              Lock sales (all)
            </button>
            <button
              className="btn"
              onClick={() => bulk('Unlock ticket sales in every round?', () => api.lockPurchases({ ...all, locked: false }), 'Sales unlocked')}
            >
              Unlock sales (all)
            </button>
          </div>
          <TimeControls target={all} onDone={reload} />
        </div>
      </Card>

      <Card
        title={`Sessions (${sessions.length})`}
        actions={<input placeholder="Search name or id…" value={filter} onChange={(e) => setFilter(e.target.value)} />}
      >
        {rows.length === 0 ? (
          <Empty>No sessions yet.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Status</th>
                  <th>Round length</th>
                  <th>Time left</th>
                  <th>Sold</th>
                  <th>Prize</th>
                  <th>Players</th>
                  <th>Online</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => {
                  const rem = liveRemaining(s, fetchedAt, now);
                  return (
                    <tr key={s.gameSessionUuid} className="clickable" onClick={() => go('session', s.gameSessionUuid)}>
                      <td>
                        <div className="strong">
                          {s.name || '(unnamed)'} {s.listed && <Badge tone="ok">in game</Badge>}
                          {s.platformSessionUuid && (
                            <span title={`Shares GameOn session ${s.platformSessionUuid}`}>
                              <Badge tone="info">linked</Badge>
                            </span>
                          )}
                        </div>
                        <div className="mono muted small">{s.gameSessionUuid}</div>
                      </td>
                      <td>
                        {s.status !== 'active' ? (
                          <Badge tone="danger">{s.status}</Badge>
                        ) : !s.roundId ? (
                          <Badge>no round</Badge>
                        ) : s.paused ? (
                          <Badge tone="warn">paused</Badge>
                        ) : s.purchasesLocked ? (
                          <Badge tone="warn">sales locked</Badge>
                        ) : (
                          <Badge tone="ok">running</Badge>
                        )}
                        {s.forcedWinningNumber != null && <Badge tone="info">forced #{s.forcedWinningNumber}</Badge>}
                      </td>
                      <td>
                        {s.intervalMs ? fmtDuration(s.intervalMs) : '—'}
                        {s.customSettings?.length > 0 && (
                          <span title={s.customSettings.join(', ')}>
                            <Badge tone="info">custom ×{s.customSettings.length}</Badge>
                          </span>
                        )}
                      </td>
                      <td className="mono">{s.roundId ? fmtDuration(rem) : '—'}</td>
                      <td>{s.roundId ? `${s.ticketsSold} / ${s.numberCount}` : '—'}</td>
                      <td>
                        {s.roundId ? `${fmtNum(s.poolAmount)} chips` : '—'}
                        {s.prizeMode === 'pool' && <Badge tone="info">pool {s.poolPercent}%</Badge>}
                      </td>
                      <td>{s.playerCount}</td>
                      <td>{s.online}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Create a session">
        <form className="row wrap" onSubmit={createSession}>
          <Field label="Room name">
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="optional" />
          </Field>
          <Field label="gameSessionUuid" hint="Leave empty to generate one">
            <input value={newUuid} onChange={(e) => setNewUuid(e.target.value)} placeholder="optional" />
          </Field>
          <Field label="Same GameOn session as" hint="Optional: run alongside this gameSessionUuid">
            <input value={newPlatform} onChange={(e) => setNewPlatform(e.target.value)} placeholder="optional" />
          </Field>
          <Field label="Round length" hint="Empty = use the global setting">
            <div className="row tight">
              {['d', 'h', 'm'].map((u) => (
                <span key={u} className="row tight">
                  <input
                    className="w-xs"
                    type="number"
                    min="0"
                    value={newLen[u]}
                    onChange={(e) => setNewLen({ ...newLen, [u]: e.target.value })}
                  />
                  <span className="muted">{u}</span>
                </span>
              ))}
            </div>
          </Field>
          <button className="btn primary">Create session</button>
        </form>
      </Card>
    </div>
  );
}
