// Offline support: cache the app shell, serve cache-first, refresh in the background.
const VERSION = 'fifths-v3';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/notation.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/theory.js', 'js/staff.js', 'js/keyboard.js', 'js/audio.js', 'js/input.js', 'js/mic.js',
  'js/srs.js', 'js/store.js', 'js/content.js', 'js/drill.js', 'js/session.js', 'js/puzzles.js', 'js/improv.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      const net = fetch(e.request).then((res) => {
        if (res.ok && new URL(e.request.url).origin === location.origin) caches.open(VERSION).then((c) => c.put(e.request, res.clone()));
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
