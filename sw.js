// Offline support. Network first (so updates show up on the next load), cache as the offline fallback.
const VERSION = 'fifths-v4';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/notation.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/theory.js', 'js/staff.js', 'js/keyboard.js', 'js/audio.js', 'js/input.js', 'js/mic.js',
  'js/srs.js', 'js/store.js', 'js/content.js', 'js/drill.js', 'js/session.js', 'js/puzzles.js', 'js/improv.js',
];
self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's HTTP cache so we never store stale files
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) { const c = await caches.open(VERSION); c.put(req, res.clone()); }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
