/* chalk.js — 칠판 판서 (분필 그리기·지우개·굵기·글씨 입력·크기 조절·드래그·되돌리기)
   좌표는 칠판 크기(1540×840) 기준 설계 px. 화면은 #stage 통째로 확대·축소돼도 좌표가 그대로다. */
import { $, $$, clamp } from './util.js';

export const CHALK_COLORS = { w: '#FFFFFF', y: '#FFE066', p: '#FFA9C4', b: '#8FD0FF' };
const BW = 1540, BH = 840, DPR = 2;

export class Chalkboard {
  constructor({ onClose } = {}) {
    this.onClose = onClose || (() => {});
    this.board = $('#chkBoard');
    this.canvas = $('#chkCanvas');
    this.textsEl = $('#chkTexts');
    this.ctx = this.canvas.getContext('2d');
    this.canvas.width = BW * DPR;
    this.canvas.height = BH * DPR;
    this.ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    this.ops = [];            // 그린 순서대로: 획(stroke) · 글씨(text)
    this.cur = null;          // 지금 그리는 중인 획
    this.drag = null;         // 글씨 끌어 옮기기
    this.tool = 'chalk';      // chalk | eraser | text
    this.color = 'w';
    this.chalkSize = 5;
    this.fontSize = 72;
    this.selected = null;
    this.editing = null;
    this.confirmClear = 0;

    this._bind();
    this._setTool('chalk');
    this._updateFontLabel();
    this._updateSizeDot();
  }

  /* ───────── 도구 상태 ───────── */
  _setTool(t) {
    this.tool = t;
    this.board.classList.toggle('tool-text', t === 'text');
    $('#chkEraser').classList.toggle('on', t === 'eraser');
    $('#chkTextTool').classList.toggle('on', t === 'text');
    $$('.scr-chalk [data-color]').forEach(b => b.classList.toggle('on', t !== 'eraser' && t !== 'text' && b.dataset.color === this.color));
    if (t !== 'text') this._deselect();
  }

  _updateFontLabel() {
    const it = this.selected;
    $('#chkFontVal').textContent = String(it ? it.size : this.fontSize);
  }

  _updateSizeDot() {
    const dot = $('#chkSizeDot');
    if (dot) { const s = Math.max(8, this.chalkSize * 2.4); dot.style.width = s + 'px'; dot.style.height = s + 'px'; }
  }

  _bind() {
    // 분필 색
    $$('.scr-chalk [data-color]').forEach(btn => btn.addEventListener('click', () => {
      this.color = btn.dataset.color;
      if (this.selected) {
        this.selected.color = this.color;
        if (this.selected.el) this.selected.el.style.color = CHALK_COLORS[this.color];
      }
      const wasEraser = this.tool === 'eraser';
      if (wasEraser) this._setTool('chalk');
      else if (this.tool !== 'text') this._setTool('chalk');
      else $$('.scr-chalk [data-color]').forEach(b => b.classList.toggle('on', b.dataset.color === this.color));
    }));
    $('#chkEraser').addEventListener('click', () => { this._commitEdit(); this._setTool('eraser'); });
    $('#chkTextTool').addEventListener('click', () => {
      this._commitEdit();
      this._setTool(this.tool === 'text' ? 'chalk' : 'text');
    });
    $('#chkSize').addEventListener('input', e => {
      this.chalkSize = Number(e.target.value) || 5;
      this._updateSizeDot();
      if (this.tool === 'eraser' || this.tool === 'text') this._setTool('chalk');
    });
    $('#chkFontDown').addEventListener('click', () => this._sizeBy(-12));
    $('#chkFontUp').addEventListener('click', () => this._sizeBy(12));
    $('#chkUndo').addEventListener('click', () => this.undo());
    $('#chkClear').addEventListener('click', () => this._onClearClick());
    const chkCloseBtn = $('#chkClose');      // v2.0: 칠판도 왼쪽 레일을 그대로 남기고 닫기 버튼은 없앴다 (다른 메뉴를 누르면 바로 이동)
    if (chkCloseBtn) chkCloseBtn.addEventListener('click', () => { this._commitEdit(); this.onClose(); });

    // 캔버스(그리기)
    this.canvas.addEventListener('pointerdown', e => this._down(e));
    this.canvas.addEventListener('pointermove', e => this._move(e));
    this.canvas.addEventListener('pointerup', e => this._up(e));
    this.canvas.addEventListener('pointercancel', e => this._up(e));
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

  /** 지금 글씨를 쓰고 있으면 마무리(blur) */
  _commitEdit() {
    if (this.editing && this.editing.el && document.activeElement === this.editing.el) this.editing.el.blur();
  }

  _pos(e) {
    const r = this.canvas.getBoundingClientRect();
    return [clamp((e.clientX - r.left) / r.width * BW, 0, BW), clamp((e.clientY - r.top) / r.height * BH, 0, BH)];
  }

  /* ───────── 그리기 ───────── */
  _down(e) {
    if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;
    const [x, y] = this._pos(e);
    if (this.tool === 'text') {
      e.preventDefault();
      this._commitEdit();
      this._deselect();
      this._addText(x, y);
      return;
    }
    e.preventDefault();
    try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    this.cur = { kind: 'stroke', tool: this.tool, color: this.color, size: this.chalkSize, pts: [[x, y]] };
    this._drawDot(this.cur, x, y);
  }

  _move(e) {
    if (!this.cur) return;
    const [x, y] = this._pos(e);
    const pts = this.cur.pts;
    const [px, py] = pts[pts.length - 1];
    if (Math.hypot(x - px, y - py) < 1.2) return;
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
    if (!this.cur) return;
    const s = this.cur;
    this.cur = null;
    this.ops.push(s);
    try { this.canvas.releasePointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
  }

  _style(ctx, s) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (s.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = '#000';
      ctx.fillStyle = '#000';
      ctx.lineWidth = s.size * 3;
      ctx.globalAlpha = 1;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = CHALK_COLORS[s.color] || '#fff';
      ctx.fillStyle = CHALK_COLORS[s.color] || '#fff';
      ctx.lineWidth = s.size;
      ctx.globalAlpha = 0.93;
    }
  }

  _drawDot(s, x, y) {
    const ctx = this.ctx;
    ctx.save();
    this._style(ctx, s);
    ctx.beginPath();
    ctx.arc(x, y, (s.tool === 'eraser' ? s.size * 3 : s.size) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawStroke(ctx, s) {
    const pts = s.pts;
    if (!pts || !pts.length) return;
    ctx.save();
    this._style(ctx, s);
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0][0], pts[0][1], (s.tool === 'eraser' ? s.size * 3 : s.size) / 2, 0, Math.PI * 2);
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
    this.ops.forEach(op => { if (op.kind === 'stroke') this._drawStroke(ctx, op); });
  }

  /* ───────── 글씨 ───────── */
  _addText(x, y) {
    const item = { kind: 'text', id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: '', x, y, size: this.fontSize, color: this.color, el: null };
    this.ops.push(item);
    const div = document.createElement('div');
    div.className = 'chk-text';
    div.contentEditable = 'true';
    div.spellcheck = false;
    div.dataset.id = item.id;
    div.dataset.ph = '글씨';
    div.style.left = x + 'px';
    div.style.top = y + 'px';
    div.style.fontSize = item.size + 'px';
    div.style.color = CHALK_COLORS[item.color];
    item.el = div;
    this.textsEl.appendChild(div);
    this._attachText(item);
    this._select(item);
    div.focus();
    this.editing = item;
    div.classList.add('editing');
    this._updateFontLabel();
  }

  _attachText(item) {
    const div = item.el;
    div.addEventListener('input', () => {
      item.text = div.innerText.replace(/\u200b/g, '');
    });
    div.addEventListener('blur', () => {
      div.classList.remove('editing');
      if (this.editing === item) this.editing = null;
      item.text = div.innerText.replace(/\u200b/g, '');
      if (!item.text.trim()) this._removeItem(item);
    });
    div.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); div.blur(); }
      e.stopPropagation();
    });
    div.addEventListener('pointerdown', e => {
      if (this.tool !== 'text') return;
      if (document.activeElement === div) return;     // 쓰는 중엔 커서 놓기
      e.stopPropagation();
      e.preventDefault();
      const k = this.board.getBoundingClientRect().width / BW;
      this.drag = { item, sx: e.clientX, sy: e.clientY, ox: item.x, oy: item.y, moved: false, pid: e.pointerId, k };
      try { div.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      const move = ev => {
        if (!this.drag || this.drag.pid !== ev.pointerId) return;
        const d = this.drag;
        const dx = (ev.clientX - d.sx) / d.k, dy = (ev.clientY - d.sy) / d.k;
        if (!d.moved && Math.hypot(dx, dy) > 5) d.moved = true;
        if (!d.moved) return;
        const w = item.el.offsetWidth || 80, h = item.el.offsetHeight || item.size;
        item.x = clamp(d.ox + dx, 0, BW - Math.min(w, BW));
        item.y = clamp(d.oy + dy, 0, BH - Math.min(h, BH));
        item.el.style.left = item.x + 'px';
        item.el.style.top = item.y + 'px';
      };
      const up = ev => {
        if (!this.drag || this.drag.pid !== ev.pointerId) return;
        const d = this.drag;
        this.drag = null;
        try { div.removeEventListener('pointermove', move); div.removeEventListener('pointerup', up); div.removeEventListener('pointercancel', up); } catch (err) { /* 무시 */ }
        if (!d.moved) {
          this._select(item);
          div.focus();
          this.editing = item;
          div.classList.add('editing');
        }
      };
      div.addEventListener('pointermove', move);
      div.addEventListener('pointerup', up);
      div.addEventListener('pointercancel', up);
    });
  }

  _select(item) {
    if (this.selected && this.selected.el) this.selected.el.classList.remove('selected');
    this.selected = item || null;
    if (item && item.el) item.el.classList.add('selected');
    this._updateFontLabel();
  }

  _deselect() {
    this._select(null);
  }

  _removeItem(item) {
    const i = this.ops.indexOf(item);
    if (i >= 0) this.ops.splice(i, 1);
    if (item.el && item.el.parentNode) item.el.parentNode.removeChild(item.el);
    if (this.selected === item) this._select(null);
    if (this.editing === item) this.editing = null;
  }

  _sizeBy(delta) {
    if (this.selected) {
      const it = this.selected;
      it.size = clamp(it.size + delta, 32, 240);
      if (it.el) it.el.style.fontSize = it.size + 'px';
    } else {
      this.fontSize = clamp(this.fontSize + delta, 32, 240);
    }
    this._updateFontLabel();
  }

  /* ───────── 되돌리기 · 전체 지우기 ───────── */
  undo() {
    this._commitEdit();
    const last = this.ops.pop();
    if (!last) return false;
    if (last.kind === 'text') {
      if (last.el && last.el.parentNode) last.el.parentNode.removeChild(last.el);
      if (this.selected === last) this._select(null);
      if (this.editing === last) this.editing = null;
    } else {
      this.redraw();
    }
    return true;
  }

  _onClearClick() {
    const btn = $('#chkClear');
    const lab = $('#chkClearLabel');
    const now = Date.now();
    if (this.confirmClear && now - this.confirmClear < 2600) {
      this.confirmClear = 0;
      lab.textContent = '전체 지우기';
      btn.classList.remove('danger');
      this.clearAll();
    } else {
      this.confirmClear = now;
      lab.textContent = '정말 지울까요?';
      btn.classList.add('danger');
      clearTimeout(this._clearTimer);
      this._clearTimer = setTimeout(() => {
        this.confirmClear = 0;
        if (lab) lab.textContent = '전체 지우기';
        btn.classList.remove('danger');
      }, 2600);
    }
  }

  clearAll() {
    this._commitEdit();
    this._deselect();
    this.ops = [];
    this.cur = null;
    this.textsEl.innerHTML = '';
    this.redraw();
  }

  /** 판서 요약 (테스트용) */
  state() {
    return {
      tool: this.tool, color: this.color, chalkSize: this.chalkSize,
      fontDefault: this.fontSize,
      selectedSize: this.selected ? this.selected.size : null,
      strokes: this.ops.filter(o => o.kind === 'stroke').length,
      texts: this.ops.filter(o => o.kind === 'text').map(t => ({ text: t.text, size: t.size, x: Math.round(t.x), y: Math.round(t.y), color: t.color })),
      ops: this.ops.length,
    };
  }
}
