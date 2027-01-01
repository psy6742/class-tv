/* race.js — 🏁 순서 정하기 (모둠 뽑기 → 🐾 동물 달리기 · 🏎️ 레이싱 · 🎡 룰렛 → 🎉 결승! 최종 순서)
   v1.8: 모둠 뽑기에서 ‘🏁 순서 정하기’로 들어오면 지금 모둠 배정 그대로 순서를 정한다.
   · 동물 달리기 / 레이싱 — 스타디움 배경(하늘·관중석·만국기·결승 아치) 위에 캔버스로 그린 트랙,
     물감풍 스프라이트가 2~8모둠 엎치락뒤치락 달리고, 선두에 👑 배지·LIVE 전광판·응원 티커가 따라온다.
   · 룰렛 — 배경의 무대 위에 남은 모둠으로 나뉜 돌림판(캔버스)을 그리고, 한 칸씩 멈춰 순위 보드에 쌓는다.
   · 모든 모둠이 결승하면 🎉 최종 순서 카드(1~N등 · 학생 이름 전원)를 보여 준다. */
import { $, $$, esc, clamp } from './util.js';
import { raceStartSound, rouletteTickSound, rouletteWinSound, raceFanfare } from './audio.js';

const STORE_KEY = 'class-tv:race';

/* 모둠 색 (모둠 뽑기 6색 + 7·8모둠용 2색) */
export const RACE_COLORS = ['#FF7E9D', '#3FA5F5', '#25BC92', '#F2A12E', '#9478FF', '#EF6685', '#F3C02E', '#2FB5C8'];

/* 모둠 마스코트 — 1~6모둠은 기본 동물/자동차, 7·8모둠은 색을 바꾼 친구(색조 변환) */
export const MASCOTS = {
  animals: [
    { key: 'rabbit', name: '토끼', file: 'animal-1-rabbit' },
    { key: 'dog', name: '강아지', file: 'animal-2-dog' },
    { key: 'cat', name: '고양이', file: 'animal-3-cat' },
    { key: 'squirrel', name: '다람쥐', file: 'animal-4-squirrel' },
    { key: 'panda', name: '판다', file: 'animal-5-panda' },
    { key: 'fox', name: '여우', file: 'animal-6-fox' },
    { key: 'catpink', name: '분홍 고양이', file: 'animal-7-cat-pink' },
    { key: 'squirrelsky', name: '하늘 다람쥐', file: 'animal-8-squirrel-sky' },
  ],
  cars: [
    { key: 'pink', name: '핑크카', file: 'car-1-pink' },
    { key: 'blue', name: '블루카', file: 'car-2-blue' },
    { key: 'green', name: '그린카', file: 'car-3-green' },
    { key: 'orange', name: '오렌지카', file: 'car-4-orange' },
    { key: 'purple', name: '퍼플카', file: 'car-5-purple' },
    { key: 'red', name: '레드카', file: 'car-6-red' },
    { key: 'yellow', name: '옐로카', file: 'car-7-yellow' },
    { key: 'mint', name: '민트카', file: 'car-8-mint' },
  ],
};
export const THEMES = ['animals', 'cars', 'roulette'];
export const THEME_NAME = { animals: '동물 달리기', cars: '레이싱', roulette: '룰렛' };
export const THEME_EMOJI = { animals: '🐾', cars: '🏎️', roulette: '🎡' };
export const MEDALS = ['🥇', '🥈', '🥉'];

const SPRITE_DIR = 'assets/race/';
const BG_FILE = { animals: 'assets/race/bg-animals.webp', cars: 'assets/race/bg-cars.webp', roulette: 'assets/race/bg-roulette.webp' };

/* 설계 좌표(1600×900) — 트랙 캔버스는 y=TRACK_TOP 부터 아래를 덮는다.
   배경 그림은 위로 BG_SHIFT 만큼 올려 그려서, 그림 속에 그려진 캐릭터가 있던 아래쪽을 트랙 패널이 가린다. */
const BG_SHIFT = 40;
const TRACK_TOP = { animals: 460, cars: 406 };   // 테마마다 배경 그림 속 캐릭터를 덮는 높이
const START_X = 150;                              // 출발선 맨 앞(가장 가까운 레인) 위치
const FINISH_X = 1170;
/* 트랙 캔버스 안에서 결승 아치 기둥을 이어 그릴 위치 (배경의 체크 아치 다리와 이어짐) */
const PILLARS = {
  animals: [[851, 946], [1410, 1509]],
  cars: [[980, 1068], [1442, 1540]],
};
const FINISH_STRIP = [FINISH_X - 24, FINISH_X + 24];

/* 룰렛 돌림판 — 배경(roulette.png)에 그려진 돌림판을 정확히 덮는 원 */
const WHEEL_BOX = { left: 155, top: 81, size: 740 };
const WHEEL_C = { x: 370, y: 370 };     // 캔버스 안 중심 (= 화면 525, 451)
const WHEEL_R = 356;                      // 바깥 금테 반지름
const WHEEL_SLICE_R = 308;                // 칸(조각) 반지름
const WHEEL_HUB_R = 110;

function josa(name) {
  const s = String(name || '').trim();
  if (!s) return '가';
  const c = s.charCodeAt(s.length - 1);
  if (c >= 0xAC00 && c <= 0xD7A3) return ((c - 0xAC00) % 28) > 0 ? '이' : '가';
  return '가';
}
function pad2(n) { return n < 10 ? '0' + n : String(n); }

export class RaceScreen {
  constructor({ getGroups, onBackToPick } = {}) {
    this.getGroups = getGroups || (() => []);
    this.onBackToPick = onBackToPick || (() => {});
    this.theme = 'animals';
    this.soundOn = true;
    this.phase = 'idle';            // idle | run | spin | done
    this.racers = [];
    this.finishOrder = [];
    this.remaining = [];            // 룰렛 — 아직 안 뽑힌 모둠 index
    this.ranking = [];              // 룰렛 — 뽑힌 순서
    this.rot = 0;
    this.targetMs = 9500;           // 달리기 목표 시간 (테스트에서 줄일 수 있다)
    this.spinMs = 5200;             // 룰렛 회전 시간
    this._raf = 0;
    this._spinRaf = 0;
    this._img = new Map();
    this._lastHud = '';
    this._lastLive = '';
    this._loadState();
    this._bind();
  }

  /* ───────── 저장 (테마 · 효과음) ───────── */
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
    this.reset(true);
  }
  leave() {
    this._stopRace();
    this._stopSpin();
    $('#rcResult').hidden = true;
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
    const bg = $('#rcBg');
    if (bg) bg.style.backgroundImage = `url("${BG_FILE[this.theme]}")`;
    const isR = this.theme === 'roulette';
    $('#rcWheelBox').hidden = !isR;
    $('#rcBoard').hidden = !isR;
    $('#rcRunners').hidden = isR;
    $('#rcTrackCv').style.display = isR ? 'none' : 'block';
    $('#rcGo').hidden = isR;
    $('#rcAgainLabel').textContent = isR ? '처음부터' : '다시 뽑기';
    const badge = $('#rcBadgeText');
    if (badge) badge.textContent = `${this.n}개 모둠 · ${THEME_NAME[this.theme]}`;
  }

  /* ───────── 처음 상태로 ───────── */
  reset(rebuild = true) {
    this._stopRace();
    this._stopSpin();
    $('#rcResult').hidden = true;
    $('#scr-race').classList.remove('showing-result');
    this.phase = 'idle';
    this.finishOrder = [];
    this.ranking = [];
    this.rot = 0;
    this._lastHud = ''; this._lastLive = '';
    if (rebuild || !this.racers.length) this._buildRacers();
    else this.racers.forEach(r => { r.p = 0; r.finished = false; r.el.classList.remove('run', 'boost', 'lead'); });
    this.remaining = this.groups.map(g => g.i);
    if (this.theme === 'roulette') {
      this._buildBoard();
      this._drawWheel();
    } else {
      this._drawTrack();
      this.racers.forEach(r => this._placeRacer(r));
    }
    this._paintHud();
    $('#rcSpin').disabled = false;
    $('#rcSpin').textContent = '돌리기!';
    $('#rcGo').disabled = false;
  }

  /* ───────── 🐾🏎️ 달리기 — 레이서 만들기 ───────── */
  _mascotOf(i) {
    const list = MASCOTS[this.theme === 'roulette' ? 'animals' : this.theme] || MASCOTS.animals;
    return list[i % list.length];
  }
  _spriteUrl(file) { return `${SPRITE_DIR}${file}.webp`; }

  _band(theme) {
    return theme === 'cars'
      ? { top: 514, bottom: 702, sTop: 0.68, sBot: 1.0, base: 138 }
      : { top: 520, bottom: 700, sTop: 0.68, sBot: 1.0, base: 124 };
  }

  _buildRacers() {
    const box = $('#rcRunners');
    box.innerHTML = '';
    this.racers = [];
    const n = this.n;
    const theme = this.theme === 'cars' ? 'cars' : 'animals';
    const band = this._band(theme);
    for (let i = 0; i < n; i++) {
      const g = this.groups[i];
      const m = MASCOTS[theme][i % MASCOTS[theme].length];
      const t = n > 1 ? i / (n - 1) : 0.5;
      const scale = band.sTop + (band.sBot - band.sTop) * t;
      const y = band.top + (band.bottom - band.top) * t;      // 발(바닥) 기준선
      const w = Math.round(band.base * scale);
      const h = w;
      const el = document.createElement('div');
      el.className = 'rc-runner';
      el.dataset.i = String(i);
      el.dataset.group = String(g.i);
      el.style.width = w + 'px';
      el.style.height = h + 'px';
      el.style.zIndex = String(10 + i);
      el.innerHTML = `<div class="rc-tag" style="background:${g.color}"><span class="rc-crown">👑</span><b>${esc(g.label)}</b><span class="rc-tag-m">${esc(m.name)}</span></div>`
        + `<div class="rc-puff"><i></i><i></i><i></i></div>`
        + `<img class="rc-spr" src="${this._spriteUrl(m.file)}" alt="${esc(g.label)} ${esc(m.name)}" draggable="false">`;
      box.appendChild(el);
      const x0 = START_X + (n - 1 - i) * 58;
      this.racers.push({
        i, g, m, el, w, h, y, scale, x0,
        tagEl: el.querySelector('.rc-tag'),
        p: 0, finished: false, rank: 0,
        name: `${g.label} ${m.name}`, shortName: g.label,
      });
    }
  }

  _placeRacer(r) {
    const x = r.x0 + (FINISH_X - r.x0) * r.p;
    r.el.style.transform = `translate(${(x - r.w / 2).toFixed(1)}px, ${(r.y - r.h).toFixed(1)}px)`;
  }

  /* ───────── 🏁 출발! ───────── */
  start() {
    if (this.theme === 'roulette') return;
    if (this.phase === 'run') return;
    if (this.phase === 'done') this.reset(false);
    if (!this.racers.length) this._buildRacers();
    this.phase = 'run';
    this.finishOrder = [];
    this.racers.forEach(r => {
      r.p = 0; r.finished = false; r.rank = 0;
      r.T = this.targetMs * (0.84 + Math.random() * 0.22) / 1000;     // 목표 결승 시간(초)
      r.w1 = 1.0 + Math.random() * 0.9;
      r.w2 = 2.3 + Math.random() * 1.8;
      r.ph1 = Math.random() * 6.283;
      r.ph2 = Math.random() * 6.283;
      r.burstUntil = 0;
      r.nextBurst = 0.5 + Math.random() * 1.1;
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
  }

  _tickRace(now) {
    const dt = clamp((now - this._last) / 1000, 0, 0.06);
    this._last = now;
    const t = (now - this.t0) / 1000;
    const T = this.targetMs / 1000;
    let anyRunning = false;
    for (const r of this.racers) {
      if (r.finished) continue;
      anyRunning = true;
      // 돌발 부스터 — 가끔씩 확 치고 나간다 (엎치락뒤치락)
      if (t > r.nextBurst && t < T * 0.86) {
        r.burstUntil = t + 0.5 + Math.random() * 0.45;
        r.nextBurst = t + 0.9 + Math.random() * 1.5;
        r.el.classList.add('boost');
      }
      if (r.burstUntil && t > r.burstUntil) { r.burstUntil = 0; r.el.classList.remove('boost'); }
      const wave = 0.5 * Math.sin(r.w1 * t + r.ph1) + 0.3 * Math.sin(r.w2 * t + r.ph2);
      const boost = r.burstUntil ? 0.8 : 0;
      const base = 1 / r.T;
      const catchUp = (t / T - r.p) * 0.24;             // 시간표보다 뒤처지면 따라잡는 힘
      let v = base * (1 + wave + boost) + catchUp;
      if (v < base * 0.3) v = base * 0.3;
      if (t > T * 1.5) v += (0.9 / T) + (t - T * 1.5) * (0.5 / T);   // 오래 끌면 마무리
      r.p += v * dt;
      if (r.p >= 1) {
        r.p = 1;
        r.finished = true;
        r.rank = this.finishOrder.length + 1;
        this.finishOrder.push(r.i);
        r.el.classList.remove('run', 'boost');
      }
      this._placeRacer(r);
    }
    this._paintRaceHud();
    if (!anyRunning || this.finishOrder.length >= this.racers.length) this._finishRace();
  }

  _finishRace() {
    if (this.phase !== 'run') return;
    this.phase = 'done';
    this._stopRace();
    this.racers.forEach(r => { r.el.classList.remove('run', 'boost'); r.el.classList.remove('lead'); });
    if (this.soundOn) raceFanfare();
    this._paintRaceHud();
    setTimeout(() => { if (this.phase === 'done' && this.theme !== 'roulette') this.showResult(this.finishOrder.slice()); }, 700);
  }

  _stopRace() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  /* 지금 순위 (끝난 사람은 결승 순서대로, 나머지는 진행률 순) */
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
    // LIVE 전광판
    let live;
    if (this.phase === 'idle') live = '출발 준비!';
    else if (leader && (this.phase === 'run' ? leader.p > 0.001 : true)) live = `1위 ${leader.name}!`;
    else live = '출발 준비!';
    if (live !== this._lastLive) { this._lastLive = live; $('#rcLiveText').textContent = live; }
    // 리더 왕관 배지
    const leadIdx = this.phase === 'idle' ? -1 : (leader ? leader.i : -1);
    if (this._leadIdx !== leadIdx) {
      this._leadIdx = leadIdx;
      this.racers.forEach(r => r.el.classList.toggle('lead', r.i === leadIdx));
    }
    // 티커 + 순위 알약
    const key = `${this.phase}|${order.map(r => r.i).join(',')}`;
    if (key === this._lastHud) return;
    this._lastHud = key;
    $('#rcRanks').dataset.n = String(n);
    $('#rcRanks').innerHTML = order.map((r, k) => `<span class="rc-rpill${k === 0 && this.phase !== 'idle' ? ' first' : ''}" style="--gc:${r.g.color}"><b>${k + 1}위</b>${esc(r.shortName)}</span>`).join('');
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
      live = `${done.length}등 ${last.name}!`;
      tick = left ? `${done.length}등은 ${last.name}! 남은 모둠 ${left}개 — 다음 순서를 뽑아요!` : `${done.length}등은 ${last.name}!`;
    }
    if (live !== this._lastLive) { this._lastLive = live; $('#rcLiveText').textContent = live; }
    const key = `${this.phase}|${this.ranking.join(',')}|${this.remaining.join(',')}`;
    if (key === this._lastHud) return;
    this._lastHud = key;
    const ranks = $('#rcRanks');
    ranks.dataset.n = String(n);
    ranks.innerHTML = done.map((r, k) => `<span class="rc-rpill done" style="--gc:${r.g.color}"><b>${k + 1}등</b>${esc(r.shortName)}</span>`).join('');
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
        html += `<div class="rc-brow on" data-rank="${k + 1}" style="--gc:${r.g.color}"><span class="rc-bno">${k < 3 ? MEDALS[k] : (k + 1) + '등'}</span><b>${esc(r.name)}</b><img src="${this._spriteUrl(r.m.file)}" alt=""></div>`;
      } else {
        html += `<div class="rc-brow"><span class="rc-bno">${k + 1}등</span><b class="q">?</b></div>`;
      }
    }
    list.innerHTML = html;
  }

  _wheelImg(file) {
    const url = this._spriteUrl(file);
    if (this._img.has(url)) return this._img.get(url);
    const im = new Image();
    im.src = url;
    this._img.set(url, im);
    return im;
  }

  _drawWheel() {
    const cv = $('#rcWheel');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const S = 2;
    if (cv.width !== WHEEL_BOX.size * S) { cv.width = WHEEL_BOX.size * S; cv.height = WHEEL_BOX.size * S; }
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.clearRect(0, 0, WHEEL_BOX.size, WHEEL_BOX.size);
    const cx = WHEEL_C.x, cy = WHEEL_C.y;
    const rem = this.remaining;
    const m = rem.length;

    // 바깥 금테
    const grad = ctx.createLinearGradient(cx - WHEEL_R, cy - WHEEL_R, cx + WHEEL_R, cy + WHEEL_R);
    grad.addColorStop(0, '#FFF0A0'); grad.addColorStop(0.45, '#F7C53E'); grad.addColorStop(1, '#D98A16');
    ctx.beginPath(); ctx.arc(cx, cy, WHEEL_R, 0, Math.PI * 2); ctx.fillStyle = grad; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#A9660E'; ctx.stroke();
    // 전구 24개
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2 + this.rot * 0.0;
      const bx = cx + Math.cos(a) * (WHEEL_R - 19), by = cy + Math.sin(a) * (WHEEL_R - 19);
      ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI * 2); ctx.fillStyle = k % 2 ? '#FFFBE0' : '#FFE57A'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(210,150,30,.75)'; ctx.stroke();
    }
    // 안쪽 어두운 테
    ctx.beginPath(); ctx.arc(cx, cy, WHEEL_SLICE_R + 7, 0, Math.PI * 2); ctx.fillStyle = '#B97412'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#8F560C'; ctx.stroke();

    if (m > 0) {
      const slice = (Math.PI * 2) / m;
      for (let k = 0; k < m; k++) {
        const gi = rem[k];
        const g = this.groups[gi];
        const a0 = -Math.PI / 2 + this.rot + k * slice;
        const a1 = a0 + slice;
        // 칸 색 (모둠 색 → 밝은 쪽 그라데이션)
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, WHEEL_SLICE_R, a0, a1); ctx.closePath();
        const rg = ctx.createRadialGradient(cx, cy, WHEEL_HUB_R, cx, cy, WHEEL_SLICE_R);
        rg.addColorStop(0, this._lighten(g.color, 0.28));
        rg.addColorStop(0.55, g.color);
        rg.addColorStop(1, this._darken(g.color, 0.12));
        ctx.fillStyle = rg; ctx.fill();
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.stroke();
      }
      // 칸마다 모둠 이름 + 마스코트
      for (let k = 0; k < m; k++) {
        const gi = rem[k];
        const g = this.groups[gi];
        const r = this.racers[gi] || { m: MASCOTS.animals[gi % 8], name: `${g.label}` };
        const mascot = r.m || this._mascotOf(gi);
        const mid = -Math.PI / 2 + this.rot + (k + 0.5) * slice;
        const lx = cx + Math.cos(mid) * (WHEEL_SLICE_R - 74);
        const ly = cy + Math.sin(mid) * (WHEEL_SLICE_R - 74);
        // 글자 — 칸 바깥쪽(화면과 같은 수평 방향이라 읽기 쉽다)
        ctx.save();
        ctx.font = '400 43px Mapo, "Noto Color Emoji", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(40,20,60,.6)';
        ctx.strokeText(g.label, lx, ly);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(g.label, lx, ly);
        ctx.restore();
        // 작은 마스코트 그림 (안쪽)
        const im = this._wheelImg(mascot.file);
        if (im && im.complete && im.naturalWidth) {
          const sz = 96;
          const mx = cx + Math.cos(mid) * (WHEEL_SLICE_R - 158);
          const my = cy + Math.sin(mid) * (WHEEL_SLICE_R - 158);
          ctx.drawImage(im, mx - sz / 2, my - sz / 2, sz, sz);
        }
      }
    }

    // 가운데 허브 (돌리기 버튼이 가운데를 덮는다)
    const hg = ctx.createLinearGradient(cx - WHEEL_HUB_R, cy - WHEEL_HUB_R, cx + WHEEL_HUB_R, cy + WHEEL_HUB_R);
    hg.addColorStop(0, '#FFF2A8'); hg.addColorStop(1, '#E19A1F');
    ctx.beginPath(); ctx.arc(cx, cy, WHEEL_HUB_R, 0, Math.PI * 2); ctx.fillStyle = hg; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#A9660E'; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, WHEEL_HUB_R - 18, 0, Math.PI * 2); ctx.fillStyle = '#FFF9EA'; ctx.fill();
  }

  _lighten(hex, f) { return this._mix(hex, '#FFFFFF', f); }
  _darken(hex, f) { return this._mix(hex, '#000000', f); }
  _mix(a, b, f) {
    const pa = this._hex(a), pb = this._hex(b);
    const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * f));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  _hex(h) {
    const s = String(h || '#888888').replace('#', '');
    const v = s.length === 3 ? s.split('').map(c => c + c).join('') : s;
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }

  /* 룰렛 돌리기 */
  spin(forceIdx = null) {
    if (this.theme !== 'roulette') return false;
    if (this.phase === 'spin' || this.phase === 'done') return false;
    const m = this.remaining.length;
    if (m <= 1) return false;
    const slice = (Math.PI * 2) / m;
    const w = (forceIdx != null && forceIdx >= 0 && forceIdx < m) ? Math.floor(forceIdx) : Math.floor(Math.random() * m);
    // 포인터(12시)가 칸 한가운데를 가리키도록: rot ≡ -(w+0.5)*slice (+ 살짝 흔들림)
    const jitter = (Math.random() - 0.5) * slice * 0.5;
    const base = -(w + 0.5) * slice + jitter;
    const twoPi = Math.PI * 2;
    const turns = 5 + Math.floor(Math.random() * 2);
    const target = base + Math.ceil((this.rot + turns * twoPi - base) / twoPi) * twoPi;
    const from = this.rot, delta = target - this.rot, dur = this.spinMs;
    this.phase = 'spin';
    $('#rcSpin').disabled = true;
    $('#rcSpin').textContent = '…';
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
    const r = this.racers[gi];
    if (this.soundOn) rouletteWinSound();
    this.phase = 'idle';
    this._drawWheel();
    this._paintRouletteHud();
    $('#rcSpin').disabled = false;
    $('#rcSpin').textContent = '돌리기!';
    if (this.remaining.length === 1) {
      // 마지막 남은 모둠은 자동으로 마지막 순위
      this.phase = 'run';
      $('#rcSpin').disabled = true;
      setTimeout(() => {
        if (this.phase !== 'run' || this.theme !== 'roulette') return;
        const lastGi = this.remaining.pop();
        this.ranking.push(lastGi);
        this._paintRouletteHud();
        this.phase = 'done';
        this._stopSpin();
        setTimeout(() => { if (this.phase === 'done' && this.theme === 'roulette') this.showResult(this.ranking.slice()); }, 650);
      }, 900);
    } else if (this.remaining.length === 0) {
      this.phase = 'done';
      this.showResult(this.ranking.slice());
    }
    return gi;
  }

  /* ───────── 🎉 결승! 최종 순서 ───────── */
  showResult(orderIdx) {
    const cards = $('#rcCards');
    const n = orderIdx.length;
    const cols = n <= 2 ? n : n <= 4 ? n : n <= 6 ? 3 : 4;
    const rows = Math.ceil(n / cols);
    cards.dataset.cols = String(cols);
    cards.dataset.rows = String(rows);
    cards.style.gridTemplateColumns = `repeat(${cols}, minmax(0,1fr))`;
    cards.style.gridTemplateRows = `repeat(${rows}, minmax(0,1fr))`;
    const maxNames = Math.max(...orderIdx.map(i => this.groups[i].names.length), 1);
    const baseFs = rows === 1 ? (maxNames <= 4 ? 64 : maxNames <= 6 ? 56 : maxNames <= 8 ? 50 : 44)
      : cols >= 4 ? (maxNames <= 3 ? 44 : 38) : (maxNames <= 4 ? 48 : 42);
    cards.innerHTML = orderIdx.map((gi, k) => {
      const g = this.groups[gi];
      const r = this.racers[gi];
      const mascot = (r && r.m) ? r.m : this._mascotOf(gi);
      const medal = MEDALS[k] || `${k + 1}등`;
      const names = g.names.length ? g.names.map(nm => `<span>${esc(nm)}</span>`).join('') : '<span class="none">(이름 없음)</span>';
      return `<div class="rc-card" data-rank="${k + 1}" data-group="${gi + 1}" style="--gc:${g.color}">`
        + `<div class="rc-chead"><span class="rc-medal${k < 3 ? ' medal' : ''}">${medal}</span><span class="rc-gpill" style="background:${g.color}">${esc(g.label)}</span><span class="rc-gm">${esc(mascot.name)}</span><img class="rc-cspr" src="${this._spriteUrl(mascot.file)}" alt=""></div>`
        + `<div class="rc-names" style="font-size:${baseFs}px">${names}</div>`
        + `</div>`;
    }).join('');
    // 이름이 카드 밖으로 넘치면 들어오게 글씨를 줄인다
    const fit = () => {
      cards.querySelectorAll('.rc-names').forEach(el => {
        let fs = parseFloat(el.style.fontSize) || baseFs;
        let guard = 0;
        while (el.scrollHeight > el.clientHeight + 1 && fs > 16 && guard++ < 40) { fs -= 1; el.style.fontSize = fs + 'px'; }
      });
    };
    fit();
    $('#rcResult').hidden = false;
    $('#scr-race').classList.add('showing-result');
    const retry = $('#rcRetry');
    if (retry) retry.innerHTML = `<span class="rc-em">🔄</span>${this.theme === 'roulette' ? '다시 돌리기' : '다시 달리기'}`;
    this.phase = 'done';
  }

  /* ───────── 🔙 모둠 뽑기로 ───────── */
  backToPick() {
    this.leave();
    this.onBackToPick();
  }

  /* ───────── 트랙 캔버스 (클레이 · 서킷) ───────── */
  _drawTrack() {
    const cv = $('#rcTrackCv');
    if (!cv) return;
    const theme = this.theme === 'cars' ? 'cars' : 'animals';
    const top = TRACK_TOP[theme] || TRACK_TOP.animals;
    const W = 1600, H = 900 - top;
    cv.style.top = top + 'px'; cv.style.height = H + 'px';
    const S = 2;
    if (cv.width !== W * S || cv.height !== H * S) { cv.width = W * S; cv.height = H * S; }
    const ctx = cv.getContext('2d');
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // 시드 고정 난수 (다시 그려도 같은 결)
    let seed = 20270101;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

    const n = Math.max(1, this.n);
    const band = this._band(theme);
    const laneY = i => (n > 1 ? band.top + (band.bottom - band.top) * (i / (n - 1)) : (band.top + band.bottom) / 2) - top;

    // ── 바탕: 트랙 + 위쪽 잔디 띠 ──
    const grassH = theme === 'cars' ? 22 : 30;
    const gGrad = ctx.createLinearGradient(0, 0, 0, grassH + 8);
    gGrad.addColorStop(0, theme === 'cars' ? '#7FCB58' : '#8FD35E');
    gGrad.addColorStop(1, theme === 'cars' ? '#63B043' : '#6CBC49');
    ctx.fillStyle = gGrad; ctx.fillRect(0, 0, W, grassH);
    // 잔디 풀결
    for (let k = 0; k < 260; k++) {
      const x = rnd() * W, y = 3 + rnd() * (grassH - 6);
      ctx.fillStyle = `rgba(255,255,255,${(0.10 + rnd() * 0.16).toFixed(2)})`;
      ctx.fillRect(x, y, 2 + rnd() * 3, 2);
    }
    ctx.fillStyle = 'rgba(40,90,30,.28)'; ctx.fillRect(0, grassH - 2, W, 3);

    if (theme === 'animals') {
      // 클레이 트랙 (붉은 흙)
      const tGrad = ctx.createLinearGradient(0, grassH, 0, H);
      tGrad.addColorStop(0, '#D97C5F'); tGrad.addColorStop(0.35, '#CE6C4F'); tGrad.addColorStop(1, '#B9543A');
      ctx.fillStyle = tGrad; ctx.fillRect(0, grassH, W, H - grassH);
      // 흙 결
      for (let k = 0; k < 1400; k++) {
        const x = rnd() * W, y = grassH + rnd() * (H - grassH);
        const w = 14 + rnd() * 60, h = 2 + rnd() * 3;
        ctx.fillStyle = rnd() > 0.5 ? `rgba(255,220,200,${(0.03 + rnd() * 0.05).toFixed(3)})` : `rgba(90,30,20,${(0.03 + rnd() * 0.05).toFixed(3)})`;
        ctx.fillRect(x, y, w, h);
      }
      // 레인마다 아주 옅은 명암 (순서 읽기 쉽게)
      for (let i = 0; i < n; i++) {
        const y0 = i === 0 ? grassH : (laneY(i - 1) + laneY(i)) / 2;
        const y1 = i === n - 1 ? H : (laneY(i) + laneY(i + 1)) / 2;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,.05)' : 'rgba(60,20,10,.05)';
        ctx.fillRect(0, y0, W, y1 - y0);
      }
      // 흰 레인 선
      ctx.fillStyle = 'rgba(255,255,255,.86)';
      for (let i = 0; i < n; i++) {
        if (i === n - 1) { ctx.fillRect(0, H - 6, W, 5); continue; }
        const y = (laneY(i) + laneY(i + 1)) / 2;
        ctx.fillRect(0, y - 2, W, 4);
      }
      ctx.fillRect(0, grassH + 2, W, 4);      // 트랙 안쪽 경계선
    } else {
      // 아스팔트 서킷
      const tGrad = ctx.createLinearGradient(0, grassH, 0, H);
      tGrad.addColorStop(0, '#6C727E'); tGrad.addColorStop(0.4, '#5A606C'); tGrad.addColorStop(1, '#474D59');
      ctx.fillStyle = tGrad; ctx.fillRect(0, grassH, W, H - grassH);
      for (let k = 0; k < 1100; k++) {
        const x = rnd() * W, y = grassH + rnd() * (H - grassH);
        ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${(0.015 + rnd() * 0.03).toFixed(3)})` : `rgba(0,0,0,${(0.02 + rnd() * 0.04).toFixed(3)})`;
        ctx.fillRect(x, y, 8 + rnd() * 40, 2 + rnd() * 2);
      }
      // 빨강-흰 커브 (맨 위)
      const cw = 30;
      for (let x = 0, k = 0; x < W; x += cw, k++) {
        ctx.fillStyle = k % 2 ? '#F4F4F4' : '#E5483F';
        ctx.fillRect(x, grassH - 2, cw, 14);
      }
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, grassH + 12, W, 3);
      // 레인마다 아주 옅은 명암
      for (let i = 0; i < n; i++) {
        const y0 = i === 0 ? grassH + 15 : (laneY(i - 1) + laneY(i)) / 2;
        const y1 = i === n - 1 ? H : (laneY(i) + laneY(i + 1)) / 2;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.05)';
        ctx.fillRect(0, y0, W, y1 - y0);
      }
      // 점선 차선
      ctx.strokeStyle = 'rgba(255,255,255,.62)'; ctx.lineWidth = 5; ctx.setLineDash([34, 26]);
      for (let i = 0; i < n - 1; i++) {
        const y = (laneY(i) + laneY(i + 1)) / 2;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, grassH + 22); ctx.lineTo(W, grassH + 22); ctx.stroke();
    }

    // ── 출발선 번호 (트랙 왼쪽 가장자리에 레인 순서대로) ──
    const spacing = n > 1 ? (band.bottom - band.top) / (n - 1) : 44;
    const nr = clamp(spacing * 0.46, 12, 20);
    for (let i = 0; i < n; i++) {
      const y = laneY(i);
      const bx = 40, cy = y - Math.max(16, nr + 6);
      ctx.beginPath(); ctx.arc(bx, cy, nr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.fill();
      ctx.lineWidth = Math.max(3, nr * 0.22); ctx.strokeStyle = this.groups[i].color; ctx.stroke();
      ctx.fillStyle = '#2A3A52'; ctx.font = `400 ${Math.round(nr * 1.3)}px Mapo, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), bx, cy + 1);
    }

    // ── 결승 아치 기둥 (배경 아치와 이어짐) ──
    const sq = 47;
    const checker = (x0, x1, y0, y1, size) => {
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      const k0 = Math.floor(x0 / size), k1 = Math.ceil(x1 / size);
      const r0 = Math.floor(y0 / size), r1 = Math.ceil(y1 / size);
      ctx.fillStyle = '#242A33';
      for (let ry = r0; ry < r1; ry++) {
        for (let kx = k0; kx < k1; kx++) {
          if ((kx + ry) % 2 === 0) ctx.fillRect(kx * size, ry * size, size, size);
        }
      }
    };
    (PILLARS[theme] || PILLARS.animals).forEach(([x0, x1]) => {
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, -4, x1 - x0, H + 4); ctx.clip();
      checker(x0, x1, -sq, H + sq, sq);
      // 기둥 입체감
      const sh = ctx.createLinearGradient(x0, 0, x1, 0);
      sh.addColorStop(0, 'rgba(0,0,0,.22)'); sh.addColorStop(0.22, 'rgba(255,255,255,.16)');
      sh.addColorStop(0.7, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.30)');
      ctx.fillStyle = sh; ctx.fillRect(x0, -4, x1 - x0, H + 4);
      ctx.restore();
      ctx.strokeStyle = 'rgba(20,26,34,.55)'; ctx.lineWidth = 3;
      ctx.strokeRect(x0, -4, x1 - x0, H + 4);
    });

    // ── 결승선 ──
    const [fx0, fx1] = FINISH_STRIP;
    const fs = 24;
    ctx.save();
    ctx.beginPath(); ctx.rect(fx0, grassH, fx1 - fx0, H - grassH); ctx.clip();
    checker(fx0, fx1, grassH - fs, H + fs, fs);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3;
    ctx.strokeRect(fx0, grassH, fx1 - fx0, H - grassH);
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
      this._syncThemeUI();
    });
    $('#rcGo').addEventListener('click', () => this.start());
    $('#rcAgain').addEventListener('click', () => this.reset(true));
    $('#rcSpin').addEventListener('click', () => this.spin());
    $('#rcRetry').addEventListener('click', () => {
      $('#rcResult').hidden = true;
      $('#scr-race').classList.remove('showing-result');
      if (this.theme === 'roulette') this.reset(true);
      else this.reset(false);
    });
    $('#rcToPick').addEventListener('click', () => this.backToPick());
  }

  setTheme(t) {
    if (!THEMES.includes(t) || t === this.theme) return;
    this.theme = t;
    this._saveState();
    this._syncThemeUI();
    this._leadIdx = -2;
    this.reset(true);
  }

  /* ───────── 테스트·디버그용 ───────── */
  state() {
    return {
      theme: this.theme, phase: this.phase, n: this.n,
      groups: (this.groups || []).map(g => ({ label: g.label, color: g.color, names: g.names.slice() })),
      racers: this.racers.map(r => ({ i: r.i, name: r.name, p: +r.p.toFixed(4), finished: r.finished, rank: r.rank, y: r.y, scale: r.scale })),
      order: this._rankingNow().map(r => r.i),
      finishOrder: this.finishOrder.slice(),
      ranking: this.ranking.slice(), remaining: this.remaining.slice(),
      leadIdx: this._leadIdx, rot: this.rot, sound: this.soundOn,
      result: $('#rcResult') && !$('#rcResult').hidden ? Array.from($('#rcCards').querySelectorAll('.rc-card')).map(c => ({ rank: Number(c.dataset.rank), group: Number(c.dataset.group) })) : null,
    };
  }
  setFast(raceMs, spinMs) {
    if (raceMs) this.targetMs = Math.max(300, Number(raceMs));
    if (spinMs) this.spinMs = Math.max(200, Number(spinMs));
  }
  /* 테스트: 지금 진행률 순서대로 결승 처리 */
  finishNow() {
    if (this.phase !== 'run') return null;
    const order = this._rankingNow().map(r => r.i);
    this.finishOrder = order.slice();
    this.racers.forEach(r => { r.p = 1; r.finished = true; r.rank = order.indexOf(r.i) + 1; r.el.classList.remove('run', 'boost'); this._placeRacer(r); });
    this._finishRace();
    return order;
  }
  /* 테스트: 룰렛을 한 번에 결과까지 */
  spinNow(forceIdx = 0) {
    if (this.theme !== 'roulette' || this.phase === 'spin' || this.phase === 'done') return null;
    const m = this.remaining.length;
    if (m <= 1) return null;
    const w = clamp(Math.floor(forceIdx), 0, m - 1);
    const slice = (Math.PI * 2) / m;
    const base = -(w + 0.5) * slice;
    const twoPi = Math.PI * 2;
    this.rot = base + Math.ceil((this.rot + twoPi - base) / twoPi) * twoPi;
    this.phase = 'spin';
    this._drawWheel();
    const gi = this._spinEnd(w);
    return gi;
  }
}
