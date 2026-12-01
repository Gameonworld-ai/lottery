import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Card, Field, Toggle, useUi } from '../ui.jsx';
import { fmtDate, usePoll } from '../util';

export default function Announcement() {
  const { run } = useUi();
  const { data, reload } = usePoll(() => api.settings(), 0);
  const [a, setA] = useState(null);
  useEffect(() => {
    if (data) setA({ ...data.announcement });
  }, [data]);
  if (!a) return <div className="muted">Loading…</div>;

  const save = async (override) => {
    const body = { ...a, ...override };
    const r = await run(() => api.announcement(body), body.active ? 'Announcement is live' : 'Announcement hidden');
    if (r) reload();
  };

  return (
    <div className="stack lg">
      <header className="page-head">
        <h1>Announcement</h1>
      </header>
      <Card title="Banner shown to every player and spectator">
        <div className="stack">
          <Field label="Message" hint="Max 500 characters. Shows instantly above the game board.">
            <textarea rows={3} maxLength={500} value={a.message} onChange={(e) => setA({ ...a, message: e.target.value })} />
          </Field>
          <Field label="Style">
            <select value={a.type} onChange={(e) => setA({ ...a, type: e.target.value })}>
              <option value="info">Info (blue)</option>
              <option value="success">Success (green)</option>
              <option value="warning">Warning (amber)</option>
              <option value="error">Alert (red)</option>
            </select>
          </Field>
          <Toggle checked={a.active} onChange={(v) => setA({ ...a, active: v })} label="Visible" />
          <div className={`preview preview-${a.type}`}>{a.message || 'Preview'}</div>
          <div className="row">
            <button className="btn primary" onClick={() => save()}>
              Save
            </button>
            {a.active && (
              <button className="btn ghost" onClick={() => save({ active: false })}>
                Hide now
              </button>
            )}
          </div>
          <span className="muted small">Last change: {fmtDate(a.updatedAt)}</span>
        </div>
      </Card>
    </div>
  );
}
