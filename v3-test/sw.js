const CACHE = 'poker-score-v3-test-shell-1';
const SHELL = [
  './',
  './index.html',
  './prototype.html',
  './cash.html',
  './point.html',
  './styles.css',
  './cash-v3.css',
  './point-v3.css',
  './all-in-show.css',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './src/register-sw.js',
  './src/home.js',
  './src/app.js',
  './src/demo-state.js',
  './src/lib.js',
  './src/all-in-show.js',
  './src/core/odds.js',
  './src/core/engine.js',
  './src/core/dealer.js',
  './src/core/stats.js',
  './src/core/sync.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('poker-score-v3-test-shell-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.includes('/v3-test/')) return;

  event.respondWith(
    fetch(event.request, { cache: 'no-store' }).then((response) => {
      if (!response.ok || response.type !== 'basic') return response;
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put(event.request, copy)));
      return response;
    }).catch(() => caches.match(event.request).then((cached) => cached || (event.request.mode === 'navigate' ? caches.match('./index.html') : undefined))),
  );
});
