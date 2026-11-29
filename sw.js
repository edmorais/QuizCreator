'use strict';

// ---------------------------------------------------------------------------
// Service worker do Quiz Creator.
// - Ficheiros da aplicação: primeiro a rede (para ter sempre a versão mais
//   recente) e, sem ligação, a cópia guardada.
// - Bibliotecas e letras de outros sites (PptxGenJS, Google Fonts): a cópia
//   guardada, atualizada em segundo plano.
// Os quizzes e o banco não passam por aqui: ficam no IndexedDB do browser.
// Ao mudar a lista de ficheiros, sobe a versão para limpar as caches antigas.
// ---------------------------------------------------------------------------

const VERSION = 'v1';
const APP_CACHE = `quizcreator-app-${VERSION}`;
const CDN_CACHE = `quizcreator-cdn-${VERSION}`;

const APP_FILES = [
  './',
  './index.html',
  './preview.html',
  './random.html',
  './style.css',
  './play.css',
  './manifest.webmanifest',
  './banco/base.js',
  './js/model.js',
  './js/db.js',
  './js/templates.js',
  './js/export.js',
  './js/bank.js',
  './js/arrange.js',
  './js/config.js',
  './js/app.js',
  './js/play.js',
  './js/preview.js',
  './js/random.js',
  './js/pwa.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

const CDN_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(APP_CACHE).then(cache => cache.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('quizcreator-') && k !== APP_CACHE && k !== CDN_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(req));
  } else if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(req));
  }
  // Outros pedidos (multimédia de outros sites, YouTube): o browser trata deles.
});

async function networkFirst(req) {
  const cache = await caches.open(APP_CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(stripQuery(req), res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(stripQuery(req)) || (req.mode === 'navigate' ? await cache.match('./index.html') : null);
    if (hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(CDN_CACHE);
  const hit = await cache.match(req);
  const update = fetch(req).then(res => {
    if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  return hit || (await update) || Response.error();
}

function stripQuery(req) {
  const url = new URL(req.url);
  url.search = '';
  return url.toString();
}
