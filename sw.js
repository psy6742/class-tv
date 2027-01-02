/* 교실 화면(class-tv) 서비스워커 — 오프라인에서도 앱 껍데기를 바로 띄운다
   v2.3.1: 🏃 우당탕탕 달리기 지인 수정본 교체(Race_code.html 104→112KB · race-bgm.mp3 675→822KB, 이미지 7장 동일) — 거리 20·30·50m(15·20·30초) · 고구마 방귀 부스터·두더지 장애물 · 삽질 뒤 흙 줄줄 · 중계 멘트·이름표 색 · 결승선 클로징 카메라 · START/FINISH 바닥 글자. class-tv 연동(명단·경기 시간 7종·‹ 한 명 뽑기·출전 명단 수정) 그대로.
   v2.3: 고화질 스프라이트 16종(동물 8·자동차 8 — 첨부 원본에서 추출, 자동차 8대 동일 기준 높이 480px) · 시상대 확대·큰 이름 알약 · 순서 정하기 선택 팝업(모둠 3종)·정중앙 · 룰렛 회전 중 ? · 타이머 마지막 3초 빠른 째깍+강렬 종료음 · 디지털 시계 날짜·초 강조 · 정글 드롭 사계절 바탕 · 체크 완료 동그라미 제거 · 중계 조사 자동 · 🏃 우당탕탕 달리기(race.html + art/* 8개 자산) 내장 — 기존 Race42 제거.
   v2.2: 동물 8종·자동차 8종 새 스프라이트(투명 트림) · 시상대 안착+모둠원 이름 카드 · 레일 내부 세로 세부 메뉴 · BGM 볼륨 복원 · 정글 드롭 ‹ 한 명 뽑기 · 정글 드롭 사계절 배경.
   v2.1: 순서 정하기 이식(guest-race.js — 동물 달리기·레이싱) · 🌴 정글 드롭(drop.js·drop-engine.js·css/drop.css·assets/drop PNG 3종) 추가.
   v2.0: 테마 변수(css/style.css) · 사계절 배경 · 순서 정하기 스프라이트 포함. */
const VERSION = 'class-tv-v2.3.1';
const CACHE = VERSION;
const ASSETS = [
  './',
  './index.html',
  './css/style.css?v=231',
  './css/drop.css?v=231',
  './js/app.js?v=231',
  './js/guest-race.js?v=231',
  './js/drop.js?v=231',
  './js/drop-engine.js?v=231',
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
  './assets/race/car-2-jeep.webp',
  './assets/race/car-3-taxi.webp',
  './assets/race/car-4-bus.webp',
  './assets/race/car-5-police.webp',
  './assets/race/car-6-fire.webp',
  './assets/race/car-7-ambulance.webp',
  './assets/race/car-8-truck.webp',
  './assets/drop/raccoon.png',
  './assets/drop/monkey.png',
  './assets/drop/angry_monkey.png',
  './race.html?v=231',
  './art/park.png',
  './art/runners.png',
  './art/special.png',
  './art/items.png',
  './art/walk.png',
  './art/obstacles-v8.png',
  './art/bird-flight.png',
  './art/race-bgm.mp3',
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
