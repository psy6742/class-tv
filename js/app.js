/* app.js — 교실 화면 (class-tv) v1.1 메인
   시각 기반 자동 전환 · 시계 · 타이머(숫자/파이/스톱워치) · 점심 카운트다운 · 발표·모둠·짝 뽑기 · 청소 음악 ·
   집중 신호등 · 소음 측정 · 칠판 판서 · 한 줄 공지 · 도구 시계 · 설정 */
import { $, $$, esc, clamp, pad2, hhmmToMin, minToHHMM, secToMS, csToStop, dayKeyOf, isoDate, koDateFull, highlightBrackets, shuffle, randInt, linesOf, fmtHM, fmtHMS } from './util.js';
import { S, loadSettings, saveSettings, applySettings, patchSettings, onChange, mealCacheGet, mealOverrideGet, mealOverrideSet } from './store.js';
import { APP_VERSION, PHASES, PHASE_NAME, ZONE_SLOTS, defaultSettings, DAYS, SEASONS, SEASON_LABEL, MOOD_THEMES, THEME_MODES, isMoodTheme, seasonOfMonth, lastPeriodIndexOf, dismissalOfDay } from './defaults.js';
import { refreshWeather, paintWeather, weatherState, onWeather } from './weather.js';
import { getTodayMeal } from './meal.js';
import { unlockAudio, chime, BuiltinMelody, tickSound, countdownTickSound, timerEndSound, signalSound, focusBell } from './audio.js';
import { Chalkboard, CHALK_COLORS } from './chalk.js';
import { NoiseMeter, NOISE_YEL, NOISE_RED } from './noise.js';
import { Scoreboard } from './scoreboard.js';
import { WritingPad } from './writing.js';
import { SettingsUI } from './settings.js';
import { RaceScreen, sampleScenarios as raceEngineSample } from './race.js';
import { initDropGame } from './drop.js';

/* ══════════════ 0. 화면 맞춤(스케일) ══════════════ */
function fit() {
  const k = Math.min(window.innerWidth / 1600, window.innerHeight / 900);
  document.documentElement.style.setProperty('--k', String(k));
  window.__tvK = k;
}
window.addEventListener('resize', fit);
fit();

/* ══════════════ 1. 기본 상태 ══════════════ */
const TASK_COLORS = ['var(--accent)', 'var(--accent-text)', 'var(--accent-2)', 'var(--accent)', 'var(--accent-text)'];
const STEP_COLORS = ['var(--accent)', 'var(--accent-text)', 'var(--accent-2)', 'var(--accent)'];
const ZONE_COLORS = ['#2FBF97', '#51B2EC', '#F2A93B', '#EE7E9E'];
const CHECK_COLORS = ['var(--accent)', 'var(--accent-text)', 'var(--accent-2)'];
const GROUP_COLORS = ['#FF8FA9', '#54B4EE', '#35C39B', '#F2A93B', '#9B7BFF', '#EE7E9E'];
const DISH_PLATES = ['var(--accent)', 'var(--accent-text)', 'var(--accent-2)', 'var(--accent)', 'var(--accent-text)', 'var(--accent-2)', 'var(--accent)'];
const SCREEN_IDS = ['morning', 'break', 'lunch', 'class', 'cleaning', 'timer', 'pick', 'race', 'dismissal', 'signal', 'noise', 'scoreboard', 'checklist', 'writing', 'notice', 'chalk', 'clock', 'race42', 'drop'];
const SCREEN_EL = {
  morning: 'scr-morning', break: 'scr-break', lunch: 'scr-lunch', 'class': 'scr-class', cleaning: 'scr-cleaning',
  timer: 'scr-timer', pick: 'scr-pick', race: 'scr-race', dismissal: 'scr-dismissal', signal: 'scr-signal', noise: 'scr-noise', scoreboard: 'scr-scoreboard', checklist: 'scr-checklist', writing: 'scr-writing', notice: 'scr-notice', chalk: 'scr-chalk', clock: 'scr-clock', race42: 'scr-race42', drop: 'scr-drop',
};
const DAY_SCREENS = ['morning', 'break', 'lunch', 'cleaning', 'dismissal'];
const TOOL_SCREENS = ['timer', 'pick', 'race', 'signal', 'noise', 'scoreboard', 'checklist', 'writing', 'notice', 'chalk', 'clock', 'race42', 'drop'];

let current = 'morning';       // 지금 활성 화면 id (timer / stopwatch 모두 'timer')
let meal = { dishes: [], source: 'none' };
let mealDay = '';
let toastTimer = null;

/* 타이머 상태 (숫자·파이 공용) */
const tstate = { total: 180, remain: 180, running: false, endAt: 0, done: false, tab: 'timer', lastQuick: 3, tickMark: 0, nextTickAt: 0, inFinal: false, tickCount: 0 };
/* 마지막 3초 빠른 째깍 상태 초기화 — 일시정지·리셋·화면 이탈 때 즉시 멈춘다 */
function resetTimerTicker() { tstate.tickMark = 0; tstate.nextTickAt = 0; tstate.inFinal = false; }
/* 스톱워치 */
const sw = { acc: 0, running: false, startAt: 0, laps: [] };
/* 점심 카운트다운 */
const lstate = { total: 20 * 60, base: 20 * 60, remain: 20 * 60, running: false, endAt: 0, done: false, inited: false };
/* 뽑기 */
const pickState = { current: null, excluded: new Set(), pickedOne: new Set(), tab: 'one', groupCount: 4, groups: null, pairs: null, busy: false, studentsByNo: null };
/* 청소 음악 — 저장소에 번들한 assets/cleaning-song.mp3 기본 2회 반복 */
const music = { audio: null, blobUrl: '', name: '청소 노래', playing: false, startedOnce: false, melody: null, usingFile: true, rounds: 0, finished: false, broken: false };
let cleaningEdit = false;
let clockBuilt = false;
let lunchEdit = false;

/* ══════════════ 2. 토스트 ══════════════ */
function toast(msg, ms = 2400) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

/* ══════════════ 3. 화면 전환 ══════════════ */
function sectionOf(id) {
  if (DAY_SCREENS.includes(id)) return 'day';
  if (TOOL_SCREENS.includes(id)) return 'tool';
  return '';
}
/* v2.2 — 하루·도구 세부 메뉴: 떠 있는 팝업이 아니라 왼쪽 레일 자리 자체가 세로 리스트로 전환된다 */
let railSub = '';                     // '' (메인) | 'day' | 'tool'
function showRailMain() {
  railSub = '';
  const main = $('#railMain'); if (main) main.hidden = false;
  $$('.rail-sub').forEach(p => { p.hidden = true; });
}
function hidePops() { showRailMain(); }
function openRailSub(name) {
  const want = name === 'day' ? 'day' : 'tool';
  railSub = want;
  const main = $('#railMain'); if (main) main.hidden = true;
  $$('.rail-sub').forEach(p => { p.hidden = p.dataset.sub !== want; });
  const sub = want === 'day' ? $('#railSubDay') : $('#railSubTool');
  if (sub) {
    sub.scrollTop = 0;
    const cur = sectionOf(current) === want ? current : '';
    sub.querySelectorAll('.rsub-btn').forEach(b => b.classList.toggle('on', b.dataset.scr === cur));
  }
}
function togglePop(name) { openRailSub(name); }

function setActiveScreen(id) {
  SCREEN_IDS.forEach(s => {
    const el = document.getElementById(SCREEN_EL[s]);
    if (el) el.classList.toggle('active', s === id);
  });
  document.body.dataset.screen = id;
  current = id;
  // 도크 강조 — 하루 / 도구 두 갈래
  const sec = sectionOf(id);
  $('#dockDay')?.classList.toggle('active', sec === 'day');
  $('#dockTool')?.classList.toggle('active', sec === 'tool');
  hidePops();
  document.documentElement.style.background = '';
  renderCheckReminders();
}

function showScreen(id, opts = {}) {
  const manual = !!opts.manual;
  if (id === 'stopwatch') { id = 'timer'; tstate.tab = 'stopwatch'; }
  if (id === 'timer' && opts.viaDock) tstate.tab = 'timer';
  if (id === 'settings') { openSettings(); return; }
  if (id === 'auto') {
    S.session.manual = false;
    S.session.autoPhase = '';
    if (!S.settings.autoSwitch) { S.settings.autoSwitch = true; saveSettings(); }
    autoTick(new Date(), true);
    syncAutoBtn();
    toast('자동 화면 전환');
    return;
  }
  if (!SCREEN_IDS.includes(id)) return;
  const prev = current && SCREEN_IDS.includes(current) ? current : '';

  // 떠나는 화면 정리
  if (prev === 'timer' && id !== 'timer') resetTimerTicker();     // v2.3 — 타이머 화면을 떠나면 마지막 3초 째깍 즉시 멈춤
  if (prev === 'noise' && id !== 'noise' && noiseMeter) noiseMeter.close();
  if (prev === 'race42' && id !== 'race42') leaveUdang();
  if (prev === 'drop' && id !== 'drop' && dropGame) dropGame.leave();
  if (prev === 'race' && id !== 'race' && raceScreen) raceScreen.leave();
  if (prev === 'notice' && id !== 'notice') commitNoticeEdit();
  if (prev === 'lunch' && id !== 'lunch' && lunchEdit) lunchEditClose(false);
  if (id === 'chalk' && prev !== 'chalk') S.session.chalkReturn = prev || 'morning';

  if (manual) S.session.manual = true;
  S.session.screen = id;
  if (id !== 'class') S.session.lastBright = id;
  setActiveScreen(id);

  // 들어오는 화면 준비
  if (id === 'morning') renderMorning();
  else if (id === 'break') updateBreak(new Date(), true);
  else if (id === 'lunch') enterLunch(!!opts.auto);
  else if (id === 'cleaning') renderCleaning();
  else if (id === 'timer') enterTimer();
  else if (id === 'pick') enterPick(prev !== 'pick' && !opts.keepPick);
  else if (id === 'race') { if (raceScreen) raceScreen.enter(); }
  else if (id === 'dismissal') renderDismissal();
  else if (id === 'signal') renderSignal();
  else if (id === 'noise') { if (noiseMeter) noiseMeter.open(); }
  else if (id === 'scoreboard') { if (scoreboard) scoreboard.enter(); }
  else if (id === 'checklist') { renderChecklist(); }
  else if (id === 'writing') { if (writingPad) writingPad.enter(); }
  else if (id === 'notice') renderNotice();
  else if (id === 'clock') enterClock();
  else if (id === 'race42') { enterUdang(); }
  else if (id === 'drop') { syncDropRoster(); if (dropGame) dropGame.enter(); }
  else if (id === 'chalk') { /* 칠판은 그대로 */ }
  syncAutoBtn();
}

function syncAutoBtn() {
  hidePops();
  const b = $('#dockAuto');
  if (!b) return;
  const auto = S.settings.autoSwitch && !S.session.manual;
  b.classList.toggle('on', auto);
  b.title = auto ? '자동 화면 전환 켜짐' : '자동 화면 전환으로 돌아가기';
}

/* ══════════════ 4. 자동 전환 (시각 기반) ══════════════ */
function buildWindows(settings, date) {
  const s = settings.schedule;
  const dayKey = dayKeyOf(date);
  const order = s.order || PHASES;
  const pr = k => { const i = order.indexOf(k); return i < 0 ? 99 : i; };
  const wins = [];
  if (!dayKey) return wins;                                // 주말은 자동 전환 없음
  const addM = (key, screen, ma, mb) => { if (isFinite(ma) && isFinite(mb) && mb > ma) wins.push({ key, screen, start: ma, end: mb, pr: pr(key) }); };
  const dayStart = hhmmToMin(s.dayStart);
  /* v1.7 — 그 요일 시간표의 마지막 비어 있지 않은 교시까지만 수업 (뒤 빈 교시는 종업) */
  const lastIdx = Math.min(lastPeriodIndexOf(s, dayKey), s.periods.length - 1);
  const p = s.periods.map(x => ({ s: hhmmToMin(x.start), e: hhmmToMin(x.end) }));
  addM('morning', 'morning', dayStart, p[0].s);
  p.forEach((x, i) => { if (i <= lastIdx) addM('class', 'class', x.s, x.e); });
  const lunchS = hhmmToMin(s.lunch.start), lunchE = hhmmToMin(s.lunch.end);
  for (let i = 0; i < lastIdx && i < p.length - 1; i++) {
    const a = p[i].e, b = p[i + 1].s;
    if (!isFinite(a) || !isFinite(b) || b <= a) continue;
    if (isFinite(lunchS) && isFinite(lunchE) && lunchS < b && lunchE > a) continue;   // 점심과 겹치면 쉬는 시간 아님
    addM('break', 'break', a, b);
  }
  addM('lunch', 'lunch', lunchS, lunchE);
  addM('cleaning', 'cleaning', hhmmToMin(s.cleaning.start), hhmmToMin(s.cleaning.end));
  /* v1.7 — 요일별 하교 시간 */
  const dd = dismissalOfDay(s, dayKey);
  addM('dismissal', 'dismissal', hhmmToMin(dd.start), hhmmToMin(dd.end));
  return wins;
}

function phaseAt(date, settings = S.settings) {
  const wins = buildWindows(settings, date);
  if (!wins.length) return null;
  const t = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
  const hit = wins.filter(w => t >= w.start && t < w.end).sort((a, b) => a.pr - b.pr)[0];
  if (hit) return hit;
  // 마지막 하교 시간이 끝난 뒤에는 하교 화면을 그대로 둔다
  const last = wins[wins.length - 1];
  if (t >= last.end) {
    const order = settings.schedule.order || PHASES;
    const di = order.indexOf('dismissal');
    return { key: 'dismissal', screen: 'dismissal', start: last.start, end: last.end, pr: di < 0 ? 99 : di };
  }
  return null;   // 등교 시작 전
}

/** 지금 자동 순간의 이름 — 아침 화면 아래 알약에 쓴다 */
function phaseLabelAt(date) {
  const s = S.settings.schedule;
  const dayKey = dayKeyOf(date);
  if (!dayKey) return '주말';
  const t = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
  const lastIdx = Math.min(lastPeriodIndexOf(s, dayKey), s.periods.length - 1);
  const p = s.periods.map(x => ({ s: hhmmToMin(x.start), e: hhmmToMin(x.end) }));
  if (t < p[0].s) return '1교시 전';
  for (let i = 0; i <= lastIdx; i++) if (t >= p[i].s && t < p[i].e) return `${i + 1}교시`;
  const ls = hhmmToMin(s.lunch.start), le = hhmmToMin(s.lunch.end);
  if (t >= ls && t < le) return '점심 시간';
  const cs = hhmmToMin(s.cleaning.start), ce = hhmmToMin(s.cleaning.end);
  if (isFinite(cs) && isFinite(ce) && t >= cs && t < ce) return '청소 시간';
  const dd = dismissalOfDay(s, dayKey);
  const ds = hhmmToMin(dd.start), de = hhmmToMin(dd.end);
  if (t >= ds && t < de) return '하교 시간';
  if (t >= de) return '1교시 전';
  return '쉬는 시간';
}

function autoTick(now, force = false) {
  if (settingsUI && settingsUI.isOpen()) return;
  const authed = S.settings.autoSwitch && !S.session.manual;
  if (!authed) return;
  const target = phaseAt(now);
  if (!target) return;
  const prev = S.session.autoPhase;
  if (!force && target.screen === S.session.autoPhase && S.session.screen === target.screen) return;
  S.session.autoPhase = target.screen;
  if (S.session.screen !== target.screen) {
    showScreen(target.screen, { manual: false, auto: true });
    if (target.screen === 'break') updateBreak(now, true);
  }
  if (prev && prev !== target.key && S.settings.chime) {
    if (prev === 'break') chime('break');
    else if (prev === 'lunch') chime('lunch');
  }
  syncAutoBtn();
}

/* ══════════════ 5. 시계·아침 화면 ══════════════ */
let lastClockText = '';
function paintGlobalDate(d = new Date()) {
  const el = $('#gDate');
  if (!el) return;
  const t = koDateFull(d);
  if (el.textContent !== t) el.textContent = t;
}
function timeFmt() { return (S.settings.clock && S.settings.clock.timeFormat === '12') ? '12' : '24'; }

/** 지금이 몇 교시 수업 시간인가 (0부터 · 아니면 -1) */
function classPeriodAt(now) {
  const s = S.settings.schedule;
  const dayKey = dayKeyOf(now);
  if (!dayKey) return -1;
  const t = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const lastIdx = Math.min(lastPeriodIndexOf(s, dayKey), s.periods.length - 1);
  const p = s.periods.map(x => ({ s: hhmmToMin(x.start), e: hhmmToMin(x.end) }));
  for (let i = 0; i <= lastIdx; i++) {
    if (isFinite(p[i].s) && isFinite(p[i].e) && t >= p[i].s && t < p[i].e) return i;
  }
  return -1;
}

/** 교시·요일별 특별실 (비어 있으면 일반 교실) */
function specialRoomAt(dayKey, idx) {
  const sr = S.settings.schedule.specialRooms || {};
  const arr = sr[dayKey];
  const v = Array.isArray(arr) ? arr[idx] : '';
  return v ? String(v).trim() : '';
}
function milkOn() { return S.settings.breakTime.milk !== false; }
/** 2교시가 특별실 이동 수업인 날 → 아침 할 일에 ‘우유 마시기’ 자동 추가 */
function isMilkAutoDay(now) {
  if (!milkOn()) return false;
  const dayKey = dayKeyOf(now);
  if (!dayKey) return false;
  return !!specialRoomAt(dayKey, 1);
}
function morningTasks(now) {
  const base = (S.settings.morning.tasks || []).slice(0, 4).map(t => String(t == null ? '' : t).trim()).filter(Boolean);
  const already = base.some(t => t.replace(/\s+/g, '') === '우유마시기');
  if (isMilkAutoDay(now) && !already) return { list: [...base, '우유 마시기'].slice(0, 5), autoMilk: true };
  return { list: base, autoMilk: false };
}

let lastMorningFocus = null, lastMorningFmt = '', lastMorningDay = '', lastMorningMilk = false, lastMorningAlarm = '';
let lastMorningAlarmChime = '';
/** 1교시가 특별실 이동 수업인 날 — 1교시 시작 5분 전부터 시작 직전까지 아침 화면을 이동 알람으로 */
function morningMoveAlarm(now) {
  const dayKey = dayKeyOf(now);
  if (!dayKey) return null;
  const room = specialRoomAt(dayKey, 0);
  if (!room) return null;
  const p0 = hhmmToMin(S.settings.schedule.periods[0] && S.settings.schedule.periods[0].start);
  if (!isFinite(p0)) return null;
  const t = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  if (t < p0 - 5 || t >= p0) return null;
  return { room, key: `${isoDate(now)}|${dayKey}`, start: p0 };
}
function renderMorning(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const tf = timeFmt();
  const scr = $('#scr-morning');
  const focused = classPeriodAt(d) >= 0;         // 수업 시간 중 화면을 켜면 — 왼쪽 시계 + 집중 문구
  const alarm = focused ? null : morningMoveAlarm(d);   // 1교시 특별실 이동 5분 전 — 시계는 그대로 두고 알람
  scr.classList.toggle('class-focus', focused);
  scr.classList.toggle('mor-move-alarm', !!alarm);
  scr.classList.toggle('h12', tf === '12');
  $('#morClock').textContent = fmtHM(d, tf);
  paintGlobalDate(d);
  $('#morPhase').textContent = alarm ? '1교시 이동' : phaseLabelAt(d);
  const head = String(S.settings.morning.headline || '').trim();
  const sp = head.indexOf(' ');
  if (sp > 0) $('#morHeadline').innerHTML = `<b>${esc(head.slice(0, sp))}</b> ${esc(head.slice(sp + 1))}`;
  else $('#morHeadline').textContent = head;
  const mt = morningTasks(d);
  scr.classList.toggle('extra-task', mt.list.length >= 4);
  $('#morTasks').innerHTML = mt.list.map((t, i) => `
    <div class="item${mt.autoMilk && i === mt.list.length - 1 ? ' milk-auto' : ''}"><div class="num" style="background:${TASK_COLORS[i % TASK_COLORS.length]}">${i + 1}</div><div class="txt">${esc(t)}</div></div>`).join('');
  lastMorningFocus = focused; lastMorningFmt = tf; lastMorningDay = isoDate(d); lastMorningMilk = mt.autoMilk;
  lastMorningAlarm = alarm ? alarm.key : '';
  if (alarm) {
    const roomEl = $('#morAlRoom');
    if (roomEl.textContent !== alarm.room) roomEl.textContent = alarm.room;
    const al1 = $('.mor-al1'), al2 = $('.mor-al2');
    if (al1) fitTomorrowFont(al1, `‘${alarm.room}’로`, 700, 108, 40);
    if (al2) fitTomorrowFont(al2, '안전하게 이동하세요.', 690, 90, 40);
    if (lastMorningAlarmChime !== alarm.key) {        // 알림음은 그날 한 번만
      lastMorningAlarmChime = alarm.key;
      if (S.settings.chime) chime('move');
    }
  } else if ($('.mor-al1') && $('.mor-al1').style.fontSize) {
    $('.mor-al1').style.fontSize = '';
    $('.mor-al2').style.fontSize = '';
  }
}

/* ══════════════ 6. 쉬는 시간 ══════════════ */
function breakWindowsOfDay(dayKey) {
  const s = S.settings.schedule;
  const lastIdx = Math.min(lastPeriodIndexOf(s, dayKey), s.periods.length - 1);
  const p = s.periods.map(x => ({ s: hhmmToMin(x.start), e: hhmmToMin(x.end) }));
  const lunchS = hhmmToMin(s.lunch.start), lunchE = hhmmToMin(s.lunch.end);
  const out = [];
  for (let i = 0; i < lastIdx && i < p.length - 1; i++) {
    const a = p[i].e, b = p[i + 1].s;
    if (!isFinite(a) || !isFinite(b) || b <= a) continue;
    if (isFinite(lunchS) && isFinite(lunchE) && lunchS < b && lunchE > a) continue;
    out.push({ start: a, end: b, nextIdx: i + 1 });
  }
  return out;
}

let breakCacheKey = '';
let lastAlarmKey = '';
function updateBreak(now, force = false) {
  const s = S.settings.schedule;
  const dayKey = dayKeyOf(now) || 'mon';
  const tt = s.timetable[dayKey] || [];
  const wins = breakWindowsOfDay(dayKey);
  const t = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  let win = wins.find(w => t >= w.start && t < w.end);
  let preview = false;
  if (!win) {
    win = wins.find(w => w.start > t) || wins[wins.length - 1];
    preview = true;
  }
  const total = win ? (win.end - win.start) : 10;
  const remain = win && !preview ? (win.end - t) : total;
  const nextIdx = win ? win.nextIdx : -1;
  const subj = nextIdx >= 0 ? String(tt[nextIdx] || '').trim() : '';
  const room = nextIdx >= 0 ? specialRoomAt(dayKey, nextIdx) : '';
  const frac = total > 0 ? clamp(remain / total, 0, 1) : 0;
  const C = 2 * Math.PI * 200;
  const arc = $('#brArc');
  if (arc) arc.setAttribute('stroke-dasharray', `${(C * frac).toFixed(1)} ${C.toFixed(1)}`);
  $('#brTime').textContent = secToMS(remain * 60);

  const alarm = !preview && !!room && remain <= 5 + 1e-9;      // 수업 시작 5분 전 — 이동 알람
  const special = !!room && !alarm;                            // 특별실 이동 수업 전 쉬는 시간 — 이동 준비
  const milk = !room && nextIdx === 1 && milkOn();             // 1교시 후 쉬는 시간 — 우유 급식
  const scr = $('#scr-break');
  if (scr) {
    scr.classList.toggle('br-alarm', alarm);
    scr.classList.toggle('br-special', special);
    scr.classList.toggle('br-milk', !!milk);
  }
  if (current === 'break') renderCheckReminders();
  if (alarm) {
    const key = `${isoDate(now)}|${dayKey}|${nextIdx}`;
    if (lastAlarmKey !== key) {
      lastAlarmKey = key;
      if (S.settings.chime) chime('move');
    }
  }

  let l1Html = '', l2Html = '', l2Hidden = false;
  if (alarm) {
    l1Html = `<span class="hl">‘${esc(room)}’</span>로`;
    l2Html = '안전하게 이동하세요.';
  } else if (special) {
    l1Html = esc(S.settings.breakTime.line1 || '화장실 다녀오고');
    l2Html = `<span class="hl">‘${esc(subj || room)}’</span> 이동 준비하세요.`;
  } else if (milk) {
    l1Html = '화장실 다녀와서';
    l2Html = `<span class="hl">우유</span> 마셔요.`;
  } else if (subj) {
    l1Html = esc(S.settings.breakTime.line1 || '');
    const tpl = S.settings.breakTime.line2 || '';
    const hl = `<span class="hl">‘${esc(subj)}’</span>`;
    const parts = tpl.split('{과목}');
    if (parts.length > 1) {
      let pre = parts[0] || '', post = parts.slice(1).join('{과목}') || '';
      if (/[‘'“]$/.test(pre)) pre = pre.slice(0, -1);
      if (/^[’'”]/.test(post)) post = post.slice(1);
      l2Html = esc(pre) + hl + esc(post);
    } else l2Html = hl + esc(tpl);
  } else {
    l1Html = '화장실 다녀오세요.';
    l2Hidden = true;
  }
  const key = [l1Html, l2Html, l2Hidden ? '1' : '0', alarm ? 'A' : special ? 'S' : milk ? 'M' : 'N'].join('\u0001');
  if (force || key !== breakCacheKey) {
    breakCacheKey = key;
    const l1 = $('#brLine1'); if (l1.innerHTML !== l1Html) l1.innerHTML = l1Html;
    const line2 = $('#brLine2');
    line2.hidden = l2Hidden;
    line2.innerHTML = l2Html;
  }
  // 이동 준비·이동 알람·우유 문구는 길이에 맞춰 글씨를 줄여 한 줄에 깔끔하게 (글꼴이 늦게 떠도 다시 맞춤)
  const el1 = $('#brLine1'), el2 = $('#brLine2');
  if (alarm || special || milk) {
    const plain1 = alarm ? `‘${room}’로` : (special ? (S.settings.breakTime.line1 || '화장실 다녀오고') : '화장실 다녀와서');
    const plain2 = alarm ? '안전하게 이동하세요.' : (special ? `‘${subj || room}’ 이동 준비하세요.` : '우유 마셔요.');
    fitTomorrowFont(el1, plain1, alarm ? 780 : 820, 112, 46);   // .hl 강조 여백까지 감안
    fitTomorrowFont(el2, plain2, alarm ? 800 : 790, alarm ? 84 : 90, 46);
  } else if (el1.style.fontSize || el2.style.fontSize) {
    el1.style.fontSize = '';
    el2.style.fontSize = '';
  }
}

/* ══════════════ 7. 점심 시간 ══════════════ */
function renderLunchMenu() {
  const el = $('#luMenu');
  if (!el) return;
  const dishes = (meal.dishes || []).slice(0, 7).map(s => String(s).trim()).filter(Boolean);
  if (!dishes.length) {
    el.innerHTML = `<div class="dish main" style="font-size:46px"><span class="dn">오늘 점심 메뉴가 아직 없어요</span></div>`;
    return;
  }
  const N = dishes.length;
  const cls = i => {
    if (N === 1) return 'main';
    if (i === 2) return 'main';
    if ((N === 4 || N === 6) && i === N - 1) return 'fruit';
    return '';
  };
  el.innerHTML = dishes.map((name, i) => {
    const c = cls(i);
    const len = Array.from(name).length || 1;
    let fs;
    if (c === 'main') fs = clamp(Math.floor(560 / (len * 1.02 + 0.2)), 36, 68);
    else if (c === 'fruit') fs = clamp(Math.floor(540 / (len * 1.02 + 0.2)), 38, 55);
    else fs = clamp(Math.floor(258 / (len * 1.02 + 0.15)), 29, 49);
    const plateStyle = c === 'main' ? `--pc:${DISH_PLATES[i % 7]};border-width:7px;width:38px;height:38px` : `--pc:${DISH_PLATES[i % 7]}`;
    return `<div class="dish ${c}"><span class="plate" style="${plateStyle}"></span><span class="dn" style="font-size:${fs}px">${esc(name)}</span></div>`;
  }).join('');
}

async function loadMeal(force = false) {
  const d = isoDate();
  mealDay = d;
  const ov = mealOverrideGet(d);                 // 점심 화면에서 직접 고친 오늘 메뉴
  if (ov) { meal = { dishes: ov, source: 'manual-override' }; if (!lunchEdit) renderLunchMenu(); return; }
  const r = await getTodayMeal(S.settings, force);
  if (mealOverrideGet(d)) return;                // 불러오는 사이 직접 고쳤으면 그대로 둔다
  meal = r;
  if (!lunchEdit) renderLunchMenu();
}

/* 점심 화면에서 바로 메뉴 고치기 — ✏️ 메뉴 수정 */
function lunchEditOpen() {
  if (lunchEdit) return;
  lunchEdit = true;
  const dishes = (meal.dishes && meal.dishes.length) ? meal.dishes.slice(0, 7) : ((S.settings.meal.manual || []).slice(0, 7));
  const ta = $('#luEdText');
  ta.value = dishes.join('\n');
  $('#luEditor').hidden = false;
  $('#scr-lunch').classList.add('lu-editing');
  $('#luEdit').classList.add('on');
  renderLunchMenu();
  ta.focus();
  try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { /* 무시 */ }
}
function lunchEditClose(save) {
  if (!lunchEdit) return;
  if (save) {
    const dishes = linesOf($('#luEdText').value, 7).map(x => x.slice(0, 24));
    if (!dishes.length) { toast('메뉴를 한 줄 이상 적어 주세요'); return; }
    mealOverrideSet(isoDate(), dishes);
    patchSettings(s => { s.meal.manual = dishes; }, 'meal-manual');
    meal = { dishes, source: 'manual' };
    mealDay = isoDate();
  }
  lunchEdit = false;
  $('#luEditor').hidden = true;
  $('#scr-lunch').classList.remove('lu-editing');
  $('#luEdit').classList.remove('on');
  renderLunchMenu();
  if (save) toast('오늘 점심 메뉴를 저장했어요');
}

function lunchDefaultMin() {
  const v = Math.round(Number(S.settings.schedule.lunchDefault));
  return Number.isFinite(v) ? clamp(v, 10, 60) : 20;
}
function enterLunch(auto) {
  const now = new Date();
  if (!lstate.inited) {
    lstate.inited = true;
    initLunchFromSchedule(now);
  } else if (auto) {
    initLunchFromSchedule(now);
  }
  loadCleanDay();
  paintLunch();
  renderLunchClean();
  if (mealDay !== isoDate()) loadMeal(false);
}

function initLunchFromSchedule(now) {
  const s = S.settings.schedule;
  const ls = hhmmToMin(s.lunch.start), le = hhmmToMin(s.lunch.end);
  const t = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  if (isFinite(ls) && isFinite(le) && t >= ls && t < le) {
    const remain = Math.max(1, (le - t) * 60);
    lstate.total = remain;
    lstate.base = remain;
    lstate.remain = remain;
    lstate.running = true;
    lstate.done = false;
    lstate.endAt = performance.now() + remain * 1000;
  } else {
    lstate.total = lunchDefaultMin() * 60;      // 설정한 ‘점심 기본 식사 시간’
    lstate.base = lstate.total;
    lstate.remain = lstate.total;
    lstate.running = false;
    lstate.done = false;
  }
}

function paintLunch() {
  if (clean.date !== isoDate()) { loadClean(); renderLunchClean(); }
  $('#luTime').textContent = secToMS(lstate.remain);
  const f = lstate.total > 0 ? clamp(lstate.remain / lstate.total, 0, 1) : 0;
  $('#luBar').style.width = (f * 100).toFixed(1) + '%';
  $('.lu-count').classList.toggle('done', lstate.done);
  const btn = $('#luToggle');
  btn.innerHTML = lstate.running
    ? '<svg viewBox="0 0 24 24"><rect x="6" y="4.5" width="4.4" height="15" rx="1.5" fill="currentColor"/><rect x="13.6" y="4.5" width="4.4" height="15" rx="1.5" fill="currentColor"/></svg>'
    : '<svg viewBox="0 0 24 24"><polygon points="7,4.5 19.5,12 7,19.5" fill="currentColor"/></svg>';
}

function lunchToggle() {
  if (lstate.running) {
    lstate.remain = Math.max(0, (lstate.endAt - performance.now()) / 1000);
    lstate.running = false;
  } else {
    if (lstate.remain <= 0) { lstate.remain = lstate.total; lstate.done = false; }
    lstate.running = true;
    lstate.endAt = performance.now() + lstate.remain * 1000;
  }
  paintLunch();
}
function lunchAdjust(deltaMin) {
  const d = deltaMin * 60;
  lstate.remain = clamp(lstate.remain + d, 0, 199 * 60);
  lstate.total = Math.max(lstate.base || lstate.remain, lstate.remain);
  if (lstate.remain > 0) lstate.done = false;
  if (lstate.running) lstate.endAt = performance.now() + lstate.remain * 1000;
  paintLunch();
}
function lunchReset() {
  lstate.running = false;
  lstate.done = false;
  lstate.total = lunchDefaultMin() * 60;     // 설정한 ‘점심 기본 식사 시간’으로
  lstate.base = lstate.total;
  lstate.remain = lstate.total;
  paintLunch();
}
function lunchTick() {
  if (!lstate.running) return;
  const remain = (lstate.endAt - performance.now()) / 1000;
  if (remain <= 0) {
    lstate.remain = 0;
    lstate.running = false;
    lstate.done = true;
    if (S.settings.chime) chime('lunch');
  } else lstate.remain = remain;
  if (current === 'lunch') paintLunch();
}

/* ══════════════ 7-b. 점심 시간 🌟 다 먹는 날 (원터치 이름 알약 · 날짜별 저장) ══════════════ */
const CLEAN_KEY = 'class-tv:cleanplate';
let clean = { date: '', on: false, only: false, done: [] };

function loadClean() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(CLEAN_KEY) || 'null'); } catch (e) { o = null; }
  if (o && o.date === isoDate()) {
    clean = {
      date: o.date, on: !!o.on, only: !!o.only,
      done: Array.isArray(o.done) ? o.done.map(Number).filter(n => Number.isFinite(n)) : [],
    };
  } else {
    clean = { date: isoDate(), on: false, only: false, done: [] };       // 날짜가 바뀌면 새로 시작
  }
  return clean;
}
function loadCleanDay() { if (clean.date !== isoDate()) loadClean(); return clean; }
function saveClean() {
  try { localStorage.setItem(CLEAN_KEY, JSON.stringify(clean)); } catch (e) { /* 무시 */ }
}
function cleanToggle() {
  loadCleanDay();
  clean.on = !clean.on;
  saveClean();
  renderLunchClean();
}
function cleanPillClick(no) {
  loadCleanDay();
  const i = clean.done.indexOf(no);
  if (i >= 0) clean.done.splice(i, 1); else clean.done.push(no);    // 다시 누르면 원래 자리로
  saveClean();
  renderLunchClean();
}
function cleanOnlyToggle() {
  loadCleanDay();
  clean.only = !clean.only;
  saveClean();
  renderLunchClean();
}
function cleanReset() {
  loadCleanDay();
  clean.done = [];
  saveClean();
  renderLunchClean();
}
function renderLunchClean() {
  loadCleanDay();
  const scr = $('#scr-lunch');
  if (!scr) return;
  scr.classList.toggle('clean-on', !!clean.on);
  renderCheckReminders();
  const box = $('#luClean');
  if (box) box.hidden = !clean.on;
  const tg = $('#luCleanToggle');
  if (tg) { tg.classList.toggle('on', !!clean.on); tg.setAttribute('aria-pressed', clean.on ? 'true' : 'false'); }
  const stEl = $('#luCleanState');
  if (stEl) stEl.textContent = clean.on ? 'ON' : 'OFF';
  if (!clean.on) return;
  const st = S.settings.students || [];
  const doneSet = new Set(clean.done);
  const doneList = st.filter(s => doneSet.has(s.no));
  const restList = st.filter(s => !doneSet.has(s.no));
  $('#luDoneCount').textContent = String(doneList.length);
  $('#luDoneOf').textContent = `/ ${st.length}명`;
  const pill = (s, cls) => `<button class="lu-pill ${cls}" data-cno="${s.no}" aria-pressed="${cls === 'done' ? 'true' : 'false'}">${cls === 'done' ? '<span class="star">🌟</span>' : ''}<span class="n">${s.no}</span><span class="nm">${esc(s.name)}</span></button>`;
  const donePool = $('#luDonePool');
  donePool.innerHTML = doneList.length
    ? doneList.map(s => pill(s, 'done')).join('')
    : '<span class="lu-pool-empty">아직 없어요 — 아래 이름을 콕 눌러 주세요</span>';
  const restPool = $('#luRestPool');
  restPool.innerHTML = restList.length
    ? restList.map(s => pill(s, 'rest')).join('')
    : '<span class="lu-pool-empty all">모두 다 먹었어요! 🎉</span>';
  const od = $('#luOnlyDone');
  if (od) { od.classList.toggle('on', !!clean.only); od.setAttribute('aria-pressed', clean.only ? 'true' : 'false'); }
  const rest = $('#luClRest');
  if (rest) rest.hidden = !!clean.only;
  box.classList.toggle('only', !!clean.only);
  box.classList.toggle('many', st.length > 24);
  box.classList.toggle('many2', st.length > 34);
}

/* ══════════════ 8. 청소 시간 ══════════════ */
function repeatCount() {
  return clamp(Math.round(Number(S.settings.cleaning.repeats) || 2), 1, 10);
}
function cleaningZones() {
  if (!Array.isArray(S.settings.cleaning.zones)) S.settings.cleaning.zones = [];
  return S.settings.cleaning.zones;
}
function initMusic() {
  music.melody = new BuiltinMelody({
    onEnd: () => { music.playing = false; music.finished = true; paintCleaningMusic(); },
  });
  if (music.audio) return;
  const a = new Audio();
  a.preload = 'metadata';
  a.loop = false;
  a.src = 'assets/cleaning-song.mp3';
  a.addEventListener('ended', onMusicEnded);
  a.addEventListener('error', onMusicError);
  music.audio = a;
  music.name = '청소 노래';
  music.usingFile = true;
  music.rounds = 0; music.finished = false; music.broken = false;
}
function setMusicVolume(v) {
  if (music.audio) music.audio.volume = clamp(v / 100, 0, 1);
  if (music.melody) music.melody.setVolume(v / 100);
}
function onMusicEnded() {
  music.rounds += 1;
  if (music.rounds < repeatCount()) {
    try { music.audio.currentTime = 0; } catch (e) { /* 무시 */ }
    music.audio.play().then(() => { music.playing = true; paintCleaningMusic(); }).catch(() => { music.playing = false; paintCleaningMusic(); });
  } else {
    music.playing = false;
    music.finished = true;
    try { music.audio.pause(); } catch (e) { /* 무시 */ }
    paintCleaningMusic();
  }
}
function onMusicError() {
  if (!music.usingFile || music.broken) return;
  music.broken = true;
  music.usingFile = false;
  music.name = '내장 멜로디';
  if (music.playing) startMelody();
  else paintCleaningMusic();
  if (current === 'cleaning') toast('청소 노래를 읽지 못해 내장 멜로디로 재생해요');
}
function startMelody() {
  const v = clamp((Number(S.settings.cleaning.volume) || 0) / 100, 0, 1);
  music.melody.setVolume(v);
  music.melody.start(repeatCount());
  music.playing = true; music.startedOnce = true; music.finished = false;
  paintCleaningMusic();
}

function renderCleaning() {
  const c = S.settings.cleaning;
  const showZones = c.showZones !== false;
  const scr = $('#scr-cleaning');
  scr.classList.toggle('zones-off', !showZones);
  $('#clZonesBlock').hidden = !showZones;
  const zt = $('#clZonesToggle');
  zt.classList.toggle('on', showZones);
  zt.setAttribute('aria-pressed', showZones ? 'true' : 'false');
  $('#clSteps').innerHTML = c.steps.slice(0, 4).map((t, i) => `
    <div class="cl-step"><div class="n" style="background:${STEP_COLORS[i % 4]}">${i + 1}</div><div class="t">${esc(t)}</div></div>`).join('');
  renderCleaningZones();
  $('#clRepVal').textContent = String(repeatCount());
  $('#clVol').value = String(c.volume);
  paintCleaningMusic();
}

function renderCleaningZones() {
  const zones = cleaningZones();
  const box = $('#clZones');
  if (cleaningEdit) {
    box.innerHTML = zones.length ? zones.map((z, i) => `
      <div class="cl-zone editing">
        <input class="cl-zin zname" data-zi="${i}" data-zf="name" value="${esc(z.name)}" maxlength="14" aria-label="구역 이름" placeholder="구역 이름">
        <input class="cl-zin znames" data-zi="${i}" data-zf="names" value="${esc((z.names || []).join(', '))}" aria-label="담당 학생 이름" placeholder="이름, 이름">
        <button class="cl-zdel" data-zdel="${i}" title="이 구역 삭제" aria-label="구역 삭제">✕</button>
      </div>`).join('') : '<div class="cl-zempty">구역이 없어요 — 아래 ‘구역 추가’를 눌러 보세요</div>';
    $('#clZoneAdd').hidden = zones.length >= 4;
  } else {
    box.innerHTML = zones.map((z, i) => `
      <div class="cl-zone"><span class="zn" style="background:${ZONE_COLORS[i % 4]}">${esc(z.name)}</span><span class="nm">${(z.names || []).length ? (z.names || []).map(esc).join('<em>·</em>') : '<i class="cl-noassign">담당 없음</i>'}</span></div>`).join('');
    $('#clZoneAdd').hidden = true;
  }
  const eb = $('#clEditBtn');
  eb.classList.toggle('on', cleaningEdit);
  $('#clEditLabel').textContent = cleaningEdit ? '완료' : '고치기';
}

function commitCleaningZones(nextZones) {
  const clean = (nextZones || []).slice(0, 4).map(z => ({
    name: String(z.name || '').trim().slice(0, 16) || '구역',
    names: (Array.isArray(z.names) ? z.names : []).map(s => String(s).trim()).filter(Boolean).slice(0, 6),
  }));
  patchSettings(s => { s.cleaning.zones = clean; }, 'cleaning-zones');
}

function onCleaningZoneEdit(e) {
  const inp = e.target.closest('.cl-zin');
  if (!inp) return;
  const i = Number(inp.dataset.zi), f = inp.dataset.zf;
  const zones = cleaningZones();
  if (!zones[i]) return;
  if (f === 'name') {
    const v = inp.value.trim().slice(0, 16);
    if (!v) { renderCleaningZones(); return; }
    zones[i].name = v;
  } else if (f === 'names') {
    zones[i].names = inp.value.split(/[,、·]/).map(s => s.trim()).filter(Boolean).slice(0, 6);
  }
  commitCleaningZones(zones);
}

function paintCleaningMusic() {
  $('#clTrack').textContent = music.name || '청소 노래';
  $('#clPlay').classList.toggle('on', !!music.playing);
  $('#clPause').classList.toggle('on', !music.playing && !!music.startedOnce && !music.finished);
  setMusicVolume(Number(S.settings.cleaning.volume) || 0);
}

function cleaningPlay() {
  unlockAudio();
  const v = clamp((Number(S.settings.cleaning.volume) || 0), 0, 100);
  if (music.usingFile && music.audio && !music.broken) {
    music.melody.stop();
    music.audio.volume = v / 100;
    const dur = Number.isFinite(music.audio.duration) ? music.audio.duration : 0;
    if (music.finished || music.audio.ended || (dur && music.audio.currentTime >= dur - 0.08)) {
      try { music.audio.currentTime = 0; } catch (e) { /* 무시 */ }
      music.rounds = 0;
      music.finished = false;
    }
    music.playing = true; music.startedOnce = true;
    music.audio.play().then(() => { music.playing = true; paintCleaningMusic(); }).catch(() => { startMelody(); });
    paintCleaningMusic();
  } else {
    startMelody();
  }
}
function cleaningPause() {
  if (music.audio && music.usingFile) { try { music.audio.pause(); } catch (e) { /* 무시 */ } }
  if (music.melody) music.melody.stop();
  music.playing = false;
  paintCleaningMusic();
}
function cleaningPickFile(file) {
  if (!file) return;
  if (!music.audio) initMusic();
  if (music.blobUrl) { try { URL.revokeObjectURL(music.blobUrl); } catch (e) { /* 무시 */ } }
  music.blobUrl = URL.createObjectURL(file);
  music.audio.src = music.blobUrl;
  music.audio.loop = false;
  try { music.audio.load(); } catch (e) { /* 무시 */ }
  music.usingFile = true; music.broken = false;
  music.name = file.name.replace(/\.[^.]+$/, '').slice(0, 16) || '청소 노래';
  music.rounds = 0; music.finished = false;
  if (music.playing) cleaningPause();
  paintCleaningMusic();
  cleaningPlay();
}
function setRepeat(n) {
  const v = clamp(Math.round(n), 1, 10);
  patchSettings(s => { s.cleaning.repeats = v; }, 'cleaning-repeats');
  $('#clRepVal').textContent = String(v);
}
function toggleCleaningZones() {
  const next = !(S.settings.cleaning.showZones !== false);
  patchSettings(s => { s.cleaning.showZones = next; }, 'cleaning-show-zones');
  if (!next) cleaningEdit = false;
  renderCleaning();
}

/* ══════════════ 9. 타이머 · 파이 타이머 · 스톱워치 ══════════════ */
function enterTimer() {
  const tab = tstate.tab;
  $$('#tmTabs .tm-tab').forEach(b => b.classList.toggle('on', b.dataset.tmode === tab));
  $$('.scr-timer .tm-panel').forEach(p => { p.hidden = p.dataset.tpanel !== tab; });
  $('#tmMins').hidden = tab === 'stopwatch';
  $('#swLap').hidden = tab !== 'stopwatch';
  $('#swTimeReset').hidden = tab !== 'stopwatch';
  $('#tmResetLabel').textContent = tab === 'stopwatch' ? '전체 리셋' : '초기화';
  $('#scr-timer').classList.toggle('tab-stopwatch', tab === 'stopwatch');
  $('#scr-timer').classList.toggle('tab-pie', tab === 'pie');
  $$('.scr-timer .tm-panel[data-tpanel="pie"] .pie-wrap').forEach(el => el.classList.toggle('done', tstate.done));
  if (tab === 'pie' && !$('#pieSvg')._built) buildPieDial();
  paintTimer();
  paintStopwatch();
  paintLaps();
}

function setTimerTab(tab) {
  if (!['timer', 'pie', 'stopwatch'].includes(tab)) return;
  tstate.tab = tab;
  enterTimer();
}

function setTimerTotal(sec) {
  sec = clamp(Math.round(sec), 1, 5999);
  tstate.total = sec;
  tstate.remain = sec;
  tstate.running = false;
  tstate.done = false;
  tstate.tickMark = 0;
  tstate.nextTickAt = 0;
  tstate.inFinal = false;
  if (!$('#pieSvg')._built) buildPieDial(); else updatePieDial();
  // 빠른 버튼 강조
  const m = sec % 60 === 0 ? sec / 60 : 0;
  tstate.lastQuick = m;
  $$('#tmQuick .mbtn').forEach(b => b.classList.toggle('on', Number(b.dataset.min) === m));
  $('#tmInMin').value = String(Math.floor(sec / 60));
  $('#tmInSec').value = String(sec % 60);
  paintTimer();
}

function timerStart() {
  if (tstate.running) return;
  if (tstate.remain <= 0) { tstate.remain = tstate.total; }
  tstate.done = false;
  tstate.tickMark = 0;
  tstate.running = true;
  tstate.endAt = performance.now() + tstate.remain * 1000;
  tstate.tickCount = 0;
  resetTimerTicker();
  paintTimer();
}
function timerPause() {
  if (!tstate.running) return;
  tstate.remain = Math.max(0, (tstate.endAt - performance.now()) / 1000);
  tstate.running = false;
  resetTimerTicker();
  paintTimer();
}
function timerReset() {
  tstate.running = false;
  tstate.done = false;
  tstate.tickCount = 0;
  resetTimerTicker();
  tstate.remain = tstate.total;
  paintTimer();
}

function timerTick() {
  if (!tstate.running) return;
  const remain = (tstate.endAt - performance.now()) / 1000;
  if (remain <= 0) {
    tstate.remain = 0;
    tstate.running = false;
    tstate.done = true;
    resetTimerTicker();
    if (S.settings.chime) timerEndSound();     // v2.3 — 0초 순간 강렬한 종료음 1회
  } else {
    tstate.remain = remain;
    const secLeft = Math.ceil(remain);
    /* v2.3 — 남은 시간 3초 이하부터 0초까지 빠른 째깍(3초부터 살짝 가속)을 끊이지 않게.
       일시정지·리셋·화면 이탈·소리 OFF면 울리지 않는다. */
    if (remain <= 3 && current === 'timer' && S.settings.chime) {
      if (!tstate.inFinal) { tstate.inFinal = true; tstate.nextTickAt = 0; tstate.tickCount = 0; }
      const nowMs = performance.now();
      if (nowMs >= tstate.nextTickAt) {
        const strength = secLeft >= 3 ? 1 : secLeft === 2 ? 1.15 : 1.3;
        countdownTickSound(strength);
        tstate.tickCount = (tstate.tickCount || 0) + 1;
        tstate.tickMark = secLeft;
        const iv = remain > 2 ? 320 : remain > 1 ? 270 : 225;   // 0.32s → 0.27s → 0.225s 가속
        tstate.nextTickAt = nowMs + iv;
      }
    } else if (remain > 3) {
      tstate.inFinal = false; tstate.nextTickAt = 0; tstate.tickMark = 0;
    }
  }
  if (current === 'timer') paintTimer();
}

function paintTimer() {
  const txt = secToMS(tstate.remain);
  if ($('#tmTime').textContent !== txt) $('#tmTime').textContent = txt;
  const f = tstate.total > 0 ? clamp(tstate.remain / tstate.total, 0, 1) : 0;
  $('#tmBar').style.width = (f * 100).toFixed(1) + '%';
  $('#tmCard').classList.toggle('done', tstate.done);
  $('#pieTime').textContent = txt;
  const pw = $('.scr-timer .tm-panel[data-tpanel="pie"] .pie-wrap');
  if (pw) pw.classList.toggle('done', tstate.done);
  updatePieSector(f);
}

/* 파이 다이얼 — 설정한 시간 = 한 바퀴(360°), 눈금·숫자를 시간에 맞춰 새로 만든다 */
function buildPieDial() {
  const svg = $('#pieSvg');
  if (!svg) return;
  const total = tstate.total;
  const N = Math.max(1, Math.ceil(total / 60 - 1e-9));
  const step = N <= 30 ? 1 : (N <= 60 ? 2 : 5);
  const fs = N <= 10 ? 34 : N <= 16 ? 28 : N <= 22 ? 24 : N <= 30 ? 21 : 18;
  const C = 230, R = 184, PR = 160;
  let labels = '';
  for (let k = 0; k < N; k += step) {
    const a = (-90 + 360 * k / N) * Math.PI / 180;
    const x = C + R * Math.cos(a), y = C + R * Math.sin(a) + fs * 0.35;
    labels += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="${fs}" fill="#8A4B3E" font-family="Mapo">${k}</text>`;
  }
  let dots = '';
  if (N <= 12) {
    for (let k = 0; k < N; k++) {
      const a = (-90 + 360 * (k + 0.5) / N) * Math.PI / 180;
      dots += `<circle cx="${(C + R * Math.cos(a)).toFixed(1)}" cy="${(C + R * Math.sin(a)).toFixed(1)}" r="4.5" fill="#DDA091"/>`;
    }
  }
  svg.innerHTML = `
    <defs>
      <radialGradient id="pieG" cx="35%" cy="28%" r="85%">
        <stop offset="0" stop-color="#FF9E8A"/><stop offset="0.6" stop-color="#FF6E7F"/><stop offset="1" stop-color="#EF4E74"/>
      </radialGradient>
    </defs>
    <circle cx="${C}" cy="${C}" r="214" fill="#FFFBF7" stroke="#E0B4A4" stroke-width="6"/>
    <circle cx="${C}" cy="${C}" r="${PR}" fill="#FFF1EA"/>
    <path id="pieSector" d="" fill="url(#pieG)"/>
    <circle cx="${C}" cy="${C}" r="${PR}" fill="none" stroke="#EFC6B6" stroke-width="3" opacity=".8"/>
    ${dots}${labels}
    <circle cx="${C}" cy="${C}" r="9" fill="#FFF7F1" stroke="#E0B4A4" stroke-width="3"/>`;
  svg._built = true;
  svg._N = N;
  updatePieSector(tstate.total > 0 ? clamp(tstate.remain / tstate.total, 0, 1) : 0);
}

function updatePieDial() {
  const svg = $('#pieSvg');
  if (!svg || !svg._built) return;
  const N = Math.max(1, Math.ceil(tstate.total / 60 - 1e-9));
  if (svg._N !== N) { buildPieDial(); return; }
  updatePieSector(tstate.total > 0 ? clamp(tstate.remain / tstate.total, 0, 1) : 0);
}

function sectorPath(cx, cy, r, f) {
  if (f <= 0.0008) return '';
  if (f >= 0.9992) {
    // 두 번의 반원 호로 꽉 찬 원 (이음매 선 없이)
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
  }
  const a1 = (-90 + 360 * f) * Math.PI / 180;
  const a0 = -Math.PI / 2;
  const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
  const large = f > 0.5 ? 1 : 0;
  return `M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
}

let lastSectorF = -1;
function updatePieSector(f) {
  const sec = document.getElementById('pieSector');
  if (!sec) return;
  if (Math.abs(f - lastSectorF) < 0.0004) return;
  lastSectorF = f;
  sec.setAttribute('d', sectorPath(230, 230, 160, f));
}

/* 스톱워치 */
function swElapsed() { return sw.acc + (sw.running ? performance.now() - sw.startAt : 0); }
function paintStopwatch() {
  const ms = swElapsed();
  const txt = csToStop(ms);
  if ($('#swTime').textContent !== txt) $('#swTime').textContent = txt;
  $('#swBar').style.width = (((ms % 60000) / 60000) * 100).toFixed(1) + '%';
}
function swStart() { if (sw.running) return; sw.startAt = performance.now(); sw.running = true; paintStopwatch(); }
function swPause() { if (!sw.running) return; sw.acc += performance.now() - sw.startAt; sw.running = false; paintStopwatch(); }
function swReset() { sw.running = false; sw.acc = 0; sw.laps = []; paintStopwatch(); paintLaps(); }
/** 시간만 리셋 — 저장해 둔 기록(랩) 목록은 그대로 두고 타이머 숫자만 00:00.00 */
function swTimeReset() { sw.running = false; sw.acc = 0; sw.startAt = 0; paintStopwatch(); }
function swLap() {
  const ms = swElapsed();
  if (ms < 10) { toast('스톱워치를 시작한 뒤 기록해 주세요'); return; }
  const prev = sw.laps.length ? sw.laps[sw.laps.length - 1].total : 0;
  sw.laps.push({ n: sw.laps.length + 1, total: ms, split: ms - prev, name: '' });
  paintLaps(true);
}
function paintLaps(scroll = false) {
  const box = $('#swLaps');
  if (!box) return;
  if (!sw.laps.length) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = sw.laps.map((l, i) => `<div class="sw-lap" data-lap="${i}"><span class="n">${l.n}</span><span class="t">${csToStop(l.total)}</span><span class="s">+${csToStop(l.split)}</span><button class="nm ${l.name ? 'has' : ''}" data-lapname="${i}" title="눌러서 이름 붙이기">${l.name ? esc(l.name) : '＋ 이름'}</button></div>`).join('');
  if (scroll) box.scrollTop = box.scrollHeight;
}
/** 기록(랩) 이름 붙이기 — 클릭하면 그 자리에서 입력칸으로 */
function startLapRename(i) {
  const box = $('#swLaps');
  const lap = sw.laps[i];
  if (!box || !lap) return;
  const btn = box.querySelector(`.sw-lap[data-lap="${i}"] .nm`);
  if (!btn) return;
  const inp = document.createElement('input');
  inp.className = 'sw-lapin';
  inp.type = 'text';
  inp.maxLength = 16;
  inp.placeholder = '이름 (메모)';
  inp.value = lap.name || '';
  inp.setAttribute('aria-label', `${lap.n}번 기록 이름`);
  btn.replaceWith(inp);
  inp.focus(); inp.select();
  let done = false;
  const finish = (save) => {
    if (done) return; done = true;
    if (save) lap.name = inp.value.replace(/\s+/g, ' ').trim().slice(0, 16);
    paintLaps();
  };
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  inp.addEventListener('blur', () => finish(true));
  inp.addEventListener('click', e => e.stopPropagation());
}

function timerMainStart() { if (tstate.tab === 'stopwatch') swStart(); else timerStart(); }
function timerMainPause() { if (tstate.tab === 'stopwatch') swPause(); else timerPause(); }
function timerMainReset() { if (tstate.tab === 'stopwatch') swReset(); else timerReset(); }

/* ══════════════ 10. 다음은 누구 차례? ══════════════ */
/* v2.0 — 결석 제외: 한 명·모둠·짝·순서 정하기(Race42) 모두 같은 ‘오늘 결석’ 명단을 쓴다 (날짜가 바뀌면 자동 초기화, 설정 원본은 그대로) */
const EXCL_KEY = 'class-tv:excluded';
let exclDay = '';
function loadExcluded() {
  exclDay = isoDate();
  try {
    const o = JSON.parse(localStorage.getItem(EXCL_KEY) || 'null');
    if (o && o.date === exclDay && Array.isArray(o.nos)) pickState.excluded = new Set(o.nos.map(Number).filter(Number.isFinite));
    else pickState.excluded = new Set();
  } catch (e) { pickState.excluded = new Set(); }
}
function saveExcluded() {
  try { localStorage.setItem(EXCL_KEY, JSON.stringify({ date: exclDay || isoDate(), nos: Array.from(pickState.excluded) })); } catch (e) { /* 무시 */ }
}
function invalidatePickResults() {
  pickState.groups = null;
  pickState.pairs = null;
  const cur = pickState.current;
  if (cur && pickState.excluded.has(cur.no)) pickState.current = null;
  if (current === 'pick' && !pickState.busy) paintPick();
  updateAbsentUI();
}
/** 결석 제외 토글 — 어느 탭에서든 같은 명단을 공유한다 */
function toggleExcluded(no) {
  const n = Number(no);
  if (!Number.isFinite(n)) return;
  if (pickState.excluded.has(n)) pickState.excluded.delete(n); else pickState.excluded.add(n);
  saveExcluded(); invalidatePickResults();
}
function resetExcluded() {
  pickState.excluded.clear(); saveExcluded(); invalidatePickResults();
}
function updateAbsentUI() {
  const cnt = pickState.excluded.size;
  const b = $('#pkAbsentCount'); if (b) b.textContent = String(cnt);
  const btn = $('#pkAbsentBtn'); if (btn) btn.classList.toggle('has', cnt > 0);
  const list = $('#pkAbsentList');
  if (list) {
    const st = (S.settings.students || []).slice().sort((a, b2) => a.no - b2.no);
    list.innerHTML = st.map(s => {
      const off = pickState.excluded.has(s.no);
      return `<button class="pk-abchip${off ? ' off' : ''}" data-abno="${s.no}" aria-pressed="${off ? 'true' : 'false'}" title="${off ? '결석 제외됨 — 누르면 복원' : '누르면 오늘 결석으로 제외'}"><b>${s.no}</b>${esc(s.name)}<span class="mark">${off ? '결석' : '출석'}</span></button>`;
    }).join('') || '<div class="pk-empty">학생 목록이 비어 있어요</div>';
  }
}
/** 화면에 들어온 순간(또는 [저장] 뒤)에는 결과를 비워 ‘?’만 보여 준다 */
function resetPickEntry() {
  pickState.current = null;
  pickState.busy = false;
  pickState.groups = null;
  pickState.pairs = null;
}
function enterPick(reset = true) {
  if (reset) resetPickEntry();
  paintPick();
}

function paintPick() {
  $$('#pkTabs .pk-tab').forEach(b => b.classList.toggle('on', b.dataset.pmode === pickState.tab));
  $$('.scr-pick .pk-panel').forEach(p => { p.hidden = p.dataset.ppanel !== pickState.tab; });
  const cur = pickState.current;
  $('#pkParty').hidden = !cur;
  if (cur) {
    $('#pkNo').textContent = String(cur.no);
    $('#pkName').textContent = cur.name;
  } else {
    $('#pkNo').textContent = '?';
    $('#pkName').textContent = '?';
  }
  $('#pkAgainLabel').textContent = cur ? '다시 뽑기' : '뽑기';
  $('#pkSkip').disabled = !cur || pickState.busy;
  const gGo = $('#pkGroupGo'), pGo = $('#pkPairGo');
  if (gGo) gGo.disabled = pickState.busy;
  if (pGo) pGo.disabled = pickState.busy;
  $('#pkResetLabel').textContent = pickState.pickedOne.size ? `제외 초기화 (${pickState.pickedOne.size})` : '제외 초기화';
  $('#pkReset').disabled = pickState.pickedOne.size === 0;
  // 제외된 이름 — 한눈에 보이는 이름 칩 (오늘 결석 / 이미 뽑힌 친구 두 줄로 분리)
  const map = new Map((S.settings.students || []).map(s => [s.no, s]));
  pickState.studentsByNo = map;
  const ex = Array.from(pickState.excluded).map(no => map.get(no)).filter(Boolean).sort((a, b) => a.no - b.no);
  const pickEd = Array.from(pickState.pickedOne).map(no => map.get(no)).filter(Boolean).sort((a, b) => a.no - b.no);
  const exEl = $('#pkExcluded');
  if (ex.length || pickEd.length) {
    exEl.hidden = false;
    exEl.innerHTML = (ex.length ? `<div class="pk-exrow"><span class="pk-exlab"><b>🙋 오늘 결석 ${ex.length}명</b> · 눌러서 복원</span>` + ex.map(s => `<button class="pk-exchip" data-restoreno="${s.no}" title="오늘 결석 — 누르면 복원"><b>${s.no}</b>${esc(s.name)}<span class="pk-exx">✕</span></button>`).join('') + '</div>' : '')
      + (pickEd.length ? `<div class="pk-exrow"><span class="pk-exlab"><b>🎲 이미 뽑힌 친구 ${pickEd.length}명</b> · 눌러서 다시 넣기</span>` + pickEd.map(s => `<button class="pk-exchip picked" data-unpickno="${s.no}" title="이미 뽑힌 친구 — 누르면 다시 넣기"><b>${s.no}</b>${esc(s.name)}<span class="pk-exx">✕</span></button>`).join('') + '</div>' : '');
  } else {
    exEl.hidden = true;
    exEl.innerHTML = '';
  }
  updateAbsentUI();
  // 모둠 수 스테퍼 · 홀수 짝 토글 · 성별 옵션
  const gc = clamp(pickState.groupCount, 2, 8);
  $$('#pkCountBar .pk-sbtn').forEach(b => {
    b.disabled = b.id === 'pkCountMinus' ? gc <= 2 : gc >= 8;
  });
  const gcn = $('#pkCountNum');
  if (gcn) gcn.textContent = String(gc);
  $$('#pkOdd button').forEach(b => b.classList.toggle('on', Number(b.dataset.odd) === oddPairMode()));
  $$('.pk-gtog button').forEach(b => b.classList.toggle('on', b.dataset.g === genderMode()));
  if (pickState.tab === 'group') {
    if (pickState.groups) renderGroups(); else paintGroupPlaceholder();
  }
  if (pickState.tab === 'pair') {
    if (pickState.pairs) renderPairs(); else paintPairPlaceholder();
  }
}

function pickPool() {
  const st = (S.settings.students || []).slice().sort((a, b) => a.no - b.no);
  pickState.studentsByNo = new Map(st.map(s => [s.no, s]));
  return st.filter(s => !pickState.excluded.has(s.no));
}
/* 한 명 뽑기 전용 — 오늘 결석 + ‘이미 뽑힌 친구(임시)’만 뺀 명단. 절대 오늘 결석으로 들어가지 않는다 */
function pickOnePool() {
  return pickPool().filter(s => !pickState.pickedOne.has(s.no));
}

function pickOne(animate = true) {
  if (pickState.busy) return;
  const pool = pickOnePool();
  if (!pool.length) {
    toast(pickState.pickedOne.size ? '모두 뽑았어요 — 제외 초기화를 눌러 주세요' : '학생 목록이 비어 있어요');
    pickState.current = null;
    paintPick();
    return;
  }
  const chosen = pool[randInt(pool.length)];
  if (!animate) { pickState.current = chosen; paintPick(); return; }
  pickState.busy = true;
  $('#pkSkip').disabled = true;
  const t0 = performance.now();
  const step = () => {
    const t = performance.now() - t0;
    if (t < 520) {
      const r = pool[randInt(pool.length)];
      $('#pkNo').textContent = String(r.no);
      $('#pkName').textContent = r.name;
      setTimeout(step, 55 + Math.floor(t / 90));
      return;
    }
    pickState.busy = false;
    pickState.current = chosen;
    paintPick();
  };
  step();
}

function pickSkip() {
  if (pickState.busy) return;
  const cur = pickState.current;
  if (!cur) return;
  pickState.pickedOne.add(cur.no);              // 한 명 뽑기 안에서만 임시로 뺀다 (오늘 결석 아님!)
  const pool = pickOnePool();
  if (!pool.length) {
    pickState.current = cur;
    paintPick();
    toast('모두 뽑았어요 — 제외 초기화를 눌러 주세요');
    return;
  }
  pickOne(true);
}

function pickResetExcluded() {
  pickState.pickedOne.clear();
  paintPick();
}

function groupLayout(n) {
  const cols = n <= 4 ? n : 3;
  const rows = Math.ceil(n / cols);
  return { cols, rows };
}

/* 모둠 수 — 스테퍼(모둠 수 − 4 ＋ · 2~8모둠). 바꾸면 섞기 전까지 다시 ‘?’ 상태 */
function setGroupCount(n) {
  const next = clamp(Math.round(Number(n) || 4), 2, 8);
  if (next === pickState.groupCount) { paintPick(); return pickState.groupCount; }
  pickState.groupCount = next;
  pickState.groups = null;
  paintPick();
  return next;
}

/* 🏁 순서 정하기 — 🏃 우당탕탕 달리기 (race.html iframe 내장) — 왼쪽 세로 메뉴바를 그대로 두고 도구 화면으로 연다 */
const UDANG_SRC = 'race.html?v=231';
let udangLoaded = false;
function udangFrame() { return $('#udangFrame'); }
function udangApi() {
  const f = udangFrame();
  try { return f && f.contentWindow && f.contentWindow.ClassRace ? f.contentWindow.ClassRace : null; } catch (e) { return null; }
}
/* 우당탕탕 달리기 참가 명단 ← class-tv 학생 명단(오늘 결석 제외). 번호·성별만 넘긴다(이름은 넘기지 않는다) */
function udangRosterList() {
  return pickPool().slice().sort((a, b) => a.no - b.no).map(s => ({ number: s.no, gender: s.gender === 'm' ? 'M' : s.gender === 'f' ? 'F' : null }));
}
function pushRosterToUdang() {
  const f = udangFrame(); if (!f || !f.contentWindow) return false;
  try { f.contentWindow.postMessage({ type: 'CLASSTOOLS_ROSTER', students: udangRosterList() }, location.origin); return true; } catch (e) { return false; }
}
function ensureUdangLoaded() {
  const f = udangFrame(); if (!f) return null;
  if (!udangLoaded) {
    f.addEventListener('load', () => { pushRosterToUdang(); });
    f.src = UDANG_SRC;
    udangLoaded = true;
  }
  return f;
}
function syncRace42Roster() { pushRosterToUdang(); }
function openRace42() {
  if (!ensureUdangLoaded()) return false;
  showScreen('race42', { manual: true });
  return true;
}
function closeRace42() {
  if (current !== 'race42') return false;
  showScreen('pick', { manual: true, keepPick: true });
  return true;
}
function enterUdang() {
  ensureUdangLoaded();
  const p = $('#udRosterPop'); if (p) p.hidden = true;
  const api = udangApi(); if (api) { try { api.stopAll(); } catch (e) {} }   // 다시 열 때는 깨끗한 출발 대기 로비로
  pushRosterToUdang();
  setTimeout(pushRosterToUdang, 120);
  requestAnimationFrame(() => { pushRosterToUdang(); const a2 = udangApi(); if (a2) { try { a2.stopAll(); } catch (e) {} } pushRosterToUdang(); });
}
function leaveUdang() {
  const api = udangApi(); if (api) { try { api.stopAll(); } catch (e) {} }   // BGM·효과음·경기 즉시 정지
  const p = $('#udRosterPop'); if (p) p.hidden = true;
}
/* 출전 명단 임시 수정(오늘 결석 제외) 팝업 — 한 명 뽑기의 ‘오늘 결석’과 같은 명단을 쓴다 */
function updateUdRosterUI() {
  const list = $('#udRosterList'); if (!list) return;
  const all = (S.settings.students || []).slice().sort((a, b) => a.no - b.no);
  list.innerHTML = all.map(st => {
    const off = pickState.excluded.has(st.no);
    return `<button class="ud-chip${off ? ' off' : ''}" data-udno="${st.no}" aria-pressed="${off ? 'true' : 'false'}" title="${off ? '결석 제외됨 — 누르면 복원' : '누르면 오늘 결석으로 제외'}"><b>${st.no}</b>${esc(st.name)}<span class="mark">${off ? '결석' : '출석'}</span></button>`;
  }).join('') || '<div class="pk-empty">학생 목록이 비어 있어요</div>';
  const cnt = $('#udRosterCnt'); if (cnt) cnt.textContent = `출전 ${all.length - pickState.excluded.size}명 / 전체 ${all.length}명`;
}
function toggleUdRoster(show) {
  const p = $('#udRosterPop'); if (!p) return;
  p.hidden = show === undefined ? !p.hidden : !show;
  if (!p.hidden) updateUdRosterUI();
}
function onUdangMessage(e) {
  const f = udangFrame();
  if (!f || e.origin !== location.origin || e.source !== f.contentWindow) return;
  const d = e.data || {};
  if (d.type === 'CTV_RACE_BACK') closeRace42();
  else if (d.type === 'CTV_ROSTER_EDIT') toggleUdRoster(true);
}
function udangState() { const api = udangApi(); try { return api ? api.state() : null; } catch (e) { return null; } }
function udangCall(fn, arg) { const api = udangApi(); if (!api || typeof api[fn] !== 'function') return null; try { return api[fn](arg); } catch (e) { return null; } }
/* 🌴 정글 드롭 — 한 명 뽑기 → 순서 정하기 선택 팝업에서 연다 */
function openDrop() {
  if (!dropGame) return false;
  showScreen('drop', { manual: true });
  return true;
}
function syncDropRoster() {
  if (!dropGame) return;
  const pool = pickPool().slice().sort((a, b) => a.no - b.no);
  dropGame.setPool(pool.map(s => ({ no: s.no, name: s.name, gender: s.gender || '' })));
  dropGame.setBadge(pool.length);
}
function closeDrop() {
  if (current !== 'drop') return false;
  showScreen('pick', { manual: true, keepPick: true });
  return true;
}
function toggleOrderChooser(show) {
  const el = $('#pkOrderChooser');
  if (el) el.hidden = show === undefined ? !el.hidden : !show;
  if (show === true) { const g = $('#pkGroupChooser'); if (g) g.hidden = true; }
}
/* v2.3 — 모둠 뽑기 🏁 순서 정하기 선택 팝업 (동물 달리기 · 레이싱 · 룰렛) */
function toggleGroupChooser(show) {
  const el = $('#pkGroupChooser');
  if (el) el.hidden = show === undefined ? !el.hidden : !show;
  if (show === true) { const o = $('#pkOrderChooser'); if (o) o.hidden = true; }
}
const GROUP_CHOICE_THEME = { animals: 'animals', cars: 'cars', roulette: 'roulette' };

/* 🏁 순서 정하기 — 지금 모둠 배정 그대로 레이스·룰렛 화면으로 (theme: animals | cars | roulette) */
function openRaceFromPick(theme) {
  const st = pickPool();
  if (!st.length) { toast('오늘은 모두 결석 제외돼 있어요 — 결석 제외를 확인해 주세요'); return false; }
  if (!pickState.groups) pickState.groups = buildGroupsNow();
  if (!pickState.groups) return false;
  const th = typeof theme === 'string' && GROUP_CHOICE_THEME[theme] ? GROUP_CHOICE_THEME[theme] : '';
  showScreen('race', { manual: true });
  if (th && raceScreen) raceScreen.setTheme(th);   // enter()로 모둠·명단을 먼저 채운 뒤 테마 전환
  return true;
}

/* ───────── 성별 옵션 (랜덤 | 균형 유지 | 같은 성별) ───────── */
function genderOf(s) { return s && (s.gender === 'm' || s.gender === 'f') ? s.gender : ''; }
function genderMode() {
  const g = S.settings.pick && S.settings.pick.gender;
  return ['random', 'balanced', 'same'].includes(g) ? g : 'random';
}
function setGenderMode(g) {
  if (!['random', 'balanced', 'same'].includes(g)) return;
  patchSettings(s => { if (!s.pick) s.pick = { odd: 1 }; s.pick.gender = g; }, 'pick-gender');
  pickState.groups = null;                // 선택을 바꾸면 다시 ‘섞기’ 전까지 ‘?’
  pickState.pairs = null;
  paintPick();
}
function splitByGender(list) {
  const m = [], f = [], u = [];
  list.forEach(s => { const g = genderOf(s); if (g === 'm') m.push(s); else if (g === 'f') f.push(s); else u.push(s); });
  return { m, f, u };
}
/** 이미 들어간 인원이 가장 적은 모둠에 넣는다 (인원 균형) */
function dealToSmallest(groups, list) {
  shuffle(list).forEach(s => {
    let gi = 0;
    for (let i = 1; i < groups.length; i++) if (groups[i].length < groups[gi].length) gi = i;
    groups[gi].push(s);
  });
}

function paintGroupPlaceholder() {
  const n = clamp(pickState.groupCount, 2, 8);
  const { cols, rows } = groupLayout(n);
  const grid = $('#pkGroups');
  grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0,1fr))`;
  grid.style.gridTemplateRows = `repeat(${rows}, minmax(0,1fr))`;
  grid.dataset.cols = String(cols);
  grid.dataset.rows = String(rows);
  grid.innerHTML = Array.from({ length: n }, (_, i) => `
    <div class="pkg-card placeholder">
      <div class="pkg-head" style="background:${GROUP_COLORS[i % GROUP_COLORS.length]}">모둠 ${i + 1}</div>
      <div class="pkg-names pkg-q"><span>?</span></div>
    </div>`).join('');
}

/** 모둠 카드 이름이 넘치면 카드 안에 들어오게 글씨를 줄인다 */
function fitGroupNames() {
  const scr = $('#scr-pick');
  if (!scr || !scr.classList.contains('active')) return;
  scr.querySelectorAll('#pkGroups .pkg-names').forEach(el => {
    let fs = parseFloat(el.style.fontSize) || 40;
    let guard = 0;
    while (el.scrollHeight > el.clientHeight + 1 && fs > 16 && guard++ < 30) {
      fs -= 1;
      el.style.fontSize = fs + 'px';
    }
  });
}

/** 같은 성별 모둠 — 남자 모둠·여자 모둠 수를 골라 모둠 크기가 가장 고르게 (가능하면 n모둠을 모두 씀) */
function planSameGender(n, mc, fc) {
  let best = null;
  const gBmin = mc > 0 ? 1 : 0, gFmin = fc > 0 ? 1 : 0;
  for (let gB = gBmin; gB <= Math.min(n, mc); gB++) {
    for (let gF = gFmin; gF <= Math.min(n - gB, fc); gF++) {
      if (gB + gF < 1) continue;
      const sizes = [];
      for (let i = 0; i < gB; i++) sizes.push(Math.floor(mc / gB) + (i < mc % gB ? 1 : 0));
      for (let i = 0; i < gF; i++) sizes.push(Math.floor(fc / gF) + (i < fc % gF ? 1 : 0));
      const cost = sizes.reduce((a, x) => a + x * x, 0) + (n - gB - gF) * 1000;
      if (!best || cost < best.cost) best = { gB, gF, cost };
    }
  }
  return best ? [best.gB, best.gF] : [0, 0];
}
function buildGroupsNow() {
  const all = pickPool();
  if (!all.length) return null;
  const n = clamp(pickState.groupCount, 2, 8);
  const groups = Array.from({ length: n }, () => []);
  const mode = genderMode();
  const hasGender = all.some(s => genderOf(s));
  if (mode === 'random' || !hasGender) {
    shuffle(all).forEach((s, i) => groups[i % n].push(s));              // 기존과 같이 완전 랜덤
  } else {
    const { m, f, u } = splitByGender(all);
    if (mode === 'balanced') {
      // 남·여를 번갈아 가장 적은 모둠으로 → 모둠 인원·남녀 수가 고르게
      dealToSmallest(groups, m);
      dealToSmallest(groups, f);
      dealToSmallest(groups, u);
    } else {
      // 같은 성별끼리 모둠으로 (남자 모둠·여자 모둠 수를 골라 모둠 크기를 고르게)
      const [gB, gF] = planSameGender(n, m.length, f.length);
      const boyGroups = groups.slice(0, gB);
      const girlGroups = groups.slice(gB, gB + gF);
      shuffle(m).forEach((s, i) => { if (boyGroups.length) boyGroups[i % boyGroups.length].push(s); else groups[i % n].push(s); });
      shuffle(f).forEach((s, i) => { if (girlGroups.length) girlGroups[i % girlGroups.length].push(s); else groups[i % n].push(s); });
      dealToSmallest(groups, u);          // 성별이 없는 학생은 랜덤으로 빈자리에
    }
  }
  return groups;
}

function makeGroups() {
  const all = pickPool();
  if (!all.length) { toast(pickState.excluded.size ? '오늘은 모두 결석 제외돼 있어요 — 결석 제외를 확인해 주세요' : '학생 목록이 비어 있어요'); return; }
  const n = clamp(pickState.groupCount, 2, 8);
  const finalGroups = buildGroupsNow();
  if (!finalGroups) return;
  // v1.9 — 한 명 뽑기처럼 이름들이 촤르르륵 섞이는 애니메이션 뒤에 결과를 보여 준다
  if (pickState.noAnim) { pickState.groups = finalGroups; paintPick(); return; }
  pickState.busy = true;
  pickState.groups = null;
  pickState.tab = 'group';
  paintPick();
  shuffleTagShow('모둠을 섞고 있어요…');
  const grid = $('#pkGroups');
  const { cols, rows } = groupLayout(n);
  const t0 = performance.now();
  const DUR = 560;
  const step = () => {
    const t = performance.now() - t0;
    const tmp = Array.from({ length: n }, () => []);
    shuffle(all).forEach((x, i) => tmp[i % n].push(x));
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0,1fr))`;
    grid.style.gridTemplateRows = `repeat(${rows}, minmax(0,1fr))`;
    grid.dataset.cols = String(cols);
    grid.dataset.rows = String(rows);
    grid.innerHTML = tmp.map((g, i) => `
      <div class="pkg-card shuffling">
        <div class="pkg-head" style="background:${GROUP_COLORS[i % GROUP_COLORS.length]}">모둠 ${i + 1}</div>
        <div class="pkg-names" style="font-size:${rows >= 3 ? 30 : 36}px">${g.map(x => `<span>${esc(x.name)}</span>`).join('')}</div>
      </div>`).join('');
    if (t < DUR) { setTimeout(step, 55 + Math.floor(t / 110)); return; }
    pickState.busy = false;
    pickState.groups = finalGroups;
    shuffleTagHide();
    paintPick();
    fitGroupNames();
  };
  step();
}

function shuffleTagShow(txt) {
  const el = $('#pkShuffleTag');
  if (!el) return;
  el.hidden = false;
  el.innerHTML = `<span class="em">🎲</span>${esc(txt)}`;
}
function shuffleTagHide() {
  const el = $('#pkShuffleTag');
  if (el) el.hidden = true;
}

function renderGroups() {
  const groups = pickState.groups || [];
  const n = groups.length;
  const { cols, rows } = groupLayout(n);
  const maxN = Math.max(...groups.map(g => g.length), 1);
  const baseFs = maxN <= 3 ? 54 : maxN <= 4 ? 50 : maxN <= 5 ? 46 : maxN <= 6 ? 42 : maxN <= 7 ? 38 : maxN <= 9 ? 33 : 28;
  const fs = rows >= 3 ? Math.min(baseFs, maxN <= 3 ? 40 : maxN <= 4 ? 36 : 32) : (rows === 2 ? Math.min(baseFs, 48) : baseFs);
  const grid = $('#pkGroups');
  grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0,1fr))`;
  grid.style.gridTemplateRows = `repeat(${rows}, minmax(0,1fr))`;
  grid.dataset.cols = String(cols);
  grid.dataset.rows = String(rows);
  grid.innerHTML = groups.map((g, i) => `
    <div class="pkg-card">
      <div class="pkg-head" style="background:${GROUP_COLORS[i % GROUP_COLORS.length]}">모둠 ${i + 1}</div>
      <div class="pkg-names" style="font-size:${fs}px">${g.map(s => `<span>${esc(s.name)}</span>`).join('')}</div>
    </div>`).join('');
  fitGroupNames();
}

function oddPairMode() { return Number(S.settings.pick && S.settings.pick.odd) === 3 ? 3 : 1; }
/** 학생 수 → 짝 묶음 크기들 (홀수면 1인 짝 또는 3인 짝) */
function pairSizes(n) {
  if (!(n > 0)) return [];
  if (n === 1) return [1];
  if (n % 2 === 0) return Array(n / 2).fill(2);
  if (oddPairMode() === 3 && n >= 3) return [...Array((n - 3) / 2).fill(2), 3];
  return [...Array((n - 1) / 2).fill(2), 1];
}

function pairGridParams(n) {
  const fs = n <= 6 ? 46 : n <= 8 ? 42 : 36;
  const ch = n <= 5 ? 96 : n <= 7 ? 84 : 74;
  return { fs, ch };
}

function paintPairPlaceholder() {
  const st = pickPool();
  const el = $('#pkPairs');
  if (!st.length) { el.innerHTML = '<div class="pk-empty">학생 목록이 비어 있어요</div>'; return; }
  const sizes = pairSizes(st.length);
  const n = Math.max(1, sizes.length);
  const { fs, ch } = pairGridParams(n);
  el.style.gridTemplateRows = `repeat(${Math.ceil(n / 2)}, ${ch}px)`;
  el.innerHTML = sizes.map(sz => {
    const inner = Array.from({ length: sz }, () => '<span class="qmark">?</span>').join('<span class="x">•</span>');
    return `<div class="pkp-card placeholder${sz === 3 ? ' triple' : ''}" style="font-size:${fs}px;height:${ch - 4}px">${inner}</div>`;
  }).join('');
}

function makePairs() {
  const all = pickPool();
  if (!all.length) { toast(pickState.excluded.size ? '오늘은 모두 결석 제외돼 있어요 — 결석 제외를 확인해 주세요' : '학생 목록이 비어 있어요'); return; }
  const sizes = pairSizes(all.length);
  const pairs = sizes.map(() => []);
  const mode = genderMode();
  const hasGender = all.some(s => genderOf(s));
  if (mode === 'random' || !hasGender) {
    const st = shuffle(all);
    let i = 0;
    sizes.forEach((sz, pi) => { pairs[pi] = st.slice(i, i + sz); i += sz; });
  } else {
    const { m, f, u } = splitByGender(all);
    if (mode === 'balanced') {
      // 가장 적은 쪽을 번갈아 채워 짝마다 남·여를 섞는다
      const B = shuffle(m), F = shuffle(f), U = shuffle(u);
      const bi = { i: 0 }, fi = { i: 0 }, ui = { i: 0 };
      const take = (pool, idx) => (idx.i < pool.length ? pool[idx.i++] : null);
      const maxCap = Math.max(0, ...sizes);
      for (let r = 0; r < maxCap; r++) {
        pairs.forEach((p, pi) => {
          if (r >= sizes[pi]) return;
          const prefB = ((pi + r) % 2 === 0);
          const pick = prefB
            ? (take(B, bi) || take(F, fi) || take(U, ui))
            : (take(F, fi) || take(B, bi) || take(U, ui));
          if (pick) p.push(pick);
        });
      }
      [...B.slice(bi.i), ...F.slice(fi.i), ...U.slice(ui.i)].forEach(s => {
        let pi = 0;
        for (let i = 1; i < pairs.length; i++) if (pairs[i].length < pairs[pi].length) pi = i;
        pairs[pi].push(s);
      });
    } else {
      // 같은 성별끼리: 남자들 → 여자들 → 성별 없는 친구들 순서로 채운다 (인원이 홀수면 경계 한 짝만 섞임)
      const seq = [...shuffle(m), ...shuffle(f), ...shuffle(u)];
      let i = 0;
      sizes.forEach((sz, pi) => { pairs[pi] = seq.slice(i, i + sz); i += sz; });
    }
  }
  // v1.9 — 짝도 이름이 촤르르륵 섞이는 애니메이션 뒤에 보여 준다
  const finalPairs = pairs;
  if (pickState.noAnim) { pickState.pairs = finalPairs; paintPick(); return; }
  pickState.busy = true;
  pickState.pairs = null;
  pickState.tab = 'pair';
  paintPick();
  shuffleTagShow('짝을 섞고 있어요…');
  const el = $('#pkPairs');
  const n = sizes.length;
  const { fs, ch } = pairGridParams(n);
  const t0 = performance.now();
  const DUR = 560;
  const step = () => {
    const t = performance.now() - t0;
    const st = shuffle(all);
    const tmp = []; let idx = 0;
    sizes.forEach(sz => { tmp.push(st.slice(idx, idx + sz)); idx += sz; });
    el.style.gridTemplateRows = `repeat(${Math.ceil(n / 2)}, ${ch}px)`;
    el.innerHTML = tmp.map(pr => {
      if (pr.length >= 2) {
        const sep = '<span class="x">•</span>';
        return `<div class="pkp-card shuffling${pr.length === 3 ? ' triple' : ''}" style="font-size:${fs}px;height:${ch - 4}px">${pr.map(x => `<span class="no">${x.no}</span>${esc(x.name)}`).join(sep)}</div>`;
      }
      return `<div class="pkp-card solo shuffling" style="font-size:${fs}px;height:${ch - 4}px"><span class="no">${pr[0].no}</span>${esc(pr[0].name)}<span class="x">혼자</span></div>`;
    }).join('');
    if (t < DUR) { setTimeout(step, 55 + Math.floor(t / 110)); return; }
    pickState.busy = false;
    pickState.pairs = finalPairs;
    shuffleTagHide();
    paintPick();
  };
  step();
}

function renderPairs() {
  const pairs = pickState.pairs || [];
  const el = $('#pkPairs');
  const n = pairs.length;
  const { fs, ch } = pairGridParams(n);
  el.style.gridTemplateRows = `repeat(${Math.ceil(n / 2)}, ${ch}px)`;
  if (!n) { el.innerHTML = '<div class="pk-empty">학생 목록이 비어 있어요</div>'; return; }
  el.innerHTML = pairs.map(p => {
    if (p.length >= 2) {
      let f = fs;
      if (p.length === 3) {
        const L = p.reduce((a, s) => a + Array.from(String(s.name)).length, 0);
        f = clamp(Math.floor(455 / (L + 0.8)), 20, fs);
      }
      const sep = '<span class="x">•</span>';
      return `<div class="pkp-card${p.length === 3 ? ' triple' : ''}" style="font-size:${f}px;height:${ch - 4}px">${p.map(s => `<span class="no">${s.no}</span>${esc(s.name)}`).join(sep)}</div>`;
    }
    return `<div class="pkp-card solo" style="font-size:${fs}px;height:${ch - 4}px"><span class="no">${p[0].no}</span>${esc(p[0].name)}<span class="x">혼자</span></div>`;
  }).join('');
}

/* ══════════════ 11. 하교 시간 ══════════════ */
/** 내일 챙기기 — 직접 적은 과목이 있으면 그것, 비어 있으면 내일 전체 과목 */
function tomorrowInfo(now) {
  const s = S.settings.schedule;
  const explicit = String(s.tomorrowSubject == null ? '' : s.tomorrowSubject).trim();
  if (explicit) return { kind: 'one', text: `내일 ‘${explicit}’ 챙기기` };
  for (let d = 1; d <= 8; d++) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    const key = dayKeyOf(dt);
    if (!key) continue;
    const list = (s.timetable[key] || []).map(x => String(x == null ? '' : x).trim()).filter(Boolean);
    if (list.length) return { kind: 'all', text: `내일: ${list.join(' · ')}` };
  }
  return { kind: 'none', text: '내일 준비물 챙기기' };
}

let noticeCanvas = null;
function fitTomorrowFont(el, text, maxW = 1120, base = 45, min = 24) {
  let fs = base;
  try {
    if (!noticeCanvas) noticeCanvas = document.createElement('canvas').getContext('2d');
    while (fs > min) {
      noticeCanvas.font = `${fs}px Mapo, sans-serif`;
      if (noticeCanvas.measureText(text).width <= maxW) break;
      fs -= 2;
    }
  } catch (e) { /* 무시 */ }
  el.style.fontSize = fs + 'px';
  return fs;
}

function dismissalZonesFor(now) {
  const key = dayKeyOf(now) || 'mon';
  const week = S.settings.weekZones || {};
  if (Array.isArray(week[key])) return week[key];
  return S.settings.zones || [];
}

function renderDismissal() {
  const now = new Date();
  const info = tomorrowInfo(now);
  const diEl = $('#diTomorrow');
  diEl.textContent = info.text;
  diEl.style.fontSize = '';
  const scr = $('#scr-dismissal');
  scr.classList.toggle('big-notice', info.kind !== 'none');
  scr.classList.toggle('all-subj', info.kind === 'all');
  if (info.kind === 'all') fitTomorrowFont(diEl, info.text);
  const showPlaces = S.settings.dismissal.showPlaces !== false;
  scr.classList.toggle('places-off', !showPlaces);
  const zones = dismissalZonesFor(now);
  $('#diGrid').innerHTML = ZONE_SLOTS.map((slot, i) => {
    const z = zones[i] || { name: slot.name, emoji: slot.emoji, members: [] };
    const members = z.members || [];
    const n = members.length;
    const fs = n <= 4 ? 45 : n <= 7 ? 40 : n <= 10 ? 34 : n <= 14 ? 29 : n <= 18 ? 26 : 22;
    const tags = [];
    members.forEach(m => (m.tags || []).forEach(t => { if (!tags.includes(t)) tags.push(t); }));
    return `
      <div class="di-card ${slot.cls}">
        <div class="di-chead">
          <div class="di-zone"><span class="em">${esc(z.emoji || slot.emoji)}</span>${esc(z.name || slot.name)}</div>
          <div class="di-count">${n}명</div>
        </div>
        <div class="di-names" data-n="${n}" style="font-size:${fs}px">${n
          ? members.map(m => `<span class="di-name">${esc(m.name)}</span>`).join('')
          : '<span class="di-empty">없어요</span>'}</div>
        ${tags.length ? `<div class="di-tags">${tags.map(t => `<span class="di-tag">${esc(t)}</span>`).join('')}</div>` : ''}
      </div>`;
  }).join('');
  $('#diChecks').innerHTML = (S.settings.dismissal.checks || []).slice(0, 3).map((t, i) => `
    <div class="di-chk"><div class="n" style="background:${CHECK_COLORS[i % 3]}">${i + 1}</div><div class="t">${esc(t)}</div></div>`).join('');
  fitDismissalNames();
}

/** 하교 카드가 줄어든 만큼 이름 글씨를 줄여 잘림이 없게 한다 */
function fitDismissalNames() {
  const scr = $('#scr-dismissal');
  if (!scr || !scr.classList.contains('active')) return;
  scr.querySelectorAll('.di-names').forEach(el => {
    let fs = parseFloat(el.style.fontSize) || 34;
    let guard = 0;
    while (el.scrollHeight > el.clientHeight + 1 && fs > 16 && guard++ < 30) {
      fs -= 2;
      el.style.fontSize = fs + 'px';
    }
  });
}

/* ══════════════ 12. 집중 신호등 ══════════════ */
function renderSignal() {
  const sg = S.settings.signal;
  const lv = sg.level || 'y';
  $$('.scr-signal .bay').forEach(b => b.classList.toggle('on', b.dataset.lv === lv));
    $('#sgLabG').textContent = sg.labels[0] || '자유롭게';
  $('#sgLabY').textContent = sg.labels[1] || '속닥속닥';
  $('#sgLabR').textContent = sg.labels[2] || '조용히!';
  const idx = lv === 'r' ? 2 : lv === 'y' ? 1 : 0;
  $('#sgMsg').innerHTML = highlightBrackets(sg.msgs[idx] || '');
}
function setSignal(lv) {
  if (!['g', 'y', 'r'].includes(lv)) return;
  unlockAudio();
  signalSound(lv);                       // 색을 바꿀 때마다 · 켜진 불을 다시 눌러도 같은 소리
  patchSettings(s => { s.signal.level = lv; }, 'signal');
  renderSignal();
}

/* ══════════════ 13. 한 줄 공지 ══════════════ */
function noticeFont(len) {
  if (len <= 8) return 117;
  if (len <= 12) return 101;
  if (len <= 18) return 83;
  if (len <= 26) return 65;
  if (len <= 40) return 50;
  return 40;
}
function renderNotice() {
  const el = $('#noText');
  const t = String(S.settings.notice || '').trim();
  el.contentEditable = 'false';
  el.classList.remove('editing', 'empty');
  el.textContent = t || '여기에 공지를 쓰세요';
  if (!t) el.classList.add('empty');
  el.style.fontSize = noticeFont(Array.from(t || '여기에 공지를 쓰세요').length) + 'px';
  $('#noEdit').classList.remove('on');
}
function startNoticeEdit() {
  const el = $('#noText');
  if (el.contentEditable === 'true') { el.blur(); return; }
  const t = String(S.settings.notice || '');
  el.textContent = t;
  el.contentEditable = 'true';
  el.classList.add('editing');
  el.classList.remove('empty');
  el.style.fontSize = noticeFont(Array.from(t || ' ').length) + 'px';
  $('#noEdit').classList.add('on');
  el.focus();
  // 커서를 끝으로
  try {
    const r = document.createRange();
    r.selectNodeContents(el); r.collapse(false);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  } catch (e) { /* 무시 */ }
  el.oninput = () => {
    el.style.fontSize = noticeFont(Array.from(el.innerText || ' ').length) + 'px';
  };
  el.onblur = commitNoticeEdit;
}
function commitNoticeEdit() {
  const el = $('#noText');
  if (!el || el.contentEditable !== 'true') return;
  const text = (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  el.contentEditable = 'false';
  el.classList.remove('editing');
  el.onblur = null;
  $('#noEdit').classList.remove('on');
  patchSettings(s => { s.notice = text; }, 'notice');
  renderNotice();
}

/* ══════════════ 14. 날씨 · 급식 ══════════════ */
function paintWeatherEls(st) {
  paintWeather($('#weatherGlobal'), st);
}
onWeather(paintWeatherEls);
async function updateWeather(force = false) { await refreshWeather(S.settings, force); paintWeatherEls(weatherState()); }

/* ══════════════ 14-b. 바탕 테마 (기본 / 계절 자동) ══════════════ */
function currentSeason(d = new Date()) {
  const f = S.settings.theme && S.settings.theme.force;
  if (f && SEASONS.includes(f)) return f;
  return seasonOfMonth(d.getMonth());
}
function applyTheme() {
  const th = S.settings.theme || {};
  const mode = THEME_MODES.includes(th.mode) ? th.mode : 'basic';
  const season = mode === 'season';
  const mood = isMoodTheme(mode);
  document.body.classList.toggle('theme-season', season);
  document.body.classList.toggle('theme-solid', mood);
  document.body.dataset.season = season ? currentSeason() : '';
  document.body.dataset.theme = season ? currentSeason() : (mood ? mode : 'basic');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const cs = getComputedStyle(document.body).getPropertyValue('--bg').trim();
    if (cs) meta.setAttribute('content', cs);
  }
}
/* 기분에 따라 테마 고르기 — 'basic' | 'season' | butter | mint | lavender | cloud | oatmeal */
function setThemeMode(mode, force) {
  if (!THEME_MODES.includes(mode)) return false;
  patchSettings(s => {
    s.theme.mode = mode;
    if (force !== undefined) s.theme.force = SEASONS.includes(force) ? force : '';
  }, 'theme');
  applyTheme();
  return true;
}

/* ══════════════ 14-c. 🕰 시계 도구 ══════════════ */
function clockFaceInit() {
  const svg = $('#ckFace');
  if (!svg || clockBuilt) return;
  let ticks = '', nums = '';
  for (let i = 0; i < 60; i++) {
    const a = (i * 6 - 90) * Math.PI / 180;
    const major = i % 5 === 0;
    const r1 = major ? 250 : 257, r2 = major ? 222 : 242;
    const x1 = 300 + r1 * Math.cos(a), y1 = 300 + r1 * Math.sin(a);
    const x2 = 300 + r2 * Math.cos(a), y2 = 300 + r2 * Math.sin(a);
    ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${major ? '#5E90BF' : '#B4D0E7'}" stroke-width="${major ? 10 : 4}" stroke-linecap="round"/>`;
  }
  for (let n = 1; n <= 12; n++) {
    const a = (n * 30 - 90) * Math.PI / 180;
    const x = 300 + 184 * Math.cos(a), y = 300 + 184 * Math.sin(a) + 22;
    nums += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" class="ck-num">${n}</text>`;
  }
  svg.innerHTML = `
    <defs><radialGradient id="ckFaceG" cx="38%" cy="32%" r="80%"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#F2F8FF"/></radialGradient></defs>
    <circle cx="300" cy="300" r="292" fill="#FFFFFF" stroke="#CFE4F8" stroke-width="6"/>
    <circle cx="300" cy="300" r="272" fill="url(#ckFaceG)" stroke="#E1EFFC" stroke-width="4"/>
    ${ticks}${nums}
    <g id="ckHourG"><line x1="300" y1="326" x2="300" y2="178" stroke="#1E3552" stroke-width="22" stroke-linecap="round"/></g>
    <g id="ckMinG"><line x1="300" y1="338" x2="300" y2="112" stroke="#2E6EAA" stroke-width="14" stroke-linecap="round"/></g>
    <g id="ckSecG"><line x1="300" y1="352" x2="300" y2="82" stroke="#F0607F" stroke-width="5" stroke-linecap="round"/><circle cx="300" cy="352" r="11" fill="#F0607F"/></g>
    <circle cx="300" cy="300" r="15" fill="#1E3552"/><circle cx="300" cy="300" r="6" fill="#FFFFFF"/>
  `;
  clockBuilt = true;
}

function paintClock() {
  const now = new Date();
  const ms = now.getMilliseconds();
  const s = now.getSeconds() + ms / 1000;
  const m = now.getMinutes() + s / 60;
  const h = (now.getHours() % 12) + m / 60;
  const hG = document.getElementById('ckHourG');
  const mG = document.getElementById('ckMinG');
  const sG = document.getElementById('ckSecG');
  if (hG) hG.setAttribute('transform', `rotate(${(h * 30).toFixed(2)} 300 300)`);
  if (mG) mG.setAttribute('transform', `rotate(${(m * 6).toFixed(2)} 300 300)`);
  if (sG) sG.setAttribute('transform', `rotate(${(s * 6).toFixed(2)} 300 300)`);
  const tf = timeFmt();
  const date = koDateFull(now);
  const subEl = $('#ckAnalogSub');
  if (subEl && subEl.textContent !== date) subEl.textContent = date;   // 아날로그 아래는 날짜만
  const merEl = $('#ckMer');
  const mer = now.getHours() < 12 ? '오전' : '오후';
  if (merEl) {
    merEl.hidden = tf !== '12';
    if (merEl.textContent !== mer) merEl.textContent = mer;
  }
  const hms = fmtHMS(now, tf);
  /* v2.3 — 시·분·초를 각각 나눈 조각으로 갱신 (초는 강조 배지, 콜론은 부드럽게 깜빡임) */
  const hh = pad2(tf === '12' ? (now.getHours() % 12 || 12) : now.getHours());
  const mm = pad2(now.getMinutes()), ss = pad2(now.getSeconds());
  const hEl = $('#ckHh'), mEl = $('#ckMm'), sEl = $('#ckSs');
  if (hEl && mEl && sEl) {
    if (hEl.textContent !== hh) hEl.textContent = hh;
    if (mEl.textContent !== mm) mEl.textContent = mm;
    if (sEl.textContent !== ss) sEl.textContent = ss;
  } else {
    const hmsEl = $('#ckHms');
    if (hmsEl && hmsEl.textContent !== hms) hmsEl.textContent = hms;
  }
  const dateEl = $('#ckDate');
  if (dateEl && dateEl.textContent !== date) {
    /* v2.3 — 디지털 시계도 아날로그처럼 날짜·요일을 크고 선명하게 (요일은 강조 배지) */
    const sp = date.lastIndexOf(' ');
    const md = sp > 0 ? date.slice(0, sp) : date;
    const wd = sp > 0 ? date.slice(sp + 1) : '';
    dateEl.innerHTML = `<span class="ck-md" id="ckMd">${md}</span>${wd ? ` <span class="ck-wd" id="ckWd">${wd}</span>` : ''}`;
  }
  const ckScr = $('#scr-clock');
  if (ckScr) ckScr.classList.toggle('h12', tf === '12');
}

function enterClock() {
  const mode = S.settings.clock && S.settings.clock.mode === 'digital' ? 'digital' : 'analog';
  $$('#ckTabs .ck-tab').forEach(b => b.classList.toggle('on', b.dataset.ckmode === mode));
  $$('.scr-clock .ck-panel').forEach(p => { p.hidden = p.dataset.ckpanel !== mode; });
  clockFaceInit();
  paintClock();
}
function setClockMode(mode) {
  if (!['analog', 'digital'].includes(mode)) return;
  patchSettings(s => { s.clock.mode = mode; }, 'clock-mode');
  enterClock();
}

/* ══════════════ 14-d. ✅ 체크 (제목 · 기한 · 학생 원터치 체크리스트) ══════════════ */
const CHECKLIST_KEY = 'class-tv:checklist';
let checklist = { activeId: '', filter: 'all', items: [] };

function defaultGroupNames(count) {
  return Array.from({ length: count }, (_, i) => `${i + 1}모둠`);
}
function newGroupState(count = 4) {
  const n = clamp(Math.round(Number(count) || 4), 2, 12);
  return { count: n, names: defaultGroupNames(n), done: [] };
}
function normalizeGroups(g) {
  const c = clamp(Math.round(Number(g && g.count) || 4), 2, 12);
  const src = g && Array.isArray(g.names) ? g.names : [];
  const names = Array.from({ length: c }, (_, i) => {
    const v = String(src[i] == null ? '' : src[i]).slice(0, 12).trim();
    return v || `${i + 1}모둠`;
  });
  const done = Array.from(new Set((g && Array.isArray(g.done) ? g.done : []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < c)));
  return { count: c, names, done };
}
function groupInfo(it) {
  it.groups = normalizeGroups(it.groups);
  return it.groups;
}
function checkItemMode(it) { return it.mode === 'group' ? 'group' : 'student'; }
function newCheckItem(title = '') {
  return { id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), title, due: '', done: [], mode: 'student', groups: newGroupState(4), createdAt: Date.now() };
}
function validDueStr(v) {
  const s = String(v == null ? '' : v).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}
function fmtDueKo(due) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(due || ''));
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (isNaN(d.getTime())) return '';
  return `~ ${d.getMonth() + 1}/${d.getDate()}(${['일', '월', '화', '수', '목', '금', '토'][d.getDay()]})`;
}
function loadChecklist() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(CHECKLIST_KEY) || 'null'); } catch (e) { o = null; }
  const items = [];
  if (o && Array.isArray(o.items)) {
    o.items.forEach((it, i) => {
      if (!it || typeof it !== 'object') return;
      items.push({
        id: String(it.id || ('c' + i + Date.now().toString(36))),
        title: String(it.title == null ? '' : it.title).slice(0, 40),
        due: validDueStr(it.due),
        done: Array.isArray(it.done) ? Array.from(new Set(it.done.map(Number).filter(n => Number.isFinite(n)))) : [],
        mode: it.mode === 'group' ? 'group' : 'student',
        groups: normalizeGroups(it.groups),
        createdAt: Number(it.createdAt) || 0,
      });
    });
  }
  if (!items.length) items.push(newCheckItem(''));
  const ids = new Set(items.map(it => it.id));
  checklist = {
    activeId: o && ids.has(o.activeId) ? o.activeId : items[0].id,
    filter: o && ['all', 'todo', 'done'].includes(o.filter) ? o.filter : 'all',
    items,
  };
  return checklist;
}
function saveChecklist() {
  try { localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checklist)); } catch (e) { /* 무시 */ }
}
function activeCheckItem() {
  if (!checklist.items.length) checklist.items.push(newCheckItem(''));
  let it = checklist.items.find(x => x.id === checklist.activeId);
  if (!it) { it = checklist.items[0]; checklist.activeId = it.id; }
  return it;
}
function updateCheckTabs() {
  const it = activeCheckItem();
  const cur = document.querySelector('#cklTabs .ckl-tab.on .ckl-tabmain');
  if (cur) cur.textContent = it.title.trim() || '새 체크';
}
function updateCheckDueText() {
  const it = activeCheckItem();
  const el = $('#cklDueText');
  if (el) el.textContent = fmtDueKo(it.due) || '기한 없음';
}

/** 보여 줄 학생 목록(필터 적용) */
function checklistStudents() {
  const it = activeCheckItem();
  const st = (S.settings.students || []).slice();
  const doneSet = new Set(it.done);
  if (checklist.filter === 'todo') return st.filter(s => !doneSet.has(s.no));
  if (checklist.filter === 'done') return st.filter(s => doneSet.has(s.no));
  return st;
}
function checkColsFor(n) {
  if (n <= 20) return 5;
  if (n <= 30) return 6;
  if (n <= 42) return 7;
  if (n <= 56) return 8;
  return 10;
}
function groupColsFor(n) {
  if (n <= 3) return Math.max(1, n);
  if (n === 4) return 2;                      // v2.1: 4모둠은 2×2
  if (n <= 6) return 3;
  if (n <= 8) return 4;
  if (n <= 10) return 5;
  return 6;
}
function renderChecklist() {
  const scr = $('#scr-checklist');
  if (!scr) return;
  const it = activeCheckItem();
  const mode = checkItemMode(it);
  const g = groupInfo(it);
  // 모드 전환 · 모둠 수 스테퍼
  $$('#cklModeSeg .ckl-modebtn').forEach(b => b.classList.toggle('on', b.dataset.cklmode === mode));
  const gcWrap = $('#cklGroupCount');
  if (gcWrap) {
    gcWrap.hidden = mode !== 'group';
    const gn = $('#cklGroupNum'); if (gn) gn.textContent = String(g.count);
    const gm = $('#cklGroupMinus'), gp = $('#cklGroupPlus');
    if (gm) gm.disabled = g.count <= 2;
    if (gp) gp.disabled = g.count >= 12;
  }
  // 탭
  const tabs = $('#cklTabs');
  if (tabs) {
    tabs.innerHTML = checklist.items.map(x => `
      <div class="ckl-tab${x.id === it.id ? ' on' : ''}" data-cid="${esc(x.id)}">
        <button class="ckl-tabmain" data-cid-open="${esc(x.id)}">${esc(x.title.trim() || '새 체크')}</button>
        <button class="ckl-tabdel" data-cid-del="${esc(x.id)}" title="이 체크 삭제" aria-label="이 체크 삭제">✕</button>
      </div>`).join('') + '<button class="ckl-add" id="cklAdd">＋ 새 체크</button>';
  }
  const ti = $('#cklTitle');
  if (ti && ti.value !== it.title) ti.value = it.title;
  const du = $('#cklDue');
  if (du && du.value !== it.due) du.value = it.due;
  updateCheckDueText();
  $$('#cklFilters .ckl-fbtn').forEach(b => b.classList.toggle('on', b.dataset.cklfilter === checklist.filter));
  const clearBtn = $('#cklClear');
  const clearDoneBtn = $('#cklClearDone');
  if (clearDoneBtn) clearDoneBtn.disabled = checklistCompletedCount() === 0;
  // 그리드
  const grid = $('#cklGrid');
  if (!grid) return;
  const GW = 1360, GH = 530, gap = 12;
  if (mode === 'group') {
    const doneSet = new Set(g.done);
    const allG = Array.from({ length: g.count }, (_, i) => ({ i, name: g.names[i], done: doneSet.has(i) }));
    const doneCount = g.done.length;
    const cnt = $('#cklCount');
    if (cnt) cnt.textContent = `${doneCount} / ${g.count}모둠`;
    if (clearBtn) clearBtn.disabled = doneCount === 0;
    const list = checklist.filter === 'todo' ? allG.filter(x => !x.done) : checklist.filter === 'done' ? allG.filter(x => x.done) : allG;
    const cols = groupColsFor(g.count);
    const rows = Math.max(1, Math.ceil(list.length / cols));
    const cw = (GW - gap * (cols - 1)) / cols;
    const chh = (GH - gap * (rows - 1)) / rows;
    const maxLen = Math.max(3, ...allG.map(x => Array.from(String(x.name)).length));
    const fs = Math.round(clamp(Math.min(chh * 0.30, (cw - 34) / (1.0 + maxLen * 1.02)), 22, 64) * 10) / 10;
    scr.dataset.mode = 'group';
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0,1fr))`;
    grid.style.gridTemplateRows = `repeat(${rows}, minmax(0,1fr))`;
    grid.style.gap = gap + 'px';
    grid.style.setProperty('--ckl-fs', fs + 'px');
    grid.dataset.cols = String(cols);
    grid.dataset.rows = String(rows);
    grid.dataset.mode = 'group';
    if (!list.length) {
      const msg = checklist.filter === 'done' ? '아직 체크한 모둠이 없어요' : '모든 모둠을 체크했어요! 🎉';
      grid.innerHTML = `<div class="ckl-empty">${msg}</div>`;
      return;
    }
    grid.innerHTML = list.map(x => `
      <div class="ckl-card ckl-gcard${x.done ? ' done' : ''}" data-cklg="${x.i}" role="button" tabindex="0" aria-pressed="${x.done ? 'true' : 'false'}">
        <span class="ckl-no">${x.i + 1}</span>
        <span class="ckl-namewrap"><input class="ckl-gname" data-cklgn="${x.i}" type="text" maxlength="12" value="${esc(x.name)}" aria-label="${x.i + 1}모둠 이름 (누르면 이름 고치기)"><span class="ckl-gedit" aria-hidden="true">✏️</span></span>
        <span class="ckl-mark" aria-hidden="true"><span class="ckl-emoji">✅</span></span>
      </div>`).join('');
    renderCheckReminders(true);
    return;
  }
  const all = S.settings.students || [];
  const doneSet = new Set(it.done);
  const doneCount = all.filter(s => doneSet.has(s.no)).length;
  const cnt = $('#cklCount');
  if (cnt) cnt.textContent = `${doneCount} / ${all.length}명`;
  if (clearBtn) clearBtn.disabled = doneCount === 0;
  const list = checklistStudents();
  const total = Math.max(all.length, 1);
  const cols = checkColsFor(total);
  const rows = Math.max(1, Math.ceil(list.length / cols));
  const cw = (GW - gap * (cols - 1)) / cols;
  const chh = (GH - gap * (rows - 1)) / rows;
  const maxLen = Math.max(2, ...list.map(s => Array.from(String(s.name)).length));
  const fs = Math.round(clamp(Math.min(chh * 0.42, (cw - 8) / (3.05 + maxLen * 1.03)), 16, 46) * 0.88 * 10) / 10;
  grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0,1fr))`;
  grid.style.gridTemplateRows = `repeat(${rows}, minmax(0,1fr))`;
  grid.style.gap = gap + 'px';
  grid.style.setProperty('--ckl-fs', fs + 'px');
  grid.dataset.cols = String(cols);
  grid.dataset.rows = String(rows);
  grid.dataset.mode = 'student';
  scr.dataset.mode = 'student';
  if (!all.length) { grid.innerHTML = '<div class="ckl-empty">학생 목록이 비어 있어요 — 설정 → 학생 · 하교에서 이름을 넣어 주세요</div>'; return; }
  if (!list.length) {
    const msg = checklist.filter === 'done' ? '아직 체크한 친구가 없어요' : '모두 체크했어요! 🎉';
    grid.innerHTML = `<div class="ckl-empty">${msg}</div>`;
    return;
  }
  grid.innerHTML = list.map(s => {
    const done = doneSet.has(s.no);
    return `<button class="ckl-card${done ? ' done' : ''}" data-cklno="${s.no}" aria-pressed="${done ? 'true' : 'false'}">
      <span class="ckl-no">${s.no}</span><span class="ckl-nm">${esc(s.name)}</span><span class="ckl-mark" aria-hidden="true"><span class="ckl-emoji">✅</span></span>
    </button>`;
  }).join('');
  renderCheckReminders(true);      // 체크가 바뀌면 하루 4화면 미완료 알림(이름 전체)도 바로 갱신
}
function toggleGroupCheck(idx) {
  const it = activeCheckItem();
  const g = groupInfo(it);
  const i = Number(idx);
  if (!Number.isInteger(i) || i < 0 || i >= g.count) return;
  const at = g.done.indexOf(i);
  if (at >= 0) g.done.splice(at, 1); else g.done.push(i);
  g.done.sort((a, b) => a - b);
  saveChecklist();
  renderChecklist();
}
function setCheckMode(mode) {
  if (!['student', 'group'].includes(mode)) return;
  const it = activeCheckItem();
  it.mode = mode;
  groupInfo(it);
  saveChecklist();
  renderChecklist();
}
function setCheckGroupCount(n) {
  const it = activeCheckItem();
  const g = groupInfo(it);
  const next = clamp(Math.round(Number(n) || 4), 2, 12);
  if (next === g.count) return;
  if (next > g.count) {
    for (let i = g.count; i < next; i++) g.names.push(`${i + 1}모둠`);
  } else {
    g.names = g.names.slice(0, next);
    g.done = g.done.filter(i => i < next);
  }
  g.count = next;
  it.groups = normalizeGroups(g);
  saveChecklist();
  renderChecklist();
}
function renameCheckGroup(idx, value) {
  const it = activeCheckItem();
  const g = groupInfo(it);
  const i = Number(idx);
  if (!Number.isInteger(i) || i < 0 || i >= g.count) return;
  const v = String(value == null ? '' : value).slice(0, 12);
  g.names[i] = v.trim() ? v : `${i + 1}모둠`;
  saveChecklist();
  // 이름을 고치는 중에는 다시 그리지 않는다 (포커스 유지)
  renderCheckReminders(true);
}
function toggleCheck(no) {
  const it = activeCheckItem();
  const i = it.done.indexOf(no);
  if (i >= 0) it.done.splice(i, 1); else it.done.push(no);
  saveChecklist();
  renderChecklist();
}
function clearCheckDone() {
  const it = activeCheckItem();
  if (checkItemMode(it) === 'group') it.groups.done = [];
  else it.done = [];
  saveChecklist();
  renderChecklist();
}
function selectCheck(id) {
  if (!checklist.items.some(x => x.id === id)) return;
  checklist.activeId = id;
  saveChecklist();
  renderChecklist();
}
function addCheck() {
  const it = newCheckItem('');
  checklist.items.push(it);
  checklist.activeId = it.id;
  checklist.filter = 'all';
  saveChecklist();
  renderChecklist();
  const ti = $('#cklTitle');
  if (ti) { ti.focus(); ti.select(); }
}
function removeCheck(id) {
  const i = checklist.items.findIndex(x => x.id === id);
  if (i < 0) return;
  checklist.items.splice(i, 1);
  if (!checklist.items.length) checklist.items.push(newCheckItem(''));
  if (!checklist.items.some(x => x.id === checklist.activeId)) checklist.activeId = checklist.items[Math.max(0, Math.min(i, checklist.items.length - 1))].id;
  saveChecklist();
  renderChecklist();
}
function setCheckFilter(f) {
  if (!['all', 'todo', 'done'].includes(f)) return;
  checklist.filter = f;
  saveChecklist();
  renderChecklist();
}
/** 모든 학생이 체크 완료한 체크리스트 항목 수 */
function isCheckItemComplete(it) {
  if (checkItemMode(it) === 'group') {
    const g = groupInfo(it);
    return g.count > 0 && g.done.length >= g.count;
  }
  const all = S.settings.students || [];
  if (!all.length) return false;
  const set = new Set(it.done);
  return all.every(s => set.has(s.no));
}
function checklistCompletedCount() {
  return checklist.items.filter(isCheckItemComplete).length;
}
/** 완료 항목 지우기 — 모든 학생이 체크한 항목만 한꺼번에 삭제, 미체크가 남은 항목은 유지 */
function clearCompletedChecks() {
  const before = checklist.items.length;
  const remain = checklist.items.filter(it => !isCheckItemComplete(it));
  if (remain.length === before) return false;      // 완료 항목 없음 → 조용히 그대로
  checklist.items = remain.length ? remain : [newCheckItem('')];
  if (!checklist.items.some(x => x.id === checklist.activeId)) checklist.activeId = checklist.items[0].id;
  saveChecklist();
  renderChecklist();
  return true;
}

/* ───────── 하루 4화면(아침·쉬는 시간·점심·하교) 미완료 체크 알림 ───────── */
let lastRemKey = '';
function fmtDueShort(due) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(due || ''));
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (isNaN(d.getTime())) return '';
  return `${d.getMonth() + 1}/${d.getDate()}(${['일', '월', '화', '수', '목', '금', '토'][d.getDay()]})`;
}
/* v1.9 — ‘외 N명’ 생략 없이 미완료 학생 이름을 전부 보여 준다 */
function remNamesText(names) {
  return names.join(', ');
}
const REM_FIT = {
  morning: { base: 25, maxH: 296 }, break: { base: 25, maxH: 306 }, 'break-milk': { base: 24, maxH: 306 },
  lunch: { base: 22, maxH: 146 }, 'lunch-clean': { base: 22, maxH: 244 }, dismissal: { base: 20, maxH: 88 },
};
/** 알림 상자에 이름이 전부 들어오도록 글씨를 줄인다 (스크롤 없음) */
function fitCheckReminder() {
  const el = $('#cklRem');
  if (!el || el.hidden) return;
  const cfg = REM_FIT[el.dataset.mode || ''] || { base: 24, maxH: 296 };
  let fs = cfg.base;
  el.style.setProperty('--rem-fs', fs + 'px');
  let guard = 0;
  while (el.scrollHeight > cfg.maxH + 1 && fs > 11 && guard++ < 40) {
    fs -= 1;
    el.style.setProperty('--rem-fs', fs + 'px');
  }
}
/** 기한이 있고 미체크 학생이 남은 체크리스트 항목 (기한 오름차순) */
function pendingCheckItems() {
  const all = S.settings.students || [];
  const out = [];
  checklist.items.forEach(it => {
    if (!it.due) return;
    if (checkItemMode(it) === 'group') {
      const g = groupInfo(it);
      const doneSet = new Set(g.done);
      const un = g.names.filter((_, i) => !doneSet.has(i));
      if (!un.length) return;
      out.push({ id: it.id, title: it.title.trim() || '새 체크', due: it.due, names: un });
      return;
    }
    if (!all.length) return;
    const doneSet = new Set(it.done);
    const un = all.filter(s => !doneSet.has(s.no));
    if (!un.length) return;
    out.push({ id: it.id, title: it.title.trim() || '새 체크', due: it.due, names: un.map(s => s.name) });
  });
  out.sort((a, b) => a.due.localeCompare(b.due));
  return out;
}
function renderCheckReminders(force = false) {
  const el = $('#cklRem');
  if (!el) return;
  const scr = document.body.dataset.screen || '';
  const showOn = ['morning', 'break', 'lunch', 'dismissal'].includes(scr);
  const pending = showOn ? pendingCheckItems() : [];
  const cleanOn = scr === 'lunch' && !!$('#scr-lunch') && $('#scr-lunch').classList.contains('clean-on');
  const milkNow = scr === 'break' && !!$('#scr-break') && $('#scr-break').classList.contains('br-milk');
  const maxItems = (scr === 'dismissal' || milkNow) ? 1 : 2;
  // v1.9: 점심 ‘다 먹는 날’ ON — 미완료 체크가 없으면 메뉴와 타이머를 가운데 정렬
  const lunchScr = $('#scr-lunch');
  if (lunchScr) lunchScr.classList.toggle('lu-cl-center', scr === 'lunch' && cleanOn && pending.length === 0);
  const key = [scr, cleanOn ? 'c' : '-', milkNow ? 'm' : '-', pending.map(p => `${p.id}\u0001${p.title}\u0001${p.due}\u0001${p.names.join(',')}`).join('\u0002')].join('|');
  if (!force && key === lastRemKey) return;
  lastRemKey = key;
  if (!showOn || !pending.length) { el.hidden = true; el.innerHTML = ''; el.dataset.mode = ''; el.style.removeProperty('--rem-fs'); return; }
  const shown = pending.slice(0, maxItems);
  const rest = pending.length - shown.length;
  el.hidden = false;
  el.dataset.mode = scr + (cleanOn ? '-clean' : '') + (milkNow ? '-milk' : '');
  el.innerHTML = shown.map(p => `<div class="ckl-rem-item" data-cid="${esc(p.id)}"><span class="em">✅</span><b class="t">${esc(p.title)}</b><span class="d">~${esc(fmtDueShort(p.due))}</span><span class="sep">·</span><span class="n">${esc(remNamesText(p.names))}</span></div>`).join('')
    + (rest > 0 ? `<span class="ckl-rem-more">+${rest}건</span>` : '');
  fitCheckReminder();
}

/* ══════════════ 15. 설정 ══════════════ */
let chalkboard = null, noiseMeter = null, settingsUI = null, scoreboard = null, writingPad = null, raceScreen = null, race42 = null, dropGame = null;

function openSettings() {
  settingsUI.open('schedule');
}
const settingsCallbacks = {
  onToast: (code) => {
    if (code === '__chime__') { unlockAudio(); chime('end'); toast('종소리를 들려 드려요'); }
    else if (code === '__weather__') { updateWeather(true).then(() => toast('날씨를 새로 불러왔어요')); }
    else toast(code);
  },
  onSaved: (bad) => {
    // 저장 뒤 화면 전부 새로 그리기
    breakCacheKey = '';
    S.session.autoPhase = '';
    applyTheme();
    renderMorning(); renderCleaning(); renderDismissal(); renderSignal(); renderNotice(); renderLunchMenu(); renderLunchClean();
    if (!pickState.busy) resetPickEntry();
    updateWeather(false);
    loadMeal(true);
    renderCheckReminders(true);
    { const ids = new Set((S.settings.students || []).map(x => x.no)); pickState.excluded.forEach(no => { if (!ids.has(no)) pickState.excluded.delete(no); }); pickState.pickedOne.forEach(no => { if (!ids.has(no)) pickState.pickedOne.delete(no); }); saveExcluded(); invalidatePickResults(); }
    if (current === 'break') updateBreak(new Date(), true);
    else if (current === 'pick') enterPick(false);
    else if (current === 'clock') enterClock();
    else if (current === 'checklist') renderChecklist();
    syncAutoBtn();
    autoTick(new Date(), true);
    if (current === 'dismissal') renderDismissal();
    toast(bad && bad.length ? `저장했어요 · 시간 확인: ${bad.join(', ')}` : '저장했어요');
  },
  onTvImported: () => { /* [저장] 전에는 반영하지 않는다 */ },
};

/* ══════════════ 16. 이벤트 연결 ══════════════ */
function bindEvents() {
  // 도크 — 🏫 하루 · 🖥 도구는 레일 안 세로 세부 메뉴로 전환 / 설정 · 자동 · 화면 끄기
  $('#dock').addEventListener('click', e => {
    const subBack = e.target.closest('[data-rsubback]');
    if (subBack) { showRailMain(); return; }
    const subItem = e.target.closest('.rsub-btn[data-scr]');
    if (subItem) {
      const scr = subItem.dataset.scr;
      showRailMain();
      showScreen(scr, { manual: true });
      return;
    }
    const popBtn = e.target.closest('.dbtn[data-pop]');
    if (popBtn) { openRailSub(popBtn.dataset.pop); return; }
    const b = e.target.closest('.dbtn[data-go]');
    if (!b) return;
    const go = b.dataset.go;
    if (go === 'focus') { unlockAudio(); focusBell(); return; }   // 🛎 집중 — 화면 전환 없이 종소리만
    if (go === 'settings') { openSettings(); return; }
    if (go === 'auto') { showScreen('auto'); return; }
    if (go === 'class') {
      if (current !== 'class' && current) S.session.lastBright = current;
      showScreen('class', { manual: true });
      return;
    }
    showScreen(go, { manual: true });
  });

  // 하루 / 도구 세부 메뉴 — 레일 밖을 누르면 메인 메뉴로 복귀
  document.addEventListener('pointerdown', e => {
    if (!railSub) return;
    if (e.target.closest('#dock')) return;
    showRailMain();
  }, true);

  // 검은 화면의 '화면 켜기'
  const wake = $('#clsWake');
  const wakeGo = () => {
    // 수업 시간 중에는 화면을 켜도 아침 할 일 대신 — 왼쪽 시계 + 교시 배지, 오른쪽 ‘바르게 앉아 수업에 집중해요.’
    if (classPeriodAt(new Date()) >= 0) { showScreen('morning', { manual: true }); return; }
    showScreen(S.session.lastBright && S.session.lastBright !== 'class' ? S.session.lastBright : 'morning', { manual: true });
  };
  wake.addEventListener('click', wakeGo);
  wake.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wakeGo(); } });

  // 아침 화면 클릭 → 아무 일 없음 (Il)

  // 점심 메뉴 바로 고치기
  $('#luEdit').addEventListener('click', lunchEditOpen);
  $('#luEdCancel').addEventListener('click', () => lunchEditClose(false));
  $('#luEdSave').addEventListener('click', () => lunchEditClose(true));

  // 점심 카운트다운
  $('#luToggle').addEventListener('click', lunchToggle);
  $('#luMinus').addEventListener('click', () => lunchAdjust(-1));
  $('#luPlus').addEventListener('click', () => lunchAdjust(1));
  $('#luReset').addEventListener('click', lunchReset);
  // 점심 🌟 다 먹는 날 — ON/OFF · 이름 알약 콕 누르기 · 다 먹은 친구만 보기 · 초기화
  $('#luCleanToggle').addEventListener('click', cleanToggle);
  $('#luOnlyDone').addEventListener('click', cleanOnlyToggle);
  $('#luCleanReset').addEventListener('click', cleanReset);
  $('#luClean').addEventListener('click', e => {
    const b = e.target.closest('.lu-pill[data-cno]');
    if (!b) return;
    cleanPillClick(Number(b.dataset.cno));
  });

  // 청소 음악
  $('#clPlay').addEventListener('click', cleaningPlay);
  $('#clPause').addEventListener('click', cleaningPause);
  $('#clPick').addEventListener('click', () => $('#clFile').click());
  $('#clFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    cleaningPickFile(f);
    e.target.value = '';
  });
  $('#clVol').addEventListener('input', e => {
    const v = clamp(Number(e.target.value) || 0, 0, 100);
    patchSettings(s => { s.cleaning.volume = v; }, 'volume');
    setMusicVolume(v);
  });
  $('#clRepMinus').addEventListener('click', () => setRepeat(repeatCount() - 1));
  $('#clRepPlus').addEventListener('click', () => setRepeat(repeatCount() + 1));
  // 청소 구역별 담당 — 화면에서 바로 수정·추가·삭제 + ON/OFF
  $('#clZonesToggle').addEventListener('click', toggleCleaningZones);
  $('#clEditBtn').addEventListener('click', () => { cleaningEdit = !cleaningEdit; renderCleaningZones(); });
  $('#clZones').addEventListener('change', onCleaningZoneEdit);
  $('#clZones').addEventListener('click', e => {
    const del = e.target.closest('.cl-zdel');
    if (!del) return;
    const i = Number(del.dataset.zdel);
    const zones = cleaningZones().slice();
    if (i < 0 || i >= zones.length) return;
    zones.splice(i, 1);
    commitCleaningZones(zones);
    renderCleaningZones();
  });
  $('#clAddZone').addEventListener('click', () => {
    const zones = cleaningZones().slice();
    if (zones.length >= 4) return;
    zones.push({ name: `구역 ${zones.length + 1}`, names: [] });
    commitCleaningZones(zones);
    renderCleaningZones();
    const inputs = $$('#clZones .cl-zin.zname');
    if (inputs.length) { const last = inputs[inputs.length - 1]; last.focus(); last.select(); }
  });

  // 타이머
  $('#tmTabs').addEventListener('click', e => {
    const b = e.target.closest('.tm-tab');
    if (b) setTimerTab(b.dataset.tmode);
  });
  $('#tmQuick').addEventListener('click', e => {
    const b = e.target.closest('.mbtn');
    if (b) setTimerTotal(Number(b.dataset.min) * 60);
  });
  $('#tmApply').addEventListener('click', () => {
    const m = clamp(Number($('#tmInMin').value) || 0, 0, 99);
    const s = clamp(Number($('#tmInSec').value) || 0, 0, 59);
    const total = m * 60 + s;
    if (total <= 0) { toast('시간을 넣어 주세요'); return; }
    setTimerTotal(total);
  });
  ['#tmInMin', '#tmInSec'].forEach(sel => {
    $(sel).addEventListener('keydown', e => { if (e.key === 'Enter') $('#tmApply').click(); });
  });
  $('#tmStart').addEventListener('click', timerMainStart);
  $('#tmPause').addEventListener('click', timerMainPause);
  $('#tmReset').addEventListener('click', timerMainReset);
  $('#swTimeReset').addEventListener('click', swTimeReset);
  $('#swLap').addEventListener('click', swLap);
  $('#swLaps').addEventListener('click', e => {
    const b = e.target.closest('.nm');
    if (!b) return;
    const i = Number(b.dataset.lapname);
    if (Number.isFinite(i)) startLapRename(i);
  });

  // 뽑기
  $('#pkTabs').addEventListener('click', e => {
    const b = e.target.closest('.pk-tab');
    if (!b) return;
    pickState.tab = b.dataset.pmode;
    paintPick();
  });
  $('#pkAgain').addEventListener('click', () => pickOne(true));
  $('#pkSkip').addEventListener('click', pickSkip);
  $('#pkReset').addEventListener('click', pickResetExcluded);
  // v2.0 — 오늘 결석 제외: 모든 뽑기(한 명·모둠·짝·Race42)가 같은 명단을 쓴다
  const abBtn = $('#pkAbsentBtn');
  if (abBtn) abBtn.addEventListener('click', () => { const p = $('#pkAbsent'); if (p) { p.hidden = !p.hidden; updateAbsentUI(); } });
  const abClose = $('#pkAbsentClose');
  if (abClose) abClose.addEventListener('click', () => { const p = $('#pkAbsent'); if (p) p.hidden = true; });
  const abReset = $('#pkAbsentReset');
  if (abReset) abReset.addEventListener('click', () => resetExcluded());
  const abList = $('#pkAbsentList');
  if (abList) abList.addEventListener('click', e => { const b = e.target.closest('[data-abno]'); if (b) toggleExcluded(Number(b.dataset.abno)); });
  const pkEx = $('#pkExcluded');
  if (pkEx) pkEx.addEventListener('click', e => {
    const un = e.target.closest('[data-unpickno]');
    if (un) { pickState.pickedOne.delete(Number(un.dataset.unpickno)); paintPick(); return; }
    const b = e.target.closest('[data-restoreno]'); if (b) toggleExcluded(Number(b.dataset.restoreno));
  });
  // 모둠 수 — 스테퍼 (모둠 수 − 4 ＋ · 2~8모둠)
  $$('#pkCountBar .pk-sbtn').forEach(b => b.addEventListener('click', () => {
    setGroupCount(pickState.groupCount + (b.id === 'pkCountPlus' ? 1 : -1));
  }));
  $('#pkRaceGo').addEventListener('click', () => toggleGroupChooser(true));
  const gChooser = $('#pkGroupChooser');
  if (gChooser) {
    const gx = $('#pkGroupChooserClose'); if (gx) gx.addEventListener('click', () => toggleGroupChooser(false));
    const go = (theme) => () => { toggleGroupChooser(false); openRaceFromPick(theme); };
    const ga = $('#pkChooseAnimals'); if (ga) ga.addEventListener('click', go('animals'));
    const gc = $('#pkChooseCars'); if (gc) gc.addEventListener('click', go('cars'));
    const gr = $('#pkChooseRoulette'); if (gr) gr.addEventListener('click', go('roulette'));
  }
  const r42go = $('#pkRace42Go');
  if (r42go) r42go.addEventListener('click', () => toggleOrderChooser(true));
  const chooser = $('#pkOrderChooser');
  if (chooser) {
    const chx = $('#pkChooserClose'); if (chx) chx.addEventListener('click', () => toggleOrderChooser(false));
    const chRace = $('#pkChooseRace42'); if (chRace) chRace.addEventListener('click', () => { toggleOrderChooser(false); openRace42(); });
    const chDrop = $('#pkChooseDrop'); if (chDrop) chDrop.addEventListener('click', () => { toggleOrderChooser(false); openDrop(); });
  }
  const udClose = $('#udRosterClose'); if (udClose) udClose.addEventListener('click', () => toggleUdRoster(false));
  const udReset = $('#udRosterReset'); if (udReset) udReset.addEventListener('click', () => { resetExcluded(); updateAbsentUI(); updateUdRosterUI(); paintPick(); pushRosterToUdang(); });
  const udList = $('#udRosterList');
  if (udList) udList.addEventListener('click', e => {
    const b = e.target.closest('button[data-udno]'); if (!b) return;
    toggleExcluded(Number(b.dataset.udno)); updateAbsentUI(); updateUdRosterUI(); paintPick();
    pushRosterToUdang();
  });
  window.addEventListener('message', onUdangMessage);
  const drBack = $('#drBack');
  if (drBack) drBack.addEventListener('click', closeDrop);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const p = $('#pkAbsent'); if (p && !p.hidden) { p.hidden = true; return; } const ch = $('#pkOrderChooser'); if (ch && !ch.hidden) { ch.hidden = true; return; } const gh = $('#pkGroupChooser'); if (gh && !gh.hidden) { gh.hidden = true; return; } closeRace42(); if (current === 'drop') closeDrop(); } });
  $('#pkGroupGo').addEventListener('click', makeGroups);
  $('#pkPairGo').addEventListener('click', makePairs);
  $('#pkOdd').addEventListener('click', e => {
    const b = e.target.closest('button[data-odd]');
    if (!b) return;
    patchSettings(s => { s.pick.odd = Number(b.dataset.odd) === 3 ? 3 : 1; }, 'pick-odd');
    pickState.pairs = null;                // 선택을 바꾸면 다시 ‘짝 섞기’ 전까지 ‘?’
    paintPick();
  });
  $$('.pk-gtog').forEach(g => g.addEventListener('click', e => {
    const b = e.target.closest('button[data-g]');
    if (b) setGenderMode(b.dataset.g);
  }));

  // 집중 신호등
  $$('.scr-signal .bay').forEach(b => b.addEventListener('click', () => setSignal(b.dataset.lv)));

  // 시계 도구 — 아날로그 / 디지털
  $('#ckTabs').addEventListener('click', e => {
    const b = e.target.closest('.ck-tab');
    if (b) setClockMode(b.dataset.ckmode);
  });

  // 공지
  $('#noEdit').addEventListener('click', startNoticeEdit);

  // ✅ 체크 — 탭 추가/삭제/전환 · 제목/기한 입력 · 필터 · 학생 콕 체크 · 모두 해제
  const cklScr = $('#scr-checklist');
  if (cklScr) {
    cklScr.addEventListener('click', e => {
      const del = e.target.closest('[data-cid-del]');
      if (del) { e.stopPropagation(); removeCheck(del.dataset.cidDel); return; }
      const open = e.target.closest('[data-cid-open]');
      if (open) { selectCheck(open.dataset.cidOpen); return; }
      if (e.target.closest('#cklAdd')) { addCheck(); return; }
      const md = e.target.closest('[data-cklmode]');
      if (md) { setCheckMode(md.dataset.cklmode); return; }
      if (e.target.closest('#cklGroupMinus')) { setCheckGroupCount(groupInfo(activeCheckItem()).count - 1); return; }
      if (e.target.closest('#cklGroupPlus')) { setCheckGroupCount(groupInfo(activeCheckItem()).count + 1); return; }
      const f = e.target.closest('[data-cklfilter]');
      if (f) { setCheckFilter(f.dataset.cklfilter); return; }
      if (e.target.closest('#cklClear')) { clearCheckDone(); return; }
      if (e.target.closest('#cklClearDone')) { clearCompletedChecks(); return; }
      const gcard = e.target.closest('[data-cklg]');
      if (gcard) { if (!e.target.closest('.ckl-gname')) toggleGroupCheck(Number(gcard.dataset.cklg)); return; }
      const card = e.target.closest('[data-cklno]');
      if (card) { toggleCheck(Number(card.dataset.cklno)); return; }
    });
    const onCklField = e => {
      const it = activeCheckItem();
      if (e.target.classList && e.target.classList.contains('ckl-gname')) { renameCheckGroup(e.target.dataset.cklgn, e.target.value); return; }
      if (e.target.id === 'cklTitle') { it.title = String(e.target.value || '').slice(0, 40); saveChecklist(); updateCheckTabs(); }
      else if (e.target.id === 'cklDue') { it.due = validDueStr(e.target.value); saveChecklist(); updateCheckDueText(); }
    };
    cklScr.addEventListener('input', onCklField);
    cklScr.addEventListener('change', onCklField);
  }

  // 하루 4화면 미완료 체크 알림 — 누르면 체크 화면으로 이동(누른 항목을 바로 연다)
  const rem = $('#cklRem');
  if (rem) {
    const openRem = e => {
      const it = e.target && e.target.closest ? e.target.closest('.ckl-rem-item') : null;
      if (it && it.dataset.cid) selectCheck(it.dataset.cid);
      showScreen('checklist', { manual: true });
    };
    rem.addEventListener('click', openRem);
    rem.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRem(e); } });
  }

  // 첫 상호작용에서 오디오 잠금 해제
  const unlock = () => unlockAudio();
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });

  // 탭이 다시 보이면 시각 갱신
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { autoTick(new Date(), true); updateWeather(false); }
  });
}

/* ══════════════ 17. 첫 실행 ══════════════ */
function init() {
  loadSettings();
  document.title = '교실 화면';
  applyTheme();
  initMusic();
  chalkboard = new Chalkboard({ onClose: () => { showScreen(S.session.chalkReturn || 'morning'); } });
  noiseMeter = new NoiseMeter({
    mode: S.settings.noise.mode, sens: S.settings.noise.sens,
    onMode: (m) => patchSettings(s => { s.noise.mode = m; }, 'noise-mode'),
    onSens: (v) => patchSettings(s => { s.noise.sens = v; }, 'noise-sens'),
  });
  scoreboard = new Scoreboard();
  writingPad = new WritingPad();
  raceScreen = new RaceScreen({
    getGroups: () => pickState.groups,
    onBackToPick: () => showScreen('pick', { manual: true, keepPick: true }),
  });
  loadClean();
  loadChecklist();
  loadExcluded();
  race42 = { enter: enterUdang, leave: leaveUdang, state: () => udangState(), setDuration: (s) => udangCall('setDuration', s), getDuration: () => udangCall('getDuration') };
  dropGame = initDropGame({
    onToast: (m) => toast(m),
    onWinner: (ball) => {
      const st = (S.settings.students || []).find(s => s.no === ball.no || s.name === ball.name);
      if (st) { pickState.current = st; pickState.tab = 'one'; }
    },
    getPool: () => {
      const pool = pickPool().slice().sort((a, b) => a.no - b.no).map(s => ({ no: s.no, name: s.name, gender: s.gender || '' }));
      return { pool, badge: `🌴 정글 드롭 · ${pool.length}명` };
    },
  });
  settingsUI = new SettingsUI(settingsCallbacks);

  bindEvents();

  // 첫 화면: 지금 시각의 자동 화면이 있으면 그것, 없으면 아침
  setActiveScreen('morning');
  renderMorning();
  renderCleaning();
  renderNotice();
  paintGlobalDate();
  setTimerTotal(180);           // 3분 (기본)
  const t0 = phaseAt(new Date());
  if (t0 && S.settings.autoSwitch) {
    S.session.autoPhase = t0.screen;
    showScreen(t0.screen, { manual: false, auto: true });
  } else {
    showScreen('morning');
  }
  S.session.manual = false;
  syncAutoBtn();

  updateWeather(false);
  loadMeal(mealCacheGet(isoDate(), `${S.settings.meal.officeCode || '-'}:${S.settings.meal.schoolCode || '-'}:${isoDate()}`) ? false : false);
  paintWeatherEls(weatherState());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => {
    if (current === 'dismissal') {
      const de = $('#diTomorrow');
      if (de && $('#scr-dismissal').classList.contains('all-subj')) fitTomorrowFont(de, de.textContent);
      fitDismissalNames();
    }
  });

  // 주기 작업
  setInterval(() => { autoTick(new Date()); }, 1000);
  setInterval(() => { updateWeather(false); }, 15 * 60 * 1000);
  setInterval(() => { if (mealDay !== isoDate()) loadMeal(false); }, 60 * 1000);

  // 메인 루프
  let lastSlow = 0;
  const frame = (t) => {
    requestAnimationFrame(frame);
    if (tstate.running) timerTick();
    if (sw.running && current === 'timer') paintStopwatch();
    if (lstate.running && current === 'lunch') lunchTick();
    if (current === 'clock') paintClock();
    if (t - lastSlow > 200) {
      lastSlow = t;
      const now = new Date();
      paintGlobalDate(now);
      if (current === 'morning') {
        const tf = timeFmt();
        const focused = classPeriodAt(now) >= 0;
        const mt = morningTasks(now);
        const al = focused ? null : morningMoveAlarm(now);
        const alKey = al ? al.key : '';
        if (focused !== lastMorningFocus || tf !== lastMorningFmt || isoDate(now) !== lastMorningDay || mt.autoMilk !== lastMorningMilk || alKey !== lastMorningAlarm) {
          renderMorning(now);
        } else {
          const hm = fmtHM(now, tf);
          if ($('#morClock').textContent !== hm) $('#morClock').textContent = hm;
          const pl = al ? '1교시 이동' : phaseLabelAt(now);
          if ($('#morPhase').textContent !== pl) $('#morPhase').textContent = pl;
        }
      } else if (current === 'break') {
        updateBreak(now);
      }
    }
  };
  requestAnimationFrame(frame);

  // 서비스워커 (오프라인)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js?v=231').catch(() => {});
    });
  }
}

/* ══════════════ 18. 테스트·디버그용 API ══════════════ */
window.CTV = {
  version: APP_VERSION,
  settings: () => S.settings,
  session: S.session,
  current: () => current,
  showScreen: (id) => showScreen(id, { manual: true }),
  phaseAt: (d) => phaseAt(d ? new Date(d) : new Date()),
  windows: (d) => buildWindows(S.settings, d ? new Date(d) : new Date()),
  timer: {
    set: setTimerTotal, start: timerStart, pause: timerPause, reset: timerReset,
    tab: setTimerTab, state: () => ({ ...tstate }),
    sw: { start: swStart, pause: swPause, reset: swReset, lap: swLap, state: () => ({ ...sw, ms: swElapsed(), laps: sw.laps.slice() }) },
  },
  lunch: {
    toggle: lunchToggle, adjust: lunchAdjust, reset: lunchReset, state: () => ({ ...lstate }), edit: lunchEditOpen, close: lunchEditClose, isEditing: () => lunchEdit,
    defaultMin: lunchDefaultMin,
    clean: { state: () => ({ ...clean, done: clean.done.slice() }), toggle: cleanToggle, pill: cleanPillClick, only: cleanOnlyToggle, reset: cleanReset, render: renderLunchClean },
  },
  pick: { state: pickState, makeGroups, makePairs, pickOne, pickSkip, reset: pickResetExcluded, odd: oddPairMode, sizes: pairSizes, genderMode, setGender: setGenderMode, groupCount: setGroupCount, openRace: (theme) => openRaceFromPick(theme), setNoAnim: (v) => { pickState.noAnim = !!v; }, isBusy: () => !!pickState.busy,
    excluded: () => Array.from(pickState.excluded).sort((a, b) => a - b), toggleExcluded, resetExcluded, buildGroups: buildGroupsNow,
    pickedOne: () => Array.from(pickState.pickedOne).sort((a, b) => a - b), resetPickedOne: () => { pickState.pickedOne.clear(); paintPick(); } },
  race42: {
    open: openRace42, close: closeRace42, isOpen: () => current === 'race42', state: () => udangState(),
    reload: () => syncRace42Roster(), duration: (s) => udangCall('setDuration', s), getDuration: () => udangCall('getDuration'),
    leave: leaveUdang, enter: enterUdang, roster: () => udangRosterList(), rosterOpen: () => toggleUdRoster(true), rosterClose: () => toggleUdRoster(false),
  },
  udang: {
    open: openRace42, close: closeRace42, isOpen: () => current === 'race42', state: () => udangState(),
    reload: () => syncRace42Roster(), duration: (s) => udangCall('setDuration', s), getDuration: () => udangCall('getDuration'),
    leave: leaveUdang, enter: enterUdang, roster: () => udangRosterList(), rosterOpen: () => toggleUdRoster(true), rosterClose: () => toggleUdRoster(false),
    api: (fn, arg) => udangCall(fn, arg),
  },
  drop: {
    open: openDrop, close: closeDrop, isOpen: () => current === 'drop', state: () => (dropGame ? dropGame.state() : null),
    start: () => dropGame && dropGame.start(), reset: () => dropGame && dropGame.reset(),
    speed: (v) => dropGame && dropGame.setSpeed(v), sound: (v) => dropGame && dropGame.setSound(v),
    enter: () => dropGame && dropGame.enter(), leave: () => dropGame && dropGame.leave(),
  },
  chooser: { toggle: toggleOrderChooser, isOpen: () => { const el = $('#pkOrderChooser'); return !!(el && !el.hidden); },
             groupToggle: toggleGroupChooser, isGroupOpen: () => { const el = $('#pkGroupChooser'); return !!(el && !el.hidden); } },
  dock: { sub: () => railSub, open: openRailSub, back: showRailMain },
  race: {
    state: () => (raceScreen ? raceScreen.state() : null),
    enter: () => showScreen('race', { manual: true }),
    setTheme: (t) => raceScreen && raceScreen.setTheme(t),
    start: () => raceScreen && raceScreen.start(),
    reset: (full = true) => raceScreen && raceScreen.reset(full),
    finishNow: () => raceScreen && raceScreen.finishNow(),
    spin: (idx) => raceScreen && raceScreen.spin(idx),
    spinNow: (idx) => raceScreen && raceScreen.spinNow(idx),
    setFast: (raceMs, spinMs) => raceScreen && raceScreen.setFast(raceMs, spinMs),
    back: () => raceScreen && raceScreen.backToPick(),
    closeResult: () => raceScreen && raceScreen.hideResult(),
    sample: (n, count) => raceEngineSample(n, count),
    guestSample: (n, count) => (raceScreen && raceScreen.guest ? raceScreen.guest.sampleScenarios(n, count) : null),
    screen: () => raceScreen,
  },
  scoreboard: {
    summary: () => (scoreboard ? scoreboard.summary() : null),
    setCount: (n) => scoreboard && scoreboard.setCount(n),
    add: (i, d) => scoreboard && scoreboard.addScore(i, d),
    reset: () => scoreboard && scoreboard.resetAll(),
    render: () => scoreboard && scoreboard.render(),
  },
  writing: {
    state: () => (writingPad ? writingPad.state() : null),
    setText: (t) => writingPad && writingPad.setText(t),
    shape: (s) => writingPad && writingPad.setShapeTool(s),
    applyShape: (i, s, c) => writingPad && writingPad.applyShape(i, s, c),
    cols: (n) => writingPad && writingPad.setCols(n),
    shapeColor: (c) => writingPad && writingPad.setShapeColor(c),
    select: (i) => writingPad && writingPad.selectCell(i),
    undo: () => writingPad && writingPad.undo(),
    clearLines: () => writingPad && writingPad.clearLines(),
    clearShapes: () => writingPad && writingPad.clearShapes(),
    pad: () => writingPad,
  },
  checklist: {
    state: () => JSON.parse(JSON.stringify(checklist)),
    active: () => activeCheckItem(),
    render: renderChecklist,
    toggle: toggleCheck, clearDone: clearCheckDone, filter: setCheckFilter,
    add: addCheck, remove: removeCheck, select: selectCheck,
    clearCompleted: clearCompletedChecks, completedCount: checklistCompletedCount,
    pending: pendingCheckItems, reminders: renderCheckReminders,
    setTitle: (t) => { const it = activeCheckItem(); it.title = String(t || '').slice(0, 40); saveChecklist(); renderChecklist(); },
    setDue: (d) => { const it = activeCheckItem(); it.due = validDueStr(d); saveChecklist(); renderChecklist(); },
    fmtDue: fmtDueKo,
    setMode: setCheckMode, groupCount: setCheckGroupCount, renameGroup: renameCheckGroup, toggleGroup: toggleGroupCheck, groups: () => groupInfo(activeCheckItem()),
  },
  signal: { set: setSignal },
  morning: { render: renderMorning, tasksAt: (d) => morningTasks(d ? new Date(d) : new Date()), classPeriodAt: (d) => classPeriodAt(d ? new Date(d) : new Date()), alarmAt: (d) => morningMoveAlarm(d ? new Date(d) : new Date()) },
  tomorrow: (d) => tomorrowInfo(d ? new Date(d) : new Date()),
  timeFormat: timeFmt,
  specialRoomAt,
  lastPeriodIndex: (d) => { const dt = d ? new Date(d) : new Date(); const k = dayKeyOf(dt); return k ? lastPeriodIndexOf(S.settings.schedule, k) : -1; },
  dismissalOfDay: (d) => { const dt = d ? new Date(d) : new Date(); const k = dayKeyOf(dt); return k ? dismissalOfDay(S.settings.schedule, k) : null; },
  phaseLabelAt: (d) => phaseLabelAt(d ? new Date(d) : new Date()),
  audio: { tick: tickSound, countdownTick: countdownTickSound, timerEnd: timerEndSound, signal: signalSound, focus: focusBell },
  cleaning: {
    state: () => ({ playing: music.playing, name: music.name, rounds: music.rounds, finished: music.finished, broken: music.broken, usingFile: music.usingFile, repeats: repeatCount(), edit: cleaningEdit, showZones: S.settings.cleaning.showZones !== false }),
    audio: () => music.audio, play: cleaningPlay, pause: cleaningPause, repeat: setRepeat,
  },
  clock: { mode: () => S.settings.clock.mode, setMode: setClockMode },
  theme: { season: () => document.body.dataset.season || '', mode: () => (S.settings.theme && S.settings.theme.mode) || 'basic', resolved: () => document.body.dataset.theme || 'basic', set: setThemeMode, apply: applyTheme, moods: MOOD_THEMES.slice() },
  chalkboard: () => chalkboard,
  noise: () => noiseMeter,
  settingsUI: () => settingsUI,
  toast,
  updateWeather: () => updateWeather(true),
  loadMeal: (f) => loadMeal(f),
  chime,
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
