import React, { useState } from 'react';
import { api } from '../api';
import { Badge, Card, Empty } from '../ui.jsx';
import { fmtDate, usePoll } from '../util';

export default function AuditLog() {
  const [page, setPage] = useState(1);
  const { data } = usePoll(() => api.auditLog({ page, limit: 50 }), 10000, [page]);
  const pages = data ? Math.max(Math.ceil(data.total / data.limit), 1) : 1;
  return (
    <div className="stack lg">
      <header className="page-head">
        <h1>Audit log</h1>
        <span className="muted small">Every admin action, newest first</span>
      </header>
      <Card>
        {!data ? (
          <div className="muted">Loading…</div>
        ) : data.items.length === 0 ? (
          <Empty>No admin actions yet.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>Action</th>
                  <th>Session</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((l) => {
                  const { gameSessionUuid, io, ...rest } = l.params || {};
                  void io;
                  return (
                    <tr key={l._id}>
                      <td className="small">{fmtDate(l.createdAt)}</td>
                      <td>{l.operator}</td>
                      <td>
                        <Badge tone={l.ok ? 'ok' : 'danger'}>{l.action}</Badge>
                        {!l.ok && <div className="error small">{l.message}</div>}
                      </td>
                      <td className="mono small">{l.gameSessionUuid || '—'}</td>
                      <td className="mono small wrap-any">{JSON.stringify(rest)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="row end top-gap">
          <button className="btn small" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ← Prev
          </button>
          <span className="muted small">
            Page {page} / {pages}
          </span>
          <button className="btn small" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next →
          </button>
        </div>
      </Card>
    </div>
  );
}
