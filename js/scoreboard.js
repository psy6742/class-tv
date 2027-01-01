/* scoreboard.js — 🪧 점수판 (모둠 2~12개 · 모둠 이름 직접 수정 · ＋1/−1/＋5 · 전체 초기화 · localStorage 저장) */
import { $, $$, esc, clamp } from './util.js';

const SB_KEY = 'class-tv:scoreboard';
export const SB_MIN = 2, SB_MAX = 12;
export const SB_COLORS = ['#3FA5F5', '#2FC39B', '#FFA92E', '#EC6684', '#8C7BFF', '#2BB6C9', '#F08A3C', '#5E8DE8', '#55C26B', '#D06CD8', '#E2627B', '#12A3A8'];
/* 모둠 수 → [열, 줄] — 카드가 화면에 꽉 차고 빈칸이 적게 */
const LAYOUT = { 2: [2, 1], 3: [3, 1], 4: [4, 1], 5: [3, 2], 6: [3, 2], 7: [4, 2], 8: [4, 2], 9: [3, 3], 10: [5, 2], 11: [4, 3], 12: [4, 3] };

function defaultState() {
  return { count: 4, groups: Array.from({ length: SB_MAX }, (_, i) => ({ name: `모둠 ${i + 1}`, score: 0, named: false })) };
}
function load() {
  try {
    const o = JSON.parse(localStorage.getItem(SB_KEY) || 'null');
    if (o && Array.isArray(o.groups)) {
      const st = defaultState();
      st.count = clamp(Math.round(Number(o.count) || 4), SB_MIN, SB_MAX);
      o.groups.slice(0, SB_MAX).forEach((g, i) => {
        if (!g || typeof g !== 'object') return;
        const nm = String(g.name == null ? '' : g.name).trim().slice(0, 12);
        st.groups[i] = {
          name: nm || st.groups[i].name,
          score: clamp(Math.round(Number(g.score) || 0), 0, 999),
          named: !!g.named || (!!nm && nm !== st.groups[i].name),
        };
      });
      return st;
    }
  } catch (e) { /* 손상된 저장값은 기본값으로 */ }
  return defaultState();
}
function save(st) {
  try { localStorage.setItem(SB_KEY, JSON.stringify(st)); return true; } catch (e) { return false; }
}

export class Scoreboard {
  constructor() {
    this.state = load();
    this.confirmReset = 0;
    this._bind();
    save(this.state);            // 기본값도 바로 저장해 둔다
  }

  _bind() {
    $('#sbPlus').addEventListener('click', () => this.setCount(this.state.count + 1));
    $('#sbMinus').addEventListener('click', () => this.setCount(this.state.count - 1));
    $('#sbReset').addEventListener('click', () => this._onResetClick());
    const grid = $('#sbGrid');
    grid.addEventListener('click', e => {
      const b = e.target.closest('button[data-sb]');
      if (!b) return;
      this.addScore(Number(b.dataset.sb), Number(b.dataset.delta));
    });
    grid.addEventListener('input', e => {
      const inp = e.target.closest('input.sb-name');
      if (!inp) return;
      const i = Number(inp.dataset.sbi), g = this.state.groups[i];
      if (!g) return;
      g.name = inp.value.slice(0, 12);
      g.named = true;
      save(this.state);
    });
    grid.addEventListener('change', e => {
      const inp = e.target.closest('input.sb-name');
      if (!inp) return;
      const i = Number(inp.dataset.sbi), g = this.state.groups[i];
      if (!g) return;
      let v = inp.value.replace(/\s+/g, ' ').trim().slice(0, 12);
      if (!v) { v = `모둠 ${i + 1}`; g.named = false; }
      g.name = v;
      inp.value = v;
      save(this.state);
    });
    grid.addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('input.sb-name') && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
    });
  }

  enter() { this.render(); }

  visible() { return this.state.groups.slice(0, this.state.count); }

  setCount(n) {
    const c = clamp(Math.round(Number(n) || this.state.count), SB_MIN, SB_MAX);
    if (c === this.state.count) return;
    this.state.count = c;
    save(this.state);
    this._clearConfirm();
    this.render();
  }

  addScore(i, delta) {
    const g = this.state.groups[i];
    if (!g) return;
    const next = clamp(g.score + Math.round(Number(delta) || 0), 0, 999);
    g.score = next;
    save(this.state);
    const el = $(`#sbGrid .sb-score[data-sc="${i}"]`);
    if (el) {
      el.textContent = String(next);
      el.style.fontSize = '';
      this._fitScore(el);
      el.classList.remove('bump');
      void el.offsetWidth;          // 애니메이션 다시 시작
      el.classList.add('bump');
    }
  }

  /** 점수 숫자가 카드 밖으로 나가면(세 자리 등) 카드 안에 들어오게 글씨를 줄인다 */
  _fitScore(el) {
    const card = el.closest('.sb-card');
    if (!card) return;
    const avail = card.clientWidth - 36;
    let fs = parseFloat(getComputedStyle(el).fontSize) || 100;
    let guard = 0;
    while (el.getBoundingClientRect().width > avail && fs > 40 && guard++ < 30) {
      fs *= 0.92;
      el.style.fontSize = fs.toFixed(1) + 'px';
    }
  }
  _fitScores() {
    $$('#sbGrid .sb-score').forEach(el => { el.style.fontSize = ''; this._fitScore(el); });
  }

  _clearConfirm() {
    this.confirmReset = 0;
    clearTimeout(this._rt);
    const btn = $('#sbReset'), lab = $('#sbResetLabel');
    if (lab) lab.textContent = '전체 초기화';
    if (btn) btn.classList.remove('danger');
  }

  _onResetClick() {
    const now = Date.now();
    const btn = $('#sbReset'), lab = $('#sbResetLabel');
    if (this.confirmReset && now - this.confirmReset < 2600) { this.resetAll(); return; }
    this.confirmReset = now;
    if (lab) lab.textContent = '정말 0으로 할까요?';
    if (btn) btn.classList.add('danger');
    clearTimeout(this._rt);
    this._rt = setTimeout(() => {
      this.confirmReset = 0;
      if (lab) lab.textContent = '전체 초기화';
      if (btn) btn.classList.remove('danger');
    }, 2600);
  }

  /** 점수만 0으로 (모둠 이름·개수는 그대로) */
  resetAll() {
    this.state.groups.forEach(g => { g.score = 0; });
    save(this.state);
    this._clearConfirm();
    this.render();
  }

  render() {
    const n = this.state.count;
    const [cols, rows] = LAYOUT[n] || [4, 3];
    const grid = $('#sbGrid');
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    grid.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
    grid.dataset.rows = String(rows);
    grid.dataset.cols = String(cols);
    $('#sbCount').textContent = String(n);
    $('#sbMinus').disabled = n <= SB_MIN;
    $('#sbPlus').disabled = n >= SB_MAX;
    grid.innerHTML = this.visible().map((g, i) => `
      <div class="sb-card" data-gi="${i}" style="--gc:${SB_COLORS[i % SB_COLORS.length]}">
        <div class="sb-chead"><span class="sb-dot"></span><input class="sb-name" data-sbi="${i}" value="${esc(g.name)}" maxlength="12" spellcheck="false" aria-label="모둠 ${i + 1} 이름"></div>
        <div class="sb-score" data-sc="${i}">${g.score}</div>
        <div class="sb-btns">
          <button class="sb-b minus" data-sb="${i}" data-delta="-1" aria-label="${esc(g.name)} 점수 빼기">−1</button>
          <button class="sb-b plus" data-sb="${i}" data-delta="1" aria-label="${esc(g.name)} 점수 더하기">＋1</button>
          <button class="sb-b plus5" data-sb="${i}" data-delta="5" aria-label="${esc(g.name)} 5점 더하기">＋5</button>
        </div>
      </div>`).join('');
    this._fitScores();
  }

  /** 테스트·디버그용 요약 */
  summary() {
    return { count: this.state.count, groups: this.visible().map(g => ({ name: g.name, score: g.score })), stored: localStorage.getItem(SB_KEY) };
  }
}
