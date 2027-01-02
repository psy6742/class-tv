/* writing.js — 📝 글씨 (한글 공책 · 가로칸 1~14 조절(기본 10) · 항상 1:1 정사각형 칸 · 줄 수 자동 · 한 칸에 한 글자 · 점선 글자 모양 · 색/굵기 자유 선 그리기)
   격자·캔버스 좌표는 .wr-book 내용 크기(1292×568 설계 px) 기준. #stage 가 통째로 확대·축소돼도 좌표는 그대로다.
   v1.5: 글씨 칸 글꼴 = 강원교육모두체 Bold(CDN @font-face, 파일 번들 없음) · 칸 높이에 맞춰 글씨 크기 자동(약 88% 채움)
         · 가로칸 수 −/＋(1~14, localStorage) · 글자 모양 점선 색 팔레트(기본 빨강)
   v1.6: 칸은 언제나 1:1 정사각형 — 1~4칸은 1줄 고정·네 값 모두 같은 최대 크기, 5~14칸은 줄 수 자동(가용 영역 가운데 정렬)
         · 글씨·열십자 점선·모양선(굵기·점선 간격)이 칸 크기에 비례해 확대·축소
   v1.7: 문장부호 위치 정렬(. , 좌하단 · ? ! 정중앙) · 직선 따옴표(' ") 자동 여닫음 + 정식 둥근 따옴표(‘ ’ “ ”) 굵은 투명 SVG
         · 모양 지우기 버튼 · 흰 공책 테두리가 격자에 딱 맞고 가운데 정렬 · 캔버스를 격자 크기에 맞춰 동기화
   v1.8: 따옴표(‘ ’ “ ”)는 수동 SVG 를 버리고 강원교육모두체 Bold 의 실제 ‘,’ 글자를 돌려 쓴다
         (닫는 따옴표 = 좌상단 · 여는 따옴표 = 우상단 · 잉크 중심 180° 회전 · 칸=100 단위 비율 그대로) */
import { $, $$, clamp } from './util.js';

export const WR_COLS = 10;                    // 기본 가로칸
export const WR_COLS_MIN = 1, WR_COLS_MAX = 14;
export const WR_W = 1292, WR_H = 568;         // CSS 의 .wr-book 내용 크기와 같아야 한다
export const WR_GAP = 2;                      // 칸 사이 간격(설계 px)
const DPR = 2;
const HANG_EXTRA = 46;                        // CSS --wr-hangpad 와 같은 값 (공책 오른쪽 여백칸)
export const WR_HANG_EXTRA = HANG_EXTRA;
export const WR_COLORS = { red: '#EF5350', blue: '#2F7BE8', green: '#1EA672', purple: '#8A5BE0', black: '#24344A' };
/* 글자 모양 점선 색 — 기본 빨강 (#E85050) */
export const WR_SHAPE_COLORS = { red: '#E85050', blue: '#2F7BE8', green: '#1EA672', purple: '#8A5BE0', black: '#24344A', sky: '#38A8E8' };
export const WR_SHAPE_COLOR_NAMES = { red: '빨강', blue: '파랑', green: '초록', purple: '보라', black: '검정', sky: '하늘' };
export const WR_SHAPE_NAMES = { arrow: '화살표', mountain: '산', square: '네모', diamond: '다이아몬드', none: '없음' };
/* v1.3에 있던 옛 이름(tilted/triTilt, tri/triUp, hex)이 남아 있어도 안전하게 새 이름으로 옮긴다.
   hex(육각형)는 없앤 도형이라 ‘없음’으로 → 모양이 지워진다. */
export const WR_SHAPE_ALIAS = { tilted: 'arrow', triTilt: 'arrow', tri: 'mountain', triUp: 'mountain', hex: 'none' };

/* 강원교육모두체 Bold(눈누 공식 CDN) — 칸 높이 168px에서 글씨 167px일 때 ‘칭’ 세로 잉크가 147px(87.5%)로 측정됐다.
   → 글씨 크기 = 칸 높이 × 0.994 (칸 높이 112px → 약 111px). 칸이 좁아지면(가로칸 ↑) 글자 폭에 맞춰 조금 줄인다. */
const FONT_H = 0.994, FONT_W = 1.17;
const STORE_KEY = 'class-tv:writing';
/* 문장부호 기준 위치 — 칸 안에서 잉크 중심이 놓일 곳(0~1). . , 는 좌하단, ? ! 는 정중앙 */
const PUNCT_POS = { dot: [0.27, 0.77], comma: [0.27, 0.795], qmark: [0.50, 0.50], excl: [0.50, 0.50] };
const PUNCT_CHAR = { dot: '.', comma: ',', qmark: '?', excl: '!' };

/* 따옴표(‘ ’ “ ”) — v1.8: 강원교육모두체 Bold 의 실제 ‘,’ 글자를 돌려 쓴다 (수동 SVG 없음 · 폰트 파일 복사 없음).
   · 닫는 따옴표(’ ”) = 칸의 좌상단 · 여는 따옴표(‘ “) = 칸의 우상단(잉크 중심 180° 회전)
   · 좌표는 칸=100 단위의 ‘,’ 잉크 중심 — 글씨 크기 = 칸 × 0.994 라서 1~14칸 어떤 칸 크기에서도 같은 비율
   · 직선 따옴표(' ")는 _resolveText 가 문맥을 보고 ‘ ’ “ ”로 바꿔 준다 */
const QUOTE_COMMA = {
  cs: [15.25, 24.65],                                  // ’  , 1개 (좌상단)
  co: [84.75, 24.65],                                  // ‘  , 1개 (우상단 · 180°)
  dc1: [19.05, 24.65], dc2: [35.05, 24.65],            // ”  , 2개 (좌상단)
  do1: [64.95, 24.65], do2: [80.95, 24.65],            // “  , 2개 (우상단 · 180°)
};
const QUOTE_MARKUP = {
  '’': '<i class="wr-q q-cs">,</i>',
  '‘': '<i class="wr-q q-co">,</i>',
  '”': '<i class="wr-q q-dc1">,</i><i class="wr-q q-dc2">,</i>',
  '“': '<i class="wr-q q-do1">,</i><i class="wr-q q-do2">,</i>',
};
export function writingQuoteHtml(ch) {
  return QUOTE_MARKUP[ch] || '';
}

/* 칸 배치 계산 — 언제나 1:1 정사각형(cell × cell)
   · 1~4칸: 한 줄(rows=1) 고정. 1·2·3·4칸 모두 4칸이 가로에 딱 들어가는 같은 크기
            cell = floor(min(H, (W - gap*3) / 4)), 그리드는 가로·세로 가운데 정렬.
   · 5~14칸: cellW = (W - gap*(cols-1)) / cols 로 세로에 들어가는 줄 수
            rows = max(1, floor((H + gap) / (cellW + gap))) 를 구하고,
            아래가 크게 비면(남는 높이 > (cellW+gap)*0.40) 한 줄 늘려 채운다(칸이 cellW 의 85% 이상일 때만).
            칸 크기는 floor(cellW) 또는 floor((H - gap*(rows-1)) / rows) — 가로·세로가 같은 정사각형. */
export function writingLayout(cols, W = WR_W, H = WR_H, gap = WR_GAP) {
  const num = Number(cols);
  const c = clamp(Number.isFinite(num) ? Math.round(num) : WR_COLS, WR_COLS_MIN, WR_COLS_MAX);
  if (c <= 4) {
    const cell = Math.floor(Math.min(H, (W - gap * 3) / 4));
    return { cols: c, rows: 1, cell, gap, w: c * cell + gap * (c - 1), h: cell };
  }
  const cellW = (W - gap * (c - 1)) / c;
  const fit = Math.max(1, Math.floor((H + gap) / (cellW + gap)));
  let rows = fit, cell = Math.floor(cellW);
  const leftover = H - (fit * cellW + gap * (fit - 1));
  if (leftover > (cellW + gap) * 0.40) {
    const next = fit + 1;
    const cand = Math.floor((H - gap * (next - 1)) / next);
    if (cand >= cellW * 0.85) { rows = next; cell = cand; }
  }
  while (rows > 1 && rows * cell + gap * (rows - 1) > H) rows -= 1;
  return { cols: c, rows, cell, gap, w: c * cell + gap * (c - 1), h: rows * cell + gap * (rows - 1) };
}

function normShape(shape) {
  const s = String(shape == null ? '' : shape);
  if (s in WR_SHAPE_NAMES) return s;
  if (s in WR_SHAPE_ALIAS) return WR_SHAPE_ALIAS[s];
  return null;
}

/* 글자 모양 점선 도형 — 교과서 ‘글자 모양에 맞게 쓰기’ 표 참고 (viewBox 0 0 100 100)
   · 화살표 = 대칭 `<` (오른쪽 위 → 왼쪽 정가운데 → 오른쪽 아래, 닫는 세로 선 없음)
   · 산 = 대칭 `∧` (왼쪽 아래 → 위 정가운데 → 오른쪽 아래, 바닥 가로선 없음)
   · 점선은 CSS(.wr-shape-svg *)가 그리고, 여기서는 선 모양(열린 두 변)만 정한다 */
const SHAPE_SVG = {
  arrow: '<polyline points="92,6 8,50 92,94"/>',
  mountain: '<polyline points="8,94 50,6 92,94"/>',
  square: '<rect x="7" y="7" width="86" height="86" rx="3"/>',
  diamond: '<polygon points="50,4 96,50 50,96 4,50"/>',
};

export class WritingPad {
  constructor() {
    this.input = $('#wrInput');
    this.grid = $('#wrGrid');
    this.book = $('#wrBook');
    this.canvas = $('#wrCanvas');
    this.ctx = this.canvas.getContext('2d');
    this._renderKeys = [];
    this._mctx = null;
    this.hangsEl = $('#wrHangs');
    this.cellHangs = [];
    this._hangKey = '';
    this._hangLeft = { dot: 0, comma: 0, qmark: 0, excl: 0 };
    this._hangGeom = {};

    this.cols = WR_COLS;
    this.shapeColor = 'red';
    this._loadState();
    this.geom = writingLayout(this.cols);
    this.rows = this.geom.rows;

    const N = this.cols * this.rows;
    this.text = '';
    this.cellChars = new Array(N).fill('');
    this.cellOrd = new Array(N).fill(-1);
    this.used = 0;
    this.shapes = new Array(N).fill('none');
    this.shapeColors = new Array(N).fill(null);
    this.selected = -1;
    this.shapeTool = 'none';           // 지금 칸을 누르면 씌울 모양
    this.color = 'red';
    this.size = 5;
    this.fontSize = 111;
    this.strokes = [];
    this.cur = null;
    this.down = null;

    this._buildGrid();
    this._bind();
    this._updateSizeDot();
    this._updateColUI();
    this._updateShapeColorUI();
    this.layout();
    this._fitFont();
    // 강원교육모두체를 미리 받아 둔다(첫 글자에서 바로 보이도록) — 글꼴이 준비되면 문장부호 위치를 다시 계산
    try { if (document.fonts && document.fonts.load) document.fonts.load('700 100px GangwonModu', '칭찬머리공부보고').then(() => this._updatePunctVars()).catch(() => {}); } catch (e) { /* 무시 */ }
    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) document.fonts.ready.then(() => this._updatePunctVars()).catch(() => {});
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this._fitFont());
      this._ro.observe(this.grid);
    }
    window.addEventListener('resize', () => this._fitFont());
  }

  /* ───────── 저장 (가로칸 수 · 점선 색) ───────── */
  _loadState() {
    try {
      const o = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (o && o.cols != null && Number.isFinite(Number(o.cols))) this.cols = clamp(Math.round(Number(o.cols)), WR_COLS_MIN, WR_COLS_MAX);
      if (o && typeof o.shapeColor === 'string' && (o.shapeColor in WR_SHAPE_COLORS)) this.shapeColor = o.shapeColor;
    } catch (e) { /* 손상된 저장값은 기본값으로 */ }
  }

  _saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ cols: this.cols, shapeColor: this.shapeColor })); } catch (e) { /* 무시 */ }
  }

  _buildGrid(resize = true) {
    const grid = this.grid;
    this.geom = writingLayout(this.cols);
    this.rows = this.geom.rows;
    const G = this.geom;
    const setVar = (k, v) => {
      grid.style.setProperty(k, v);
      if (this.book) this.book.style.setProperty(k, v);
    };
    setVar('--wr-cols', String(this.cols));
    setVar('--wr-rows', String(this.rows));
    setVar('--wr-cell', G.cell + 'px');
    setVar('--wr-gw', G.w + 'px');
    setVar('--wr-gh', G.h + 'px');
    let html = '';
    for (let i = 0; i < this.cols * this.rows; i++) {
      html += `<div class="wr-cell" data-i="${i}" data-row="${Math.floor(i / this.cols)}" data-col="${i % this.cols}">`
        + `<svg class="wr-cross-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="50" y1="8" x2="50" y2="92"/><line x1="8" y1="50" x2="92" y2="50"/></svg>`
        + `<svg class="wr-shape-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg><span class="wr-ch" data-ch="${i}"></span></div>`;
    }
    grid.innerHTML = html;
    this.cells = $$('#wrGrid .wr-cell');
    this.chEls = this.cells.map(c => c.querySelector('.wr-ch'));
    this.svgEls = this.cells.map(c => c.querySelector('.wr-shape-svg'));
    this._renderKeys = new Array(this.cells.length).fill('\u0000');
    for (let i = 0; i < this.cells.length; i++) this._renderShape(i);
    if (resize) this._resizeCanvas();
  }

  /* 자유 그리기 캔버스를 지금 격자(gridW × gridH)에 딱 맞춘다 — 기존 선은 같은 비율로 다시 그린다 */
  _resizeCanvas() {
    const G = this.geom;
    this.gw = G.w;
    this.gh = G.h;
    this.canvas.width = Math.max(1, Math.round(G.w * DPR));
    this.canvas.height = Math.max(1, Math.round(G.h * DPR));
    this.ctx = this.canvas.getContext('2d');
    this.ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    this.redraw();
  }

  _scaleStrokes(oldG, newG) {
    if (!this.strokes.length || !oldG || !oldG.w || !oldG.h) return;
    const sx = newG.w / oldG.w, sy = newG.h / oldG.h, sc = newG.cell / oldG.cell;
    this.strokes.forEach(s => {
      s.pts = s.pts.map(([x, y]) => [clamp(x * sx, 0, newG.w), clamp(y * sy, 0, newG.h)]);
      s.size = clamp(s.size * sc, 1, 44);
    });
  }

  _bind() {
    // 키보드 입력 → 한 칸에 한 글자
    this.input.addEventListener('input', () => { this.text = this.input.value; this.layout(); });

    // 글자 모양 버튼 — 지금 고른 칸에 바로 씌우고, 이어서 누르는 칸에도 같은 모양
    $$('#wrShapes .wr-shape').forEach(btn => btn.addEventListener('click', () => this.setShapeTool(btn.dataset.shape)));
    // 글자 모양 점선 색 팔레트 (기본 빨강)
    $$('#wrShapeColors .wr-scolor').forEach(btn => btn.addEventListener('click', () => this.setShapeColor(btn.dataset.scolor)));
    $('#wrClearText').addEventListener('click', () => { this.setText(''); this.input.focus(); });
    const clearShapesBtn = $('#wrClearShapes');
    if (clearShapesBtn) clearShapesBtn.addEventListener('click', () => this.clearShapes());

    // 가로칸 수 − / ＋ (1~14칸)
    const minus = $('#wrColMinus'), plus = $('#wrColPlus');
    if (minus) minus.addEventListener('click', () => this.setCols(this.cols - 1));
    if (plus) plus.addEventListener('click', () => this.setCols(this.cols + 1));

    // 선 색 · 굵기 · 되돌리기 · 선 지우기
    $$('#wrColors .wr-color').forEach(btn => btn.addEventListener('click', () => {
      this.color = btn.dataset.wcolor;
      $$('#wrColors .wr-color').forEach(b => b.classList.toggle('on', b === btn));
    }));
    $('#wrSize').addEventListener('input', e => { this.size = Number(e.target.value) || 5; this._updateSizeDot(); });
    $('#wrUndo').addEventListener('click', () => this.undo());
    $('#wrClearLines').addEventListener('click', () => this.clearLines());

    // 캔버스 — 끌면 선, 콕 누르면 칸 선택(+고른 모양 씌우기)
    this.canvas.addEventListener('pointerdown', e => this._down(e));
    this.canvas.addEventListener('pointermove', e => this._move(e));
    this.canvas.addEventListener('pointerup', e => this._up(e));
    this.canvas.addEventListener('pointercancel', e => this._up(e));
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

  _updateSizeDot() {
    const dot = $('#wrSizeDot');
    if (dot) {
      const s = clamp(this.size * 2.2, 8, 30);
      dot.style.width = s + 'px';
      dot.style.height = s + 'px';
    }
  }

  _updateColUI() {
    const num = $('#wrColNum');
    if (num) num.textContent = String(this.cols);
    const minus = $('#wrColMinus'), plus = $('#wrColPlus');
    if (minus) minus.disabled = this.cols <= WR_COLS_MIN;
    if (plus) plus.disabled = this.cols >= WR_COLS_MAX;
    if (this.grid) this.grid.style.setProperty('--wr-cols', String(this.cols));
  }

  _updateShapeColorUI() {
    $$('#wrShapeColors .wr-scolor').forEach(b => b.classList.toggle('on', b.dataset.scolor === this.shapeColor));
  }

  /* ───────── 가로칸 수 (1~14칸 · 기본 10칸) ───────── */
  setCols(n) {
    const num = Number(n);
    const next = clamp(Number.isFinite(num) ? Math.round(num) : WR_COLS, WR_COLS_MIN, WR_COLS_MAX);
    if (next === this.cols) { this._updateColUI(); return this.cols; }

    // 옛 글자 배치에서 칸마다 ‘몇 번째 글자’인지 구해, 글자 순번이 같은 새 칸으로 도형·색을 옮긴다.
    // (칸 수를 줄여 없어진 자리의 도형은 조용히 빠지고, 빈 칸에 찍어 둔 도형은 같은 자리에 남는다.)
    const newGeom = writingLayout(next);
    const oldGeom = this.geom;
    const oldMap = this._mapText(this.text, this.cols, this.rows);
    const newMap = this._mapText(this.text, next, newGeom.rows);
    const newN = next * newGeom.rows;
    const inv = new Map();
    for (let j = 0; j < newMap.N; j++) if (newMap.ord[j] >= 0) inv.set(newMap.ord[j], j);
    const remap = new Array(newN).fill(null);
    for (let i = 0; i < this.shapes.length; i++) {
      const s = this.shapes[i];
      if (!s || s === 'none') continue;
      const c = this.shapeColors[i] || this.shapeColor;
      const o = oldMap.ord[i];
      if (o != null && o >= 0 && inv.has(o)) remap[inv.get(o)] = { shape: s, color: c };
      else if (i < newN && remap[i] == null) remap[i] = { shape: s, color: c };
    }

    this.cols = next;
    this.geom = newGeom;
    this.rows = newGeom.rows;
    this.shapes = new Array(newN).fill('none');
    this.shapeColors = new Array(newN).fill(null);
    for (let j = 0; j < newN; j++) if (remap[j]) { this.shapes[j] = remap[j].shape; this.shapeColors[j] = remap[j].color; }
    this.selected = -1;
    this._buildGrid(false);
    this._scaleStrokes(oldGeom, newGeom);
    this._resizeCanvas();
    this._updateColUI();
    this.layout();
    this._fitFont();
    this._saveState();
    return this.cols;
  }

  /* ───────── 글자 (한 칸에 한 글자) ───────── */
  /* text 를 cols 열 공책에 놓았을 때 칸마다 글자(cells)와 ‘몇 번째 글자인지’(ord, 줄바꿈 제외) */
  _mapText(text, cols, rows = this.rows) {
    const N = cols * rows;
    const cells = new Array(N).fill('');
    const ord = new Array(N).fill(-1);
    let row = 0, col = 0, used = 0;
    for (const ch of Array.from(String(text == null ? '' : text))) {
      if (ch === '\r') continue;
      if (ch === '\n') { row += 1; col = 0; if (row >= rows) break; continue; }
      // v1.9: 줄 끝 띄어쓰기는 버려 다음 줄 첫 칸을 비우지 않는다
      if (ch === ' ' && col === 0 && row > 0) continue;
      const o = used;
      used += 1;
      // v1.9: 줄 끝 바로 다음 .,!? 는 앞 줄 오른쪽 칸 밖에 붙는다 (칸을 차지하지 않음)
      if (ch === '.' || ch === ',' || ch === '?' || ch === '!') {
        if (col === 0 && row > 0) {
          const pi = (row - 1) * cols + (cols - 1);
          if (row - 1 < rows && cells[pi] && cells[pi] !== ' ') continue;
        }
      }
      if (row >= rows) continue;                    // 공책 칸을 넘은 글자는 보이지 않음
      const i = row * cols + col;
      cells[i] = ch; ord[i] = o;
      col += 1;
      if (col >= cols) { col = 0; row += 1; }
    }
    return { cells, ord, used, N };
  }

  setText(t) {
    this.text = String(t == null ? '' : t);
    if (this.input.value !== this.text) this.input.value = this.text;
    this.layout();
  }

  /* 칸마다 글자·문장부호 종류 계산 — 직선 따옴표(' ")는 문맥을 보고 여닫음(‘ ’ “ ”)으로 바꾼다
     v1.9 줄바꿈 규칙:
       · 줄 끝의 띄어쓰기(공백)는 버려 다음 줄 첫 칸을 비우지 않는다
       · 줄 끝 바로 다음에 오는 .,!? 는 다음 줄 첫 칸으로 넘기지 않고 그 줄 오른쪽 칸 밖에 붙여 표시(hangs) */
  _resolveText(text, cols, rows = this.rows) {
    const N = cols * rows;
    const cells = new Array(N).fill('');
    const kinds = new Array(N).fill('');
    const ord = new Array(N).fill(-1);
    let row = 0, col = 0, used = 0, prev = '';
    const open = { s: false, d: false };
    const hangs = [];
    for (let ch of Array.from(String(text == null ? '' : text))) {
      if (ch === '\r') continue;
      if (ch === '\n') { prev = '\n'; row += 1; col = 0; continue; }
      if (ch === ' ' && col === 0 && row > 0) { prev = ' '; continue; }   // v1.9 줄 끝 공백 버림
      const o = used;
      used += 1;
      let out = ch;
      if (ch === '"' || ch === "'") {
        const fam = ch === '"' ? 'd' : 's';
        const openCtx = prev === '' || prev === '\n' || /\s/.test(prev) || /[(\[{<\-–—\/]/.test(prev);
        const opening = openCtx ? true : !open[fam];
        open[fam] = opening;
        out = fam === 'd' ? (opening ? '“' : '”') : (opening ? '‘' : '’');
      } else if (ch === '“') open.d = true;
      else if (ch === '”') open.d = false;
      else if (ch === '‘') open.s = true;
      else if (ch === '’') open.s = false;
      let kind = 'normal';
      if (out === '“' || out === '‘') kind = 'quote-open';
      else if (out === '”' || out === '’') kind = 'quote-close';
      else if (out === '.') kind = 'dot';
      else if (out === ',') kind = 'comma';
      else if (out === '?') kind = 'qmark';
      else if (out === '!') kind = 'excl';
      else if (out === ' ') kind = 'space';
      if (row < rows) {
        // v1.9: 줄 끝 바로 다음 문장부호는 앞 줄 오른쪽 칸 밖에 붙인다
        if ((kind === 'dot' || kind === 'comma' || kind === 'qmark' || kind === 'excl') && col === 0 && row > 0) {
          const pi = (row - 1) * cols + (cols - 1);
          if (cells[pi] && cells[pi] !== ' ') {
            hangs.push({ row: row - 1, kind, ch: out, ord: o });
            prev = out;
            continue;
          }
        }
        const i = row * cols + col;
        cells[i] = out; kinds[i] = kind; ord[i] = o;
        col += 1;
        if (col >= cols) { col = 0; row += 1; }
      }
      prev = out;
    }
    return { cells, kinds, ord, used, N, hangs };
  }

  layout() {
    const cols = this.cols, rows = this.rows, N = cols * rows;
    const m = this._resolveText(this.text, cols, rows);
    this.cellChars = m.cells;
    this.cellKinds = m.kinds;
    this.cellOrd = m.ord;
    this.used = m.used;
    for (let i = 0; i < N; i++) {
      const ch = m.cells[i];
      const kind = m.kinds[i];
      const el = this.chEls[i];
      if (!el) continue;
      const show = ch && ch !== ' ' ? ch : '';
      const rkey = kind + '\u0001' + (show || '');
      if (this._renderKeys[i] !== rkey) {
        this._renderKeys[i] = rkey;
        el.className = 'wr-ch';
        el.removeAttribute('data-quote');
        if (kind === 'quote-open' || kind === 'quote-close') {
          el.classList.add('quote', kind);
          el.setAttribute('data-quote', show);
          el.innerHTML = writingQuoteHtml(show);
        } else if (kind === 'dot' || kind === 'comma' || kind === 'qmark' || kind === 'excl') {
          el.classList.add('punct', 'p-' + kind);
          el.textContent = show;
        } else {
          el.textContent = show;
        }
      }
      this.cells[i].classList.toggle('has', !!show);
      this.cells[i].classList.toggle('space', kind === 'space');
      this.cells[i].dataset.ch = ch || '';
      this.cells[i].dataset.kind = kind;
    }
    this.cellHangs = m.hangs || [];
    this._renderHangs();
    const cnt = $('#wrCount');
    if (cnt) {
      cnt.textContent = `${m.used} / ${N}칸`;
      cnt.classList.toggle('over', m.used > N);
    }
  }

  /* 줄 끝에 붙이는 문장부호(.,!?) — v2.1: 공책 오른쪽 테두리 바로 바깥, 그 줄의 기준선 높이에 흰 배지 정가운데로 */
  _renderHangs() {
    const hEl = this.hangsEl;
    if (!hEl) return;
    const hangs = this.cellHangs || [];
    const G = this.geom;
    const geom = this._hangGeom || {};
    const key = hangs.map(h => `${h.row}:${h.kind}:${h.ch}`).join('|')
      + '#' + G.cell + '#' + G.w
      + '#' + ['dot', 'comma', 'qmark', 'excl'].map(k => (geom[k] ? geom[k].w.toFixed(1) + 'x' + geom[k].h.toFixed(1) : '')).join(',');
    if (key === this._hangKey) return;
    this._hangKey = key;
    const BORDER = 16;        // 격자 시작 → 공책 바깥 오른쪽 테두리 (패딩 4 + 테두리 4, 양쪽)
    const GAP_OUT = 6;        // 공책 테두리 바깥으로 띄우는 간격
    const byRow = new Map();
    hEl.innerHTML = hangs.map(h => {
      const g = geom[h.kind] || { w: G.cell * 0.5, h: G.cell * 0.5 };
      const k = byRow.get(h.row) || 0;
      byRow.set(h.row, k + 1);
      const left = G.w + BORDER + GAP_OUT + k * (g.w + 5);
      const fy = PUNCT_POS[h.kind] ? PUNCT_POS[h.kind][1] : 0.5;
      const cy = h.row * (G.cell + G.gap) + G.cell * fy;
      const top = cy - g.h / 2;
      return `<span class="wr-hang punct p-${h.kind}" data-hrow="${h.row}" data-hkind="${h.kind}" style="left:${left.toFixed(1)}px;top:${top.toFixed(1)}px;width:${g.w.toFixed(1)}px;height:${g.h.toFixed(1)}px"><i class="wr-hang-bg"><span class="wr-hang-ch">${h.ch}</span></i></span>`;
    }).join('');
  }

  /* 칸 크기에 맞춘 글씨 크기 — 칸 높이의 약 88%를 ‘칭’ 잉크가 채우도록 (칸 높이 112px → 약 111px) */
  _fitFont() {
    if (!this.cells || !this.cells.length) return;
    const stage = document.getElementById('stage');
    const sr = stage ? stage.getBoundingClientRect() : null;
    const k = (sr && sr.width ? sr.width / 1600 : 1) || 1;   // 화면 배율(--k)
    const cr = this.cells[0].getBoundingClientRect();
    if (!cr.width || !cr.height) return;
    const cellW = cr.width / k, cellH = cr.height / k;
    const fs = Math.min(cellH * FONT_H, cellW * FONT_W);
    this.fontSize = Math.round(fs * 10) / 10;
    this.grid.style.setProperty('--wr-fs', this.fontSize + 'px');
    this.grid.style.setProperty('--wr-dy', (this.fontSize * 0.006).toFixed(2) + 'px');   // 광학 세로 중앙 보정(칭 위/아래 여백 같게, 약 +0.7px)
    this._updatePunctVars();
  }

  /* 문장부호 위치 — 새로 그린 글자의 실제 잉크 상자를 재서 . , 는 좌하단, ? ! 는 정중앙에 놓는다 */
  _updatePunctVars() {
    if (!this.grid || !this.geom || !(this.fontSize > 0)) return;
    try {
      if (!this._mctx) this._mctx = document.createElement('canvas').getContext('2d');
      const ctx = this._mctx;
      const F = 100;
      ctx.font = `700 ${F}px GangwonModu, Mapo, sans-serif`;
      const cell = this.geom.cell;
      const k = this.fontSize / F;
      Object.keys(PUNCT_POS).forEach(kind => {
        const m = ctx.measureText(PUNCT_CHAR[kind]);
        const adv = m.width || F * 0.3;
        const fbA = Number.isFinite(m.fontBoundingBoxAscent) ? m.fontBoundingBoxAscent : F * 0.88;
        const fbD = Number.isFinite(m.fontBoundingBoxDescent) ? m.fontBoundingBoxDescent : F * 0.12;
        const baseY = (F - (fbA + fbD)) / 2 + fbA;
        const inkCx = (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
        const inkCy = baseY + (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2;
        const offX = (inkCx - adv / 2) * k;      // span(가운데 정렬) 기준 잉크 중심 어긋남
        const offY = (inkCy - F / 2) * k;
        const [fx, fy] = PUNCT_POS[kind];
        const dx = (fx - 0.5) * cell - offX;
        const dy = (fy - 0.5) * cell - offY;
        this.grid.style.setProperty('--wr-p-' + kind + '-x', (dx / this.fontSize).toFixed(4) + 'em');
        this.grid.style.setProperty('--wr-p-' + kind + '-y', (dy / this.fontSize).toFixed(4) + 'em');
        // v2.1 줄 끝 배지 — 배지 정가운데에 문장부호 잉크가 오도록 배지 크기·잉크 보정값을 잰다
        const inkW = ((m.actualBoundingBoxRight || 0) + (m.actualBoundingBoxLeft || 0)) * k;
        const inkH = ((m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0)) * k;
        const small = (kind === 'dot' || kind === 'comma');
        const hw = small ? Math.max(0.46 * cell, inkW + 0.30 * cell) : Math.max(0.54 * cell, inkW + 0.26 * cell);
        const hh = small ? Math.max(0.24 * cell, inkH + 0.12 * cell) : Math.max(0.74 * cell, inkH + 0.16 * cell);
        this._hangGeom[kind] = { w: hw, h: hh };
        if (this.hangsEl) {
          this.hangsEl.style.setProperty('--wr-ink-' + kind + '-x', (-offX / this.fontSize).toFixed(4) + 'em');
          this.hangsEl.style.setProperty('--wr-ink-' + kind + '-y', (-offY / this.fontSize).toFixed(4) + 'em');
        }
        this._hangLeft[kind] = this.geom.w + 16 + 6;
        void fx;
      });
      this._updateQuoteVars(ctx, F);
      this._hangKey = '';
      this._renderHangs();
    } catch (e) { /* 측정 실패해도 기본 글자 위치는 그대로 */ }
  }

  /* 따옴표(실제 ‘,’ 글자) 위치 — 잉크 상자를 재서 칸=100 단위의 잉크 중심 좌표를 em 으로 바꿔 둔다.
     칸 크기 = 글씨 크기 / 0.994 이므로 em 값은 칸이 커지고 작아져도 그대로 통한다. */
  _updateQuoteVars(ctx, F = 100) {
    if (!this.grid) return;
    const m = ctx.measureText(',');
    const fbA = Number.isFinite(m.fontBoundingBoxAscent) ? m.fontBoundingBoxAscent : F * 0.88;
    const fbD = Number.isFinite(m.fontBoundingBoxDescent) ? m.fontBoundingBoxDescent : F * 0.12;
    const baseY = (F - (fbA + fbD)) / 2 + fbA;
    const icx = (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;      // 글자 상자 왼쪽 → ‘,’ 잉크 중심
    const icy = baseY + (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2;
    const icxEm = icx / F, icyEm = icy / F;
    const K = 1 / FONT_H;                                                       // 칸(100) → em
    Object.keys(QUOTE_COMMA).forEach(key => {
      const [fx] = QUOTE_COMMA[key];
      this.grid.style.setProperty('--wr-q-' + key, (fx / 100 * K - icxEm).toFixed(4) + 'em');
    });
    this.grid.style.setProperty('--wr-q-top', (QUOTE_COMMA.cs[1] / 100 * K - icyEm).toFixed(4) + 'em');
    this.grid.style.setProperty('--wr-q-ox', icxEm.toFixed(4) + 'em');
    this.grid.style.setProperty('--wr-q-oy', icyEm.toFixed(4) + 'em');
  }

  /* ───────── 글자 모양 점선 도형 ─────────
     · 모양을 고른 뒤 칸을 콕누르면 그 칸에 모양이 씌워진다 (연이어 여러 칸)
     · 먼저 칸을 골라 둔 경우: 그 칸에 아직 모양이 없으면 고른 모양을 바로 씌우고,
       이미 다른 모양이 있으면 모양만 바꾼다 (이어서 칸을 누를 때 앞 칸을 덮어쓰지 않도록)
     · ‘없음’은 지금 고른 칸의 모양을 지운다 */
  setShapeTool(shape) {
    const s = normShape(shape);
    if (!s) return;
    this.shapeTool = s;
    $$('#wrShapes .wr-shape').forEach(b => b.classList.toggle('on', b.dataset.shape === s));
    if (this.selected < 0) return;
    if (s === 'none' || this.shapes[this.selected] === 'none') this.applyShape(this.selected, s);
  }

  /* 점선 색 고르기 — 이어서 찍는 도형에 적용하고, 지금 고른 칸에 도형이 있으면 그 칸 색도 바로 바꾼다 */
  setShapeColor(key) {
    if (!(key in WR_SHAPE_COLORS)) return false;
    this.shapeColor = key;
    this._updateShapeColorUI();
    if (this.selected >= 0 && this.selected < this.shapes.length && this.shapes[this.selected] !== 'none') {
      this.shapeColors[this.selected] = key;
      this._renderShape(this.selected);
    }
    this._saveState();
    return true;
  }

  applyShape(i, shape, color) {
    const s = normShape(shape);
    if (i < 0 || i >= this.shapes.length || !s) return;
    this.shapes[i] = s;
    this.shapeColors[i] = s === 'none' ? null : ((color && (color in WR_SHAPE_COLORS)) ? color : this.shapeColor);
    this._renderShape(i);
  }

  _renderShape(i) {
    const svg = this.svgEls[i], cell = this.cells[i];
    if (!svg || !cell) return;
    const s = this.shapes[i] || 'none';
    svg.innerHTML = s === 'none' ? '' : SHAPE_SVG[s];
    if (s === 'none') {
      svg.style.removeProperty('--wr-shape-color');
      cell.dataset.shape = 'none';
      cell.dataset.shapecolor = '';
    } else {
      const ck = this.shapeColors[i] || this.shapeColor;
      svg.style.setProperty('--wr-shape-color', WR_SHAPE_COLORS[ck] || WR_SHAPE_COLORS.red);
      cell.dataset.shape = s;
      cell.dataset.shapecolor = ck;
    }
  }

  selectCell(i) {
    if (i < 0 || i >= this.cells.length) return;
    this.selected = i;
    this.cells.forEach((c, k) => c.classList.toggle('sel', k === i));
    if (this.shapeTool !== 'none') this.applyShape(i, this.shapeTool);
  }

  deselect() {
    this.selected = -1;
    if (this.cells) this.cells.forEach(c => c.classList.remove('sel'));
  }

  /* 모양 지우기 — 모든 칸에 찍어 둔 점선 도형을 한꺼번에 지운다 (글자·자유 선은 그대로) */
  clearShapes() {
    let n = 0;
    for (let i = 0; i < this.shapes.length; i++) {
      if (this.shapes[i] !== 'none') {
        n += 1;
        this.shapes[i] = 'none';
        this.shapeColors[i] = null;
        this._renderShape(i);
      }
    }
    return n;
  }

  /* ───────── 자유 선 그리기 (좌표 = 격자 gridW × gridH) ───────── */
  _pos(e) {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return [0, 0];
    return [clamp((e.clientX - r.left) / r.width * this.gw, 0, this.gw - 0.01), clamp((e.clientY - r.top) / r.height * this.gh, 0, this.gh - 0.01)];
  }

  _style(ctx, s) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = WR_COLORS[s.color] || '#24344A';
    ctx.fillStyle = WR_COLORS[s.color] || '#24344A';
    ctx.lineWidth = s.size;
    ctx.globalAlpha = 0.96;
  }

  _down(e) {
    if (e.pointerType === 'mouse' && e.button != null && e.button !== 0) return;
    e.preventDefault();
    const [x, y] = this._pos(e);
    this.down = { x, y, pid: e.pointerId, moved: false };
    try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
  }

  _move(e) {
    if (!this.down) return;
    const [x, y] = this._pos(e);
    if (!this.down.moved) {
      if (Math.hypot(x - this.down.x, y - this.down.y) < 6) return;      // 아직 콕 누른 것
      this.down.moved = true;
      this.cur = { color: this.color, size: this.size, pts: [[this.down.x, this.down.y], [x, y]] };
      this._drawStroke(this.ctx, this.cur);
      return;
    }
    const pts = this.cur.pts;
    const [px, py] = pts[pts.length - 1];
    if (Math.hypot(x - px, y - py) < 0.8) return;
    pts.push([x, y]);
    const ctx = this.ctx;
    ctx.save();
    this._style(ctx, this.cur);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.restore();
  }

  _up(e) {
    if (!this.down) return;
    const d = this.down;
    this.down = null;
    try { this.canvas.releasePointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    if (d.moved && this.cur) {
      this.strokes.push(this.cur);
      this.cur = null;
      return;
    }
    this.cur = null;
    // 콕 누르면 그 칸 선택 (+ 고른 모양 씌우기) — 가운데 정렬된 정사각형 격자의 실제 위치 기준
    const gr = this.grid.getBoundingClientRect();
    const sr = document.getElementById('stage').getBoundingClientRect();
    const k = (sr.width / 1600) || 1;
    if (!gr.width || !gr.height) return;
    const gx = (e.clientX - gr.left) / k, gy = (e.clientY - gr.top) / k;
    const G = this.geom;
    if (gx < 0 || gy < 0 || gx >= G.w || gy >= G.h) { this.deselect(); return; }
    const col = clamp(Math.floor(gx / (G.cell + G.gap)), 0, this.cols - 1);
    const row = clamp(Math.floor(gy / (G.cell + G.gap)), 0, this.rows - 1);
    this.selectCell(row * this.cols + col);
  }

  _drawStroke(ctx, s) {
    const pts = s.pts;
    if (!pts || !pts.length) return;
    ctx.save();
    this._style(ctx, s);
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0][0], pts[0][1], s.size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  redraw() {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    this.strokes.forEach(s => this._drawStroke(ctx, s));
  }

  undo() {
    if (!this.strokes.length) return false;
    this.strokes.pop();
    this.redraw();
    return true;
  }

  clearLines() {
    this.strokes = [];
    this.cur = null;
    this.redraw();
  }

  enter() { this._fitFont(); }

  /** 테스트·디버그용 요약 */
  state() {
    const N = this.cols * this.rows;
    return {
      text: this.text, used: this.used,
      cols: this.cols, rows: this.rows, total: N, minCols: WR_COLS_MIN, maxCols: WR_COLS_MAX,
      cell: this.geom.cell, gap: this.geom.gap, gridW: this.geom.w, gridH: this.geom.h, gw: this.gw, gh: this.gh,
      cells: this.cellChars.slice(),
      kinds: (this.cellKinds || []).slice(),
      shapes: this.shapes.slice(),
      shapeColors: this.shapeColors.slice(),
      shaped: this.shapes.map((s, i) => (s !== 'none' ? { i, shape: s, color: this.shapeColors[i] || this.shapeColor } : null)).filter(Boolean),
      hangs: (this.cellHangs || []).map(h => ({ row: h.row, kind: h.kind, ch: h.ch })),
      hangLeft: { ...this._hangLeft },
      selected: this.selected, shapeTool: this.shapeTool, shapeColor: this.shapeColor,
      color: this.color, size: this.size, fontSize: this.fontSize,
      strokes: this.strokes.length,
      strokePts: this.strokes.reduce((a, s) => a + s.pts.length, 0),
      canvas: { w: this.canvas.width, h: this.canvas.height, cw: this.canvas.clientWidth, ch: this.canvas.clientHeight },
    };
  }
}
