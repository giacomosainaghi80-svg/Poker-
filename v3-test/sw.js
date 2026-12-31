const CACHE = 'poker-score-v3-test-shell-2';
const SHELL = [
  './',
  './index.html',
  './cash.html',
  './point.html',
  './styles.css',
  './cash-v3.css',
  './point-v3.css',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './src/register-sw.js',
  './src/home.js',
  './src/lib.js',
  './src/core/odds.js',
  './src/core/engine.js',
  './src/core/dealer.js',
  './src/core/stats.js',
  './src/core/sync.js',
  './src/theme-story.js',
  './themes/table-casino.svg',
  './themes/table-clockwork.svg',
  './themes/table-wonderland.svg',
  './themes/cardback-casino-red.svg',
  './themes/cardback-casino-blue.svg',
  './themes/cardback-casino-prestige.svg',
  './themes/cardback-clockwork-brass.svg',
  './themes/cardback-clockwork-cyan.svg',
  './themes/cardback-clockwork-enamel.svg',
  './themes/cardback-wonderland-checker.svg',
  './themes/cardback-wonderland-queen.svg',
  './themes/cardback-wonderland-cat.svg',
  './themes/casino-arrival-real.webp',
  './themes/casino-predators-real.webp',
  './themes/casino-highroller-real.webp',
  './themes/clockwork-calibration-real.webp',
  './themes/clockwork-pressure-real.webp',
  './themes/clockwork-verdict-real.webp',
  './themes/wonderland-tea-real.webp',
  './themes/wonderland-queen-real.webp',
  './themes/wonderland-abyss-real.webp',
  './themes/table-skybound.svg',
  './themes/table-dystopia.svg',
  './themes/cardback-skybound-sapphire.svg',
  './themes/cardback-skybound-ember.svg',
  './themes/cardback-skybound-ivory.svg',
  './themes/cardback-dystopia-cyan.svg',
  './themes/cardback-dystopia-surveillance.svg',
  './themes/cardback-dystopia-signal.svg',
  './themes/skybound-dawn-real.webp',
  './themes/skybound-ruins-real.webp',
  './themes/skybound-depths-real.webp',
  './themes/dystopia-market-real.webp',
  './themes/dystopia-broadcast-real.webp',
  './themes/dystopia-maze-real.webp',
  './themes/wonderland-back.svg',
  './themes/wonderland-eyes.svg',
  './themes/wonderland-grin.svg',
  './themes/wonderland-rise.svg',
  './themes/casino-back.svg',
  './themes/casino-spot.svg',
  './themes/casino-fin.svg',
  './themes/clockwork-back.svg',
  './themes/clockwork-ring.svg',
  './themes/clockwork-orbit.svg',
  './themes/clockwork-gear.svg',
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
    }).catch(() => caches.match(event.request, { ignoreSearch: true }).then((cached) => cached || (event.request.mode === 'navigate' ? caches.match('./index.html') : undefined))),
  );
});
