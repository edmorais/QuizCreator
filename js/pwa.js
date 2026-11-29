'use strict';

// Regista o service worker: a aplicação passa a abrir sem ligação e pode ser instalada.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service worker não registado:', err));
  });
}
