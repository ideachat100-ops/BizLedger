import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import AdminPortal from './components/AdminPortal';
import './index.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

const isAdminRoute = window.location.pathname.startsWith('/admin');

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isAdminRoute ? <AdminPortal /> : <App />}
  </React.StrictMode>
);
