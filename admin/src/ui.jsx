import React, { createContext, useCallback, useContext, useRef, useState } from 'react';

// ---------------------------------------------------------------- toasts + confirm
const UiContext = createContext(null);

export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const resolver = useRef(null);
  const idRef = useRef(0);

  const toast = useCallback((message, type = 'success') => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'error' ? 7000 : 3500);
  }, []);

  const confirm = useCallback((opts) => {
    setDialog(typeof opts === 'string' ? { title: opts } : opts);
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (v) => {
    setDialog(null);
    resolver.current?.(v);
  };

  /** Run an API call with a toast for the outcome. Returns the payload or null. */
  const run = useCallback(
    async (fn, successMsg) => {
      try {
        const r = await fn();
        if (successMsg) toast(typeof successMsg === 'function' ? successMsg(r) : successMsg);
        return r ?? true;
      } catch (e) {
        toast(e.message, 'error');
        return null;
      }
    },
    [toast]
  );

  return (
    <UiContext.Provider value={{ toast, confirm, run }}>
      {children}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            {t.message}
          </div>
        ))}
      </div>
      {dialog && (
        <div className="modal-backdrop" onMouseDown={() => close(false)}>
          <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
            <h3>{dialog.title}</h3>
            {dialog.body && <p className="muted">{dialog.body}</p>}
            <div className="row end">
              <button className="btn ghost" onClick={() => close(false)}>
                Cancel
              </button>
              <button className={`btn ${dialog.danger ? 'danger' : 'primary'}`} onClick={() => close(true)} autoFocus>
                {dialog.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </UiContext.Provider>
  );
}

export const useUi = () => useContext(UiContext);

// ---------------------------------------------------------------- primitives
export function Card({ title, actions, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {actions && <div className="row">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, tone }) {
  return (
    <div className={`stat ${tone ? `tone-${tone}` : ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Badge({ tone = 'neutral', children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Toggle({ checked, onChange, label }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track">
        <span className="toggle-thumb" />
      </span>
      {label && <span>{label}</span>}
    </label>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}
