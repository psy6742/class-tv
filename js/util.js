/* util.js — 공용 도우미 (DOM 선택·문자열·시간·랜덤) */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** HTML 특수문자 이스케이프 */
export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export const pad2 = n => String(Math.max(0, Math.floor(n))).padStart(2, '0');
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const deepClone = o => JSON.parse(JSON.stringify(o));

/** 'HH:MM' → 자정부터의 분 (형식이 아니면 NaN) */
export function hhmmToMin(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
  if (!m) return NaN;
  const h = Number(m[1]), mi = Number(m[2]);
  if (h > 23 || mi > 59) return NaN;
  return h * 60 + mi;
}
/** 분 → 'HH:MM' */
export function minToHHMM(min) {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
}
/** 초 → 'MM:SS' (99분 넘어도 그대로) */
export function secToMS(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
}
/** 초 → 'MM:SS:CC' 스톱워치 표시 (1/100초) */
export function csToStop(ms) {
  const t = Math.max(0, Math.floor(ms));
  const cs = Math.floor((t % 1000) / 10);
  const sec = Math.floor(t / 1000);
  return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60) + '.' + pad2(cs);
}

export function randInt(n) { return Math.floor(Math.random() * n); }
export function randItem(arr) { return arr[randInt(arr.length)]; }
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function shuffleInPlace(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 오늘 요일 키(월~금) — 주말이면 '' */
export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri'];
export const DAY_KO = { mon: '월', tue: '화', wed: '수', thu: '목', fri: '금' };
export const DAY_FULL = { mon: '월요일', tue: '화요일', wed: '수요일', thu: '목요일', fri: '금요일' };
export function dayKeyOf(d) {
  const w = d.getDay();               // 0 일 ~ 6 토
  if (w >= 1 && w <= 5) return DAY_KEYS[w - 1];
  return '';
}

/** 로컬 날짜 YYYY-MM-DD */
export function isoDate(d = new Date()) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
/** 시각 표기 — 24시간제 '08:42' / 12시간제 '오전 8:42' */
export function fmtHM(d = new Date(), timeFormat = '24') {
  const mm = pad2(d.getMinutes());
  const h = d.getHours();
  if (timeFormat === '12') return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${mm}`;
  return pad2(h) + ':' + mm;
}
/** 초 포함 시각 — 24시간제 '08:42:31' / 12시간제 '08:42:31' (오전·오후는 따로 표시) */
export function fmtHMS(d = new Date(), timeFormat = '24') {
  const mm = pad2(d.getMinutes()), ss = pad2(d.getSeconds());
  const h = timeFormat === '12' ? (d.getHours() % 12 || 12) : d.getHours();
  return pad2(h) + ':' + mm + ':' + ss;
}

/** '3월 15일 월요일' */
export function koDateFull(d = new Date()) {
  const w = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'][d.getDay()];
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${w}`;
}

/** 한 줄에 하나씩 → 배열(빈 줄 제거, 앞뒤 공백 제거) */
export function linesOf(text, max) {
  let arr = String(text || '').split(/\r?\n/).map(s => s.replace(/\s+$/g, '').trim()).filter(Boolean);
  if (max) arr = arr.slice(0, max);
  return arr;
}

/** 텍스트에서 [강조] 부분을 <span class="hl">…</span> 로 (HTML 이스케이프 포함) */
export function highlightBrackets(text) {
  const raw = String(text == null ? '' : text);
  let out = '';
  const re = /\[([^\]]+)\]/g;
  let last = 0, m;
  while ((m = re.exec(raw))) {
    out += esc(raw.slice(last, m.index));
    out += `<span class="hl">${esc(m[1])}</span>`;
    last = m.index + m[0].length;
  }
  out += esc(raw.slice(last));
  return out;
}

/** 문자열 길이를 대략 글자 수로(이모지·공백 포함) */
export function textLen(s) { return Array.from(String(s || '')).length; }

export function debounce(fn, ms) {
  let t = null;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
