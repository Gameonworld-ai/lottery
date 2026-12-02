import React, { useState } from 'react';
import { api, auth } from '../api';

export default function Login({ onSuccess }) {
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      auth.save(key.trim(), name.trim() || 'admin');
      await api.verify(key.trim());
      onSuccess();
    } catch (err) {
      auth.clear();
      setError(err.status === 503 ? 'ADMIN_API_KEY is not set on the server.' : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="center">
      <form className="card login" onSubmit={submit}>
        <div className="brand">
          <span className="brand-mark">7</span>
          <div className="brand-name">Lottery Admin</div>
        </div>
        <label className="field">
          <span className="field-label">Your name (for the audit log)</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Thanuga" />
        </label>
        <label className="field">
          <span className="field-label">Admin key</span>
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="ADMIN_API_KEY"
            autoFocus
            required
          />
        </label>
        {error && <div className="error">{error}</div>}
        <button className="btn primary full" disabled={busy || !key}>
          {busy ? 'Checking…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
