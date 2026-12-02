import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Card, Field, Toggle, useUi } from '../ui.jsx';
import { GROUPS, META, SettingInput, show } from './Settings.jsx';

/**
 * Per-session settings. Each setting either follows the global value
 * ("Global") or has this session's own value ("Custom"), so two sessions can
 * run different round lengths, prices and prizes side by side.
 */
export default function SessionSettings({ gameSessionUuid, settings, onSaved }) {
  const { run, confirm } = useUi();
  const { keys, overrides, effective, global } = settings;
  // custom: key -> value for every key that has (or will have) its own value.
  const [custom, setCustom] = useState(overrides);
  const [applyNow, setApplyNow] = useState(true);

  // The page polls every 2s; only re-sync when the saved overrides change.
  const savedKey = JSON.stringify(overrides);
  useEffect(() => {
    setCustom(overrides);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey]);

  const setKeys = keys.filter((k) => k in custom && JSON.stringify(custom[k]) !== JSON.stringify(overrides[k]));
  const resetKeys = Object.keys(overrides).filter((k) => !(k in custom));
  const dirty = setKeys.length + resetKeys.length;
  // Prize-mode-specific fields follow whichever mode this session ends up with.
  const prizeMode = custom.prizeMode ?? global.prizeMode;

  const toggle = (k, on) => {
    const next = { ...custom };
    if (on) next[k] = k in overrides ? overrides[k] : effective[k];
    else delete next[k];
    setCustom(next);
  };

  const save = async () => {
    if (!dirty) return;
    const lines = [
      ...setKeys.map((k) => `${META[k]?.label || k}: ${show(k, effective[k])} → ${show(k, custom[k])}`),
      ...resetKeys.map((k) => `${META[k]?.label || k}: back to global (${show(k, global[k])})`),
    ];
    if (!(await confirm({ title: `Save ${dirty} change(s) for this session?`, body: lines.join('\n') }))) return;
    const patch = Object.fromEntries(setKeys.map((k) => [k, custom[k]]));
    const r = await run(
      () => api.sessionSettings({ gameSessionUuid, patch, reset: resetKeys, applyToCurrentRound: applyNow }),
      'Session settings saved'
    );
    if (r) onSaved?.();
  };

  const resetAll = async () => {
    if (!(await confirm({ title: 'Make this session follow the global settings again?', danger: true }))) return;
    const r = await run(
      () => api.sessionSettings({ gameSessionUuid, reset: true, applyToCurrentRound: applyNow }),
      'Session now follows global settings'
    );
    if (r) onSaved?.();
  };

  return (
    <Card
      title={
        <>
          Session settings{' '}
          {Object.keys(overrides).length ? (
            <Badge tone="info">{Object.keys(overrides).length} custom</Badge>
          ) : (
            <Badge>follows global</Badge>
          )}
        </>
      }
      actions={
        <div className="row wrap">
          {Object.keys(overrides).length > 0 && (
            <button className="btn small ghost" onClick={resetAll}>
              Use global for all
            </button>
          )}
          <button className="btn small primary" disabled={!dirty} onClick={save}>
            Save {dirty ? `(${dirty})` : ''}
          </button>
        </div>
      }
    >
      <div className="stack">
        <p className="muted small">
          Switch a setting to <strong>Custom</strong> to give this session its own value — e.g. a 1-day round here and a
          7-day round in another session. Settings left on <strong>Global</strong> follow the Game settings page.
        </p>
        <Toggle
          checked={applyNow}
          onChange={setApplyNow}
          label="Also apply round length and prize changes to the round running now"
        />
        <div className="grid-2">
          {GROUPS.map((g) => {
            const groupKeys = g.keys.filter((k) => keys.includes(k) && (!META[k].mode || META[k].mode === prizeMode));
            if (!groupKeys.length) return null;
            return (
              <div key={g.title} className="stack">
                <h4>{g.title}</h4>
                {groupKeys.map((k) => {
                  const isCustom = k in custom;
                  const isDirty = setKeys.includes(k) || resetKeys.includes(k);
                  return (
                    <div key={k} className={`setting ${isDirty ? 'dirty' : ''}`}>
                      <Field label={META[k].label} hint={META[k].hint}>
                        {isCustom ? (
                          <SettingInput k={k} value={custom[k]} onChange={(v) => setCustom({ ...custom, [k]: v })} />
                        ) : (
                          <span className="muted">Global: {show(k, global[k])}</span>
                        )}
                      </Field>
                      <div className="row small muted">
                        <Toggle checked={isCustom} onChange={(on) => toggle(k, on)} label={isCustom ? 'Custom' : 'Global'} />
                        {k === 'purchasesEnabled' && <span>(the global switch still wins when it is off)</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
