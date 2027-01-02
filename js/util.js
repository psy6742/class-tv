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

/** 한국어 받침 판별 — 마지막 글자가 받침을 가지면 true (한글 음절 유니코드 규칙) */
export function hasBatchim(word) {
  const s = String(word == null ? '' : word).trim();
  if (!s) return false;
  const ch = s[s.length - 1];
  const c = ch.charCodeAt(0);
  if (c >= 0xAC00 && c <= 0xD7A3) return ((c - 0xAC00) % 28) !== 0;
  if (ch >= '0' && ch <= '9') return [true, true, false, true, false, false, true, true, true, false][Number(ch)];   // 영·일·삼·육·칠·팔 = 받침 있음
  if (/[A-Za-z]/.test(ch)) return !/[aeiouAEIOU]/.test(ch);
  return false;
}
/**
 * 한국어 조사 자동 선택 — josa('1모둠', '이/가') → '이'
 * pair 예: '이/가' · '은/는' · '을/를' · '와/과' · '으로/로' · '이었/였' · '아/야'
 * 숫자·영문·이모지로 끝나도 위 받침 판별을 따른다.
 */
export function josa(word, pair = '이/가') {
  const pairStr = String(pair);
  /* [받침 있을 때, 받침 없을 때] — '와/과'처럼 표기 순서가 반대인 조사도 바로잡는다 */
  const TABLE = { '이/가': ['이', '가'], '은/는': ['은', '는'], '을/를': ['을', '를'], '와/과': ['과', '와'], '으로/로': ['으로', '로'], '이었/였': ['이었', '였'], '아/야': ['아', '야'] };
  const t = TABLE[pairStr] || pairStr.split('/');
  const withB = t[0], noB = t.length > 1 ? t[1] : t[0];
  const s = String(word == null ? '' : word).trim();
  if (!s) return noB;
  if (pairStr === '으로/로') {
    const last = s[s.length - 1]; const c = last.charCodeAt(0);
    const isHangul = c >= 0xAC00 && c <= 0xD7A3;
    const jong = isHangul ? (c - 0xAC00) % 28 : (hasBatchim(s) ? 1 : 0);
    return jong === 0 || jong === 8 ? noB : withB;       // 받침 없음·리을(ㄹ)은 '로'
  }
  return hasBatchim(s) ? withB : noB;
}

/** 문자열 길이를 대략 글자 수로(이모지·공백 포함) */
export function textLen(s) { return Array.from(String(s || '')).length; }

export function debounce(fn, ms) {
  let t = null;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
