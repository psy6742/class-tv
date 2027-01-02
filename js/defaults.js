/* defaults.js — 기본 설정값과 가상 예시 자료 (실제 학생·학교 정보 아님) */
import { deepClone } from './util.js';

export const APP_VERSION = '2.0.0';
export const STORAGE_KEY = 'class-tv:v1';

/* 등원 대시보드·학급일지와 같은 날씨·미세먼지 중계 Worker (같은 사용자의 공개 Worker).
   설정에서 다른 주소로 바꾸거나 비울 수 있다. */
export const DEFAULT_WEATHER_PROXY = 'https://twilight-salad-4306.psy6742.workers.dev';
export const DEFAULT_WEATHER_CODE = '09230105';   // 답십리1동 (설정에서 변경)
export const NEIS_DIRECT = 'https://open.neis.go.kr/hub';

export const ZONE_SLOTS = [
  { id: 'gate', name: '정문', emoji: '🚪', cls: 'c1' },
  { id: 'care', name: '돌봄교실', emoji: '🏠', cls: 'c2' },
  { id: 'neul', name: '늘봄교실', emoji: '🌱', cls: 'c3' },
  { id: 'after', name: '방과후교실', emoji: '🎨', cls: 'c4' },
];

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri'];
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
/* v2.0 단색 파스텔 무드 테마 (기본 파스텔·사계절 자동과 함께 기분에 따라 고른다) */
export const MOOD_THEMES = ['butter', 'mint', 'lavender', 'cloud', 'oatmeal'];
export const MOOD_LABEL = { butter: '🧈 버터 크림', mint: '🌿 세이지 민트', lavender: '🫐 라벤더 미스트', cloud: '☁️ 클라우드 그레이', oatmeal: '🥣 오트밀 베이지' };
export const THEME_MODES = ['basic', 'season', ...MOOD_THEMES];
export function isMoodTheme(m) { return MOOD_THEMES.includes(m); }
export const SEASON_LABEL = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };

/** 월(0~11) → 계절: 3~5 봄 · 6~8 여름 · 9~11 가을 · 12~2 겨울 */
export function seasonOfMonth(m) {
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'autumn';
  return 'winter';
}

export const PHASES = ['morning', 'class', 'break', 'lunch', 'cleaning', 'dismissal'];
export const PHASE_NAME = {
  morning: '아침 (등교)',
  'class': '수업 (까만 화면)',
  break: '쉬는 시간',
  lunch: '점심 시간',
  cleaning: '청소 시간',
  dismissal: '하교 시간',
};

/* 가상 예시 학생 20명 (남 10 · 여 10) */
export const SAMPLE_STUDENTS = [
  { no: 1, name: '김민수', gender: 'm' }, { no: 2, name: '이서준', gender: 'm' }, { no: 3, name: '박지우', gender: 'f' }, { no: 4, name: '최하윤', gender: 'f' },
  { no: 5, name: '정우찬', gender: 'm' }, { no: 6, name: '한지민', gender: 'f' }, { no: 7, name: '오은우', gender: 'm' }, { no: 8, name: '서지호', gender: 'm' },
  { no: 9, name: '강서현', gender: 'f' }, { no: 10, name: '윤도현', gender: 'm' }, { no: 11, name: '조하은', gender: 'f' }, { no: 12, name: '송유진', gender: 'm' },
  { no: 13, name: '임채원', gender: 'f' }, { no: 14, name: '한지호', gender: 'm' }, { no: 15, name: '신예린', gender: 'f' }, { no: 16, name: '김도윤', gender: 'm' },
  { no: 17, name: '이하은', gender: 'f' }, { no: 18, name: '박서준', gender: 'm' }, { no: 19, name: '최지민', gender: 'f' }, { no: 20, name: '정예은', gender: 'f' },
];

/** 성별 표기 정리 — '남'·'여'·'남자'·'여자'·m/f → 'm' | 'f' (모르면 '') */
export function normGender(v) {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  if (!s) return '';
  if (['남', '남자', 'm', 'male', 'boy', '♂'].includes(s)) return 'm';
  if (['여', '여자', 'f', 'female', 'girl', '♀'].includes(s)) return 'f';
  return '';
}

/* 가상 예시 하교 구역 */
export const SAMPLE_ZONES = [
  { id: 'gate', name: '정문', emoji: '🚪', members: [
    { name: '김민수', tags: [] }, { name: '이서준', tags: [] }, { name: '박지우', tags: [] },
    { name: '최하윤', tags: [] }, { name: '정우찬', tags: [] }, { name: '한지민', tags: [] },
    { name: '오은우', tags: [] }, { name: '서지호', tags: [] }, { name: '김도윤', tags: [] },
  ] },
  { id: 'care', name: '돌봄교실', emoji: '🏠', members: [
    { name: '강서현', tags: [] }, { name: '윤도현', tags: [] }, { name: '조하은', tags: [] }, { name: '이하은', tags: [] },
  ] },
  { id: 'neul', name: '늘봄교실', emoji: '🌱', members: [
    { name: '송유진', tags: [] }, { name: '임채원', tags: [] }, { name: '박서준', tags: [] },
  ] },
  { id: 'after', name: '방과후교실', emoji: '🎨', members: [
    { name: '한지호', tags: ['영어A', '미술'] }, { name: '신예린', tags: ['영어A'] },
    { name: '최지민', tags: ['미술'] }, { name: '정예은', tags: ['컴퓨터'] },
  ] },
];

const P_ = (start, end) => ({ start, end });

/** 하교 구역 4곳을 정리한다 (배열일 때) */
export function normalizeZones(list) {
  const arr = Array.isArray(list) ? list.slice(0, 4) : [];
  const out = arr.map((z, i) => ({
    id: (z && z.id) || ZONE_SLOTS[i].id,
    name: String((z && z.name) || ZONE_SLOTS[i].name).slice(0, 12),
    emoji: String((z && z.emoji) || ZONE_SLOTS[i].emoji).slice(0, 4),
    members: Array.isArray(z && z.members)
      ? z.members.map(m => (typeof m === 'string' ? { name: m, tags: [] } : { name: String((m && m.name) || ''), tags: Array.isArray(m && m.tags) ? m.tags.slice(0, 4) : [] })).filter(m => m.name)
      : [],
  }));
  while (out.length < 4) out.push({ ...ZONE_SLOTS[out.length], members: [] });
  return out;
}

export function defaultSettings() {
  const weekZones = {};
  DAYS.forEach(d => { weekZones[d] = deepClone(SAMPLE_ZONES); });
  return {
    autoSwitch: true,
    chime: true,
    schedule: {
      dayStart: '08:00',
      periods: [P_('09:00', '09:40'), P_('09:50', '10:30'), P_('10:40', '11:20'), P_('11:30', '12:10'), P_('13:00', '13:40'), P_('13:50', '14:30')],
      lunch: P_('12:10', '13:00'),
      cleaning: P_('', ''),
      dismissal: P_('14:30', '16:30'),
      /* 요일별 하교 시간 (v1.7) — 예전 공통 dismissal 값은 normalizeSettings 가 월~금에 복사한다 */
      dismissalByDay: DAYS.reduce((o, d) => { o[d] = P_('14:30', '16:30'); return o; }, {}),
      timetable: {
        mon: ['국어', '수학', '체육', '과학', '사회', '음악'],
        tue: ['수학', '국어', '영어', '미술', '미술', '창체'],
        wed: ['국어', '사회', '수학', '과학', '체육', '도덕'],
        thu: ['수학', '영어', '국어', '과학', '사회', '음악'],
        fri: ['국어', '수학', '체육', '미술', '음악', '창체'],
      },
      tomorrowSubject: '',
      /* 점심 기본 식사 시간(분) — 점심 시간 밖에서 열거나 초기화할 때 쓰는 기본값 */
      lunchDefault: 20,
      /* 교시·요일별 특별실 (비어 있으면 일반 교실) — 예: mon[1] = '과학실' */
      specialRooms: { mon: ['', '', '', '', '', ''], tue: ['', '', '', '', '', ''], wed: ['', '', '', '', '', ''], thu: ['', '', '', '', '', ''], fri: ['', '', '', '', '', ''] },
      order: PHASES.slice(),
    },
    morning: {
      headline: '아침 할 일 하세요',
      tasks: ['가방 정리', '알림장 확인', '독서'],
    },
    breakTime: {
      line1: '화장실 다녀오고',
      line2: '‘{과목}’ 교과서 준비하세요',
      milk: true,          // 1교시 후 쉬는 시간 우유 급식 문구·그림 (2교시가 특별실 이동이면 이동 준비가 먼저)
    },
    signal: {
      labels: ['자유롭게', '속닥속닥', '조용히!'],
      msgs: ['친구와 [자유롭게] 이야기해요', '옆 친구랑 [작은 목소리로] 이야기해요', '모두 [조용히] 집중해요'],
      level: 'y',
    },
    cleaning: {
      steps: ['책상 위 정리', '쓸기', '닦기', '줄 맞추기'],
      zones: [
        { name: '칠판 · 교탁', names: ['김민수', '이서준'] },
        { name: '앞줄 바닥', names: ['박지우', '최하윤'] },
        { name: '창가 · 사물함', names: ['정우찬', '한지민'] },
        { name: '뒤쪽 바닥', names: ['오은우', '서지호'] },
      ],
      volume: 70,
      showZones: true,
      repeats: 2,
    },
    dismissal: {
      checks: ['책상 속 비우기', '의자 넣기', '알림장·물병 챙기기'],
      showPlaces: true,
    },
    theme: {
      mode: 'basic',       // basic | season | butter | mint | lavender | cloud | oatmeal
      force: '',           // '' | spring | summer | autumn | winter (확인용 강제 계절)
    },
    clock: {
      mode: 'analog',      // analog | digital
      timeFormat: '24',    // '24' | '12' (아침 시계·도구 시계 등 모든 시각 표시)
    },
    pick: {
      odd: 1,              // 홀수 명일 때: 1 = 1인 짝, 3 = 3인 짝
      gender: 'random',    // random | balanced | same
    },
    notice: '내일 체육복 챙기기!',
    students: SAMPLE_STUDENTS.slice(),
    zones: deepClone(SAMPLE_ZONES),
    weekZones,
    meal: {
      officeCode: '',
      schoolCode: '',
      key: '',
      manual: ['현미밥', '콩나물국', '돼지고기불고기', '두부조림', '배추김치', '귤'],
    },
    weather: {
      url: DEFAULT_WEATHER_PROXY,
      code: DEFAULT_WEATHER_CODE,
    },
    noise: {
      mode: 'balloon',
      sens: 1,
    },
    tv: {
      url: '',
      updatedAt: '',
      className: '',
    },
  };
}

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function mergeInto(dst, src) {
  if (!isObj(src)) return dst;
  Object.keys(src).forEach(k => {
    const v = src[k];
    if (isObj(v) && isObj(dst[k])) mergeInto(dst[k], v);
    else if (Array.isArray(v)) dst[k] = deepClone(v);
    else if (v !== undefined) dst[k] = v;
  });
  return dst;
}

/** 저장된 설정을 기본값 위에 얹고 빠진 항목을 채운다 */
export function normalizeSettings(raw) {
  const d = defaultSettings();
  if (!isObj(raw)) return d;
  mergeInto(d, raw);
  // 배열 길이 보정
  if (!Array.isArray(d.schedule.periods) || d.schedule.periods.length !== 6) {
    const p = Array.isArray(d.schedule.periods) ? d.schedule.periods : [];
    d.schedule.periods = Array.from({ length: 6 }, (_, i) => ({ start: (p[i] && p[i].start) || '', end: (p[i] && p[i].end) || '' }));
  }
  for (const k of DAYS) {
    if (!d.schedule.timetable || !Array.isArray(d.schedule.timetable[k])) {
      if (!d.schedule.timetable) d.schedule.timetable = {};
      d.schedule.timetable[k] = ['', '', '', '', '', ''];
    }
    while (d.schedule.timetable[k].length < 6) d.schedule.timetable[k].push('');
    d.schedule.timetable[k] = d.schedule.timetable[k].slice(0, 6);
  }
  if (!Array.isArray(d.schedule.order) || !d.schedule.order.length) d.schedule.order = PHASES.slice();
  d.schedule.order = PHASES.filter(p => d.schedule.order.includes(p));
  if (!Array.isArray(d.morning.tasks)) d.morning.tasks = [];
  d.morning.tasks = d.morning.tasks.slice(0, 4);
  if (!Array.isArray(d.signal.labels) || d.signal.labels.length !== 3) d.signal.labels = ['자유롭게', '속닥속닥', '조용히!'];
  if (!Array.isArray(d.signal.msgs) || d.signal.msgs.length !== 3) d.signal.msgs = ['친구와 [자유롭게] 이야기해요', '옆 친구랑 [작은 목소리로] 이야기해요', '모두 [조용히] 집중해요'];
  if (!['g', 'y', 'r'].includes(d.signal.level)) d.signal.level = 'y';
  if (!Array.isArray(d.students)) d.students = SAMPLE_STUDENTS.slice();
  /* 학생 — 번호·이름·(선택) 성별만 남긴다 (예전 이름만 있는 목록도 그대로) */
  d.students = (Array.isArray(d.students) ? d.students : []).map((s, i) => {
    if (typeof s === 'string') s = { no: i + 1, name: s };
    if (!s || typeof s !== 'object') return null;
    const name = String(s.name == null ? '' : s.name).trim().slice(0, 20);
    if (!name) return null;
    const no = Number(s.no);
    const out = { no: Number.isFinite(no) && no > 0 ? Math.round(no) : i + 1, name };
    const g = normGender(s.gender != null ? s.gender : s.sex);
    if (g) out.gender = g;
    return out;
  }).filter(Boolean);
  if (!d.students.length && !(Array.isArray(raw.students) && raw.students.length === 0)) d.students = SAMPLE_STUDENTS.map(x => ({ ...x }));

  /* 하교 구역 — 예전 단일(zones) 데이터는 월~금 모두에 그대로 이관한다 */
  const rawHasWeek = isObj(raw.weekZones);
  const legacy = normalizeZones(Array.isArray(d.zones) ? d.zones : []);
  const week = {};
  DAYS.forEach(dk => {
    const dayRaw = rawHasWeek ? raw.weekZones[dk] : null;
    if (Array.isArray(dayRaw)) week[dk] = normalizeZones(dayRaw);
    else week[dk] = deepClone(legacy);
  });
  d.weekZones = week;
  d.zones = deepClone(week.mon);

  if (!Array.isArray(d.cleaning.steps)) d.cleaning.steps = [];
  d.cleaning.steps = d.cleaning.steps.slice(0, 4);
  if (!Array.isArray(d.cleaning.zones)) d.cleaning.zones = [];
  d.cleaning.zones = d.cleaning.zones.slice(0, 4).map(z => ({ name: String((z && z.name) || '').slice(0, 16), names: Array.isArray(z && z.names) ? z.names.slice(0, 6).map(String) : [] })).filter(z => z.name);
  if (typeof d.cleaning.showZones !== 'boolean') d.cleaning.showZones = true;
  d.cleaning.repeats = Math.round(clampNum(d.cleaning.repeats, 1, 10));
  if (!Number.isFinite(d.cleaning.repeats)) d.cleaning.repeats = 2;

  if (!Array.isArray(d.dismissal.checks)) d.dismissal.checks = [];
  d.dismissal.checks = d.dismissal.checks.slice(0, 3);
  if (typeof d.dismissal.showPlaces !== 'boolean') d.dismissal.showPlaces = true;

  if (!isObj(d.theme)) d.theme = { mode: 'basic', force: '' };
  if (!['basic', 'season', 'butter', 'mint', 'lavender', 'cloud', 'oatmeal'].includes(d.theme.mode)) d.theme.mode = 'basic';
  if (!['', ...SEASONS].includes(d.theme.force)) d.theme.force = '';
  if (!isObj(d.clock)) d.clock = { mode: 'analog', timeFormat: '24' };
  if (!['analog', 'digital'].includes(d.clock.mode)) d.clock.mode = 'analog';
  if (!['24', '12'].includes(String(d.clock.timeFormat))) d.clock.timeFormat = '24';
  d.clock.timeFormat = String(d.clock.timeFormat);
  if (!isObj(d.pick)) d.pick = { odd: 1, gender: 'random' };
  d.pick.odd = Number(d.pick.odd) === 3 ? 3 : 1;
  if (!['random', 'balanced', 'same'].includes(d.pick.gender)) d.pick.gender = 'random';
  if (typeof d.breakTime.milk !== 'boolean') d.breakTime.milk = true;
  /* 점심 기본 식사 시간 — 10~60분 정수 (예전 저장값·잘못된 값은 20분) */
  {
    const lm = Number(d.schedule.lunchDefault);
    d.schedule.lunchDefault = Number.isFinite(lm) ? Math.round(Math.max(10, Math.min(60, lm))) : 20;
  }

  /* 요일별 하교 시간 — v1.7. 예전 기기의 공통 dismissal(start~end) 하나뿐이면 월~금 모두에 그대로 복사한다 */
  {
    const rawSch = isObj(raw.schedule) ? raw.schedule : {};
    const legacy = isObj(rawSch.dismissal) ? rawSch.dismissal : null;
    const byRaw = isObj(rawSch.dismissalByDay) ? rawSch.dismissalByDay : null;
    const legacyStart = legacy && typeof legacy.start === 'string' ? legacy.start : d.schedule.dismissal.start;
    const legacyEnd = legacy && typeof legacy.end === 'string' ? legacy.end : d.schedule.dismissal.end;
    const by = {};
    DAYS.forEach(dk => {
      const r = byRaw && isObj(byRaw[dk]) ? byRaw[dk] : null;
      by[dk] = {
        start: r && typeof r.start === 'string' ? r.start : legacyStart,
        end: r && typeof r.end === 'string' ? r.end : legacyEnd,
      };
    });
    d.schedule.dismissalByDay = by;
    d.schedule.dismissal = legacy ? { start: legacyStart, end: legacyEnd } : { start: by.mon.start, end: by.mon.end };
  }

  /* 특별실 — 요일별 6칸 문자열로 정리 */
  if (!isObj(d.schedule.specialRooms)) d.schedule.specialRooms = {};
  const srRaw = d.schedule.specialRooms;
  const sr = {};
  DAYS.forEach(dk => {
    const arr = Array.isArray(srRaw[dk]) ? srRaw[dk] : [];
    sr[dk] = Array.from({ length: 6 }, (_, i) => String(arr[i] == null ? '' : arr[i]).trim().slice(0, 12));
  });
  d.schedule.specialRooms = sr;
  // 날씨 배지는 항상 표시 — 예전 저장값의 weather.show 는 쓰지 않는다
  if (d.weather && 'show' in d.weather) delete d.weather.show;

  if (!Array.isArray(d.meal.manual)) d.meal.manual = [];
  if (!['balloon', 'cat', 'popcorn', 'studio', 'db'].includes(d.noise.mode)) d.noise.mode = 'balloon';
  d.noise.sens = Math.max(0.4, Math.min(2.2, Number(d.noise.sens) || 1));
  const vol = Number(d.cleaning.volume);
  d.cleaning.volume = Number.isFinite(vol) ? Math.max(0, Math.min(100, vol)) : 70;
  return d;
}

/* ───────── v1.7 요일별 시간표 도우미 ───────── */
/** 그 요일 시간표에서 ‘과목이 있는 마지막 교시’의 0부터 세는 index.
 *  뒤쪽 빈 교시는 수업이 끝난 것으로 보고, 중간 빈 교시는 있어도 마지막 비어 있지 않은 교시까지만 수업한다.
 *  여섯 교시가 모두 비어 있으면 예전처럼 6교시(마지막 index 5)로 본다. */
export function lastPeriodIndexOf(schedule, dayKey) {
  const tt = schedule && schedule.timetable && Array.isArray(schedule.timetable[dayKey]) ? schedule.timetable[dayKey] : [];
  let last = -1;
  for (let i = 0; i < Math.max(6, tt.length); i++) if (String(tt[i] == null ? '' : tt[i]).trim()) last = i;
  return last >= 0 ? last : 5;
}
/** 그 요일의 하교 시작/종료 시각 — 요일별 값이 없으면 예전 공통 dismissal 값 */
export function dismissalOfDay(schedule, dayKey) {
  const by = schedule && schedule.dismissalByDay;
  const d = by && dayKey ? by[dayKey] : null;
  if (d && typeof d === 'object') return { start: String(d.start == null ? '' : d.start), end: String(d.end == null ? '' : d.end) };
  const leg = schedule && schedule.dismissal;
  return { start: String((leg && leg.start) || ''), end: String((leg && leg.end) || '') };
}

function clampNum(v, a, b) {
  const n = Number(v);
  if (!Number.isFinite(n)) return a;
  return Math.max(a, Math.min(b, n));
}
