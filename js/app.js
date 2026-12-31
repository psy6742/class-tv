/* app.js — 교실 화면 (class-tv) v1.0 메인
   시각 기반 자동 전환 · 시계 · 타이머(숫자/파이/스톱워치) · 점심 카운트다운 · 발표·모둠·짝 뽑기 · 청소 음악 ·
   집중 신호등 · 소음 측정 · 칠판 판서 · 한 줄 공지 · 설정 */
import { $, $$, esc, clamp, pad2, hhmmToMin, minToHHMM, secToMS, csToStop, dayKeyOf, isoDate, koDateFull, highlightBrackets, shuffle, randInt, linesOf } from './util.js';
import { S, loadSettings, saveSettings, applySettings, patchSettings, onChange, mealCacheGet } from './store.js';
import { APP_VERSION, PHASES, PHASE_NAME, ZONE_SLOTS, defaultSettings } from './defaults.js';
import { refreshWeather, paintWeather, weatherState, onWeather } from './weather.js';
import { getTodayMeal } from './meal.js';
import { unlockAudio, chime, BuiltinMelody } from './audio.js';
import { Chalkboard, CHALK_COLORS } from './chalk.js';
import { NoiseMeter, NOISE_YEL, NOISE_RED } from './noise.js';
import { SettingsUI } from './settings.js';

/* ══════════════ 0. 화면 맞춤(스케일) ══════════════ */
function fit() {
  const k = Math.min(window.innerWidth / 1600, window.innerHeight / 900);
  document.documentElement.style.setProperty('--k', String(k));
  window.__tvK = k;
}
window.addEventListener('resize', fit);
fit();

/* ══════════════ 1. 기본 상태 ══════════════ */
const TASK_COLORS = ['#3FA5F5', '#2FC39B', '#FFB23E', '#EC6684'];
const STEP_COLORS = ['#35C39B', '#54B4EE', '#FFB340', '#F07FA0'];
const ZONE_COLORS = ['#2FBF97', '#51B2EC', '#F2A93B', '#EE7E9E'];
const CHECK_COLORS = ['#35C39B', '#54B4EE', '#F07FA0'];
const GROUP_COLORS = ['#FF8FA9', '#54B4EE', '#35C39B', '#F2A93B', '#9B7BFF', '#EE7E9E'];
const DISH_PLATES = ['#C99655', '#7FC46C', '#F0764A', '#E3BE6C', '#E8665A', '#FF9F1C', '#8B9DE8'];
const SCREEN_IDS = ['morning', 'break', 'lunch', 'class', 'cleaning', 'timer', 'pick', 'dismissal', 'signal', 'noise', 'notice', 'chalk'];
const SCREEN_EL = {
  morning: 'scr-morning', break: 'scr-break', lunch: 'scr-lunch', 'class': 'scr-class', cleaning: 'scr-cleaning',
  timer: 'scr-timer', pick: 'scr-pick', dismissal: 'scr-dismissal', signal: 'scr-signal', noise: 'scr-noise', notice: 'scr-notice', chalk: 'scr-chalk',
};

let current = 'morning';       // 지금 활성 화면 id (timer / stopwatch 모두 'timer')
let meal = { dishes: [], source: 'none' };
let mealDay = '';
let toastTimer = null;

/* 타이머 상태 (숫자·파이 공용) */
const tstate = { total: 180, remain: 180, running: false, endAt: 0, done: false, tab: 'timer', lastQuick: 3 };
/* 스톱워치 */
const sw = { acc: 0, running: false, startAt: 0 };
/* 점심 카운트다운 */
const lstate = { total: 20 * 60, base: 20 * 60, remain: 20 * 60, running: false, endAt: 0, done: false, inited: false };
/* 뽑기 */
const pickState = { current: null, excluded: new Set(), tab: 'one', groupCount: 4, groups: null, pairs: null, busy: false };
/* 청소 음악 */
const music = { audio: null, url: '', name: '', playing: false, melody: new BuiltinMelody(), usingFile: false };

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
function setActiveScreen(id) {
  SCREEN_IDS.forEach(s => {
    const el = document.getElementById(SCREEN_EL[s]);
    if (el) el.classList.toggle('active', s === id);
  });
  document.body.dataset.screen = id;
  current = id;
  // 도크 강조
  const goKey = id === 'timer' ? (tstate.tab === 'stopwatch' ? 'stopwatch' : 'timer') : (id === 'signal' ? 'signal' : id);
  $$('#dock .dbtn[data-go]').forEach(b => b.classList.toggle('active', b.dataset.go === goKey && !b.classList.contains('auto') && !b.classList.contains('off')));
  document.documentElement.style.background = '';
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
  if (prev === 'noise' && id !== 'noise' && noiseMeter) noiseMeter.close();
  if (prev === 'notice' && id !== 'notice') commitNoticeEdit();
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
  else if (id === 'pick') enterPick();
  else if (id === 'dismissal') renderDismissal();
  else if (id === 'signal') renderSignal();
  else if (id === 'noise') { if (noiseMeter) noiseMeter.open(); }
  else if (id === 'notice') renderNotice();
  else if (id === 'chalk') { /* 칠판은 그대로 */ }
  syncAutoBtn();
}

function toggleScreenPop() {
  const pop = $('#screenPop');
  if (!pop) return;
  pop.hidden = !pop.hidden;
}

function syncAutoBtn() {
  const pop = $('#screenPop');
  if (pop && !pop.hidden) pop.hidden = true;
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
  const p = s.periods.map(x => ({ s: hhmmToMin(x.start), e: hhmmToMin(x.end) }));
  addM('morning', 'morning', dayStart, p[0].s);
  p.forEach((x, i) => addM('class', 'class', x.s, x.e));
  const lunchS = hhmmToMin(s.lunch.start), lunchE = hhmmToMin(s.lunch.end);
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i].e, b = p[i + 1].s;
    if (!isFinite(a) || !isFinite(b) || b <= a) continue;
    if (isFinite(lunchS) && isFinite(lunchE) && lunchS < b && lunchE > a) continue;   // 점심과 겹치면 쉬는 시간 아님
    addM('break', 'break', a, b);
  }
  addM('lunch', 'lunch', lunchS, lunchE);
  addM('cleaning', 'cleaning', hhmmToMin(s.cleaning.start), hhmmToMin(s.cleaning.end));
  addM('dismissal', 'dismissal', hhmmToMin(s.dismissal.start), hhmmToMin(s.dismissal.end));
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
  const p = s.periods.map(x => ({ s: hhmmToMin(x.start), e: hhmmToMin(x.end) }));
  if (t < p[0].s) return '1교시 전';
  for (let i = 0; i < p.length; i++) if (t >= p[i].s && t < p[i].e) return `${i + 1}교시`;
  const ls = hhmmToMin(s.lunch.start), le = hhmmToMin(s.lunch.end);
  if (t >= ls && t < le) return '점심 시간';
  const cs = hhmmToMin(s.cleaning.start), ce = hhmmToMin(s.cleaning.end);
  if (isFinite(cs) && isFinite(ce) && t >= cs && t < ce) return '청소 시간';
  const ds = hhmmToMin(s.dismissal.start), de = hhmmToMin(s.dismissal.end);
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
function renderMorning() {
  const d = new Date();
  $('#morClock').textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  $('#morDate').textContent = koDateFull(d);
  $('#morPhase').textContent = phaseLabelAt(d);
  const head = String(S.settings.morning.headline || '').trim();
  const sp = head.indexOf(' ');
  if (sp > 0) $('#morHeadline').innerHTML = `<b>${esc(head.slice(0, sp))}</b> ${esc(head.slice(sp + 1))}`;
  else $('#morHeadline').textContent = head;
  const tasks = (S.settings.morning.tasks || []).slice(0, 4);
  $('#morTasks').innerHTML = tasks.map((t, i) => `
    <div class="item"><div class="num" style="background:${TASK_COLORS[i % TASK_COLORS.length]}">${i + 1}</div><div class="txt">${esc(t)}</div></div>`).join('');
}

/* ══════════════ 6. 쉬는 시간 ══════════════ */
function breakWindowsOfDay(dayKey) {
  const s = S.settings.schedule;
  const p = s.periods.map(x => ({ s: hhmmToMin(x.start), e: hhmmToMin(x.end) }));
  const lunchS = hhmmToMin(s.lunch.start), lunchE = hhmmToMin(s.lunch.end);
  const out = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i].e, b = p[i + 1].s;
    if (!isFinite(a) || !isFinite(b) || b <= a) continue;
    if (isFinite(lunchS) && isFinite(lunchE) && lunchS < b && lunchE > a) continue;
    out.push({ start: a, end: b, nextIdx: i + 1 });
  }
  return out;
}

let breakCacheKey = '';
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
  const subj = win ? (tt[win.nextIdx] || '') : '';
  const frac = total > 0 ? clamp(remain / total, 0, 1) : 0;
  const C = 2 * Math.PI * 200;
  const arc = $('#brArc');
  if (arc) arc.setAttribute('stroke-dasharray', `${(C * frac).toFixed(1)} ${C.toFixed(1)}`);
  $('#brTime').textContent = secToMS(remain * 60);
  // 다음 교시 과목이 비어 있으면(시간표 미입력 등) 빈 따옴표 없이 한 줄만 크게
  const hasSubj = !!(subj && String(subj).trim());
  const l1 = hasSubj ? (S.settings.breakTime.line1 || '') : '화장실 다녀오세요.';
  const tpl = S.settings.breakTime.line2 || '';
  if ($('#brLine1').textContent !== l1) $('#brLine1').textContent = l1;
  const line2 = $('#brLine2');
  line2.hidden = !hasSubj;
  const key = (hasSubj ? (tpl + '\u0001' + subj) : '\u0002');
  if (force || key !== breakCacheKey) {
    breakCacheKey = key;
    if (!hasSubj) { line2.innerHTML = ''; return; }
    const hl = `<span class="hl">‘${esc(subj)}’</span>`;
    const parts = tpl.split('{과목}');
    if (parts.length > 1) {
      let pre = parts[0] || '', post = parts.slice(1).join('{과목}') || '';
      if (/[‘'“]$/.test(pre)) pre = pre.slice(0, -1);
      if (/^[’'”]/.test(post)) post = post.slice(1);
      line2.innerHTML = esc(pre) + hl + esc(post);
    } else {
      line2.innerHTML = hl + esc(tpl);
    }
  }
}

/* ══════════════ 7. 점심 시간 ══════════════ */
function renderLunchMenu() {
  const el = $('#luMenu');
  if (!el) return;
  const dishes = (meal.dishes || []).slice(0, 7).map(s => String(s).trim()).filter(Boolean);
  if (!dishes.length) {
    el.innerHTML = `<div class="dish main" style="font-size:54px"><span class="dn">오늘 점심 메뉴가 아직 없어요</span></div>`;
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
    if (c === 'main') fs = clamp(Math.floor(640 / (len * 1.02 + 0.2)), 42, 80);
    else if (c === 'fruit') fs = clamp(Math.floor(620 / (len * 1.02 + 0.2)), 44, 64);
    else fs = clamp(Math.floor(300 / (len * 1.02 + 0.15)), 34, 58);
    const plateStyle = c === 'main' ? `--pc:${DISH_PLATES[i % 7]};border-width:7px;width:38px;height:38px` : `--pc:${DISH_PLATES[i % 7]}`;
    return `<div class="dish ${c}"><span class="plate" style="${plateStyle}"></span><span class="dn" style="font-size:${fs}px">${esc(name)}</span></div>`;
  }).join('');
}

async function loadMeal(force = false) {
  const d = isoDate();
  mealDay = d;
  const r = await getTodayMeal(S.settings, force);
  meal = r;
  renderLunchMenu();
}

function enterLunch(auto) {
  const now = new Date();
  if (!lstate.inited) {
    lstate.inited = true;
    initLunchFromSchedule(now);
  } else if (auto) {
    initLunchFromSchedule(now);
  }
  paintLunch();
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
    lstate.total = 20 * 60;
    lstate.base = lstate.total;
    lstate.remain = lstate.total;
    lstate.running = false;
    lstate.done = false;
  }
}

function paintLunch() {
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
  lstate.total = lstate.base || lstate.total;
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

/* ══════════════ 8. 청소 시간 ══════════════ */
function renderCleaning() {
  const c = S.settings.cleaning;
  $('#clSteps').innerHTML = c.steps.slice(0, 4).map((t, i) => `
    <div class="cl-step"><div class="n" style="background:${STEP_COLORS[i % 4]}">${i + 1}</div><div class="t">${esc(t)}</div></div>`).join('');
  $('#clZones').innerHTML = c.zones.slice(0, 4).map((z, i) => `
    <div class="cl-zone"><span class="zn" style="background:${ZONE_COLORS[i % 4]}">${esc(z.name)}</span><span class="nm">${z.names.map(esc).join('<em>·</em>')}</span></div>`).join('');
  $('#clVol').value = String(S.settings.cleaning.volume);
  paintCleaningMusic();
}

function paintCleaningMusic() {
  $('#clTrack').textContent = music.name || '청소 노래';
  $('#clPlay').classList.toggle('on', music.playing);
  $('#clPause').classList.toggle('on', !music.playing && music.startedOnce);
  const v = Number(S.settings.cleaning.volume) || 0;
  if (music.audio) music.audio.volume = clamp(v / 100, 0, 1);
  music.melody.setVolume(v / 100);
}

function cleaningPlay() {
  unlockAudio();
  const v = clamp((Number(S.settings.cleaning.volume) || 0) / 100, 0, 1);
  if (music.usingFile && music.audio) {
    music.melody.stop();
    music.audio.volume = v;
    music.audio.play().then(() => { music.playing = true; music.startedOnce = true; paintCleaningMusic(); }).catch(() => { music.playing = false; paintCleaningMusic(); });
  } else {
    music.melody.setVolume(v);
    music.melody.start();
    music.playing = true; music.startedOnce = true;
    paintCleaningMusic();
  }
}
function cleaningPause() {
  if (music.audio) music.audio.pause();
  music.melody.stop();
  music.playing = false;
  paintCleaningMusic();
}
function cleaningPickFile(file) {
  if (!file) return;
  if (!music.audio) { music.audio = new Audio(); music.audio.loop = true; }
  if (music.url) { try { URL.revokeObjectURL(music.url); } catch (e) { /* 무시 */ } }
  music.url = URL.createObjectURL(file);
  music.audio.src = music.url;
  music.audio.loop = true;
  music.usingFile = true;
  music.name = file.name.replace(/\.[^.]+$/, '').slice(0, 18);
  if (music.playing) cleaningPause();
  paintCleaningMusic();
  cleaningPlay();
}

/* ══════════════ 9. 타이머 · 파이 타이머 · 스톱워치 ══════════════ */
function enterTimer() {
  const tab = tstate.tab;
  $$('#tmTabs .tm-tab').forEach(b => b.classList.toggle('on', b.dataset.tmode === tab));
  $$('.scr-timer .tm-panel').forEach(p => { p.hidden = p.dataset.tpanel !== tab; });
  $('#tmMins').hidden = tab === 'stopwatch';
  $$('.scr-timer .tm-panel[data-tpanel="pie"] .pie-wrap').forEach(el => el.classList.toggle('done', tstate.done));
  if (tab === 'pie' && !$('#pieSvg')._built) buildPieDial();
  paintTimer();
  paintStopwatch();
}

function setTimerTab(tab) {
  if (!['timer', 'pie', 'stopwatch'].includes(tab)) return;
  tstate.tab = tab;
  enterTimer();
  const goKey = tab === 'stopwatch' ? 'stopwatch' : 'timer';
  $$('#dock .dbtn[data-go]').forEach(b => b.classList.toggle('active', b.dataset.go === goKey && !b.classList.contains('auto') && !b.classList.contains('off')));
}

function setTimerTotal(sec) {
  sec = clamp(Math.round(sec), 1, 5999);
  tstate.total = sec;
  tstate.remain = sec;
  tstate.running = false;
  tstate.done = false;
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
  tstate.running = true;
  tstate.endAt = performance.now() + tstate.remain * 1000;
  paintTimer();
}
function timerPause() {
  if (!tstate.running) return;
  tstate.remain = Math.max(0, (tstate.endAt - performance.now()) / 1000);
  tstate.running = false;
  paintTimer();
}
function timerReset() {
  tstate.running = false;
  tstate.done = false;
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
    if (S.settings.chime) chime('end');
  } else tstate.remain = remain;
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
function paintsw() {}
function paintStopwatch() {
  const ms = swElapsed();
  const txt = csToStop(ms);
  if ($('#swTime').textContent !== txt) $('#swTime').textContent = txt;
  $('#swBar').style.width = (((ms % 60000) / 60000) * 100).toFixed(1) + '%';
}
function swStart() { if (sw.running) return; sw.startAt = performance.now(); sw.running = true; paintStopwatch(); }
function swPause() { if (!sw.running) return; sw.acc += performance.now() - sw.startAt; sw.running = false; paintStopwatch(); }
function swReset() { sw.running = false; sw.acc = 0; paintStopwatch(); }

function timerMainStart() { if (tstate.tab === 'stopwatch') swStart(); else timerStart(); }
function timerMainPause() { if (tstate.tab === 'stopwatch') swPause(); else timerPause(); }
function timerMainReset() { if (tstate.tab === 'stopwatch') swReset(); else timerReset(); }

/* ══════════════ 10. 다음은 누구 차례? ══════════════ */
function enterPick() {
  if (!pickState.current) pickOne(false);
  paintPick();
  if (pickState.tab === 'group' && !pickState.groups) makeGroups();
  if (pickState.tab === 'pair' && !pickState.pairs) makePairs();
}

function paintPick() {
  $$('#pkTabs .pk-tab').forEach(b => b.classList.toggle('on', b.dataset.pmode === pickState.tab));
  $$('.scr-pick .pk-panel').forEach(p => { p.hidden = p.dataset.ppanel !== pickState.tab; });
  const cur = pickState.current;
  if (cur) {
    $('#pkNo').textContent = String(cur.no);
    $('#pkName').textContent = cur.name;
  } else if (pickState.busy) {
    // 섞는 중 표시는 pickOne 이 직접 바꾼다
  } else {
    $('#pkNo').textContent = '?';
    $('#pkName').textContent = '준비됐어요';
  }
  const ex = Array.from(pickState.excluded).map(no => pickState.studentsByNo && pickState.studentsByNo.get(no)).filter(Boolean).map(s => `${s.no}번 ${s.name}`);
  $('#pkResetLabel').textContent = pickState.excluded.size ? `제외 초기화 (${pickState.excluded.size})` : '제외 초기화';
  $('#pkReset').disabled = pickState.excluded.size === 0;
  const exEl = $('#pkExcluded');
  if (ex.length) { exEl.hidden = false; exEl.textContent = '제외된 친구: ' + ex.join(' · '); }
  else exEl.hidden = true;
}

function pickPool() {
  const st = S.settings.students || [];
  pickState.studentsByNo = new Map(st.map(s => [s.no, s]));
  return st.filter(s => !pickState.excluded.has(s.no));
}

function pickOne(animate = true) {
  if (pickState.busy) return;
  const pool = pickPool();
  if (!pool.length) {
    toast(pickState.excluded.size ? '모두 뽑았어요 — 제외 초기화를 눌러 주세요' : '학생 목록이 비어 있어요');
    pickState.current = null;
    paintPick();
    return;
  }
  const chosen = pool[randInt(pool.length)];
  if (!animate) { pickState.current = chosen; paintPick(); return; }
  pickState.busy = true;
  const all = S.settings.students || [];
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
  if (cur) pickState.excluded.add(cur.no);
  const pool = pickPool();
  if (!pool.length) {
    pickState.current = cur;
    paintPick();
    toast('모두 뽑았어요 — 제외 초기화를 눌러 주세요');
    return;
  }
  pickOne(true);
}

function pickResetExcluded() {
  pickState.excluded.clear();
  paintPick();
}

function makeGroups() {
  const st = shuffle(S.settings.students || []);
  const n = clamp(pickState.groupCount, 2, 6);
  const groups = Array.from({ length: n }, () => []);
  st.forEach((s, i) => groups[i % n].push(s));
  pickState.groups = groups;
  const maxN = Math.max(...groups.map(g => g.length), 1);
  const fs = maxN <= 3 ? 54 : maxN <= 4 ? 50 : maxN <= 5 ? 46 : maxN <= 6 ? 42 : maxN <= 7 ? 38 : maxN <= 9 ? 33 : 28;
  const cols = n <= 4 ? n : 3;
  const rows = Math.ceil(n / cols);
  const grid = $('#pkGroups');
  grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0,1fr))`;
  grid.style.gridTemplateRows = `repeat(${rows}, minmax(0,1fr))`;
  grid.innerHTML = groups.map((g, i) => `
    <div class="pkg-card">
      <div class="pkg-head" style="background:${GROUP_COLORS[i % GROUP_COLORS.length]}">모둠 ${i + 1}</div>
      <div class="pkg-names" style="font-size:${fs}px">${g.map(s => `<span>${esc(s.name)}</span>`).join('')}</div>
    </div>`).join('');
}

function makePairs() {
  const st = shuffle(S.settings.students || []);
  const pairs = [];
  for (let i = 0; i < st.length; i += 2) pairs.push(st.slice(i, i + 2));
  pickState.pairs = pairs;
  const el = $('#pkPairs');
  const n = pairs.length;
  // 10짝(20명)까지 한 화면에 — 많으면 글씨를 줄인다
  const fs = n <= 6 ? 46 : n <= 8 ? 42 : 36;
  const ch = n <= 5 ? 96 : n <= 7 ? 84 : 74;
  el.style.gridTemplateRows = `repeat(${Math.ceil(n / 2)}, ${ch}px)`;
  el.innerHTML = pairs.map(p => {
    if (p.length === 2) {
      return `<div class="pkp-card" style="font-size:${fs}px;height:${ch - 4}px"><span class="no">${p[0].no}</span>${esc(p[0].name)}<span class="x">♥</span><span class="no">${p[1].no}</span>${esc(p[1].name)}</div>`;
    }
    return `<div class="pkp-card solo" style="font-size:${fs}px;height:${ch - 4}px"><span class="no">${p[0].no}</span>${esc(p[0].name)}<span class="x">혼자</span></div>`;
  }).join('');
}

/* ══════════════ 11. 하교 시간 ══════════════ */
function nextSchoolDaySubject(now) {
  const s = S.settings.schedule;
  if (s.tomorrowSubject && s.tomorrowSubject.trim()) return s.tomorrowSubject.trim();
  for (let d = 1; d <= 8; d++) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    const key = dayKeyOf(dt);
    if (!key) continue;
    const subj = (s.timetable[key] || []).find(x => x && x.trim());
    if (subj) return subj.trim();
  }
  return '';
}

function renderDismissal() {
  const now = new Date();
  $('#diClock').textContent = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
  const subj = nextSchoolDaySubject(now);
  $('#diTomorrow').textContent = subj ? `내일 ‘${subj}’ 챙기기` : '내일 준비물 챙기기';
  const zones = S.settings.zones || [];
  $('#diGrid').innerHTML = ZONE_SLOTS.map((slot, i) => {
    const z = zones[i] || { name: slot.name, emoji: slot.emoji, members: [] };
    const members = z.members || [];
    const n = members.length;
    const fs = n <= 4 ? 52 : n <= 7 ? 46 : n <= 10 ? 40 : n <= 14 ? 34 : n <= 18 ? 30 : 26;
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
}

/* ══════════════ 12. 집중 신호등 ══════════════ */
function renderSignal() {
  const sg = S.settings.signal;
  const lv = sg.level || 'y';
  $$('.scr-signal .bay').forEach(b => b.classList.toggle('on', b.dataset.lv === lv));
  $('#sgLabG').textContent = sg.labels[0] || '자유롭게';
  $('#sgLabY').textContent = sg.labels[1] || '속닥속닥';
  $('#sgLabR').textContent = sg.labels[2] || '조용히!';
  $('#sgSelG').textContent = (sg.labels[0] || '자유').replace(/[!！]$/, '');
  $('#sgSelY').textContent = (sg.labels[1] || '속닥속닥').replace(/[!！]$/, '');
  $('#sgSelR').textContent = (sg.labels[2] || '조용히').replace(/[!！]$/, '');
  $$('#sgSel button').forEach(b => b.classList.toggle('on', b.dataset.lv === lv));
  const idx = lv === 'r' ? 2 : lv === 'y' ? 1 : 0;
  $('#sgMsg').innerHTML = highlightBrackets(sg.msgs[idx] || '');
}
function setSignal(lv) {
  if (!['g', 'y', 'r'].includes(lv)) return;
  patchSettings(s => { s.signal.level = lv; }, 'signal');
  renderSignal();
}

/* ══════════════ 13. 한 줄 공지 ══════════════ */
function noticeFont(len) {
  if (len <= 8) return 136;
  if (len <= 12) return 118;
  if (len <= 18) return 96;
  if (len <= 26) return 76;
  if (len <= 40) return 58;
  return 46;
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
  $$('.dis-weather, .cl-weather').forEach(el => paintWeather(el, st));
}
onWeather(paintWeatherEls);
async function updateWeather(force = false) { await refreshWeather(S.settings, force); paintWeatherEls(weatherState()); }

/* ══════════════ 15. 설정 ══════════════ */
let chalkboard = null, noiseMeter = null, settingsUI = null;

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
    renderMorning(); renderCleaning(); renderDismissal(); renderSignal(); renderNotice(); renderLunchMenu();
    if (!pickState.busy) pickState.current = null;
    pickState.groups = null; pickState.pairs = null;
    updateWeather(false);
    loadMeal(true);
    if (current === 'break') updateBreak(new Date(), true);
    if (current === 'pick') enterPick();
    syncAutoBtn();
    autoTick(new Date(), true);
    toast(bad && bad.length ? `저장했어요 · 시간 확인: ${bad.join(', ')}` : '저장했어요');
  },
  onTvImported: () => { /* [저장] 전에는 반영하지 않는다 */ },
};

/* ══════════════ 16. 이벤트 연결 ══════════════ */
function bindEvents() {
  // 도크
  $('#dock').addEventListener('click', e => {
    const b = e.target.closest('.dbtn[data-go]');
    if (!b) return;
    const go = b.dataset.go;
    if (go === 'settings') { openSettings(); return; }
    if (go === 'screens') { toggleScreenPop(); return; }
    if (go === 'auto') { showScreen('auto'); return; }
    if (go === 'timer') { tstate.tab = 'timer'; showScreen('timer', { manual: true }); return; }
    if (go === 'stopwatch') { showScreen('stopwatch', { manual: true }); return; }
    if (go === 'class') {
      if (current !== 'class' && current) S.session.lastBright = current;
      showScreen('class', { manual: true });
      return;
    }
    showScreen(go, { manual: true });
  });

  // 화면 고르기 팝오버
  const pop = $('#screenPop');
  pop.addEventListener('click', e => {
    const b = e.target.closest('button[data-scr]');
    if (!b) return;
    pop.hidden = true;
    showScreen(b.dataset.scr, { manual: true });
  });
  document.addEventListener('pointerdown', e => {
    if (pop.hidden) return;
    if (e.target.closest('#screenPop') || e.target.closest('[data-go="screens"]')) return;
    pop.hidden = true;
  }, true);

  // 검은 화면의 '화면 켜기'
  const wake = $('#clsWake');
  const wakeGo = () => { showScreen(S.session.lastBright && S.session.lastBright !== 'class' ? S.session.lastBright : 'morning', { manual: true }); };
  wake.addEventListener('click', wakeGo);
  wake.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wakeGo(); } });

  // 아침 화면 클릭 → 아무 일 없음 (Il)

  // 점심 카운트다운
  $('#luToggle').addEventListener('click', lunchToggle);
  $('#luMinus').addEventListener('click', () => lunchAdjust(-1));
  $('#luPlus').addEventListener('click', () => lunchAdjust(1));
  $('#luReset').addEventListener('click', lunchReset);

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
    if (music.audio) music.audio.volume = clamp(v / 100, 0, 1);
    music.melody.setVolume(v / 100);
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

  // 뽑기
  $('#pkTabs').addEventListener('click', e => {
    const b = e.target.closest('.pk-tab');
    if (!b) return;
    pickState.tab = b.dataset.pmode;
    paintPick();
    if (pickState.tab === 'group' && !pickState.groups) makeGroups();
    if (pickState.tab === 'pair' && !pickState.pairs) makePairs();
  });
  $('#pkAgain').addEventListener('click', () => pickOne(true));
  $('#pkSkip').addEventListener('click', pickSkip);
  $('#pkReset').addEventListener('click', pickResetExcluded);
  $('#pkCounts').addEventListener('click', e => {
    const b = e.target.closest('button[data-gc]');
    if (!b) return;
    pickState.groupCount = Number(b.dataset.gc);
    $$('#pkCounts button').forEach(x => x.classList.toggle('on', x === b));
    makeGroups();
  });
  $('#pkGroupGo').addEventListener('click', makeGroups);
  $('#pkPairGo').addEventListener('click', makePairs);

  // 집중 신호등
  $$('.scr-signal .bay').forEach(b => b.addEventListener('click', () => setSignal(b.dataset.lv)));
  $('#sgSel').addEventListener('click', e => {
    const b = e.target.closest('button[data-lv]');
    if (b) setSignal(b.dataset.lv);
  });

  // 공지
  $('#noEdit').addEventListener('click', startNoticeEdit);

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
  chalkboard = new Chalkboard({ onClose: () => { showScreen(S.session.chalkReturn || 'morning'); } });
  noiseMeter = new NoiseMeter({
    mode: S.settings.noise.mode, sens: S.settings.noise.sens,
    onMode: (m) => patchSettings(s => { s.noise.mode = m; }, 'noise-mode'),
    onSens: (v) => patchSettings(s => { s.noise.sens = v; }, 'noise-sens'),
  });
  settingsUI = new SettingsUI(settingsCallbacks);

  bindEvents();

  // 첫 화면: 지금 시각의 자동 화면이 있으면 그것, 없으면 아침
  setActiveScreen('morning');
  renderMorning();
  renderCleaning();
  renderNotice();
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
    if (t - lastSlow > 200) {
      lastSlow = t;
      const now = new Date();
      const hm = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
      if (current === 'morning') {
        if ($('#morClock').textContent !== hm) $('#morClock').textContent = hm;
        const dk = koDateFull(now);
        if ($('#morDate').textContent !== dk) $('#morDate').textContent = dk;
        const pl = phaseLabelAt(now);
        if ($('#morPhase').textContent !== pl) $('#morPhase').textContent = pl;
      } else if (current === 'break') {
        updateBreak(now);
      } else if (current === 'dismissal') {
        if ($('#diClock').textContent !== hm) $('#diClock').textContent = hm;
      }
    }
  };
  requestAnimationFrame(frame);

  // 서비스워커 (오프라인)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js?v=100').catch(() => {});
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
    sw: { start: swStart, pause: swPause, reset: swReset, state: () => ({ ...sw, ms: swElapsed() }) },
  },
  lunch: { toggle: lunchToggle, adjust: lunchAdjust, reset: lunchReset, state: () => ({ ...lstate }) },
  pick: { state: pickState, makeGroups, makePairs, pickOne, pickSkip, reset: pickResetExcluded },
  signal: { set: setSignal },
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
