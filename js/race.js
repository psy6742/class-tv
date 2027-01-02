/* race.js — 🏁 순서 정하기 v1.9 (모둠 뽑기 → 🐾 동물 달리기 · 🏎️ 자동차 레이싱 · 🎡 룰렛)
   v1.9:
   · 새 스타디움/서킷/낮의 놀이공원 배경 위에 새 스프라이트 8종(거북이·토끼·여우·강아지·고양이·펭귄·다람쥐·판다 / 자동차 8대)
   · 동물 트랙 왼쪽 스타팅대 · 자동차 아스팔트 왼쪽 출발선(그리드) — 캔버스에 그린다
   · 결승 아치는 배경 그림 오른쪽 끝에 있어 캐릭터가 앞에서 달린다 (과도한 가림 0)
   · 시나리오 3종: 🔥 대역전 드라마형 35% · ⚡ 엎치락뒤치락 접전형 35% · 👑 끝까지 1등 유지형 30% (1등은 골고루)
   · 결승 뒤 콤팩트 결과 모달 (흐린 레이스 화면 · 노란 1위 배너 · 이름 전원 · × 닫기 / ↻ 다시 달리기)
   · 🎡 룰렛: 낮의 놀이공원 — 왼쪽 영역 가운데 원판(아래 잘림 0) · 모둠 이름만(동물 그림 없음) · 모둠 수에 따라 글씨 크기 자동
     · LIVE 알약 없음 · 오른쪽 ‘순서’ 보드에 학생 이름까지 즉시 표시 (별도 결과 모달 없음) */
import { $, $$, esc, clamp, josa as koJosa } from './util.js';
import { raceStartSound, rouletteTickSound, rouletteWinSound, raceFanfare, setGameSound } from './audio.js';
import { initGuestRace } from './guest-race.js';

const STORE_KEY = 'class-tv:race';

/* 모둠 색 (0~7) */
export const RACE_COLORS = ['#FF5A6E', '#3D9BFF', '#2FC98A', '#FF9A2E', '#9A6BFF', '#F2B705', '#16B8C8', '#FF78BE'];

/* 모둠 마스코트 — 새 v1.9 스프라이트 8종 */
export const MASCOTS = {
  animals: [
    { key: 'lion', name: '사자', file: 'animal-1-lion' },
    { key: 'penguin', name: '펭귄', file: 'animal-2-penguin' },
    { key: 'dog', name: '강아지', file: 'animal-3-dog' },
    { key: 'fox', name: '여우', file: 'animal-4-fox' },
    { key: 'turtle', name: '거북이', file: 'animal-5-turtle' },
    { key: 'cat', name: '고양이', file: 'animal-6-cat' },
    { key: 'panda', name: '판다', file: 'animal-7-panda' },
    { key: 'rabbit', name: '토끼', file: 'animal-8-rabbit' },
  ],
  cars: [
    { key: 'sport',     name: '보라 스포츠카', file: 'car-1-sport' },
    { key: 'jeep',      name: '초록 지프',     file: 'car-2-jeep' },
    { key: 'taxi',      name: '노란 택시',     file: 'car-3-taxi' },
    { key: 'bus',       name: '노란 스쿨버스', file: 'car-4-bus' },
    { key: 'police',    name: '파란 경찰차',   file: 'car-5-police' },
    { key: 'fire',      name: '빨간 소방차',   file: 'car-6-fire' },
    { key: 'ambulance', name: '구급차',       file: 'car-7-ambulance' },
    { key: 'truck',     name: '하늘색 트럭',   file: 'car-8-truck' },
  ],
};
export const THEMES = ['animals', 'cars', 'roulette'];
export const THEME_NAME = { animals: '동물 달리기', cars: '자동차 레이싱', roulette: '룰렛' };
export const THEME_EMOJI = { animals: '🐾', cars: '🏎️', roulette: '🎡' };
export const SCENARIOS = ['comeback', 'thriller', 'wire'];
export const SCENARIO_NAME = { comeback: '🔥 대역전 드라마형', thriller: '⚡ 엎치락뒤치락 접전형', wire: '👑 끝까지 1등 유지형' };
export const SCENARIO_PROB = { comeback: 0.35, thriller: 0.35, wire: 0.30 };

const SPRITE_DIR = 'assets/race/';
const DUST_FILE = 'assets/race/dust.webp';
const BG_FILE = { animals: 'assets/race/bg-stadium.webp', cars: 'assets/race/bg-circuit.webp', roulette: 'assets/race/bg-park.webp' };

/* 무대 판(1360×640) 안 레인 중심 y — 배경 그림의 트랙 레인에 맞춘 실측값 */
const LANES = {
  animals: [378, 400, 424, 448, 476, 509, 544, 585],
  cars: [388, 411, 435, 462, 492, 525, 559, 596],
};
const STAGE_W = 1360, STAGE_H = 640;
const FINISH_X = { animals: 1070, cars: 1055 };
const START_X = { animals: 218, cars: 216 };
const ANIMAL_STEP = 2;          // v2.0: 동물 1~8번 출발 X 를 거의 세로 일직선으로 (공정한 출발 · 약간 겹쳐도 OK)
const CAR_GRID_STEP = 2;        // v2.0: 자동차 1~8번도 거의 세로 일직선 출발 (대각선 최소화)
const DROP_Y = 24;              // 캐릭터 중심을 레인 중심보다 살짝 위로 (발이 레인 위에 닿도록)

/* 룰렛 원판 (무대 판 안 왼쪽 영역 가운데) */
const WHEEL_BOX = { left: 103, top: 88, size: 470 };
const WHEEL_C = 235;            // 캔버스(470) 안 중심
const WHEEL_R = 229;

/* ───── 시나리오 엔진 (DOM 없이 순수 계산 — 검증에서 분포를 샘플링한다) ───── */
const GRID_M = 100;             // 경기 시간 τ 0~1 을 100칸으로

function normalizeShape(v) {
  const M = GRID_M;
  const s = new Float64Array(M + 1);
  let acc = 0;
  for (let m = 1; m <= M; m++) { acc += (v[m - 1] + v[m]) / 2; s[m] = acc; }
  const total = s[M] || 1;
  for (let m = 0; m <= M; m++) s[m] = s[m] / total;
  return s;
}

function makeShapes(scenario, n, w, rng) {
  const M = GRID_M;
  const shapes = [];
  for (let i = 0; i < n; i++) {
    const v = new Float64Array(M + 1);
    if (scenario === 'comeback' && i === w) {
      // 초반에는 천천히, 후반(68~76%쯤)부터 막판 스퍼트로 치고 나온다
      const t0 = 0.68 + rng() * 0.08;
      const steep = 0.045 + rng() * 0.03;
      for (let m = 0; m <= M; m++) {
        const t = m / M;
        const sig = 1 / (1 + Math.exp(-(t - t0) / steep));
        v[m] = 0.58 + 1.85 * sig;
      }
    } else if (scenario === 'wire' && i === w) {
      // 초반부터 앞서 나가 끝까지 1등을 지킨다
      const t0 = 0.26 + rng() * 0.14;
      for (let m = 0; m <= M; m++) {
        const t = m / M;
        const sig = 1 / (1 + Math.exp((t - t0) / 0.08));
        v[m] = 1.04 + 0.62 * sig;
      }
    } else {
      const amp = scenario === 'thriller' ? 0.28 + rng() * 0.24 : 0.09 + rng() * 0.16;
      const f1 = scenario === 'thriller' ? 1.05 + rng() * 1.55 : 0.65 + rng() * 1.0;
      const p1 = rng() * Math.PI * 2;
      const f2 = 1.6 + rng() * 2.4, p2 = rng() * Math.PI * 2;
      const amp2 = amp * 0.42;
      const tilt = (rng() - 0.5) * 0.22;
      for (let m = 0; m <= M; m++) {
        const t = m / M;
        v[m] = Math.max(0.22, 1 + amp * Math.sin(2 * Math.PI * f1 * t + p1) + amp2 * Math.sin(2 * Math.PI * f2 * t + p2) + tilt * (t - 0.5));
      }
    }
    shapes.push(normalizeShape(v));
  }
  return shapes;
}

function rankAt(P, m, i) {
  let ahead = 0;
  for (let j = 0; j < P.length; j++) if (j !== i && P[j][m] > P[i][m]) ahead += 1;
  return ahead;                 // 0 = 1위
}

export function pickScenario(rng = Math.random) {
  const r = rng();
  return r < SCENARIO_PROB.comeback ? 'comeback' : r < SCENARIO_PROB.comeback + SCENARIO_PROB.thriller ? 'thriller' : 'wire';
}

/** 한 경기의 궤적을 만든다. 반환: {scenario, winner, n, P, A, finalRank, finishTau, tauMax, leadChanges, leadChangeAt, leaders} */
export function generateRace(n, rng = Math.random) {
  n = clamp(Math.floor(Number(n) || 1), 1, 8);
  const M = GRID_M;
  if (n === 1) {
    const P = [new Float64Array(M + 1)]; for (let m = 0; m <= M; m++) P[0][m] = m / M;
    return { scenario: 'wire', winner: 0, n, P, A: new Float64Array([1]), finalRank: [1], finishTau: [1], tauMax: 1, leadChanges: 0, leadChangeAt: [], leaders: new Int16Array(M + 1) };
  }
  const w = Math.floor(rng() * n) % n;
  const scenario = pickScenario(rng);
  for (let attempt = 0; attempt < 900; attempt++) {
    const shapes = makeShapes(scenario, n, w, rng);
    const others = [];
    for (let i = 0; i < n; i++) if (i !== w) others.push(i);
    for (let k = others.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [others[k], others[j]] = [others[j], others[k]]; }
    const finalRank = new Array(n).fill(0);
    finalRank[w] = 1;
    others.forEach((gi, idx) => { finalRank[gi] = idx + 2; });
    const A = new Float64Array(n);
    for (let i = 0; i < n; i++) A[i] = i === w ? 1 : 1 - (0.006 + 0.012 * (finalRank[i] - 2) + rng() * 0.004);
    const P = [];
    for (let i = 0; i < n; i++) {
      const arr = new Float64Array(M + 1);
      for (let m = 0; m <= M; m++) arr[m] = Math.min(1, A[i] * shapes[i][m]);
      P.push(arr);
    }
    const leaders = new Int16Array(M + 1);
    for (let m = 0; m <= M; m++) {
      let li = 0;
      for (let i = 1; i < n; i++) if (P[i][m] > P[li][m] + 1e-12) li = i;
      leaders[m] = li;
    }
    const changes = [];
    for (let m = 7; m <= M; m++) if (leaders[m] !== leaders[m - 1]) changes.push(m);
    let ok = false;
    if (scenario === 'comeback') {
      const rank65 = rankAt(P, 65, w) + 1;
      let wLeadFrom = -1;
      for (let m = 80; m <= M; m++) if (leaders[m] === w) { wLeadFrom = m; break; }
      let holds = wLeadFrom >= 0;
      if (holds) for (let m = wLeadFrom; m <= M; m++) if (leaders[m] !== w) { holds = false; break; }
      ok = rank65 > n / 2 + 0.01 && leaders[80] !== w && holds && wLeadFrom >= 82 && wLeadFrom <= 97;
    } else if (scenario === 'thriller') {
      ok = changes.length >= 4 && changes.length <= 6 && leaders[M] === w && changes[changes.length - 1] <= M - 2;
    } else {
      let holds = true;
      for (let m = 6; m <= M; m++) if (leaders[m] !== w) { holds = false; break; }
      ok = holds && changes.length === 0;
    }
    if (!ok) continue;
    // 결승선 통과 시간 — 1등은 정확히 τ=1, 나머지는 최종 순위 순서대로 조금씩 늦게
    const finishTau = new Array(n);
    finishTau[w] = 1;
    others.forEach((gi, idx) => { finishTau[gi] = 1 + 0.035 + idx * 0.024 + rng() * 0.008; });
    const tauMax = Math.max(...finishTau) + 0.012;
    return { scenario, winner: w, n, P, A, finalRank, finishTau, tauMax, leadChanges: changes.length, leadChangeAt: changes, leaders };
  }
  /* 아주 드문 실패 — 결정적 궤적으로 대체 */
  return generateRaceFallback(n, scenario, w);
}

function generateRaceFallback(n, scenario, w) {
  const M = GRID_M;
  const P = [];
  const leaders = new Int16Array(M + 1);
  const A = new Float64Array(n).fill(0.97);
  A[w] = 1;
  for (let i = 0; i < n; i++) {
    const arr = new Float64Array(M + 1);
    for (let m = 0; m <= M; m++) {
      const t = m / M;
      let p;
      if (i === w) p = scenario === 'comeback' ? (t < 0.8 ? 0.55 * (t / 0.8) : 0.55 + 0.45 * ((t - 0.8) / 0.2)) : scenario === 'wire' ? Math.min(1, t * 1.02) : t;
      else p = Math.min(0.99, t * (0.86 + 0.07 * ((i + 1) % 3)));
      arr[m] = Math.min(1, p);
    }
    P.push(arr);
  }
  for (let m = 0; m <= M; m++) { let li = 0; for (let i = 1; i < n; i++) if (P[i][m] > P[li][m]) li = i; leaders[m] = li; }
  const finishTau = new Array(n).fill(1.08);
  finishTau[w] = 1;
  for (let i = 0; i < n; i++) if (i !== w) finishTau[i] = 1.04 + 0.02 * i;
  return { scenario, winner: w, n, P, A, finalRank: Array.from({ length: n }, (_, i) => (i === w ? 1 : i + 2)), finishTau, tauMax: Math.max(...finishTau) + 0.01, leadChanges: 0, leadChangeAt: [], leaders };
}

function progressAt(race, i, tau) {
  if (tau <= 1) {
    const x = Math.max(0, tau) * GRID_M;
    const i0 = Math.min(GRID_M - 1, Math.floor(x));
    const f = clamp(x - i0, 0, 1);
    const a = race.P[i][i0], b = race.P[i][i0 + 1];
    return a + (b - a) * f;
  }
  const ft = race.finishTau[i];
  if (tau >= ft - 1e-9) return 1;
  const A = race.A[i];
  const u = clamp((tau - 1) / Math.max(1e-6, ft - 1), 0, 1);
  return Math.min(1, A + (1 - A) * (u * (2 - u)));
}

function josa(name) {
  return koJosa(name, '이/가');
}
function pad2(n) { return n < 10 ? '0' + n : String(n); }

/* 레인 고르기 — 8레인 중 모둠 수에 맞게 고르게 분배 */
function laneIndexFor(i, n) {
  if (n <= 1) return 3;
  return clamp(Math.round((i + 0.5) * 8 / n - 0.5), 0, 7);
}

export class RaceScreen {
  constructor({ getGroups, onBackToPick } = {}) {
    this.getGroups = getGroups || (() => []);
    this.onBackToPick = onBackToPick || (() => {});
    this.theme = 'animals';
    this.soundOn = true;
    this.phase = 'idle';            // idle | run | spin | done
    this.racers = [];
    this.finishOrder = [];
    this.remaining = [];
    this.ranking = [];
    this.rot = 0;
    this.targetMs = 9500;
    this.spinMs = 5200;
    this._raf = 0;
    this._spinRaf = 0;
    this._lastHud = '';
    this._lastLive = '';
    this._race = null;
    this._marks = null;
    this.guest = initGuestRace({});
    this._loadState();
    this._bind();
    setGameSound(this.soundOn);
  }

  _loadState() {
    try {
      const o = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (o && THEMES.includes(o.theme)) this.theme = o.theme;
      if (o && typeof o.sound === 'boolean') this.soundOn = o.sound;
    } catch (e) { /* 기본값 */ }
  }
  _saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ theme: this.theme, sound: this.soundOn })); } catch (e) { /* 무시 */ }
  }

  /* ───────── 화면 열기 / 닫기 ───────── */
  enter() {
    const raw = this.getGroups();
    const groups = Array.isArray(raw) ? raw.slice(0, 8) : [];
    this.groups = groups.map((g, i) => ({
      i,
      color: RACE_COLORS[i % RACE_COLORS.length],
      label: `${i + 1}모둠`,
      names: (g || []).map(s => (s && s.name != null ? String(s.name) : String(s || ''))).filter(Boolean),
    }));
    this.n = this.groups.length;
    this._syncThemeUI();
    if (this.theme === 'roulette') { this.guest.leave(); this.reset(true); }
    else { this._enterGuest(); }
  }
  _enterGuest() {
    this.guest.setTheme(this.theme === 'cars' ? 'car' : 'race');
    this.guest.enter(this.groups.map(g => g.names));
    this._setPhase('idle');
  }
  leave() {
    this._stopRace();
    this._stopSpin();
    const sb = $('#rcSpin'); if (sb) sb.classList.remove('spin-q');
    this.guest.leave();
    $('#rcResult').hidden = true;
    $('#scr-race').classList.remove('showing-result');
  }

  _setPhase(phase) {
    this.phase = phase;
    const scr = $('#scr-race');
    if (scr) scr.dataset.phase = phase;
  }

  _syncThemeUI() {
    const scr = $('#scr-race');
    if (!scr) return;
    scr.dataset.theme = this.theme;
    $$('#rcThemes button').forEach(b => b.classList.toggle('on', b.dataset.theme === this.theme));
    const soundBtn = $('#rcSound');
    if (soundBtn) {
      soundBtn.textContent = this.soundOn ? '🔊' : '🔇';
      soundBtn.classList.toggle('off', !this.soundOn);
      soundBtn.setAttribute('aria-pressed', this.soundOn ? 'true' : 'false');
    }
    const isR = this.theme === 'roulette';
    const gEl = $('#rcGuest'); if (gEl) gEl.hidden = isR;
    const stEl = $('#rcStageBox'); if (stEl) stEl.hidden = !isR;
    const btEl = $('#rcBottom'); if (btEl) btEl.hidden = !isR;
    if (!isR) { $('#rcResult').hidden = true; scr.classList.remove('showing-result'); return; }
    const bg = $('#rcBg');
    if (bg) bg.style.backgroundImage = `url("${BG_FILE.roulette}")`;
    $('#rcWheelBox').hidden = false;
    $('#rcBoard').hidden = false;
    $('#rcRunners').hidden = true;
    $('#rcTrackCv').style.display = 'none';
    $('#rcGo').hidden = true;
    $('#rcAgainLabel').textContent = '처음부터';
    const badge = $('#rcBadgeText');
    if (badge) badge.textContent = `${this.n}개 모둠 · ${THEME_NAME[this.theme]}`;
    const bEm = $('#rcBadge .rc-em');
    if (bEm) bEm.textContent = '🎡';
  }

  /* ───────── 처음 상태로 ───────── */
  reset(rebuild = true) {
    if (this.theme !== 'roulette') { this.guest.reset(); this._setPhase('idle'); return; }
    this._stopRace();
    this._stopSpin();
    $('#rcResult').hidden = true;
    $('#scr-race').classList.remove('showing-result');
    this._setPhase('idle');
    this.finishOrder = [];
    this.ranking = [];
    this.rot = 0;
    this._leadIdx = -2;
    this._lastHud = ''; this._lastLive = '';
    if (rebuild || !this.racers.length) this._buildRacers();
    else this.racers.forEach(r => { r.p = 0; r.finished = false; r.rank = 0; r.el.classList.remove('run', 'boost', 'lead'); });
    this.remaining = this.groups.map(g => g.i);
    if (this.theme === 'roulette') {
      this._clearMarks();
      this._buildBoard();
      this._drawWheel();
    } else {
      this._drawTrack();
      this.racers.forEach(r => this._placeRacer(r));
    }
    this._paintHud();
    $('#rcSpin').disabled = false;
    $('#rcSpin').textContent = '돌리기!';
    $('#rcSpin').classList.remove('spin-q');
    $('#rcGo').disabled = false;
  }

  /* ───────── 🐾🏎️ 달리기 — 레이서 만들기 ───────── */
  _spriteUrl(file) { return `${SPRITE_DIR}${file}.webp`; }

  _buildRacers() {
    const box = $('#rcRunners');
    box.innerHTML = '';
    this.racers = [];
    const n = this.n;
    const theme = this.theme === 'cars' ? 'cars' : 'animals';
    const lanes = LANES[theme];
    const base = theme === 'cars' ? 122 : 112;
    for (let i = 0; i < n; i++) {
      const g = this.groups[i];
      const m = MASCOTS[theme][i % MASCOTS[theme].length];
      const li = laneIndexFor(i, n);
      const y = lanes[li];
      const scale = 0.93 + 0.10 * (li / 7);
      const w = Math.round(base * scale);
      const x0 = theme === 'cars' ? START_X.cars + (n - 1 - i) * CAR_GRID_STEP : START_X.animals + li * ANIMAL_STEP;
      const el = document.createElement('div');
      el.className = 'rc-runner';
      el.dataset.i = String(i);
      el.dataset.group = String(g.i);
      el.style.width = w + 'px';
      el.style.height = w + 'px';
      el.innerHTML = `<img class="rc-dust" src="${DUST_FILE}" alt="" draggable="false">`
        + `<img class="rc-spr" src="${this._spriteUrl(m.file)}" alt="${esc(g.label)} ${esc(m.name)}" draggable="false">`
        + `<div class="rc-tag" style="--gc:${g.color}"><span class="rc-crown">👑</span><span class="rc-gdot"></span><span class="rc-tagname">${esc(g.label)} ${esc(m.name)}</span></div>`;
      box.appendChild(el);
      this.racers.push({
        i, g, m, el, w, h: w, y, li, scale, x0,
        tagEl: el.querySelector('.rc-tag'),
        p: 0, finished: false, rank: 0,
        name: `${g.label} ${m.name}`, shortName: g.label,
      });
    }
  }

  _placeRacer(r) {
    const theme = this.theme === 'cars' ? 'cars' : 'animals';
    const fx = FINISH_X[theme];
    const x = r.x0 + (fx - r.x0) * r.p;
    r.el.style.transform = `translate(${(x - r.w / 2).toFixed(1)}px, ${(r.y - DROP_Y - r.w / 2).toFixed(1)}px)`;
  }

  /* ───────── 🏁 출발! ───────── */
  start() {
    if (this.theme === 'roulette') return false;
    return this.guest.start();
    /* v1.9 이전 엔진 (아래는 더 이상 쓰지 않음) */
    if (this.phase === 'run') return false;
    if (this.phase === 'done') this.reset(false);
    if (!this.racers.length) this._buildRacers();
    this._race = generateRace(this.n, Math.random);
    this._setPhase('run');
    this.finishOrder = [];
    this.racers.forEach(r => {
      r.p = 0; r.finished = false; r.rank = 0;
      r.el.classList.remove('lead', 'boost');
      r.el.classList.add('run');
      this._placeRacer(r);
    });
    this.t0 = performance.now();
    this._last = this.t0;
    if (this.soundOn) raceStartSound();
    $('#rcGo').disabled = true;
    this._paintHud();
    const step = (now) => {
      if (this.phase !== 'run') return;
      this._tickRace(now);
      if (this.phase === 'run') this._raf = requestAnimationFrame(step);
    };
    this._raf = requestAnimationFrame(step);
    return true;
  }

  _tickRace(now) {
    const race = this._race;
    if (!race) return;
    const T = this.targetMs / 1000;
    const tau = Math.min(race.tauMax, (now - this.t0) / 1000 / T);
    let allDone = true;
    for (const r of this.racers) {
      if (r.finished) continue;
      const p = progressAt(race, r.i, tau);
      r.p = p;
      if (p >= 1 - 1e-9) {
        r.p = 1;
        r.finished = true;
        r.rank = this.finishOrder.length + 1;
        this.finishOrder.push(r.i);
        r.el.classList.remove('run', 'boost');
      } else {
        allDone = false;
      }
      this._placeRacer(r);
    }
    this._paintRaceHud();
    if (allDone || this.finishOrder.length >= this.racers.length) this._finishRace();
  }

  _finishRace() {
    if (this.phase !== 'run') return;
    this._setPhase('done');
    this._stopRace();
    this.racers.forEach(r => { r.p = 1; r.finished = true; r.el.classList.remove('run', 'boost', 'lead'); this._placeRacer(r); });
    if (this.soundOn) raceFanfare();
    this._paintRaceHud();
    setTimeout(() => {
      if (this.phase === 'done' && this.theme !== 'roulette' && this.finishOrder.length === this.racers.length) this.showResult(this.finishOrder.slice());
    }, 750);
  }

  _stopRace() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  _rankingNow() {
    const done = this.finishOrder.map(i => this.racers[i]);
    const rest = this.racers.filter(r => !r.finished).sort((a, b) => (b.p - a.p) || (a.i - b.i));
    return done.concat(rest);
  }

  /* ───────── HUD (배지 · LIVE · 티커 · 순위 알약) ───────── */
  _paintHud() {
    this._lastHud = ''; this._lastLive = '';
    if (this.theme === 'roulette') this._paintRouletteHud();
    else this._paintRaceHud();
  }

  _paintRaceHud() {
    const scr = $('#scr-race');
    if (scr) scr.dataset.phase = this.phase;
    const n = this.n;
    const order = this._rankingNow();
    const leader = order[0];
    let live;
    if (this.phase === 'idle') live = '출발 준비!';
    else if (leader && (this.phase === 'run' ? leader.p > 0.001 : true)) live = `1위 ${leader.name}!`;
    else live = '출발 준비!';
    if (live !== this._lastLive) { this._lastLive = live; $('#rcLiveText').textContent = live; }
    const leadIdx = this.phase === 'idle' ? -1 : (leader ? leader.i : -1);
    if (this._leadIdx !== leadIdx) {
      this._leadIdx = leadIdx;
      this.racers.forEach(r => r.el.classList.toggle('lead', r.i === leadIdx));
    }
    const key = `${this.phase}|${order.map(r => r.i).join(',')}`;
    if (key === this._lastHud) return;
    this._lastHud = key;
    $('#rcRanks').dataset.n = String(n);
    $('#rcRanks').innerHTML = order.map((r, k) => `<span class="rc-rpill${k === 0 && this.phase !== 'idle' ? ' first' : ''}" style="--gc:${r.g.color}"><b>${k + 1}위</b><span class="rc-gdot"></span>${esc(r.shortName)}</span>`).join('');
    let tick;
    if (this.phase === 'idle') tick = `${n}개 모둠이 트랙에 나왔어요! 출발! 을 눌러 주세요!`;
    else if (this.phase === 'run' && leader) tick = `${leader.name}${josa(leader.name)} 1등으로 질주 중! 다 같이 응원해요!`;
    else tick = '결승! 최종 순서를 준비하고 있어요!';
    const tk = $('#rcTickerText');
    if (tk && tk.textContent !== tick) tk.textContent = tick;
  }

  /* ───────── 🎡 룰렛 ───────── */
  _paintRouletteHud() {
    const scr = $('#scr-race');
    if (scr) scr.dataset.phase = this.phase;
    const n = this.n;
    const done = this.ranking.map(i => this.racers[i]);
    const left = this.remaining.length;
    let live = '다음은?';
    let tick = '돌리기! 를 눌러 1등부터 차례대로 뽑아요!';
    if (this.phase === 'spin') { live = '두구두구…'; tick = '돌림판이 빙글빙글 돌아가요! 두구두구…'; }
    else if (done.length) {
      const last = done[done.length - 1];
      live = `${done.length}번 ${last.name}!`;
      tick = left ? `${done.length}번은 ${last.name}! 남은 모둠 ${left}개 — 다음 순서를 뽑아요!` : `${done.length}번은 ${last.name}! 순서가 모두 정해졌어요!`;
    }
    if (live !== this._lastLive) { this._lastLive = live; $('#rcLiveText').textContent = live; }
    const key = `${this.phase}|${this.ranking.join(',')}|${this.remaining.join(',')}`;
    if (key === this._lastHud) return;
    this._lastHud = key;
    const ranks = $('#rcRanks');
    ranks.dataset.n = String(n);
    ranks.innerHTML = done.map((r, k) => `<span class="rc-rpill done${k === 0 ? ' first' : ''}" style="--gc:${r.g.color}"><b>${k + 1}번</b><span class="rc-gdot"></span>${esc(r.shortName)}</span>`).join('');
    const tk = $('#rcTickerText');
    if (tk && tk.textContent !== tick) tk.textContent = tick;
    this._paintBoard();
  }

  _buildBoard() {
    const list = $('#rcBoardList');
    if (!list) return;
    list.dataset.n = String(this.n);
    this._paintBoard();
  }
  _paintBoard() {
    const list = $('#rcBoardList');
    if (!list) return;
    let html = '';
    for (let k = 0; k < this.n; k++) {
      const gi = this.ranking[k];
      if (gi != null) {
        const r = this.racers[gi];
        const names = r.g.names.length ? r.g.names.join(' · ') : '(이름 없음)';
        html += `<div class="rc-brow filled n${k + 1}" data-rank="${k + 1}" data-group="${gi + 1}" style="--gc:${r.g.color}">`
          + `<span class="rc-bno">${k + 1}번</span>`
          + `<span class="rc-gchip" style="background:${r.g.color}">${esc(r.g.label)}</span>`
          + `<span class="rc-bnames">${esc(names)}</span></div>`;
      } else {
        html += `<div class="rc-brow pending" data-rank="${k + 1}"><span class="rc-bno">${k + 1}번</span><span class="rc-gchip">?</span><span class="rc-bnames q">아직 안 뽑음</span></div>`;
      }
    }
    list.innerHTML = html;
  }

  _wheelFontSize(m) {
    // 모둠 수(2~8)에 따라 원판 안 글씨 크기를 자동으로 — 칸 호 길이에 맞춘다
    const rLabel = 142;
    const chord = 2 * rLabel * Math.sin(Math.PI / Math.max(1, m));
    let w100 = 260;
    try {
      const cv = $('#rcWheel');
      const ctx = cv ? cv.getContext('2d') : null;
      if (ctx) { ctx.save(); ctx.font = '400 100px Mapo, "Noto Color Emoji", sans-serif'; w100 = ctx.measureText(`${Math.max(2, m)}모둠`).width || 260; ctx.restore(); }
    } catch (e) { /* 무시 */ }
    return Math.round(clamp(100 * (chord * 0.88) / w100, 18, 56));
  }

  _drawWheel() {
    const cv = $('#rcWheel');
    if (!cv) return;
    const S = 2;
    if (cv.width !== WHEEL_BOX.size * S) { cv.width = WHEEL_BOX.size * S; cv.height = WHEEL_BOX.size * S; }
    const ctx = cv.getContext('2d');
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.clearRect(0, 0, WHEEL_BOX.size, WHEEL_BOX.size);
    const C = WHEEL_C, R = WHEEL_R;
    const rem = this.remaining;
    const m = rem.length;

    // 바깥 흰 링
    ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#D5EBFF'; ctx.stroke();
    // 전구 점 28개
    const bulbs = ['#FFD166', '#FF8A8A', '#6EC1FF', '#6EDBA6', '#C5A3FF'];
    for (let i = 0; i < 28; i++) {
      const a = -Math.PI / 2 + i * (Math.PI * 2 / 28);
      const x = C + Math.cos(a) * (R - 15), y = C + Math.sin(a) * (R - 15);
      ctx.beginPath(); ctx.arc(x, y, 6.4, 0, Math.PI * 2);
      ctx.fillStyle = bulbs[i % bulbs.length]; ctx.fill();
      ctx.lineWidth = 2.2; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
      ctx.beginPath(); ctx.arc(x - 1.9, y - 1.9, 2.1, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill();
    }
    // 모둠 칸 (색 + 모둠 이름만 — 동물 그림 없음)
    if (m > 0) {
      const slice = (Math.PI * 2) / m;
      const RW = R - 30;
      const seg = slice;
      for (let k = 0; k < m; k++) {
        const gi = rem[k];
        const g = this.groups[gi];
        const mid = -Math.PI / 2 + this.rot + (k + 0.5) * seg;
        const a0 = mid - seg / 2, a1 = mid + seg / 2;
        ctx.beginPath(); ctx.moveTo(C, C); ctx.arc(C, C, RW, a0, a1); ctx.closePath();
        ctx.fillStyle = g.color; ctx.fill();
        ctx.lineWidth = 4; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
        // 입체감 — 가장자리 그라데이션
        const grd = ctx.createLinearGradient(C + Math.cos(a0) * RW, C + Math.sin(a0) * RW, C + Math.cos(a1) * RW, C + Math.sin(a1) * RW);
        grd.addColorStop(0, 'rgba(255,255,255,.22)'); grd.addColorStop(0.55, 'rgba(255,255,255,0)'); grd.addColorStop(1, 'rgba(0,0,0,.10)');
        ctx.beginPath(); ctx.moveTo(C, C); ctx.arc(C, C, RW, a0, a1); ctx.closePath();
        ctx.fillStyle = grd; ctx.fill();
      }
      const fs = this._wheelFontSize(m);
      for (let k = 0; k < m; k++) {
        const gi = rem[k];
        const g = this.groups[gi];
        const mid = -Math.PI / 2 + this.rot + (k + 0.5) * seg;
        ctx.save();
        ctx.translate(C, C);
        ctx.rotate(mid + Math.PI / 2);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `400 ${fs}px Mapo, "Noto Color Emoji", sans-serif`;
        ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(5, fs * 0.2); ctx.strokeStyle = 'rgba(60,34,10,.86)';
        ctx.strokeText(g.label, 0, -142);
        ctx.fillStyle = '#FFFFFF'; ctx.fillText(g.label, 0, -142);
        ctx.restore();
      }
      // 가운데 흰 원 (돌리기 버튼이 위를 덮는다)
      ctx.beginPath(); ctx.arc(C, C, 66, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = '#FFE2A6'; ctx.stroke();
      // 유리 광택
      const gl = ctx.createRadialGradient(C - 60, C - 74, 14, C - 60, C - 74, 176);
      gl.addColorStop(0, 'rgba(255,255,255,.42)'); gl.addColorStop(0.45, 'rgba(255,255,255,.10)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.beginPath(); ctx.arc(C, C, RW, 0, Math.PI * 2); ctx.fillStyle = gl; ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(C, C, 66, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = '#FFE2A6'; ctx.stroke();
    }
  }

  /* 룰렛 돌리기 */
  spin(forceIdx = null) {
    if (this.theme !== 'roulette') return false;
    if (this.phase === 'spin' || this.phase === 'done' || this.phase === 'run') return false;
    const m = this.remaining.length;
    if (m <= 1) return false;
    const slice = (Math.PI * 2) / m;
    const w = (forceIdx != null && forceIdx >= 0 && forceIdx < m) ? Math.floor(forceIdx) : Math.floor(Math.random() * m);
    const jitter = (Math.random() - 0.5) * slice * 0.42;
    const base = -(w + 0.5) * slice + jitter;
    const twoPi = Math.PI * 2;
    const turns = 5 + Math.floor(Math.random() * 2);
    const target = base + Math.ceil((this.rot + turns * twoPi - base) / twoPi) * twoPi;
    const from = this.rot, delta = target - this.rot, dur = this.spinMs;
    this._setPhase('spin');
    const spinBtn = $('#rcSpin');
    spinBtn.disabled = true;
    spinBtn.classList.add('spin-q');      // v2.3 — 회전 중 중앙에 선명한 ?
    spinBtn.textContent = '?';
    this._paintRouletteHud();
    const t0 = performance.now();
    let lastIdx = Math.floor(from / slice);
    let lastTick = 0;
    const step = (now) => {
      if (this.phase !== 'spin') return;
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - t, 3.1);
      this.rot = from + delta * e;
      const idx = Math.floor(this.rot / slice);
      if (idx !== lastIdx) {
        lastIdx = idx;
        if (this.soundOn && now - lastTick > 55) { lastTick = now; rouletteTickSound(); }
      }
      this._drawWheel();
      if (t < 1) this._spinRaf = requestAnimationFrame(step);
      else this._spinEnd(w);
    };
    this._spinRaf = requestAnimationFrame(step);
    return true;
  }

  _stopSpin() {
    if (this._spinRaf) cancelAnimationFrame(this._spinRaf);
    this._spinRaf = 0;
  }

  _spinEnd(w) {
    const gi = this.remaining[w];
    this.remaining.splice(w, 1);
    this.ranking.push(gi);
    if (this.soundOn) rouletteWinSound();
    this._setPhase('idle');
    this._drawWheel();
    this._paintRouletteHud();
    const sbEnd = $('#rcSpin');
    sbEnd.classList.remove('spin-q');
    sbEnd.disabled = false;
    sbEnd.textContent = '돌리기!';
    if (this.remaining.length === 1) {
      // 마지막 남은 모둠은 자동으로 마지막 순번 — 결과 모달 없이 보드에 바로 이름까지 표시
      this._setPhase('run');
      $('#rcSpin').disabled = true;
      setTimeout(() => {
        if (this.phase !== 'run' || this.theme !== 'roulette') return;
        const lastGi = this.remaining.pop();
        this.ranking.push(lastGi);
        this._setPhase('done');
        this._drawWheel();
        this._paintRouletteHud();
        if (this.soundOn) raceFanfare();
      }, 900);
    } else if (this.remaining.length === 0) {
      this._setPhase('done');
      this._paintRouletteHud();
    }
    return gi;
  }

  /* ───────── 🏆 콤팩트 결과 모달 (동물 달리기 · 자동차 레이싱) ───────── */
  showResult(orderIdx) {
    const rows = orderIdx.map((gi, k) => {
      const g = this.groups[gi];
      const r = this.racers[gi];
      const mascot = (r && r.m) ? r.m : MASCOTS.animals[gi % 8];
      const names = g.names.length ? g.names.join(' · ') : '(이름 없음)';
      const L = Array.from(names).length || 1;
      const fs = Math.max(13, Math.min(21, Math.floor(430 / Math.max(1, L / 1.7))));
      return `<div class="rc-mrow r${k + 1}" data-rank="${k + 1}" data-group="${gi + 1}" style="--gc:${g.color}">`
        + `<span class="rc-rbadge">${k + 1}위</span>`
        + `<img class="rc-rspr" src="${this._spriteUrl(mascot.file)}" alt="">`
        + `<span class="rc-rgrp">${esc(g.label)} ${esc(mascot.name)}</span>`
        + `<span class="rc-rnames" style="font-size:${fs}px">${esc(names)}</span></div>`;
    }).join('');
    $('#rcRows').innerHTML = rows;
    const first = orderIdx[0];
    const g1 = this.groups[first];
    const m1 = (this.racers[first] && this.racers[first].m) || MASCOTS.animals[first % 8];
    $('#rcMFirst').textContent = `1위 ${g1.label} ${m1.name}!`;
    const spr = $('#rcMFirstSpr');
    if (spr) { spr.src = this._spriteUrl(m1.file); spr.alt = `${g1.label} ${m1.name}`; }
    $('#rcResult').hidden = false;
    $('#scr-race').classList.add('showing-result');
    this._setPhase('done');
  }

  hideResult() {
    $('#rcResult').hidden = true;
    $('#scr-race').classList.remove('showing-result');
  }

  /* ───────── 🔙 모둠 뽑기로 ───────── */
  backToPick() {
    this.leave();
    this.onBackToPick();
  }

  /* ───────── 무대 표시(캔버스) — 스타팅대 · 출발선(그리드) · 번호 원 ───────── */
  _clearMarks() {
    const cv = $('#rcTrackCv');
    if (!cv) return;
    cv.width = STAGE_W * 2; cv.height = STAGE_H * 2;
    const ctx = cv.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    this._marks = null;
  }

  _drawTrack() {
    const cv = $('#rcTrackCv');
    if (!cv) return;
    cv.style.display = 'block';
    const S = 2;
    if (cv.width !== STAGE_W * S || cv.height !== STAGE_H * S) { cv.width = STAGE_W * S; cv.height = STAGE_H * S; }
    const ctx = cv.getContext('2d');
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    const theme = this.theme === 'cars' ? 'cars' : 'animals';
    const lanes = LANES[theme];
    const n = this.n;

    const roundRect = (x, y, w, h, r) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y); ctx.closePath();
    };
    const checker = (x0, y0, w, h, size) => {
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x0, y0, w, h);
      ctx.fillStyle = '#2A3340';
      const k0 = Math.floor(x0 / size), k1 = Math.ceil((x0 + w) / size);
      const r0 = Math.floor(y0 / size), r1 = Math.ceil((y0 + h) / size);
      for (let ry = r0; ry < r1; ry++) for (let kx = k0; kx < k1; kx++) if ((kx + ry) % 2 === 0) ctx.fillRect(kx * size, ry * size, size, size);
      ctx.restore();
    };

    const marks = { type: theme === 'cars' ? 'grid' : 'blocks', startLine: null, lanes: [], numbers: [] };

    // 레인 번호 원 (왼쪽 가장자리)
    for (let i = 0; i < n; i++) {
      const r = this.racers[i];
      const bx = 54, cy = r.y - DROP_Y;
      ctx.beginPath(); ctx.arc(bx, cy, 16.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = r.g.color; ctx.stroke();
      ctx.fillStyle = '#22384F'; ctx.font = '400 21px Mapo, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), bx, cy + 1);
      marks.numbers.push({ i, x: bx, y: cy });
    }

    if (theme === 'animals') {
      // 🐾 동물 달리기 — 왼쪽 트랙에 스타팅대 (흰 받침 + 모둠 색 발판 두 개)
      for (let i = 0; i < n; i++) {
        const r = this.racers[i];
        const bx = r.x0 - 76, by = r.y - DROP_Y + 20;      // 출발하는 친구 바로 뒤(왼쪽)에 놓인 스타팅대
        // 받침 그림자
        ctx.beginPath(); ctx.ellipse(bx, by + 12, 40, 7, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(60,30,10,.22)'; ctx.fill();
        // 흰 받침대
        roundRect(bx - 42, by + 2, 84, 12, 6);
        ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(70,45,20,.4)'; ctx.stroke();
        // 모둠 색 띠
        roundRect(bx - 34, by + 5.5, 68, 4, 2);
        ctx.fillStyle = r.g.color; ctx.fill();
        // 발판 두 개 (비스듬히 세운 스타팅 블록)
        const blk = (x, y, w, h, tilt) => {
          ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
          roundRect(-w / 2, -h, w, h, 4);
          ctx.fillStyle = r.g.color; ctx.fill();
          ctx.lineWidth = 2.6; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
          ctx.restore();
        };
        blk(bx - 22, by + 2, 20, 20, -0.34);
        blk(bx + 9, by + 2, 20, 16, -0.34);
        marks.lanes.push({ i, x: bx, y: by + 2, color: r.g.color });
      }
    } else {
      // 🏎️ 자동차 레이싱 — v2.0: 수직 체커 출발선 하나만 (차 위 흰 ㄱ자 그리드선 제거)
      const sx = 112, sw = 28;
      const top = lanes[laneIndexFor(0, n)] - DROP_Y - 46;
      const bot = lanes[laneIndexFor(n - 1, n)] - DROP_Y + 54;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
      checker(sx, top, sw, bot - top, 10);
      ctx.restore();
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeRect(sx, top, sw, bot - top);
      marks.startLine = { x: sx, w: sw, top, bottom: bot };
      for (let i = 0; i < n; i++) {
        const r = this.racers[i];
        marks.lanes.push({ i, x: r.x0, y: r.y - DROP_Y });
      }
    }
    this._marks = marks;
  }

  /* ───────── 이벤트 연결 ───────── */
  _bind() {
    $('#rcBack').addEventListener('click', () => this.backToPick());
    $('#rcThemes').addEventListener('click', e => {
      const b = e.target.closest('button[data-theme]');
      if (b) this.setTheme(b.dataset.theme);
    });
    $('#rcSound').addEventListener('click', () => {
      this.soundOn = !this.soundOn;
      this._saveState();
      setGameSound(this.soundOn);
      this._syncThemeUI();
    });
    $('#rcGo').addEventListener('click', () => this.start());
    $('#rcAgain').addEventListener('click', () => this.reset(true));
    $('#rcSpin').addEventListener('click', () => this.spin());
    const hide = () => this.hideResult();
    $('#rcClose').addEventListener('click', hide);
    $('#rcRetryX').addEventListener('click', hide);
    $('#rcRetry').addEventListener('click', () => {
      this.hideResult();
      if (this.theme === 'roulette') { this.reset(true); return; }
      this.reset(false);
      this.start();
    });
  }

  setTheme(t) {
    if (!THEMES.includes(t) || t === this.theme) return;
    this.theme = t;
    this._saveState();
    this._stopRace();
    this._stopSpin();
    this._leadIdx = -2;
    if (t === 'roulette') {
      this.guest.leave();
      this._syncThemeUI();
      this.reset(true);
    } else {
      this._syncThemeUI();
      this._enterGuest();
    }
  }

  /* ───────── 테스트·디버그용 ───────── */
  state() {
    const race = this._race;
    const gs = (this.theme !== 'roulette' && this.guest) ? this.guest.state() : null;
    return {
      theme: this.theme, phase: gs ? (gs.status === 'running' ? 'run' : gs.status === 'countdown' ? 'countdown' : gs.status === 'done' ? 'done' : 'idle') : this.phase, n: this.n, guest: gs,
      groups: (this.groups || []).map(g => ({ label: g.label, color: g.color, names: g.names.slice() })),
      racers: this.racers.map(r => ({ i: r.i, name: r.name, p: +r.p.toFixed(4), finished: r.finished, rank: r.rank, y: r.y, x0: r.x0, scale: r.scale, laneIdx: r.li })),
      order: this._rankingNow().map(r => r.i),
      finishOrder: this.finishOrder.slice(),
      ranking: this.ranking.slice(), remaining: this.remaining.slice(),
      leadIdx: this._leadIdx, rot: this.rot, sound: this.soundOn,
      scenario: race ? race.scenario : null,
      scenarioName: race ? SCENARIO_NAME[race.scenario] : null,
      winner: race ? race.winner : null,
      leadChanges: race ? race.leadChanges : null,
      finalRank: race ? race.finalRank.slice() : null,
      marks: this._marks,
      modal: $('#rcResult') && !$('#rcResult').hidden ? {
        first: $('#rcMFirst').textContent,
        rows: Array.from($('#rcRows').querySelectorAll('.rc-mrow')).map(c => ({ rank: Number(c.dataset.rank), group: Number(c.dataset.group), text: c.textContent.trim() })),
      } : null,
      board: $('#rcBoardList') ? Array.from($('#rcBoardList').querySelectorAll('.rc-brow')).map(c => ({ cls: c.className, text: c.textContent.replace(/\s+/g, ' ').trim() })) : [],
      wheelFont: this.theme === 'roulette' ? this._wheelFontSize(Math.max(1, this.remaining.length)) : null,
    };
  }
  setFast(raceMs, spinMs) {
    if (raceMs) this.targetMs = Math.max(300, Number(raceMs));
    if (spinMs) this.spinMs = Math.max(200, Number(spinMs));
  }
  /* 테스트: 지금 진행률 순서대로 결승 처리 */
  finishNow() {
    if (this.phase !== 'run') return null;
    const race = this._race;
    let order;
    if (race && race.finalRank) {
      order = Array.from({ length: this.racers.length }, (_, i) => i).sort((a, b) => race.finalRank[a] - race.finalRank[b]);
    } else {
      order = this._rankingNow().map(r => r.i);
    }
    this._setPhase('run');
    this.finishOrder = order.slice();
    this.racers.forEach(r => { r.p = 1; r.finished = true; r.rank = order.indexOf(r.i) + 1; r.el.classList.remove('run', 'boost'); this._placeRacer(r); });
    this._finishRace();
    return order;
  }
  /* 테스트: 룰렛을 한 번에 결과까지 */
  spinNow(forceIdx = 0) {
    if (this.theme !== 'roulette' || this.phase === 'spin' || this.phase === 'done' || this.phase === 'run') return null;
    const m = this.remaining.length;
    if (m <= 1) return null;
    const w = clamp(Math.floor(forceIdx), 0, m - 1);
    const slice = (Math.PI * 2) / m;
    const base = -(w + 0.5) * slice;
    const twoPi = Math.PI * 2;
    this.rot = base + Math.ceil((this.rot + twoPi - base) / twoPi) * twoPi;
    this._setPhase('spin');
    this._drawWheel();
    return this._spinEnd(w);
  }
}

/* 시나리오 확률 분포 샘플 (검증용) */
export function sampleScenarios(n, count = 1000, rng = Math.random) {
  const out = { n, count, scenarios: { comeback: 0, thriller: 0, wire: 0 }, winners: new Array(n).fill(0), leadChanges: [], violations: 0, names: SCENARIO_NAME };
  for (let k = 0; k < count; k++) {
    const r = generateRace(n, rng);
    out.scenarios[r.scenario] += 1;
    out.winners[r.winner] += 1;
    out.leadChanges.push(r.leadChanges);
    let ok = true;
    if (r.scenario === 'comeback') ok = r.leaders[65] !== r.winner && r.leaders[80] !== r.winner && r.leaders[100] === r.winner;
    else if (r.scenario === 'thriller') ok = r.leadChanges >= 4 && r.leadChanges <= 6 && r.leaders[100] === r.winner;
    else { for (let m = 6; m <= 100; m++) if (r.leaders[m] !== r.winner) { ok = false; break; } if (r.leadChanges !== 0) ok = false; }
    if (!ok) out.violations += 1;
  }
  return out;
}
export function scenarioEngine() { return { generateRace, sampleScenarios, progressAt, SCENARIO_NAME, SCENARIO_PROB }; }
