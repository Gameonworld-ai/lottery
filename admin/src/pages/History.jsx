import React, { useState } from 'react';
import { api } from '../api';
import { Card, Field } from '../ui.jsx';
import { usePoll } from '../util';
import { RoundsTable } from './SessionDetail.jsx';

export default function History() {
  const [q, setQ] = useState({ gameSessionUuid: '', winnerUuid: '', page: 1, limit: 25 });
  const [applied, setApplied] = useState(q);
  const { data, error } = usePoll(() => api.history(applied), 0, [JSON.stringify(applied)]);
  const pages = data ? Math.max(Math.ceil(data.total / data.limit), 1) : 1;

  return (
    <div className="stack lg">
      <header className="page-head">
        <h1>Round history</h1>
      </header>
      <Card>
        <form
          className="row wrap"
          onSubmit={(e) => {
            e.preventDefault();
            setApplied({ ...q, page: 1 });
          }}
        >
          <Field label="Session id">
            <input value={q.gameSessionUuid} onChange={(e) => setQ({ ...q, gameSessionUuid: e.target.value })} />
          </Field>
          <Field label="Winner uuid">
            <input value={q.winnerUuid} onChange={(e) => setQ({ ...q, winnerUuid: e.target.value })} />
          </Field>
          <button className="btn primary">Filter</button>
        </form>
      </Card>
      <Card title={data ? `${data.total} rounds` : 'Rounds'}>
        {error && <div className="error">{error}</div>}
        <RoundsTable rows={data?.items} />
        <div className="row end top-gap">
          <button className="btn small" disabled={applied.page <= 1} onClick={() => setApplied({ ...applied, page: applied.page - 1 })}>
            ← Prev
          </button>
          <span className="muted small">
            Page {applied.page} / {pages}
          </span>
          <button className="btn small" disabled={applied.page >= pages} onClick={() => setApplied({ ...applied, page: applied.page + 1 })}>
            Next →
          </button>
        </div>
      </Card>
    </div>
  );
}
