/* 교실 화면(class-tv) 서비스워커 — 오프라인에서도 앱 껍데기를 바로 띄운다
   v2.2: 동물 8종·자동차 8종 새 스프라이트(투명 트림) · 시상대 안착+모둠원 이름 카드 · 레일 내부 세로 세부 메뉴 · BGM 볼륨 복원 · Race42/정글 드롭 ‹ 한 명 뽑기 · 정글 드롭 사계절 배경.
   v2.1: 순서 정하기 이식(guest-race.js — 동물 달리기·레이싱) · 🌴 정글 드롭(drop.js·drop-engine.js·css/drop.css·assets/drop PNG 3종) 추가.
   v2.0: 테마 변수(css/style.css) · 사계절 배경 · 순서 정하기 스프라이트 · 내장 Race42(css/race42.css · js/race42.js · js/vendor/three.min.js · assets/race42 이미지) 포함.
   Race42 오디오(assets/race42/*.mp3, 약 7MB)는 프리캐시에 넣지 않고 처음 열 때 그때 받아 캐시한다. */
const VERSION = 'class-tv-v2.2';
const CACHE = VERSION;
const ASSETS = [
  './',
  './index.html',
  './css/style.css?v=220',
  './css/race42.css?v=220',
  './css/drop.css?v=220',
  './js/app.js?v=220',
  './js/race42.js?v=220',
  './js/guest-race.js?v=220',
  './js/drop.js?v=220',
  './js/drop-engine.js?v=220',
  './js/vendor/three.min.js',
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
  './js/race.js',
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
  './assets/seasons/spring.webp',
  './assets/seasons/summer.webp',
  './assets/seasons/autumn.webp',
  './assets/seasons/winter.webp',
  './assets/race/bg-stadium.webp',
  './assets/race/bg-circuit.webp',
  './assets/race/bg-park.webp',
  './assets/race/dust.webp',
  './assets/race/animal-1-lion.webp',
  './assets/race/animal-2-penguin.webp',
  './assets/race/animal-3-dog.webp',
  './assets/race/animal-4-fox.webp',
  './assets/race/animal-5-turtle.webp',
  './assets/race/animal-6-cat.webp',
  './assets/race/animal-7-panda.webp',
  './assets/race/animal-8-rabbit.webp',
  './assets/race/car-1-sport.webp',
  './assets/race/car-2-purple.webp',
  './assets/race/car-3-jeep.webp',
  './assets/race/car-4-taxi.webp',
  './assets/race/car-5-police.webp',
  './assets/race/car-6-fire.webp',
  './assets/race/car-7-f1.webp',
  './assets/race/car-8-beetle.webp',
  './assets/drop/raccoon.png',
  './assets/drop/monkey.png',
  './assets/drop/angry_monkey.png',
  './assets/race42/print.webp',
  './assets/race42/sheet.webp',
  './assets/race42/finish.webp',
  './assets/race42/cheer-sheet.webp',
  './assets/race42/club-logo.png',
  './assets/race42/ui-dialog.svg',
  './assets/race42/ui-exit.svg',
  './assets/race42/ui-cancel.svg',
  './assets/race42/ui-pause.svg',
  './assets/race42/ui-resume.svg',
  './assets/race42/ui-home.svg',
  './assets/race42/ui-on.svg',
  './assets/race42/ui-off.svg',
  './assets/race42/ui-full.svg',
  './assets/race42/ui-title.svg',
  './assets/race42/ui-custom.svg',
  './assets/race42/ui-timer.svg',
  './assets/race42/ui-section.svg',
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
