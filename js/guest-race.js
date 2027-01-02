/* guest-race.js — 🏁 순서 정하기(모둠) 이식 레이스 — 🐾 동물 달리기 · 🏎️ 레이싱
   지인 앱의 '동물 달리기 / 레이싱' 엔진(v1.3.0)을 class-tv 안으로 이식:
   · 위→아래 세로 레인 · 100m 스크롤 카메라 · 5m 점선·10m 거리 표식·출발선·체커 결승선
   · 3막 드라마 시나리오 A(대역전) 35% / B(엎치락뒤치락) 35% / C(초반 1등 최종 우승) 30%
   · 역전 LIVE 팝 · ‘휙!’ 소리 · 배지 · ⚡ 대역전 말풍선 · 막판 스퍼트
   · 빵빠레 · 색종이 · 나무 그루터기 시상대 결과 팝업
   · 테마별 Web Audio BGM(동물 136 BPM · 레이싱 148 BPM)
   스프라이트는 class-tv 에 이미 있던 assets/race/*.webp 8종을 그대로 쓴다(사자 슬롯 → 다람쥐). */
import { esc, clamp, shuffle, josa } from './util.js';
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
import { unlockAudio, startRaceBgm, stopRaceBgm, raceBgmEnergy, raceCountBeep, raceGoGun, raceFanfare, raceOvertakeWhoosh, raceTick, racePop, raceBrassFanfare } from './audio.js';

const SPRITE_DIR = 'assets/race/';
/* v2.3 — 첨부 고화질 원본에서 추출(토끼·구급차·판다·펭귄 배 등 내부 흰색 보존), ar = 실제 가로/세로 비율 */
const SPRITES = {
  animals: [
    { id: 'lion',    name: '사자',   kind: 'animal', tc: '#E8890C', tt: '#FFF1D6', ar: 0.808, img: SPRITE_DIR + 'animal-1-lion.webp' },
    { id: 'penguin', name: '펭귄',   kind: 'animal', tc: '#2E8F9E', tt: '#E3F5F3', ar: 0.780, img: SPRITE_DIR + 'animal-2-penguin.webp' },
    { id: 'dog',     name: '강아지', kind: 'animal', tc: '#C97A2B', tt: '#FDEFD9', ar: 0.748, img: SPRITE_DIR + 'animal-3-dog.webp' },
    { id: 'fox',     name: '여우',   kind: 'animal', tc: '#EF7A22', tt: '#FFEFDC', ar: 0.724, img: SPRITE_DIR + 'animal-4-fox.webp' },
    { id: 'turtle',  name: '거북이', kind: 'animal', tc: '#4FA85A', tt: '#E9F4E4', ar: 0.698, img: SPRITE_DIR + 'animal-5-turtle.webp' },
    { id: 'cat',     name: '고양이', kind: 'animal', tc: '#7C86A8', tt: '#EEF0F6', ar: 0.807, img: SPRITE_DIR + 'animal-6-cat.webp' },
    { id: 'panda',   name: '판다',   kind: 'animal', tc: '#454B5A', tt: '#EEF0F5', ar: 0.840, img: SPRITE_DIR + 'animal-7-panda.webp' },
    { id: 'rabbit',  name: '토끼',   kind: 'animal', tc: '#E0809F', tt: '#FDEBF1', ar: 0.657, img: SPRITE_DIR + 'animal-8-rabbit.webp' }
  ],
  /* v2.3.1 — 자동차 8대는 차체 가로폭을 480px 로 맞춘 같은 물리 배율(원본 1:1 종횡비 유지). hpx = 스프라이트 세로 픽셀
     → 트랙·시상대에서 같은 배율(q × hpx)로 그려 폭은 경찰차·택시와 비슷, 스포츠카(365)가 가장 낮고 날렵, 소방차(614)·스쿨버스(562)·구급차(537)가 더 높고 듬직 */
  cars: [
    { id: 'sport',     name: '보라 스포츠카', kind: 'car', tc: '#8B5CD6', tt: '#F0EAFB', ar: 1.353, hpx: 365, img: SPRITE_DIR + 'car-1-sport.webp' },
    { id: 'jeep',      name: '초록 지프',     kind: 'car', tc: '#5E9E4A', tt: '#E9F4E4', ar: 1.065, hpx: 477, img: SPRITE_DIR + 'car-2-jeep.webp' },
    { id: 'taxi',      name: '노란 택시',     kind: 'car', tc: '#D9A400', tt: '#FCF4D8', ar: 1.141, hpx: 453, img: SPRITE_DIR + 'car-3-taxi.webp' },
    { id: 'bus',       name: '노란 스쿨버스', kind: 'car', tc: '#E0A100', tt: '#FCF4D8', ar: 0.977, hpx: 562, img: SPRITE_DIR + 'car-4-bus.webp' },
    { id: 'police',    name: '파란 경찰차',   kind: 'car', tc: '#3D8BDB', tt: '#E6F0FB', ar: 1.034, hpx: 477, img: SPRITE_DIR + 'car-5-police.webp' },
    { id: 'fire',      name: '빨간 소방차',   kind: 'car', tc: '#E0453A', tt: '#FCE8E5', ar: 0.873, hpx: 614, img: SPRITE_DIR + 'car-6-fire.webp' },
    { id: 'ambulance', name: '구급차',       kind: 'car', tc: '#D94A5A', tt: '#FDEBED', ar: 0.927, hpx: 537, img: SPRITE_DIR + 'car-7-ambulance.webp' },
    { id: 'truck',     name: '하늘색 트럭',   kind: 'car', tc: '#3E9BE0', tt: '#E6F4FD', ar: 1.069, hpx: 490, img: SPRITE_DIR + 'car-8-truck.webp' }
  ]
};
/* v2.3.1 자동차 공통 기준 — 스프라이트 안 차체 가로폭 480px · 가장 높은 차(소방차) 614px */
const CAR_BODY = 480, CAR_TALL = 614;
SPRITES.all = SPRITES.animals.concat(SPRITES.cars);
SPRITES.byId = {};
SPRITES.all.forEach((c) => { SPRITES.byId[c.id] = c; });

export function initGuestRace(host = {}) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const SPR_STORE = 'class-tv:guestRace';
  let groups = { count: 4, list: [{ name: '1모둠' }, { name: '2모둠' }, { name: '3모둠' }, { name: '4모둠' }] };
  function guestGroups() { return groups; }
  function savePrefs() { try { localStorage.setItem(SPR_STORE, JSON.stringify({ theme: S.orderTheme })); } catch (e) {} }

  /* ── 100m 월드 · 스크롤 카메라 상수 ── */
  const RACE_M = 100;          // 트랙 전체 = 100m (10m 간격 거리 표식 10개)
  const CAM_WIN = 27;          // 화면(레인 높이)에 담기는 월드 길이(m) — 작을수록 스크롤이 빠름
  const CAM_PACK_Y = 0.52;     // 카메라 기준점이 화면에서 놓이는 높이 비율
  const CAM_LEAD_W = 0.56;     // 기준점 = 선두 0.56 + 꼴찌 0.44 → 선두권을 따라가며 뒤 선수도 화면 안에
  const CAM_RATE = 14;         // 카메라 추적 스무딩(1/s)
  const FIN_Y = 0.82;          // 결승선이 멈춰 서는 화면 높이 비율
  const WORLD_DMIN = -14;      // 월드 시작(출발선 뒤 대기 구간)
  const WORLD_DMAX = 108;      // 월드 끝(결승선 지나 완주 구간)
  const DASH_EVERY = 5;        // 거리 점선 간격(m)

  /* 룰렛 파스텔 팔레트 — 채도 낮고 따뜻하게 조화되는 8색 (버터·피치·세이지·스카이·라벤더·웜옐로·더스티로즈·민트) */
  const WHEEL_COLORS = ['#F6D9A8', '#F3B7A6', '#C3DEC6', '#B9D6EA', '#D6C7E8', '#F3E3A6', '#EFC7D3', '#B9DDD8'];
  const STUDENT_COLORS = ['#F6D9A8', '#B9D6EA', '#F3B7A6', '#C3DEC6', '#D6C7E8', '#F3E3A6', '#EFC7D3', '#B9DDD8'];
  const CONFETTI_COLORS = ['#F5A623', '#E05545', '#3FA65B', '#3D8BDB', '#E87BA4', '#FFD84D', '#8B5CD6', '#FFF6DC'];
  /* 나무 그루터기 시상대 배경 — 하늘·구름·초록 언덕·가을 나무·모래 운동장 (SVG) */
  const POD_BG = `<svg class="pod-bg" viewBox="0 0 900 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="podSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9EDBFF"/><stop offset="0.55" stop-color="#DDF4FF"/><stop offset="1" stop-color="#EAFBFF"/></linearGradient>
      <linearGradient id="podGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBE6AC"/><stop offset="1" stop-color="#EEC574"/></linearGradient>
      <linearGradient id="podHill1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A8DE7F"/><stop offset="1" stop-color="#7BC65F"/></linearGradient>
      <linearGradient id="podHill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#79C765"/><stop offset="1" stop-color="#57AE4F"/></linearGradient>
      <radialGradient id="podSun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#FFF8D2"/><stop offset="0.65" stop-color="#FFF3B0" stop-opacity="0.9"/><stop offset="1" stop-color="#FFF3B0" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="900" height="520" fill="url(#podSky)"/>
    <circle cx="130" cy="92" r="78" fill="url(#podSun)"/>
    <g fill="#FFFFFF" opacity="0.92">
      <g transform="translate(250 78)"><ellipse rx="58" ry="22"/><ellipse cx="-34" cy="8" rx="34" ry="16"/><ellipse cx="36" cy="10" rx="38" ry="17"/><ellipse cx="4" cy="-14" rx="34" ry="20"/></g>
      <g transform="translate(700 62)"><ellipse rx="52" ry="20"/><ellipse cx="-30" cy="8" rx="30" ry="14"/><ellipse cx="32" cy="9" rx="34" ry="15"/><ellipse cx="2" cy="-12" rx="30" ry="17"/></g>
      <g transform="translate(560 128) scale(.72)" opacity=".8"><ellipse rx="52" ry="20"/><ellipse cx="-30" cy="8" rx="30" ry="14"/><ellipse cx="32" cy="9" rx="34" ry="15"/></g>
    </g>
    <path d="M0 248 Q110 176 230 232 T470 226 T710 232 T900 204 L900 520 L0 520 Z" fill="#B7E68F"/>
    <path d="M0 292 Q150 214 310 272 T620 262 T900 250 L900 520 L0 520 Z" fill="url(#podHill1)"/>
    <path d="M0 336 Q190 272 380 318 T720 300 T900 318 L900 520 L0 520 Z" fill="url(#podHill2)"/>
    <path d="M0 368 Q220 314 450 350 T900 356 L900 520 L0 520 Z" fill="url(#podGround)"/>
    <g>
      <rect x="44" y="300" width="14" height="52" rx="6" fill="#9A6A43"/>
      <circle cx="51" cy="276" r="40" fill="#4FA455"/><circle cx="24" cy="292" r="28" fill="#62B765"/><circle cx="80" cy="292" r="28" fill="#5EB061"/>
      <rect x="806" y="262" width="14" height="76" rx="6" fill="#9A6A43"/>
      <circle cx="812" cy="238" r="44" fill="#F29B4B"/><circle cx="778" cy="260" r="30" fill="#F7B760"/><circle cx="846" cy="258" r="30" fill="#EC8447"/>
      <rect x="866" y="308" width="10" height="46" rx="5" fill="#9A6A43"/>
      <circle cx="871" cy="292" r="30" fill="#8FD06C"/><circle cx="852" cy="306" r="20" fill="#A5DD7C"/>
    </g>
    <g fill="#FFF7DA" opacity="0.9">
      <circle cx="140" cy="430" r="3.2"/><circle cx="214" cy="470" r="2.6"/><circle cx="320" cy="436" r="3"/><circle cx="470" cy="478" r="2.8"/><circle cx="610" cy="438" r="3"/><circle cx="742" cy="462" r="2.6"/><circle cx="250" cy="402" r="2.2"/><circle cx="560" cy="410" r="2.2"/>
    </g>
    <g fill="#F7A8B8" opacity="0.85">
      <circle cx="180" cy="392" r="3"/><circle cx="388" cy="398" r="2.6"/><circle cx="660" cy="392" r="3"/><circle cx="790" cy="400" r="2.6"/>
    </g>
    <g fill="#8CCB66" opacity=".95">
      <circle cx="10" cy="498" r="34"/><circle cx="52" cy="514" r="28"/><circle cx="884" cy="504" r="36"/><circle cx="830" cy="522" r="30"/>
    </g>
  </svg>`;

  const S = {
    mode: 'order', theme: 'race', status: 'idle', // idle | countdown | running | spinning | done
    exclude: false, picked: [],
    personGame: 'drop',                 // 개인 뽑기 안의 3종 — wheel(기본 룰렛) | drop(정글 드롭) | udang(우당탕탕 달리기)
    prevGame: 'drop',                   // 우당탕탕 달리기에서 ‘← 원래 화면으로’ 돌아갈 게임
    personTheme: 'race', orderTheme: 'race',
    groups: null, racers: [], candidates: null, order: [], winner: null,
    token: 0, raf: 0, geo: null, liveKey: '', confettiRun: 0,
    parts: [], fxCtx: null, leaderIdx: -1, camD: 0, ppm: 1, boostLvl: 0, finView: false, raceT: 0,
    scenario: '', variant: '', lastWhooshT: -9, liveFlashUntil: 0, overtakeTimer: 0,
    wheel: { items: [], rotation: 0 }
  };
  let els = {};
  const students = () => [];
  const isRaceTheme = (t) => t === 'race' || t === 'car';
  const themeKind = () => (S.theme === 'car' ? 'car' : 'animal');
  const charOf = (id) => SPRITES.byId[id] || SPRITES.animals[0];
  function pickChars(kind, n) {
    const list = shuffle((kind === 'car' ? SPRITES.cars : SPRITES.animals).slice());
    return list.slice(0, n).map((c) => c.id);
  }
  function badgeText() {
    const n = S.groups ? S.groups.count : groups.count;
    if (S.theme === 'car') return `🏎️ 모둠 순서 · ${n}개 모둠 · 레이싱`;
    return `🐾 모둠 순서 · ${n}개 모둠 · 동물 달리기`;
  }
  function goLabel() {
    return S.status === 'running' || S.status === 'countdown' ? '🏁 달리는 중…' : '🏁 출발!';
  }
  function updateButtons() {
    if (!els.go) return;
    els.go.textContent = goLabel();
    els.go.disabled = S.status !== 'idle';
    els.again.disabled = S.status !== 'done';
    els.again.textContent = S.status === 'done' ? '🔄 다시 하기' : '🔄 다시 뽑기';
  }

  function setSay(txt) { els.say.textContent = txt; }
  function setRanks(html) { els.ranks.innerHTML = html; }
  function rankChip(rank, label, cls) { return `<span class="rk-chip ${cls || ''}"><b>${rank}위</b>${esc(label)}</span>`; }

  /* ═════════ 달리기 (정면 · 위→아래 세로 레인) ═════════ */
  function buildRacers() {
    S.groups = guestGroups();
    const kind = themeKind();
    const base = { p: 0, prevP: 0, T: 0, profile: null, finished: false, finishPos: 0, el: null, lastDust: 0, sprH: 0, sprW: 0, cx: 0, feetY: 0, d: 0, coast: 0, coastMax: 0 };
    S.candidates = null;
    const count = S.groups.count;
    const chars = pickChars(kind, count);
    S.racers = [];
    for (let i = 0; i < count; i++) {
      const grp = S.groups.list[i] || { name: `${i + 1}모둠` }; const ch = charOf(chars[i]);
      S.racers.push(Object.assign({}, base, { gIdx: i, num: i + 1, name: grp.name, tag: grp.name, charId: ch.id, chName: ch.name, tc: ch.tc, tt: ch.tt }));
    }
  }

  function renderLanes() {
    if (!els.runners) return;
    els.runners.innerHTML = S.racers.map((r, i) => {
      const ch = charOf(r.charId);
      const tagTxt = r.tag;
      return `<div class="runner" data-g="${i}" style="--tc:${ch.tc};--tt:${ch.tt};--anim:.2s;z-index:${2 + i}">
        <div class="runner-inner">
          <div class="runner-tag" style="--tc:${ch.tc}">
            <span class="rt-crown">👑</span>
            <span class="rt-balloon">${r.num}</span>
            <span class="rt-txt">${esc(tagTxt)}</span>
          </div>
          <div class="runner-shadow"></div>
          <div class="runner-bounce">
            <div class="runner-lean">
              <div class="speedlines"><i></i><i></i><i></i></div>
              <div class="boost-fx"><i></i><i></i><i></i></div>
              <div class="sprite"><img src="${ch.img}" alt="${esc(ch.name)}" draggable="false"></div>
            </div>
          </div>
          <div class="runner-badge" aria-hidden="true"></div>
          <div class="runner-pop" aria-hidden="true"><span>⚡ 대역전!</span></div>
        </div>
      </div>`;
    }).join('');
    S.racers.forEach((r, i) => { r.el = els.runners.querySelector(`.runner[data-g="${i}"]`); });
  }

  function positionFrame() {
    if (!els.raceArena || !els.arenaTop) return;
    const ar = els.raceArena.getBoundingClientRect();
    const tb = els.arenaTop.getBoundingClientRect();
    const k = (window.__tvK || 1);
    let y = Math.max(0, (tb.bottom - ar.top) / k - els.raceArena.clientTop) + 6;
    els.track.style.top = Math.round(y) + 'px';
  }

  /* ───────── 100m 월드(배경 트랙) + 거리 표식 + 스크롤 카메라 ───────── */
  /* ───────── 100m 월드(배경 트랙) + 거리 표식 + 스크롤 카메라 ───────── */
  function worldHtml(g) {
    const { ppm, dMin } = g;
    const y = (d) => ((d - dMin) * ppm).toFixed(1);
    const isCar = S.theme === 'car';
    let h = `<div class="pk-wverge l"></div><div class="pk-wverge r"></div>`;
    /* 5m마다 가로 점선(10m마다 굵게) — 카메라와 함께 위로 흘러간다 */
    for (let d = DASH_EVERY; d < RACE_M; d += DASH_EVERY) {
      h += `<div class="pk-wline${d % 10 === 0 ? ' major' : ''}" style="top:${y(d)}px"></div>`;
    }
    /* 출발선 */
    h += `<div class="pk-wsline" style="top:${y(0)}px"></div>`;
    /* 체커기 결승선 — 입체 광택 체커 리본 + 양옆 체커 깃발 */
    const fh = Math.round(clamp(ppm * 2.3, 28, 64));
    const finTop = ((RACE_M - dMin) * ppm - fh / 2).toFixed(1);
    h += `<div class="pk-wfflag l" style="top:${finTop}px"></div><div class="pk-wfflag r" style="top:${finTop}px"></div>`;
    h += `<div class="pk-wfinish" style="top:${finTop}px;height:${fh}px"><i class="pk-wribbon"></i><i class="pk-wfinline"></i></div>`;
    /* 양옆 풍경 — 월드와 함께 위로 흐른다 (일러스트 스프라이트) */
    const deco = (cls, side, d, extra) => `<i class="pk-wdeco ${cls} ${side}" style="top:${y(d)}px${extra || ''}"></i>`;
    if (isCar) {
      const cols = ['#F26D5B', '#F6B23E', '#4F95E8', '#5FB86A', '#E87BA4', '#8B5CD6'];
      [4, 20, 35, 49, 63, 77, 90].forEach((d, i) => { h += deco('banner', i % 2 ? 'r' : 'l', d); });
      [11, 27, 44, 61, 78, 95].forEach((d, i) => { h += deco('tire', i % 2 ? 'l' : 'r', d); });
      [7, 14, 24, 32, 41, 52, 59, 68, 74, 83, 88, 97, 2, -5, -9].forEach((d, i) => { h += deco('cone', i % 2 ? 'r' : 'l', d); });
      [17, 40, 58, 71, 86, 93, -2].forEach((d, i) => { h += deco('flag', i % 2 ? 'r' : 'l', d, `;--c:${cols[i % cols.length]}`); });
    } else {
      [6, 27, 48, 69, 90].forEach((d, i) => { h += deco('tree', i % 2 ? 'r' : 'l', d); });
      [2, 15, 28, 41, 54, 67, 80, 93].forEach((d, i) => { h += deco('bush', i % 2 ? 'r' : 'l', d); });
      [4, 10, 16, 22, 28, 34, 40, 46, 52, 58, 64, 70, 76, 82, 88, 94, 99].forEach((d, i) => { h += deco('flowers', i % 2 ? 'l' : 'r', d); });
      [9, 25, 41, 57, 73, 89].forEach((d, i) => { h += deco('bunting', i % 2 ? 'r' : 'l', d); });
    }
    return h;
  }

  function rulerHtml(g) {
    const y = (d) => ((d - g.dMin) * g.ppm).toFixed(1);
    let r = '';
    for (let d = 0; d <= RACE_M; d += DASH_EVERY) r += `<i class="pk-rtick${d % 10 === 0 ? ' major' : ''}" style="top:${y(d)}px"></i>`;
    r += `<div class="pk-rstart" style="top:${y(0)}px">출발</div>`;
    for (let d = 10; d < RACE_M; d += 10) r += `<div class="pk-rmark" style="top:${y(d)}px">${d}m</div>`;
    r += `<div class="pk-rmark fin" style="top:${y(RACE_M)}px">100m</div>`;
    return r;
  }

  function buildWorld() {
    const g = S.geo; if (!g || !els.world || !els.rulerWorld) return;
    const h = ((g.dMax - g.dMin) * g.ppm).toFixed(1) + 'px';
    els.world.style.height = h; els.world.innerHTML = worldHtml(g);
    els.rulerWorld.style.height = h; els.rulerWorld.innerHTML = rulerHtml(g);
  }

  /* 월드 거리(m) → 레인 화면 y(px) */
  function screenY(d) { return (d - S.camD) * S.geo.ppm; }
  function syncWorld() {
    const g = S.geo; if (!g || !els.world) return;
    const ty = (-(S.camD - g.dMin) * g.ppm).toFixed(2) + 'px';
    els.world.style.transform = `translate3d(0, ${ty}, 0)`;
    els.rulerWorld.style.transform = `translate3d(0, ${ty}, 0)`;
  }
  function placeRunner(r, feetY) {
    r.feetY = feetY;
    if (!r.el) return;
    r.el.style.transform = `translate3d(${r.cx.toFixed(1)}px, ${feetY.toFixed(1)}px, 0)`;
  }

  function layoutRace() {
    if (!isRaceTheme(S.theme)) return;
    positionFrame();
    const tw = els.track.clientWidth, th = els.track.clientHeight;
    if (tw < 40 || th < 40) return;
    const n = S.racers.length;
    if (!n) { els.world.innerHTML = ''; els.rulerWorld.innerHTML = ''; return; }
    const rulerW = clamp(Math.round(tw * 0.062), 34, 46);
    const vergeW = clamp(Math.round(tw * 0.058), 18, 78);
    const lanesW = tw - rulerW, lanesH = th;
    els.track.classList.toggle('car', S.theme === 'car');
    els.track.style.setProperty('--rw', rulerW + 'px');
    els.lanes.style.setProperty('--vw', vergeW + 'px');
    const innerW = Math.max(60, lanesW - vergeW * 2);
    const laneW = innerW / n;
    els.lanes.style.setProperty('--lw', laneW.toFixed(2) + 'px');
    const fs = clamp(laneW * 0.15, 8.5, 13.5);
    els.runners.style.setProperty('--tag-fs', fs.toFixed(1) + 'px');
    els.runners.style.setProperty('--tag-max', Math.max(20, laneW - 6).toFixed(1) + 'px');
    els.runners.style.setProperty('--lw', laneW.toFixed(2) + 'px');
    els.runners.classList.toggle('tight', laneW < 58);
    els.runners.classList.toggle('grp', S.mode !== 'person');
    const maxH = Math.min(lanesH * 0.21, 160);
    /* v2.3.1 — 자동차 8대는 차체 가로폭 기준 공통 배율(폭 ≈ 레인 68% · 높이는 maxH 안). 동물은 기존처럼 레인 너비 기준 */
    const carQ = Math.min((laneW * 0.68) / CAR_BODY, maxH / CAR_TALL);
    let maxSprH = 0;
    S.racers.forEach((r) => {
      const ch = charOf(r.charId);
      const fromLane = ch.kind === 'car' ? carQ * ch.hpx : (laneW * 0.76) / ch.ar;
      r.sprH = Math.max(18, Math.min(fromLane, maxH));
      r.sprW = r.sprH * ch.ar;
      maxSprH = Math.max(maxSprH, r.sprH);
    });
    const tagH = fs * 1.95 + 8;
    els.runners.style.setProperty('--tag-h', tagH.toFixed(1) + 'px');
    const startY = Math.max(maxSprH + tagH + 16, lanesH * 0.32);
    const ppm = lanesH / CAM_WIN;                      // 1m = 몇 px
    const camD0 = -(startY / ppm);                     // 출발선(0m)이 startY에 오는 카메라 위치
    const camFin = RACE_M - (lanesH * FIN_Y) / ppm;    // 결승선(100m)이 82% 높이에 오는 카메라 위치
    const vb = Math.max(8, Math.round(ppm * 1.6));     // 연석/잔디 블록 높이(px)
    els.lanes.style.setProperty('--vb', vb + 'px');
    S.geo = {
      w: lanesW, h: lanesH, innerW, laneW, vergeW, rulerW, startY, ppm, win: CAM_WIN, dMin: WORLD_DMIN, dMax: WORLD_DMAX,
      camD0, camFin, finY: lanesH * FIN_Y, finishM: RACE_M, tr: { env: S.theme === 'car' ? 'asphalt' : 'clay', kind: themeKind() }
    };
    S.ppm = ppm;
    if (S.status === 'running') S.camD = clamp(S.camD, camD0, camFin);
    else S.camD = S.status === 'done' ? camFin : camD0;
    if (S.status !== 'running') { S.finView = false; S.boostLvl = 0; els.track.classList.remove('fin-view'); if (els.speedFx) els.speedFx.style.opacity = '0'; }
    buildWorld();
    S.racers.forEach((r, i) => {
      r.cx = vergeW + laneW * (i + 0.5);
      if (r.el) {
        r.el.style.setProperty('--spr-h', r.sprH.toFixed(1) + 'px');
        r.el.style.setProperty('--w', r.sprW.toFixed(1) + 'px');
      }
    });
    syncWorld();
    S.racers.forEach((r) => placeRunner(r, screenY(r.d)));
    const cv = els.raceFx; const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(1, Math.round(lanesW * dpr)); cv.height = Math.max(1, Math.round(lanesH * dpr));
    S.fxCtx = cv.getContext('2d'); S.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function renderRaceIdleUI() {
    els.liveTxt.textContent = '출발을 기다리는 중!';
    setSay('📣 모둠 수를 고르고 🏁 출발! 을 눌러요!');
    setRanks(`<span class="rk-empty">${S.racers.length}개 모둠이 출발선에 섰어요 · 풍선 번호 = 모둠 번호</span>`);
  }

  function applyThemeView() {
    if (!els.raceArena) return;
    buildRacers(); renderLanes();
    els.arenaBadge.textContent = badgeText();   /* v2.2 — 새 모둠 수(S.groups)로 라커를 만든 뒤 배지 갱신 */
    els.live.hidden = false;
    els.raceArena.classList.toggle('car', S.theme === 'car');
    layoutRace();
    renderRaceIdleUI();
    updateButtons();
  }

  /* ───────── 카운트다운 & 레이스 ───────── */
  function showCount(txt, go) {
    els.countdown.hidden = false;
    els.countdown.innerHTML = '';
    const sp = document.createElement('span');
    if (go) sp.className = 'go';
    sp.textContent = txt;
    els.countdown.appendChild(sp);
  }
  function hideCount() { els.countdown.hidden = true; els.countdown.innerHTML = ''; }
  /* __DRAMA_BEGIN__ */
  var RACE_DRAMA = (function () {
    const SCN = { A: 0.35, B: 0.35, C: 0.30 };

    let forcedScenario = null;
    function pickScenario(r) {
      if (typeof FORCE_SCN !== 'undefined' && FORCE_SCN) return FORCE_SCN;
      if (forcedScenario) return forcedScenario;
      if (r < SCN.A) return 'A';
      if (r < SCN.A + SCN.B) return 'B';
      return 'C';
    }

    /* Catmull-Rom(일반화 Hermite) 보간 — 부드러운 C1 곡선 */
    function interpCurve(pts, t) {
      const n = pts.length;
      if (t <= pts[0][0]) return pts[0][1];
      if (t >= pts[n - 1][0]) return pts[n - 1][1];
      let i = 0;
      while (i < n - 2 && t > pts[i + 1][0]) i++;
      const p0 = pts[i], p1 = pts[i + 1];
      const pPrev = i > 0 ? pts[i - 1] : null, pNext = i + 2 < n ? pts[i + 2] : null;
      const dt = p1[0] - p0[0];
      const m0 = pPrev ? (p1[1] - pPrev[1]) / (p1[0] - pPrev[0]) : (p1[1] - p0[1]) / dt;
      const m1 = pNext ? (pNext[1] - p0[1]) / (pNext[0] - p0[0]) : (p1[1] - p0[1]) / dt;
      const s = (t - p0[0]) / dt, s2 = s * s, s3 = s2 * s;
      const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
      return h00 * p0[1] + h10 * dt * m0 + h01 * p1[1] + h11 * dt * m1;
    }

    /* 공용 전진 곡선 F(t): 스타트 대시 → 중반 완급 → 막판 가속 (6.9초에 100m) */
    const VF_KEYS = [[0, 16.2], [0.5, 15.5], [1.0, 14.9], [1.8, 14.5], [2.6, 14.5], [3.4, 14.3], [4.2, 14.4], [5.0, 14.9], [5.6, 15.3], [6.2, 15.6], [6.9, 15.4], [7.5, 15.0], [8.6, 14.8], [9.0, 14.8]];
    const F_TBL_DT = 0.01, F_TBL = [0];
    (function () {
      for (let i = 1; i * F_TBL_DT <= 9.0001; i++) F_TBL.push(F_TBL[i - 1] + interpCurve(VF_KEYS, (i - 0.5) * F_TBL_DT) * F_TBL_DT);
      const ref = F_TBL[Math.round(6.9 / F_TBL_DT)];
      const k = 100 / ref;
      for (let i = 0; i < F_TBL.length; i++) F_TBL[i] *= k;
    })();
    function FAt(t) {
      if (t <= 0) return 0;
      const x = t / F_TBL_DT, i = Math.floor(x);
      if (i >= F_TBL.length - 1) return F_TBL[F_TBL.length - 1] + (t - (F_TBL.length - 1) * F_TBL_DT) * 14.8;
      return F_TBL[i] + (F_TBL[i + 1] - F_TBL[i]) * (x - i);
    }

    /* ───── 시나리오별 '선두와의 간격(m)' 곡선 [t, gap] — gap=0 이면 선두, 두 곡선이 교차하는 순간이 역전! ───── */
    const GAPS = {
      /* A. 🔥 대역전 드라마형 — 초반 2~3명 혼전, 중반 대혼전, 막판 다크호스 대역전 + 반전의 반전 */
      A: {
        W:  [[0,0.2],[0.4,1.0],[0.9,1.8],[1.5,2.5],[2.2,3.2],[3.0,3.6],[3.8,3.9],[4.6,4.0],[5.05,3.95],[5.35,3.35],[5.6,2.55],[5.85,1.6],[6.0,1.0],[6.1,0.25],[6.2,0.0],[6.34,0.0],[6.44,0.22],[6.52,0.4],[6.6,0.26],[6.68,0.04],[6.76,0.0],[6.94,0.0],[7.25,0.3],[8.6,0.4]],
        R2: [[0,0.7],[0.4,1.3],[0.9,1.7],[1.5,1.85],[2.0,1.5],[2.3,0.9],[2.45,0.22],[2.6,0.0],[2.95,0.0],[3.15,0.1],[3.25,0.3],[3.5,0.5],[3.75,0.62],[3.95,0.3],[4.1,0.0],[4.45,0.0],[4.62,0.2],[4.72,0.36],[4.95,0.45],[5.15,0.2],[5.3,0.0],[5.8,0.0],[6.0,0.06],[6.1,0.25],[6.26,0.42],[6.4,0.34],[6.46,0.06],[6.52,0.0],[6.6,0.0],[6.66,0.18],[6.72,0.34],[6.9,0.55],[7.0,0.62],[8.6,0.9]],
        R3: [[0,0.35],[0.4,0.6],[0.8,0.72],[1.0,0.62],[1.1,0.25],[1.25,0.0],[1.55,0.0],[1.72,0.2],[1.9,0.75],[2.3,1.15],[2.75,1.1],[3.05,0.75],[3.3,0.26],[3.45,0.0],[3.75,0.0],[3.93,0.3],[4.2,0.62],[4.5,0.82],[4.68,0.4],[4.78,0.04],[4.95,0.0],[5.08,0.16],[5.2,0.32],[5.45,0.58],[5.75,0.68],[6.05,0.5],[6.4,0.38],[6.75,0.5],[7.0,0.68],[7.3,1.0],[8.6,1.4]],
        P:  [[0,0.0],[0.3,0.0],[0.7,0.0],[0.95,0.08],[1.06,0.34],[1.3,0.68],[1.55,0.72],[1.72,0.42],[1.8,0.04],[1.95,0.0],[2.3,0.0],[2.45,0.2],[2.7,0.62],[3.1,1.15],[3.6,1.75],[4.2,2.3],[5.0,2.7],[5.8,2.9],[6.8,3.0],[7.35,3.1],[8.6,3.4]]
      },
      /* B. ⚡ 엎치락뒤치락 접전형 — 선두가 4~6회 바뀌고 결승선에서 초박빙 포토 피니시 */
      B: {
        W:  [[0,0.7],[0.4,0.95],[0.8,1.05],[1.2,1.1],[1.6,0.95],[1.95,0.62],[2.15,0.3],[2.25,0.06],[2.35,0.0],[2.9,0.0],[3.02,0.15],[3.12,0.32],[3.45,0.42],[3.8,0.36],[4.0,0.16],[4.1,0.02],[4.2,0.0],[4.85,0.0],[4.98,0.14],[5.08,0.28],[5.4,0.34],[5.9,0.36],[6.2,0.42],[6.36,0.3],[6.46,0.1],[6.55,0.0],[6.72,0.0],[6.95,0.0],[8.6,0.0]],
        R2: [[0,0.75],[0.4,1.0],[0.8,1.1],[1.2,1.0],[1.8,0.85],[2.3,0.72],[2.8,0.5],[3.0,0.24],[3.1,0.06],[3.2,0.0],[3.8,0.0],[3.98,0.16],[4.08,0.3],[4.4,0.36],[4.85,0.3],[4.98,0.12],[5.1,0.0],[5.5,0.0],[6.0,0.0],[6.3,0.08],[6.42,0.26],[6.55,0.42],[6.9,0.55],[7.05,0.6],[8.6,0.95]],
        R3: [[0,0.5],[0.4,0.62],[0.8,0.58],[1.0,0.32],[1.08,0.06],[1.2,0.0],[1.7,0.0],[2.1,0.25],[2.3,0.5],[2.8,0.62],[3.3,0.55],[3.9,0.42],[4.5,0.38],[5.0,0.42],[5.5,0.5],[6.0,0.58],[6.4,0.62],[6.9,0.72],[7.25,0.95],[8.6,1.4]],
        P:  [[0,0.0],[0.4,0.0],[0.8,0.0],[1.0,0.05],[1.1,0.3],[1.4,0.65],[1.8,0.9],[2.2,1.05],[2.8,1.3],[3.5,1.8],[4.2,2.3],[5.0,2.6],[6.0,2.85],[6.9,3.0],[7.6,3.1],[8.6,3.3]]
      },
      /* C. 👑 초반 1등 → 중반 엎치락뒤치락 → 막판 역전 우승 — 초반 치고 나간 1위가 독주하지 않고
         중반(25~80% 구간)에 두 번(라이벌 2명에게) 1위를 내줬다가 막판에 다시 1등을 되찾아 골인한다. */
      C: {
        W:  [[0,0.0],[1.45,0.0],[1.62,0.16],[1.8,0.34],[2.35,0.36],[2.55,0.2],[2.75,0.0],[3.8,0.0],[3.98,0.16],[4.15,0.3],[4.85,0.32],[5.05,0.16],[5.25,0.0],[6.4,0.0],[6.9,0.0],[7.3,0.0],[8.6,0.0]],
        R2: [[0,0.55],[0.6,0.52],[1.1,0.4],[1.4,0.16],[1.6,0.03],[1.75,0.0],[2.35,0.0],[2.55,0.14],[2.75,0.3],[3.6,0.32],[3.8,0.3],[4.0,0.34],[4.25,0.42],[4.9,0.44],[5.1,0.42],[5.3,0.5],[5.9,0.52],[6.5,0.55],[6.9,0.55],[7.3,0.56],[8.6,0.85]],
        R3: [[0,0.45],[0.5,0.5],[1.2,0.5],[2.0,0.45],[2.8,0.4],[3.5,0.42],[3.8,0.24],[4.0,0.0],[4.85,0.0],[5.05,0.12],[5.25,0.22],[6.0,0.24],[6.5,0.3],[7.05,0.45],[7.5,0.65],[8.6,1.1]],
        P:  [[0,0.55],[0.4,0.6],[0.9,0.7],[1.4,0.9],[2.1,1.3],[2.9,1.75],[3.8,2.05],[4.8,2.3],[5.8,2.45],[6.8,2.55],[7.5,2.8],[8.6,3.1]]
      }
    };
    /* B 변형 4회용 (W가 4.05초 이후 선두 유지, R2가 바짝 추격) */
    GAPS.B4 = {
      W: GAPS.B.W.slice(0, 16).concat([[4.85,0.0],[4.98,0.0],[5.08,0.0],[5.4,0.0],[5.9,0.0],[6.2,0.0],[6.4,0.0],[6.6,0.0],[6.9,0.0],[8.6,0.0]]),
      R2: [[0,0.75],[0.4,1.0],[0.8,1.1],[1.2,1.0],[1.8,0.85],[2.3,0.72],[2.8,0.5],[3.0,0.24],[3.1,0.06],[3.2,0.0],[3.8,0.0],[3.98,0.16],[4.08,0.3],[4.4,0.36],[4.85,0.36],[4.98,0.38],[5.1,0.36],[5.5,0.36],[6.0,0.42],[6.3,0.5],[6.42,0.5],[6.55,0.5],[6.9,0.5],[7.05,0.52],[8.6,0.85]],
      R3: GAPS.B.R3, P: GAPS.B.P
    };
    /* B 변형 5회용 (P가 선두 없이 뒤에서 시작) */
    GAPS.B5 = {
      W: GAPS.B.W, R2: GAPS.B.R2,
      R3: [[0,0.05],[0.25,0.18],[0.5,0.4],[0.8,0.55],[1.0,0.32],[1.08,0.06],[1.2,0.0],[1.7,0.0],[2.1,0.25],[2.3,0.5],[2.8,0.62],[3.3,0.55],[3.9,0.42],[4.5,0.38],[5.0,0.42],[5.5,0.5],[6.0,0.58],[6.4,0.62],[6.9,0.72],[7.25,0.95],[8.6,1.4]],
      P: [[0,0.82],[0.4,0.88],[0.8,0.98],[1.0,0.9],[1.2,0.82],[1.5,0.86],[1.8,0.92],[2.2,1.05],[2.8,1.3],[3.5,1.8],[4.2,2.3],[5.0,2.6],[6.0,2.85],[6.9,3.0],[7.6,3.1],[8.6,3.3]]
    };
    /* C: 초반 스타터가 잠깐(0.6초) 앞서다가 우승자에게 자리를 내주고, 그 뒤로도 두 번 더 엎치락뒤치락하는 변형 */
    GAPS.C1 = {
      W:  [[0,0.42],[0.3,0.4],[0.55,0.24],[0.75,0.08],[0.9,0.0],[2.05,0.0],[2.25,0.16],[2.45,0.32],[3.0,0.34],[3.2,0.18],[3.4,0.0],[4.25,0.0],[4.45,0.14],[4.65,0.28],[5.25,0.3],[5.45,0.14],[5.65,0.0],[6.4,0.0],[6.9,0.0],[7.3,0.0],[8.6,0.0]],
      R2: [[0,0.5],[0.6,0.52],[1.2,0.44],[1.75,0.2],[2.0,0.04],[2.15,0.0],[2.9,0.0],[3.1,0.14],[3.3,0.3],[4.0,0.32],[4.25,0.3],[4.45,0.34],[4.7,0.42],[5.3,0.44],[5.5,0.42],[5.7,0.5],[6.3,0.52],[6.9,0.55],[7.3,0.56],[8.6,0.85]],
      R3: [[0,0.36],[0.4,0.44],[1.0,0.5],[1.7,0.46],[2.3,0.4],[3.0,0.42],[3.6,0.44],[4.1,0.3],[4.3,0.12],[4.5,0.0],[5.2,0.0],[5.4,0.12],[5.6,0.22],[6.2,0.24],[6.5,0.3],[7.05,0.45],[7.5,0.65],[8.6,1.1]],
      P:  [[0,0.0],[0.35,0.0],[0.6,0.08],[0.85,0.3],[1.1,0.62],[1.5,1.0],[2.1,1.45],[2.9,1.85],[3.8,2.15],[4.8,2.4],[5.8,2.5],[6.8,2.6],[7.5,2.8],[8.6,3.1]]
    };

    function fillerGap(fi, rnd) {
      const start = 1.25 + fi * 0.55 + rnd(-0.12, 0.12);
      const wob = () => rnd(-0.25, 0.25);
      return [[0, start * 0.5],[0.5, start * 0.8],[1.2, start + wob()],[2.0, start + 0.35 + wob()],[3.0, start + 0.7 + wob()],[4.0, start + 1.0 + wob()],[5.0, start + 1.25 + wob()],[6.0, start + 1.5 + wob()],[7.0, start + 1.75 + wob()],[8.0, start + 2.0 + wob()],[8.6, start + 2.1]];
    }

    const EVENTS = {
      A: {
        W:  [{ a: 5.05, b: 8.6, kind: 'sprint' }],
        R2: [{ a: 2.14, b: 2.98, kind: 'chase' }, { a: 5.02, b: 5.5, kind: 'chase' }, { a: 6.14, b: 6.72, kind: 'sprint' }],
        R3: [{ a: 0.86, b: 1.5, kind: 'start' }, { a: 1.72, b: 2.02, kind: 'stumble' }, { a: 2.7, b: 3.45, kind: 'chase' }, { a: 3.9, b: 4.48, kind: 'hide' }, { a: 4.58, b: 4.95, kind: 'chase' }, { a: 5.58, b: 7.35, kind: 'sprint' }],
        P:  [{ a: 0, b: 0.82, kind: 'start' }, { a: 1.02, b: 1.32, kind: 'stumble' }]
      },
      B: {
        W:  [{ a: 2.12, b: 2.95, kind: 'chase' }, { a: 4.02, b: 4.82, kind: 'chase' }, { a: 6.34, b: 7.2, kind: 'sprint' }],
        R2: [{ a: 2.98, b: 3.8, kind: 'chase' }, { a: 4.94, b: 5.7, kind: 'chase' }, { a: 6.38, b: 7.25, kind: 'sprint' }],
        R3: [{ a: 1.02, b: 1.78, kind: 'start' }, { a: 2.72, b: 3.3, kind: 'hide' }, { a: 5.9, b: 7.25, kind: 'sprint' }],
        P:  [{ a: 0, b: 0.75, kind: 'start' }, { a: 1.02, b: 1.38, kind: 'stumble' }]
      },
      B5: {
        W:  [{ a: 2.12, b: 2.95, kind: 'chase' }, { a: 4.02, b: 4.82, kind: 'chase' }, { a: 6.34, b: 7.2, kind: 'sprint' }],
        R2: [{ a: 2.98, b: 3.8, kind: 'chase' }, { a: 4.94, b: 5.7, kind: 'chase' }, { a: 6.38, b: 7.25, kind: 'sprint' }],
        R3: [{ a: 0, b: 1.78, kind: 'start' }, { a: 2.72, b: 3.3, kind: 'hide' }, { a: 5.9, b: 7.25, kind: 'sprint' }],
        P:  [{ a: 1.02, b: 1.38, kind: 'stumble' }]
      },
      B4: {
        W:  [{ a: 2.12, b: 2.95, kind: 'chase' }, { a: 4.02, b: 4.82, kind: 'chase' }, { a: 5.9, b: 7.2, kind: 'sprint' }],
        R2: [{ a: 2.98, b: 3.8, kind: 'chase' }, { a: 4.94, b: 5.7, kind: 'chase' }, { a: 6.0, b: 7.25, kind: 'sprint' }],
        R3: [{ a: 1.02, b: 1.78, kind: 'start' }, { a: 2.72, b: 3.3, kind: 'hide' }, { a: 5.9, b: 7.25, kind: 'sprint' }],
        P:  [{ a: 0, b: 0.75, kind: 'start' }, { a: 1.02, b: 1.38, kind: 'stumble' }]
      },
      C: {
        W:  [{ a: 0, b: 0.85, kind: 'start' }, { a: 2.45, b: 2.85, kind: 'chase' }, { a: 4.85, b: 5.3, kind: 'chase' }, { a: 6.2, b: 7.4, kind: 'sprint' }],
        R2: [{ a: 0.9, b: 1.6, kind: 'chase' }, { a: 3.6, b: 4.1, kind: 'chase' }, { a: 6.15, b: 7.4, kind: 'sprint' }],
        R3: [{ a: 3.35, b: 4.05, kind: 'chase' }, { a: 5.5, b: 7.4, kind: 'sprint' }],
        P:  [{ a: 0, b: 0.5, kind: 'start' }]
      },
      C1: {
        W:  [{ a: 0.55, b: 1.25, kind: 'chase' }, { a: 2.05, b: 2.45, kind: 'chase' }, { a: 4.25, b: 4.7, kind: 'chase' }, { a: 6.2, b: 7.4, kind: 'sprint' }],
        R2: [{ a: 1.6, b: 2.15, kind: 'chase' }, { a: 3.95, b: 4.45, kind: 'chase' }, { a: 6.15, b: 7.4, kind: 'sprint' }],
        R3: [{ a: 3.9, b: 4.5, kind: 'chase' }, { a: 5.5, b: 7.4, kind: 'sprint' }],
        P:  [{ a: 0, b: 0.55, kind: 'start' }]
      }
    };

    /* 프로필: D(t) = k·(F(t) − gap(t)) — 100m에 먼저 닿는 순간이 결승 시각 T (자동 산출) */
    function buildProfile(gaps, ev, k) {
      const gAt = (t) => Math.max(0, interpCurve(gaps, t));
      const dAt = (t) => Math.max(0, k * (FAt(t) - gAt(t)));
      /* 0.002초 간격 표로 결승 시각 T와 p(t)를 구한다 */
      const DT = 0.002, MAXT = 8.6, tbl = [0];
      let T = MAXT;
      for (let i = 1; i * DT <= MAXT + 1e-9; i++) {
        const d = dAt(i * DT);
        const prev = tbl[i - 1];
        tbl.push(Math.max(prev, d));            // 단조 보장
        if (T === MAXT && d >= 100) T = i * DT;
      }
      const rawT = dAt(T);
      const pAt = (t) => {
        if (t <= 0) return 0; if (t >= T) return 1;
        const v = dAt(t) / 100;
        return v < 0 ? 0 : (v > 1 ? 1 : v);
      };
      const T_ = T;
      const stateAt = (t) => {
        let boost = false, sprint = false, stumble = false, badge = '', bcls = '';
        for (const e of ev) {
          if (t < e.a || t > e.b) continue;
          if (e.kind === 'start') { boost = true; if (!bcls || bcls === 'start') { badge = '⚡ 스타트 부스트'; bcls = 'start'; } }
          else if (e.kind === 'chase') { boost = true; if (!bcls || bcls === 'start' || bcls === 'chase') { badge = '🚀 추격 부스터!'; bcls = 'chase'; } }
          else if (e.kind === 'stumble') { stumble = true; if (bcls !== 'sprint') { badge = '💨 주춤!'; bcls = 'stumble'; } }
          else if (e.kind === 'hide') { stumble = true; if (bcls !== 'sprint') { badge = '💦 숨 고르기'; bcls = 'hide'; } }
          else if (e.kind === 'sprint') { sprint = true; badge = '🔥 막판 스퍼트!!'; bcls = 'sprint'; }
        }
        const h = 0.02;
        const t0 = Math.max(0, t - h), t1 = Math.min(T_, t + h);
        const slope = (pAt(t1) - pAt(t0)) / Math.max(0.001, t1 - t0);
        return { boost, sprint, stumble, badge, bcls, factor: Math.max(0.15, slope * T_) };
      };
      const events = ev.map((e) => ({ a: e.a, b: e.b, kind: e.kind }));
      return { T, gaps, events, pAt, stateAt };
    }

    /* 역할 순서(목표 순위) — W 1위, R2 2위, R3 3위, P 4위, F4.. 그 뒤 */
    const ROLE_ORDER = ['W', 'R2', 'R3', 'P', 'F4', 'F5', 'F6', 'F7'];

    function makeProfiles(n, rng) {
      const rnd = rng || Math.random;
      const rand = (a, b) => a + rnd() * (b - a);
      const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
      const scenario = pickScenario(rnd());
      let gset = GAPS[scenario], evset = EVENTS[scenario], variant = scenario;
      if (scenario === 'B') {
        const r = rnd();
        if (r < 0.5) { variant = 'B'; }
        else if (r < 0.8) { variant = 'B5'; gset = GAPS.B5; evset = EVENTS.B5; }
        else { variant = 'B4'; gset = GAPS.B4; evset = EVENTS.B4; }
      } else if (scenario === 'C') {
        const r = rnd();
        if (variant === 'C' && r < 0.5) { variant = 'C1'; gset = GAPS.C1; evset = EVENTS.C1; }
      }
      const roles = ROLE_ORDER.slice(0, n);
      const roleOf = shuffle(roles.slice());          // 레이서 idx → 역할 (완전 무작위)
      const jit = rand(-0.05, 0.05);                  // 역전 시각 지터
      const stretch = rand(0.985, 1.02);
      const k = rand(0.994, 1.013);                   // 전체 속도 지터 → 우승 기록 6.82~6.95초
      const tailF = { R2: rand(1.0, 1.95) };
      const g3extra = rand(0.62, 1.22);               // 2·3위 사이 간격(m) → 0.04~0.09초
      const profs = new Array(n);
      for (let ri = 0; ri < n; ri++) {
        const role = roleOf[ri];
        let gaps, ev;
        if (role[0] === 'F') {
          gaps = fillerGap(Number(role.slice(1)) - 4, rand);
          ev = [];
        } else {
          gaps = gset[role].map((p) => {
            const amp = p[1] <= 0.01 ? 0 : rand(-0.04, 0.04) * Math.min(1, p[1] / 0.5);
            const tt = p[0] === 0 ? 0 : Math.max(0.01, p[0] * stretch + (p[0] > 0.3 && p[0] < 8.4 ? jit : 0));
            let g = Math.max(0, p[1] + amp);
            if (tailF[role] && p[0] >= 6.5 && g > 0.02) g *= tailF[role];
            return [tt, g];
          });
          if (role === 'R3') {
            /* 3위는 2위보다 결승선에서 g3extra만큼 더 뒤에 → 2·3위 차이 0.04~0.09초 */
            const g2 = Math.max(0, interpCurve(gset.R2, 6.88)) * tailF.R2;
            const g3 = Math.max(0, interpCurve(gaps, 6.88));
            const delta = Math.max(0.05, g2 + g3extra - g3);
            gaps = gaps.map((p) => p[0] >= 6.35 ? [p[0], p[1] + delta * (p[0] >= 6.8 ? 1 : (p[0] - 6.35) / 0.45)] : p);
          }
          ev = (evset[role] || []).map((e) => ({ a: e.a + jit * 0.6, b: e.b + jit * 0.6, kind: e.kind }));
        }
        profs[ri] = buildProfile(gaps, ev, k);
        profs[ri].role = role; profs[ri].scenario = scenario; profs[ri].variant = variant;
      }
      return { scenario, variant, profiles: profs, roles: roleOf };
    }
    return { makeProfiles, buildProfile, pickScenario, GAPS, EVENTS, interpCurve, FAt };
  })();
  /* __DRAMA_END__ */

  /* 선택된 시나리오의 프로파일 배열 (역할 랜덤 배정) */
  function makeProfiles(n) {
    const out = RACE_DRAMA.makeProfiles(n);
    S.scenario = out.scenario; S.variant = out.variant; S.roles = out.roles;
    return out.profiles;
  }
  async function startRace() {
    if (S.status !== 'idle') return;
    unlockAudio();
    hideResult(); hideResultW(); clearConfetti();
    layoutRace();
    S.status = 'countdown'; updateButtons();
    const token = ++S.token;
    els.liveTxt.textContent = '선수 준비! 곧 출발합니다!';
    setSay('📣 선수 준비! 곧 출발합니다!');
    const steps = [['3', 640], ['2', 640], ['1', 640], ['출발!', 440]];
    for (const [txt, dur] of steps) {
      if (token !== S.token) return;
      showCount(txt, txt === '출발!');
      if (txt === '출발!') raceGoGun(); else raceCountBeep();
      await sleep(dur);
    }
    if (token !== S.token) return;
    hideCount();
    /* 🏁 출발과 동시에 테마 전용 BGM — 동물 달리기(운동회 질주) / 레이싱(F1 서킷) */
    try { if (S.theme === 'car') startRaceBgm('car'); else startRaceBgm('animal'); } catch (e) {}
    runRace(token);
  }

  function onFirstFinish(r) {
    S.winner = r;
    if (r.el) r.el.classList.add('win');
    confetti(els.fx, 170);
    try { stopRaceBgm(); } catch (e) {}
    raceBrassFanfare();
    els.liveTxt.textContent = `1위 ${r.tag}!`;
    setSay(S.mode === 'person' ? `🎉 ${r.tag} 학생이 1등! 오늘의 발표자예요!` : `🎉 ${r.tag}${josa(r.tag, '이/가')} 1등! 오늘의 발표 모둠이에요!`);
  }

  /* ── 캔버스 입자(흙먼지·타이어 연기·불꽃 파편) ── */
  function resetFx() {
    S.parts = [];
    S.leaderIdx = -1;
    if (S.fxCtx && S.geo) S.fxCtx.clearRect(0, 0, S.geo.w, S.geo.h);
  }
  function emitDust(r, env, speed) {
    const cols = env === 'asphalt' ? ['#F4F6F9', '#E2E7EE', '#CFD6DF'] : ['#FFF1D8', '#F7DFBB', '#EFC999'];
    for (let k = 0; k < 2; k++) {
      S.parts.push({
        t: 'dust',
        x: r.cx + rand(-r.sprW * 0.28, r.sprW * 0.28), y: r.feetY - rand(0, 5),
        vx: rand(-34, 34), vy: rand(-52, -16) - Math.min(50, speed * 0.04),
        r: rand(4, 8), gr: rand(20, 36), life: 0, max: rand(0.42, 0.72),
        col: cols[randInt(0, 2)], a: rand(0.5, 0.82)
      });
    }
  }
  function emitSparks(r) {
    for (let k = 0; k < 2; k++) {
      S.parts.push({
        t: 'spark',
        x: r.cx + rand(-r.sprW * 0.28, r.sprW * 0.28), y: r.feetY - r.sprH * rand(0.18, 0.55),
        vx: rand(-80, 80), vy: rand(-170, -60),
        r: rand(2, 4.2), gr: -3, life: 0, max: rand(0.25, 0.45),
        col: Math.random() < 0.5 ? '#FFE27A' : '#FFB040', a: 1
      });
    }
  }
  function drawFx(dt) {
    const c = S.fxCtx, g = S.geo; if (!c || !g) return;
    c.clearRect(0, 0, g.w, g.h);
    if (!S.parts.length) return;
    const alive = [];
    for (const p of S.parts) {
      p.life += dt;
      if (p.life >= p.max) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= (1 - 1.6 * dt); p.r = Math.max(0.5, p.r + p.gr * dt);
      const k = p.life / p.max;
      if (p.t === 'dust') {
        c.globalAlpha = p.a * (1 - k) * Math.min(1, k * 8 + 0.35);
        c.fillStyle = p.col;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill();
      } else {
        c.globalAlpha = (1 - k) * 0.95;
        c.fillStyle = p.col;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill();
      }
      alive.push(p);
    }
    c.globalAlpha = 1;
    S.parts = alive;
  }

  function flashOvertake(leader, now) {
    els.live.classList.remove('overtake');
    void els.live.offsetWidth;
    els.live.classList.add('overtake');
    els.liveTxt.textContent = `🔥 역전! ${leader.tag}${josa(leader.tag, '이/가')} 1위!`;
    S.liveFlashUntil = now + 1350;
    clearTimeout(S.overtakeTimer);
    S.overtakeTimer = setTimeout(() => { els.live.classList.remove('overtake'); }, 1350);
  }

  function runRace(token) {
    S.profiles = makeProfiles(S.racers.length);
    S.racers.forEach((r, i) => {
      r.profile = S.profiles[i]; r.T = r.profile.T; r.finished = false; r.finishPos = 0; r.p = 0; r.prevP = 0; r.lastDust = 0; r.d = 0; r.coast = 0; r.coastMax = 0;
      r.badgeKey = null; r.popUntil = 0;
      r.phase = rand(0, 3);
      if (!r.el) return;
      r.el.classList.add('running');
      r.el.classList.remove('finished', 'win', 'boosting', 'slow', 'fast', 'sprinting', 'leader', 'pop');
      const bn = r.el.querySelector('.runner-bounce'); if (bn) bn.style.transform = '';
      const ln = r.el.querySelector('.runner-lean'); if (ln) ln.style.transform = '';
      const bd = r.el.querySelector('.runner-badge'); if (bd) { bd.className = 'runner-badge'; bd.textContent = ''; }
    });
    S.status = 'running'; S.order = []; S.finishCount = 0; S.liveKey = ''; S.leaderIdx = -1; S.raceT = 0;
    S.lastWhooshT = -9; S.liveFlashUntil = 0; S.energyUp = false;
    const raceEndT = S.racers.reduce((m, r) => Math.max(m, r.T || 0), 0.1);
    els.live.classList.remove('overtake');
    clearTimeout(S.overtakeTimer);
    S.boostLvl = 0; S.finView = false; els.track.classList.remove('fin-view');
    resetFx(); updateButtons();
    const start = performance.now(); let last = start;
    const g0 = S.geo; if (!g0) return;
    S.camD = g0.camD0; syncWorld();
    const step = (now) => {
      if (token !== S.token) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
      const t = (now - start) / 1000; S.raceT = t;
      /* 막판 25% 결승 구간 진입 — BGM 템포·에너지 살짝 업! */
      if (!S.energyUp && t >= raceEndT * 0.75) { S.energyUp = true; try { raceBgmEnergy(true); } catch (e) {} }
      let allDone = true;
      const ranked = [];
      /* ① 각 선수의 월드 거리 d(m) = p × 100m (+ 완주 후 감속 구간) */
      S.racers.forEach((r, i) => {
        const pr = r.profile;
        const tt = Math.min(t, r.T);
        r.prevP = r.p;
        r.p = pr.pAt(tt);
        const st = pr.stateAt(tt);
        r.st = st;
        if (t < r.T) allDone = false;
        else if (!r.finished) {
          r.finished = true; r.finishPos = ++S.finishCount;
          r.coastMax = r.finishPos === 1 ? 2.4 : 1.8;
          if (r.el) {
            r.el.classList.remove('running', 'boosting', 'slow', 'fast', 'sprinting', 'pop');
            r.popUntil = 0;
            r.el.classList.add('finished');
            const bn0 = r.el.querySelector('.runner-bounce'); if (bn0) bn0.style.transform = '';
            const ln0 = r.el.querySelector('.runner-lean'); if (ln0) ln0.style.transform = '';
            const bd0 = r.el.querySelector('.runner-badge'); if (bd0) { bd0.className = 'runner-badge'; bd0.textContent = ''; }
            r.badgeKey = '';
          }
          S.order.push(r);
          if (r.finishPos === 1) onFirstFinish(r);
        }
        r.coast = r.finished ? r.coastMax * (1 - Math.exp(-(t - r.T) * 4.2)) : 0;
        r.d = r.p * RACE_M + r.coast;
        if (r.el) {
          if (r.popUntil && now > r.popUntil) { r.popUntil = 0; r.el.classList.remove('pop'); }
          if (!r.finished) {
            r.phase += dt * (5.2 + Math.min(7.5, st.factor * 4.6));
            const cyc = r.phase;
            const bounceAmp = 2.3 + Math.min(8.5, st.factor * 4);
            r.lift = Math.abs(Math.sin(cyc)) * bounceAmp;
            const sq = Math.sin(cyc * 2) * Math.min(1.3, st.factor);
            r.sy = 1 + 0.055 * sq; r.sx = 1 - 0.042 * sq;
            r.tilt = Math.sin(cyc * 0.5) * (2.4 + Math.min(6, st.factor * 2.8));
            const bn = r.el.querySelector('.runner-bounce');
            if (bn) bn.style.transform = `translate3d(0, ${(-r.lift).toFixed(1)}px, 0) scale(${r.sx.toFixed(3)}, ${r.sy.toFixed(3)})`;
            const ln = r.el.querySelector('.runner-lean');
            if (ln) ln.style.transform = `rotate(${r.tilt.toFixed(1)}deg)`;
            r.el.style.setProperty('--anim', clamp(0.34 - st.factor * 0.05, 0.12, 0.34).toFixed(3) + 's');
            r.el.classList.toggle('fast', st.factor > 1.05);
            r.el.classList.toggle('boosting', !!st.boost && t > 0.2);
            r.el.classList.toggle('sprinting', !!st.sprint);
            r.el.classList.toggle('slow', !!st.stumble);
            const bd = r.el.querySelector('.runner-badge');
            if (bd) {
              const bkey = (st.badge || '') + '|' + (st.bcls || '');
              if (r.badgeKey !== bkey) {
                r.badgeKey = bkey;
                bd.className = 'runner-badge';
                if (st.badge) {
                  bd.textContent = st.badge;
                  void bd.offsetWidth;
                  bd.className = 'runner-badge on b-' + st.bcls;
                } else bd.textContent = '';
              }
            }
          }
        }
        ranked.push(r);
      });
      const g = S.geo || g0;
      const sorted = ranked.slice().sort((a, b) => (b.finished ? 1e6 - b.finishPos : b.p) - (a.finished ? 1e6 - a.finishPos : a.p));
      /* ② 스크롤 카메라 — 선두(0.56)~꼴찌(0.44) 기준점이 화면 52%에 오도록 따라가고, 결승선 뷰(camFin)에서 멈춘다 */
      const anchorD = CAM_LEAD_W * sorted[0].d + (1 - CAM_LEAD_W) * sorted[sorted.length - 1].d;
      const camTarget = Math.min(g.camFin, Math.max(g.camD0, anchorD - CAM_PACK_Y * CAM_WIN));
      S.camD += (camTarget - S.camD) * (1 - Math.exp(-dt * CAM_RATE));
      syncWorld();
      /* 막판 결승선 뷰에 들어서면 결승선 반짝임 */
      const nearFin = S.camD >= g.camFin - 0.12;
      if (nearFin !== S.finView) { S.finView = nearFin; els.track.classList.toggle('fin-view', nearFin); }
      /* 부스터! 스퍼트! — 달리는 선수 중 부스트·스퍼트가 터지면 카메라 스피드 라인을 살짝 올린다 */
      const turbo = ranked.some((r) => !r.finished && r.st && (r.st.boost || r.st.sprint));
      S.boostLvl += ((turbo ? 1 : 0) - S.boostLvl) * (1 - Math.exp(-dt * 7));
      if (els.speedFx) els.speedFx.style.opacity = (S.boostLvl * 0.9).toFixed(2);
      S.racers.forEach((r) => {
        const prevFeet = r.feetY;
        const feetY = screenY(r.d);
        placeRunner(r, feetY);
        r.speed = Math.abs(feetY - prevFeet) / dt;
        if (r.el && !r.finished && t > 0.05 && now - r.lastDust > ((r.st.boost || r.st.sprint) ? 42 : 78)) {
          r.lastDust = now; emitDust(r, g.tr.env, r.speed);
          if (r.st.boost || r.st.sprint) emitSparks(r);
        }
      });
      const leader = sorted[0];
      const li = leader ? leader.gIdx : -1;
      const key = sorted.map((r) => r.gIdx).join(',');
      if (li !== S.leaderIdx) {
        const hadLeader = S.leaderIdx >= 0;
        S.leaderIdx = li;
        S.racers.forEach((r) => { if (r.el) r.el.classList.toggle('leader', r.gIdx === li); });
        /* 역전 발생! — LIVE 전광판 팝 + 짧은 ‘휙!’ 소리 + 막판이면 ⚡ 대역전 말풍선 */
        if (hadLeader && leader && !leader.finished && t > 0.2) {
          S.liveKey = key;
          flashOvertake(leader, now);
          if (t - S.lastWhooshT > 0.22) { S.lastWhooshT = t; raceOvertakeWhoosh(); }
          setSay(S.mode === 'person' ? `🔥 역전! ${leader.tag} 학생이 1등으로 치고 나왔어요!` : `🔥 역전! ${leader.tag}${josa(leader.tag, '이/가')} 1등으로 치고 나왔어요!`);
          setRanks(sorted.slice(0, 4).map((r, k) => rankChip(k + 1, r.tag, k === 0 ? 'r1' : '')).join(''));
          if ((leader.d >= 68 || t >= 4.9) && leader.el) { leader.el.classList.add('pop'); leader.popUntil = now + 1000; }
        }
      }
      if (key !== S.liveKey && t > 0.12) {
        S.liveKey = key;
        const top = sorted[0];
        if (!(S.liveFlashUntil && now < S.liveFlashUntil)) els.liveTxt.textContent = `1위 ${top.tag}!`;
        setSay(S.mode === 'person' ? `📣 ${top.tag} 학생이 1등으로 질주 중!` : `📣 ${top.tag}${josa(top.tag, '이/가')} 1등으로 질주 중! 다 같이 응원해요!`);
        setRanks(sorted.slice(0, 4).map((r, k) => rankChip(k + 1, r.tag, k === 0 ? 'r1' : '')).join(''));
      }
      drawFx(dt);
      if (allDone) { finishRace(token); return; }
      S.raf = requestAnimationFrame(step);
    };
    S.raf = requestAnimationFrame(step);
  }
  /* ───────── 결과 팝업 · 나무 그루터기 시상대 ───────── */
  function wireResultButtons(root) {
    root.querySelectorAll('[data-rclose]').forEach((b) => b.addEventListener('click', () => {
      root.hidden = true; raceTick();
    }));
    const again = root.querySelector('[data-ragain]');
    if (again) again.addEventListener('click', () => {
      raceTick();
      root.hidden = true; resetToIdle(); startRace();
    });
  }

  function podiumHtml(order, winner) {
    const n = order.length;
    const cols = order.map((r, i) => {
      const ch = charOf(r.charId);
      const bcol = ch.tc || WHEEL_COLORS[i % WHEEL_COLORS.length];
      const grp = groups.list[r.gIdx];
      const members = (grp && Array.isArray(grp.members)) ? grp.members : [];
      const memHtml = members.length
        ? `<div class="pod-members">${members.map((nm) => `<span class="pm-chip">${esc(nm)}</span>`).join('')}</div>`
        : '';
      return `<div class="pod-col" data-rank="${i + 1}" data-char="${r.charId}" data-g="${r.gIdx}" data-ar="${ch.ar || 1}" style="--bc:${bcol}">
        <div class="pod-unit">
          <div class="pod-balloon">${r.num}</div>
          <div class="pod-char"><img src="${ch.img}" alt="${esc(ch.name)}" draggable="false"></div>
        </div>
        <div class="pod-stump"><span class="pod-rk">${i + 1}</span></div>
        <div class="pod-name">${esc(r.tag)}</div>
        ${memHtml}
      </div>`;
    }).join('');
    const winSub = S.mode === 'person'
      ? `🎉 오늘의 발표자 · ${esc(winner.tag)}`
      : `🎉 1위 모둠 · ${esc(winner.tag)} (${esc(winner.chName)})`;
    return `<canvas class="res-fx" aria-hidden="true"></canvas>
    <div class="pod-card" role="dialog" aria-modal="true" aria-label="순위" data-n="${n}">
      ${POD_BG}
      <button class="pod-close" type="button" data-rclose aria-label="닫기">✕</button>
      <div class="pod-head">
        <div class="pod-title">순위</div>
        <div class="pod-win">${winSub}</div>
      </div>
      <div class="pod-scene"><div class="pod-cols" style="--n:${n}">${cols}</div></div>
      <div class="pod-btns">
        <button class="btn ghost big" type="button" data-rclose>✕ 닫기</button>
        <button class="btn primary big" type="button" data-ragain>🔄 다시하기</button>
      </div>
    </div>`;
  }

  function sizePodium() {
    const card = els.result.querySelector('.pod-card'); if (!card) return;
    const cols = Array.from(card.querySelectorAll('.pod-col')); if (!cols.length) return;
    const n = cols.length;
    const cs = card.querySelector('.pod-cols');
    const head = card.querySelector('.pod-head');
    const btns = card.querySelector('.pod-btns');
    /* v2.3 — 시상대를 게임 스테이지 크기만큼 확대: 왼쪽 레일·상단 버튼을 가리지 않는 안전 영역 안에서 최대한 크게 */
    const box = card.parentElement;
    const boxCs = getComputedStyle(box);
    const availW = Math.max(480, box.clientWidth - parseFloat(boxCs.paddingLeft || 0) - parseFloat(boxCs.paddingRight || 0));
    const availH = Math.max(360, box.clientHeight - parseFloat(boxCs.paddingTop || 0) - parseFloat(boxCs.paddingBottom || 0));
    const cardW = Math.min(1348, availW);
    if (Math.abs(card.offsetWidth - cardW) > 1) card.style.width = cardW + 'px';
    const rowW = cs.clientWidth || (card.clientWidth - 36);
    const colW = rowW / n;
    /* 모둠 이름 알약·모둠원 이름 칩 글씨를 열 너비에 맞춰 훨씬 크게 (뒷자리에서도 잘 보이게) */
    const nfs = clamp(colW * 0.17, 22, 46);
    const mfs = clamp(colW * 0.12, 16, 26);
    card.style.setProperty('--mfs', mfs.toFixed(1) + 'px');
    card.style.setProperty('--nfs', nfs.toFixed(1) + 'px');
    const CARD_MAX_H = Math.min(804, availH);
    const padV = 24, gaps = 12;
    const availScene = CARD_MAX_H - padV - gaps - (head ? head.offsetHeight : 92) - (btns ? btns.offsetHeight : 58);
    /* 고정 높이(이름 알약 + 모둠원 카드)를 먼저 측정 */
    let chByH = 420;
    cols.forEach((c) => {
      const nm = c.querySelector('.pod-name');
      const mem = c.querySelector('.pod-members');
      const fixed = (nm ? nm.offsetHeight + 3 : 0) + (mem ? mem.offsetHeight + 5 : 0);
      /* 단위 --ch 높이 비율: 윗여백 0.10 + 풍선 0.42+0.045 + 캐릭터 1.0-0.02 + 그루터기 0.44 = 1.985 */
      const byH = (availScene - fixed - 6) / 2.04;
      if (byH < chByH) chByH = byH;
    });
    const cap = Math.max(64, Math.min(420, chByH));
    /* v2.3.1 — 자동차 8대는 차체 가로폭 기준 공통 배율(열 너비 80% · 남는 높이 안)로 키워 폭은 서로 비슷, 높이는 차마다 자연스럽게
       (보라 스포츠카가 가장 낮고 날렵 · 소방차·스쿨버스·구급차가 더 높게). 동물은 기존처럼 열 너비·높이 기준 */
    const carQ = Math.min((colW * 0.80) / CAR_BODY, cap / CAR_TALL);
    cols.forEach((c) => {
      const ar = Number(c.dataset.ar) || 1;
      const sp = SPRITES.byId[c.dataset.char];
      /* 풍선·그루터기 크기 기준(--ch)은 기존대로 열 너비·남는 높이 안에서 정한다 */
      const ch = Math.max(48, Math.min(cap, (colW * 0.97) / ar));
      c.style.setProperty('--ch', ch.toFixed(1) + 'px');
      const chh = sp && sp.kind === 'car' ? Math.max(48, Math.min(cap, carQ * sp.hpx)) : ch;
      c.style.setProperty('--chh', chh.toFixed(1) + 'px');
      const rank = Number(c.dataset.rank) || 1;
      const f = Math.max(0.62, 1 - (rank - 1) * 0.045);
      c.style.setProperty('--sh', (ch * 0.44 * f).toFixed(1) + 'px');
    });
  }

  function finishRace(token) {
    if (token !== S.token) return;
    try { stopRaceBgm(); } catch (e) {}
    S.status = 'done'; hideCount(); updateButtons();
    els.live.classList.remove('overtake');
    clearTimeout(S.overtakeTimer); S.liveFlashUntil = 0;
    S.racers.forEach((r) => {
      if (!r.el) return;
      r.el.classList.remove('leader', 'boosting', 'fast', 'slow', 'sprinting', 'pop');
      r.popUntil = 0;
      if (r.finished) {
        const bn = r.el.querySelector('.runner-bounce'); if (bn) bn.style.transform = '';
        const ln = r.el.querySelector('.runner-lean'); if (ln) ln.style.transform = '';
      }
    });
    const order = S.order.slice();
    if (order.length < S.racers.length) {
      S.racers.filter((r) => !order.includes(r)).sort((a, b) => b.p - a.p).forEach((r) => order.push(r));
    }
    const winner = order[0];
    S.winner = winner; S.order = order;
    /* 결승선 뷰에 카메라를 고정한 채 완주한 선수들을 결승선 너머에 세운다 */
    if (S.geo) { S.camD = S.geo.camFin; syncWorld(); }
    S.boostLvl = 0; if (els.speedFx) els.speedFx.style.opacity = '0';
    S.racers.forEach((r) => {
      if (r.el && r.finished) placeRunner(r, screenY(r.d));
    });
    if (winner && winner.el) winner.el.classList.add('win', 'leader');
    if (S.mode === 'person' && winner && S.exclude && !S.picked.includes(winner.sIdx)) {
      S.picked.push(winner.sIdx); savePrefs();
    }
    els.result.innerHTML = podiumHtml(order, winner);
    els.result.hidden = false;
    wireResultButtons(els.result);
    sizePodium();
    requestAnimationFrame(() => {
      const fx = els.result.querySelector('.res-fx');
      if (fx) confetti(fx, 160);
    });
    els.liveTxt.textContent = `1위 ${winner.tag}!`;
    setSay(S.mode === 'person' ? `🎉 ${winner.tag} 학생이 1등! 오늘의 발표자예요!` : `🎉 ${winner.tag}${josa(winner.tag, '이/가')} 1등! 오늘의 발표 모둠이에요!`);
    setRanks(order.map((r, i) => rankChip(i + 1, r.tag, i === 0 ? 'r1' : '')).join(''));
    S.raf = 0;
  }
  function hideResult() { els.result.hidden = true; els.result.innerHTML = ''; }
  function hideResultW() { if (!els.resultW) return; els.resultW.hidden = true; els.resultW.innerHTML = ''; }
  function clearConfetti() {
    S.confettiRun++;
    [els.fx].forEach((cv) => { if (!cv) return; const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); });
  }
  function confetti(canvas, count) {
    const arena = canvas.parentElement; if (!arena) return;
    const r = arena.getBoundingClientRect();
    if (r.width < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const run = ++S.confettiRun;
    const W = r.width, H = r.height;
    const parts = [];
    for (let i = 0; i < count; i++) {
      const fromTop = Math.random() < 0.7;
      parts.push({
        x: fromTop ? rand(0, W) : W * rand(0.62, 0.92), y: fromTop ? rand(-30, -4) : H * rand(0.15, 0.45),
        vx: fromTop ? rand(-26, 26) : rand(-260, -60), vy: fromTop ? rand(60, 190) : rand(-300, -90),
        g: rand(220, 340), rot: rand(0, 6.28), vr: rand(-8, 8),
        w: rand(5, 10), h: rand(7, 14), color: CONFETTI_COLORS[randInt(0, CONFETTI_COLORS.length - 1)],
        life: 0, max: rand(1.9, 3.0), shape: Math.random() < 0.28 ? 'circle' : 'rect'
      });
    }
    let last = performance.now();
    const tick = (now) => {
      if (run !== S.confettiRun) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      parts.forEach((p) => {
        if (p.life > p.max) return;
        p.life += dt; alive++;
        p.vy += p.g * dt; p.vx *= (1 - 0.8 * dt); p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        const a = clamp((p.max - p.life) / 0.5, 0, 1);
        ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
        if (p.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, p.w * 0.55, 0, 6.283); ctx.fill(); }
        else { ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
        ctx.restore();
      });
      if (alive > 0) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, W, H);
    };
    requestAnimationFrame(tick);
  }

  /* ───────── 리셋·전환 ───────── */
  function resetToIdle() {
    S.token++;
    cancelAnimationFrame(S.raf);
    try { stopRaceBgm(); } catch (e) {}
    hideCount(); hideResult(); clearConfetti();
    S.status = 'idle'; S.order = []; S.winner = null; S.liveKey = ''; S.leaderIdx = -1; S.parts = [];
    S.boostLvl = 0; S.finView = false; S.liveFlashUntil = 0; S.lastWhooshT = -9; els.track.classList.remove('fin-view'); if (els.speedFx) els.speedFx.style.opacity = '0';
    clearTimeout(S.overtakeTimer); els.live.classList.remove('overtake');
    if (els.runners) els.runners.querySelectorAll('.runner').forEach((el) => el.classList.remove('leader', 'pop', 'sprinting', 'boosting', 'slow', 'fast', 'finished', 'win'));
    applyThemeView();
  }

  /* ───────── 화면 연결 (class-tv RaceScreen 이 호출) ───────── */
  function init() {
    els = {
      raceArena: document.getElementById('gRaceArena'),
      arenaTop: document.getElementById('gArenaTop'),
      arenaBadge: document.getElementById('gArenaBadge'),
      live: document.getElementById('gLive'), liveTxt: document.getElementById('gLiveTxt'),
      track: document.getElementById('gTrack'), lanes: document.getElementById('gLanes'),
      world: document.getElementById('gWorld'), rulerWorld: document.getElementById('gRulerWorld'), ruler: document.getElementById('gRuler'),
      speedFx: document.getElementById('gSpeedFx'), runners: document.getElementById('gRunners'), raceFx: document.getElementById('gRaceFx'),
      countdown: document.getElementById('gCountdown'), fx: document.getElementById('gFx'), result: document.getElementById('gResult'),
      say: document.getElementById('gSay'), ranks: document.getElementById('gRanks'), go: document.getElementById('gGo'), again: document.getElementById('gAgain'),
    };
    if (els.go) els.go.addEventListener('click', () => { if (S.status === 'idle') startRace(); });
    if (els.again) els.again.addEventListener('click', () => { if (S.status === 'done') { raceTick(); resetToIdle(); } });
    if (window.ResizeObserver && els.raceArena) {
      let raf = 0;
      new ResizeObserver(() => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => { if (S.status !== 'running' && S.status !== 'countdown') layoutRace(); if (els.result && !els.result.hidden) sizePodium(); });
      }).observe(els.raceArena);
    }
    window.addEventListener('resize', () => {
      if (S.status !== 'running' && S.status !== 'countdown') layoutRace();
      if (els.result && !els.result.hidden) sizePodium();
    });
    try { const o = JSON.parse(localStorage.getItem(SPR_STORE) || 'null'); S.orderTheme = (o && o.theme === 'car') ? 'car' : 'race'; } catch (e) {}
    S.mode = 'order'; S.theme = S.orderTheme;
  }

  function setTheme(theme) {
    const t = theme === 'car' ? 'car' : 'race';
    if (S.theme === t && S.status === 'idle') { S.orderTheme = t; savePrefs(); sync(); applyThemeView(); return; }
    S.token++; cancelAnimationFrame(S.raf);
    stopRaceBgm();
    S.orderTheme = t; S.theme = t; savePrefs();
    resetToIdle();
    sync();
  }
  function sync() {
    document.querySelectorAll('#rcThemes button[data-theme]').forEach(b => {
      const dt = b.dataset.theme;
      b.classList.toggle('on', (dt === 'animals' && S.theme === 'race') || (dt === 'cars' && S.theme === 'car') || dt === 'roulette' && false);
    });
  }

  function enter(groupList) {
    const raw = Array.isArray(groupList) ? groupList.slice(0, 8) : [];
    groups = { count: Math.max(raw.length, 0), list: raw.map((g, i) => ({ name: `${i + 1}모둠`, members: Array.isArray(g) ? g.map((n) => String(n == null ? '' : n).trim()).filter(Boolean) : [] })) };
    S.token++; cancelAnimationFrame(S.raf);
    stopRaceBgm();
    S.theme = S.orderTheme === 'car' ? 'car' : 'race';
    S.status = 'idle'; S.order = []; S.winner = null; S.token++;
    hideCount(); hideResult(); clearConfetti();
    sync();
    applyThemeView();
  }
  function leave() {
    S.token++; cancelAnimationFrame(S.raf);
    stopRaceBgm();
    hideCount(); hideResult(); clearConfetti();
    S.status = 'idle'; S.order = []; S.winner = null;
    clearTimeout(S.overtakeTimer);
    if (els.live) els.live.classList.remove('overtake');
    if (els.runners) els.runners.querySelectorAll('.runner').forEach((el) => el.classList.remove('leader', 'pop', 'sprinting', 'boosting', 'slow', 'fast', 'finished', 'win', 'running'));
  }
  function start() { if (S.theme !== 'race' && S.theme !== 'car') return false; startRace(); return true; }
  function reset() { resetToIdle(); }
  function refreshRoster() { if (S.status === 'idle') { applyThemeView(); } }
  function state() {
    return {
      status: S.status, theme: S.theme, scenario: S.scenario, variant: S.variant,
      racers: S.racers.map(r => ({ num: r.num, tag: r.tag, charId: r.charId, charName: r.chName, d: Math.round((r.d || 0) * 10) / 10, p: r.p, finished: !!r.finished, finishPos: r.finishPos || 0 })),
      order: (S.order || []).map(r => r.tag), winner: S.winner ? S.winner.tag : null, winnerChar: S.winner ? S.winner.chName : null,
      resultVisible: !!(els.result && !els.result.hidden), say: els.say ? els.say.textContent : '', live: els.liveTxt ? els.liveTxt.textContent : '',
      badge: els.arenaBadge ? els.arenaBadge.textContent : '', camD: S.camD, ppm: S.ppm,
    };
  }

  init();
  function sampleScenarios(n = 4, count = 1000) {
    const out = { A: 0, B: 0, C: 0, variants: {}, winners: {}, leadChanges: 0 };
    const roles = ['W', 'R2', 'R3'];
    for (let k = 0; k < count; k++) {
      const o = RACE_DRAMA.makeProfiles(Math.max(1, n));
      out[o.scenario] = (out[o.scenario] || 0) + 1;
      out.variants[o.variant] = (out.variants[o.variant] || 0) + 1;
      const w = o.profiles.findIndex(p => p.role === 'W');
      out.winners[w] = (out.winners[w] || 0) + 1;
    }
    return out;
  }
  return { enter, leave, setTheme, start, reset, state, refreshRoster, sampleScenarios, isBusy: () => S.status !== 'idle', getStatus: () => S.status, _debug: () => S };
}
