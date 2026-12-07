import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Card, Field, Toggle, useUi } from '../ui.jsx';
import { fmtDuration, joinMs, splitMs, usePoll } from '../util';

export const GROUPS = [
  {
    title: 'Round timing',
    keys: ['intervalMs', 'winnerRevealDelayMs'],
  },
  {
    title: 'Prices & prize',
    keys: ['numberPrice', 'prizeMode', 'prizeLkr', 'prizeChipsOverride', 'poolPercent', 'poolSeedChips', 'lkrPerChipOverride'],
  },
  {
    title: 'Number grid',
    keys: ['numberCount', 'numberIncrement'],
  },
  {
    title: 'Rules & access',
    keys: ['purchasesEnabled', 'drawFromSoldOnly', 'endWhenSoldOut', 'maxNumbersPerUser', 'spectatorSessionUuid'],
  },
];

export const META = {
  intervalMs: { label: 'Round length', hint: 'How long each new round runs.', type: 'duration' },
  winnerRevealDelayMs: {
    label: 'Winner reveal time (seconds)',
    hint: 'How long the winner animation shows before the board resets.',
    type: 'seconds',
  },
  numberPrice: { label: 'Ticket price (chips)', hint: '0 = free entry. Charged per number.', type: 'number', step: '0.01' },
  prizeMode: {
    label: 'Prize type',
    hint: 'Fixed = same prize every round. From pool = starting amount + a share of ticket sales, growing as tickets sell.',
    type: 'select',
    options: [
      ['fixed', 'Fixed prize'],
      ['pool', 'From the gathered pool'],
    ],
  },
  prizeLkr: { label: 'Prize (LKR)', hint: 'Fixed prize per round, converted to chips at the LKR rate.', type: 'number', mode: 'fixed' },
  poolPercent: {
    label: 'Winner share of ticket sales (%)',
    hint: 'e.g. 90 = winner gets 90% of all ticket money, 10% is the house cut.',
    type: 'number',
    step: '0.1',
    mode: 'pool',
  },
  poolSeedChips: {
    label: 'Starting prize (chips)',
    hint: 'Added on top of ticket sales; the prize is never lower than this. 0 = none.',
    type: 'number',
    step: '0.01',
    mode: 'pool',
  },
  prizeChipsOverride: {
    label: 'Fixed prize in chips',
    hint: '> 0 pays exactly this many chips and ignores the LKR prize. 0 = off.',
    type: 'number',
    step: '0.01',
    mode: 'fixed',
  },
  lkrPerChipOverride: {
    label: 'Pinned LKR per chip',
    hint: '> 0 replaces the live exchange rate. 0 = live rate.',
    type: 'number',
    step: '0.01',
  },
  numberCount: { label: 'Numbers at round start', hint: 'Grid size when a round starts.', type: 'number' },
  numberIncrement: { label: 'Grid growth step', hint: 'Numbers added once every number is sold.', type: 'number' },
  purchasesEnabled: { label: 'Ticket sales on', hint: 'Off = nobody can buy in any session.', type: 'bool' },
  drawFromSoldOnly: {
    label: 'Draw only from sold numbers',
    hint: 'On = the winner is always one of the bought numbers. Off = any number on the grid can be drawn; if nobody bought it, nobody wins.',
    type: 'bool',
  },
  endWhenSoldOut: {
    label: 'End round when all numbers are sold',
    hint: 'On = the winner is drawn as soon as the last number is bought (the grid does not grow). Off = the grid grows and the round runs until its timer.',
    type: 'bool',
  },
  maxNumbersPerUser: { label: 'Max numbers per player per round', hint: '0 = unlimited, 1 = one number each.', type: 'number' },
  spectatorSessionUuid: {
    label: 'Spectator session',
    hint: 'gameSessionUuid shown to logged-out visitors. Empty = the most active session.',
    type: 'text',
  },
};

export const show = (key, v) => {
  if (v === undefined || v === null || v === '') return '—';
  if (key === 'intervalMs') return fmtDuration(v);
  if (key === 'winnerRevealDelayMs') return `${v / 1000}s`;
  if (typeof v === 'boolean') return v ? 'on' : 'off';
  if (key === 'prizeMode') return v === 'pool' ? 'from pool' : 'fixed';
  if (key === 'poolPercent') return `${v}%`;
  return String(v);
};

export function SettingInput({ k, value: v, onChange: set }) {
  const m = META[k];
  if (m.type === 'bool') return <Toggle checked={v} onChange={set} label={v ? 'On' : 'Off'} />;
  if (m.type === 'duration') {
    const parts = splitMs(v);
    return (
      <div className="row tight">
        {['d', 'h', 'm'].map((u) => (
          <span key={u} className="row tight">
            <input
              className="w-xs"
              type="number"
              min="0"
              value={parts[u]}
              onChange={(e) => set(joinMs({ ...parts, [u]: e.target.value }))}
            />
            <span className="muted">{u}</span>
          </span>
        ))}
      </div>
    );
  }
  if (m.type === 'seconds')
    return <input type="number" min="0" value={v / 1000} onChange={(e) => set(Math.round(Number(e.target.value) * 1000))} />;
  if (m.type === 'select')
    return (
      <select value={v} onChange={(e) => set(e.target.value)}>
        {m.options.map(([val, label]) => (
          <option key={val} value={val}>
            {label}
          </option>
        ))}
      </select>
    );
  if (m.type === 'text') return <input value={v || ''} onChange={(e) => set(e.target.value)} />;
  return <input type="number" min="0" step={m.step || '1'} value={v} onChange={(e) => set(e.target.value === '' ? '' : Number(e.target.value))} />;
}

export default function Settings() {
  const { run, confirm } = useUi();
  const { data, reload } = usePoll(() => api.settings(), 0);
  const [form, setForm] = useState(null);
  const [applyNow, setApplyNow] = useState(false);

  useEffect(() => {
    if (data) setForm({ ...data.effective });
  }, [data]);

  if (!data || !form) return <div className="muted">Loading…</div>;
  const { effective, overrides, defaults } = data;
  const changed = Object.keys(form).filter((k) => JSON.stringify(form[k]) !== JSON.stringify(effective[k]));

  const save = async () => {
    if (!changed.length) return;
    const patch = Object.fromEntries(changed.map((k) => [k, form[k]]));
    const body = changed.map((k) => `${META[k]?.label || k}: ${show(k, effective[k])} → ${show(k, form[k])}`).join('\n');
    if (!(await confirm({ title: `Save ${changed.length} change(s)?`, body }))) return;
    const r = await run(() => api.updateSettings(patch, applyNow), 'Settings saved — live now');
    if (r) reload();
  };

  const reset = async (keys) => {
    const label = keys ? META[keys[0]]?.label : 'ALL settings';
    if (!(await confirm({ title: `Reset ${label} to the server default?`, danger: !keys }))) return;
    const r = await run(() => api.resetSettings(keys), 'Reset to default');
    if (r) reload();
  };

  const input = (key) => <SettingInput k={key} value={form[key]} onChange={(val) => setForm({ ...form, [key]: val })} />;

  return (
    <div className="stack lg">
      <header className="page-head">
        <h1>Game settings</h1>
        <div className="row wrap">
          <button className="btn ghost" onClick={() => reset()}>
            Reset all to defaults
          </button>
          <button className="btn primary" disabled={!changed.length} onClick={save}>
            Save {changed.length ? `(${changed.length})` : ''}
          </button>
        </div>
      </header>
      <Card>
        <div className="stack">
          <Toggle
            checked={applyNow}
            onChange={setApplyNow}
            label="Also apply round length and prize settings to rounds already running"
          />
          <p className="muted small">
            Off: round length and prize take effect from the next round. Ticket price, grid size, limits and the sales
            switch always apply immediately. Settings are stored in MongoDB and survive restarts. Sessions with their own
            value for a setting (set on the session page) keep it and ignore the global one.
          </p>
        </div>
      </Card>
      <div className="grid-2">
        {GROUPS.map((g) => (
          <Card key={g.title} title={g.title}>
            <div className="stack">
              {g.keys.filter((k) => !META[k].mode || META[k].mode === form.prizeMode).map((k) => (
                <div key={k} className={`setting ${changed.includes(k) ? 'dirty' : ''}`}>
                  <Field label={META[k].label} hint={META[k].hint}>
                    {input(k)}
                  </Field>
                  <div className="row small muted">
                    default: {show(k, defaults[k])}
                    {k in overrides && (
                      <>
                        <Badge tone="info">overridden</Badge>
                        <button className="btn tiny ghost" onClick={() => reset([k])}>
                          reset
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
