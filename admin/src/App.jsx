import React, { useEffect, useState } from 'react';
import { api, auth } from './api';
import { UiProvider } from './ui.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import SessionDetail from './pages/SessionDetail.jsx';
import Settings from './pages/Settings.jsx';
import History from './pages/History.jsx';
import Players from './pages/Players.jsx';
import Announcement from './pages/Announcement.jsx';
import AuditLog from './pages/AuditLog.jsx';

const NAV = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'settings', label: 'Game settings' },
  { id: 'announcement', label: 'Announcement' },
  { id: 'history', label: 'Round history' },
  { id: 'players', label: 'Player lookup' },
  { id: 'audit', label: 'Audit log' },
];

// Tiny hash router: #/dashboard, #/session/<uuid>, #/players/<uuid> ...
function useRoute() {
  const parse = () => {
    const [, page = 'dashboard', ...rest] = window.location.hash.split('/');
    return { page: page || 'dashboard', param: rest.length ? decodeURIComponent(rest.join('/')) : null };
  };
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}


function Shell({ onLogout }) {
  const { page, param } = useRoute();
  const [menuOpen, setMenuOpen] = useState(false);
  let content;
  switch (page) {
    case 'session':
      content = <SessionDetail id={param} />;
      break;
    case 'settings':
      content = <Settings />;
      break;
    case 'announcement':
      content = <Announcement />;
      break;
    case 'history':
      content = <History />;
      break;
    case 'players':
      content = <Players initialUuid={param} />;
      break;
    case 'audit':
      content = <AuditLog />;
      break;
    default:
      content = <Dashboard />;
  }
  const active = page === 'session' ? 'dashboard' : page;
  return (
    <div className="shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <span className="brand-mark">7</span>
          <div>
            <div className="brand-name">Lottery Admin</div>
            <div className="brand-sub">signed in as {auth.name || 'admin'}</div>
          </div>
        </div>
        <nav>
          {NAV.map((n) => (
            <a
              key={n.id}
              href={`#/${n.id}`}
              className={active === n.id ? 'active' : ''}
              onClick={() => setMenuOpen(false)}
            >
              {n.label}
            </a>
          ))}
        </nav>
        <button className="btn ghost full" onClick={onLogout}>
          Log out
        </button>
      </aside>
      <main className="main">
        <button className="btn ghost menu-btn" onClick={() => setMenuOpen((v) => !v)}>
          Menu
        </button>
        {content}
      </main>
    </div>
  );
}

export default function App() {
  const [authed, setAuthed] = useState(null);

  useEffect(() => {
    if (!auth.key) {
      setAuthed(false);
      return;
    }
    api
      .verify()
      .then(() => setAuthed(true))
      .catch(() => {
        auth.clear();
        setAuthed(false);
      });
    const onUnauth = () => {
      auth.clear();
      setAuthed(false);
    };
    window.addEventListener('admin:unauthorized', onUnauth);
    return () => window.removeEventListener('admin:unauthorized', onUnauth);
  }, []);

  if (authed === null) return <div className="center muted">Loading…</div>;

  return (
    <UiProvider>
      {authed ? (
        <Shell
          onLogout={() => {
            auth.clear();
            setAuthed(false);
          }}
        />
      ) : (
        <Login onSuccess={() => setAuthed(true)} />
      )}
    </UiProvider>
  );
}
