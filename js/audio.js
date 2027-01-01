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
  C6: 1046.5, D6: 1174.7, E6: 1318.5, G6: 1568.0,
};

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
 * 부드러운 차임벨 — kind: 'end'(타이머) | 'break'(쉬는 시간 종료) | 'lunch'(식사 정리 종료)
 * 사용자 동작 없이 AudioContext가 잠겨 있으면 조용히 건너뛴다.
 */
export function chime(kind = 'end') {
  const c = audioCtx();
  if (!c || c.state !== 'running') return false;
  const t = c.currentTime + 0.03;
  const seqs = {
    end:    [[N.E5, 0], [N.G5, 0.22], [N.C6, 0.44], [N.C6, 0.95], [N.G5, 1.17], [N.C6, 1.39]],
    break:  [[N.G5, 0], [N.E5, 0.24], [N.G5, 0.48], [N.C6, 0.72], [N.C6, 1.3]],
    lunch:  [[N.C6, 0], [N.A5, 0.22], [N.F5, 0.44], [N.G5, 0.66], [N.C6, 0.95]],
  };
  const seq = seqs[kind] || seqs.end;
  seq.forEach(([f, dt], i) => {
    tone(c, f, t + dt, 1.25, i === seq.length - 1 ? 0.24 : 0.17, 'sine');
    tone(c, f * 2, t + dt, 0.7, 0.045, 'triangle');
  });
  return true;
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
