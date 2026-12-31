/* meal.js — 오늘의 급식 (NEIS 교육정보 개방 포털 mealServiceDietInfo · 실패하면 수동 메뉴) */
import { NEIS_DIRECT } from './defaults.js';
import { isoDate } from './util.js';
import { mealCacheGet, mealCacheSet } from './store.js';

/** "콩나물국(5.6)<br/>제육볶음(10)(국내산)" → ['콩나물국', '제육볶음'] */
export function parseDishes(raw) {
  return String(raw || '').replace(/<br\s*\/?>/gi, '\n').split(/\n|,/).map(s => s.trim()).filter(Boolean).map(s => {
    s = s.replace(/^[`'"·•\s]+/, '').trim();
    s = s.replace(/\([\d.\s]+\)/g, '');                 // 알레르기 번호
    let name = s.replace(/\([^()]*\)/g, ' ').replace(/[*※]+/g, ' ').replace(/\s+/g, ' ').trim();
    name = name.replace(/^[\-–—·•\s]+/, '').replace(/[\-–—·•\s]+$/, '').trim();
    return name;
  }).filter(Boolean);
}

function neisUrls(path, params, settings) {
  const m = settings.meal || {};
  const wcfg = settings.weather || {};
  const base = String(wcfg.url || '').trim().replace(/\/+$/, '');
  const key = String(m.key || '').trim();
  const out = [];
  if (base) {
    const u = new URL(base + '/neis');
    u.searchParams.set('path', path);
    u.searchParams.set('Type', 'json');
    u.searchParams.set('pIndex', '1');
    u.searchParams.set('pSize', '10');
    if (key) u.searchParams.set('KEY', key);
    Object.keys(params).forEach(k => { if (params[k] !== '' && params[k] != null) u.searchParams.set(k, params[k]); });
    out.push(u.toString());
  }
  const u2 = new URL(NEIS_DIRECT + '/' + path);
  u2.searchParams.set('Type', 'json');
  u2.searchParams.set('pIndex', '1');
  u2.searchParams.set('pSize', '10');
  if (key) u2.searchParams.set('KEY', key);
  Object.keys(params).forEach(k => { if (params[k] !== '' && params[k] != null) u2.searchParams.set(k, params[k]); });
  out.push(u2.toString());
  return out;
}

async function fetchJson(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: ctl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  } finally { clearTimeout(timer); }
}

/** NEIS에서 그날 중식 메뉴 가져오기 → { ok, dishes, cal } */
export async function fetchNeisMeal(settings, dateISO) {
  const m = settings.meal || {};
  if (!m.officeCode || !m.schoolCode) return { ok: false, error: 'no-school' };
  const ymd = String(dateISO).replace(/-/g, '');
  const params = {
    ATPT_OFCDC_SC_CODE: String(m.officeCode).trim(),
    SD_SCHUL_CODE: String(m.schoolCode).trim(),
    MLSV_YMD: ymd,
  };
  for (const url of neisUrls('mealServiceDietInfo', params, settings)) {
    const j = await fetchJson(url);
    if (!j) continue;
    const info = j.mealServiceDietInfo;
    if (!info || !info[1] || !Array.isArray(info[1].row)) continue;
    const rows = info[1].row;
    const row = rows.find(r => (r.MMEAL_SC_NM || '중식') === '중식') || rows[0];
    if (!row) continue;
    const dishes = parseDishes(row.DDISH_NM);
    if (!dishes.length) continue;
    return { ok: true, dishes, cal: String(row.CAL_INFO || '').trim(), source: 'neis' };
  }
  return { ok: false, error: 'neis' };
}

/**
 * 오늘 점심 메뉴 — NEIS(학교 코드가 있을 때) → 실패하면 수동 메뉴.
 * 결과: { dishes:[...], source:'neis'|'manual'|'none' }
 */
export async function getTodayMeal(settings, force = false) {
  const date = isoDate();
  const m = settings.meal || {};
  const manual = (m.manual || []).map(s => String(s).trim()).filter(Boolean).slice(0, 7);
  const cacheKey = `${m.officeCode || '-'}:${m.schoolCode || '-'}:${date}`;
  if (m.officeCode && m.schoolCode) {
    if (!force) {
      const hit = mealCacheGet(date, cacheKey);
      if (hit) return { dishes: hit.dishes, source: 'neis' };
    }
    const r = await fetchNeisMeal(settings, date);
    if (r.ok) {
      mealCacheSet(date, cacheKey, { dishes: r.dishes, cal: r.cal });
      return { dishes: r.dishes, source: 'neis' };
    }
  }
  if (manual.length) return { dishes: manual, source: 'manual' };
  return { dishes: [], source: 'none' };
}
