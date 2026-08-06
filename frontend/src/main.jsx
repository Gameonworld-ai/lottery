import React from 'react';
import { createRoot } from 'react-dom/client';
// Imported first, and for its side effect: it registers the
// GAMEON_LAUNCH_TICKET listener at module load, before React mounts, so the
// platform's one-shot postMessage can't fire before anyone is listening.
import './services/session';
import { I18nProvider } from './i18n/index.jsx';
import { CurrencyProvider } from './currency/index.jsx';
import App from './App.jsx';
import './styles/global.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <I18nProvider>
      <CurrencyProvider>
        <App />
      </CurrencyProvider>
    </I18nProvider>
  </React.StrictMode>
);
