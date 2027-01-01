/* 교실 화면(class-tv) 서비스워커 — 오프라인에서도 앱 껍데기를 바로 띄운다 */
const VERSION = 'class-tv-v1.7';
const CACHE = VERSION;
const ASSETS = [
  './',
  './index.html',
  './css/style.css?v=170',
  './js/app.js?v=170',
  './js/util.js',
  './js/defaults.js',
  './js/store.js',
  './js/weather.js',
  './js/meal.js',
  './js/audio.js',
  './js/chalk.js',
  './js/noise.js',
  './js/scoreboard.js',
  './js/writing.js',
  './js/settings.js',
  './fonts/MapoPeacefullA.woff',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './assets/cleaning-song.mp3',
  './assets/cat-sleep.png',
  './assets/cat-warn.png',
  './assets/cat-awake.png',
  './assets/milk-cute.png',
  './assets/bg-spring.webp',
  './assets/bg-summer.webp',
  './assets/bg-autumn.webp',
  './assets/bg-winter.webp',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(ASSETS.map(a => c.add(new Request(a, { cache: 'reload' })).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('class-tv-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // 날씨·급식·Apps Script 등 외부 요청은 그대로 통과
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) {
      // 뒤에서 조용히 새로 받아 둔다
      fetch(req).then(res => { if (res && res.ok) c.put(req, res.clone()); }).catch(() => {});
      return hit;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok) c.put(req, res.clone());
      return res;
    } catch (err) {
      const fallback = await c.match('./index.html');
      if (fallback) return fallback;
      throw err;
    }
  })());
});
