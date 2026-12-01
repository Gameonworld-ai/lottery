import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Card, Empty, Stat, useUi } from '../ui.jsx';
import { fmtDate, fmtNum, go } from '../util';
import { RoundsTable } from './SessionDetail.jsx';

export default function Players({ initialUuid }) {
  const { toast } = useUi();
  const [uuid, setUuid] = useState(initialUuid || '');
  const [data, setData] = useState(null);

  const load = async (id) => {
    if (!id) return;
    try {
      setData(await api.player(id));
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  useEffect(() => {
    if (initialUuid) {
      setUuid(initialUuid);
      load(initialUuid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUuid]);

  return (
    <div className="stack lg">
      <header className="page-head">
        <h1>Player lookup</h1>
      </header>
      <Card>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            go('players', uuid.trim());
            load(uuid.trim());
          }}
        >
          <input className="grow" placeholder="Player uuid" value={uuid} onChange={(e) => setUuid(e.target.value)} />
          <button className="btn primary">Look up</button>
        </form>
      </Card>
      {data && (
        <>
          <div className="stats">
            <Stat label="Name" value={data.name || '—'} />
            <Stat label="Rounds won" value={data.wins.length} />
            <Stat label="Total won" value={`${fmtNum(data.totalWonChips)} chips`} />
            <Stat label="Sessions" value={data.sessions.length} />
          </div>
          <Card title="Sessions">
            {data.sessions.length === 0 ? (
              <Empty>Not in any session.</Empty>
            ) : (
              <div className="row wrap">
                {data.sessions.map((s) => (
                  <button key={s.gameSessionUuid} className="btn small" onClick={() => go('session', s.gameSessionUuid)}>
                    {s.name || s.gameSessionUuid} <Badge tone={s.status === 'active' ? 'ok' : 'danger'}>{s.status}</Badge>
                  </button>
                ))}
              </div>
            )}
          </Card>
          <Card title="Wins">
            <RoundsTable rows={data.wins} />
          </Card>
          <Card title="Recent tickets">
            {data.recentTickets.length === 0 ? (
              <Empty>No tickets.</Empty>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Number</th>
                      <th>Paid</th>
                      <th>Session</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentTickets.map((t) => (
                      <tr key={t._id}>
                        <td className="small">{fmtDate(t.timestamp)}</td>
                        <td>#{t.number}</td>
                        <td>{fmtNum(t.amount)}</td>
                        <td className="mono small">{t.gameSessionUuid}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
