import React from 'react';
import { createRoot } from 'react-dom/client';
// Imported first, and for its side effect: it registers the
// GAMEON_LAUNCH_TICKET listener at module load, before React mounts, so the
// platform's one-shot postMessage can't fire before anyone is listening.
import './services/session';
import App from './App.jsx';
import './styles/global.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
