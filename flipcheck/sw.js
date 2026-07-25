/* FlipCheck service worker — offline shell.
   Bump CACHE when you edit index.html or the app will keep serving the old one. */
const CACHE = 'flipcheck-v1';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  'https://cdn.jsdelivr.net/npm/barcode-detector@3.2.1/dist/iife/polyfill.js'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c =>
    // don't let one bad CDN response block the whole install
    Promise.all(SHELL.map(u => c.add(u).catch(() => null)))
  ));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks =>
    Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;

  // Never cache live NHTSA data — the app caches the aggregates itself in localStorage.
  if (/nhtsa/.test(url.hostname)) {
    e.respondWith(fetch(e.request).catch(() =>
      new Response(JSON.stringify({ offline: true, Results: [], results: [] }),
        { headers: { 'Content-Type': 'application/json' } })));
    return;
  }

  // Cache-first for the shell and the wasm decoder, with a background refresh.
  e.respondWith(
    caches.match(e.request).then(hit => {
      const net = fetch(e.request).then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
