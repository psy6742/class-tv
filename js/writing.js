/* writing.js — 📝 글씨 (한글 공책 10칸 × 5줄 · 한 칸에 한 글자 · 점선 글자 모양 · 색/굵기 자유 선 그리기)
   격자·캔버스 좌표는 .wr-book 내용 크기(1292×568 설계 px) 기준. #stage 가 통째로 확대·축소돼도 좌표는 그대로다. */
import { $, $$, clamp } from './util.js';

export const WR_COLS = 10, WR_ROWS = 5;
export const WR_W = 1292, WR_H = 568;      // CSS 의 .wr-book 내용 크기와 같아야 한다
const DPR = 2;
export const WR_COLORS = { red: '#EF5350', blue: '#2F7BE8', green: '#1EA672', purple: '#8A5BE0', black: '#24344A' };
export const WR_SHAPE_NAMES = { arrow: '화살표', mountain: '산', square: '네모', diamond: '다이아몬드', none: '없음' };
/* v1.3에 있던 옛 이름(tilted/triTilt, tri/triUp, hex)이 남아 있어도 안전하게 새 이름으로 옮긴다.
   hex(육각형)는 없앤 도형이라 ‘없음’으로 → 모양이 지워진다. */
export const WR_SHAPE_ALIAS = { tilted: 'arrow', triTilt: 'arrow', tri: 'mountain', triUp: 'mountain', hex: 'none' };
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
    this.canvas = $('#wrCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.canvas.width = WR_W * DPR;
    this.canvas.height = WR_H * DPR;
    this.ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    this.text = '';
    this.cellChars = new Array(WR_COLS * WR_ROWS).fill('');
    this.used = 0;
    this.shapes = new Array(WR_COLS * WR_ROWS).fill('none');
    this.selected = -1;
    this.shapeTool = 'none';           // 지금 칸을 누르면 씌울 모양
    this.color = 'red';
    this.size = 5;
    this.strokes = [];
    this.cur = null;
    this.down = null;

    this._buildGrid();
    this._bind();
    this._updateSizeDot();
    this.layout();
  }

  _buildGrid() {
    const grid = $('#wrGrid');
    let html = '';
    for (let i = 0; i < WR_COLS * WR_ROWS; i++) {
      html += `<div class="wr-cell" data-i="${i}" data-row="${Math.floor(i / WR_COLS)}" data-col="${i % WR_COLS}"><svg class="wr-shape-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg><span class="wr-ch" data-ch="${i}"></span></div>`;
    }
    grid.innerHTML = html;
    this.cells = $$('#wrGrid .wr-cell');
    this.chEls = this.cells.map(c => c.querySelector('.wr-ch'));
    this.svgEls = this.cells.map(c => c.querySelector('.wr-shape-svg'));
  }

  _bind() {
    // 키보드 입력 → 한 칸에 한 글자
    this.input.addEventListener('input', () => { this.text = this.input.value; this.layout(); });

    // 글자 모양 버튼 — 지금 고른 칸에 바로 씌우고, 이어서 누르는 칸에도 같은 모양
    $$('#wrShapes .wr-shape').forEach(btn => btn.addEventListener('click', () => this.setShapeTool(btn.dataset.shape)));
    $('#wrClearText').addEventListener('click', () => { this.setText(''); this.input.focus(); });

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

  /* ───────── 글자 (한 칸에 한 글자) ───────── */
  setText(t) {
    this.text = String(t == null ? '' : t);
    if (this.input.value !== this.text) this.input.value = this.text;
    this.layout();
  }

  layout() {
    const N = WR_COLS * WR_ROWS;
    const cells = new Array(N).fill('');
    let row = 0, col = 0, used = 0;
    for (const ch of Array.from(this.text)) {
      if (ch === '\r') continue;
      if (ch === '\n') { row += 1; col = 0; if (row >= WR_ROWS) break; continue; }
      used += 1;
      if (row >= WR_ROWS) continue;                 // 공책 50칸을 넘은 글자는 보이지 않음
      cells[row * WR_COLS + col] = ch;
      col += 1;
      if (col >= WR_COLS) { col = 0; row += 1; }
    }
    this.cellChars = cells;
    this.used = used;
    for (let i = 0; i < N; i++) {
      const c = cells[i];
      const el = this.chEls[i];
      const show = c && c !== ' ' ? c : '';
      if (el.textContent !== show) el.textContent = show;
      this.cells[i].classList.toggle('has', !!show);
      this.cells[i].classList.toggle('space', c === ' ');
      this.cells[i].dataset.ch = c || '';
    }
    const cnt = $('#wrCount');
    if (cnt) {
      cnt.textContent = `${used} / ${N}칸`;
      cnt.classList.toggle('over', used > N);
    }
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

  applyShape(i, shape) {
    const s = normShape(shape);
    if (i < 0 || i >= this.shapes.length || !s) return;
    this.shapes[i] = s;
    const svg = this.svgEls[i];
    svg.innerHTML = s === 'none' ? '' : SHAPE_SVG[s];
    this.cells[i].dataset.shape = s;
  }

  selectCell(i) {
    if (i < 0 || i >= this.cells.length) return;
    this.selected = i;
    this.cells.forEach((c, k) => c.classList.toggle('sel', k === i));
    if (this.shapeTool !== 'none') this.applyShape(i, this.shapeTool);
  }

  /* ───────── 자유 선 그리기 ───────── */
  _pos(e) {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return [0, 0];
    return [clamp((e.clientX - r.left) / r.width * WR_W, 0, WR_W - 0.01), clamp((e.clientY - r.top) / r.height * WR_H, 0, WR_H - 0.01)];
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
    // 콕 누르면 그 칸 선택 (+ 고른 모양 씌우기)
    const col = clamp(Math.floor(d.x / (WR_W / WR_COLS)), 0, WR_COLS - 1);
    const row = clamp(Math.floor(d.y / (WR_H / WR_ROWS)), 0, WR_ROWS - 1);
    this.selectCell(row * WR_COLS + col);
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

  enter() { /* 화면에 들어올 때 내용은 그대로 둔다 */ }

  /** 테스트·디버그용 요약 */
  state() {
    return {
      text: this.text, used: this.used,
      cells: this.cellChars.slice(),
      shapes: this.shapes.slice(),
      shaped: this.shapes.map((s, i) => (s !== 'none' ? { i, shape: s } : null)).filter(Boolean),
      selected: this.selected, shapeTool: this.shapeTool,
      color: this.color, size: this.size,
      strokes: this.strokes.length,
      strokePts: this.strokes.reduce((a, s) => a + s.pts.length, 0),
      canvas: { w: this.canvas.width, h: this.canvas.height, cw: this.canvas.clientWidth, ch: this.canvas.clientHeight },
    };
  }
}
