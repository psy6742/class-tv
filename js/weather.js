/* weather.js — 날씨·미세먼지 배지 (같은 동네 중계 Worker · 실패하면 조용히 숨김) */
import { clamp, esc } from './util.js';

const CACHE_KEY = 'class-tv:weather';

const w = {
  state: null,        // { temp, emoji, grade, gradeKo, region }
  loading: false,
  lastTry: 0,
  listeners: new Set(),
};

export function weatherState() { return w.state; }
export function onWeather(fn) { w.listeners.add(fn); }
function emit() { w.listeners.forEach(fn => { try { fn(w.state); } catch (e) { /* 무시 */ } }); }

/** 날씨 문자열/코드 → 이모지 */
export function emojiFor(txt, cd) {
  const t = String(txt || '');
  if (/눈/.test(t)) return '🌨️';
  if (/소나기/.test(t)) return '🌦️';
  if (/비/.test(t)) return '🌧️';
  if (/뇌우|천둥/.test(t)) return '⛈️';
  if (/안개/.test(t)) return '🌫️';
  if (/맑|clear/i.test(t)) return '🌤️';
  if (/구름|흐림|흐리고/.test(t)) return cd === '6' || cd === '3' ? '⛅' : '☁️';
  const c = Number(cd);
  if (c === 1 || c === 2) return '🌤️';
  if (c === 3 || c === 4) return '⛅';
  if (c === 5 || c === 6) return '☁️';
  if (c === 7) return '🌧️';
  if (c === 8) return '🌨️';
  return '🌤️';
}

const GRADES = { '좋음': 'good', '보통': 'normal', '나쁨': 'bad', '매우나쁨': 'worst' };
const ORDER = ['좋음', '보통', '나쁨', '매우나쁨'];

function worseGrade(a, b) {
  const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
  if (ia < 0 && ib < 0) return '';
  if (ia < 0) return b;
  if (ib < 0) return a;
  return ia >= ib ? a : b;
}

/** 중계 응답 → 배지용 상태 */
export function parseWeather(j) {
  if (!j || j.ok === false) return null;
  const cur = j.current || {};
  const dust = j.air || j.dust || {};
  const tempNum = Number(cur.temp != null ? cur.temp : (j.temp != null ? j.temp : NaN));
  const g = worseGrade(dust.pm10Grade, dust.pm25Grade);
  const emoji = emojiFor(cur.txt || '', cur.cd != null ? cur.cd : cur.wmo);
  const region = (j.region && (j.region.sareaNm || j.region.mareaNm)) || '';
  if (!isFinite(tempNum) && !g) return null;
  return {
    temp: isFinite(tempNum) ? Math.round(tempNum) : null,
    emoji,
    grade: g,
    gradeCls: g ? (GRADES[g] || 'normal') : '',
    region,
    at: Date.now(),
  };
}

function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (c && Date.now() - (c.at || 0) < 3 * 60 * 60 * 1000) return c;
  } catch (e) { /* 무시 */ }
  return null;
}

async function fetchWeather(settings) {
  const cfg = settings.weather || {};
  const url = String(cfg.url || '').trim();
  if (!url) return null;
  try {
    const u = new URL(url);
    const code = String(cfg.code || '').trim();
    if (code) u.searchParams.set('code', code);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    const res = await fetch(u.toString(), { cache: 'no-store', signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return parseWeather(await res.json());
  } catch (e) {
    return null;
  }
}

/** 날씨 다시 불러오기 (강제 아님: 캐시 보여 주고 뒤에서 갱신) */
export async function refreshWeather(settings, force = false) {
  const cfg = settings.weather || {};
  if (cfg.show === false) { w.state = null; emit(); return null; }
  if (!force && w.state && Date.now() - w.lastTry < 60 * 1000) return w.state;
  if (!w.state) {
    const c = readCache();
    if (c) { w.state = c; emit(); }
  }
  w.lastTry = Date.now();
  if (w.loading) return w.state;
  w.loading = true;
  const st = await fetchWeather(settings);
  w.loading = false;
  if (st) {
    w.state = st;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(st)); } catch (e) { /* 무시 */ }
    emit();
  } else if (!w.state) {
    emit();   // 값이 없으면 배지를 숨긴다
  }
  return w.state;
}

/** 배지 안쪽 HTML (없으면 빈 문자열) */
export function weatherHTML(st) {
  if (!st || (st.temp == null && !st.grade)) return '';
  const parts = [];
  parts.push(`<span class="em">${esc(st.emoji || '🌤️')}</span>`);
  if (st.temp != null) parts.push(`<span>${st.temp}°</span>`);
  if (st.grade) {
    if (st.temp != null) parts.push(`<span class="wsep">·</span>`);
    parts.push(`<span>미세 <span class="g-${esc(st.gradeCls)}">${esc(st.grade)}</span></span>`);
  }
  return parts.join('');
}

/** 배지 하나를 채운다 (값이 없으면 숨김) */
export function paintWeather(el, st) {
  if (!el) return;
  const html = weatherHTML(st);
  if (!html) { el.classList.add('is-empty'); el.innerHTML = ''; return; }
  el.classList.remove('is-empty');
  el.innerHTML = html;
  el.dataset.region = st.region || '';
}

export { clamp };
