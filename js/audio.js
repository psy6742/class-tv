/* audio.js — 자동 종소리(차임벨)와 내장 청소 멜로디 (Web Audio · 외부 파일 0) */

let ctx = null;

export function audioCtx() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
  }
  return ctx;
}

/** 첫 사용자 동작에서 오디오 잠금 해제 */
export function unlockAudio() {
  const c = audioCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

const N = {
  C4: 261.6, D4: 293.7, E4: 329.6, F4: 349.2, G4: 392.0, A4: 440.0, B4: 493.9,
  C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784.0, A5: 880.0, B5: 987.8,
  C6: 1046.5, D6: 1174.7, E6: 1318.5, G6: 1568.0, C7: 2093.0,
};

/** 소리를 낼 준비가 됐으면 바로, 잠겨 있으면 풀고 나서 재생 */
function runSound(fn) {
  const c = audioCtx();
  if (!c) return false;
  try {
    if (c.state === 'running') { fn(c, c.currentTime + 0.02); return true; }
    c.resume().then(() => { if (c.state === 'running') { try { fn(c, c.currentTime + 0.02); } catch (e) { /* 무시 */ } } }).catch(() => {});
  } catch (e) { return false; }
  return true;
}

function tone(c, freq, when, dur, peak = 0.22, type = 'sine') {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(peak, when + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  osc.connect(g).connect(c.destination);
  osc.start(when);
  osc.stop(when + dur + 0.05);
}

/**
 * 차임벨 — kind: 'end'(타이머 완료 · 더 강렬) | 'break'(쉬는 시간 종료) | 'lunch'(식사 정리 종료) | 'move'(특별실 이동 5분 전 · 부드러운 알림)
 * 사용자 동작 없이 AudioContext가 잠겨 있으면 조용히 건너뛴다.
 */
export function chime(kind = 'end') {
  const c = audioCtx();
  if (!c || c.state !== 'running') return false;
  const t = c.currentTime + 0.03;
  const seqs = {
    end:    [[N.G5, 0], [N.C6, 0.13], [N.E6, 0.26], [N.G6, 0.39], [N.G5, 0.72], [N.C6, 0.85], [N.E6, 0.98], [N.G6, 1.11], [N.C7, 1.26], [N.C7, 1.62]],
    break:  [[N.G5, 0], [N.E5, 0.24], [N.G5, 0.48], [N.C6, 0.72], [N.C6, 1.3]],
    lunch:  [[N.C6, 0], [N.A5, 0.22], [N.F5, 0.44], [N.G5, 0.66], [N.C6, 0.95]],
    move:   [[N.E6, 0], [N.G6, 0.22], [N.C6, 0.44]],
  };
  const seq = seqs[kind] || seqs.end;
  const strong = kind === 'end';
  const soft = kind === 'move';
  seq.forEach(([f, dt], i) => {
    const last = i === seq.length - 1;
    if (soft) {
      tone(c, f, t + dt, 0.9, 0.16, 'sine');
      tone(c, f * 2, t + dt, 0.5, 0.04, 'triangle');
      return;
    }
    tone(c, f, t + dt, 1.25, strong ? (last ? 0.32 : 0.22) : (last ? 0.24 : 0.17), 'sine');
    tone(c, f * 2, t + dt, 0.7, strong ? 0.075 : 0.045, 'triangle');
    if (strong) tone(c, f * 0.5, t + dt, 1.1, 0.06, 'triangle');
  });
  return true;
}

/** 타이머 끝나기 3·2·1초 전 — 또렷한 째깍째깍 */
export function tickSound(secLeft = 1) {
  return runSound((c, t) => {
    const b = secLeft <= 1 ? 1.18 : 1;
    // 째 — 높고 짧은 막대 소리
    tone(c, 1760, t, 0.055, 0.3 * b, 'triangle');
    tone(c, 1760, t, 0.045, 0.07 * b, 'square');
    // 깍 — 조금 낮게
    tone(c, 1174.7, t + 0.12, 0.07, 0.3 * b, 'triangle');
    tone(c, 1174.7, t + 0.12, 0.055, 0.07 * b, 'square');
  });
}

/* ───────── v2.3 — 타이머 마지막 3초 빠른 째깍 + 0초 강렬 종료음 ───────── */
/** 마지막 3초 동안 끊이지 않게 빠른 박자로 울리는 째깍 (strength 1 → 1.3일수록 더 또렷하게) */
export function countdownTickSound(strength = 1) {
  return runSound((c, t) => {
    const b = 0.92 + 0.42 * Math.max(0, strength - 1);
    const click = (freq, at, dur, peak, type) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, at);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(g).connect(c.destination);
      osc.start(at); osc.stop(at + dur + 0.02);
    };
    // 째 — 높고 짧은 막대 소리
    click(1880, t, 0.045, 0.32 * b, 'triangle');
    click(1880, t, 0.028, 0.085 * b, 'square');
    // 깍 — 조금 낮게
    click(1210, t + 0.078, 0.05, 0.30 * b, 'triangle');
    click(1210, t + 0.078, 0.032, 0.08 * b, 'square');
  });
}

/** 타이머 0초 — 교실 TV에서도 확실히 들리는 강렬한 종료음 (경적 버저 3연타 + 차임 팡파르 + 마무리 화음) */
export function timerEndSound() {
  return runSound((c, t) => {
    let out = c.destination;
    try {
      const bus = c.createGain(); bus.gain.value = 1.18;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -12; comp.knee.value = 12; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
      bus.connect(comp); comp.connect(c.destination); out = bus;
    } catch (e) { out = c.destination; }
    const hit = (freq, at, dur, peak, type, f2) => {
      const osc = c.createOscillator(); const g = c.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, at);
      if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f2), at + dur * 0.8);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + 0.012);
      g.gain.setValueAtTime(peak * 0.82, at + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(g); g.connect(out); osc.start(at); osc.stop(at + dur + 0.03);
    };
    /* ① 강렬한 경적 버저 3연타 — 낮게 떨어지는 톱니 + 사각 + 옥타브 */
    [0, 0.26, 0.52].forEach((dt) => {
      hit(392, t + dt, 0.24, 0.36, 'sawtooth', 330);
      hit(196, t + dt, 0.24, 0.28, 'square');
      hit(784, t + dt, 0.2, 0.14, 'triangle');
    });
    /* ② 밝은 차임 팡파르 — 도미넌트에서 으뜸음으로 올라가는 5음 */
    const fan = [[N.G5, 0.84], [N.C6, 0.97], [N.E6, 1.10], [N.G6, 1.23], [N.C7, 1.42]];
    fan.forEach(([f, dt], i) => {
      const last = i === fan.length - 1;
      hit(f, t + dt, last ? 1.3 : 0.34, last ? 0.42 : 0.34, 'sine');
      hit(f * 2, t + dt, last ? 0.9 : 0.3, last ? 0.16 : 0.12, 'triangle');
      hit(f * 0.5, t + dt, last ? 1.1 : 0.3, last ? 0.2 : 0.14, 'square');
    });
    /* ③ 마무리 C 메이저 화음 — 길게 울려 끝을 확실히 */
    [[N.C6, 0.24], [N.E6, 0.2], [N.G6, 0.2], [N.C7, 0.3]].forEach(([f, v]) => {
      hit(f, t + 1.42, 1.25, v, 'sine');
      hit(f * 2, t + 1.42, 0.8, v * 0.35, 'triangle');
    });
  });
}

/** 집중 신호등 색 변경(재클릭 포함) — 조금 더 강렬하고 또렷한 효과음 */
export function signalSound(lv = 'y') {
  return runSound((c, t) => {
    const bell = (f, dt, dur, peak) => {
      tone(c, f, t + dt, dur, peak, 'sine');
      tone(c, f * 2, t + dt, dur * 0.55, peak * 0.42, 'triangle');
      tone(c, f * 3, t + dt, dur * 0.3, peak * 0.15, 'sine');
    };
    if (lv === 'g') {          // 초록 — 밝고 경쾌한 딩
      bell(N.E6, 0, 0.5, 0.26); bell(N.G6, 0.1, 0.5, 0.26); bell(N.C7, 0.2, 0.85, 0.3);
    } else if (lv === 'y') {   // 노랑 — 또렷한 딩동
      bell(N.A5, 0, 0.55, 0.27); bell(N.E6, 0.16, 0.8, 0.3); bell(N.A5, 0.42, 0.6, 0.22);
    } else {                   // 빨강 — 단호한 경보 2연타
      for (const off of [0, 0.26]) {
        tone(c, 880, t + off, 0.13, 0.24, 'square');
        tone(c, 1174.7, t + off, 0.12, 0.2, 'triangle');
        tone(c, 659.3, t + off + 0.13, 0.18, 0.3, 'sine');
        tone(c, 1318.5, t + off + 0.13, 0.12, 0.2, 'triangle');
      }
    }
  });
}

/** 도크 🛎 집중 — 짧고 강렬하고 또렷한 집중 종소리 (밝은 벨 2연타) */
export function focusBell() {
  return runSound((c, t) => {
    const ding = (f, dt, peak) => {
      tone(c, f, t + dt, 0.95, peak, 'sine');
      tone(c, f * 2, t + dt, 0.5, peak * 0.42, 'triangle');
      tone(c, f * 3, t + dt, 0.24, peak * 0.14, 'sine');
    };
    ding(N.E6, 0, 0.27); ding(N.C7, 0.03, 0.3);
    ding(N.E6, 0.2, 0.26); ding(N.C7, 0.23, 0.32);
  });
}

/* ───────── 🏁 순서 정하기 (레이스 · 룰렛) 효과음 — Web Audio, 외부 파일 0 ───────── */
/** 출발 신호 — 또롱 또롱 또롱(카운트) → 빠아앙! */
export function raceStartSound() {
  return runSound((c, t) => {
    [0, 0.19, 0.38].forEach(dt => {
      tone(c, 587.3, t + dt, 0.13, 0.24, 'square');
      tone(c, 880, t + dt, 0.12, 0.1, 'triangle');
    });
    // 출발! — 밝고 힘찬 두 음이 겹친 사이렌 + 펑파
    tone(c, 1046.5, t + 0.58, 0.5, 0.3, 'square');
    tone(c, 1318.5, t + 0.58, 0.55, 0.2, 'triangle');
    tone(c, 659.3, t + 0.58, 0.5, 0.14, 'sine');
    tone(c, 2093, t + 0.58, 0.4, 0.08, 'sine');
  });
}
/** 룰렛 딸깍 — 돌림판이 칸을 지날 때마다 */
export function rouletteTickSound() {
  return runSound((c, t) => {
    tone(c, 1480, t, 0.035, 0.15, 'square');
    tone(c, 920, t + 0.012, 0.03, 0.07, 'triangle');
  });
}
/** 룰렛 당첨 — 올라가는 반짝 벨 */
export function rouletteWinSound() {
  return runSound((c, t) => {
    [[N.C6, 0], [N.E6, 0.09], [N.G6, 0.18], [N.C7, 0.27]].forEach(([f, dt], i) => {
      const last = i === 3;
      tone(c, f, t + dt, last ? 0.95 : 0.3, last ? 0.32 : 0.24, 'sine');
      tone(c, f * 2, t + dt, last ? 0.6 : 0.22, 0.07, 'triangle');
    });
  });
}
/** 결승 응원 팡파르 — 다 끝났을 때 신나는 짧은 팡파르 */
export function raceFanfare() {
  return runSound((c, t) => {
    const seq = [
      [N.G5, 0, 0.14], [N.C6, 0.15, 0.14], [N.E6, 0.3, 0.14], [N.G6, 0.45, 0.3],
      [N.E6, 0.8, 0.14], [N.G6, 0.95, 0.14], [N.C7, 1.1, 0.8],
    ];
    seq.forEach(([f, dt, d], i) => {
      const last = i === seq.length - 1;
      tone(c, f, t + dt, d + 0.3, last ? 0.32 : 0.24, 'triangle');
      tone(c, f * 2, t + dt, Math.max(0.18, d * 0.6), 0.07, 'sine');
    });
    // 쿵쿵 북소리
    [[N.C5, 0], [N.C5, 0.45], [N.C5, 1.1]].forEach(([f, dt]) => tone(c, f * 0.5, t + dt, 0.26, 0.16, 'sine'));
  });
}

/* ───────── 내장 청소 멜로디 (직접 만든 경쾌한 짧은 가락 · 반복) ───────── */
const MELODY = [
  [N.E5, 1], [N.G5, 1], [N.A5, 1], [N.G5, 1], [N.E5, 1], [N.D5, 1], [N.C5, 2],
  [N.D5, 1], [N.E5, 1], [N.G5, 1], [N.E5, 1], [N.D5, 1], [N.C5, 1], [N.D5, 2],
  [N.E5, 1], [N.G5, 1], [N.A5, 1], [N.C6, 1], [N.A5, 1], [N.G5, 1], [N.E5, 2],
  [N.D5, 1], [N.E5, 1], [N.D5, 1], [N.C5, 1], [N.C5, 3], [0, 1],
];
const BEAT = 0.27;

export class BuiltinMelody {
  constructor({ onEnd } = {}) {
    this.playing = false;
    this.volume = 0.7;
    this._timer = null;
    this._gain = null;
    this._i = 0;
    this._repeats = Infinity;
    this._cycles = 0;
    this.onEnd = onEnd || (() => {});
  }
  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this._gain && ctx) this._gain.gain.setTargetAtTime(this.volume * 0.5, ctx.currentTime, 0.05);
  }
  start(repeats = Infinity) {
    const c = audioCtx();
    if (!c) return false;
    if (c.state === 'suspended') c.resume().catch(() => {});
    if (this.playing) return true;
    this.playing = true;
    this._repeats = (Number.isFinite(repeats) && repeats > 0) ? Math.floor(repeats) : Infinity;
    this._cycles = 0;
    if (!this._gain) {
      this._gain = c.createGain();
      this._gain.gain.value = this.volume * 0.5;
      this._gain.connect(c.destination);
    } else {
      this._gain.gain.value = this.volume * 0.5;
    }
    this._i = 0;
    this._schedule();
    return true;
  }
  _schedule() {
    if (!this.playing) return;
    const c = audioCtx();
    const [f, beats] = MELODY[this._i % MELODY.length];
    const dur = beats * BEAT;
    if (f > 0) {
      try {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'triangle';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.0001, c.currentTime);
        g.gain.exponentialRampToValueAtTime(1, c.currentTime + 0.015);
        g.gain.exponentialRampToValueAtTime(0.25, c.currentTime + dur * 0.55);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur * 0.96);
        osc.connect(g).connect(this._gain);
        osc.start();
        osc.stop(c.currentTime + dur);
        // 살짝 반짝이는 옥타브
        const osc2 = c.createOscillator();
        const g2 = c.createGain();
        osc2.type = 'sine';
        osc2.frequency.value = f * 2;
        g2.gain.setValueAtTime(0.0001, c.currentTime);
        g2.gain.exponentialRampToValueAtTime(0.22, c.currentTime + 0.012);
        g2.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur * 0.6);
        osc2.connect(g2).connect(this._gain);
        osc2.start();
        osc2.stop(c.currentTime + dur);
      } catch (e) { /* 무시 */ }
    }
    this._i++;
    if (this._i % MELODY.length === 0) {
      this._cycles++;
      if (this._cycles >= this._repeats) {
        // 마지막 음이 끝난 뒤 종료
        this._timer = setTimeout(() => { this.stop(); this.onEnd(); }, dur * 1000 + 60);
        return;
      }
    }
    this._timer = setTimeout(() => this._schedule(), dur * 1000);
  }
  stop() {
    this.playing = false;
    if (this._timer) clearTimeout(this._timer);
    this._timer = null;
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   v2.1 — 순서 정하기 이식 게임 소리 (Web Audio 직접 합성 · 외부 음원 0)
   ① 🐾 동물 달리기 · 🏎️ 레이싱 : 136/148 BPM 테마별 BGM + 카운트·출발·빵빠레·역전 ‘휙!’
   ② 🌴 정글 드롭 : 112 BPM 봉고/마림바 BGM + 범퍼·블록·물·결승 효과음
   ═══════════════════════════════════════════════════════════════════════ */
let gameSoundOn = true;
export function setGameSound(on) {
  gameSoundOn = !!on;
  if (!gameSoundOn) { raceBgmObj.mute(); jungleBgmObj.mute(); } else { raceBgmObj.unmute(); jungleBgmObj.unmute(); }
  return gameSoundOn;
}
export function gameSoundEnabled() { return gameSoundOn; }

function gTone(c, o) {
  if (!gameSoundOn || !c) return;
  const { f = 660, f2 = null, t = 0.14, type = 'sine', v = 0.16, delay = 0 } = o || {};
  try {
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = type;
    const t0 = c.currentTime + delay;
    osc.frequency.setValueAtTime(f, t0);
    if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + t);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
    osc.connect(g); g.connect(c.destination);
    osc.start(t0); osc.stop(t0 + t + 0.04);
  } catch (e) {}
}
function gNoise(c, o) {
  if (!gameSoundOn || !c) return;
  const { t = 0.28, v = 0.32, delay = 0, freq = 1400, q = 0.7, type = 'bandpass' } = o || {};
  try {
    const len = Math.floor(c.sampleRate * t);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    const src = c.createBufferSource(); src.buffer = buf;
    const flt = c.createBiquadFilter(); flt.type = type; flt.frequency.value = freq; flt.Q.value = q;
    const g = c.createGain(); g.gain.value = v;
    src.connect(flt); flt.connect(g); g.connect(c.destination);
    src.start(c.currentTime + delay);
  } catch (e) {}
}
function gCtx() { const c = audioCtx(); if (c && c.state === 'suspended') c.resume().catch(() => {}); return c; }

/* ───────── 🏁 달리기 · 레이싱 BGM (animal 136 BPM / car 148 BPM) ───────── */
const raceBgmObj = (function () {
  const VOL = 0.17;
  const st = { wanted: false, theme: 'animal', timer: 0, nextT: 0, step: 0, energy: 1, master: null };
  const BP = { animal: 136, car: 148 };
  function master(c) {
    if (!st.master || st.master.context !== c) { st.master = c.createGain(); st.master.gain.value = VOL; st.master.connect(c.destination); }
    return st.master;
  }
  /* v2.2 — stop()/mute()가 master gain을 0.0001로 깎아 둔 뒤 다음 판 begin()이 같은 노드를 재사용해
     볼륨이 복원되지 않던 버그 수정: 시작할 때 반드시 VOL로 되돌린다(예약된 감쇠도 취소). */
  function restoreMaster(c) {
    const m = master(c);
    try { m.gain.cancelScheduledValues(c.currentTime); m.gain.setValueAtTime(VOL, c.currentTime); } catch (e) {}
    return m;
  }
  function kick(c, m, t, v) {
    try {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9 * v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); g.connect(m); o.start(t); o.stop(t + 0.18);
    } catch (e) {}
  }
  function snare(c, m, t, v) {
    try {
      const len = Math.floor(c.sampleRate * 0.11), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
      const src = c.createBufferSource(); src.buffer = buf;
      const flt = c.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 1900; flt.Q.value = 0.8;
      const g = c.createGain(); g.gain.value = 0.34 * v;
      src.connect(flt); flt.connect(g); g.connect(m); src.start(t);
      const o = c.createOscillator(), og = c.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.06);
      og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.22 * v, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(og); og.connect(m); o.start(t); o.stop(t + 0.1);
    } catch (e) {}
  }
  function hat(c, m, t, v) {
    try {
      const len = Math.floor(c.sampleRate * 0.035), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
      const src = c.createBufferSource(); src.buffer = buf;
      const flt = c.createBiquadFilter(); flt.type = 'highpass'; flt.frequency.value = 7200;
      const g = c.createGain(); g.gain.value = 0.13 * v;
      src.connect(flt); flt.connect(g); g.connect(m); src.start(t);
    } catch (e) {}
  }
  function xyl(c, m, t, f, v) {
    try {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.42 * v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g); g.connect(m); o.start(t); o.stop(t + 0.25);
    } catch (e) {}
  }
  function brass(c, m, t, f, dur, v) {
    try {
      const o = c.createOscillator(), o2 = c.createOscillator(), flt = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(f, t); o2.frequency.setValueAtTime(f * 1.004, t);
      flt.type = 'lowpass'; flt.Q.value = 1.0; flt.frequency.setValueAtTime(900, t); flt.frequency.linearRampToValueAtTime(3000, t + 0.045); flt.frequency.linearRampToValueAtTime(1500, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.24 * v, t + 0.02); g.gain.setValueAtTime(0.24 * v, t + Math.max(0.03, dur - 0.04)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
      o.connect(flt); o2.connect(flt); flt.connect(g); g.connect(m); o.start(t); o2.start(t); o.stop(t + dur + 0.09); o2.stop(t + dur + 0.09);
    } catch (e) {}
  }
  function synthBass(c, m, t, f, v, dur) {
    try {
      const o = c.createOscillator(), flt = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t);
      flt.type = 'lowpass'; flt.Q.value = 3.2; flt.frequency.setValueAtTime(1100, t); flt.frequency.exponentialRampToValueAtTime(220, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(flt); flt.connect(g); g.connect(m); o.start(t); o.stop(t + dur + 0.03);
    } catch (e) {}
  }
  function lead(c, m, t, f, dur, v) {
    try {
      const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
      o.type = 'square'; o2.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o2.frequency.setValueAtTime(f * 1.006, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13 * v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); o2.connect(g); g.connect(m); o.start(t); o.stop(t + dur + 0.03); o2.start(t); o2.stop(t + dur + 0.03);
    } catch (e) {}
  }
  const AMEL = [[0,523.25,.9],[1,659.25,.8],[2,783.99,.95],[3,659.25,.75],[4,880,.9],[6,783.99,.8],[7,659.25,.8],
    [8,587.33,.9],[9,659.25,.8],[10,783.99,.9],[11,880,.85],[12,1046.5,1],[14,880,.8],
    [16,783.99,.9],[17,880,.8],[18,1046.5,1],[19,880,.8],[20,783.99,.9],[21,659.25,.8],[22,587.33,.85],[23,523.25,.8],
    [24,659.25,.9],[25,783.99,.85],[26,880,.9],[27,1046.5,.95],[28,880,.9],[29,1046.5,.95],[30,1174.66,1],[31,1046.5,.85]];
  const ABRASS = [[0,261.63,.16,.55],[4,329.63,.14,.5],[8,293.66,.16,.55],[12,392.0,.16,.5],[16,261.63,.16,.55],[20,329.63,.14,.5],[24,293.66,.16,.55],[28,392.0,.16,.55]];
  const ABASS = [[0,130.81],[2,130.81],[4,164.81],[6,130.81],[8,146.83],[10,146.83],[12,164.81],[14,146.83],
    [16,130.81],[18,130.81],[20,164.81],[22,130.81],[24,146.83],[26,146.83],[28,196.0],[30,164.81]];
  const RBASS = [[0,110],[1,110],[2,110],[3,164.81],[4,110],[5,110],[6,130.81],[7,110],
    [8,98],[9,98],[10,98],[11,146.83],[12,98],[13,98],[14,123.47],[15,98],
    [16,87.31],[17,87.31],[18,87.31],[19,130.81],[20,87.31],[21,87.31],[22,103.83],[23,87.31],
    [24,82.41],[25,82.41],[26,82.41],[27,123.47],[28,82.41],[29,82.41],[30,103.83],[31,123.47]];
  const RLEAD = [[0,440,.14],[1,523.25,.12],[2,659.25,.13],[3,880,.14],[4,659.25,.1],[5,523.25,.1],[6,440,.12],[7,523.25,.11],
    [8,392,.14],[9,493.88,.12],[10,587.33,.13],[11,783.99,.14],[12,587.33,.1],[13,493.88,.1],[14,392,.12],[15,493.88,.11],
    [16,349.23,.14],[17,440,.12],[18,523.25,.13],[19,698.46,.14],[20,523.25,.1],[21,440,.1],[22,349.23,.12],[23,440,.11],
    [24,329.63,.14],[25,415.3,.12],[26,493.88,.13],[27,659.25,.14],[28,739.99,.14],[29,880,.14],[30,987.77,.15],[31,1318.5,.16]];
  function scheduleStep(c, m, i, t) {
    const s = ((i % 32) + 32) % 32, inBar = s % 8, en = st.energy;
    if (st.theme === 'car') {
      for (let k = 0; k < RBASS.length; k++) if (RBASS[k][0] === s) synthBass(c, m, t, RBASS[k][1], 0.95, 0.2 / en);
      for (let k = 0; k < RLEAD.length; k++) if (RLEAD[k][0] === s) lead(c, m, t, RLEAD[k][1], RLEAD[k][2] / en, 0.95 + (en > 1 ? 0.18 : 0));
      if (s % 2 === 0) kick(c, m, t, 0.95);
      if (inBar === 2 || inBar === 6) snare(c, m, t, 0.85);
      hat(c, m, t, s % 2 ? 0.95 : 0.45);
      if (en > 1 && inBar % 2 === 1) hat(c, m, t, 0.7);
    } else {
      for (let k = 0; k < AMEL.length; k++) if (AMEL[k][0] === s) xyl(c, m, t, AMEL[k][1], AMEL[k][2]);
      for (let k = 0; k < ABRASS.length; k++) if (ABRASS[k][0] === s) brass(c, m, t, ABRASS[k][1], ABRASS[k][2] / en, ABRASS[k][3]);
      for (let k = 0; k < ABASS.length; k++) if (ABASS[k][0] === s) synthBass(c, m, t, ABASS[k][1], 0.62, 0.22 / en);
      if (inBar === 0 || inBar === 4) kick(c, m, t, 0.9);
      if (inBar === 2 || inBar === 6) snare(c, m, t, 0.9);
      if (inBar === 7) snare(c, m, t, 0.45);
      if (s % 2 === 1) hat(c, m, t, 0.7);
      if (en > 1 && inBar === 6) snare(c, m, t, 0.5);
    }
  }
  function tick() {
    const c = audioCtx(); if (!c || !st.wanted || !gameSoundOn) return;
    const m = master(c);
    const stepDur = 60 / (BP[st.theme] || 136) / 2 / st.energy;
    let guard = 0;
    while (st.nextT < c.currentTime + 0.14 && guard++ < 24) {
      if (st.nextT < c.currentTime - 0.05) st.nextT = c.currentTime + 0.02;
      scheduleStep(c, m, st.step, st.nextT);
      st.step++; st.nextT += stepDur;
    }
  }
  function begin() {
    const c = gCtx(); if (!c || !gameSoundOn || !st.wanted) return;
    restoreMaster(c);
    if (st.timer) return;
    st.step = 0; st.nextT = c.currentTime + 0.08;
    st.timer = setInterval(tick, 28);
    tick();
  }
  return {
    start(theme) {
      st.theme = theme === 'car' ? 'car' : 'animal';
      st.wanted = true; st.energy = 1;
      try { jungleBgmObj.stop(); } catch (e) {}
      begin();
    },
    stop() {
      st.wanted = false;
      if (st.timer) { clearInterval(st.timer); st.timer = 0; }
      const c = audioCtx();
      if (c && st.master) { try { st.master.gain.cancelScheduledValues(c.currentTime); st.master.gain.setValueAtTime(0.0001, c.currentTime + 0.04); } catch (e) {} }
    },
    setEnergy(high) { st.energy = high ? 1.12 : 1; },
    mute() { if (st.timer) { clearInterval(st.timer); st.timer = 0; } const c = audioCtx(); if (c && st.master) { try { st.master.gain.cancelScheduledValues(c.currentTime); st.master.gain.setValueAtTime(0.0001, c.currentTime); } catch (e) {} } },
    unmute() { if (st.wanted && gameSoundOn) begin(); },
    get playing() { return !!st.timer; },
    get wanted() { return st.wanted; },
    get theme() { return st.theme; },
    get energy() { return st.energy; },
    get gain() { return st.master ? st.master.gain.value : null; },
    get vol() { return VOL; },
  };
})();
export const raceBgm = raceBgmObj;
export function startRaceBgm(kind) { raceBgmObj.start(kind === 'car' ? 'car' : 'animal'); }
export function stopRaceBgm() { raceBgmObj.stop(); }
export function raceBgmEnergy(on) { raceBgmObj.setEnergy(on); }
export function raceCountBeep() { gTone(audioCtx(), { f: 520, t: 0.13, type: 'square', v: 0.12 }); }
export function raceGoGun() { gNoise(audioCtx(), { t: 0.32, v: 0.42, freq: 2100, q: 0.5, type: 'highpass' }); gTone(audioCtx(), { f: 880, f2: 1320, t: 0.28, type: 'square', v: 0.15 }); }
export function raceTick() { gTone(audioCtx(), { f: 980, t: 0.035, type: 'square', v: 0.05 }); }
export function racePop() { gTone(audioCtx(), { f: 720, f2: 1080, t: 0.09, type: 'triangle', v: 0.12 }); }
export function raceBrassFanfare() {
  if (!gameSoundOn) return; const c = audioCtx(); if (!c) return;
  const now = c.currentTime;
  const master = c.createGain(); master.gain.value = 0.85; master.connect(c.destination);
  const brass = (f, start, dur, vol, type) => {
    try {
      const t0 = now + start;
      const o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain(), flt = c.createBiquadFilter();
      o1.type = type || 'sawtooth'; o2.type = 'square';
      o1.frequency.setValueAtTime(f, t0); o2.frequency.setValueAtTime(f * 1.005, t0);
      flt.type = 'lowpass'; flt.Q.value = 1.1;
      flt.frequency.setValueAtTime(1100, t0);
      flt.frequency.linearRampToValueAtTime(3400, t0 + Math.min(0.07, dur * 0.4));
      flt.frequency.linearRampToValueAtTime(1900, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.022);
      g.gain.setValueAtTime(vol, t0 + Math.max(0.03, dur - 0.07));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.07);
      g2.gain.value = 0.34;
      o1.connect(g2); o2.connect(g2); g2.connect(flt); flt.connect(g); g.connect(master);
      o1.start(t0); o2.start(t0); o1.stop(t0 + dur + 0.12); o2.stop(t0 + dur + 0.12);
    } catch (e) {}
  };
  const seq = [
    [523.25, 0.00, 0.13, 0.20], [659.25, 0.13, 0.13, 0.20], [783.99, 0.26, 0.14, 0.21], [1046.5, 0.40, 0.30, 0.25],
    [783.99, 0.76, 0.11, 0.20], [1046.5, 0.87, 0.11, 0.21], [1318.5, 0.98, 0.18, 0.25]
  ];
  seq.forEach(([f, s, d, v]) => brass(f, s, d, v, 'sawtooth'));
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => brass(f, 1.22, 0.86, i === 3 ? 0.22 : 0.15, i % 2 ? 'sawtooth' : 'triangle'));
  [698.46, 880, 1174.66].forEach((f) => brass(f, 1.22, 0.86, 0.10, 'triangle'));
  gTone(c, { f: 130.81, t: 0.26, type: 'triangle', v: 0.24, delay: 0 });
  gTone(c, { f: 130.81, t: 0.3, type: 'triangle', v: 0.24, delay: 0.4 });
  gTone(c, { f: 196, t: 0.32, type: 'triangle', v: 0.18, delay: 0.98 });
  gTone(c, { f: 130.81, t: 0.5, type: 'triangle', v: 0.26, delay: 1.22 });
  gNoise(c, { t: 0.32, v: 0.18, freq: 5000, q: 0.6, type: 'highpass', delay: 1.22 });
  gNoise(c, { t: 0.16, v: 0.14, freq: 3200, q: 0.5, type: 'highpass', delay: 1.5 });
}
export function raceOvertakeWhoosh() {
  if (!gameSoundOn) return; const c = audioCtx(); if (!c) return;
  try {
    const t0 = c.currentTime, len = Math.floor(c.sampleRate * 0.16);
    const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) { const k = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 1.7) * (1 - Math.pow(1 - k, 7)); }
    const src = c.createBufferSource(); src.buffer = buf;
    const flt = c.createBiquadFilter(); flt.type = 'bandpass'; flt.Q.value = 1.1;
    flt.frequency.setValueAtTime(650, t0); flt.frequency.exponentialRampToValueAtTime(2800, t0 + 0.11);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.085, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
    src.connect(flt); flt.connect(g); g.connect(c.destination); src.start(t0);
    gTone(c, { f: 620, f2: 1240, t: 0.1, type: 'triangle', v: 0.05 });
  } catch (e) {}
}

/* ───────── 🌴 정글 드롭 BGM (112 BPM 봉고·마림바) ───────── */
const jungleBgmObj = (function () {
  const BASE_STEP = 60 / 112 / 2;
  const VOL = 0.19;
  const st = { wanted: false, timer: 0, nextT: 0, step: 0, tempo: 1, master: null };
  const F = { G2: 98.0, A2: 110.0, C3: 130.81, D3: 146.83, E3: 164.81, G3: 196.0, A4: 440.0, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0, C6: 1046.5 };
  const MELODY = [
    [0, F.C5, 1], [2, F.E5, 0.85], [3, F.G5, 0.95], [4, F.E5, 0.8], [6, F.C5, 0.8], [7, F.D5, 0.8],
    [8, F.E5, 0.95], [10, F.G5, 0.85], [11, F.A5, 1], [12, F.G5, 0.85], [14, F.E5, 0.8],
    [16, F.D5, 0.85], [17, F.E5, 0.8], [18, F.G5, 1], [20, F.E5, 0.85], [22, F.D5, 0.8], [23, F.C5, 0.8],
    [24, F.A4, 0.9], [26, F.C5, 0.85], [27, F.D5, 0.85], [28, F.E5, 0.95], [30, F.G5, 1], [31, F.A5, 0.8]
  ];
  const BASS = [[0, F.C3], [4, F.G2], [8, F.C3], [12, F.G2], [16, F.A2], [20, F.E3], [24, F.C3], [28, F.G2], [2, F.C3], [10, F.C3], [18, F.A2], [26, F.C3]];
  const BONGO = [
    ['l', '.', 'h', 'h', 'l', 'h', '.', 'h'],
    ['l', '.', 'h', 'h', 'l', '.', 'l', 'h'],
    ['l', 'h', 'h', '.', 'l', 'h', '.', 'h'],
    ['l', '.', 'h', 'h', 'l', 'h', 'h', 'h']
  ];
  function master(c) {
    if (!st.master || st.master.context !== c) { st.master = c.createGain(); st.master.gain.value = VOL; st.master.connect(c.destination); }
    return st.master;
  }
  /* v2.2 — 다음 판 begin()에서 master gain을 반드시 VOL로 복원(위 raceBgm과 같은 무음 버그 수정) */
  function restoreMaster(c) {
    const m = master(c);
    try { m.gain.cancelScheduledValues(c.currentTime); m.gain.setValueAtTime(VOL, c.currentTime); } catch (e) {}
    return m;
  }
  function marimba(c, m, t, f, v) {
    try {
      const o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain();
      o1.type = 'sine'; o1.frequency.setValueAtTime(f, t);
      o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 2, t);
      g2.gain.value = 0.28; o2.connect(g2); g2.connect(g); o1.connect(g); g.connect(m);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      o1.start(t); o2.start(t); o1.stop(t + 0.46); o2.stop(t + 0.46);
    } catch (e) {}
  }
  function jbass(c, m, t, f, v) {
    try {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55 * (v || 1), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      o.connect(g); g.connect(m); o.start(t); o.stop(t + 0.3);
    } catch (e) {}
  }
  function bongoLow(c, m, t, v) {
    try {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(185, t); o.frequency.exponentialRampToValueAtTime(104, t + 0.11);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.75 * v, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); g.connect(m); o.start(t); o.stop(t + 0.19);
    } catch (e) {}
  }
  function bongoHigh(c, m, t, v) {
    try {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(400, t); o.frequency.exponentialRampToValueAtTime(265, t + 0.055);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.42 * v, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      o.connect(g); g.connect(m); o.start(t); o.stop(t + 0.11);
      const len = Math.floor(c.sampleRate * 0.045), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
      const src = c.createBufferSource(); src.buffer = buf;
      const flt = c.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 1750; flt.Q.value = 1.1;
      const ng = c.createGain(); ng.gain.value = 0.24 * v;
      src.connect(flt); flt.connect(ng); ng.connect(m); src.start(t);
    } catch (e) {}
  }
  function shaker(c, m, t, v) {
    try {
      const len = Math.floor(c.sampleRate * 0.035), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
      const src = c.createBufferSource(); src.buffer = buf;
      const flt = c.createBiquadFilter(); flt.type = 'highpass'; flt.frequency.value = 6200;
      const ng = c.createGain(); ng.gain.value = 0.09 * v;
      src.connect(flt); flt.connect(ng); ng.connect(m); src.start(t);
    } catch (e) {}
  }
  function woodblock(c, m, t, v) {
    try {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(1120, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * v, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      o.connect(g); g.connect(m); o.start(t); o.stop(t + 0.05);
    } catch (e) {}
  }
  function scheduleStep(c, m, i, t) {
    const s = ((i % 32) + 32) % 32;
    const bar = Math.floor(s / 8), inBar = s % 8;
    for (let k = 0; k < MELODY.length; k++) if (MELODY[k][0] === s) marimba(c, m, t, MELODY[k][1], MELODY[k][2]);
    for (let k = 0; k < BASS.length; k++) if (BASS[k][0] === s) jbass(c, m, t, BASS[k][1], 0.85);
    const pat = BONGO[bar][inBar];
    if (pat === 'l') bongoLow(c, m, t, 0.9); else if (pat === 'h') bongoHigh(c, m, t, 0.85);
    if (inBar === 3 || inBar === 6) bongoHigh(c, m, t, 0.32);
    if (inBar % 2 === 1) shaker(c, m, t, 0.9); else shaker(c, m, t, 0.35);
    if ((bar === 1 || bar === 3) && inBar === 7) woodblock(c, m, t, 0.9);
  }
  function tick() {
    const c = audioCtx(); if (!c || !st.wanted || !gameSoundOn) return;
    const m = master(c);
    const stepDur = BASE_STEP / st.tempo;
    let guard = 0;
    while (st.nextT < c.currentTime + 0.14 && guard++ < 24) {
      if (st.nextT < c.currentTime - 0.05) st.nextT = c.currentTime + 0.02;
      scheduleStep(c, m, st.step, st.nextT);
      st.step++; st.nextT += stepDur;
    }
  }
  function begin() {
    const c = gCtx(); if (!c || !gameSoundOn || !st.wanted) return;
    restoreMaster(c);
    if (st.timer) return;
    st.step = 0; st.nextT = c.currentTime + 0.08;
    st.timer = setInterval(tick, 28);
    tick();
  }
  return {
    start(tempo) { try { raceBgmObj.stop(); } catch (e) {} st.wanted = true; if (tempo) st.tempo = tempo; begin(); },
    stop() {
      st.wanted = false;
      if (st.timer) { clearInterval(st.timer); st.timer = 0; }
      const c = audioCtx();
      if (c && st.master) { try { st.master.gain.cancelScheduledValues(c.currentTime); st.master.gain.setValueAtTime(0.0001, c.currentTime + 0.04); } catch (e) {} }
    },
    setTempo(t) { st.tempo = Math.max(0.5, Math.min(2, t || 1)); },
    mute() { if (st.timer) { clearInterval(st.timer); st.timer = 0; } const c = audioCtx(); if (c && st.master) { try { st.master.gain.cancelScheduledValues(c.currentTime); st.master.gain.setValueAtTime(0.0001, c.currentTime); } catch (e) {} } },
    unmute() { if (st.wanted && gameSoundOn) begin(); },
    get playing() { return !!st.timer; },
    get wanted() { return st.wanted; },
    get gain() { return st.master ? st.master.gain.value : null; },
    get vol() { return VOL; },
  };
})();
export const jungleBgm = jungleBgmObj;
export function startJungleBgm(tempo) { jungleBgmObj.start(tempo); }
export function stopJungleBgm() { jungleBgmObj.stop(); }
export function jungleBgmTempo(t) { jungleBgmObj.setTempo(t); }
export function dropBumper() { const c = audioCtx(); gTone(c, { f: 560, f2: 150, t: 0.16, type: 'sine', v: 0.2 }); gTone(c, { f: 840, f2: 300, t: 0.08, type: 'triangle', v: 0.1 }); gNoise(c, { t: 0.05, v: 0.1, freq: 900, q: 1.0, type: 'bandpass' }); }
export function dropBlockTock() { const c = audioCtx(); gTone(c, { f: 900, f2: 420, t: 0.05, type: 'square', v: 0.085 }); gNoise(c, { t: 0.035, v: 0.13, freq: 2100, q: 1.4, type: 'bandpass' }); }
export function dropSoftTock() { gTone(audioCtx(), { f: 620, f2: 380, t: 0.04, type: 'triangle', v: 0.075 }); }
export function dropSplash() { const c = audioCtx(); gNoise(c, { t: 0.24, v: 0.2, freq: 850, q: 0.7, type: 'bandpass' }); gTone(c, { f: 260, f2: 90, t: 0.16, type: 'sine', v: 0.14 }); }
export function dropStart() { const c = audioCtx(); gTone(c, { f: 392, f2: 784, t: 0.14, type: 'triangle', v: 0.12 }); gNoise(c, { t: 0.12, v: 0.08, freq: 2600, q: 0.6, type: 'highpass' }); }
export function dropFinishDing(rank) { const c = audioCtx(); const base = rank === 1 ? 880 : 660; gTone(c, { f: base, t: 0.1, type: 'triangle', v: 0.13 }); gTone(c, { f: base * 1.26, t: 0.16, type: 'sine', v: 0.12, delay: 0.07 }); }
