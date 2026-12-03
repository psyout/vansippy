import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

// Keep links created before switching from hash routing working.
if (window.location.hash.startsWith('#/')) {
  const legacyPath = window.location.hash.slice(1);
  window.history.replaceState(null, '', `${window.location.pathname.replace(/\/$/, '')}${legacyPath}`);
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
