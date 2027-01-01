/* store.js — 설정 불러오기·저장 (localStorage 전용 · 외부 전송 0) */
import { STORAGE_KEY, defaultSettings, normalizeSettings } from './defaults.js';
import { deepClone } from './util.js';

export const S = {
  settings: defaultSettings(),
  /** 이번에 켠 동안만 유지하는 상태 (저장 안 함) */
  session: {
    screen: 'morning',      // 지금 보이는 화면
    manual: false,          // 사용자가 직접 고른 화면인가 (자동 전환 잠시 멈춤)
    lastBright: 'morning',  // 까만 화면 전 마지막 밝은 화면
    autoPhase: '',          // 마지막으로 자동 전환이 고른 단계
    chalkReturn: 'morning',
  },
};

const listeners = new Set();
export function onChange(fn) { listeners.add(fn); }
export function notify(reason) { listeners.forEach(fn => { try { fn(reason); } catch (e) { /* 무시 */ } }); }

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) S.settings = normalizeSettings(JSON.parse(raw));
  } catch (e) { /* 손상된 저장값은 기본값으로 */ }
  return S.settings;
}

export function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(S.settings));
    return true;
  } catch (e) {
    return false;
  }
}

/** 설정을 통째로 바꾸고 저장 (정규화 포함) */
export function applySettings(next, reason = 'settings') {
  S.settings = normalizeSettings(next);
  saveSettings();
  notify(reason);
}

/** 일부만 바꿔 저장 */
export function patchSettings(fn, reason = 'settings') {
  fn(S.settings);
  saveSettings();
  notify(reason);
}

/** 가상 예시 자료로 되돌리기 (학생·하교만) */
export function resetSampleRoster() {
  const d = defaultSettings();
  S.settings.students = deepClone(d.students);
  S.settings.zones = deepClone(d.zones);
  saveSettings();
}

/* 오늘 급식 캐시 (날짜별) */
const MEAL_CACHE_KEY = 'class-tv:mealcache';
export function mealCacheGet(dateISO, key) {
  try {
    const o = JSON.parse(localStorage.getItem(MEAL_CACHE_KEY) || '{}');
    const hit = o && o[key];
    if (hit && hit.date === dateISO && Array.isArray(hit.dishes) && hit.dishes.length) return hit;
  } catch (e) { /* 무시 */ }
  return null;
}
/* 오늘 점심 메뉴 직접 수정(점심 화면 ✏️ 메뉴 수정) — 날짜별 덮어쓰기 */
const MEAL_OVERRIDE_KEY = 'class-tv:mealoverride';
export function mealOverrideGet(dateISO) {
  try {
    const o = JSON.parse(localStorage.getItem(MEAL_OVERRIDE_KEY) || 'null');
    if (o && o.date === dateISO && Array.isArray(o.dishes) && o.dishes.length) return o.dishes;
  } catch (e) { /* 무시 */ }
  return null;
}
export function mealOverrideSet(dateISO, dishes) {
  try {
    localStorage.setItem(MEAL_OVERRIDE_KEY, JSON.stringify({ date: dateISO, dishes: dishes.slice(0, 7) }));
    return true;
  } catch (e) { return false; }
}
export function mealOverrideClear() {
  try { localStorage.removeItem(MEAL_OVERRIDE_KEY); } catch (e) { /* 무시 */ }
}

export function mealCacheSet(dateISO, key, data) {
  try {
    const o = JSON.parse(localStorage.getItem(MEAL_CACHE_KEY) || '{}');
    const next = { [key]: { date: dateISO, ...data } };
    // 최근 5개만 남긴다
    const keys = Object.keys(o).filter(k => k !== key);
    keys.slice(-4).forEach(k => { next[k] = o[k]; });
    localStorage.setItem(MEAL_CACHE_KEY, JSON.stringify(next));
  } catch (e) { /* 무시 */ }
}
