import React, { useState } from 'react';
import { api } from '../api';
import { Badge, Card, Empty, Field, Stat, Toggle, useUi } from '../ui.jsx';
import { fmtDate, fmtDuration, fmtNum, go, liveRemaining, useNow, usePoll } from '../util';
import TimeControls from './TimeControls.jsx';
import SessionSettings from './SessionSettings.jsx';

export default function SessionDetail({ id }) {
  const { run, confirm } = useUi();
  const [fetchedAt, setFetchedAt] = useState(Date.now());
  const { data, error, reload } = usePoll(
    async () => {
      const d = await api.session(id);
      setFetchedAt(Date.now());
      return d;
    },
    2000,
    [id]
  );
  const now = useNow();

  const [winnerPick, setWinnerPick] = useState('');
  const [winnerPlayer, setWinnerPlayer] = useState('');
  const [rigNumber, setRigNumber] = useState('');
  const [prizeLkr, setPrizeLkr] = useState('');
  const [prizeChips, setPrizeChips] = useState('');
  const [poolForm, setPoolForm] = useState({ poolPercent: '', poolSeed: '' });
  const [grant, setGrant] = useState({ number: '', userUuid: '', userName: '' });
  const [newPlayer, setNewPlayer] = useState({ uuid: '', name: '' });
  const [refund, setRefund] = useState(true);
  const [rename, setRename] = useState(null);
  const [editing, setEditing] = useState(null);

  if (error && !data) return <div className="error">{error}</div>;
  if (!data) return <div className="muted">Loading…</div>;
  const { session, round, recentRounds, online } = data;
  const sid = session.gameSessionUuid;
  const target = { gameSessionUuid: sid };
  const rem = liveRemaining(round, fetchedAt, now);

  const act = async (fn, msg, confirmOpts) => {
    if (confirmOpts && !(await confirm(confirmOpts))) return null;
    const r = await run(fn, msg);
    if (r) reload();
    return r;
  };

  const winnerMsg = (res) => {
    const w = res?.[0];
    if (!w) return 'Done';
    if (w.skipped) return w.skipped;
    return w.winner ? `Winner: ${w.winner.name} with #${w.winningNumber}` : 'Round ended with no winner';
  };

  const buyers = round
    ? Object.values(
        round.purchases.reduce((m, p) => {
          m[p.userUuid] = m[p.userUuid] || { uuid: p.userUuid, name: p.userName, numbers: [] };
          m[p.userUuid].numbers.push(p.number);
          return m;
        }, {})
      )
    : [];

  return (
    <div className="stack lg">
      <header className="page-head">
        <div>
          <a href="#/dashboard" className="muted small">
            ← All sessions
          </a>
          {rename !== null ? (
            <form
              className="row"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await act(() => api.renameSession({ gameSessionUuid: sid, name: rename }), 'Renamed')) setRename(null);
              }}
            >
              <input value={rename} onChange={(e) => setRename(e.target.value)} autoFocus />
              <button className="btn small primary">Save</button>
              <button type="button" className="btn small ghost" onClick={() => setRename(null)}>
                Cancel
              </button>
            </form>
          ) : (
            <h1 onDoubleClick={() => setRename(session.name || '')} title="Double-click to rename">
              {session.name || '(unnamed)'}{' '}
              <button className="btn small ghost" onClick={() => setRename(session.name || '')}>
                Rename
              </button>
            </h1>
          )}
          <div className="mono muted small">{sid}</div>
          {session.platformSessionUuid && (
            <div className="muted small" title="Bets in this game are sent to GameOn under this gameSessionUuid">
              GameOn session: <span className="mono">{session.platformSessionUuid}</span>
            </div>
          )}
        </div>
        <div className="row wrap">
          <Badge tone={session.status === 'active' ? 'ok' : 'danger'}>{session.status}</Badge>
          <Badge>{online} online</Badge>
          <span title="Listed sessions appear as tabs in the game. Any registered player can switch to them and bet.">
            <Toggle
              checked={Boolean(session.listed)}
              onChange={(on) => act(() => api.setListed({ gameSessionUuid: sid, listed: on }), on ? 'Shown in game' : 'Hidden from game')}
              label="Show in game"
            />
          </span>
          {session.groupGames?.length > 1 && (
            <label
              className="row tight small"
              title="Which game a player sees first when they open this GameOn session. They can still switch with the tabs."
            >
              <span className="muted">Opens first:</span>
              <select
                value={session.defaultGameUuid}
                onChange={(e) =>
                  act(
                    () => api.setDefaultGame({ gameSessionUuid: e.target.value, isDefault: true }),
                    'Default game updated'
                  )
                }
              >
                {session.groupGames.map((g) => (
                  <option key={g.gameSessionUuid} value={g.gameSessionUuid} disabled={g.status !== 'active'}>
                    {g.name || g.gameSessionUuid}
                    {g.gameSessionUuid === sid ? ' (this game)' : ''}
                    {g.status !== 'active' ? ' (closed)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {session.status === 'active' && (
            <button
              className="btn small ghost"
              title="Start a second game under the same GameOn gameSessionUuid, with its own rounds, timer and settings"
              onClick={async () => {
                const platformSessionUuid = session.platformSessionUuid || sid;
                const ok = await confirm({
                  title: 'Add another game to this GameOn session?',
                  body: `A new game is created with its own rounds and timer. Its bets go to GameOn under ${platformSessionUuid}, and this session's players see it as a tab in the game.`,
                });
                if (!ok) return;
                const r = await run(
                  () =>
                    api.createSession({
                      platformSessionUuid,
                      name: `${session.name || 'Game'} (2)`,
                      listed: false,
                    }),
                  'New game created — set its round length and prize below'
                );
                if (r?.gameSessionUuid) go('session', r.gameSessionUuid);
              }}
            >
              Add another game
            </button>
          )}
          {session.spectatorLink && (
            <button
              className="btn small ghost"
              title={session.spectatorLink}
              onClick={() => {
                navigator.clipboard?.writeText(session.spectatorLink);
                run(async () => true, 'Spectator link copied');
              }}
            >
              Copy watch link
            </button>
          )}
          {session.status === 'active' && round ? (
            <button
              className="btn danger small"
              onClick={() =>
                act(() => api.closeSession(target), 'Session closed', {
                  title: 'Close this session?',
                  body: 'The current round is cancelled with no draw and no new round starts. Players stay on a waiting screen until you reopen it.',
                  danger: true,
                })
              }
            >
              Close session
            </button>
          ) : (
            <button className="btn primary small" onClick={() => act(() => api.reopenSession(target), 'Session reopened')}>
              Reopen / start round
            </button>
          )}
        </div>
      </header>

      {!round ? (
        <Card>
          <Empty>No active round. Reopen the session to start one.</Empty>
        </Card>
      ) : (
        <>
          <div className="stats">
            <Stat
              label={round.paused ? 'Time left (paused)' : 'Time left'}
              value={<span className="mono">{fmtDuration(rem)}</span>}
              sub={round.paused ? 'Timer frozen' : `Ends ${fmtDate(round.deadline)}`}
              tone={round.paused ? 'warn' : rem != null && rem < 60000 ? 'danger' : undefined}
            />
            <Stat
              label={round.prizeMode === 'pool' ? 'Prize (from pool)' : 'Prize (fixed)'}
              value={`${fmtNum(round.poolAmount)} chips`}
              sub={
                round.prizeMode === 'pool'
                  ? `${fmtNum(round.poolSeed)} start + ${round.poolPercent}% of ${fmtNum(round.ticketRevenue)} sales`
                  : `LKR ${fmtNum(round.prizeLkr, 0)}`
              }
            />
            <Stat label="Tickets sold" value={`${round.ticketsSold} / ${round.numberCount}`} sub={`${round.uniqueBuyers} buyers`} />
            <Stat
              label="Forced winner"
              value={round.forcedWinningNumber != null ? `#${round.forcedWinningNumber}` : 'Random'}
              tone={round.forcedWinningNumber != null ? 'info' : undefined}
              sub={round.purchasesLocked ? 'Sales locked in this round' : 'Sales open'}
            />
          </div>

          <Card title="Round control">
            <div className="stack">
              <div className="row wrap">
                <button
                  className="btn danger"
                  onClick={() =>
                    act(() => api.endRound(target), winnerMsg, {
                      title: 'End this round now?',
                      body:
                        round.forcedWinningNumber != null
                          ? `The pre-set winner #${round.forcedWinningNumber} wins if it was bought; otherwise a random winner.`
                          : 'A random ticket wins and is paid. A new round starts.',
                      danger: true,
                    })
                  }
                >
                  End round now (draw)
                </button>
                <button
                  className="btn"
                  onClick={() =>
                    act(() => api.restartRound(target), 'Round restarted with no winner', {
                      title: 'Restart with no winner?',
                      body: 'The round ends with no draw and no payout; all tickets are cleared and a new round starts.',
                      danger: true,
                    })
                  }
                >
                  Restart round (no winner)
                </button>
                <button
                  className="btn"
                  onClick={() =>
                    act(
                      () => api.lockPurchases({ ...target, locked: !round.purchasesLocked }),
                      round.purchasesLocked ? 'Sales unlocked' : 'Sales locked'
                    )
                  }
                >
                  {round.purchasesLocked ? 'Unlock ticket sales' : 'Lock ticket sales'}
                </button>
              </div>
              <h4>Timer</h4>
              <TimeControls target={target} paused={round.paused} onDone={reload} />
            </div>
          </Card>

          <div className="grid-2">
            <Card title="Force a winner">
              <div className="stack">
                <p className="muted small">End the round right now with a winner you pick.</p>
                <div className="row wrap">
                  <Field label="By number">
                    <select value={winnerPick} onChange={(e) => setWinnerPick(e.target.value)}>
                      <option value="">Choose a sold number…</option>
                      {round.purchases.map((p) => (
                        <option key={p.number} value={p.number}>
                          #{p.number} — {p.userName || p.userUuid}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <button
                    className="btn danger"
                    disabled={winnerPick === ''}
                    onClick={() =>
                      act(() => api.endRound({ ...target, winningNumber: Number(winnerPick) }), winnerMsg, {
                        title: `End now with #${winnerPick} as the winner?`,
                        danger: true,
                      }).then((r) => r && setWinnerPick(''))
                    }
                  >
                    End with this number
                  </button>
                </div>
                <div className="row wrap">
                  <Field label="By player">
                    <select value={winnerPlayer} onChange={(e) => setWinnerPlayer(e.target.value)}>
                      <option value="">Choose a ticket holder…</option>
                      {buyers.map((b) => (
                        <option key={b.uuid} value={b.uuid}>
                          {b.name || b.uuid} ({b.numbers.map((n) => `#${n}`).join(', ')})
                        </option>
                      ))}
                    </select>
                  </Field>
                  <button
                    className="btn danger"
                    disabled={!winnerPlayer}
                    onClick={() =>
                      act(() => api.endRound({ ...target, winnerUuid: winnerPlayer }), winnerMsg, {
                        title: 'End now with this player as the winner?',
                        danger: true,
                      }).then((r) => r && setWinnerPlayer(''))
                    }
                  >
                    End with this player
                  </button>
                </div>
                <hr />
                <p className="muted small">
                  Or pre-set the winning number. The round keeps running and this number wins when the timer runs out
                  (only if someone bought it; otherwise the draw is random).
                </p>
                <div className="row wrap">
                  <input
                    className="w-sm"
                    type="number"
                    min="0"
                    placeholder="#"
                    value={rigNumber}
                    onChange={(e) => setRigNumber(e.target.value)}
                  />
                  <button
                    className="btn primary"
                    disabled={rigNumber === ''}
                    onClick={() =>
                      act(
                        () => api.forcedWinner({ ...target, winningNumber: Number(rigNumber) }),
                        (r) => `#${r.forcedWinningNumber} will win${r.currentlyOwned ? '' : ' (not bought yet)'}`
                      ).then((r) => r && setRigNumber(''))
                    }
                  >
                    Pre-set winner
                  </button>
                  {round.forcedWinningNumber != null && (
                    <button
                      className="btn ghost"
                      onClick={() => act(() => api.forcedWinner({ ...target, winningNumber: null }), 'Back to a random draw')}
                    >
                      Clear (#{round.forcedWinningNumber})
                    </button>
                  )}
                </div>
              </div>
            </Card>

            <Card title="Prize for this round">
              <div className="stack">
                <p className="muted small">
                  Changes only the current round. Set the default for future rounds in Game settings. Ticket sales
                  this round: <strong>{fmtNum(round.ticketRevenue)} chips</strong>.
                </p>
                <h4>Fixed prize</h4>
                <div className="row wrap">
                  <Field label="Prize in LKR">
                    <input type="number" min="0" value={prizeLkr} onChange={(e) => setPrizeLkr(e.target.value)} />
                  </Field>
                  <button
                    className="btn primary"
                    disabled={prizeLkr === ''}
                    onClick={() =>
                      act(() => api.setPrize({ ...target, prizeLkr: Number(prizeLkr) }), 'Prize updated').then(
                        (r) => r && setPrizeLkr('')
                      )
                    }
                  >
                    Set LKR
                  </button>
                </div>
                <div className="row wrap">
                  <Field label="Prize in chips">
                    <input type="number" min="0" step="0.01" value={prizeChips} onChange={(e) => setPrizeChips(e.target.value)} />
                  </Field>
                  <button
                    className="btn primary"
                    disabled={prizeChips === ''}
                    onClick={() =>
                      act(() => api.setPrize({ ...target, poolAmount: Number(prizeChips) }), 'Prize updated').then(
                        (r) => r && setPrizeChips('')
                      )
                    }
                  >
                    Set chips
                  </button>
                </div>
                <h4>Prize from the pool</h4>
                <div className="row wrap">
                  <Field label="Winner share %">
                    <input
                      className="w-sm"
                      type="number"
                      min="0"
                      max="100"
                      placeholder={String(round.prizeMode === 'pool' ? round.poolPercent : '')}
                      value={poolForm.poolPercent}
                      onChange={(e) => setPoolForm({ ...poolForm, poolPercent: e.target.value })}
                    />
                  </Field>
                  <Field label="Starting chips">
                    <input
                      className="w-sm"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder={String(round.prizeMode === 'pool' ? round.poolSeed : '')}
                      value={poolForm.poolSeed}
                      onChange={(e) => setPoolForm({ ...poolForm, poolSeed: e.target.value })}
                    />
                  </Field>
                  <button
                    className="btn primary"
                    onClick={() =>
                      act(
                        () => api.setPrize({ ...target, prizeMode: 'pool', ...poolForm }),
                        (r) => `Prize now from pool: ${fmtNum(r.poolAmount)} chips`
                      ).then((r) => r && setPoolForm({ poolPercent: '', poolSeed: '' }))
                    }
                  >
                    {round.prizeMode === 'pool' ? 'Update pool' : 'Switch to pool'}
                  </button>
                </div>
                <span className="muted small">Empty fields use the Game settings defaults. Tickets already sold count.</span>
              </div>
            </Card>
          </div>

          <Card
            title={`Tickets (${round.purchases.length})`}
            actions={<Toggle checked={refund} onChange={setRefund} label="Refund stake on remove" />}
          >
            {round.purchases.length === 0 ? (
              <Empty>No tickets sold yet.</Empty>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Player</th>
                      <th>Bought</th>
                      <th>Source</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {round.purchases.map((p) => (
                      <tr key={p.number}>
                        <td className="strong">
                          #{p.number}
                          {round.forcedWinningNumber === p.number && <Badge tone="info">pre-set winner</Badge>}
                        </td>
                        <td>
                          <a href={`#/players/${encodeURIComponent(p.userUuid)}`}>{p.userName || '—'}</a>
                          <div className="mono muted small">{p.userUuid}</div>
                        </td>
                        <td className="small">{fmtDate(p.purchasedAt)}</td>
                        <td>{p.adminGranted ? <Badge tone="info">admin</Badge> : <Badge>player</Badge>}</td>
                        <td className="right">
                          <button
                            className="btn small ghost"
                            onClick={() =>
                              act(() => api.removePurchase({ ...target, number: p.number, refund }), `Removed #${p.number}`, {
                                title: `Remove ticket #${p.number}?`,
                                body: refund ? 'The stake is refunded to the player wallet (if the ticket cost anything).' : 'No refund.',
                                danger: true,
                              })
                            }
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <form
              className="row wrap top-gap"
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await act(
                  () => api.grantNumber({ ...target, number: Number(grant.number), userUuid: grant.userUuid, userName: grant.userName }),
                  (x) => `Gave #${x.granted} to ${x.userName}`
                );
                if (r) setGrant({ number: '', userUuid: '', userName: '' });
              }}
            >
              <strong>Give a free number:</strong>
              <input className="w-sm" type="number" min="0" placeholder="#" value={grant.number} required onChange={(e) => setGrant({ ...grant, number: e.target.value })} />
              <select value={grant.userUuid} onChange={(e) => setGrant({ ...grant, userUuid: e.target.value })} required>
                <option value="">Player…</option>
                {session.players.map((p) => (
                  <option key={p.uuid} value={p.uuid}>
                    {p.name} ({p.uuid.slice(0, 8)})
                  </option>
                ))}
              </select>
              <button className="btn primary">Give number</button>
            </form>
          </Card>
        </>
      )}

      <Card title={`Players (${session.players.length})`}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>UUID</th>
                <th>Numbers</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {session.players.map((p, i) => {
                const mine = buyers.find((b) => b.uuid === p.uuid)?.numbers || [];
                return (
                  <tr key={p.uuid}>
                    <td className="strong">
                      {editing?.uuid === p.uuid ? (
                        <form
                          className="row tight"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const r = await act(
                              () => api.renamePlayer({ gameSessionUuid: sid, uuid: p.uuid, name: editing.name }),
                              'Player renamed'
                            );
                            if (r) setEditing(null);
                          }}
                        >
                          <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} autoFocus />
                          <button className="btn small primary">Save</button>
                          <button type="button" className="btn small ghost" onClick={() => setEditing(null)}>
                            ✕
                          </button>
                        </form>
                      ) : (
                        <a href={`#/players/${encodeURIComponent(p.uuid)}`}>{p.name}</a>
                      )}
                    </td>
                    <td className="mono small">{p.uuid}</td>
                    <td>{mine.map((n) => `#${n}`).join(', ') || '—'}</td>
                    <td className="right">
                      <div className="row end tight">
                        <button
                          className="btn small ghost"
                          onClick={() => {
                            navigator.clipboard?.writeText(session.joinLinks[i]);
                            run(async () => true, 'Join link copied');
                          }}
                        >
                          Copy link
                        </button>
                        <button className="btn small ghost" onClick={() => setEditing({ uuid: p.uuid, name: p.name })}>
                          Rename
                        </button>
                        <button
                          className="btn small ghost"
                          onClick={() =>
                            act(() => api.removePlayer({ gameSessionUuid: sid, uuid: p.uuid, removeNumbers: true }), 'Player removed', {
                              title: `Remove ${p.name} from this session?`,
                              body: 'Their tickets in the current round are removed too. They can no longer join with this link.',
                              danger: true,
                            })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <form
          className="row wrap top-gap"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await act(() => api.addPlayer({ gameSessionUuid: sid, ...newPlayer }), 'Player added');
            if (r) setNewPlayer({ uuid: '', name: '' });
          }}
        >
          <strong>Add player:</strong>
          <input placeholder="uuid" required value={newPlayer.uuid} onChange={(e) => setNewPlayer({ ...newPlayer, uuid: e.target.value })} />
          <input placeholder="name" value={newPlayer.name} onChange={(e) => setNewPlayer({ ...newPlayer, name: e.target.value })} />
          <button className="btn primary">Add</button>
        </form>
      </Card>

      {data.settings && <SessionSettings gameSessionUuid={sid} settings={data.settings} onSaved={reload} />}

      <Card title="Recent rounds" actions={<button className="btn small ghost" onClick={() => go('history')}>Full history</button>}>
        <RoundsTable rows={recentRounds} />
      </Card>
    </div>
  );
}

export function RoundsTable({ rows }) {
  if (!rows?.length) return <Empty>No finished rounds yet.</Empty>;
  const endedLabel = {
    timer: ['timer', 'neutral'],
    timer_forced: ['timer · forced', 'info'],
    sold_out: ['sold out', 'info'],
    sold_out_forced: ['sold out · forced', 'info'],
    admin: ['admin', 'warn'],
    admin_forced: ['admin · forced', 'info'],
    void: ['no winner', 'danger'],
  };
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Ended</th>
            <th>Winner</th>
            <th>Number</th>
            <th>Prize</th>
            <th>Tickets</th>
            <th>How</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const [label, tone] = endedLabel[r.endedBy] || [r.endedBy || 'timer', 'neutral'];
            return (
              <tr key={r._id}>
                <td className="small">{fmtDate(r.completedAt)}</td>
                <td>
                  {r.winnerUuid ? <a href={`#/players/${encodeURIComponent(r.winnerUuid)}`}>{r.winnerName || r.winnerUuid}</a> : <span className="muted">—</span>}
                </td>
                <td>{r.winningNumber != null ? `#${r.winningNumber}` : '—'}</td>
                <td>
                  {fmtNum(r.poolAmount)} chips <span className="muted small">(LKR {fmtNum(r.prizeLkr, 0)})</span>
                </td>
                <td>{r.totalPurchases}</td>
                <td>
                  <Badge tone={tone}>{label}</Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
