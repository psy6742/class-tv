/* noise.js — 소음 측정 (마이크 RMS 음량만 실시간 계산 · 녹음·저장·전송 0)
   모드 5종: 🎈 풍선 팡! · 😴 잠든 고양이 · 🍿 팝콘 통통 · 🎛️ 스튜디오 오디오 · 📊 dB 게이지 */
import { $, $$, clamp, esc } from './util.js';

export const NOISE_YEL = 50;   // 속닥속닥 구간 시작
export const NOISE_RED = 78;   // 기준 초과 (빨강 / 경고)
const BAR_N = 24;

const ICON_MIC_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M5 21h14"/><path d="M3 3l18 18"/></svg>`;

function burstShards() {
  let s = '';
  const cols = ['#FF8FB0', '#FFD34E', '#8FD3FF', '#9CE7CB', '#FFFFFF', '#FFB56B', '#D2C4FF'];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.2;
    const r1 = 70 + (i % 3) * 16, r2 = r1 + 46 + (i % 4) * 14;
    const w = 12 + (i % 3) * 4;
    const x1 = 210 + Math.cos(a) * r1, y1 = 180 + Math.sin(a) * r1;
    const x2 = 210 + Math.cos(a) * r2, y2 = 180 + Math.sin(a) * r2;
    s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${cols[i % cols.length]}" stroke-width="${w}" stroke-linecap="round"/>`;
    s += `<circle cx="${(210 + Math.cos(a + 0.18) * (r2 + 26)).toFixed(1)}" cy="${(180 + Math.sin(a + 0.18) * (r2 + 26)).toFixed(1)}" r="${9 + (i % 3) * 3}" fill="${cols[(i + 3) % cols.length]}"/>`;
  }
  return s;
}

function viewsHTML() {
  return `
  <div class="nm-view" data-view="balloon">
    <svg class="nm-balloon-svg" id="nmBalloonSvg" viewBox="0 0 420 420">
      <defs>
        <radialGradient id="nmBalG" cx="38%" cy="30%" r="78%">
          <stop offset="0" stop-color="#FFD6E2"/><stop offset="0.55" stop-color="#FF9DB8"/><stop offset="1" stop-color="#EF6890"/>
        </radialGradient>
      </defs>
      <g class="bal-burst" id="nmBurst" style="display:none">${burstShards()}
        <text class="burst-word" x="210" y="392" text-anchor="middle">펑!</text>
      </g>
      <g class="bal-group" id="nmBal">
        <path d="M210 262 C 186 300, 238 322, 208 358 S 184 398, 204 414" fill="none" stroke="#C79AB0" stroke-width="5" stroke-linecap="round"/>
        <path d="M199 252 L221 252 L213 272 Z" fill="#F07EA6"/>
        <ellipse cx="210" cy="160" rx="96" ry="112" fill="url(#nmBalG)"/>
        <ellipse cx="173" cy="112" rx="24" ry="36" fill="#fff" opacity=".5" transform="rotate(-24 173 112)"/>
        <circle cx="184" cy="160" r="7" fill="#8A3B58"/><circle cx="236" cy="160" r="7" fill="#8A3B58"/>
        <path d="M192 184 Q210 200 228 184" fill="none" stroke="#8A3B58" stroke-width="5" stroke-linecap="round"/>
        <ellipse cx="160" cy="184" rx="10" ry="6" fill="#FF7FA5" opacity=".55"/><ellipse cx="260" cy="184" rx="10" ry="6" fill="#FF7FA5" opacity=".55"/>
      </g>
    </svg>
  </div>

  <div class="nm-view" data-view="cat">
    <svg class="nm-cat-svg st-sleep" id="nmCatSvg" viewBox="0 0 440 400">
      <ellipse cx="220" cy="342" rx="188" ry="36" fill="#E9E2FF"/>
      <g class="cat">
        <path class="tail" d="M330 306 C 392 300, 404 248, 366 232" fill="none" stroke="#F0B36C" stroke-width="26" stroke-linecap="round"/>
        <ellipse cx="226" cy="272" rx="150" ry="80" fill="#FFD9A8"/>
        <ellipse cx="244" cy="292" rx="106" ry="48" fill="#FFF0D8"/>
        <ellipse cx="96" cy="296" rx="30" ry="18" fill="#FFF0D8"/><ellipse cx="118" cy="304" rx="30" ry="16" fill="#FFF0D8"/>
        <g class="ear ear-l"><path d="M98 172 L78 106 L142 146 Z" fill="#FFD9A8"/><path d="M100 160 L90 124 L124 148 Z" fill="#FFB3C1"/></g>
        <g class="ear ear-r"><path d="M202 172 L222 106 L158 146 Z" fill="#FFD9A8" transform="translate(158 0)"/><path d="M200 160 L210 124 L176 148 Z" fill="#FFB3C1"/></g>
        <circle cx="150" cy="216" r="64" fill="#FFD9A8"/>
        <path d="M118 248 Q150 268 182 248" fill="none" stroke="#F5E2C8" stroke-width="20" stroke-linecap="round" opacity=".7"/>
        <path class="eye-closed" d="M112 206 q14 12 28 0 M160 206 q14 12 28 0" fill="none" stroke="#7A4A2A" stroke-width="6" stroke-linecap="round"/>
        <g class="eye-half"><path d="M112 204 q14 5 28 0 M160 204 q14 5 28 0" fill="none" stroke="#7A4A2A" stroke-width="7" stroke-linecap="round"/><circle cx="126" cy="211" r="6" fill="#3B2230"/><circle cx="174" cy="211" r="6" fill="#3B2230"/></g>
        <g class="eye-open"><ellipse cx="126" cy="206" rx="13" ry="15" fill="#fff"/><circle cx="126" cy="208" r="9" fill="#3B2230"/><circle cx="123" cy="204" r="3.2" fill="#fff"/><ellipse cx="174" cy="206" rx="13" ry="15" fill="#fff"/><circle cx="174" cy="208" r="9" fill="#3B2230"/><circle cx="171" cy="204" r="3.2" fill="#fff"/></g>
        <path d="M143 226 L157 226 L150 235 Z" fill="#E8849A"/>
        <path d="M150 235 q-8 9 -16 4 M150 235 q8 9 16 4" fill="none" stroke="#7A4A2A" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M96 222 L66 214 M96 234 L64 236 M204 222 L234 214 M204 234 L236 236" stroke="#E7B98A" stroke-width="4" stroke-linecap="round"/>
      </g>
      <g class="zzz"><text x="250" y="150" font-size="48">Z</text><text x="292" y="118" font-size="38">z</text><text x="326" y="90" font-size="30">z</text></g>
      <g class="bubble">
        <rect x="292" y="70" width="128" height="66" rx="24" fill="#fff" stroke="#FFC9D7" stroke-width="4"/>
        <path d="M318 134 l12 26 l14 -26 Z" fill="#fff" stroke="#FFC9D7" stroke-width="4" stroke-linejoin="round"/>
        <text x="356" y="116" text-anchor="middle" font-size="40" fill="#E0552B">야옹!</text>
      </g>
    </svg>
  </div>

  <div class="nm-view" data-view="popcorn">
    <div class="nm-pop-view">
      <canvas id="nmPopCanvas" width="1320" height="444"></canvas>
      <div class="nm-pop-burst" id="nmPopBurst">팝콘 폭발!</div>
    </div>
  </div>

  <div class="nm-view" data-view="studio">
    <div class="nm-studio" id="nmStudio">
      <div class="nm-st-head"><span>◉ STUDIO AUDIO · CLASS NOISE MONITOR</span><span class="nm-st-warn"><i></i>WARNING</span></div>
      <div class="nm-st-plot">
        <div class="nm-st-grid"></div>
        <div class="nm-st-bars" id="nmBars"></div>
        <div class="nm-st-th"><span>THRESHOLD</span></div>
      </div>
      <div class="nm-st-foot"><span>LOW</span><span>MID</span><span>HIGH</span></div>
    </div>
  </div>

  <div class="nm-view" data-view="db">
    <div class="nm-db-view">
      <div class="nm-db-num"><b id="nmDbNum">0</b><span>dB</span></div>
      <div class="nm-db-bar"><div class="nm-db-fill" id="nmDbFill"></div><div class="nm-db-mark" id="nmDbMark"></div></div>
      <div class="nm-db-zones"><span class="z-g">조용</span><span class="z-y">보통</span><span class="z-r">시끄러움</span></div>
    </div>
  </div>

  <div class="nm-view" data-view="off">
    <div class="nm-off-view">${ICON_MIC_OFF}<div class="big" id="nmOffBig">마이크를 켜는 중…</div><div id="nmOffSub"></div></div>
  </div>`;
}

const MSG = {
  balloon: { g: '풍선이 작고 포근해요', y: '풍선이 점점 부풀고 있어요!', r: '풍선이 부글부글…', pop: '앗, 풍선이 터졌어요! 조용히 해요' },
  cat: { g: '쿨쿨… 고양이가 푹 자고 있어요', y: '고양이가 귀를 쫑긋 세웠어요', r: '야옹! 너무 시끄러워요' },
  popcorn: { g: '조용해요 — 팝콘이 차분히 가라앉았어요', y: '팝콘이 통통 튀기 시작했어요!', r: '팝콘 폭발! 조용히 해요' },
  studio: { g: '조용해요 — 파형이 잔잔해요', y: '소리가 커지고 있어요', r: 'WARNING · 소리가 기준을 넘었어요' },
  db: { g: '조용해요', y: '보통 크기예요', r: '너무 시끄러워요!' },
};

export class NoiseMeter {
  constructor({ mode, sens, onMode, onSens } = {}) {
    this.mode = mode || 'balloon';
    this.sens = Number(sens) || 1;
    this.onMode = onMode || (() => {});
    this.onSens = onSens || (() => {});

    this.card = $('#nmCard');
    this.stage = $('#nmStage');
    this.msgEl = $('#nmMsg');
    this.msgEl.innerHTML = '';
    this.stage.innerHTML = viewsHTML();
    this.views = {};
    $$('.nm-view', this.stage).forEach(v => { this.views[v.dataset.view] = v; });
    this.toggleBtn = $('#nmToggle');
    this.toggleLabel = $('#nmToggleLabel');
    this.sensInput = $('#nmSens');
    this.sensVal = $('#nmSensVal');
    this.sensInput.value = String(this.sens);
    this.sensVal.textContent = Number(this.sens).toFixed(2);

    // 스튜디오 막대 24개
    const barsEl = $('#nmBars');
    this.bars = [];
    for (let i = 0; i < BAR_N; i++) {
      const b = document.createElement('div');
      b.className = 'nm-st-bar';
      b.style.height = '4%';
      barsEl.appendChild(b);
      this.bars.push(b);
    }
    this.bandDisp = new Array(BAR_N).fill(0);

    // 팝콘 알갱이
    this.popCanvas = $('#nmPopCanvas');
    this.popCtx = this.popCanvas.getContext('2d');
    this.popFloor = 444 - 26;
    this.kernels = this._makeKernels();
    this.popBurstEl = $('#nmPopBurst');

    // 상태
    this.state = 'idle';       // idle | starting | on | error
    this.errMsg = '';
    this.on = false;
    this.level = 0;
    this.rawLevel = 0;
    this.zone = 'g';
    this.override = null;      // 테스트 전용 (화면에 노출 안 함)
    this.stream = null;
    this.audioCtx = null;
    this.source = null;
    this.analyser = null;
    this.freq = null;
    this.bal = { popped: false, popAt: 0, redSince: 0 };
    this.popWarnUntil = 0;
    this.lastBurst = 0;
    this._raf = null;
    this._lastT = 0;
    this._visible = false;

    this._bind();
    this._refreshModeUI();
    this._paint(0);
  }

  _bind() {
    $$('#nmModes .nm-mode').forEach(btn => btn.addEventListener('click', () => {
      this.setMode(btn.dataset.nmode);
      this.onMode(btn.dataset.nmode);
    }));
    this.toggleBtn.addEventListener('click', () => {
      if (this.on) this.stop();
      else this.start();
    });
    this.sensInput.addEventListener('input', () => {
      this.sens = clamp(Number(this.sensInput.value) || 1, 0.4, 2.2);
      this.sensVal.textContent = this.sens.toFixed(2);
      this.onSens(this.sens);
    });
    // 풍선을 누르면 바로 다시 시작
    this.card.addEventListener('click', () => {
      if (this.mode === 'balloon' && this.bal.popped) this._resetBalloon();
    });
  }

  _makeKernels() {
    const arr = [];
    for (let i = 0; i < 64; i++) arr.push(this._newKernel(Math.random() * 1280 + 20));
    return arr;
  }
  _newKernel(x) {
    const cols = ['#FFF6D8', '#FFE9A8', '#FFFFFF', '#FFD9B8', '#FFF0C2'];
    const r = 8 + Math.random() * 8;
    return { x: x != null ? x : 20 + Math.random() * 1280, y: this.popFloor - r, vx: 0, vy: 0, r, col: cols[Math.floor(Math.random() * cols.length)], rot: Math.random() * 6.28, rest: true, flash: 0 };
  }

  /* ───────── 공개 동작 ───────── */
  setMode(mode) {
    if (!['balloon', 'cat', 'popcorn', 'studio', 'db'].includes(mode)) return;
    this.mode = mode;
    this._refreshModeUI();
    this._paint(0);
  }

  _refreshModeUI() {
    $$('#nmModes .nm-mode').forEach(b => b.classList.toggle('on', b.dataset.nmode === this.mode));
    Object.keys(this.views).forEach(k => this.views[k].classList.toggle('on', k === this.mode && this.state !== 'error'));
    if (this.state === 'error') this.views.off.classList.add('on');
    this.card.classList.toggle('studio', this.mode === 'studio' && this.state !== 'error');
  }

  /** 화면에 들어올 때 */
  open() {
    this._visible = true;
    this.setMode(this.mode);
    if (this.state !== 'on' && this.state !== 'starting') this.start();
    else this._loop();
  }
  /** 화면을 나갈 때 — 마이크를 끈다 */
  close() {
    this._visible = false;
    this.stop();
  }

  async start() {
    if (this.on || this.state === 'starting') return;
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) {
      this._setError('이 브라우저에서는 마이크를 쓸 수 없어요');
      return;
    }
    if (!window.isSecureContext) {
      this._setError('마이크는 https 주소에서만 쓸 수 있어요');
      return;
    }
    this.state = 'starting';
    this._setToggle();
    try {
      const stream = await md.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      this.stream = stream;
      const AC = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AC();
      if (this.audioCtx.state === 'suspended') await this.audioCtx.resume().catch(() => {});
      this.source = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.2;
      this.source.connect(this.analyser);
      this.freq = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeBuf = new Float32Array(this.analyser.fftSize);
      this.state = 'on';
      this.on = true;
      this.errMsg = '';
      this._refreshModeUI();
      this._setToggle();
      this._loop();
    } catch (e) {
      this.stream = null;
      this.on = false;
      const name = e && e.name ? e.name : '';
      let msg = '마이크를 켤 수 없어요';
      if (name === 'NotAllowedError' || name === 'SecurityError') msg = '마이크 권한이 막혀 있어요 — 브라우저 주소창의 마이크 권한을 ‘허용’으로 바꿔 주세요';
      else if (name === 'NotFoundError' || name === 'OverconstrainedError') msg = '이 기기에 마이크가 없어요 — 마이크가 없어도 신호등은 그대로 쓸 수 있어요';
      else if (name === 'NotReadableError') msg = '마이크를 다른 앱이 쓰고 있어요 — 잠시 뒤 다시 시도해 주세요';
      this._setError(msg);
    }
  }

  stop() {
    this.on = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    try { if (this.source) this.source.disconnect(); } catch (e) { /* 무시 */ }
    try { if (this.stream) this.stream.getTracks().forEach(t => t.stop()); } catch (e) { /* 무시 */ }
    try { if (this.audioCtx && this.audioCtx.state !== 'closed') this.audioCtx.close(); } catch (e) { /* 무시 */ }
    this.stream = null; this.source = null; this.analyser = null; this.audioCtx = null;
    if (this.state !== 'error') { this.state = 'idle'; this._refreshModeUI(); }
    this._setToggle();
    this.level = 0; this.rawLevel = 0;
    if (this._visible) this._paint(0, true);
  }

  _setError(msg) {
    this.on = false;
    this.state = 'error';
    this.errMsg = msg;
    $('#nmOffBig').textContent = msg.split('—')[0].trim();
    $('#nmOffSub').textContent = msg.includes('—') ? msg.split('—')[1].trim() : '';
    this._refreshModeUI();
    this._setToggle();
    this.msgEl.textContent = '마이크 없이도 집중 신호등은 그대로 쓸 수 있어요';
    this.msgEl.style.color = '#8A7FC0';
  }

  _setToggle() {
    const b = this.toggleBtn;
    const lab = this.toggleLabel;
    b.classList.remove('rec', 'retry');
    if (this.state === 'on') { b.classList.add('rec'); lab.textContent = '측정 멈춤'; }
    else if (this.state === 'error') { b.classList.add('retry'); lab.textContent = '다시 시도'; }
    else if (this.state === 'starting') { lab.textContent = '마이크 켜는 중…'; }
    else { lab.textContent = '측정 시작'; }
  }

  /** 테스트 전용: 가짜 음량(0~100) 주입. null 이면 해제 */
  _inject(v) {
    this.override = (v == null) ? null : clamp(Number(v) || 0, 0, 100);
    return this.override;
  }

  /* ───────── 측정 루프 ───────── */
  _loop() {
    if (this._raf) return;
    this._lastT = performance.now();
    const step = (t) => {
      this._raf = null;
      if (!this._visible) return;
      const dt = Math.min(0.05, Math.max(0.004, (t - this._lastT) / 1000));
      this._lastT = t;
      this._sample(dt);
      this._raf = requestAnimationFrame(step);
    };
    this._raf = requestAnimationFrame(step);
  }

  _sample(dt) {
    let raw = 0;
    let bands = null;
    if (this.override != null) {
      raw = this.override;
      bands = this._synthBands(raw, dt);
    } else if (this.on && this.analyser) {
      this.analyser.getFloatTimeDomainData(this.timeBuf);
      let sum = 0;
      for (let i = 0; i < this.timeBuf.length; i++) sum += this.timeBuf[i] * this.timeBuf[i];
      const rms = Math.sqrt(sum / this.timeBuf.length);
      const dbfs = 20 * Math.log10(rms + 1e-8);
      raw = clamp((dbfs + 55) * 1.8 * this.sens, 0, 100);
      // 주파수 밴드 (스튜디오 오디오)
      this.analyser.getByteFrequencyData(this.freq);
      bands = new Array(BAR_N).fill(0);
      const maxBin = 180;
      for (let i = 0; i < BAR_N; i++) {
        const a = Math.floor(1 + Math.pow(i / BAR_N, 1.6) * maxBin);
        const b = Math.max(a + 1, Math.floor(1 + Math.pow((i + 1) / BAR_N, 1.6) * maxBin));
        let s = 0, n = 0;
        for (let k = a; k < b && k < this.freq.length; k++) { s += this.freq[k]; n++; }
        const avg = n ? s / n : 0;
        bands[i] = clamp(avg * 1.35, 0, 100);
      }
    }
    this.rawLevel = raw;
    const k = 1 - Math.exp(-dt * 14);         // 부드럽게 따라가기
    this.level += (raw - this.level) * k;
    if (bands) this._bands = bands;
    // 밴드도 부드럽게
    if (this._bands) {
      for (let i = 0; i < BAR_N; i++) this.bandDisp[i] += ((this._bands[i] || 0) - this.bandDisp[i]) * Math.min(1, dt * 16);
    }
    this._paint(dt);
  }

  _synthBands(level, dt) {
    const out = new Array(BAR_N).fill(0);
    const t = performance.now() / 1000;
    for (let i = 0; i < BAR_N; i++) {
      const shape = 0.55 + 0.45 * Math.sin((i / BAR_N) * Math.PI * 1.35 + 0.5);
      const wob = 0.82 + 0.18 * Math.sin(t * (5 + (i % 5)) + i * 1.7);
      out[i] = clamp(level * shape * wob, 0, 100);
    }
    return out;
  }

  _zoneOf(v) {
    return v >= NOISE_RED ? 'r' : (v >= NOISE_YEL ? 'y' : 'g');
  }

  _setMsg(text, hl) {
    if (this._msgText === text) return;
    this._msgText = text;
    this.msgEl.style.color = '';
    this.msgEl.innerHTML = hl ? `${esc(text)} <span class="hl">${esc(hl)}</span>` : esc(text);
  }

  _paint(dt = 0, forceIdle = false) {
    if (this.state === 'error') return;
    const lv = forceIdle ? 0 : clamp(this.level, 0, 100);
    const zone = this._zoneOf(lv);
    this.zone = zone;
    const idle = !this.on && this.override == null;

    if (this.mode === 'balloon') this._paintBalloon(lv, zone, idle, dt);
    else if (this.mode === 'cat') this._paintCat(lv, zone, idle);
    else if (this.mode === 'popcorn') this._paintPopcorn(lv, zone, idle, dt);
    else if (this.mode === 'studio') this._paintStudio(lv, zone, idle);
    else if (this.mode === 'db') this._paintDb(lv, zone, idle);
  }

  /* ───────── 🎈 풍선 팡! ───────── */
  _resetBalloon() {
    this.bal.popped = false;
    this.bal.redSince = 0;
    $('#nmBurst').style.display = 'none';
    const g = $('#nmBal');
    if (g) g.style.visibility = '';
    $('#nmBalloonSvg').classList.remove('shake');
  }

  _paintBalloon(lv, zone, idle, dt) {
    const svg = $('#nmBalloonSvg');
    const g = $('#nmBal');
    const burst = $('#nmBurst');
    const now = performance.now();
    if (this.bal.popped) {
      if (now - this.bal.popAt > 3600) this._resetBalloon();
      this._setMsg(MSG.balloon.pop);
      return;
    }
    // 기준 초과가 0.32초 이어지면 펑!
    if (lv >= NOISE_RED) {
      if (!this.bal.redSince) this.bal.redSince = now;
      if (now - this.bal.redSince > 320) {
        this.bal.popped = true;
        this.bal.popAt = now;
        g.style.visibility = 'hidden';
        burst.style.display = '';
        svg.classList.remove('shake');
        this._setMsg(MSG.balloon.pop);
        return;
      }
    } else {
      this.bal.redSince = 0;
    }
    g.style.visibility = '';
    const s = 0.56 + (lv / 100) * 0.95;
    g.style.transform = `scale(${s.toFixed(3)})`;
    svg.classList.toggle('shake', lv >= NOISE_RED - 14);
    if (idle) this._setMsg('‘측정 시작’을 누르면 소리 크기를 재요');
    else this._setMsg(MSG.balloon[zone]);
  }

  /* ───────── 😴 잠든 고양이 ───────── */
  _paintCat(lv, zone, idle) {
    const svg = $('#nmCatSvg');
    const st = zone === 'r' ? 'st-awake' : (zone === 'y' ? 'st-warn' : 'st-sleep');
    if (svg._st !== st) {
      svg.classList.remove('st-sleep', 'st-warn', 'st-awake');
      svg.classList.add(st);
      svg._st = st;
    }
    if (idle) this._setMsg('‘측정 시작’을 누르면 소리 크기를 재요');
    else this._setMsg(MSG.cat[zone]);
  }

  /* ───────── 🍿 팝콘 통통 ───────── */
  _paintPopcorn(lv, zone, idle, dt) {
    const canvas = this.popCanvas;
    // 물리 업데이트
    const floor = this.popFloor;
    const burst = lv >= NOISE_RED && !idle;
    const jumpP = idle || lv < 22 ? 0 : ((lv - 22) / 100) * (burst ? 0.085 : 0.022);
    for (const k of this.kernels) {
      if (k.rest) {
        if (jumpP > 0 && Math.random() < jumpP * Math.max(dt, 0.012) * 60) {
          k.rest = false;
          k.vy = -(360 + lv * 9 + Math.random() * 420);
          k.vx = (Math.random() - 0.5) * (burst ? 520 : 260);
          k.flash = 0.16;
        }
      } else {
        k.vy += 2300 * dt;
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        if (k.x < 16) { k.x = 16; k.vx = Math.abs(k.vx) * 0.6; }
        if (k.x > 1304) { k.x = 1304; k.vx = -Math.abs(k.vx) * 0.6; }
        if (k.y >= floor - k.r) {
          k.y = floor - k.r;
          if (Math.abs(k.vy) > 210 && Math.random() < 0.75) { k.vy = -Math.abs(k.vy) * 0.42; k.vx *= 0.7; }
          else { k.vy = 0; k.vx = 0; k.rest = true; }
        }
        if (k.y < 22 + k.r) { k.y = 22 + k.r; k.vy = Math.abs(k.vy) * 0.35; }
      }
      if (k.flash > 0) k.flash -= dt;
      if (k.rest && lv > 20 && !idle) k.x += Math.sin(performance.now() / 90 + k.rot * 10) * 0.35;
    }
    // 그리기
    const ctx = this.popCtx;
    ctx.clearRect(0, 0, 1320, 444);
    // 바닥 그림자
    ctx.save();
    ctx.fillStyle = 'rgba(180,150,110,.14)';
    ctx.fillRect(60, floor - 4, 1200, 10);
    ctx.restore();
    for (const k of this.kernels) {
      const R = k.r * (k.flash > 0 ? 1.35 : 1);
      ctx.save();
      ctx.translate(k.x, k.y - (k.rest ? 0 : 0));
      // 팝콘 모양: 작은 원 3개가 뭉친 폭신한 덩어리
      ctx.fillStyle = k.col;
      ctx.strokeStyle = 'rgba(150,100,50,.35)';
      ctx.lineWidth = 2;
      const lobes = [[-R * 0.5, R * 0.15, R * 0.72], [R * 0.48, R * 0.12, R * 0.7], [0, -R * 0.42, R * 0.78]];
      lobes.forEach(([ox, oy, rr]) => {
        ctx.beginPath(); ctx.arc(ox, oy, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.beginPath(); ctx.arc(-R * 0.25, -R * 0.62, R * 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // '팝콘 폭발!' 배너
    const now = performance.now();
    if (burst && now > this.lastBurst + 1400) {
      this.lastBurst = now;
      const b = this.popBurstEl;
      b.classList.remove('on');
      void b.offsetWidth;
      b.classList.add('on');
    }
    if (idle) this._setMsg('‘측정 시작’을 누르면 소리 크기를 재요');
    else if (zone === 'r') this._setMsg(MSG.popcorn.r);
    else this._setMsg(MSG.popcorn[zone]);
  }

  /* ───────── 🎛️ 스튜디오 오디오 ───────── */
  _paintStudio(lv, zone, idle) {
    const studio = $('#nmStudio');
    for (let i = 0; i < BAR_N; i++) {
      const v = clamp(this.bandDisp[i], 3, 100);
      const b = this.bars[i];
      b.style.height = v.toFixed(1) + '%';
      b.classList.toggle('hot', v >= NOISE_RED);
    }
    studio.classList.toggle('warning', zone === 'r');
    if (idle) this._setMsg('‘측정 시작’을 누르면 소리 크기를 재요');
    else this._setMsg(MSG.studio[zone]);
  }

  /* ───────── 📊 dB 게이지 ───────── */
  _paintDb(lv, zone, idle) {
    $('#nmDbNum').textContent = String(Math.round(lv));
    $('#nmDbFill').style.width = lv.toFixed(1) + '%';
    $('#nmDbMark').style.left = lv.toFixed(1) + '%';
    if (idle) this._setMsg('‘측정 시작’을 누르면 소리 크기를 재요');
    else this._setMsg(MSG.db[zone]);
  }

  /** 테스트용 상태 */
  getState() {
    return { state: this.state, on: this.on, mode: this.mode, level: Math.round(this.level), zone: this.zone, popped: this.bal.popped, sens: this.sens, err: this.errMsg };
  }
}
