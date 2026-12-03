import React from 'react';
import ReactDOM from 'react-dom';
import App from './App';

// Keep links created before switching from hash routing working.
if (window.location.hash.startsWith('#/')) {
  const legacyPath = window.location.hash.slice(1);
  window.history.replaceState(null, '', `${window.location.pathname.replace(/\/$/, '')}${legacyPath}`);
}

ReactDOM.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
  document.getElementById('root')
);
