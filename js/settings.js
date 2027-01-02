/* settings.js — 설정 창 (시각표 · 멘트 · 학생/하교 · TV 공개 파일 · 급식/날씨)
   모든 편집은 초안(draft)에 쓰고 [저장]을 눌러야 반영된다. 저장은 localStorage 뿐이다. */
import { $, $$, esc, deepClone, linesOf, hhmmToMin, clamp } from './util.js';
import { S, applySettings, saveSettings } from './store.js';
import { PHASES, PHASE_NAME, ZONE_SLOTS, DAYS, MOOD_THEMES, normGender, lastPeriodIndexOf, dismissalOfDay } from './defaults.js';
import { fetchNeisMeal } from './meal.js';

const TABS = [
  { id: 'schedule', label: '시간표' },
  { id: 'ment', label: '멘트' },
  { id: 'roster', label: '학생 · 하교' },
  { id: 'load', label: '불러오기' },
  { id: 'mealwx', label: '급식 · 날씨' },
  { id: 'theme', label: '화면 · 테마' },
];
const TAB_TITLE = { schedule: '시간표 · 자동 전환', ment: '멘트 · 문구', roster: '학생 · 하교 구역', load: 'TV 공개 파일 불러오기', mealwx: '급식 · 날씨', theme: '화면 · 테마' };
const DAY_KO = { mon: '월', tue: '화', wed: '수', thu: '목', fri: '금' };

/* ───────── 문자열 ↔ 자료 변환 ───────── */
/** '김민수 남' · '김민수 (여)'처럼 끝에 붙은 성별 표기를 떼어 낸다 (없으면 그대로) */
export function splitGenderSuffix(text) {
  let body = String(text == null ? '' : text).trim();
  let gender = '';
  let m = /\s*[（(]\s*([^()（）]{1,6}?)\s*[)）]\s*$/.exec(body);
  if (m && normGender(m[1])) { gender = normGender(m[1]); body = body.slice(0, m.index).trim(); }
  else {
    m = /\s+(\S{1,4})$/.exec(body);
    if (m && normGender(m[1]) && body.slice(0, m.index).trim()) { gender = normGender(m[1]); body = body.slice(0, m.index).trim(); }
  }
  return { name: body, gender };
}
export function studentsToText(list) {
  return (list || []).map(s => `${s.no} ${s.name}${s.gender ? ' ' + (s.gender === 'm' ? '남' : '여') : ''}`).join('\n');
}
export function parseStudentsText(text) {
  const out = [];
  linesOf(text, 60).forEach((line, i) => {
    const m = /^(\d{1,3})[\s.\-:)]+(.+)$/.exec(line);
    let no, body;
    if (m) { no = Number(m[1]); body = m[2].trim(); }
    else { no = i + 1; body = line.replace(/^\d{1,3}[\s.\-:)]+/, '').trim(); }
    const g = splitGenderSuffix(body);
    const name = g.name.trim();
    if (!name) return;
    const item = { no, name };
    if (g.gender) item.gender = g.gender;
    out.push(item);
  });
  return out;
}
export function zoneMembersToText(members) {
  return (members || []).map(m => (m.tags && m.tags.length ? `${m.name} (${m.tags.join(', ')})` : m.name)).join('\n');
}
export function parseZoneMembersText(text) {
  return linesOf(text, 40).map(line => {
    const m = /^(.*?)\s*[（(]([^)）]*)[)）]\s*$/.exec(line);
    if (m) return { name: m[1].trim(), tags: m[2].split(/[,·\s]+/).map(s => s.trim()).filter(Boolean).slice(0, 4) };
    return { name: line.trim(), tags: [] };
  }).filter(m => m.name);
}
export function cleaningZonesToText(zones) {
  return (zones || []).map(z => `${z.name} | ${(z.names || []).join(', ')}`).join('\n');
}
export function parseCleaningZonesText(text) {
  return linesOf(text, 4).map(line => {
    const parts = line.split('|');
    const name = (parts[0] || '').trim();
    const names = (parts[1] || '').split(/[,、]/).map(s => s.trim()).filter(Boolean).slice(0, 6);
    return { name, names };
  }).filter(z => z.name);
}

/* ───────── TV 공개 파일 정리 (4가지만 남긴다) ───────── */
const DAY_ALIAS = { mon: 'mon', tue: 'tue', wed: 'wed', thu: 'thu', fri: 'fri', 월: 'mon', 화: 'tue', 수: 'wed', 목: 'thu', 금: 'fri' };
const dayKeyOfTv = k => DAY_ALIAS[String(k).toLowerCase()] || DAY_ALIAS[String(k)] || '';

/** 하교 구역 하나(요일 하나 또는 단일 목록)를 정문·돌봄·늘봄·방과후 4곳으로 정리 */
function tvZonesFrom(raw) {
  let list = null;
  if (Array.isArray(raw)) list = raw;
  else if (raw && typeof raw === 'object') {
    if (raw.members || raw.students || raw.names) list = [raw];
    else {
      list = Object.keys(raw).map(k => {
        if (Array.isArray(raw[k])) return { id: k, members: raw[k] };
        if (raw[k] && typeof raw[k] === 'object') return { id: k, ...raw[k] };
        return null;
      }).filter(Boolean);
    }
  }
  if (!list || !list.length) return null;
  const idByKo = { '정문': 'gate', '돌봄교실': 'care', '늘봄교실': 'neul', '방과후교실': 'after', '돌봄': 'care', '늘봄': 'neul', '방과후': 'after' };
  return ZONE_SLOTS.map((slot, idx) => {
    const hit = list.find((z, i) => {
      if (!z || typeof z !== 'object') return false;
      const id = String(z.id || z.key || '').toLowerCase();
      const nm = String(z.name || z.zone || z.title || '').trim();
      return id === slot.id || nm === slot.name || idByKo[nm] === slot.id || (!z.id && !nm && i === idx);
    });
    if (!hit) return { id: slot.id, name: slot.name, emoji: slot.emoji, members: [] };
    const members = [];
    const rawMembers = Array.isArray(hit.members) ? hit.members : (Array.isArray(hit.students) ? hit.students : (Array.isArray(hit.names) ? hit.names : []));
    rawMembers.slice(0, 40).forEach(m => {
      if (typeof m === 'string') { if (m.trim()) members.push({ name: m.trim().slice(0, 20), tags: [] }); }
      else if (m && typeof m === 'object') {
        const name = String(m.name || m.nm || '').trim();
        if (!name) return;
        let tags = m.tags || m.subjects || m.afterSchool || [];
        if (typeof tags === 'string') tags = tags.split(/[,·\s]+/);
        tags = (Array.isArray(tags) ? tags : []).map(t => String(t).trim()).filter(Boolean).slice(0, 4);
        members.push({ name: name.slice(0, 20), tags });
      }
    });
    return {
      id: slot.id,
      name: String(hit.name || hit.zone || slot.name).trim().slice(0, 12) || slot.name,
      emoji: String(hit.emoji || hit.icon || slot.emoji).slice(0, 4) || slot.emoji,
      members,
    };
  });
}
export function normalizeTvPublic(input) {
  let j = input;
  if (typeof j === 'string') { try { j = JSON.parse(j); } catch (e) { return { ok: false, error: 'JSON을 읽을 수 없어요' }; } }
  if (!j || typeof j !== 'object') return { ok: false, error: '빈 파일이에요' };
  if (j.ok === false) return { ok: false, error: 'TV 공개 파일을 찾을 수 없어요' };
  const p = (j.tv && typeof j.tv === 'object') ? j.tv : (j.data && typeof j.data === 'object' && !Array.isArray(j.data) ? j.data : j);
  const kind = String(p.kind || j.kind || '');
  const out = { ok: true, students: null, zones: null, timetable: null, specialRooms: null, tomorrowSubject: null, dismissalTimesByDay: null, className: '', updatedAt: '' };

  // 학생 (이름/번호)
  const st = p.students;
  if (Array.isArray(st)) {
    out.students = [];
    st.slice(0, 60).forEach((s, i) => {
      if (typeof s === 'string') {
        const m = /^(\d{1,3})[\s.\-:)]+(.+)$/.exec(s.trim());
        const g = splitGenderSuffix(m ? m[2].trim() : s.trim());
        if (g.name) {
          const item = { no: m ? Number(m[1]) : i + 1, name: g.name.slice(0, 20) };
          if (g.gender) item.gender = g.gender;
          out.students.push(item);
        }
      } else if (s && typeof s === 'object') {
        const rawName = String(s.name || s.nm || s.studentName || '').trim();
        const no = Number(s.no != null ? s.no : (s.number != null ? s.number : (s.num != null ? s.num : i + 1)));
        let gender = normGender(s.gender != null ? s.gender : (s.sex != null ? s.sex : s.성별));
        let name = rawName;
        if (!gender) { const sp = splitGenderSuffix(rawName); name = sp.name; gender = sp.gender; }
        if (name) {
          const item = { no: isFinite(no) ? no : i + 1, name: name.slice(0, 20) };
          if (gender) item.gender = gender;
          out.students.push(item);
        }
      }
    });
    out.students = out.students.filter(s => s.name);
    if (!out.students.length) out.students = null;
  }

  // 특별실 (교시·요일별 — 비어 있으면 일반 교실)
  const srFrom = {};
  const putRoom = (day, idx, room) => {
    const r = String(room == null ? '' : room).trim().slice(0, 8);
    if (!day || !(idx >= 0 && idx < 6) || !r) return;
    if (!srFrom[day]) srFrom[day] = ['', '', '', '', '', ''];
    srFrom[day][idx] = r;
  };

  // 시간표 (요일별 과목) — 칸이 {subject, room} 객체면 과목과 특별실을 함께 읽는다
  const tt = p.timetable || p.subjects;
  if (tt && typeof tt === 'object' && !Array.isArray(tt)) {
    out.timetable = {};
    Object.keys(tt).forEach(k => {
      const key = DAY_ALIAS[String(k).toLowerCase()] || DAY_ALIAS[String(k)];
      if (!key) return;
      const arr = Array.isArray(tt[k]) ? tt[k] : [];
      out.timetable[key] = Array.from({ length: 6 }, (_, i) => {
        const cell = arr[i];
        if (cell && typeof cell === 'object') {
          const subj = String(cell.subject != null ? cell.subject : (cell.subj != null ? cell.subj : (cell.name != null ? cell.name : ''))).trim().slice(0, 12);
          const room = cell.room != null ? cell.room : (cell.special != null ? cell.special : (cell.specialRoom != null ? cell.specialRoom : (cell.place != null ? cell.place : '')));
          putRoom(key, i, room);
          return subj;
        }
        return String(cell == null ? '' : cell).trim().slice(0, 12);
      });
    });
  }
  // 특별실 키 (specialRooms · specialRoomsByDay · specialRoom · rooms)
  const srRaw = p.specialRooms || p.specialRoomsByDay || p.specialRoomsByWeek || p.specialRoom || p.rooms;
  if (srRaw && typeof srRaw === 'object') {
    if (Array.isArray(srRaw)) {
      if (srRaw.some(x => x && typeof x === 'object')) {
        srRaw.forEach(x => {
          if (!x || typeof x !== 'object') return;
          const dk = dayKeyOfTv(x.day != null ? x.day : (x.요일 != null ? x.요일 : ''));
          const pr = Number(x.period != null ? x.period : (x.교시 != null ? x.교시 : 0));
          if (dk && pr >= 1 && pr <= 6) putRoom(dk, pr - 1, x.room != null ? x.room : (x.name != null ? x.name : (x.special != null ? x.special : x.place)));
        });
      } else {
        DAYS.forEach(dk => srRaw.slice(0, 6).forEach((v, i) => putRoom(dk, i, v)));
      }
    } else {
      Object.keys(srRaw).forEach(k => {
        const dk = dayKeyOfTv(k);
        if (!dk) return;
        const v = srRaw[k];
        if (Array.isArray(v)) v.slice(0, 6).forEach((cell, i) => putRoom(dk, i, cell && typeof cell === 'object' ? (cell.room != null ? cell.room : cell.name) : cell));
        else if (v && typeof v === 'object') Object.keys(v).forEach(pk => { const n = Number(pk); if (n >= 1 && n <= 6) putRoom(dk, n - 1, v[pk] && typeof v[pk] === 'object' ? (v[pk].room != null ? v[pk].room : v[pk].name) : v[pk]); });
      });
    }
  }
  if (Object.keys(srFrom).length) {
    out.specialRooms = {};
    DAYS.forEach(dk => { out.specialRooms[dk] = srFrom[dk] || ['', '', '', '', '', '']; });
  }

  // 내일 과목
  let ts = p.tomorrowSubject != null ? p.tomorrowSubject : (p.tomorrow != null ? p.tomorrow : null);
  if (ts == null && Array.isArray(p.tomorrowSubjects)) ts = p.tomorrowSubjects[0];
  if (Array.isArray(ts)) ts = ts.find(Boolean);
  if (ts != null && String(ts).trim()) out.tomorrowSubject = String(ts).trim().slice(0, 20);

  // 하교 구역 — 배열(단일) 또는 요일별(월~금) 객체 모두 받는다
  // v1.7: 요일별 하교 ‘시간’ 데이터({start,end})가 dismissalByDay 로 들어와도 구역과 헷갈리지 않게 나눠 읽는다.
  const isTimePair = v => v && typeof v === 'object' && !Array.isArray(v)
    && typeof v.start === 'string' && typeof v.end === 'string' && !v.members && !v.students && !v.names && !v.id && !v.name;
  const normTimePair = v => {
    if (Array.isArray(v) && v.length === 2) return { start: String(v[0] || ''), end: String(v[1] || '') };
    if (v && typeof v === 'object') return { start: String(v.start != null ? v.start : (v.dismissalStart != null ? v.dismissalStart : '')), end: String(v.end != null ? v.end : (v.dismissalEnd != null ? v.dismissalEnd : '')) };
    return null;
  };
  const dtCandidate = p.dismissalTimesByDay || p.dismissalTimeByDay || p.weekDismissalTimes || p.dismissalTimes || p.dismissalSchedule || null;
  if (dtCandidate && typeof dtCandidate === 'object' && !Array.isArray(dtCandidate)) {
    const times = {};
    let anyT = false;
    Object.keys(dtCandidate).forEach(k => {
      const dk = dayKeyOfTv(k); if (!dk) return;
      const t = normTimePair(dtCandidate[k]);
      if (t && (t.start || t.end)) { times[dk] = t; anyT = true; }
    });
    if (anyT) out.dismissalTimesByDay = times;
  }
  const zn = p.dismissalByDay || p.weekDismissal || p.dismissalDays || p.zonesByDay || p.dismissal || p.zones;
  if (zn && typeof zn === 'object') {
    if (Array.isArray(zn)) {
      const z = tvZonesFrom(zn);
      if (z) out.zones = z;
    } else {
      const keys = Object.keys(zn);
      const dayMap = {};
      keys.forEach(k => { const dk = dayKeyOfTv(k); if (dk) dayMap[dk] = zn[k]; });
      // 요일별 값이 전부 하교 시간({start,end})이면 구역이 아니라 시간으로 본다
      const dayVals = Object.keys(dayMap).map(k => dayMap[k]);
      if (Object.keys(dayMap).length && dayVals.length === keys.length && dayVals.every(isTimePair)) {
        const times = {};
        DAYS.forEach(dk => { if (dayMap[dk]) times[dk] = normTimePair(dayMap[dk]); });
        out.dismissalTimesByDay = times;
      } else if (Object.keys(dayMap).length && Object.keys(dayMap).length === keys.length) {
        // 요일별 하교 구역
        const parsed = {};
        DAYS.forEach(dk => { if (dayMap[dk] != null) { const z = tvZonesFrom(dayMap[dk]); if (z) parsed[dk] = z; } });
        const first = parsed.mon || parsed.tue || parsed.wed || parsed.thu || parsed.fri || null;
        if (first) {
          const byDay = {};
          DAYS.forEach(dk => { byDay[dk] = parsed[dk] || deepClone(first); });
          out.zonesByDay = byDay;
          out.zones = deepClone(byDay.mon);
        }
      } else {
        const z = tvZonesFrom(zn);
        if (z) out.zones = z;
      }
    }
  }
  out.className = String(p.className || p['class'] || '').trim().slice(0, 20);
  out.updatedAt = String(p.updatedAt || j.updatedAt || '').slice(0, 32);
  out.kind = kind;
  const any = out.students || out.zones || out.zonesByDay || out.timetable || out.specialRooms || out.tomorrowSubject || out.dismissalTimesByDay;
  if (!any) return { ok: false, error: 'TV 공개 파일 형식이 아니에요 (시간표·하교 구역·이름/번호·성별·내일 과목이 없어요)' };
  return out;
}

/* ───────── 설정 창 ───────── */
export class SettingsUI {
  constructor({ onSaved, onToast, onTvImported } = {}) {
    this.root = $('#settingsModal');
    this.onSaved = onSaved || (() => {});
    this.onToast = onToast || (() => {});
    this.onTvImported = onTvImported || (() => {});
    this.draft = null;
    this.tab = 'schedule';
    this.day = 'mon';
    this.statusMsg = { load: '', meal: '' };
    this.root.addEventListener('input', e => this._onInput(e));
    this.root.addEventListener('click', e => this._onClick(e));
    this.root.addEventListener('change', e => this._onChange(e));
  }

  open(tab = 'schedule') {
    this.draft = deepClone(S.settings);
    this.tab = tab;
    this.day = 'mon';
    this.statusMsg = { load: '', meal: '' };
    this.root.hidden = false;
    this._fitScale();
    this.render();
  }
  /* 설정 창이 화면(보이는 영역) 밖으로 잘리지 않게 — 1440×820 상자를 화면에 맞춰 줄인다 */
  _fitScale() {
    try {
      const vv = window.visualViewport;
      const vw = Math.min(window.innerWidth || 9999, vv && vv.width ? vv.width : 9999);
      const vh = Math.min(window.innerHeight || 9999, vv && vv.height ? vv.height : 9999);
      const s = Math.min(1, (vw - 20) / 1440, (vh - 20) / 820);
      document.documentElement.style.setProperty('--stk', String(Math.max(0.4, s)));
    } catch (e) { /* 무시 */ }
  }
  close() {
    this.root.hidden = true;
    this.draft = null;
  }
  isOpen() { return !this.root.hidden; }

  render() {
    if (!this.draft) return;
    const tabs = TABS.map(t => `<button class="st-tab ${t.id === this.tab ? 'on' : ''}" data-tab="${t.id}">${t.label}</button>`).join('');
    const body = this['_sec_' + this.tab]();
    this.root.innerHTML = `
      <div class="st-box">
        <div class="st-side">
          <div class="st-title">설정</div>
          ${tabs}
        </div>
        <div class="st-main">
          <div class="st-head"><h2>${TAB_TITLE[this.tab]}</h2></div>
          <div class="st-body" id="stBody">${body}</div>
          <div class="st-foot">
            <span class="st-note" id="stNote"></span>
            <button class="st-btn" data-act="cancel">닫기</button>
            <button class="st-btn primary" data-act="save">저장</button>
          </div>
        </div>
      </div>`;
  }

  _sw(path) {
    const on = !!this._get(path);
    return `<button class="st-sw ${on ? 'on' : ''}" data-sw="${path}" aria-pressed="${on}"></button>`;
  }
  _get(path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), this.draft); }
  _set(path, val) {
    const ks = path.split('.');
    let o = this.draft;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = val;
  }

  /* ───── 시각표 ───── */
  _sec_schedule() {
    const s = this.draft.schedule;
    const days = [['mon', '월'], ['tue', '화'], ['wed', '수'], ['thu', '목'], ['fri', '금']];
    const dayCnt = dk => lastPeriodIndexOf(s, dk) + 1;
    let grid = `<div class="st-grid7"><span class="hd">교시</span><span class="hd">시작</span><span class="hd">종료</span>${days.map(d => `<span class="hd st-dayhd">${d[1]}<b class="st-daycnt" id="stDayCnt-${d[0]}">${dayCnt(d[0])}교시</b></span>`).join('')}</div>`;
    for (let i = 0; i < 6; i++) {
      grid += `<div class="st-grid7"><span class="pd">${i + 1}교시</span>
        <input type="time" class="st-in st-time-in" data-p="schedule.periods.${i}.start" value="${esc(s.periods[i].start)}">
        <input type="time" class="st-in st-time-in" data-p="schedule.periods.${i}.end" value="${esc(s.periods[i].end)}">
        ${days.map(d => `<input class="st-in pr" data-p="schedule.timetable.${d[0]}.${i}" value="${esc(s.timetable[d[0]][i] || '')}" maxlength="8">`).join('')}
      </div>`;
    }
    const sRooms = s.specialRooms || {};
    let roomGrid = `<div class="st-grid7 st-grid-room"><span class="hd">교시</span>${days.map(d => `<span class="hd">${d[1]}요일</span>`).join('')}</div>`;
    for (let i = 0; i < 6; i++) {
      roomGrid += `<div class="st-grid7 st-grid-room"><span class="pd">${i + 1}교시</span>${days.map(d => `<input class="st-in pr room" data-p="schedule.specialRooms.${d[0]}.${i}" value="${esc(((sRooms[d[0]] || [])[i]) || '')}" maxlength="8" placeholder="일반 교실" aria-label="${d[1]}요일 ${i + 1}교시 특별실">`).join('')}</div>`;
    }
    const dBy = s.dismissalByDay || {};
    const dismissalRows = days.map(d => {
      const dd = dismissalOfDay(s, d[0]);
      const cur = (dBy[d[0]] && typeof dBy[d[0]] === 'object') ? dBy[d[0]] : dd;
      return `<div class="st-dismiss-col"><span class="st-dday">${d[1]}요일</span><div class="st-dismiss-pair">
        <input type="time" class="st-in st-time-in" data-p="schedule.dismissalByDay.${d[0]}.start" value="${esc(cur.start || '')}" aria-label="${d[1]}요일 하교 시작"><span class="st-hint">~</span>
        <input type="time" class="st-in st-time-in" data-p="schedule.dismissalByDay.${d[0]}.end" value="${esc(cur.end || '')}" aria-label="${d[1]}요일 하교 종료"></div></div>`;
    }).join('');
    const order = (s.order || PHASES).map((ph, i) => `
      <div class="st-ord-item" data-ph="${ph}">
        <span class="nm">${i + 1}. ${PHASE_NAME[ph] || ph}</span>
        <button data-ord="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''} title="위로">▲</button>
        <button data-ord="${i}" data-dir="1" ${i === (s.order || PHASES).length - 1 ? 'disabled' : ''} title="아래로">▼</button>
      </div>`).join('');
    return `
      <div class="st-sec">자동 전환</div>
      <div class="st-row"><span class="st-lab">자동 화면 전환</span>${this._sw('autoSwitch')}<span class="st-hint">시각표대로 화면이 저절로 바뀌어요</span></div>
      <div class="st-row"><span class="st-lab">자동 종소리</span>${this._sw('chime')}<button class="st-btn small" data-act="test-chime">🔔 들어 보기</button></div>

      <div class="st-sec">등교 · 교시 시각 (입력은 24시간제 · 화면 표기는 ‘화면 · 테마’에서)</div>
      <div class="st-row"><span class="st-lab">등교 (아침 화면 시작)</span><input type="time" class="st-in st-time-in" data-p="schedule.dayStart" value="${esc(s.dayStart)}"></div>
      ${grid}

      <div class="st-sec">특별실 이동 수업 <span class="st-hint">— 비어 있으면 일반 교실</span></div>
      ${roomGrid}
      <div class="st-hint">특별실을 적은 교시는 그 전 쉬는 시간에 ‘이동 준비하세요’, 수업 5분 전에는 ‘안전하게 이동하세요’ 알림으로 바뀌어요.</div>

      <div class="st-sec">점심 · 청소 · 하교</div>
      <div class="st-row"><span class="st-lab">점심 시간</span>
        <input type="time" class="st-in st-time-in" data-p="schedule.lunch.start" value="${esc(s.lunch.start)}"><span class="st-hint">~</span>
        <input type="time" class="st-in st-time-in" data-p="schedule.lunch.end" value="${esc(s.lunch.end)}">
        <span class="st-hint">종료 시각이 ‘식사 정리까지’의 처음 남은 시간이에요</span>
      </div>
      <div class="st-row"><span class="st-lab">점심 기본 식사 시간</span>
        <button class="st-btn small" data-act="lunchmin-dec" aria-label="점심 기본 식사 시간 줄이기">−</button>
        <input class="st-in num" type="number" min="10" max="60" step="1" inputmode="numeric" data-p="schedule.lunchDefault" data-type="int" value="${Number(s.lunchDefault) || 20}" aria-label="점심 기본 식사 시간(분)">
        <span class="st-hint">분</span>
        <button class="st-btn small" data-act="lunchmin-inc" aria-label="점심 기본 식사 시간 늘리기">＋</button>
        <span class="st-hint">10~60분 (기본 20분) · 점심 화면을 처음 열 때와 초기화할 때 이 시간으로 보여 줘요</span>
      </div>
      <div class="st-row"><span class="st-lab">청소 시간</span>
        <input type="time" class="st-in st-time-in" data-p="schedule.cleaning.start" value="${esc(s.cleaning.start)}"><span class="st-hint">~</span>
        <input type="time" class="st-in st-time-in" data-p="schedule.cleaning.end" value="${esc(s.cleaning.end)}">
        <span class="st-hint">비워 두면 자동 전환에 넣지 않아요</span>
      </div>
      <div class="st-row"><span class="st-lab">하교 시간</span>
        <div class="st-dismiss-grid">${dismissalRows}</div>
      </div>
      <div class="st-hint">요일마다 하교 시각이 달라도 돼요 — 뒤쪽 빈 교시는 수업이 끝난 것으로 보고 자동 전환해요.</div>
      <div class="st-row"><span class="st-lab">내일 챙길 과목</span><input class="st-in grow" data-p="schedule.tomorrowSubject" value="${esc(s.tomorrowSubject || '')}" placeholder="비우면 내일 전체 과목"><span class="st-hint">비워 두면 내일 시간표의 모든 과목을 보여 줘요</span></div>

      <div class="st-sec">자동 전환 순서</div>
      <div class="st-ord">${order}</div>
      <div class="st-hint">시간이 겹치면 위에 있는 화면이 먼저 보여요. ▲▼로 순서를 바꿀 수 있어요.</div>`;
  }

  /* ───── 멘트 ───── */
  _sec_ment() {
    const d = this.draft;
    const sig = d.signal;
    const sigRow = (i, em, nm) => `
      <div class="st-row"><span class="st-lab wide">${em} ${nm}</span>
        <input class="st-in" style="width:220px" data-p="signal.labels.${i}" value="${esc(sig.labels[i] || '')}">
        <input class="st-in grow" data-p="signal.msgs.${i}" value="${esc(sig.msgs[i] || '')}">
      </div>`;
    return `
      <div class="st-sec">아침 화면</div>
      <div class="st-row"><span class="st-lab">아침 제목</span><input class="st-in grow" data-p="morning.headline" value="${esc(d.morning.headline)}"></div>
      <div class="st-row" style="align-items:flex-start"><span class="st-lab">아침 할 일</span>
        <textarea class="st-in grow" data-p="morning.tasks" data-type="lines" data-max="4" style="min-height:150px">${esc(d.morning.tasks.join('\n'))}</textarea>
      </div>
      <div class="st-hint">한 줄에 하나씩 · 최대 4개 (첫 단어는 파란색으로 강조돼요)</div>

      <div class="st-sec">쉬는 시간</div>
      <div class="st-row"><span class="st-lab">첫 줄</span><input class="st-in grow" data-p="breakTime.line1" value="${esc(d.breakTime.line1)}"></div>
      <div class="st-row"><span class="st-lab">둘째 줄</span><input class="st-in grow" data-p="breakTime.line2" value="${esc(d.breakTime.line2)}"></div>
      <div class="st-hint">{과목} 자리에 다음 교시 과목이 노란색으로 들어가요.</div>
      <div class="st-row"><span class="st-lab">1교시 후 우유 급식</span>${this._sw('breakTime.milk')}<span class="st-hint">켜면 1교시 후 쉬는 시간에 ‘화장실 다녀와서 우유 마셔요.’와 우유 그림을 보여 줘요</span></div>
      <div class="st-hint">2교시가 특별실 이동 수업인 날은 이동 준비 문구가 먼저 나오고, 그날 아침 할 일에 ‘우유 마시기’가 자동으로 붙어요 (이미 적어 두었으면 중복되지 않아요).</div>

      <div class="st-sec">집중 신호등 문구 <span class="st-hint">— [대괄호] 안은 노란색으로 강조</span></div>
      ${sigRow(0, '🟢', '자유')}
      ${sigRow(1, '🟡', '속닥속닥')}
      ${sigRow(2, '🔴', '조용히')}

      <div class="st-sec">청소 시간</div>
      <div class="st-two">
        <div><div class="st-hint" style="margin-bottom:4px">청소 순서 (한 줄에 하나 · 최대 4)</div>
          <textarea class="st-in" data-p="cleaning.steps" data-type="lines" data-max="4">${esc(d.cleaning.steps.join('\n'))}</textarea></div>
        <div><div class="st-hint" style="margin-bottom:4px">구역별 담당 (한 줄에 ‘구역 | 이름, 이름’)</div>
          <textarea class="st-in" data-p="cleaning.zones" data-type="cleanzones">${esc(cleaningZonesToText(d.cleaning.zones))}</textarea></div>
      </div>
      <div class="st-row"><span class="st-lab">구역별 담당 보이기</span>${this._sw('cleaning.showZones')}<span class="st-hint">끄면 청소 순서 카드만 화면 가운데에 크게 보여요 (청소 화면에서도 바꿀 수 있어요)</span></div>
      <div class="st-row"><span class="st-lab">청소 노래 반복</span>
        <input class="st-in num" type="number" min="1" max="10" data-p="cleaning.repeats" value="${Number(d.cleaning.repeats) || 2}"><span class="st-hint">회 재생한 뒤 멈춰요 (기본 2회)</span>
      </div>

      <div class="st-sec">하교 시간</div>
      <div class="st-row" style="align-items:flex-start"><span class="st-lab">하교 전 체크</span>
        <textarea class="st-in grow" data-p="dismissal.checks" data-type="lines" data-max="3" style="min-height:120px">${esc(d.dismissal.checks.join('\n'))}</textarea>
      </div>
      <div class="st-hint">한 줄에 하나씩 · 최대 3개</div>

      <div class="st-sec">한 줄 공지</div>
      <div class="st-row"><span class="st-lab">공지 문구</span><input class="st-in grow" data-p="notice" value="${esc(d.notice || '')}" placeholder="예: 내일 체육복 챙기기!"></div>`;
  }

  /* ───── 학생·하교 (하교 구역은 월~금 요일별) ───── */
  _sec_roster() {
    const d = this.draft;
    if (!d.weekZones) d.weekZones = {};
    const day = DAYS.includes(this.day) ? this.day : 'mon';
    if (!Array.isArray(d.weekZones[day])) d.weekZones[day] = deepClone(d.zones);
    const zlist = d.weekZones[day];
    const zones = zlist.map((z, i) => `
      <div class="st-zone" data-zi="${i}">
        <div class="zh">
          <input class="st-in em" data-p="weekZones.${day}.${i}.emoji" value="${esc(z.emoji)}" maxlength="4" aria-label="구역 아이콘">
          <input class="st-in" style="width:240px" data-p="weekZones.${day}.${i}.name" value="${esc(z.name)}" maxlength="12">
          <span class="st-hint">${z.members.length}명 · ‘이름 (과목, 과목)’ 형식으로 과목 태그</span>
        </div>
        <textarea class="st-in" data-p="weekZones.${day}.${i}.members" data-type="zonemembers">${esc(zoneMembersToText(z.members))}</textarea>
      </div>`).join('');
    const dayTabs = DAYS.map(dk => `<button class="st-daytab ${dk === day ? 'on' : ''}" data-day="${dk}">${DAY_KO[dk]}요일</button>`).join('');
    return `
      <div class="st-two">
        <div>
          <div class="st-sec">학생 목록 (번호 이름 · 한 줄에 하나)</div>
          <textarea class="st-in" data-p="students" data-type="students" style="min-height:330px">${esc(studentsToText(d.students))}</textarea>
          <div class="st-hint">뽑기와 하교 화면에 쓰여요. 이름 뒤에 <b>남</b> 또는 <b>여</b>를 붙이면 ‘성별’ 옵션(균형 유지·같은 성별)이 쓸 수 있어요 — 예: <b>1 김민수 남</b> · <b>2 이서준 (여)</b>. 이름만 있어도 그대로 동작해요. 실제 반 학생 이름은 TV 공개 파일로 불러오는 걸 권해요.</div>
        </div>
        <div>
          <div class="st-sec">하교 구역 (정문 · 돌봄 · 늘봄 · 방과후)</div>
          <div class="st-daytabs" id="stDayTabs">${dayTabs}<button class="st-copyday" data-act="copy-day" title="이 요일의 하교 구역을 월~금 모두에 복사">월~금 모두에 복사</button></div>
          <div class="st-hint" style="margin-bottom:6px">요일마다 다르게 정할 수 있어요 — 지금 <b>${DAY_KO[day]}요일</b> 편집 중</div>
          ${zones}
          <div class="st-row"><span class="st-lab">하교 장소 보이기</span>${this._sw('dismissal.showPlaces')}<span class="st-hint">끄면 하교 인사·내일 챙기기·체크리스트만 가운데에 크게 보여요</span></div>
        </div>
      </div>`;
  }

  /* ───── 화면 · 테마 ───── */
  _sec_theme() {
    const d = this.draft;
    const th = d.theme || { mode: 'basic', force: '' };
    const seg = (path, cur, opts) => `<div class="st-seg" data-seg="${path}">${opts.map(o => `<button class="st-segbtn ${cur === o.v ? 'on' : ''}" data-setpath="${path}" data-setval="${o.v}">${o.l}</button>`).join('')}</div>`;
    const seasonNow = ['3~5월 봄', '6~8월 여름', '9~11월 가을', '12~2월 겨울'].join(' · ');
    const moodInfo = {
      butter: { label: '버터 크림', desc: '포근한 노랑·브라운', bg: '#FFF4D8', dot: '#E0A62E' },
      mint: { label: '세이지 민트', desc: '차분한 초록·포레스트', bg: '#E8F3EA', dot: '#3E9A78' },
      lavender: { label: '라벤더 미스트', desc: '연보라·플럼', bg: '#ECE6F9', dot: '#8A72D8' },
      cloud: { label: '클라우드 그레이', desc: '무채색·차콜', bg: '#EEF0F3', dot: '#6B7684' },
      oatmeal: { label: '오트밀 베이지', desc: '오트밀·테라코타', bg: '#F0E8DA', dot: '#B87A4B' },
    };
    const cur = th.mode || 'basic';
    const cards = [
      { v: 'basic', label: '기본 파스텔', desc: '파스텔 + 하늘 포인트', bg: '#E7F4FF', dot: '#2E8FE8' },
      { v: 'season', label: '사계절 자동', desc: '봄·여름·가을·겨울 자동', bg: 'linear-gradient(135deg,#FBE3EA,#DDF3EC,#FDEBD3,#DCEBFA)', dot: '#E06A90' },
      ...MOOD_THEMES.map(k => ({ v: k, ...moodInfo[k] })),
    ];
    return `
      <div class="st-sec">바탕 테마</div>
      <div class="st-themes">${cards.map(c => `<button class="st-themecard ${cur === c.v ? 'on' : ''}" data-setpath="theme.mode" data-setval="${c.v}"><span class="st-themeprev" style="background:${c.bg}"><i style="background:${c.dot}"></i></span><span class="st-themetx"><b>${c.label}</b><small>${c.desc}</small></span></button>`).join('')}</div>
      <div class="st-hint">고른 테마에 맞춰 배경·왼쪽 메뉴바·테두리·강조색·칩까지 한 벌로 바뀌어요. [저장]을 누르면 유지돼요.</div>
      <div class="st-row" style="margin-top:16px"><span class="st-lab">강제 계절 미리보기</span>
        ${seg('theme.force', th.force || '', [{ v: '', l: '자동(월 기준)' }, { v: 'spring', l: '봄' }, { v: 'summer', l: '여름' }, { v: 'autumn', l: '가을' }, { v: 'winter', l: '겨울' }])}
      </div>
      <div class="st-hint">‘사계절 자동’에서 확인용으로 계절을 바꿔 볼 수 있어요. ‘자동’으로 두면 이번 달 계절을 따라가요.</div>

      <div class="st-sec">화면 표시</div>
      <div class="st-row"><span class="st-lab">시간 표기</span>
        ${seg('clock.timeFormat', (d.clock && d.clock.timeFormat) || '24', [{ v: '24', l: '24시간제' }, { v: '12', l: '12시간제' }])}
        <span class="st-hint">아침 시계·도구 시계 등 모든 시각 표시에 똑같이 적용돼요</span>
      </div>
      <div class="st-hint">날씨·미세먼지 배지는 하루 4화면(아침·쉬는 시간·점심·하교) 우상단에 항상 보여요. 청소 구역별 담당은 [멘트], 하교 장소는 [학생 · 하교]에서 바꿔요.</div>`;
  }

  /* ───── 불러오기 ───── */
  _sec_load() {
    const tv = this.draft.tv || {};
    const has = tv.updatedAt || (this.draft.zones.some(z => z.members.length));
    const st = this.statusMsg.load;
    return `
      <div class="st-sec">TV 공개 파일 <span class="st-hint">— 시간표 · 특별실 · 하교 구역 · 이름/번호/성별 · 내일 과목만 담긴 파일</span></div>
      <div class="st-status info" id="tvStatus">${tv.updatedAt
        ? `지금 불러온 파일: ${esc(tv.className || '우리 반')} · ${esc(tv.updatedAt)}`
        : (has ? '기본 가상 예시 자료를 쓰고 있어요.' : '아직 불러온 파일이 없어요.')}</div>
      ${st ? `<div class="st-status ${st.ok ? '' : 'bad'}" id="tvResult">${esc(st.msg)}</div>` : '<div class="st-status" id="tvResult" hidden></div>'}

      <div class="st-row">
        <span class="st-lab">파일로 불러오기</span>
        <button class="st-btn small" data-act="tv-file">📄 JSON 파일 고르기</button>
        <input type="file" class="st-file" id="tvFile" accept=".json,application/json,text/plain">
        <span class="st-hint">이 기기 안의 파일만 열고 아무 곳에도 보내지 않아요</span>
      </div>

      <div class="st-sec">붙여넣기</div>
      <textarea class="st-in" id="tvPaste" placeholder="TV 공개 파일의 JSON 내용을 그대로 붙여넣으세요" style="min-height:120px"></textarea>
      <div class="st-row"><button class="st-btn small" data-act="tv-paste">붙여넣은 내용 불러오기</button></div>

      <div class="st-sec">TV 전용 주소로 가져오기 (선택)</div>
      <div class="st-row">
        <span class="st-lab">TV 전용 주소</span>
        <input class="st-in grow" id="tvUrl" data-p="tv.url" value="${esc(tv.url || '')}" placeholder="Apps Script 웹 앱 주소 (…/exec)">
      </div>
      <div class="st-row">
        <span class="st-lab">코드</span>
        <input class="st-in" id="tvCode" type="password" autocomplete="off" placeholder="TV 코드" style="width:200px">
        <button class="st-btn small" data-act="tv-fetch">가져오기</button>
        <span class="st-hint">Apps Script v5 스니펫의 action=tv 읽기 전용 주소</span>
      </div>
      <div class="st-hint" style="margin-top:10px">시간표·특별실·하교 구역·이름/번호/성별·내일 과목만 반영해요. 하교 구역은 요일별(월~금) 파일이면 요일마다 따로, 단일 목록이면 월~금 공통으로 들어가요. 학급일지의 다른 자료(연락처·상담·출결 등)는 읽지 않아요.</div>`;
  }

  /* ───── 급식·날씨 ───── */
  _sec_mealwx() {
    const d = this.draft;
    const m = d.meal, w = d.weather;
    const st = this.statusMsg.meal;
    return `
      <div class="st-sec">급식 (NEIS)</div>
      <div class="st-row">
        <span class="st-lab">교육청 코드</span><input class="st-in" data-p="meal.officeCode" value="${esc(m.officeCode)}" placeholder="예: B10" style="width:180px">
        <span class="st-lab" style="min-width:120px">학교 코드</span><input class="st-in" data-p="meal.schoolCode" value="${esc(m.schoolCode)}" placeholder="예: 2106351" style="width:200px">
      </div>
      <div class="st-row">
        <span class="st-lab">인증키 (선택)</span><input class="st-in grow" type="password" autocomplete="off" data-p="meal.key" value="${esc(m.key)}" placeholder="비워도 되면 그대로 두세요">
        <button class="st-btn small" data-act="meal-fetch">오늘 급식 불러오기</button>
      </div>
      ${st ? `<div class="st-status ${st.ok ? '' : 'bad'}" id="mealResult">${esc(st.msg)}</div>` : ''}
      <div class="st-row" style="align-items:flex-start"><span class="st-lab">수동 메뉴</span>
        <textarea class="st-in grow" data-p="meal.manual" data-type="lines" data-max="7" style="min-height:190px">${esc((m.manual || []).join('\n'))}</textarea>
      </div>
      <div class="st-hint">한 줄에 하나씩 · 최대 7개. 학교 코드를 넣으면 NEIS 오늘의 중식을 먼저 불러오고, 실패하면 이 수동 메뉴를 보여 줘요.</div>

      <div class="st-sec">날씨 · 미세먼지 배지</div>
      <div class="st-row"><span class="st-lab">동네 코드</span><input class="st-in" data-p="weather.code" value="${esc(w.code)}" style="width:200px"><span class="st-hint">예: 09230105 (답십리1동)</span></div>
      <div class="st-row"><span class="st-lab">중계 주소</span><input class="st-in grow" data-p="weather.url" value="${esc(w.url)}" placeholder="비우면 배지를 숨겨요"><button class="st-btn small" data-act="wx-refresh">지금 새로고침</button></div>
      <div class="st-hint">같은 주소가 NEIS 급식 중계에도 쓰여요. 배지는 하루 4화면(아침·쉬는 시간·점심·하교) 우상단에 항상 보이고, 값이 없으면 조용히 숨겨져요.</div>`;
  }

  /* ───── 입력·클릭 처리 ───── */
  _onInput(e) {
    const el = e.target;
    if (!el || !this.draft) return;
    if (el.dataset && el.dataset.p) {
      const type = el.dataset.type;
      let v = el.value;
      if (type === 'lines') v = linesOf(v, Number(el.dataset.max) || 20);
      else if (type === 'students') v = parseStudentsText(v);
      else if (type === 'int') { const n = Math.round(Number(v)); if (!Number.isFinite(n)) return; v = clamp(n, 10, 60); }
      else if (type === 'zonemembers') { const zi = Number(el.closest('.st-zone').dataset.zi); this.draft.weekZones[this.day][zi].members = parseZoneMembersText(v); return; }
      else if (type === 'cleanzones') v = parseCleaningZonesText(v);
      this._set(el.dataset.p, v);
      const tm = /^schedule\.timetable\.(mon|tue|wed|thu|fri)\.(\d)$/.exec(el.dataset.p || '');
      if (tm) {
        const cnt = lastPeriodIndexOf(this.draft.schedule, tm[1]) + 1;
        const badge = document.getElementById('stDayCnt-' + tm[1]);
        if (badge) badge.textContent = cnt + '교시';
      }
    }
  }

  _onChange(e) {
    const el = e.target;
    if (!el) return;
    if (el.id === 'tvFile' && el.files && el.files[0]) {
      const f = el.files[0];
      const rd = new FileReader();
      rd.onload = () => { this._applyTvText(String(rd.result || ''), f.name); el.value = ''; };
      rd.onerror = () => { this.statusMsg.load = { ok: false, msg: '파일을 읽지 못했어요' }; this.render(); };
      rd.readAsText(f);
    }
  }

  async _onClick(e) {
    const el = e.target.closest('button');
    if (!el || !this.draft) return;
    if (el.dataset.tab) { this.tab = el.dataset.tab; this.render(); return; }
    if (el.dataset.day) {
      if (DAYS.includes(el.dataset.day)) { this.day = el.dataset.day; this.render(); }
      return;
    }
    if (el.dataset.setpath) {
      this._set(el.dataset.setpath, el.dataset.setval);
      this.render();
      return;
    }
    if (el.dataset.sw) {
      const path = el.dataset.sw;
      const next = !this._get(path);
      this._set(path, next);
      el.classList.toggle('on', next);
      el.setAttribute('aria-pressed', next ? 'true' : 'false');
      return;
    }
    if (el.dataset.ord != null) {
      const i = Number(el.dataset.ord), dir = Number(el.dataset.dir);
      const arr = this.draft.schedule.order;
      const j = i + dir;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      this.render();
      return;
    }
    const act = el.dataset.act;
    if (act === 'cancel') { this.close(); return; }
    if (act === 'save') { this._save(); return; }
    if (act === 'copy-day') {
      const src = deepClone(this.draft.weekZones[this.day]);
      DAYS.forEach(dk => { this.draft.weekZones[dk] = deepClone(src); });
      this.onToast(`${DAY_KO[this.day]}요일 하교 구역을 월~금 모두에 복사했어요 · [저장]을 눌러 주세요`);
      this.render();
      return;
    }
    if (act === 'test-chime') { this.onToast('__chime__'); return; }
    if (act === 'lunchmin-dec' || act === 'lunchmin-inc') {
      const cur = clamp(Math.round(Number(this._get('schedule.lunchDefault')) || 20), 10, 60);
      this._set('schedule.lunchDefault', clamp(cur + (act === 'lunchmin-inc' ? 5 : -5), 10, 60));
      this.render();
      return;
    }
    if (act === 'tv-file') { const f = $('#tvFile'); if (f) f.click(); return; }
    if (act === 'tv-paste') {
      const t = $('#tvPaste');
      this._applyTvText(t ? t.value : '', '붙여넣은 내용');
      return;
    }
    if (act === 'tv-fetch') { await this._fetchTv(); return; }
    if (act === 'meal-fetch') { await this._fetchMealStatus(); return; }
    if (act === 'wx-refresh') { this.onToast('__weather__'); return; }
  }

  _applyTvText(text, srcName) {
    const r = normalizeTvPublic(text);
    if (!r.ok) { this.statusMsg.load = { ok: false, msg: r.error || '불러오지 못했어요' }; this.render(); return false; }
    this._applyTv(r, srcName);
    return true;
  }

  _applyTv(r, srcName) {
    const parts = [];
    if (r.timetable) { Object.keys(r.timetable).forEach(k => { this.draft.schedule.timetable[k] = r.timetable[k]; }); parts.push('시간표'); }
    if (r.specialRooms) {
      if (!this.draft.schedule.specialRooms) this.draft.schedule.specialRooms = {};
      DAYS.forEach(dk => { if (r.specialRooms[dk]) this.draft.schedule.specialRooms[dk] = r.specialRooms[dk].slice(0, 6); });
      parts.push('특별실');
    }
    if (r.tomorrowSubject) { this.draft.schedule.tomorrowSubject = r.tomorrowSubject; parts.push('내일 과목'); }
    if (r.dismissalTimesByDay) {
      if (!this.draft.schedule.dismissalByDay) this.draft.schedule.dismissalByDay = {};
      DAYS.forEach(dk => { if (r.dismissalTimesByDay[dk]) this.draft.schedule.dismissalByDay[dk] = { ...r.dismissalTimesByDay[dk] }; });
      parts.push('하교 시간');
    }
    if (r.students) { this.draft.students = r.students; parts.push(`학생 ${r.students.length}명`); }
    if (r.zonesByDay) {
      DAYS.forEach(dk => { this.draft.weekZones[dk] = deepClone(r.zonesByDay[dk]); });
      this.draft.zones = deepClone(this.draft.weekZones.mon);
      parts.push('하교 구역(요일별 월~금)');
    } else if (r.zones) {
      DAYS.forEach(dk => { this.draft.weekZones[dk] = deepClone(r.zones); });
      this.draft.zones = deepClone(r.zones);
      parts.push('하교 구역(월~금 공통)');
    }
    this.draft.tv = { ...(this.draft.tv || {}), className: r.className || '', updatedAt: r.updatedAt || new Date().toISOString().slice(0, 16).replace('T', ' ') };
    this.onTvImported(this.draft.tv);
    this.statusMsg.load = { ok: true, msg: `불러왔어요 (${srcName || 'TV 공개 파일'}) — ${parts.join(' · ')}. [저장]을 누르면 반영돼요.` };
    this.render();
  }

  async _fetchTv() {
    const urlEl = $('#tvUrl'), codeEl = $('#tvCode');
    const url = (urlEl ? urlEl.value : '').trim();
    const code = (codeEl ? codeEl.value : '').trim();
    this.draft.tv.url = url;
    if (!url) { this.statusMsg.load = { ok: false, msg: 'TV 전용 주소를 넣어 주세요' }; this.render(); return; }
    let u;
    try { u = new URL(url); } catch (e) { this.statusMsg.load = { ok: false, msg: '주소 형식이 올바르지 않아요' }; this.render(); return; }
    if (!u.searchParams.get('action')) u.searchParams.set('action', 'tv');
    if (code) u.searchParams.set('code', code);
    this.statusMsg.load = { ok: true, msg: '가져오는 중…' };
    this.render();
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 12000);
      const res = await fetch(u.toString(), { cache: 'no-store', signal: ctl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const j = await res.json();
      this.statusMsg.load = '';
      this._applyTvText(j, 'TV 전용 주소');
    } catch (e) {
      this.statusMsg.load = { ok: false, msg: '가져오지 못했어요 — 주소와 코드를 확인해 주세요' };
      this.render();
    }
  }

  async _fetchMealStatus() {
    const tmp = deepClone(this.draft);
    this.statusMsg.meal = { ok: true, msg: '오늘 급식 불러오는 중…' };
    this.render();
    if (!tmp.meal.officeCode || !tmp.meal.schoolCode) {
      this.statusMsg.meal = { ok: false, msg: '교육청 코드와 학교 코드를 먼저 넣어 주세요' };
      this.render();
      return;
    }
    const today = new Date();
    const iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    const r = await fetchNeisMeal(tmp, iso);
    if (r.ok) this.statusMsg.meal = { ok: true, msg: `오늘 급식: ${r.dishes.join(' · ')}` };
    else this.statusMsg.meal = { ok: false, msg: '오늘 급식을 불러오지 못했어요 — 수동 메뉴를 보여 줄게요' };
    this.render();
  }

  _save() {
    const d = deepClone(this.draft);
    // 하교 구역: 요일별을 기준으로 통일 (예전 단일 zones 는 월요일 기준으로 동기화)
    if (d.weekZones) d.zones = deepClone(d.weekZones.mon || d.zones || []);
    // 요일별 하교 시간: 예전 공통 값도 월요일 기준으로 맞춰 둔다
    if (d.schedule.dismissalByDay && d.schedule.dismissalByDay.mon) {
      d.schedule.dismissal = { start: d.schedule.dismissalByDay.mon.start || '', end: d.schedule.dismissalByDay.mon.end || '' };
    }
    // 시간 검증: 시작이 종료보다 늦으면 경고만 (저장은 그대로)
    const bad = [];
    const chk = (a, b, name) => { const ma = hhmmToMin(a), mb = hhmmToMin(b); if (isFinite(ma) && isFinite(mb) && ma >= mb) bad.push(name); };
    chk(d.schedule.dayStart, d.schedule.periods[0].start, '등교~1교시');
    d.schedule.periods.forEach((p, i) => chk(p.start, p.end, `${i + 1}교시`));
    chk(d.schedule.lunch.start, d.schedule.lunch.end, '점심');
    if (d.schedule.cleaning.start || d.schedule.cleaning.end) chk(d.schedule.cleaning.start, d.schedule.cleaning.end, '청소');
    DAYS.forEach(dk => {
      const dd = (d.schedule.dismissalByDay && d.schedule.dismissalByDay[dk]) || {};
      chk(dd.start, dd.end, `${DAY_KO[dk]}요일 하교`);
    });
    applySettings(d, 'settings-saved');
    saveSettings();
    this.close();
    this.onSaved(bad);
  }
}
