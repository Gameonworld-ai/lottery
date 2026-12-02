import React, { useState } from 'react';
import { api } from '../api';
import { useUi } from '../ui.jsx';
import { joinMs } from '../util';

const QUICK = [
  { label: '−1h', ms: -3600000 },
  { label: '−10m', ms: -600000 },
  { label: '−1m', ms: -60000 },
  { label: '+1m', ms: 60000 },
  { label: '+10m', ms: 600000 },
  { label: '+1h', ms: 3600000 },
  { label: '+1d', ms: 86400000 },
];

/** Timer tools for one session (target = { gameSessionUuid }) or all ({ all: true }). */
export default function TimeControls({ target, onDone, paused }) {
  const { run, confirm } = useUi();
  const [d, setD] = useState({ d: 0, h: 0, m: 5, s: 0 });
  const [at, setAt] = useState('');
  const [custom, setCustom] = useState(15);
  const scope = target.all ? 'every active round' : 'this round';

  const adjust = async (ms) => {
    if (target.all && !(await confirm({ title: `Shift the timer of ${scope} by ${ms / 60000} min?` }))) return;
    const r = await run(() => api.adjustTime({ ...target, deltaMs: ms }), 'Timer adjusted');
    if (r) onDone?.();
  };

  const setRemaining = async () => {
    const ms = joinMs(d);
    if (ms < 1000) return;
    const r = await run(() => api.setTime({ ...target, remainingMs: ms }), 'Time left updated');
    if (r) onDone?.();
  };

  const setDeadline = async () => {
    if (!at) return;
    const r = await run(
      () => api.setTime({ ...target, deadline: new Date(at).toISOString() }),
      'End time updated'
    );
    if (r) onDone?.();
  };

  const togglePause = async () => {
    const r = await run(
      () => (paused ? api.resume(target) : api.pause(target)),
      paused ? 'Timer resumed' : 'Timer paused'
    );
    if (r) onDone?.();
  };

  return (
    <div className="stack">
      <div className="row wrap">
        {QUICK.map((q) => (
          <button key={q.label} className="btn small" onClick={() => adjust(q.ms)}>
            {q.label}
          </button>
        ))}
        <span className="row tight">
          <input
            className="w-sm"
            type="number"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            title="Minutes"
          />
          <button className="btn small" onClick={() => adjust(-Number(custom) * 60000)}>
            − min
          </button>
          <button className="btn small" onClick={() => adjust(Number(custom) * 60000)}>
            + min
          </button>
        </span>
      </div>
      <div className="row wrap">
        <span className="muted">Time left:</span>
        {['d', 'h', 'm', 's'].map((k) => (
          <span key={k} className="row tight">
            <input
              className="w-xs"
              type="number"
              min="0"
              value={d[k]}
              onChange={(e) => setD({ ...d, [k]: e.target.value })}
            />
            <span className="muted">{k}</span>
          </span>
        ))}
        <button className="btn small primary" onClick={setRemaining}>
          Set time left
        </button>
      </div>
      <div className="row wrap">
        <span className="muted">End at:</span>
        <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
        <button className="btn small primary" onClick={setDeadline} disabled={!at}>
          Set end time
        </button>
        {paused !== undefined && (
          <button className={`btn small ${paused ? 'primary' : 'warn'}`} onClick={togglePause}>
            {paused ? 'Resume timer' : 'Pause timer'}
          </button>
        )}
      </div>
    </div>
  );
}
