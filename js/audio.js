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
