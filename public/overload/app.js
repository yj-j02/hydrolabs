import * as cloud from './account.js';
import * as liveBoard from './live-board.js?v=20261209-lv5';

const PRESET_PARTS = ['등', '가슴', '어깨', '하체', '팔', '코어', '전신'];
/* 부위별 운동 목록: 직접 입력하지 않아도 골라 담을 수 있게. w = 중량 운동 여부 */
const EXERCISE_CATALOG = {
  등: [['턱걸이', 0], ['친업', 0], ['인버티드 로우', 0], ['랫풀다운', 1], ['바벨 로우', 1], ['덤벨 로우', 1], ['시티드 케이블 로우', 1], ['데드리프트', 1], ['중량 풀업', 1]],
  가슴: [['푸쉬업', 0], ['딥스', 0], ['다이아몬드 푸쉬업', 0], ['디클라인 푸쉬업', 0], ['벤치프레스', 1], ['인클라인 덤벨 프레스', 1], ['덤벨 플라이', 1], ['케이블 크로스오버', 1], ['중량 딥스', 1]],
  어깨: [['파이크 푸쉬업', 0], ['핸드스탠드 푸쉬업', 0], ['오버헤드 프레스', 1], ['덤벨 숄더 프레스', 1], ['사이드 레터럴 레이즈', 1], ['리어 델트 플라이', 1], ['페이스 풀', 1]],
  하체: [['스쿼트', 0], ['런지', 0], ['불가리안 스플릿 스쿼트', 0], ['카프 레이즈', 0], ['글루트 브릿지', 0], ['바벨 스쿼트', 1], ['레그 프레스', 1], ['루마니안 데드리프트', 1], ['레그 익스텐션', 1], ['레그 컬', 1], ['힙 쓰러스트', 1]],
  팔: [['벤치 딥스', 0], ['친업', 0], ['바벨 컬', 1], ['덤벨 컬', 1], ['해머 컬', 1], ['트라이셉스 푸쉬다운', 1], ['오버헤드 트라이셉스 익스텐션', 1]],
  코어: [['행잉 레그레이즈', 0], ['레그레이즈', 0], ['크런치', 0], ['플랭크', 0], ['러시안 트위스트', 0], ['마운틴 클라이머', 0], ['앱 롤아웃', 0], ['케이블 크런치', 1]],
  전신: [['버피', 0], ['점프 스쿼트', 0], ['케틀벨 스윙', 1], ['클린 앤 프레스', 1], ['스러스터', 1]],
};
const normExName = (n) => String(n || '').toLowerCase().replace(/[\s\-_.·()]+/g, '');

const DEFAULT_EXERCISES = [
  { id: 'pull', name: '턱걸이', base: 4, weighted: false, part: '등' },
  { id: 'push', name: '푸쉬업', base: 8, weighted: false, part: '가슴' },
  { id: 'dip', name: '딥스', base: 5, weighted: false, part: '가슴' },
  { id: 'squat', name: '스쿼트', base: 12, weighted: false, part: '하체' },
  { id: 'weighted', name: '중량 풀업', base: 4, weighted: true, part: '등' },
];

const DEFAULT_PART_BY_ID = Object.fromEntries(DEFAULT_EXERCISES.map((d) => [d.id, d.part]));

const $ = (id) => document.getElementById(id);
const prefix = 'hydro.overload.v1.';
const META_KEY = prefix + 'meta.exercises';
const PLAYER_ID_KEY = prefix + 'playerId';
const NICKNAME_KEY = prefix + 'nickname';
const TIMER_RUN_KEY = prefix + 'timerRun';

const day = () => new Date().toLocaleDateString('sv-SE', cloud.name ? { timeZone: 'Asia/Seoul' } : {});
const escHtml = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function getOrCreatePlayerId() {
  let pid = localStorage.getItem(PLAYER_ID_KEY);
  if (!pid || !/^ov_[a-z0-9_-]{4,40}$/i.test(pid)) {
    const rand = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 14) : Math.random().toString(36).slice(2, 12);
    pid = 'ov_' + rand;
    localStorage.setItem(PLAYER_ID_KEY, pid);
  }
  return pid;
}

function getOrCreateNickname() {
  let nick = localStorage.getItem(NICKNAME_KEY);
  if (!nick || !nick.trim()) {
    nick = '트레이너' + Math.floor(100 + Math.random() * 900);
    localStorage.setItem(NICKNAME_KEY, nick);
  }
  return nick.trim();
}

const myPlayerId = getOrCreatePlayerId();
let myNickname = getOrCreateNickname();

let id = localStorage.getItem(prefix + 'selected') || 'pull';
let today = day();
let target;
let records = {};
let loaded = !cloud.name;
let busy = false;
let displayedBase;
let showAllHistory = false;
let editingLog = null;
let confirmTimer = null;
let rankMode = 'total'; // 'total' | 'today'
const savedView = localStorage.getItem(prefix + 'view');
let viewMode = savedView === 'overview' || savedView === 'community' || savedView === 'calendar' ? savedView : 'exercise';
let calYear = null;
let calMonth = null; // 0-11
let calSelected = null; // YYYY-MM-DD
let calRestoreId = null;
let activePart = localStorage.getItem(prefix + 'part') || 'ALL';
let ovMetric = 'growth'; // 'growth' | 'reps' | 'bars'
let ovGranularity = 'day'; // 'day' | 'month' | 'year'
let ovShareMode = 'sets'; // 'sets' | 'reps'
const ovHiddenIds = new Set();
const GEMINI_KEY_STORAGE = prefix + 'geminiApiKey';
const BODY_PROFILE_KEY = prefix + 'bodyProfile';
const TODAY_ROUTINE_KEY = prefix + 'todayRoutine';
let geminiAdviceState = { loading: false, text: '', error: '', open: false };
let convState = { kind: 'pull', reps: 8, addedKg: 0, compareKg: 10 };
let routineDraftIds = [];
let routineDraftPart = 'ALL';
let lastAutoAdvanced = null;
const rwCustomState = { weighted: false, part: '등', manualWeight: false, manualPart: false, note: '' };
const rtCustomState = { weighted: false, part: '등', manualWeight: false, manualPart: false };

function getBodyProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(BODY_PROFILE_KEY) || 'null');
    if (raw && Number(raw.weight) >= 30) {
      return {
        sex: raw.sex === 'f' ? 'f' : 'm',
        height: raw.height ? Number(raw.height) : null,
        weight: Number(raw.weight),
        targetWeight: raw.targetWeight ? Number(raw.targetWeight) : null,
        experience: ['novice', 'intermediate', 'advanced'].includes(raw.experience) ? raw.experience : 'intermediate',
        smm: raw.smm ? Number(raw.smm) : null,
        bodyFat: raw.bodyFat ? Number(raw.bodyFat) : null,
        configured: Boolean(raw.configured),
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    sex: 'm',
    height: 173,
    weight: 70,
    targetWeight: 70,
    experience: 'intermediate',
    smm: null,
    bodyFat: null,
    configured: false,
  };
}

const BW_KINDS = {
  pull: { tab: '풀업', label: '풀업 · 턱걸이', factor: 0.95, note: '체중에서 매달리는 손·팔뚝 무게 제외 (de Leva 분절 질량)' },
  dip: { tab: '딥스', label: '딥스', factor: 0.95, note: '체중에서 지지하는 손·팔뚝 무게 제외 (de Leva 분절 질량)' },
  squat: { tab: '스쿼트', label: '스쿼트', factor: 0.77, note: '체중에서 발·정강이·허벅지 아래 무게 제외 (de Leva, ExRx 77.05%)' },
  push: { tab: '푸쉬업', label: '푸쉬업', factor: 0.69, note: '표준 자세 평균 (Suprak 2011 & Ebben 2011 평균 ~64-75%)' },
};

function bwKindForExercise(nameOrKind) {
  const s = String(nameOrKind || '').toLowerCase().replace(/\s+/g, '');
  if (/(푸쉬업|푸시업|팔굽|pushup|push)/.test(s)) return 'push';
  if (/(스쿼트|squat)/.test(s)) return 'squat';
  if (/(딥스|딥|dip)/.test(s)) return 'dip';
  return 'pull';
}

function bwFactorForExercise(nameOrKind) {
  return BW_KINDS[bwKindForExercise(nameOrKind)].factor;
}

function oneRmMultiplier(reps) {
  const r = Math.max(1, reps);
  const epley = 1 + r / 30;
  const brzycki = r < 36 ? 36 / (37 - r) : epley;
  if (r <= 12) return (epley + brzycki) / 2;
  const at12 = (1 + 12 / 30 + 36 / 25) / 2;
  return at12 + (r - 12) / 34;
}

function estimateCalisthenics1RM(totalLoad, reps) {
  const r = Number(reps) || 0;
  if (totalLoad <= 0 || r <= 0) return 0;
  if (r === 1) return totalLoad;
  return totalLoad * oneRmMultiplier(r);
}

function estimateRepsForLoad(target1RM, targetLoad) {
  if (target1RM <= 0 || targetLoad <= 0) return 0;
  if (targetLoad >= target1RM) return targetLoad <= target1RM * 1.02 ? 1 : 0;
  const ratio = target1RM / targetLoad;
  let lo = 1;
  let hi = 1000;
  for (let i = 0; i < 50; i += 1) {
    const mid = (lo + hi) / 2;
    if (oneRmMultiplier(mid) < ratio) lo = mid;
    else hi = mid;
  }
  return Math.max(1, Math.round(((lo + hi) / 2) * 10) / 10);
}

function findPairedExercise(ex, list = getExercises()) {
  if (!ex) return null;
  const name = ex.name;
  const wantWeighted = !ex.weighted;
  const isPull = /(풀업|턱걸이|친업|pullup|chinup)/.test(name.replace(/\s+/g, ''));
  const isDip = /(딥스|딥\b|dip)/.test(name.replace(/\s+/g, ''));
  const isPush = /(푸쉬업|푸시업|팔굽|pushup)/.test(name.replace(/\s+/g, ''));
  const isSquat = /(스쿼트|squat)/.test(name.replace(/\s+/g, ''));
  return (
    list.find((other) => {
      if (other.id === ex.id || Boolean(other.weighted) !== wantWeighted) return false;
      const o = other.name.replace(/\s+/g, '');
      if (isPull) return /(풀업|턱걸이|친업|pullup|chinup)/.test(o);
      if (isDip) return /(딥스|딥\b|dip)/.test(o);
      if (isPush) return /(푸쉬업|푸시업|팔굽|pushup)/.test(o);
      if (isSquat) return /(스쿼트|squat)/.test(o);
      return false;
    }) || null
  );
}

function computeScientificPrescription(p) {
  const hM = p.height ? p.height / 100 : null;
  const bmi = hM && p.weight ? Math.round((p.weight / (hM * hM)) * 10) / 10 : null;
  let ffm = null;
  let ffmi = null;
  let normFfmi = null;
  let ffmiTier = null;

  if (p.bodyFat && p.weight) {
    ffm = Math.round(p.weight * (1 - p.bodyFat / 100) * 10) / 10;
    if (hM) {
      ffmi = Math.round((ffm / (hM * hM)) * 10) / 10;
      normFfmi = Math.round((ffmi + 6.3 * (1.8 - hM)) * 10) / 10;
      if (p.sex === 'f') {
        ffmiTier = normFfmi < 14.5 ? '기초(성장 여력 큼)' : normFfmi < 16.5 ? '평균' : normFfmi < 19 ? '우수·중상급' : '최상급 내추럴';
      } else {
        ffmiTier = normFfmi < 18 ? '기초(성장 여력 큼)' : normFfmi < 20 ? '평균' : normFfmi < 22 ? '우수·중상급' : '최상급 내추럴';
      }
    }
  }
  const smmPct = p.smm && p.weight ? Math.round((p.smm / p.weight) * 1000) / 10 : null;

  const deltaKg = p.targetWeight && p.weight ? Math.round((p.targetWeight - p.weight) * 10) / 10 : 0;
  let phase = 'recomp';
  let phaseLabel = '유지 · 체성분 재구성';
  if (deltaKg < -1) {
    phase = 'cut';
    phaseLabel = `체지방 감량 (${deltaKg}kg)`;
  } else if (deltaKg > 1) {
    phase = 'bulk';
    phaseLabel = `근비대 · 증량 (+${deltaKg}kg)`;
  }

  let weeklySets = '10–14세트';
  let intensityPct = '65–80% 1RM';
  let repRange = '8–12회';
  let rirTarget = '1–2 RIR';
  let restTime = '1.5–2.5분';
  const notes = [];

  if (p.experience === 'novice') {
    weeklySets = phase === 'cut' ? '8–10세트' : '9–12세트';
    intensityPct = '60–70% 1RM';
    repRange = '8–12회';
    rirTarget = '2–3 RIR';
    restTime = '1.5–2분';
    notes.push('ACSM 입문자 기준: 실패 지점 직전(2–3 RIR)에서 자세 안정성과 신경계 적응을 우선하세요.');
  } else if (phase === 'cut') {
    weeklySets = '8–12세트 (MEV 유지)';
    intensityPct = '70–85% 1RM';
    repRange = '6–10회';
    rirTarget = '1–3 RIR';
    restTime = '1.5–2.5분';
    notes.push('Helms·Schoenfeld 감량기 가이드: 회복 에너지가 제한되므로 주간 세트 수를 1/3가량 줄이되 중량 강도(70–85%)를 유지해야 근손실을 막습니다.');
  } else if (phase === 'bulk') {
    weeklySets = p.experience === 'advanced' ? '14–20세트' : '12–16세트';
    intensityPct = '65–85% 1RM';
    repRange = '6–12회';
    rirTarget = '0–2 RIR';
    restTime = '1.5–2.5분';
    notes.push('Schoenfeld 근비대 가이드: 잉여 칼로리로 회복력이 높아 부위별 주 12–20세트의 다세트 볼륨과 적극적인 점진적 과부하가 유리합니다.');
    notes.push('세트 간 휴식: 메타분석(Singer 2024)에서 근비대는 60초 초과 시 소폭 유리했고 90초를 넘기면 차이가 거의 없었어요. 복합운동·고중량 세트만 2–3분까지 늘리세요.');
  } else {
    weeklySets = '10–15세트';
    intensityPct = '65–82% 1RM';
    repRange = '6–12회';
    rirTarget = '1–2 RIR';
    restTime = '1.5–2.5분';
    notes.push('ACSM 중·상급 재구성 기준: 부위별 주 2회 빈도로 총 10–15세트를 1–2 RIR 강도로 수행하세요.');
  }

  if (phase === 'cut' && (bmi >= 24 || (p.bodyFat && p.bodyFat >= (p.sex === 'f' ? 28 : 20)))) {
    notes.push(`목표 체중(${p.targetWeight}kg) 감량 진행 시 턱걸이·딥스 체감 부하가 약 ${Math.abs(deltaKg)}kg 줄어 맨몸 횟수가 자연 상승합니다.`);
  }
  if (normFfmi && normFfmi >= (p.sex === 'f' ? 18 : 21)) {
    notes.push(`정규화 FFMI ${normFfmi}(${ffmiTier})로 근육량이 높은 수준입니다. 1.25–2.5kg 미세 증량과 디로드 주기를 병행하세요.`);
  }
  if (smmPct !== null) {
    const smmHigh = p.sex === 'f' ? 37 : 43;
    notes.push(`현재 체중 대비 골격근량 비율은 ${smmPct}%${smmPct >= smmHigh ? ' (우수)' : ' (점진적 근비대 성장 구간)'}입니다.`);
  }

  return {
    profile: p,
    bmi,
    ffm,
    ffmi,
    normFfmi,
    ffmiTier,
    smmPct,
    phase,
    phaseLabel,
    weeklySets,
    intensityPct,
    repRange,
    rirTarget,
    restTime,
    notes,
  };
}

const key = (suffix, exerciseId = id) => prefix + exerciseId + '.' + suffix;
const timerKey = (dateStr) => prefix + 'timer.' + dateStr;
const draftKey = (k) => 'overload.draft.' + cloud.name + '.' + k;
const total = (reps) => reps.reduce((a, b) => a + (Number(b) || 0), 0);

function read(k) {
  if (!cloud.name) return JSON.parse(localStorage.getItem(k) || 'null');
  if (k.includes('.draft.')) return JSON.parse(sessionStorage.getItem(draftKey(k)) || 'null');
  return records[k.slice(prefix.length)] ?? null;
}

function write(k, value) {
  try {
    if (cloud.name) sessionStorage.setItem(draftKey(k), JSON.stringify(value));
    else localStorage.setItem(k, JSON.stringify(value));
    return true;
  } catch {
    showNotice('브라우저 저장 공간을 확인해 주세요.', true);
    return false;
  }
}

function removeDraft(k) {
  if (cloud.name) sessionStorage.removeItem(draftKey(k));
  else localStorage.removeItem(k);
}

function resolveExercisePart(item) {
  const raw = typeof item?.part === 'string' ? item.part.trim() : '';
  if (raw) return raw.slice(0, 16);
  return DEFAULT_PART_BY_ID[item?.id] || '미분류';
}

function getExercises() {
  const stored = read(META_KEY);
  if (Array.isArray(stored?.items)) {
    return stored.items.map((item) => ({ ...item, part: resolveExercisePart(item) }));
  }
  return DEFAULT_EXERCISES.map((item) => ({ ...item }));
}

function allBodyParts(list = getExercises()) {
  const used = new Set(list.map((ex) => ex.part));
  const ordered = [];
  for (const p of PRESET_PARTS) {
    if (used.has(p)) {
      ordered.push(p);
      used.delete(p);
    }
  }
  const rest = [...used].filter((p) => p !== '미분류');
  ordered.push(...rest);
  if (used.has('미분류')) ordered.push('미분류');
  return ordered;
}

function syncPartChips(inputId, chipsId) {
  const val = $(inputId).value.trim();
  for (const chip of $(chipsId).querySelectorAll('.part-chip')) {
    chip.setAttribute('aria-pressed', String(chip.dataset.part === val));
  }
}

function setupPartPicker(inputId, chipsId, currentPart) {
  const list = getExercises();
  const pool = [...new Set([...PRESET_PARTS, ...list.map((ex) => ex.part).filter((p) => p && p !== '미분류')])];
  const container = $(chipsId);
  const input = $(inputId);
  input.value = currentPart || '';
  container.replaceChildren();
  for (const part of pool) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'part-chip';
    btn.dataset.part = part;
    btn.textContent = part;
    btn.setAttribute('aria-pressed', String(part === (currentPart || '')));
    btn.onclick = () => {
      input.value = part;
      syncPartChips(inputId, chipsId);
    };
    container.append(btn);
  }
  input.oninput = () => syncPartChips(inputId, chipsId);
}

function currentExercise() {
  const list = getExercises();
  const found = list.find((ex) => ex.id === id) || list[0];
  if (found && found.id !== id) {
    id = found.id;
    localStorage.setItem(prefix + 'selected', id);
  }
  return found;
}

const isWeighted = () => Boolean(currentExercise()?.weighted);
/* 맨몸 운동에도 '중량+'로 추가 중량(조끼·덤벨 등)을 넣을 수 있게. 종목·날짜별로 켜짐 상태를 기억 */
const extraKgState = {};
function extraOn(exId = id) {
  const k = exId + ':' + today;
  if (k in extraKgState) return extraKgState[k];
  try {
    const v = localStorage.getItem('overload.extrakg.' + k);
    if (v != null) return (extraKgState[k] = v === '1');
  } catch {}
  const rec = read(key('log.' + today, exId)) || read(key('draft.' + today, exId));
  return (extraKgState[k] = Boolean(rec && (Number(rec.kg) > 0 || (rec.kgs || []).some((x) => Number(x) > 0))));
}
function setExtraOn(on, exId = id) {
  const k = exId + ':' + today;
  extraKgState[k] = on;
  try {
    localStorage.setItem('overload.extrakg.' + k, on ? '1' : '0');
  } catch {}
}
const usesKg = () => isWeighted() || extraOn();

const settings = (exerciseId = id) => {
  const ex = getExercises().find((item) => item.id === exerciseId) || { base: 8, weighted: false };
  const baseReps = Number.isFinite(Number(ex.base)) && Number(ex.base) > 0 ? Number(ex.base) : 8;
  return read(key('config', exerciseId)) || { base: baseReps, count: 3, startKg: ex.weighted ? 2.5 : 0, stepKg: 2.5 };
};

function showNotice(text, isError = false, targetEl = $('notice')) {
  if (!targetEl) return;
  targetEl.textContent = text;
  targetEl.classList.toggle('is-error', isError && Boolean(text));
}

function lock(value) {
  busy = value;
  document.querySelector('main').inert = value || !loaded;
  $('account').disabled = value;
  for (const dialog of document.querySelectorAll('dialog')) dialog.inert = value;
}

function status(text) {
  $('syncInfo').textContent = text;
  $('accountStatus').textContent = text;
}

/* ==================== WORKOUT TIMER HELPERS ==================== */
function getTimerRun() {
  try {
    const raw = JSON.parse(localStorage.getItem(TIMER_RUN_KEY) || 'null');
    if (raw && typeof raw === 'object') return raw;
  } catch {}
  return { running: false, date: day(), startedAt: null, baseSeconds: 0 };
}

function saveTimerRun(run) {
  try {
    localStorage.setItem(TIMER_RUN_KEY, JSON.stringify(run));
  } catch {}
}

function getStoredDaySeconds(dateStr) {
  const rec = read(timerKey(dateStr));
  if (rec && Number.isInteger(rec.seconds) && rec.seconds >= 0) return rec.seconds;
  return 0;
}

function getAllStoredTimerDays() {
  const start = prefix + 'timer.';
  const keys = cloud.name ? Object.keys(records).map((k) => prefix + k) : Object.keys(localStorage);
  const map = new Map();
  for (const k of keys) {
    if (!k.startsWith(start)) continue;
    const rec = read(k);
    if (rec && rec.date && Number.isInteger(rec.seconds) && rec.seconds >= 0) {
      map.set(rec.date, rec.seconds);
    }
  }
  return map;
}

function getLiveElapsedForRun(run) {
  if (!run?.running || !run.startedAt) return 0;
  return Math.max(0, Math.floor((Date.now() - Number(run.startedAt)) / 1000));
}

function getTodayWorkoutSeconds() {
  const d = today || day();
  const run = getTimerRun();
  const stored = getStoredDaySeconds(d);
  if (run.date === d) {
    const base = Math.max(stored, Number(run.baseSeconds) || 0);
    return Math.min(86400, base + (run.running ? getLiveElapsedForRun(run) : 0));
  }
  return stored;
}

function getTotalWorkoutSeconds() {
  const d = today || day();
  const dayMap = getAllStoredTimerDays();
  let sum = 0;
  for (const [dt, sec] of dayMap.entries()) {
    if (dt !== d) sum += sec;
  }
  return sum + getTodayWorkoutSeconds();
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
}

function formatHumanDuration(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  if (s < 60) return `${s}초`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return m > 0 ? `${h}시간 ${m}분` : `${h}시간`;
  return rem > 0 ? `${m}분 ${rem}초` : `${m}분`;
}

function rollTimerIfNewDay() {
  const d = day();
  const run = getTimerRun();
  if (run.date && run.date !== d) {
    if (run.running && run.startedAt) {
      const capSec = Math.min(86400, (Number(run.baseSeconds) || 0) + getLiveElapsedForRun(run));
      if (!cloud.name) write(timerKey(run.date), { date: run.date, seconds: capSec });
    }
    saveTimerRun({ running: false, date: d, startedAt: null, baseSeconds: getStoredDaySeconds(d) });
  }
}

async function flushTimerRecord(syncCloud = false) {
  const d = day();
  const sec = getTodayWorkoutSeconds();
  const payload = { date: d, seconds: sec };
  // 흐르는 중에 저장하면 저장값(sec)에 이미 경과 시간이 포함돼 있으므로,
  // 기준점을 지금으로 옮겨 두지 않으면 경과 시간이 한 번 더 더해져 시간이 계속 불어난다.
  const liveRun = getTimerRun();
  if (liveRun.running && liveRun.date === d) {
    saveTimerRun({ ...liveRun, baseSeconds: sec, startedAt: Date.now() });
  }
  if (!cloud.name) {
    write(timerKey(d), payload);
  } else if (syncCloud && loaded && !busy) {
    const base = read(timerKey(d));
    if (JSON.stringify(base) !== JSON.stringify(payload)) {
      await persist(timerKey(d), payload, base);
    }
  }
  return sec;
}

function buildPresenceMeta() {
  const run = getTimerRun();
  const ex = currentExercise();
  const d = today || day();
  const todayAccumulated =
    run.date === d ? Math.max(getStoredDaySeconds(d), Number(run.baseSeconds) || 0) : getStoredDaySeconds(d);
  const pastTotal = Math.max(0, getTotalWorkoutSeconds() - getTodayWorkoutSeconds());
  return {
    player_id: myPlayerId,
    nickname: myNickname,
    exercise: ex?.name || '턱걸이',
    ...livePhaseMeta(),
    working_out: Boolean(run.running && run.date === d),
    started_at: run.running && run.date === d ? run.startedAt : null,
    accumulated_today: todayAccumulated,
    accumulated_total: pastTotal + todayAccumulated,
    updated_at: new Date().toISOString(),
  };
}

/* 지금 무슨 운동을 몇 세트째 하는지 (실시간 목록용) */
function livePhaseMeta() {
  try {
    let exercise;
    let setDone;
    let setTotal;
    // 화면(탭)이 바뀌어도 '지금 하고 있는 운동'은 그대로: 보기 모드와 상관없이 판단
    if (circuitState.open && !circuitState.saved && circuitMembers().length) {
      exercise = `서킷 ${circuitMembers().map((m) => m.name).join('·')}`;
      setTotal = circuitState.rounds.length;
      setDone = [...circuitState.done].filter((k) => k < setTotal).length;
    } else {
      setTotal = target?.reps?.length || document.querySelectorAll('#sets .set-row').length;
      setDone = [...guideDone()].filter((k) => k < setTotal).length;
      exercise = currentExercise()?.name;
    }
    const r = setGuide.rest;
    const resting = Boolean(r && r.endsAt > Date.now());
    const out = { set_done: setDone, set_total: setTotal, resting, rest_ends: resting ? r.endsAt : null };
    if (exercise) out.exercise = exercise;
    return out;
  } catch {
    return {};
  }
}
let livePushT = null;
let livePushHash = '';
function pushLivePresence() {
  clearTimeout(livePushT);
  livePushT = setTimeout(() => {
    const m = buildPresenceMeta();
    const h = JSON.stringify([m.exercise, m.set_done, m.set_total, m.resting, m.rest_ends, m.working_out]);
    if (h === livePushHash) return;
    livePushHash = h;
    liveBoard.updatePresence(m);
    renderCommunity();
  }, 400);
}

function syncPresenceAndBoard({ forceScore = false } = {}) {
  const meta = buildPresenceMeta();
  liveBoard.updatePresence(meta);
  liveBoard.syncWorkoutTimeScore(
    {
      player_id: myPlayerId,
      nickname: myNickname,
      total_seconds: getTotalWorkoutSeconds(),
      today_seconds: getTodayWorkoutSeconds(),
      last_exercise: meta.exercise,
      working_out: meta.working_out,
    },
    { force: forceScore },
  );
}

function renderTimerControls() {
  const run = getTimerRun();
  const running = Boolean(run.running && run.date === today);
  const finished = Boolean(!running && run.finished && run.date === today);
  const todaySec = getTodayWorkoutSeconds();
  const totalSec = getTotalWorkoutSeconds();

  $('timerDisplay').textContent = formatClock(todaySec);
  $('timerTotalSub').textContent = `총 누적 ${formatHumanDuration(totalSec)}`;

  const pill = $('timerStatePill');
  pill.classList.toggle('is-running', running);
  pill.classList.toggle('is-done', finished);
  pill.textContent = running ? '운동 중' : finished ? '✓ 운동 완료' : todaySec > 0 ? '일시정지' : '대기 중';

  const btn = $('timerToggle');
  btn.classList.toggle('is-running', running);
  btn.textContent = running ? '⏸ 일시정지' : finished ? '▶ 다시 운동하기' : todaySec > 0 ? '▶ 이어하기' : '▶ 운동 시작';

  $('timerFinish').hidden = !running && (todaySec <= 0 || finished);
  if ($('timerSummary')) $('timerSummary').hidden = !finished;
}

function computeLiveUserSeconds(u, field = 'accumulated_today') {
  const base = Number(u?.[field]) || 0;
  if (u?.working_out && u?.started_at) {
    const extra = Math.max(0, Math.floor((Date.now() - Number(u.started_at)) / 1000));
    return base + extra;
  }
  return base;
}

function tickLiveClocksOnly() {
  rollTimerIfNewDay();
  for (const el of document.querySelectorAll('[data-rest-ends]')) {
    const left = (Number(el.dataset.restEnds) - Date.now()) / 1000;
    if (left > 0) el.textContent = `휴식 ${fmtRest(left)}`;
    else {
      el.textContent = '세트 중';
      el.className = 'live-user-phase is-set';
      el.removeAttribute('data-rest-ends');
    }
  }
  renderTimerControls();
  tickRest();
  for (const el of document.querySelectorAll('[data-live-clock="1"]')) {
    const base = Number(el.dataset.base || 0);
    const started = el.dataset.started ? Number(el.dataset.started) : null;
    const running = el.dataset.running === '1';
    const cur = running && started ? base + Math.max(0, Math.floor((Date.now() - started) / 1000)) : base;
    el.textContent = el.dataset.format === 'human' ? formatHumanDuration(cur) : formatClock(cur);
  }
}

function renderCommunity() {
  if (!$('communitySection').hidden) renderChat();
  const onlineList = liveBoard.getOnlineUsers();
  const meOnline = buildPresenceMeta();

  // Merge my local live meta cleanly so user immediately sees their own status
  const byId = new Map();
  for (const u of onlineList) {
    if (u?.player_id) byId.set(u.player_id, u);
  }
  byId.set(myPlayerId, meOnline);

  const allConnected = [...byId.values()].sort((a, b) => {
    if (Boolean(b.working_out) !== Boolean(a.working_out)) return b.working_out ? 1 : -1;
    if (a.player_id === myPlayerId) return -1;
    if (b.player_id === myPlayerId) return 1;
    return computeLiveUserSeconds(b) - computeLiveUserSeconds(a);
  });

  const activeWorkouts = allConnected.filter((u) => u.working_out);
  const activeCount = activeWorkouts.length;

  const pill = $('liveCountPill');
  pill.classList.toggle('has-active', activeCount > 0);
  $('liveCountText').textContent = activeCount > 0 ? `${activeCount}명 운동 중` : `${allConnected.length}명 접속 중`;
  $('liveActiveBadge').textContent = `${activeCount}명 운동 중`;
  $('editNicknameBtn').textContent = `닉네임 · ${myNickname}`;

  const rt = liveBoard.getRtStatus();
  const rtNote = rt === 'SUBSCRIBED' ? '' : rt === 'connecting' ? '<div class="rt-note">실시간 서버에 연결하는 중…</div>' : `<div class="rt-note is-bad">실시간 서버에 연결되지 않았어요 (${escHtml(rt)}). 다른 사람과 접속·채팅이 안 보일 수 있어요. 새로고침해 보세요.</div>`;
  $('liveActiveBadge').textContent = `${activeCount}명 운동 중 · ${allConnected.length}명 접속`;
  if (!allConnected.length) {
    $('liveUsersList').innerHTML = `${rtNote}<div class="empty">아직 접속한 사람이 없어요.</div>`;
  } else {
    // 운동 중인 사람 먼저, 그다음 접속만 한 사람
    $('liveUsersList').innerHTML = rtNote + allConnected
      .slice(0, 12)
      .map((u) => {
        const isMe = u.player_id === myPlayerId;
        const sec = computeLiveUserSeconds(u, 'accumulated_today');
        if (!u.working_out) {
          return `
          <div class="live-user-row is-idle${isMe ? ' is-me' : ''}">
            <div class="live-user-left">
              <span class="live-user-dot is-idle"></span>
              <span class="live-user-name">${escHtml(u.nickname)}${isMe ? ' (나)' : ''}</span>
              <span class="live-user-ex">접속 중</span>
            </div>
            <span class="live-user-time is-idle">${sec > 0 ? `오늘 ${formatClock(sec)}` : '대기'}</span>
          </div>`;
        }
        return `
          <div class="live-user-row${isMe ? ' is-me' : ''}">
            <div class="live-user-left">
              <span class="live-user-dot"></span>
              <span class="live-user-name">${escHtml(u.nickname)}${isMe ? ' (나)' : ''}</span>
              <span class="live-user-ex">${escHtml(u.exercise || '운동 중')}${Number(u.set_total) > 0 ? ` · <b>${Math.min(Number(u.set_total), (Number(u.set_done) || 0) + (u.resting ? 0 : 1))}/${Number(u.set_total)}세트</b>` : ''}</span>
              ${u.resting && u.rest_ends && Number(u.rest_ends) > Date.now() ? `<span class="live-user-phase is-rest" data-rest-ends="${Number(u.rest_ends)}">휴식 ${fmtRest((Number(u.rest_ends) - Date.now()) / 1000)}</span>` : Number(u.set_total) > 0 ? '<span class="live-user-phase is-set">세트 중</span>' : ''}
            </div>
            <span class="live-user-time" data-live-clock="1" data-base="${Number(u.accumulated_today) || 0}" data-started="${u.started_at || ''}" data-running="${u.working_out ? '1' : '0'}">${formatClock(sec)}</span>
          </div>
        `;
      })
      .join('');
  }

  // Merge DB ranking + live online users + my local progress
  const rankMap = new Map();
  for (const row of liveBoard.getLeaderboardRows()) {
    rankMap.set(row.player_id, {
      player_id: row.player_id,
      nickname: row.nickname,
      total_seconds: Number(row.total_seconds) || 0,
      today_seconds: Number(row.today_seconds) || 0,
      last_exercise: row.last_exercise || '',
      working_out: false,
      started_at: null,
      accumulated_today: Number(row.today_seconds) || 0,
      accumulated_total: Number(row.total_seconds) || 0,
    });
  }
  for (const u of allConnected) {
    if (liveBoard.isExcludedName(u.nickname) && u.player_id !== myPlayerId) continue;
    const prev = rankMap.get(u.player_id);
    const liveTotal = computeLiveUserSeconds(u, 'accumulated_total');
    const liveToday = computeLiveUserSeconds(u, 'accumulated_today');
    rankMap.set(u.player_id, {
      player_id: u.player_id,
      nickname: u.nickname,
      total_seconds: Math.max(prev?.total_seconds || 0, liveTotal),
      today_seconds: Math.max(prev?.today_seconds || 0, liveToday),
      last_exercise: u.exercise || prev?.last_exercise || '',
      working_out: Boolean(u.working_out),
      started_at: u.started_at || null,
      accumulated_today: Math.max(prev?.today_seconds || 0, Number(u.accumulated_today) || 0),
      accumulated_total: Math.max(prev?.total_seconds || 0, Number(u.accumulated_total) || 0),
    });
  }

  const metricField = rankMode === 'today' ? 'accumulated_today' : 'accumulated_total';
  const sortedRanks = [...rankMap.values()]
    .map((item) => ({
      ...item,
      sortSeconds: item.working_out && item.started_at ? computeLiveUserSeconds(item, metricField) : item[metricField],
    }))
    .sort((a, b) => b.sortSeconds - a.sortSeconds || (a.player_id === myPlayerId ? -1 : 1));

  if (!sortedRanks.length) {
    $('rankingList').innerHTML = '<div class="empty">아직 운동 시간 기록이 없어요.</div>';
  } else {
    $('rankingList').innerHTML = sortedRanks
      .slice(0, 10)
      .map((item, idx) => {
        const isMe = item.player_id === myPlayerId;
        const topClass = idx === 0 ? ' is-top1' : idx === 1 ? ' is-top2' : idx === 2 ? ' is-top3' : '';
        const baseSec = Number(item[metricField]) || 0;
        const liveAttr = item.working_out
          ? `data-live-clock="1" data-format="human" data-base="${baseSec}" data-started="${item.started_at || ''}" data-running="1"`
          : '';
        return `
          <div class="rank-row${topClass}${isMe ? ' is-me' : ''}">
            <div class="rank-left">
              <span class="rank-num">${idx + 1}</span>
              <div style="min-width:0">
                <div class="rank-name">${escHtml(item.nickname)}${isMe ? ' (나)' : ''}${item.working_out ? ' · 🟢 운동 중' : ''}</div>
                <div class="rank-meta">${escHtml(item.last_exercise || '기본 운동')}</div>
              </div>
            </div>
            <div class="rank-right">
              <span class="rank-duration" ${liveAttr}>${formatHumanDuration(item.sortSeconds)}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  const dbState = liveBoard.getDbState();
  if (liveBoard.isExcludedName(myNickname)) {
    $('rankingStatusNote').textContent = '현재 닉네임(테스터/관리자 등)은 전체 공개 랭킹에서 제외됩니다. 닉네임을 변경해 보세요.';
  } else if (dbState === 'missing_table') {
    $('rankingStatusNote').textContent = '실시간 접속자 및 현재 세션 운동시간 기준으로 표시 중입니다 (전체 서버 누적 저장을 위해 Supabase overload_leaderboard 테이블 생성 필요).';
  } else if (dbState === 'ok') {
    $('rankingStatusNote').textContent = `${rankMode === 'today' ? '오늘' : '전체 누적'} 운동시간 기준 서버 실시간 순위입니다.`;
  } else {
    $('rankingStatusNote').textContent = '실시간 접속자 운동 현황과 내 운동시간 기록을 동기화하고 있어요.';
  }
}

/* ==================== WORKOUT LOGS & UI ==================== */
function sessionsFor(exerciseId = id) {
  const start = prefix + exerciseId + '.log.';
  const keys = cloud.name ? Object.keys(records).map((k) => prefix + k) : Object.keys(localStorage);
  return keys
    .filter((k) => k.startsWith(start))
    .sort()
    .map((k) => read(k))
    .filter(Boolean);
}

function syncEffortUI(hiddenId, groupId, value) {
  $(hiddenId).value = value || '';
  const group = $(groupId);
  group.classList.remove('needs-attention');
  for (const btn of group.querySelectorAll('.effort-btn')) {
    btn.setAttribute('aria-pressed', btn.dataset.effort === value ? 'true' : 'false');
  }
}

function syncWeightedTypeUI(hiddenId, groupId, weightGroupId, weighted) {
  $(hiddenId).value = weighted ? '1' : '0';
  $(weightGroupId).hidden = !weighted;
  for (const btn of $(groupId).querySelectorAll('.effort-btn')) {
    btn.setAttribute('aria-pressed', (btn.dataset.weighted === '1') === Boolean(weighted) ? 'true' : 'false');
  }
}

function clearDeleteConfirmations() {
  clearTimeout(confirmTimer);
  for (const btn of document.querySelectorAll('[data-confirm="1"]')) {
    btn.dataset.confirm = '0';
    btn.classList.remove('is-confirming');
    if (btn.id === 'deleteToday') btn.textContent = '오늘 기록 삭제';
    else if (btn.id === 'deleteEditLog') btn.textContent = '기록 삭제';
    else if (btn.id === 'deleteExercise') btn.textContent = '운동 삭제';
    else btn.textContent = '삭제';
  }
}

function armTwoStepConfirm(btn, defaultLabel, confirmLabel, onConfirm) {
  if (btn.dataset.confirm === '1') {
    clearDeleteConfirmations();
    onConfirm();
    return;
  }
  clearDeleteConfirmations();
  btn.dataset.confirm = '1';
  btn.classList.add('is-confirming');
  btn.textContent = confirmLabel;
  confirmTimer = setTimeout(() => {
    btn.dataset.confirm = '0';
    btn.classList.remove('is-confirming');
    btn.textContent = defaultLabel;
  }, 3500);
}

async function refresh() {
  if (!cloud.name || busy) return;
  lock(true);
  try {
    records = (await cloud.download()).records;
    loaded = true;
    render();
    status(cloud.name + ' · 계정 기록 동기화됨');
  } catch (e) {
    status(e.message);
  } finally {
    lock(false);
  }
}

async function persistMany(entries) {
  if (!cloud.name) {
    for (const { fullKey, value } of entries) {
      if (value === null) localStorage.removeItem(fullKey);
      else if (!write(fullKey, value)) return false;
    }
    return true;
  }
  if (!loaded || busy) return false;
  lock(true);
  try {
    const updates = entries.map(({ fullKey, value, base }) => ({
      key: fullKey.slice(prefix.length),
      value,
      base,
    }));
    records = (await cloud.mergeMany(updates)).records;
    status(cloud.name + ' · 계정에 저장됨');
    return true;
  } catch (e) {
    if (e.conflict) {
      try {
        records = (await cloud.download()).records;
      } catch (retryError) {
        status(retryError.message);
        return false;
      }
      const draft = read(key('draft.' + today));
      const todayShortKey = key('log.' + today).slice(prefix.length);
      if (draft && entries.some((entry) => entry.fullKey.includes('.log.'))) {
        write(key('draft.' + today), { ...draft, base: records[todayShortKey] ?? null });
      }
      if ($('config').open) $('config').close();
      if ($('addExerciseDialog').open) $('addExerciseDialog').close();
      if ($('editLogDialog').open) $('editLogDialog').close();
      render();
    }
    showNotice(e.message, true);
    status(e.message);
    return false;
  } finally {
    lock(false);
  }
}

async function persist(k, value, base) {
  return persistMany([{ fullKey: k, value, base }]);
}

/* 운동 종류별 '빠듯(0–1회)' 진행 규칙
   - 고립·코어(컬·레이즈·레그레이즈 등): 무게보다 횟수로 늘리는 게 현실적 → 2번 연속이면 +1회
     (Plotkin 2022: 횟수를 늘려도 무게를 늘린 것과 비슷한 근비대·근력 향상)
   - 맨몸 복합(턱걸이·딥스·푸쉬업·스쿼트 등): 3번 연속이면 +1회 (근비대는 0–1회 남기고 끝내도 충분: Refalo 2023, Robinson 2024)
   - 중량 복합(벤치·스쿼트·데드 등): 2번 연속이면 +1회, 목표+2회를 넘기면 무게 +단위 (ACSM 2009: 목표보다 1–2회 더 하면 2–10% 증량) */
function progressionProfile(name, weighted) {
  const n = normExName(name);
  if (/(레그레이즈|크런치|플랭크|트위스트|롤아웃|컬|레터럴|레이즈|익스텐션|푸쉬다운|플라이|카프|브릿지|페이스풀|크로스오버)/.test(n)) {
    return { kind: 'iso', n: 2, label: '고립·코어 운동', cite: 'Plotkin 2022(횟수를 늘려도 무게를 늘린 것과 비슷한 근비대 효과)' };
  }
  if (weighted) {
    return { kind: 'wcomp', n: 2, label: '중량 복합 운동', cite: 'ACSM 2009(목표보다 1–2회 더 하면 2–10% 증량) · Helms 2016(RIR 기반 자동 조절)' };
  }
  return { kind: 'bw', n: 3, label: '맨몸 복합 운동', cite: 'Refalo 2023 · Robinson 2024(0–1회 남기고 끝내도 근비대 자극 충분) · Plotkin 2022(횟수 증가도 유효)' };
}

function recommend(config, history, weighted = isWeighted(), exObj = currentExercise()) {
  const last = history.at(-1);
  const initial = Array(config.count).fill(config.base);
  if (!last) {
    // If starting a weighted calisthenics exercise and its paired bodyweight exercise has logs, compute scientific starting target
    if (weighted && exObj) {
      const pairEx = findPairedExercise(exObj);
      if (pairEx) {
        const pairLogs = sessionsFor(pairEx.id);
        const pairLast = pairLogs.at(-1);
        if (pairLast && pairLast.reps?.length) {
          const bw = getBodyProfile().weight;
          const bf = bwFactorForExercise(pairEx.name);
          const avgPairRep = Math.max(1, Math.round(total(pairLast.reps) / pairLast.reps.length));
          const oneRm = estimateCalisthenics1RM(bw * bf, avgPairRep);
          const stepKg = config.startKg > 0 ? config.startKg : 5;
          const eqReps = Math.round(estimateRepsForLoad(oneRm, bw * bf + stepKg));
          if (eqReps >= 1 && oneRm > bw * bf + stepKg) {
            const safeReps = Math.max(2, Math.min(15, eqReps));
            return {
              reps: Array(config.count).fill(safeReps),
              kg: stepKg,
              reason: `기존 '${pairEx.name}'(평균 ${avgPairRep}회 · 체중 ${bw}kg 기준 추정 1RM ${Math.round(oneRm)}kg)에서 +${stepKg}kg 중량으로 과학 환산한 시작 목표예요.`,
            };
          }
        }
      }
    }
    return {
      reps: initial,
      kg: weighted ? config.startKg : 0,
      reason: '첫 운동의 시작값이에요. 평소 가능한 횟수와 세트 수로 기준을 맞춰 주세요.',
    };
  }
  const kg = weighted ? last.kg : 0;
  const reps = initial.map((n, i) => last.goal[i] ?? n);
  const achieved = (record, goals) => goals.every((n, i) => record.reps[i] >= n);
  if (!achieved(last, reps)) {
    const prev = history.at(-2);
    if (prev && prev.kg === kg && !achieved(prev, prev.goal)) {
      return {
        reps: reps.map((n, i) => Math.max(1, Math.min(n, last.reps[i] ?? n))),
        kg,
        reason: '두 번 연속 목표를 채우지 못해 최근 완료한 횟수에 맞췄어요.',
      };
    }
    return { reps, kg, reason: '지난번에 남은 반복이 있어요. 같은 목표에 다시 도전해요.' };
  }
  if (last.effort !== 'room') {
    // '0–1회 더 가능'(RIR 0–1): 근비대 자극은 이미 충분한 강도 (Refalo 2023 · Robinson 2024 메타분석).
    // 다만 계속 같은 목표면 정체되므로 운동 종류별 규칙으로 천천히 올린다.
    const prof = progressionProfile(exObj?.name, weighted);
    // ① 빠듯했어도 모든 세트에서 목표보다 1회 이상 더 했으면 → 한 횟수를 새 목표로 (ACSM 2009: 목표보다 1–2회 더 하면 진행)
    const over = last.reps.length === reps.length && reps.every((n, i) => (last.reps[i] ?? 0) >= n + 1);
    if (over) {
      const next = reps.map((n, i) => Math.min(100, last.reps[i]));
      if (weighted && Math.min(...next) >= Math.max(8, config.base) + 2 && kg + config.stepKg <= 300) {
        return { reps: initial, kg: Math.round((kg + config.stepKg) * 100) / 100, reason: `빠듯했지만 모든 세트에서 목표보다 2회 이상 더 했어요. ${prof.label}은 이럴 때 무게를 올려요(+${config.stepKg}kg). 근거: ${prof.cite}` };
      }
      return { reps: next, kg, reason: `빠듯했지만 모든 세트에서 목표보다 더 했어요. 실제 한 횟수를 새 목표로 잡아요. 근거: ACSM 2009(목표보다 1–2회 더 하면 진행)` };
    }
    // ② 같은 목표를 '빠듯'으로 연속 N번 다 채웠으면 1회만 올린다 (N은 운동 종류별)
    let streak = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      const r = history[i];
      const sameGoal = JSON.stringify(r.goal) === JSON.stringify(last.goal) && (Number(r.kg) || 0) === (Number(last.kg) || 0);
      if (r.effort === 'hard' && sameGoal && achieved(r, r.goal)) streak++;
      else break;
    }
    if (streak >= prof.n) {
      const j = reps.indexOf(Math.min(...reps));
      if (reps[j] < 100) {
        reps[j]++;
        return { reps, kg, reason: `같은 목표를 ${streak}번 연속 빠듯하게 다 채웠어요. ${prof.label}은 ${prof.n}번이면 적응한 것으로 보고 ${j + 1}세트에 1회만 더해요. 근거: ${prof.cite}` };
      }
    }
    const left = prof.n - streak;
    return {
      reps,
      kg,
      reason: `지난 운동은 마지막 세트가 빠듯했어요. 이번엔 같은 목표를 유지해요.${streak >= 1 && left > 0 ? ` (${prof.label}: 같은 목표를 ${left}번 더 다 채우면 1회 올려요)` : ''}`,
    };
  }
  reps.forEach((n, i) => {
    reps[i] = Math.min(100, Math.max(n, last.reps[i]));
  });
  if (weighted && Math.min(...reps) >= Math.max(8, config.base) && kg + config.stepKg <= 300) {
    return {
      reps: initial,
      kg: Math.round((kg + config.stepKg) * 100) / 100,
      reason: '모든 세트에서 상단 목표를 여유 있게 달성해 설정한 단위만큼 증량했어요.',
    };
  }
  const i = reps.indexOf(Math.min(...reps));
  if (reps[i] >= 100) return { reps, kg, reason: '설정 가능한 반복 상한에 도달해 목표를 유지해요.' };
  reps[i]++;
  return { reps, kg, reason: '지난 목표를 달성하고 2회 이상 여유가 있어 한 세트에 1회를 더했어요.' };
}

/* 세트별 중량: 기록에 kgs가 없으면(예전 기록) 전 세트가 같은 kg였던 것으로 본다 */
function kgsFor(rec) {
  const n = rec?.reps?.length || 0;
  if (Array.isArray(rec?.kgs) && rec.kgs.length === n) return rec.kgs.map(Number);
  return Array.from({ length: n }, () => Number(rec?.kg) || 0);
}
function fmtKgs(rec) {
  const ks = kgsFor(rec);
  if (!ks.length || ks.every((k) => k === ks[0])) return `+${ks[0] ?? rec?.kg ?? 0} kg`;
  return `+${ks.join(' / ')} kg`;
}
const maxKg = (arr, fallback = 0) => {
  const nums = (arr || []).map(Number).filter((n) => Number.isFinite(n));
  return nums.length ? Math.max(...nums) : Number(fallback) || 0;
};

function renderSetRows(container, goals, actualReps, kgOpts) {
  const wk = kgOpts?.weighted;
  container.innerHTML = goals
    .map((goalCount, i) => {
      const val = actualReps?.[i] ?? '';
      const met = val !== '' && Number(val) >= goalCount;
      const kgVal = wk ? kgOpts.kgs?.[i] ?? kgOpts.base ?? 0 : '';
      const kgLine = wk
        ? `<div class="set-kg-line">
            <span class="set-kg-label">${kgOpts.extra ? '추가 중량' : '중량'}</span>
            <div class="stepper">
              <button type="button" class="step-btn" data-step="-2.5" aria-label="${i + 1}세트 중량 2.5kg 줄이기">−</button>
              <input class="set-kg-input" data-prev="${kgVal}" aria-label="${i + 1}세트 중량" type="number" min="0" max="300" step="0.25" inputmode="decimal" required value="${kgVal}">
              <span class="unit">kg</span>
              <button type="button" class="step-btn" data-step="2.5" aria-label="${i + 1}세트 중량 2.5kg 늘리기">＋</button>
            </div>
          </div>`
        : '';
      return `
        <div class="set-row${met ? ' is-met' : ''}${wk ? ' has-kg' : ''}">
          <div class="set-meta">
            <span class="set-num">${i + 1}세트</span>
            <span class="set-goal-chip">목표 ${goalCount}회</span>
          </div>
          <div class="stepper">
            <button type="button" class="step-btn" data-step="-1" aria-label="${i + 1}세트 1회 빼기">−</button>
            <input class="rep-input" aria-label="${i + 1}세트 실제 반복 수" type="number" min="0" max="999" required inputmode="numeric" placeholder="0" value="${val}">
            <span class="unit">회</span>
            <button type="button" class="step-btn" data-step="1" aria-label="${i + 1}세트 1회 더하기">＋</button>
          </div>
          ${kgLine}
        </div>
      `;
    })
    .join('');
}

function renderWeightControl(container, inputId, value) {
  if (!isWeighted()) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = `
    <div class="load-box">
      <span class="load-label">기본 중량 <small class="load-hint">세트별 수정 가능</small></span>
      <div class="stepper">
        <button type="button" class="step-btn" data-step="-0.25" aria-label="중량 0.25kg 줄이기">−</button>
        <input id="${inputId}" data-prev="${value ?? 0}" required type="number" min="0" max="300" step="0.25" inputmode="decimal" value="${value ?? 0}">
        <span class="unit">kg</span>
        <button type="button" class="step-btn" data-step="0.25" aria-label="중량 0.25kg 늘리기">＋</button>
      </div>
    </div>
  `;
}

function updateSessionVolume() {
  const inputs = [...document.querySelectorAll('#sets input.rep-input')];
  const currentTotal = inputs.reduce((sum, el) => sum + (Number(el.value) || 0), 0);
  const targetTotal = total(target.reps);
  $('sessionVolume').textContent = `현재 ${currentTotal}회 / 목표 ${targetTotal}회`;
  inputs.forEach((el, idx) => {
    const row = el.closest('.set-row');
    const met = el.value !== '' && Number(el.value) >= target.reps[idx];
    row.classList.toggle('is-met', met);
  });
}

function attachStepperBehavior(container, onChange) {
  container.onclick = (e) => {
    const btn = e.target.closest('.step-btn');
    if (!btn) return;
    const step = Number(btn.dataset.step);
    const input = btn.parentElement.querySelector('input');
    const min = Number(input.min || 0);
    const max = Number(input.max || 999);
    const raw = input.value === '' ? 0 : Number(input.value);
    const next = Math.min(max, Math.max(min, Math.round((raw + step) * 100) / 100));
    input.value = String(next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    onChange?.();
  };
}

function drawProgress(logs) {
  if (!logs.length) {
    $('trend').innerHTML = '<p class="empty">첫 세션을 저장하면 총 반복 수의 변화가 여기에 보여요.</p>';
    $('historyCount').textContent = '아직 저장된 기록이 없어요';
    $('toggleAllHistory').hidden = true;
    $('history').innerHTML = '<p class="empty">아직 저장한 운동이 없어요.</p>';
    return;
  }

  const weighted = isWeighted();
  const last = logs.at(-1);
  const prev = logs.at(-2);
  const comparable = logs.filter((r) => r.kg === last.kg && r.reps.length === last.reps.length);
  const sample = comparable.slice(-7);
  const peak = Math.max(1, ...sample.map((r) => total(r.reps)));
  const difference = total(last.reps) - (comparable.length > 1 ? total(comparable.at(-2).reps) : 0);
  const changed = weighted && prev && last.kg !== prev.kg;
  const signed = (n) => (n > 0 ? '+' : '') + n;
  const headline = changed
    ? '중량 ' + signed(Math.round((last.kg - prev.kg) * 100) / 100) + ' kg'
    : comparable.length < 2
      ? '첫 비교 기준'
      : difference === 0
        ? '반복 수 유지'
        : '총 반복 ' + signed(difference) + '회';

  $('trend').innerHTML = `
    <div class="kpi">${headline}</div>
    <p class="kpi-sub">${last.reps.length}세트 · ${weighted ? (kgsFor(last).every((k) => k === kgsFor(last)[0]) ? last.kg + ' kg' : kgsFor(last).join('/') + ' kg') : '맨몸'}에서의 총 반복 수</p>
    <div class="plot">
      ${sample
        .map((r, idx) => {
          const repsSum = total(r.reps);
          const height = Math.max(6, Math.round((68 * repsSum) / peak));
          const latestClass = idx === sample.length - 1 ? ' is-latest' : '';
          return `
            <div class="bar${latestClass}">
              <span class="bar-val">${repsSum}</span>
              <i class="bar-fill" style="height:${height}px"></i>
              <span class="bar-date">${r.date.slice(5).replace('-', '/')}</span>
            </div>
          `;
        })
        .join('')}
    </div>
  `;

  const ordered = [...logs].reverse();
  const visible = showAllHistory ? ordered : ordered.slice(0, 5);
  $('historyCount').textContent = `총 ${logs.length}개의 세션 기록`;
  $('toggleAllHistory').hidden = logs.length <= 5;
  $('toggleAllHistory').textContent = showAllHistory ? '최근 5개만' : `전체 보기 (${logs.length})`;

  $('history').innerHTML = `
    <div class="history-list">
      ${visible
        .map(
          (r) => `
          <div class="history-item">
            <div class="history-top">
              <div>
                <div class="history-date-row">
                  <span class="history-date">${r.date}</span>
                  ${r.date === today ? '<span class="history-pill is-today">오늘</span>' : ''}
                  <span class="history-pill ${r.effort === 'room' ? 'is-room' : 'is-hard'}">
                    ${r.effort === 'room' ? '여유 2+' : '빠듯 0–1'}
                  </span>
                </div>
                <p class="history-sub">${weighted || Number(r.kg) > 0 ? fmtKgs(r) : '맨몸'} · ${r.reps.length}세트${r.restSec ? ' · 휴식 ' + fmtRest(r.restSec) : ''}</p>
              </div>
              <div class="history-reps">
                <strong>${r.reps.join(' · ')}회</strong>
                <small>총 ${total(r.reps)}회</small>
              </div>
            </div>
            <div class="history-actions">
              <button type="button" class="mini-btn" data-action="edit" data-date="${r.date}">수정</button>
              <button type="button" class="mini-btn is-danger" data-action="delete" data-date="${r.date}">삭제</button>
            </div>
          </div>
        `,
        )
        .join('')}
    </div>
  `;
}

const OV_COLORS = ['#3182f6', '#00b46b', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#ec4899', '#14b8a6', '#6366f1', '#84cc16'];
const PART_COLORS = {
  등: '#3182f6',
  가슴: '#f59e0b',
  하체: '#00b46b',
  어깨: '#8b5cf6',
  팔: '#ec4899',
  코어: '#06b6d4',
  전신: '#6366f1',
};

function partColorFor(part, fallbackIdx = 0) {
  return PART_COLORS[part] || OV_COLORS[fallbackIdx % OV_COLORS.length];
}

function sessionStrengthScore(rec, weighted) {
  if (!weighted) return total(rec?.reps || []);
  const ks = kgsFor(rec);
  return (rec?.reps || []).reduce((sum, n, i) => sum + (Number(n) || 0) * (1 + (ks[i] || 0) * 0.05), 0);
}

function buildSparklineSvg(logs, weighted, color) {
  const sample = logs.slice(-7);
  if (!sample.length) {
    return '<div class="ov-spark-empty">기록 대기 중</div>';
  }
  const vals = sample.map((r) => sessionStrengthScore(r, weighted));
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(1, max - min);
  const w = 120;
  const h = 38;
  const padX = 5;
  const padY = 6;
  const pts = vals.map((v, i) => {
    const x = sample.length === 1 ? w / 2 : padX + (i / (sample.length - 1)) * (w - padX * 2);
    const y = sample.length === 1 ? h / 2 : padY + (1 - (v - min) / span) * (h - padY * 2);
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  });
  const line = pts.map(([x, y]) => `${x},${y}`).join(' ');
  const dots = pts
    .map(([x, y], i) => {
      const isLast = i === pts.length - 1;
      return `<circle cx="${x}" cy="${y}" r="${isLast ? 2.4 : 1.6}" fill="${isLast ? color : '#ffffff'}" stroke="${isLast ? '#ffffff' : color}" stroke-width="${isLast ? 1 : 1.3}"/>`;
    })
    .join('');
  return `
    <svg class="ov-spark-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      ${pts.length > 1 ? `<polyline fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${line}"/>` : ''}
      ${dots}
    </svg>
  `;
}

function aggregateSeriesPoints(logs, weighted, granularity) {
  if (!logs.length) return [];
  if (granularity === 'day') {
    const baseScore = Math.max(1, sessionStrengthScore(logs[0], weighted));
    return logs.map((r) => {
      const sc = sessionStrengthScore(r, weighted);
      return {
        key: r.date,
        label: r.date.slice(5).replace('-', '/'),
        reps: total(r.reps),
        kg: weighted ? Number(r.kg) || 0 : 0,
        pct: Math.round((sc / baseScore) * 100),
        sessions: 1,
      };
    });
  }

  const buckets = new Map();
  for (const r of logs) {
    const bucketKey = granularity === 'month' ? r.date.slice(0, 7) : r.date.slice(0, 4);
    const sc = sessionStrengthScore(r, weighted);
    const reps = total(r.reps);
    const kg = weighted ? Number(r.kg) || 0 : 0;
    const prev = buckets.get(bucketKey);
    if (!prev) {
      buckets.set(bucketKey, { scoreSum: sc, repsSum: reps, maxKg: kg, count: 1 });
    } else {
      prev.scoreSum += sc;
      prev.repsSum += reps;
      prev.maxKg = Math.max(prev.maxKg, kg);
      prev.count += 1;
    }
  }

  const orderedKeys = [...buckets.keys()].sort();
  const firstAvg = Math.max(1, buckets.get(orderedKeys[0]).scoreSum / buckets.get(orderedKeys[0]).count);
  return orderedKeys.map((k) => {
    const b = buckets.get(k);
    const avgScore = b.scoreSum / b.count;
    return {
      key: k,
      label: granularity === 'month' ? k.slice(2).replace('-', '/') : k,
      reps: b.repsSum,
      kg: b.maxKg,
      pct: Math.round((avgScore / firstAvg) * 100),
      sessions: b.count,
    };
  });
}

function diffDaysBetween(olderIso, newerIso) {
  const [y1, m1, d1] = olderIso.split('-').map(Number);
  const [y2, m2, d2] = newerIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(0, Math.round((t2 - t1) / 86400000));
}

function renderPartShareHtml(fullList) {
  const parts = allBodyParts(fullList);
  const rows = parts.map((part, idx) => {
    const items = fullList.filter((ex) => ex.part === part);
    let sets = 0;
    let reps = 0;
    let sessions = 0;
    for (const ex of items) {
      const logs = sessionsFor(ex.id);
      sessions += logs.length;
      for (const log of logs) {
        sets += log.reps.length;
        reps += total(log.reps);
      }
    }
    return { part, color: partColorFor(part, idx), sets, reps, sessions };
  });

  const metricKey = ovShareMode === 'reps' ? 'reps' : 'sets';
  const sumVal = rows.reduce((acc, r) => acc + r[metricKey], 0);
  const sorted = [...rows].sort((a, b) => b[metricKey] - a[metricKey]);
  const r = 46;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const segments =
    sumVal > 0
      ? sorted
          .filter((item) => item[metricKey] > 0)
          .map((item) => {
            const frac = item[metricKey] / sumVal;
            const dash = Math.max(2, frac * circ);
            const seg = `<circle cx="64" cy="64" r="${r}" fill="none" stroke="${item.color}" stroke-width="16" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"><title>${escHtml(item.part)}: ${Math.round(frac * 100)}%</title></circle>`;
            offset += dash;
            return seg;
          })
          .join('')
      : `<circle cx="64" cy="64" r="${r}" fill="none" stroke="#e5ebf3" stroke-width="16"/>`;

  return `
    <section class="card ov-share-card">
      <div class="section-head">
        <div>
          <p class="kicker">BALANCE</p>
          <h2>부위별 비중</h2>
        </div>
        <div class="rank-mode-tabs" role="group" aria-label="비중 계산 기준">
          <button type="button" class="rank-mode-btn ov-share-btn" data-share="sets" aria-pressed="${ovShareMode === 'sets'}">세트 수</button>
          <button type="button" class="rank-mode-btn ov-share-btn" data-share="reps" aria-pressed="${ovShareMode === 'reps'}">총 반복</button>
        </div>
      </div>
      ${
        sumVal === 0
          ? '<p class="empty">기록이 쌓이면 등·가슴·하체 등 부위별 비중 도넛 그래프가 여기에 나타나요.</p>'
          : `
            <div class="ov-share-body">
              <div class="ov-donut-wrap">
                <svg class="ov-donut" viewBox="0 0 128 128" role="img" aria-label="부위별 운동 비중 도넛 차트">
                  <g transform="rotate(-90 64 64)">
                    ${segments}
                  </g>
                </svg>
                <div class="ov-donut-center">
                  <span>총합</span>
                  <strong>${ovShareMode === 'reps' ? sumVal.toLocaleString() + '회' : sumVal + '세트'}</strong>
                </div>
              </div>
              <div class="ov-share-list">
                ${sorted
                  .map((item) => {
                    const pct = Math.round((item[metricKey] / sumVal) * 100);
                    return `
                      <button type="button" class="ov-share-row" data-filter-part="${escHtml(item.part)}">
                        <div class="ov-share-row-top">
                          <span class="ov-share-name"><i class="ov-dot" style="background:${item.color}"></i>${escHtml(item.part)}</span>
                          <span class="ov-share-pct"><b>${pct}%</b> (${ovShareMode === 'reps' ? item.reps.toLocaleString() + '회' : item.sets + '세트'})</span>
                        </div>
                        <div class="ov-share-track"><i style="width:${pct}%;background:${item.color}"></i></div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `
      }
    </section>
  `;
}

function buildSmartRestCoachData(fullList, decliningItems) {
  const parts = allBodyParts(fullList);
  const allDatesSet = new Set();
  const partStats = parts.map((part) => {
    const items = fullList.filter((ex) => ex.part === part);
    let lastDate = null;
    let hardStreak = 0;
    const isLarge = ['등', '가슴', '하체', '전신'].includes(part);
    const minRestDays = isLarge ? 2 : 1;
    for (const ex of items) {
      const logs = sessionsFor(ex.id);
      for (const r of logs) allDatesSet.add(r.date);
      const last = logs.at(-1);
      if (last && (!lastDate || last.date > lastDate)) lastDate = last.date;
      let s = 0;
      for (let i = logs.length - 1; i >= 0; i--) {
        if (logs[i].effort === 'hard') s++;
        else break;
      }
      hardStreak = Math.max(hardStreak, s);
    }
    const daysSince = lastDate ? diffDaysBetween(lastDate, today) : null;
    let state = 'ready'; // 'resting' | 'ready' | 'unlogged'
    if (daysSince === null) state = 'unlogged';
    else if (daysSince < minRestDays) state = 'resting';
    return { part, lastDate, daysSince, isLarge, minRestDays, hardStreak, state };
  });

  // Consecutive training days ending today or yesterday
  const sortedDates = [...allDatesSet].sort().reverse();
  let consecutiveDays = 0;
  if (sortedDates.length) {
    let cursor = diffDaysBetween(sortedDates[0], today) <= 1 ? sortedDates[0] : null;
    if (cursor) {
      for (const d of sortedDates) {
        if (d === cursor) {
          consecutiveDays++;
          cursor = offsetDateDays(cursor, -1);
        } else if (d < cursor) {
          break;
        }
      }
    }
  }

  const tips = [];
  const restingParts = partStats.filter((p) => p.state === 'resting');
  const readyParts = partStats.filter((p) => p.state === 'ready');

  if (consecutiveDays >= 4) {
    tips.push(`최근 ${consecutiveDays}일 연속 운동 중이에요. 중추신경과 관절 회복을 위해 내일은 완전 휴식일(또는 가벼운 걷기)을 권장해요.`);
  } else if (decliningItems.length) {
    const names = decliningItems.slice(0, 2).map((d) => d.ex.name).join(', ');
    tips.push(`${names} 기록이 직전 대비 하락했어요. 근피로 누적 신호일 수 있으니 해당 부위는 48~72시간 충분히 쉬고 다음 세션은 목표 유지가 좋아요.`);
  } else if (restingParts.length && readyParts.length) {
    tips.push(
      `${restingParts.map((p) => p.part).join('·')} 부위는 최근 훈련 후 회복 중이에요(${restingParts[0].daysSince === 0 ? '오늘 수행' : `${restingParts[0].daysSince}일 전`}). 오늘은 회복이 완료된 ${readyParts.map((p) => p.part).join('·')} 위주 분할을 추천해요.`,
    );
  } else if (restingParts.length && !readyParts.length) {
    tips.push(`주요 부위를 모두 최근 24시간 내에 수행했어요. 오늘은 스트레칭·수분 섭취·수면(7~8시간)으로 초과회복을 유도하세요.`);
  } else if (readyParts.length) {
    tips.push(`전 부위 회복이 충분해요! 오늘은 컨디션이 좋은 대근육(등·가슴·하체)부터 48시간 주기 분할로 진행해 보세요.`);
  } else {
    tips.push(`첫 운동을 기록하면 부위별 회복 시간(대근육 48~72h · 소근육 24~48h)에 맞춘 실시간 휴식 가이드를 보여드려요.`);
  }

  const highHard = partStats.filter((p) => p.hardStreak >= 2);
  if (highHard.length) {
    tips.push(`${highHard.map((p) => p.part).join(', ')}에서 '빠듯 0–1' 세션이 2회 이상 연속됐어요. 무리한 증량보다 세트 간 2~3분 충분한 휴식을 확보하세요.`);
  }

  const todaySec = getTodayWorkoutSeconds();
  if (todaySec >= 4500) {
    tips.push(`오늘 누적 운동 시간이 ${formatHumanDuration(todaySec)}이에요. 코티솔 증가를 피하려면 75분 내외에서 마무리하는 편이 회복에 유리해요.`);
  }

  return { partStats, consecutiveDays, tips };
}

async function fetchGeminiRestAdvice(coachData, decliningItems) {
  const apiKey = (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim();
  if (!apiKey) {
    geminiAdviceState = { ...geminiAdviceState, loading: false, error: 'Google AI Studio API 키를 입력해 주세요.', open: true };
    renderOverview();
    return;
  }
  geminiAdviceState = { ...geminiAdviceState, loading: true, error: '', open: true };
  renderOverview();

  const summary = coachData.partStats
    .map((p) => `- ${p.part}: 마지막 운동 ${p.daysSince === null ? '기록 없음' : p.daysSince === 0 ? '오늘' : `${p.daysSince}일 전`}, 연속 고강도 ${p.hardStreak}회`)
    .join('\n');
  const declines = decliningItems.length
    ? decliningItems.map((d) => `${d.ex.name}(${d.growthPct}%)`).join(', ')
    : '없음';
  const prompt = [
    `사용자의 실제 근력 운동 기록 요약입니다. 한국어로 3줄 이내의 구체적인 휴식·회복 및 오늘 루틴 추천 조언을 해 주세요.`,
    `연속 훈련일: ${coachData.consecutiveDays}일`,
    `하락 추세 종목: ${declines}`,
    `부위별 상태:\n${summary}`,
  ].join('\n\n');

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      },
    );
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || `요청 실패 (HTTP ${res.status})`);
    }
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
    if (!text) throw new Error('응답 텍스트가 비어 있습니다.');
    geminiAdviceState = { loading: false, text, error: '', open: true };
  } catch (err) {
    geminiAdviceState = { loading: false, text: '', error: err.message || 'Gemini 호출에 실패했어요.', open: true };
  }
  renderOverview();
}

function renderRestCoachHtml(fullList, decliningItems) {
  const coach = buildSmartRestCoachData(fullList, decliningItems);
  const savedKey = localStorage.getItem(GEMINI_KEY_STORAGE) || '';
  return `
    <section class="card ov-coach-card">
      <div class="section-head">
        <div>
          <p class="kicker">RECOVERY COACH</p>
          <h2>휴식 · 회복 스마트 코치</h2>
        </div>
        <button type="button" id="toggleGeminiPanelBtn" class="soft-btn">${geminiAdviceState.open ? '닫기' : '✨ Gemini AI 연동'}</button>
      </div>
      <div class="ov-recovery-chips">
        ${coach.partStats
          .map((p) => {
            const whenTxt =
              p.daysSince === null ? '미기록' : p.daysSince === 0 ? '오늘 수행' : `${p.daysSince}일 전`;
            const badgeCls =
              p.state === 'resting' ? 'is-rest' : p.state === 'ready' ? 'is-ready' : '';
            const stateTxt =
              p.state === 'resting' ? '회복 권장' : p.state === 'ready' ? '훈련 가능' : '대기';
            return `
              <div class="ov-rec-chip ${badgeCls}">
                <strong>${escHtml(p.part)}</strong>
                <span>${whenTxt} · ${stateTxt}</span>
              </div>
            `;
          })
          .join('')}
      </div>
      <ul class="ov-coach-tips">
        ${coach.tips.map((t) => `<li>${escHtml(t)}</li>`).join('')}
      </ul>
      ${
        geminiAdviceState.open
          ? `
            <div class="ov-gemini-box">
              <p class="ov-gemini-note">개인 Google AI Studio API 키는 이 브라우저에만 저장되며, 실시간 심층 휴식 코칭을 요청합니다.</p>
              <div class="ov-gemini-controls">
                <input id="geminiKeyInput" type="password" value="${escHtml(savedKey)}" placeholder="AIza... (본인 Gemini API 키)">
                <button type="button" id="runGeminiBtn" class="primary-btn" ${geminiAdviceState.loading ? 'disabled' : ''}>${geminiAdviceState.loading ? '분석 중...' : 'AI 조언 받기'}</button>
              </div>
              ${geminiAdviceState.error ? `<p class="notice is-error">${escHtml(geminiAdviceState.error)}</p>` : ''}
              ${geminiAdviceState.text ? `<div class="ov-gemini-reply">${escHtml(geminiAdviceState.text).replace(/\n/g, '<br>')}</div>` : ''}
            </div>
          `
          : ''
      }
    </section>
  `;
}

function renderLoadConverterHtml(profile) {
  const bw = profile.weight || 70;
  const info = BW_KINDS[convState.kind] || BW_KINDS.pull;
  const effBw = Math.round(bw * info.factor * 10) / 10;
  const tml = Math.round((effBw + (Number(convState.addedKg) || 0)) * 10) / 10;
  const rawEst1RM = estimateCalisthenics1RM(tml, convState.reps);
  const est1RM = Math.round(rawEst1RM * 10) / 10;
  const cmpKg = Math.max(0, Number(convState.compareKg) || 0);
  const makeRow = (addKg) => {
    const load = effBw + addKg;
    return { addKg, load: Math.round(load * 10) / 10, eqReps: estimateRepsForLoad(rawEst1RM, load) };
  };
  const bareRow = makeRow(0);
  const loadedRow = makeRow(cmpKg);
  const repsLabel = (r) => (r.eqReps > 0 ? `${r.eqReps}회` : '1RM 초과');
  const diffReps = Math.round((bareRow.eqReps - loadedRow.eqReps) * 10) / 10;
  const diffText =
    cmpKg === 0
      ? '비교할 추가 중량을 입력해 주세요.'
      : loadedRow.eqReps <= 0
        ? `+${cmpKg}kg는 추정 1RM(${est1RM}kg)을 넘는 중량이에요.`
        : `+${cmpKg}kg를 달면 맨몸보다 약 ${diffReps}회 줄어들어요 (총 ${Math.round((loadedRow.load - bareRow.load) * 10) / 10}kg 증가).`;

  return `
    <section class="card ov-conv-card">
      <div class="section-head">
        <div>
          <p class="kicker">EQUIVALENCE CALCULATOR</p>
          <h2>맨몸 ↔ 중량 과부하 환산기</h2>
        </div>
        <button type="button" class="soft-btn js-open-body-profile">체중 ${bw}kg 변경</button>
      </div>
      <div class="ov-conv-controls">
        <div class="rank-mode-tabs" role="group" aria-label="동작 생체역학 계수">
          ${Object.entries(BW_KINDS)
            .map(
              ([k, v]) =>
                `<button type="button" class="rank-mode-btn ov-conv-kind" data-kind="${k}" aria-pressed="${convState.kind === k}">${v.tab} (${Math.round(v.factor * 100)}%)</button>`,
            )
            .join('')}
        </div>
        <div class="ov-conv-inputs">
          <label><span>맨몸 반복(회)</span><input id="convRepsInput" type="number" min="1" max="200" value="${convState.reps}" inputmode="numeric"></label>
          <label><span>추가 중량(kg)</span><input id="convCmpInput" type="number" min="0" max="500" step="0.5" value="${convState.compareKg}" inputmode="decimal"></label>
        </div>
      </div>
      <div class="ov-conv-headline">
        <span>맨몸 이동 하중 <b>${tml} kg</b> (체중 ${bw}kg × ${Math.round(info.factor * 100)}%)</span>
        <span>추정 1RM <b>${est1RM} kg</b></span>
      </div>
      <div class="ov-conv-grid ov-conv-grid-two">
        <div class="ov-conv-cell">
          <span>맨몸 (0kg)</span>
          <strong>${repsLabel(bareRow)}</strong>
          <small>총 ${bareRow.load} kg</small>
        </div>
        <div class="ov-conv-cell is-cur">
          <span>+${cmpKg} kg</span>
          <strong>${repsLabel(loadedRow)}</strong>
          <small>총 ${loadedRow.load} kg</small>
        </div>
      </div>
      <p class="ov-conv-diff">${diffText}</p>
      <p class="ov-chart-note">체중 합산 하중(TML = 체중 × 동작 계수 + 추가 중량)에 Epley·Brzycki 평균 추정식을 적용해 동등한 강도의 반복 수를 환산해요. 동작 계수: ${info.note}.</p>
    </section>
  `;
}

function renderBodyRxCardHtml(rx) {
  const p = rx.profile;
  const metaParts = [];
  if (p.height) metaParts.push(`${p.height}cm`);
  metaParts.push(`${p.weight}kg`);
  if (p.targetWeight) metaParts.push(`목표 ${p.targetWeight}kg`);
  if (rx.bmi) metaParts.push(`BMI ${rx.bmi}`);
  if (rx.normFfmi) metaParts.push(`FFMI ${rx.normFfmi}`);

  return `
    <section class="card ov-rx-card">
      <div class="section-head">
        <div>
          <p class="kicker">PERSONALIZED INTENSITY</p>
          <h2>신체 · 목표 기반 강도 처방</h2>
        </div>
        <button type="button" class="soft-btn js-open-body-profile">${p.configured ? '수정하기' : '내 신체 입력'}</button>
      </div>
      <div class="ov-rx-profile-line">
        <span class="ov-rx-phase">${escHtml(rx.phaseLabel)}</span>
        <small>${escHtml(metaParts.join(' · '))}${rx.ffmiTier ? ` (${escHtml(rx.ffmiTier)})` : ''}</small>
      </div>
      <div class="ov-rx-metrics">
        <div><span>주간 부위 볼륨</span><strong>${escHtml(rx.weeklySets)}</strong></div>
        <div><span>목표 강도 · 반복</span><strong>${escHtml(rx.intensityPct)} · ${escHtml(rx.repRange)}</strong></div>
        <div><span>권장 여유도 (RIR)</span><strong>${escHtml(rx.rirTarget)}</strong></div>
        <div><span>세트 간 휴식</span><strong>${escHtml(rx.restTime)}</strong></div>
      </div>
      <ul class="ov-coach-tips">
        ${rx.notes.map((n) => `<li>${escHtml(n)}</li>`).join('')}
      </ul>
    </section>
  `;
}

function renderOverview() {
  const root = $('overviewSection');
  if (!root) return;
  const profile = getBodyProfile();
  const rx = computeScientificPrescription(profile);
  const fullList = getExercises();
  const list = activePart === 'ALL' ? fullList : fullList.filter((ex) => ex.part === activePart);
  const allSeries = fullList.map((ex, idx) => ({
    ex,
    color: OV_COLORS[idx % OV_COLORS.length],
  }));
  const colorById = Object.fromEntries(allSeries.map((entry) => [entry.ex.id, entry.color]));
  const series = list.map((ex) => {
    const logs = sessionsFor(ex.id);
    const color = colorById[ex.id] || OV_COLORS[0];
    const weighted = Boolean(ex.weighted);
    const first = logs[0] || null;
    const prev = logs.at(-2) || null;
    const last = logs.at(-1) || null;
    const baseScore = first ? Math.max(1, sessionStrengthScore(first, weighted)) : 1;
    const prevScore = prev ? sessionStrengthScore(prev, weighted) : null;
    const lastScore = last ? sessionStrengthScore(last, weighted) : 0;
    const growthPct = logs.length >= 2 ? Math.round(((lastScore - baseScore) / baseScore) * 100) : logs.length === 1 ? 0 : null;
    const stepPct = prevScore > 0 ? Math.round(((lastScore - prevScore) / prevScore) * 100) : null;
    const isWeightStepUp = Boolean(
      weighted && prev && last && last.kg > prev.kg && total(last.reps) >= Math.floor(total(prev.reps) * 0.75),
    );
    const isDeclining =
      logs.length >= 2 && !isWeightStepUp && (lastScore < prevScore || (growthPct !== null && growthPct < 0));
    const declinePct = isDeclining
      ? stepPct !== null && stepPct < 0
        ? stepPct
        : growthPct !== null && growthPct < 0
          ? growthPct
          : -1
      : null;
    const doneToday = logs.some((r) => r.date === today);
    const totalReps = logs.reduce((s, r) => s + total(r.reps), 0);
    const nextGoal = recommend(settings(ex.id), logs, weighted);
    return {
      ex,
      color,
      weighted,
      logs,
      first,
      last,
      baseScore,
      growthPct,
      declinePct,
      isDeclining,
      doneToday,
      totalReps,
      nextGoal,
      points: aggregateSeriesPoints(logs, weighted, ovGranularity),
    };
  });

  const doneCount = series.filter((s) => s.doneToday).length;
  const totalSessions = series.reduce((s, item) => s + item.logs.length, 0);
  const totalRepsAll = series.reduce((s, item) => s + item.totalReps, 0);
  const decliningItems = series.filter((s) => s.isDeclining);
  const topGainer = [...series]
    .filter((s) => s.growthPct !== null)
    .sort((a, b) => b.growthPct - a.growthPct)[0];

  const activeSeries = series.filter((s) => !ovHiddenIds.has(s.ex.id) && s.points.length > 0);
  const bucketMap = new Map();
  for (const s of activeSeries) {
    for (const p of s.points) {
      bucketMap.set(p.key, p.label);
    }
  }
  const allBuckets = [...bucketMap.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(ovGranularity === 'day' ? -18 : -12);
  const allBucketKeys = allBuckets.map(([k]) => k);

  let chartHtml = '';
  if (!totalSessions) {
    chartHtml = '<p class="empty ov-empty">아직 저장된 운동 기록이 없어요. 종목 탭에서 첫 세션을 저장하면 전체 운동 비교 그래프가 여기에 그려져요.</p>';
  } else if (ovMetric === 'bars') {
    const maxReps = Math.max(1, ...series.map((s) => Math.max(s.last ? total(s.last.reps) : 0, total(s.nextGoal.reps))));
    chartHtml = `
      <div class="ov-compare-bars">
        ${series
          .map((s) => {
            const lastReps = s.last ? total(s.last.reps) : 0;
            const nextReps = total(s.nextGoal.reps);
            const curPct = Math.round((lastReps / maxReps) * 100);
            const nextPct = Math.round((nextReps / maxReps) * 100);
            const pctBadge =
              s.growthPct === null
                ? '기록 없음'
                : s.isDeclining
                  ? `하락 ${s.declinePct}%`
                  : `${s.growthPct > 0 ? '+' : ''}${s.growthPct}%`;
            return `
              <div class="ov-cbar-row${s.isDeclining ? ' is-decline' : ''}">
                <div class="ov-cbar-meta">
                  <span class="ov-dot" style="background:${s.color}"></span>
                  <strong>${escHtml(s.ex.name)}</strong>
                  <span class="ov-badge">${s.weighted && s.last ? '+' + s.last.kg + 'kg' : s.weighted ? '중량' : '맨몸'}</span>
                  <span class="ov-delta ${s.isDeclining ? 'is-down' : s.growthPct > 0 ? 'is-up' : ''}">${pctBadge}</span>
                </div>
                <div class="ov-cbar-tracks">
                  <div class="ov-cbar-line">
                    <span class="ov-cbar-lbl">최근</span>
                    <div class="ov-cbar-track"><i style="width:${curPct}%;background:${s.color}"></i></div>
                    <span class="ov-cbar-val">${lastReps}회</span>
                  </div>
                  <div class="ov-cbar-line">
                    <span class="ov-cbar-lbl">다음 목표</span>
                    <div class="ov-cbar-track is-goal"><i style="width:${nextPct}%;background:${s.color}"></i></div>
                    <span class="ov-cbar-val">${nextReps}회${s.weighted ? ' · +' + s.nextGoal.kg + 'kg' : ''}</span>
                  </div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  } else if (!activeSeries.length || !allBucketKeys.length) {
    chartHtml = '<p class="empty ov-empty">표시할 운동을 범례에서 하나 이상 선택해 주세요.</p>';
  } else {
    const isGrowth = ovMetric === 'growth';
    const rawValues = [];
    for (const s of activeSeries) {
      for (const p of s.points) {
        if (allBucketKeys.includes(p.key)) rawValues.push(isGrowth ? p.pct : p.reps);
      }
    }
    const minRaw = Math.min(...rawValues, isGrowth ? 90 : 0);
    const maxRaw = Math.max(...rawValues, isGrowth ? 115 : 10);
    const yMin = isGrowth ? Math.max(0, Math.floor((minRaw - 5) / 10) * 10) : 0;
    const yMax = isGrowth
      ? Math.max(yMin + 20, Math.ceil((maxRaw + 8) / 10) * 10)
      : Math.max(10, Math.ceil((maxRaw * 1.15) / 5) * 5);

    const W = 680;
    const H = 228;
    const padL = 46;
    const padR = 20;
    const padT = 16;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const xForBucket = (k) => {
      if (allBucketKeys.length === 1) return padL + plotW / 2;
      const idx = allBucketKeys.indexOf(k);
      return padL + (idx / (allBucketKeys.length - 1)) * plotW;
    };
    const yForVal = (v) => padT + (1 - (v - yMin) / Math.max(1, yMax - yMin)) * plotH;

    const ticks = 4;
    const gridLines = Array.from({ length: ticks + 1 }, (_, i) => {
      const ratio = i / ticks;
      const val = Math.round(yMin + (yMax - yMin) * (1 - ratio));
      const y = Math.round((padT + plotH * ratio) * 10) / 10;
      const label = isGrowth ? `${val}%` : `${val}`;
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${isGrowth && val === 100 ? '#cbd5e1' : '#edf1f7'}" stroke-dasharray="${isGrowth && val === 100 ? '4 4' : 'none'}" stroke-width="1"/>
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#8b95a1" font-size="11" font-weight="600">${label}</text>
      `;
    }).join('');

    const labelStep = Math.max(1, Math.ceil(allBuckets.length / 6));
    const xTicks = allBuckets
      .map(([k, label], idx) => {
        if (idx !== 0 && idx !== allBuckets.length - 1 && idx % labelStep !== 0) return '';
        const x = Math.round(xForBucket(k) * 10) / 10;
        return `<text x="${x}" y="${H - 10}" text-anchor="middle" fill="#8b95a1" font-size="11" font-weight="600">${escHtml(label)}</text>`;
      })
      .join('');

    const polylines = activeSeries
      .map((s) => {
        const pts = s.points
          .filter((p) => allBucketKeys.includes(p.key))
          .map((p) => {
            const v = isGrowth ? p.pct : p.reps;
            return {
              x: Math.round(xForBucket(p.key) * 10) / 10,
              y: Math.round(yForVal(v) * 10) / 10,
              p,
            };
          });
        if (!pts.length) return '';
        const poly = pts.map((pt) => `${pt.x},${pt.y}`).join(' ');
        const circles = pts
          .map((pt, idx) => {
            const isLast = idx === pts.length - 1;
            const unitTxt = pt.p.sessions > 1 ? ` (${pt.p.sessions}세션 합산)` : '';
            const tip = `${s.ex.name} (${pt.p.key}): ${pt.p.reps}회${unitTxt}${pt.p.kg ? ' +' + pt.p.kg + 'kg' : ''} · 기준 대비 ${pt.p.pct}%`;
            return `<circle cx="${pt.x}" cy="${pt.y}" r="${isLast ? 2.6 : 2}" fill="${isLast ? s.color : '#ffffff'}" stroke="${isLast ? '#ffffff' : s.color}" stroke-width="${isLast ? 1.2 : 1.3}"><title>${escHtml(tip)}</title></circle>`;
          })
          .join('');
        return `
          ${pts.length > 1 ? `<polyline fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${poly}"/>` : ''}
          ${circles}
        `;
      })
      .join('');

    const granLabel = ovGranularity === 'month' ? '월별' : ovGranularity === 'year' ? '연도별' : '일별';
    chartHtml = `
      <div class="ov-svg-wrap">
        <svg class="ov-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="전체 운동 비교 추이 차트">
          ${gridLines}
          ${xTicks}
          ${polylines}
        </svg>
      </div>
      <p class="ov-chart-note">${
        isGrowth
          ? `${granLabel} 기준으로 각 종목의 첫 기록(100%) 대비 점진적 과부하(반복 수 + 중량) 성장률을 비교해요.`
          : `${granLabel} 누적 반복 수를 비교해요. 점에 마우스를 올리면 상세 수치를 볼 수 있어요.`
      }</p>
    `;
  }

  root.innerHTML = `
    <div class="ov-kpis">
      <div class="card ov-kpi-card">
        <span class="ov-kpi-label">오늘 완료 종목</span>
        <strong class="ov-kpi-val">${doneCount} / ${list.length}</strong>
        <span class="ov-kpi-sub">등록된 전체 종목</span>
      </div>
      <div class="card ov-kpi-card">
        <span class="ov-kpi-label">총 누적 세션</span>
        <strong class="ov-kpi-val">${totalSessions}회</strong>
        <span class="ov-kpi-sub">모든 운동 합산</span>
      </div>
      <div class="card ov-kpi-card">
        <span class="ov-kpi-label">누적 총 반복</span>
        <strong class="ov-kpi-val">${totalRepsAll.toLocaleString()}회</strong>
        <span class="ov-kpi-sub">전체 수행 반복량</span>
      </div>
      <div class="card ov-kpi-card${decliningItems.length ? ' is-decline-kpi' : ''}">
        <span class="ov-kpi-label">${decliningItems.length ? '하락 주의 · 최고 성장' : '최고 성장 종목'}</span>
        <strong class="ov-kpi-val">${decliningItems.length ? `${decliningItems.length}종목 하락` : topGainer ? escHtml(topGainer.ex.name) : '집계 중'}</strong>
        <span class="ov-kpi-sub">${
          decliningItems.length
            ? decliningItems.slice(0, 2).map((d) => d.ex.name).join(', ')
            : topGainer
              ? `첫 기록 대비 ${topGainer.growthPct >= 0 ? '+' : ''}${topGainer.growthPct}%`
              : '2회 이상 기록 시 계산'
        }</span>
      </div>
    </div>

    <section class="card ov-chart-card">
      <div class="section-head">
        <div>
          <p class="kicker">COMPARISON</p>
          <h2>전체 운동 비교 그래프</h2>
        </div>
        <div class="ov-chart-controls">
          <div class="rank-mode-tabs ov-gran-tabs" role="group" aria-label="기간 단위 선택">
            <button type="button" class="rank-mode-btn ov-gran-btn" data-gran="day" aria-pressed="${ovGranularity === 'day'}">일</button>
            <button type="button" class="rank-mode-btn ov-gran-btn" data-gran="month" aria-pressed="${ovGranularity === 'month'}">월</button>
            <button type="button" class="rank-mode-btn ov-gran-btn" data-gran="year" aria-pressed="${ovGranularity === 'year'}">년</button>
          </div>
          <div class="rank-mode-tabs ov-metric-tabs" role="group" aria-label="비교 기준 선택">
            <button type="button" class="rank-mode-btn ov-metric-btn" data-metric="growth" aria-pressed="${ovMetric === 'growth'}">성장률 %</button>
            <button type="button" class="rank-mode-btn ov-metric-btn" data-metric="reps" aria-pressed="${ovMetric === 'reps'}">총 반복 수</button>
            <button type="button" class="rank-mode-btn ov-metric-btn" data-metric="bars" aria-pressed="${ovMetric === 'bars'}">목표 대비</button>
          </div>
        </div>
      </div>

      ${ovMetric !== 'bars' && totalSessions > 0 ? `
        <div class="ov-legend" role="group" aria-label="종목 필터">
          ${series
            .map((s) => {
              const hasData = s.points.length > 0;
              const active = !ovHiddenIds.has(s.ex.id) && hasData;
              return `
                <button type="button" class="ov-legend-pill${active ? ' is-on' : ''}${s.isDeclining ? ' is-decline' : ''}" data-ov-toggle="${escHtml(s.ex.id)}" ${hasData ? '' : 'disabled title="기록 없음"'}>
                  <span class="ov-dot" style="background:${s.color}"></span>
                  <span>${escHtml(s.ex.name)}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      ` : ''}

      ${chartHtml}
    </section>

    <div class="ov-analytics-row">
      ${renderPartShareHtml(fullList)}
      ${renderRestCoachHtml(fullList, decliningItems)}
    </div>

    <div class="ov-analytics-row">
      ${renderBodyRxCardHtml(rx)}
      ${renderLoadConverterHtml(profile)}
    </div>

    <section class="ov-grid-wrap">
      <div class="ov-grid-head">
        <h2>${activePart === 'ALL' ? '부위별 묶음 · 종목별 성장 및 다음 목표' : `${escHtml(activePart)} 부위 종목 (${series.length})`}</h2>
        <span class="section-sub">점진적 과부하가 하락 중인 종목은 빨간색 카드로 표시돼요</span>
      </div>
      ${renderOverviewGroupedCards(series)}
    </section>
  `;

  for (const btn of root.querySelectorAll('.ov-gran-btn')) {
    btn.onclick = () => {
      ovGranularity = btn.dataset.gran;
      if (ovMetric === 'bars') ovMetric = 'growth';
      renderOverview();
    };
  }
  for (const btn of root.querySelectorAll('.ov-metric-btn')) {
    btn.onclick = () => {
      ovMetric = btn.dataset.metric;
      renderOverview();
    };
  }
  for (const btn of root.querySelectorAll('.ov-share-btn')) {
    btn.onclick = () => {
      ovShareMode = btn.dataset.share;
      renderOverview();
    };
  }
  for (const rowBtn of root.querySelectorAll('.ov-share-row')) {
    rowBtn.onclick = () => {
      const targetPart = rowBtn.dataset.filterPart;
      activePart = activePart === targetPart ? 'ALL' : targetPart;
      localStorage.setItem(prefix + 'part', activePart);
      render();
    };
  }
  const toggleGemBtn = $('toggleGeminiPanelBtn');
  if (toggleGemBtn) {
    toggleGemBtn.onclick = () => {
      geminiAdviceState.open = !geminiAdviceState.open;
      renderOverview();
    };
  }
  const runGemBtn = $('runGeminiBtn');
  if (runGemBtn) {
    runGemBtn.onclick = () => {
      const keyInput = $('geminiKeyInput');
      if (keyInput) localStorage.setItem(GEMINI_KEY_STORAGE, keyInput.value.trim());
      fetchGeminiRestAdvice(buildSmartRestCoachData(fullList, decliningItems), decliningItems);
    };
  }
  for (const btn of root.querySelectorAll('.js-open-body-profile')) {
    btn.onclick = openBodyProfileModal;
  }
  for (const btn of root.querySelectorAll('.ov-conv-kind')) {
    btn.onclick = () => {
      convState.kind = btn.dataset.kind;
      renderOverview();
    };
  }
  const convRepsEl = $('convRepsInput');
  const convCmpEl = $('convCmpInput');
  const bindConvInput = (el, field, minVal, maxVal) => {
    if (!el) return;
    el.onchange = () => {
      convState[field] = Math.max(minVal, Math.min(maxVal, Number(el.value) || minVal));
      renderOverview();
    };
  };
  bindConvInput(convRepsEl, 'reps', 1, 200);
  bindConvInput(convCmpEl, 'compareKg', 0, 500);
  for (const pill of root.querySelectorAll('.ov-legend-pill')) {
    pill.onclick = () => {
      const targetId = pill.dataset.ovToggle;
      if (ovHiddenIds.has(targetId)) ovHiddenIds.delete(targetId);
      else ovHiddenIds.add(targetId);
      renderOverview();
    };
  }
  for (const card of root.querySelectorAll('.ov-ex-card')) {
    card.onclick = () => {
      id = card.dataset.jumpEx;
      viewMode = 'exercise';
      localStorage.setItem(prefix + 'selected', id);
      localStorage.setItem(prefix + 'view', 'exercise');
      showAllHistory = false;
      render();
      syncPresenceAndBoard();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  }
}

function renderOverviewCardHtml(s) {
  const firstText = s.first ? `${total(s.first.reps)}회${s.weighted && s.first.kg ? ' · +' + s.first.kg + 'kg' : ''}` : '기록 없음';
  const lastText = s.last ? `${total(s.last.reps)}회${s.weighted && s.last.kg ? ' · +' + s.last.kg + 'kg' : ''}` : '기록 없음';
  const pctText =
    s.growthPct === null
      ? '대기 중'
      : s.isDeclining
        ? `하락 ${s.declinePct}%`
        : `${s.growthPct > 0 ? '+' : ''}${s.growthPct}%`;
  const nextSummary = (s.weighted ? `+${s.nextGoal.kg}kg · ` : '') + s.nextGoal.reps.join('·') + '회';
  return `
    <button type="button" class="card ov-ex-card${s.isDeclining ? ' is-decline' : ''}" data-jump-ex="${escHtml(s.ex.id)}">
      <div class="ov-ex-top">
        <div class="ov-ex-title">
          <span class="ov-dot" style="background:${s.color}"></span>
          <strong>${escHtml(s.ex.name)}</strong>
          <span class="ov-badge">${escHtml(s.ex.part)}</span>
        </div>
        <div class="ov-ex-tags">
          ${s.doneToday ? '<span class="history-pill is-today">오늘 완료</span>' : ''}
          <span class="ov-delta ${s.isDeclining ? 'is-down' : s.growthPct > 0 ? 'is-up' : ''}">${pctText}</span>
        </div>
      </div>
      <div class="ov-ex-mid">
        <div class="ov-ex-stats">
          <div><span>첫 기록</span><b>${firstText}</b></div>
          <div><span>최근 기록</span><b>${lastText}</b></div>
          <div><span>누적 세션</span><b>${s.logs.length}회</b></div>
        </div>
        ${buildSparklineSvg(s.logs, s.weighted, s.isDeclining ? '#f04452' : s.color)}
      </div>
      <div class="ov-ex-next">
        <span>${s.isDeclining ? '회복 후 유지 목표' : '다음 과부하 목표'}</span>
        <b>${escHtml(nextSummary)}</b>
      </div>
    </button>
  `;
}

function renderOverviewGroupedCards(series) {
  if (activePart !== 'ALL') {
    return `<div class="ov-grid">${series.map(renderOverviewCardHtml).join('')}</div>`;
  }
  const parts = allBodyParts(series.map((s) => s.ex));
  return `
    <div class="ov-part-groups">
      ${parts
        .map((part) => {
          const items = series.filter((s) => s.ex.part === part);
          const done = items.filter((s) => s.doneToday).length;
          return `
            <div class="ov-part-group">
              <div class="ov-part-group-head">
                <span class="ov-part-pill">${escHtml(part)}</span>
                <small>${items.length}종목 · 오늘 ${done}/${items.length} 완료</small>
              </div>
              <div class="ov-grid">${items.map(renderOverviewCardHtml).join('')}</div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

/* ==================== TODAY WORKOUT ROUTINE ORDER ==================== */
function readRoutineStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(TODAY_ROUTINE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        date: typeof raw.date === 'string' ? raw.date : '',
        ids: Array.isArray(raw.ids) ? raw.ids : [],
        lastIds: Array.isArray(raw.lastIds) ? raw.lastIds : [],
        skippedDate: typeof raw.skippedDate === 'string' ? raw.skippedDate : '',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { date: '', ids: [], lastIds: [], skippedDate: '' };
}

function writeRoutineStore(store) {
  try {
    localStorage.setItem(TODAY_ROUTINE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

function filterValidUniqueIds(rawIds, list = getExercises()) {
  const validSet = new Set(list.map((ex) => ex.id));
  const out = [];
  const seen = new Set();
  for (const eid of rawIds || []) {
    if (validSet.has(eid) && !seen.has(eid)) {
      seen.add(eid);
      out.push(eid);
    }
  }
  return out;
}

function getTodayRoutineIds(list = getExercises()) {
  const store = readRoutineStore();
  if (store.date !== today) return [];
  return filterValidUniqueIds(store.ids, list);
}

function getLastRoutinePresetIds(list = getExercises()) {
  const store = readRoutineStore();
  if (store.date && store.date !== today && store.ids.length) {
    const prevDay = filterValidUniqueIds(store.ids, list);
    if (prevDay.length) return prevDay;
  }
  return filterValidUniqueIds(store.lastIds, list);
}

function saveTodayRoutineIds(rawIds) {
  const clean = filterValidUniqueIds(rawIds);
  const prev = readRoutineStore();
  writeRoutineStore({
    date: today,
    ids: clean,
    lastIds: clean.length ? clean : prev.lastIds,
    skippedDate: '',
  });
  return clean;
}

function skipTodayRoutinePrompt() {
  const prev = readRoutineStore();
  const preserved = prev.ids.length ? filterValidUniqueIds(prev.ids) : prev.lastIds;
  writeRoutineStore({
    date: '',
    ids: [],
    lastIds: preserved,
    skippedDate: today,
  });
}

function clearTodayRoutine() {
  const prev = readRoutineStore();
  const preserved = prev.ids.length ? filterValidUniqueIds(prev.ids) : prev.lastIds;
  writeRoutineStore({
    date: '',
    ids: [],
    lastIds: preserved,
    skippedDate: today,
  });
}

function shouldShowRoutineWelcome(list = getExercises()) {
  if (viewMode !== 'exercise') return false;
  if (getTodayRoutineIds(list).length > 0) return false;
  const store = readRoutineStore();
  if (store.skippedDate === today) return false;
  if (list.some((ex) => isExerciseDoneToday(ex.id))) return false;
  return true;
}

function isExerciseDoneToday(exId, d = today) {
  return sessionsFor(exId).some((r) => r.date === d);
}

/* 운동 하나를 저장한 뒤 바로 넘어갈 다음 종목: 오늘 순서가 있으면 순서대로, 없으면 아직 안 한 다음 종목 */
function nextExerciseIdAfter(finishedId) {
  const rIds = getTodayRoutineIds();
  if (rIds.includes(finishedId)) {
    const n = findNextRoutineId(finishedId, rIds);
    return n && n !== finishedId ? n : null;
  }
  if (rIds.length) return null;
  const list = getExercises();
  const i = list.findIndex((e) => e.id === finishedId);
  for (let k = 1; k < list.length; k++) {
    const e = list[(i + k) % list.length];
    if (e.id !== finishedId && !isExerciseDoneToday(e.id)) return e.id;
  }
  return null;
}

function findNextRoutineId(fromId, rIds = getTodayRoutineIds()) {
  if (!rIds.length) return null;
  const idx = rIds.indexOf(fromId);
  if (idx === -1) return rIds.find((eid) => !isExerciseDoneToday(eid)) || null;
  for (let i = idx + 1; i < rIds.length; i++) {
    if (!isExerciseDoneToday(rIds[i])) return rIds[i];
  }
  for (let i = 0; i < idx; i++) {
    if (!isExerciseDoneToday(rIds[i])) return rIds[i];
  }
  return null;
}

function scrollToWorkoutTop() {
  const topTarget = document.querySelector('#workoutPlan:not([hidden])') || document.querySelector('.hero-card');
  if (!topTarget) return;
  const y = Math.max(0, topTarget.getBoundingClientRect().top + window.scrollY - 76);
  window.scrollTo({ top: y, behavior: 'smooth' });
}

function switchToExerciseId(targetId, { scroll = false } = {}) {
  const list = getExercises();
  const targetEx = list.find((ex) => ex.id === targetId);
  if (!targetEx) return;
  lastAutoAdvanced = null;
  id = targetEx.id;
  viewMode = 'exercise';
  localStorage.setItem(prefix + 'selected', id);
  localStorage.setItem(prefix + 'view', 'exercise');
  if (activePart !== 'ALL' && targetEx.part !== activePart) {
    activePart = 'ALL';
    localStorage.setItem(prefix + 'part', 'ALL');
  }
  showAllHistory = false;
  render();
  syncPresenceAndBoard();
  if (scroll) scrollToWorkoutTop();
}


/* ==================== EXERCISE -> BODY PART CLASSIFIER ==================== */
const PART_RULES = [
  ['어깨', /(파이크|핸드스탠드|pike|handstand)/],
  ['팔', /(다이아몬드|diamond|클로즈그립|closegrip|벤치딥|benchdip|오버헤드익스텐션|overheadextension|overheadtricep)/],
  ['코어', /(레그레이즈|legraise|니레이즈|kneeraise|토투바|toestobar|toestobar|행잉|hanging|플랭크|plank|크런치|crunch|싯업|situp|윗몸|복근|코어|core|abwheel|abroller|에이비|롤아웃|rolloutt?|러시안트위스트|russiantwist|트위스트|데드버그|deadbug|버드독|birddog|할로우|hollow|브이업|vup|팔로프|pallof|우드찹|woodchop|바이시클|bicycle|마운틴클라이머|mountainclimber|드래곤플래그|dragonflag|엘싯|lsit|사이드플랭크|스티프업|dragonflag)/],
  ['전신', /(버피|burpee|케틀벨스윙|kettlebellswing|kbswing|스윙|클린|clean|스내치|snatch|쓰러스터|thruster|저크|jerk|파머스|farmer|점핑잭|jumpingjack|로잉머신|rowingmachine|에르고|ergo|러닝|running|jogging|조깅|달리기|사이클|cycle|자전거|수영|swim|줄넘기|jumprope|박스점프|boxjump|슬램볼|slamball|배틀로프|battlerope|크로스핏|crossfit|머슬업|muscleup|터키쉬|turkish|베어크롤|bearcrawl|인치웜|inchworm|스키어그|skierg|스텝밀|트레드밀|treadmill|일립티컬|elliptical|걷기|walking|등산|hiking)/],
  ['등', /(백익스텐션|backextension|하이퍼익스텐션|hyperextension|리버스하이퍼|reversehyper)/],
  ['하체', /(레그프레스|legpress|레그컬|legcurl|레그익스텐션|legextension|스쿼트|squat|런지|lunge|스텝업|stepup|카프|calf|종아리|힙쓰러스트|hipthrust|글루트|glute|브릿지|bridge|굿모닝|goodmorning|루마니안|romanian|rdl|스티프레그|stiffleg|스티프|햄스트링|hamstring|대퇴|quad|어브덕션|어덕션|abduct|adduct|하체|레그|leg|노르딕|nordic|ghr|피스톨|pistol|불가리안|bulgarian|고블릿|goblet|힙힌지|hiphinge|시시|sissy|힙|hip|엉덩이|둔근)/],
  ['팔', /(바이셉|이두|bicep|트라이셉|삼두|tricep|해머컬|프리처|preacher|컬|curl|푸시다운|푸쉬다운|pushdown|스컬크러셔|skullcrusher|skullcrush|라잉트라이|프렌치|french|킥백|kickback|리스트|wrist|전완|forearm|그립|grip)/],
  ['어깨', /(숄더|shoulder|오버헤드|overhead|ohp|밀리터리|military|아놀드|arnold|레터럴|lateral|사레레|프론트레이즈|frontraise|리어델트|reardelt|후면|페이스풀|facepull|업라이트|upright|어깨|델트|delt|리버스플라이|reversefly|리버스펙덱|reversepec|랜드마인|landmine|푸시프레스|pushpress|y레이즈|yraise|월슬라이드|wallslide)/],
  ['등', /(턱걸이|풀업|pullup|친업|chinup|치닝|랫풀|latpull|풀다운|pulldown|로우|barbellrow|dumbbellrow|cablerow|seatedrow|bentoverrow|pendlay|machinerow|tbarrow|invertedrow|singlearmrow|chestsupportedrow|row$|데드리프트|deadlift|데드|슈러그|shrug|승모|광배|티바|tbar|인버티드|inverted|스트레이트암|straightarm|랙풀|rackpull|슈퍼맨|superman|벤트오버|bentover|등)/],
  ['가슴', /(벤치|bench|프레스|press|체스트|chest|푸쉬업|푸시업|pushup|팔굽|플라이|fly|펙덱|pecdeck|크로스오버|crossover|딥스|딥|dip|인클라인|incline|디클라인|decline|가슴|풀오버|pullover|스페토|svend|플로어프레스|floorpress)/],
];

function classifyExercisePart(rawName) {
  const norm = String(rawName || '')
    .toLowerCase()
    .replace(/[\s\-_.·()\[\]/]+/g, '');
  if (!norm) return null;
  for (const [part, re] of PART_RULES) {
    if (re.test(norm)) return part;
  }
  return null;
}

function inferCustomExerciseProps(rawName) {
  const s = String(rawName || '').trim();
  const compact = s.toLowerCase().replace(/\s+/g, '');
  const part = classifyExercisePart(s) || '전신';

  const isBodyPush = /(푸쉬업|푸시업|팔굽)/.test(compact) && !/(중량|원판|플레이트|조끼|벨트)/.test(compact);
  const weighted =
    !isBodyPush &&
    /(바벨|덤벨|케이블|머신|스미스|원판|중량|벤치|프레스|로우|랫풀|풀다운|데드|레그|컬|익스텐션|익스텐|케틀벨|kg)/.test(compact);

  return { part, weighted };
}

function syncCustomDefaultsFromInput(nameValue, state, btnId, selectId) {
  const firstSegment = String(nameValue || '').split(/[,，\n]/)[0]?.trim() || '';
  if (!firstSegment) return;
  const inferred = inferCustomExerciseProps(firstSegment);
  if (!state.manualWeight) {
    state.weighted = inferred.weighted;
    const btn = $(btnId);
    if (btn) {
      btn.dataset.weighted = state.weighted ? '1' : '0';
      btn.textContent = state.weighted ? '중량' : '맨몸';
      btn.classList.toggle('is-weighted', state.weighted);
    }
  }
  if (!state.manualPart) {
    state.part = inferred.part;
    const sel = $(selectId);
    if (sel) sel.value = state.part;
  }
}

async function addCustomNamesToRoutineDraft(rawInput, state, { onDone, onError } = {}) {
  const names = String(rawInput || '')
    .split(/[,，\n]+/)
    .map((s) => s.trim().slice(0, 30))
    .filter(Boolean);

  if (!names.length) {
    onError?.('추가할 운동 이름을 입력해 주세요.');
    return false;
  }

  let list = [...getExercises()];
  const baseMeta = read(META_KEY);
  const newConfigs = [];
  const addedNames = [];
  const pickedNames = [];

  for (const name of names) {
    const norm = name.toLowerCase().replace(/\s+/g, '');
    const existing = list.find((ex) => ex.name.toLowerCase().replace(/\s+/g, '') === norm);
    if (existing) {
      if (!routineDraftIds.includes(existing.id)) routineDraftIds.push(existing.id);
      pickedNames.push(existing.name);
      continue;
    }
    if (list.length >= 30) {
      onError?.('운동은 최대 30개까지 만들 수 있어요.');
      break;
    }
    const inferred = inferCustomExerciseProps(name);
    const weighted = state.manualWeight ? state.weighted : inferred.weighted;
    const part = state.manualPart ? state.part : inferred.part;
    const newId = 'ex_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const baseVal = 8;
    const nextEx = { id: newId, name, part, base: baseVal, weighted };
    list.push(nextEx);
    newConfigs.push({
      fullKey: key('config', newId),
      value: { base: baseVal, count: 3, startKg: weighted ? 20 : 0, stepKg: 2.5 },
      base: null,
    });
    routineDraftIds.push(newId);
    addedNames.push(name);
    pickedNames.push(name);
  }

  if (newConfigs.length) {
    const ok = await persistMany([{ fullKey: META_KEY, value: { items: list }, base: baseMeta }, ...newConfigs]);
    if (!ok) return false;
  }

  state.manualWeight = false;
  state.manualPart = false;
  renderPartTabs();
  renderExerciseTabs();
  onDone?.({ addedNames, pickedNames });
  return true;
}

function renderRoutineWelcomeBody(list = getExercises()) {
  const body = $('routineWelcomeBody');
  if (!body) return;
  const byId = new Map(list.map((ex) => [ex.id, ex]));
  routineDraftIds = filterValidUniqueIds(routineDraftIds, list);
  const parts = ['ALL', ...new Set([...allBodyParts(list), ...Object.keys(EXERCISE_CATALOG)])];
  if (!parts.includes(routineDraftPart)) routineDraftPart = 'ALL';
  const lastPreset = getLastRoutinePresetIds(list);
  const showLast = lastPreset.length > 0 && lastPreset.join(',') !== routineDraftIds.join(',');

  const seqHtml = !routineDraftIds.length
    ? '<div class="rw-seq-empty">아직 선택된 순서가 없어요 · 위 입력창에 직접 적거나 아래에서 눌러 담아보세요</div>'
    : `<div class="rw-seq-list">${routineDraftIds
        .map((eid, idx) => {
          const ex = byId.get(eid);
          return `
            <div class="rw-seq-chip">
              <span class="rw-seq-num">${idx + 1}</span>
              <span class="rw-seq-name">${escHtml(ex.name)}</span>
              ${idx > 0 ? `<button type="button" class="rw-seq-mv" data-rw-move="left" data-idx="${idx}" aria-label="${escHtml(ex.name)} 앞으로">‹</button>` : ''}
              ${idx < routineDraftIds.length - 1 ? `<button type="button" class="rw-seq-mv" data-rw-move="right" data-idx="${idx}" aria-label="${escHtml(ex.name)} 뒤로">›</button>` : ''}
              <button type="button" class="rw-seq-del" data-rw-move="remove" data-idx="${idx}" aria-label="${escHtml(ex.name)} 빼기">×</button>
            </div>
          `;
        })
        .join('')}</div>`;

  const filterHtml =
    parts.length > 1
      ? `<div class="rw-part-filter">${parts
          .map(
            (p) =>
              `<button type="button" class="rw-filter-chip" data-rw-part="${escHtml(p)}" aria-pressed="${String(routineDraftPart === p)}">${p === 'ALL' ? '전체' : escHtml(p)}</button>`,
          )
          .join('')}</div>`
      : '';

  const filteredPool = routineDraftPart === 'ALL' ? list : list.filter((ex) => ex.part === routineDraftPart);
  // 아직 내 목록에 없는 추천 운동 (부위별)
  const haveNames = new Set(list.map((ex) => normExName(ex.name)));
  const catParts = routineDraftPart === 'ALL' ? Object.keys(EXERCISE_CATALOG) : [routineDraftPart].filter((p) => EXERCISE_CATALOG[p]);
  const seenCat = new Set();
  const catalogHtml = catParts
    .map((p) => {
      const items = EXERCISE_CATALOG[p].filter(([n]) => !haveNames.has(normExName(n)) && !seenCat.has(normExName(n)) && seenCat.add(normExName(n)));
      if (!items.length) return '';
      return `<div class="rw-cat-group"><span class="rw-cat-part">${escHtml(p)}</span>${items
        .map(([n, w]) => `<button type="button" class="rw-cat-chip" data-rw-catalog="${escHtml(n)}" data-part="${escHtml(p)}" data-w="${w}">＋ ${escHtml(n)}${w ? '<small>중량</small>' : ''}</button>`)
        .join('')}</div>`;
    })
    .join('');
  const poolHtml = filteredPool
    .map((ex) => {
      const pickIdx = routineDraftIds.indexOf(ex.id);
      const picked = pickIdx >= 0;
      return `
        <button type="button" class="rw-pool-chip${picked ? ' is-picked' : ''}" data-rw-toggle="${escHtml(ex.id)}">
          <span class="rw-pick-badge">${picked ? pickIdx + 1 : '+'}</span>
          <span class="rw-pool-name">${escHtml(ex.name)}</span>
          <span class="rw-pool-part">${escHtml(ex.part)}</span>
        </button>
      `;
    })
    .join('');

  const customParts = [...new Set([...PRESET_PARTS, ...list.map((ex) => ex.part).filter((p) => p && p !== '미분류')])];
  const partOpts = customParts
    .map((p) => `<option value="${escHtml(p)}"${rwCustomState.part === p ? ' selected' : ''}>${escHtml(p)}</option>`)
    .join('');

  body.innerHTML = `
    <div class="hero-top">
      <div class="hero-pills-left">
        <span class="hero-pill">오늘 순서 정하기</span>
      </div>
      <div class="rw-top-actions">
        ${showLast ? `<button type="button" class="hero-ghost-btn" data-rw-last="1">지난 순서 (${lastPreset.length})</button>` : ''}
        <button type="button" class="hero-ghost-btn" data-rw-skip="1">순서 없이 진행</button>
      </div>
    </div>
    <div class="rw-head-copy">
      <h2 class="rw-title">오늘 어떤 순서로 운동할까요?</h2>
      <p class="rw-sub">운동 이름을 직접 입력하거나 기존 운동을 눌러 순서대로 담아 주세요.</p>
    </div>
    <div class="rw-custom-bar">
      <input id="rwCustomName" type="text" maxlength="80" placeholder="운동 이름 직접 입력 (예: 벤치프레스, 랫풀다운)" autocomplete="off">
      <div class="rw-custom-controls">
        <button type="button" id="rwCustomWeightBtn" class="rw-mode-toggle${rwCustomState.weighted ? ' is-weighted' : ''}" data-rw-weight-toggle="1" data-weighted="${rwCustomState.weighted ? '1' : '0'}">${rwCustomState.weighted ? '중량' : '맨몸'}</button>
        <select id="rwCustomPart" class="rw-part-select" aria-label="새 운동 부위">${partOpts}</select>
        <button type="button" class="rw-custom-add-btn" data-rw-custom-add="1">＋ 담기</button>
      </div>
    </div>
    ${rwCustomState.note ? `<p class="rw-inline-note">${escHtml(rwCustomState.note)}</p>` : ''}
    <div class="rw-seq-box">${seqHtml}</div>
    ${filterHtml}
    <div class="rw-pool-grid">${poolHtml}</div>
    ${catalogHtml ? `<details class="rw-catalog"${routineDraftPart !== 'ALL' || !list.length ? ' open' : ''}><summary>부위별 운동 더 보기 <small>눌러서 바로 담기</small></summary>${catalogHtml}</details>` : ''}
    <div class="rw-actions">
      <button type="button" class="rw-skip-btn" data-rw-skip="1">순서 없이 진행</button>
      <button type="button" class="rw-start-btn" data-rw-start="1" ${routineDraftIds.length ? '' : 'disabled'}>
        ${routineDraftIds.length ? `이 순서로 시작 (${routineDraftIds.length}개) ▶` : '운동 입력 또는 선택 후 시작'}
      </button>
    </div>
  `;
}

function renderRoutineControls() {
  renderWorkoutPlan();
  const list = getExercises();
  const byId = new Map(list.map((ex) => [ex.id, ex]));
  const rIds = getTodayRoutineIds(list);
  const showWelcome = shouldShowRoutineWelcome(list);
  const openBtn = $('routineOpenBtn');
  const welcomeCard = $('routineWelcomeCard');
  const heroTargetCard = $('heroTargetCard');
  const bar = $('routineBar');
  const footerNav = $('routineFooterNav');

  if (welcomeCard && heroTargetCard) {
    welcomeCard.hidden = !showWelcome;
    heroTargetCard.hidden = showWelcome;
    if (showWelcome) renderRoutineWelcomeBody(list);
  }

  if (openBtn) {
    openBtn.hidden = viewMode !== 'exercise' || showWelcome;
    if (!rIds.length) {
      openBtn.textContent = '🎯 오늘 순서 정하기';
      openBtn.classList.remove('is-active');
    } else {
      const doneCount = rIds.filter((eid) => isExerciseDoneToday(eid)).length;
      openBtn.textContent =
        doneCount === rIds.length
          ? `🎉 루틴 완료 (${doneCount}/${rIds.length})`
          : `🎯 오늘 순서 ${doneCount}/${rIds.length}`;
      openBtn.classList.add('is-active');
    }
  }

  if (!bar || !footerNav) return;
  const soloEl = $('nowSolo');
  if (soloEl) {
    const curName = byId.get(id)?.name;
    soloEl.hidden = !(viewMode === 'exercise' && !rIds.length && curName);
    soloEl.innerHTML = curName ? `<span class="now-k">지금</span> <strong>${escHtml(curName)}</strong>` : '';
  }
  if (!rIds.length || viewMode !== 'exercise') {
    bar.hidden = true;
    bar.replaceChildren();
    footerNav.hidden = true;
    footerNav.replaceChildren();
    return;
  }

  const curIdx = rIds.indexOf(id);
  const doneCount = rIds.filter((eid) => isExerciseDoneToday(eid)).length;
  const prevId = curIdx > 0 ? rIds[curIdx - 1] : null;
  const nextId = curIdx >= 0 && curIdx < rIds.length - 1 ? rIds[curIdx + 1] : null;
  const nextTodoId = findNextRoutineId(id, rIds);
  const allDone = doneCount === rIds.length;

  const stepPillsHtml = rIds
    .map((eid, idx) => {
      const ex = byId.get(eid);
      if (!ex) return '';
      const done = isExerciseDoneToday(eid);
      const active = eid === id;
      const cls = `routine-step-pill${done ? ' is-done' : ''}${active ? ' is-active' : ''}`;
      return `
        <button type="button" class="${cls}" data-rt-jump="${escHtml(eid)}" title="${done ? '완료됨 · 눌러서 수정하기' : '눌러서 이동'}">
          <span class="rt-step-num">${done ? '✓' : idx + 1}</span>
          <span class="rt-step-name">${escHtml(ex.name)}</span>
        </button>
      `;
    })
    .join('');

  const statusText =
    allDone
      ? `오늘 정한 ${rIds.length}개 운동 완료!`
      : curIdx >= 0
        ? `순서 ${curIdx + 1}/${rIds.length} · 완료 ${doneCount}/${rIds.length}`
        : `루틴 밖 종목 보는 중 (${doneCount}/${rIds.length} 완료)`;

  const backFixHtml =
    lastAutoAdvanced && lastAutoAdvanced.toId === id && byId.has(lastAutoAdvanced.fromId)
      ? `<div class="rt-undo-banner">
          <span>✅ <b>${escHtml(lastAutoAdvanced.fromName)}</b> 저장 완료!</span>
          <button type="button" class="rt-inline-link" data-rt-jump="${escHtml(lastAutoAdvanced.fromId)}">↩ ${escHtml(lastAutoAdvanced.fromName)} 수정하기</button>
        </div>`
      : '';

  const offRoutineReturnHtml =
    curIdx === -1
      ? `<button type="button" class="routine-nav-btn is-accent" data-rt-jump="${escHtml(nextTodoId || rIds[0])}">루틴 복귀 ▶</button>`
      : '';

  const curEx = byId.get(id);
  const nextShowId = nextId || (nextTodoId && nextTodoId !== id ? nextTodoId : null);
  const nextShowEx = nextShowId ? byId.get(nextShowId) : null;
  const nowSolo = $('nowSolo');
  if (nowSolo) {
    nowSolo.hidden = true;
    nowSolo.textContent = '';
  }

  bar.hidden = false;
  bar.innerHTML = `
    <div class="now-line">
      <div class="now-cell is-now">
        <span class="now-k">지금</span>
        <strong class="now-name">${escHtml(curEx?.name || '루틴 밖 종목')}</strong>
        <span class="now-sub">${escHtml(statusText)}</span>
      </div>
      ${
        nextShowEx
          ? `<button type="button" class="now-cell is-next" data-rt-jump="${escHtml(nextShowEx.id)}">
              <span class="now-k">다음</span>
              <strong class="now-name">${escHtml(nextShowEx.name)}</strong>
              <span class="now-sub">${isExerciseDoneToday(nextShowEx.id) ? '완료됨 · 수정' : '눌러서 이동 ▶'}</span>
            </button>`
          : `<div class="now-cell is-next is-end"><span class="now-k">다음</span><strong class="now-name">${allDone ? '모두 완료 🎉' : '마지막 순서'}</strong></div>`
      }
    </div>
    <div class="routine-steps" role="list">${stepPillsHtml}</div>
    <div class="routine-bar-actions now-actions">
      ${offRoutineReturnHtml}
      <button type="button" class="routine-nav-btn" data-rt-edit="1">순서 편집</button>
    </div>
    ${backFixHtml}
  `;

  const prevEx = prevId ? byId.get(prevId) : null;
  const nextEx = nextId ? byId.get(nextId) : null;
  const fallbackTodoEx = !nextEx && nextTodoId && nextTodoId !== id ? byId.get(nextTodoId) : null;

  footerNav.hidden = false;
  footerNav.innerHTML = `
    <button type="button" class="rt-foot-btn" data-rt-jump="${escHtml(prevId || '')}" ${prevEx ? '' : 'disabled'}>
      ${prevEx ? `◀ 이전: ${escHtml(prevEx.name)}${isExerciseDoneToday(prevEx.id) ? ' (수정)' : ''}` : '◀ 첫 순서'}
    </button>
    <span class="rt-foot-pos">${curIdx >= 0 ? `${curIdx + 1} / ${rIds.length}` : '루틴 외'}</span>
    <button type="button" class="rt-foot-btn${nextEx || fallbackTodoEx ? ' is-next' : ''}" data-rt-jump="${escHtml(nextEx ? nextEx.id : fallbackTodoEx ? fallbackTodoEx.id : '')}" ${nextEx || fallbackTodoEx ? '' : 'disabled'}>
      ${nextEx ? `다음: ${escHtml(nextEx.name)} ▶` : fallbackTodoEx ? `미완료: ${escHtml(fallbackTodoEx.name)} ▶` : '마지막 순서 ✓'}
    </button>
  `;
}

function renderPartTabs() {
  const list = getExercises();
  const parts = allBodyParts(list);
  if (activePart !== 'ALL' && !parts.includes(activePart)) {
    activePart = 'ALL';
    localStorage.setItem(prefix + 'part', 'ALL');
  }
  const nav = $('partTabs');
  if (!nav) return;
  nav.replaceChildren();

  const makeTab = (label, value, count, hasDoneToday = false) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'part-tab';
    btn.dataset.part = value;
    btn.setAttribute('aria-pressed', String(activePart === value));
    const txt = document.createElement('span');
    txt.textContent = label;
    const cnt = document.createElement('span');
    cnt.className = 'part-tab-count';
    cnt.textContent = String(count);
    btn.append(txt, cnt);
    if (hasDoneToday) {
      const dot = document.createElement('span');
      dot.className = 'tab-dot';
      btn.append(dot);
    }
    btn.onclick = () => {
      activePart = value;
      localStorage.setItem(prefix + 'part', value);
      if (viewMode === 'exercise' && value !== 'ALL') {
        const cur = list.find((ex) => ex.id === id);
        if (!cur || cur.part !== value) {
          const firstMatch = list.find((ex) => ex.part === value);
          if (firstMatch) {
            id = firstMatch.id;
            localStorage.setItem(prefix + 'selected', id);
            showAllHistory = false;
          }
        }
      }
      render();
      syncPresenceAndBoard();
    };
    return btn;
  };

  const allDone = list.some((ex) => sessionsFor(ex.id).some((r) => r.date === today));
  nav.append(makeTab('전체 부위', 'ALL', list.length, allDone));
  for (const p of parts) {
    const items = list.filter((ex) => ex.part === p);
    const done = items.some((ex) => sessionsFor(ex.id).some((r) => r.date === today));
    nav.append(makeTab(p, p, items.length, done));
  }
}

function renderExerciseTabs() {
  const list = getExercises();
  const visible = activePart === 'ALL' ? list : list.filter((ex) => ex.part === activePart);
  const nav = $('exercises');
  nav.replaceChildren();

  for (const ex of visible) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'exercise-tab';
    btn.dataset.id = ex.id;
    btn.setAttribute('aria-pressed', String(viewMode === 'exercise' && ex.id === id));
    btn.textContent = ex.name;

    if (sessionsFor(ex.id).some((r) => r.date === today)) {
      const dot = document.createElement('span');
      dot.className = 'tab-dot';
      dot.title = '오늘 기록 완료';
      btn.append(dot);
    }

    btn.onclick = () => {
      if (shouldShowRoutineWelcome()) skipTodayRoutinePrompt();
      lastAutoAdvanced = null;
      id = ex.id;
      viewMode = 'exercise';
      localStorage.setItem(prefix + 'selected', ex.id);
      localStorage.setItem(prefix + 'view', 'exercise');
      showAllHistory = false;
      render();
      syncPresenceAndBoard();
    };
    nav.append(btn);
  }

  if (list.length < 30) {
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.id = 'addExerciseBtn';
    addBtn.className = 'exercise-add-btn';
    addBtn.textContent = '＋ 운동 추가';
    addBtn.onclick = openAddExerciseModal;
    nav.append(addBtn);
  }

  const manageBtn = document.createElement('button');
  manageBtn.type = 'button';
  manageBtn.id = 'manageExercisesBtn';
  manageBtn.className = 'exercise-manage-btn';
  manageBtn.textContent = '종목 관리';
  manageBtn.onclick = openManageExercisesModal;
  nav.append(manageBtn);

  const importBtn = document.createElement('button');
  importBtn.type = 'button';
  importBtn.id = 'importMemoBtn';
  importBtn.className = 'exercise-manage-btn is-import';
  importBtn.textContent = '📋 이전 운동 기록 가져오기';
  importBtn.onclick = openImportMemoModal;
  nav.append(importBtn);
}

function render() {
  today = day();
  maybeShowFirstRun();
  if (!getExercises().length) {
    renderEmptyState();
    return;
  }
  setEmptyStateVisible(false);
  clearDeleteConfirmations();
  const ex = currentExercise();
  const weighted = Boolean(ex.weighted);
  const logs = sessionsFor();
  const saved = logs.find((r) => r.date === today);
  const draft = read(key('draft.' + today));

  target = saved
    ? { reps: [...saved.goal], kg: saved.targetKg, reason: '오늘 저장한 세션이에요. 아래에서 실제 수행 기록을 바로 수정하거나 삭제할 수 있어요.' }
    : recommend(settings(), logs.filter((r) => r.date < today));

  if (draft?.goals?.length) target.reps = [...draft.goals];
  displayedBase = draft && Object.hasOwn(draft, 'base') ? draft.base : saved ?? null;

  $('date').textContent =
    new Date().toLocaleDateString('ko-KR', {
      month: 'long',
      day: 'numeric',
      weekday: 'long',
      ...(cloud.name ? { timeZone: 'Asia/Seoul' } : {}),
    }) + (viewMode === 'overview' ? ' · OVERVIEW' : viewMode === 'calendar' ? ' · CALENDAR' : viewMode === 'community' ? ' · LIVE' : ' · TODAY');
  $('pageTitle').textContent =
    viewMode === 'overview' ? '내 전체 운동 기록' : viewMode === 'calendar' ? '운동 달력' : viewMode === 'community' ? '실시간 운동 · 랭킹' : '오늘의 트레이닝';
  $('todayBadge').hidden = viewMode !== 'exercise' || !saved;
  $('exerciseLayout').hidden = viewMode !== 'exercise';
  $('topImportBtn').hidden = viewMode !== 'overview' && viewMode !== 'calendar';
  $('calendarSection').hidden = viewMode !== 'calendar';
  $('overviewSection').hidden = viewMode !== 'overview';
  $('communitySection').hidden = viewMode !== 'community';
  syncTopNav();
  $('partTabs').hidden = viewMode !== 'overview';
  $('exercises').hidden = true;
  $('overviewExtra').hidden = viewMode !== 'overview';
  if (viewMode === 'overview') renderOverviewExerciseSelect();
  renderCircuit();
  $('heroPartBadge').textContent = ex.part;
  $('exercise').textContent = ex.name;
  $('deleteExHeroBtn').hidden = false;
  $('goal').textContent = (weighted ? '+' + target.kg + ' kg · ' : '') + target.reps.join(' · ') + '회';
  $('goalTotal').textContent = `목표 총 ${total(target.reps)}회`;
  $('reason').textContent = target.reason;

  if (saved) {
    const next = recommend(settings(), logs.filter((r) => r.date <= today));
    $('reason').textContent =
      '다음 운동 목표 · ' + (weighted ? '+' + next.kg + ' kg · ' : '') + next.reps.join(' · ') + '회. ' + next.reason;
  }

  // Scientific Bodyweight <-> Weighted Equivalence Summary on Hero Card
  const equivEl = $('heroEquiv');
  if (equivEl) {
    const bp = getBodyProfile();
    const factor = bwFactorForExercise(ex.name);
    const repSample = target.reps[0] || 5;
    const baseLoad = bp.weight * factor + (weighted ? Number(target.kg) || 0 : 0);
    const est1RM = estimateCalisthenics1RM(baseLoad, repSample);
    const pairedEx = findPairedExercise(ex);
    const isCalisthenics = factor < 1 || /(풀업|턱걸이|딥스|딥\b|스쿼트|푸쉬업|푸시업|팔굽)/.test(ex.name.replace(/\s+/g, ''));
    if (isCalisthenics && est1RM > 0) {
      let equivSummary = '';
      if (!weighted) {
        const eq5 = estimateRepsForLoad(est1RM, bp.weight * factor + 5);
        const eq10 = estimateRepsForLoad(est1RM, bp.weight * factor + 10);
        const partsEq = [];
        if (eq5 > 0) partsEq.push(`+5kg 약 ${eq5}회`);
        if (eq10 > 0) partsEq.push(`+10kg 약 ${eq10}회`);
        equivSummary = partsEq.length ? ` ↔ ${pairedEx ? pairedEx.name : '중량'} ${partsEq.join(' · ')} 수준` : '';
      } else {
        const bwReps = estimateRepsForLoad(est1RM, bp.weight * factor);
        equivSummary = bwReps > 0 ? ` ↔ ${pairedEx ? pairedEx.name : '맨몸'} 약 ${bwReps}회 수준` : '';
      }
      equivEl.textContent = `체중 ${bp.weight}kg 기준 · 이동 하중 ${Math.round(baseLoad * 10) / 10}kg · 추정 1RM ${Math.round(est1RM * 10) / 10}kg${equivSummary}`;
      equivEl.hidden = false;
    } else {
      equivEl.hidden = true;
      equivEl.textContent = '';
    }
  }

  renderBodyProfileBtn();

  const actual = draft || saved;
  renderWeightControl($('load'), 'kg', actual?.kg ?? target.kg);
  const extra = !weighted && extraOn();
  renderSetRows($('sets'), target.reps, actual?.reps, {
    weighted: weighted || extra,
    extra,
    base: extra ? actual?.kg ?? 0 : actual?.kg ?? target.kg,
    kgs: actual?.reps ? (actual.kgs?.length === actual.reps.length ? actual.kgs : null) : null,
  });
  renderRestSetting();
  decorateSetRows();
  updateSessionVolume();

  const xb = $('extraKgBtn');
  if (xb) {
    xb.hidden = weighted;
    xb.setAttribute('aria-pressed', String(extra));
    xb.textContent = extra ? '중량+ 켜짐' : '중량+';
  }
  $('addSet').disabled = target.reps.length >= 100;
  $('removeSet').disabled = target.reps.length <= 1;
  syncEffortUI('effort', 'effortChoices', actual?.effort || '');
  $('save').textContent = saved ? '기록 고치기' : `✓ ${ex.name} 완료`;
  $('deleteToday').hidden = !saved;
  showNotice('');
  renderPartTabs();
  renderExerciseTabs();
  renderRoutineControls();
  renderTimerControls();
  if (viewMode === 'overview') renderOverview();
  if (viewMode === 'calendar') renderCalendar();
  if (viewMode !== 'community') drawProgress(logs);
  renderCommunity();
}

function values() {
  return {
    base: displayedBase,
    goals: [...target.reps],
    reps: [...document.querySelectorAll('#sets input.rep-input')].map((el) => el.value),
    kg: $('kg')?.value ?? 0,
    kgs: [...document.querySelectorAll('#sets input.set-kg-input')].map((el) => el.value),
    effort: $('effort').value,
  };
}

function editUsesKg() {
  return isWeighted() || Number(editingLog?.kg) > 0 || (editingLog?.kgs || []).some((x) => Number(x) > 0);
}

function openEditModal(record) {
  clearDeleteConfirmations();
  const ex = currentExercise();
  editingLog = {
    date: record.date,
    goal: [...record.goal],
    targetKg: record.targetKg,
    reps: record.reps.map(String),
    kg: record.kg,
    kgs: kgsFor(record).map(String),
    effort: record.effort,
    originalRecord: structuredClone(record),
  };
  $('editLogMeta').textContent = `${record.date} · ${ex.name}`;
  renderWeightControl($('editLogLoad'), 'editKg', editingLog.kg);
  renderSetRows($('editLogSets'), editingLog.goal, editingLog.reps, { weighted: editUsesKg(), extra: !isWeighted(), base: editingLog.kg, kgs: editingLog.kgs });
  $('editAddSet').disabled = editingLog.goal.length >= 100;
  $('editRemoveSet').disabled = editingLog.goal.length <= 1;
  syncEffortUI('editEffort', 'editEffortChoices', editingLog.effort);
  showNotice('', false, $('editLogNotice'));
  $('editLogDialog').showModal();
}

function captureEditModalState() {
  if (!editingLog) return;
  editingLog.reps = [...document.querySelectorAll('#editLogSets input.rep-input')].map((el) => el.value);
  if ($('editKg')) editingLog.kg = $('editKg').value;
  editingLog.kgs = [...document.querySelectorAll('#editLogSets input.set-kg-input')].map((el) => el.value);
  editingLog.effort = $('editEffort').value;
}

async function deleteSessionRecord(record) {
  if (!record) return;
  const date = record.date;
  if (!(await persist(key('log.' + date), null, record))) return;
  if (date === today) removeDraft(key('draft.' + date));
  if ($('editLogDialog').open) $('editLogDialog').close();
  editingLog = null;
  render();
  showNotice(date + ' 운동 기록을 삭제했어요.');
}

function openConfigModal(focusTarget = false) {
  clearDeleteConfirmations();
  const list = getExercises();
  const ex = currentExercise();
  const c = settings();
  $('exName').value = ex.name;
  setupPartPicker('exPart', 'configPartChips', ex.part);
  syncWeightedTypeUI('configWeighted', 'configTypeChoices', 'weightConfig', Boolean(ex.weighted));
  for (const field of ['base', 'count', 'startKg', 'stepKg']) $(field).value = c[field];
  $('deleteExercise').hidden = false;
  showNotice('', false, $('configNotice'));
  $('config').showModal();
  if (focusTarget === 'part') {
    $('exPart').focus();
    $('exPart').select();
  } else if (focusTarget) {
    $('exName').focus();
    $('exName').select();
  }
}

let newExPartManual = false;

function autoClassifyNewExercise() {
  const name = $('newExName').value.trim();
  const hint = $('newExPartHint');
  if (!name) {
    showNotice('', false, hint);
    return;
  }
  const part = classifyExercisePart(name);
  if (newExPartManual) return;
  if (part) {
    $('newExPart').value = part;
    syncPartChips('newExPart', 'newPartChips');
    showNotice(`'${name}'은(는) ${part}(으)로 자동 분류했어요. 다르면 아래에서 바꿔 주세요.`, false, hint);
  } else {
    showNotice('이름으로는 부위를 판단하기 어려워요. 아래에서 직접 골라 주세요.', false, hint);
  }
}

function openAddExerciseModal() {
  clearDeleteConfirmations();
  $('newExName').value = '';
  setupPartPicker('newExPart', 'newPartChips', activePart !== 'ALL' ? activePart : '등');
  newExPartManual = false;
  showNotice('', false, $('newExPartHint'));
  const partInput = $('newExPart');
  const basePartInput = partInput.oninput;
  partInput.oninput = () => {
    newExPartManual = true;
    basePartInput();
  };
  $('newPartChips').onclick = () => {
    newExPartManual = true;
  };
  syncWeightedTypeUI('newExWeighted', 'newExTypeChoices', 'newWeightConfig', false);
  $('newBase').value = '8';
  $('newCount').value = '3';
  $('newStartKg').value = '10';
  $('newStepKg').value = '2.5';
  showNotice('', false, $('addExNotice'));
  $('addExerciseDialog').showModal();
  $('newExName').focus();
}

// Timer Controls
$('timerToggle').onclick = async () => {
  today = day();
  rollTimerIfNewDay();
  const run = getTimerRun();
  if (run.running && run.date === today) {
    const totalToday = getTodayWorkoutSeconds();
    saveTimerRun({ running: false, finished: false, date: today, startedAt: null, baseSeconds: totalToday });
    await flushTimerRecord(true);
  } else {
    const curSec = getTodayWorkoutSeconds();
    saveTimerRun({ running: true, finished: false, date: today, startedAt: Date.now(), baseSeconds: curSec });
    if (!cloud.name) write(timerKey(today), { date: today, seconds: curSec });
  }
  renderTimerControls();
  renderRestSetting();
  decorateSetRows();
  syncPresenceAndBoard({ forceScore: true });
  renderCommunity();
};

$('timerFinish').onclick = async () => {
  today = day();
  rollTimerIfNewDay();
  const finalSec = getTodayWorkoutSeconds();
  saveTimerRun({ running: false, finished: true, date: today, startedAt: null, baseSeconds: finalSec });
  await flushTimerRecord(true);
  setGuide.rest = null;
  renderRestBar();
  renderTimerControls();
  renderRestSetting();
  decorateSetRows();
  syncPresenceAndBoard({ forceScore: true });
  renderCommunity();
  showNotice(`오늘 운동을 마쳤어요! (${formatHumanDuration(finalSec)} 기록됨)`);
  openWorkoutSummary(finalSec);
};

/* ==================== 운동 종료 요약 (시간 · 칼로리 · 볼륨 · PR · 이번 주) ==================== */
const CALISTHENICS_NAME_RE = /(풀업|턱걸이|딥스|딥\b|푸쉬업|푸시업|팔굽|스쿼트|친업|치닝|레그레이즈|머슬업)/;

function setLoadKg(ex, kgVal) {
  const bw = getBodyProfile().weight || 70;
  const ext = Number(kgVal) || 0;
  const calis = CALISTHENICS_NAME_RE.test(String(ex.name).replace(/\s+/g, ''));
  if (!ex.weighted) return Math.round((bw * bwFactorForExercise(ex.name) + ext) * 10) / 10; // 맨몸 + 중량+
  return calis ? Math.round((bw * bwFactorForExercise(ex.name) + ext) * 10) / 10 : ext;
}

function recordVolume(ex, rec) {
  const ks = kgsFor(rec);
  return (rec.reps || []).reduce((sum, n, i) => sum + (Number(n) || 0) * setLoadKg(ex, ks[i]), 0);
}

function recordBest1RM(ex, rec) {
  const ks = kgsFor(rec);
  return Math.max(0, ...(rec.reps || []).map((n, i) => estimateCalisthenics1RM(setLoadKg(ex, ks[i]), Number(n) || 0)));
}

function buildWorkoutSummary(finalSec) {
  const list = getExercises();
  const bw = getBodyProfile().weight || 70;
  const items = [];
  const dateSet = new Set();
  for (const ex of list) {
    const logs = sessionsFor(ex.id);
    logs.forEach((r) => dateSet.add(r.date));
    const rec = logs.find((r) => r.date === today);
    if (!rec) continue;
    const prevLogs = logs.filter((r) => r.date < today);
    const prev = prevLogs.at(-1) || null;
    const vol = recordVolume(ex, rec);
    const prevVol = prev ? recordVolume(ex, prev) : null;
    const best = recordBest1RM(ex, rec);
    const prevBest = prevLogs.length ? Math.max(...prevLogs.map((r) => recordBest1RM(ex, r))) : 0;
    const maxReps = Math.max(0, ...rec.reps);
    const prevMaxReps = prevLogs.length ? Math.max(...prevLogs.map((r) => Math.max(0, ...r.reps))) : 0;
    const topKg = ex.weighted ? maxKg(kgsFor(rec)) : 0;
    const prevTopKg = ex.weighted && prevLogs.length ? Math.max(...prevLogs.map((r) => maxKg(kgsFor(r)))) : 0;
    const prs = [];
    if (prevLogs.length) {
      if (ex.weighted && topKg > prevTopKg) prs.push(`최고 중량 ${prevTopKg} → ${topKg}kg`);
      if (maxReps > prevMaxReps) prs.push(`한 세트 최고 ${prevMaxReps} → ${maxReps}회`);
      if (!prs.length && best > prevBest * 1.005) prs.push(`추정 1RM ${Math.round(prevBest * 10) / 10} → ${Math.round(best * 10) / 10}kg`);
    }
    items.push({
      ex,
      rec,
      vol,
      volDelta: prevVol ? Math.round(((vol - prevVol) / prevVol) * 100) : null,
      prs,
      first: !prevLogs.length,
    });
  }
  const sets = items.reduce((a, it) => a + it.rec.reps.length, 0);
  const reps = items.reduce((a, it) => a + total(it.rec.reps), 0);
  const volume = items.reduce((a, it) => a + it.vol, 0);
  const hardFrac = items.length ? items.filter((it) => it.rec.effort === 'hard').length / items.length : 0.5;
  const met = 3.5 + 2.5 * hardFrac; // 근력운동 3.5(보통) ~ 6.0(격렬) MET, 운동 강도 기록 비율로 보간
  const estSec = finalSec > 0 ? finalSec : sets * (45 + getRestSeconds());
  const kcal = Math.round(met * bw * (estSec / 3600));
  const partSets = new Map();
  items.forEach((it) => partSets.set(it.ex.part, (partSets.get(it.ex.part) || 0) + it.rec.reps.length));
  // 이번 주(월~일) 운동일 수 / 연속 운동일
  const [y, m, d] = today.split('-').map(Number);
  const dow = (new Date(y, m - 1, d).getDay() + 6) % 7;
  const weekStart = offsetDateDays(today, -dow);
  const weekDays = [...dateSet].filter((dt) => dt >= weekStart && dt <= today).length;
  let streak = 0;
  for (let k = 0; k < 400; k++) {
    if (dateSet.has(offsetDateDays(today, -k))) streak++;
    else if (k > 0) break;
    else break;
  }
  return { items, sets, reps, volume, kcal, met, estSec, usedTimer: finalSec > 0, partSets, weekDays, streak, bw };
}

function fmtVolume(kg) {
  return kg >= 10000 ? `${(kg / 1000).toFixed(1)}t` : `${Math.round(kg).toLocaleString('ko-KR')}kg`;
}

function openWorkoutSummary(finalSecArg) {
  today = day();
  const finalSec = Number.isFinite(finalSecArg) ? finalSecArg : getTodayWorkoutSeconds();
  const sum = buildWorkoutSummary(finalSec);
  $('sumTime').textContent = finalSec > 0 ? formatHumanDuration(finalSec) : '기록 없음';
  $('sumKcal').textContent = sum.items.length || finalSec > 0 ? `약 ${sum.kcal} kcal` : '-';
  const prRows = sum.items.filter((it) => it.prs.length);
  const parts = [...sum.partSets.entries()].sort((a, b) => b[1] - a[1]);
  $('summaryBody').innerHTML = !sum.items.length
    ? '<p class="empty">오늘 저장된 세트 기록이 없어요. 운동 기록을 저장하면 볼륨과 PR도 여기서 볼 수 있어요.</p>'
    : `
    <div class="sum-grid">
      <div class="sum-stat"><span>총 세트</span><strong>${sum.sets}</strong></div>
      <div class="sum-stat"><span>총 반복</span><strong>${sum.reps}<small>회</small></strong></div>
      <div class="sum-stat"><span>총 볼륨</span><strong>${fmtVolume(sum.volume)}</strong></div>
      <div class="sum-stat"><span>이번 주</span><strong>${sum.weekDays}<small>일째</small></strong></div>
    </div>
    ${sum.streak >= 2 ? `<p class="sum-streak">🔥 ${sum.streak}일 연속 운동 중이에요</p>` : ''}
    ${prRows.length ? `
      <h3 class="sum-h">🏆 오늘의 기록 갱신</h3>
      <ul class="sum-pr">${prRows.map((it) => `<li><b>${escHtml(it.ex.name)}</b> ${it.prs.map(escHtml).join(' · ')}</li>`).join('')}</ul>` : ''}
    <h3 class="sum-h">종목별 결과</h3>
    <div class="sum-ex">
      ${sum.items
        .map(
          (it) => `
        <div class="sum-ex-row">
          <div>
            <strong>${escHtml(it.ex.name)}</strong>
            <small>${it.ex.weighted || Number(it.rec.kg) > 0 ? fmtKgs(it.rec) + ' · ' : ''}${it.rec.reps.join('·')}회</small>
          </div>
          <span class="sum-delta ${it.volDelta == null ? 'is-new' : it.volDelta >= 0 ? 'is-up' : 'is-down'}">${
            it.volDelta == null ? '첫 기록' : `지난번 대비 ${it.volDelta >= 0 ? '+' : ''}${it.volDelta}%`
          }</span>
        </div>`,
        )
        .join('')}
    </div>
    ${parts.length ? `<p class="sum-parts">부위별 세트 · ${parts.map(([p, n]) => `${escHtml(p)} ${n}`).join(' / ')}</p>` : ''}
    <p class="sum-foot">칼로리는 체중 ${sum.bw}kg, ${sum.usedTimer ? '운동 시간' : '세트 수 기준 추정 시간'}, 강도(MET ${sum.met.toFixed(1)})로 계산한 대략치예요. 볼륨은 (체중 반영 하중 + 추가 중량) × 반복 수의 합이에요.</p>`;
  if (!$('summaryDialog').open) $('summaryDialog').showModal();
}

$('timerSummary').onclick = () => openWorkoutSummary();
$('closeSummary').onclick = () => $('summaryDialog').close();
$('summaryDone').onclick = () => $('summaryDialog').close();
$('summaryToOverview').onclick = () => {
  $('summaryDialog').close();
  setViewMode('overview');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

// Trend card shortcut & Community Ranking Tabs & Nickname Modal
$('openOverviewBtn')?.addEventListener('click', () => {
  viewMode = 'overview';
  localStorage.setItem(prefix + 'view', 'overview');
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});
document.querySelector('.rank-mode-tabs').onclick = (e) => {
  const btn = e.target.closest('.rank-mode-btn');
  if (!btn) return;
  rankMode = btn.dataset.mode === 'today' ? 'today' : 'total';
  for (const el of document.querySelectorAll('.rank-mode-btn')) {
    el.setAttribute('aria-pressed', String(el.dataset.mode === rankMode));
  }
  renderCommunity();
};

$('editNicknameBtn').onclick = () => {
  $('nicknameInput').value = myNickname;
  showNotice('', false, $('nicknameNotice'));
  $('nicknameDialog').showModal();
  $('nicknameInput').focus();
  $('nicknameInput').select();
};

$('closeNickname').onclick = () => $('nicknameDialog').close();
$('cancelNickname').onclick = () => $('nicknameDialog').close();
$('nicknameForm').onsubmit = async (e) => {
  e.preventDefault();
  const next = $('nicknameInput').value.trim();
  if (!next) {
    showNotice('닉네임을 입력해 주세요.', true, $('nicknameNotice'));
    return;
  }
  if (liveBoard.isExcludedName(next)) {
    showNotice('테스트·관리자·금칙어가 포함된 이름은 공개 랭킹에 쓸 수 없어요.', true, $('nicknameNotice'));
    return;
  }
  myNickname = next;
  localStorage.setItem(NICKNAME_KEY, myNickname);
  $('nicknameDialog').close();
  syncPresenceAndBoard({ forceScore: true });
  renderCommunity();
  await liveBoard.fetchLeaderboard({ force: true });
};


/* ---------- 난이도 선택이 다음 운동에 주는 영향 미리보기 팝업 ---------- */
function explainEffortSingle(effort) {
  const ex = currentExercise();
  const goals = [...(target.reps || [])];
  if (!goals.length || !ex) return '';
  const reps = [...document.querySelectorAll('#sets input.rep-input')].map((el, i) => (el.value === '' ? goals[i] ?? 0 : Number(el.value) || 0));
  const kgs = [...document.querySelectorAll('#sets input.set-kg-input')].map((el) => Number(el.value) || 0);
  const past = sessionsFor().filter((r) => r.date < today);
  const rec = { date: today, reps, goal: goals, kg: isWeighted() ? maxKg(kgs, target.kg) : 0, effort };
  // 실제 다음 목표 계산과 똑같은 함수로 미리 계산해서 보여 준다
  const next = recommend(settings(), [...past, rec]);
  const fmt = (arr) => arr.join('·') + '회';
  const kgTxt = isWeighted() ? ` · ${next.kg}kg` : '';
  return `다음 <b>${escHtml(ex.name)}</b> 목표: <b>${fmt(next.reps)}${kgTxt}</b><br><span class="ep-why">${escHtml(next.reason)}</span>`;
}
function explainEffortCircuit(effort) {
  const names = circuitMembers().map((m) => escHtml(m.name)).join('·');
  return effort === 'room'
    ? `여유가 있으니 다음엔 <b>${names}</b> 각각 <b>가장 적게 한 세트에 1회씩 추가</b>된 목표가 나와요.`
    : `빠듯했으니 다음에도 <b>${names}</b>를 <b>오늘 한 횟수 그대로</b> 목표로 유지해요.`;
}
function showEffortPop(html) {
  if (!html) return;
  let el = document.getElementById('effortPop');
  if (!el) {
    el = document.createElement('div');
    el.id = 'effortPop';
    el.className = 'effort-pop';
    el.setAttribute('role', 'status');
    document.body.append(el);
    el.addEventListener('click', () => el.classList.remove('is-on'));
  }
  el.innerHTML = `<span class="ep-ic">↗</span><div><strong>다음 운동에는</strong><p>${html}</p></div><button type="button" class="ep-x" aria-label="닫기">✕</button>`;
  el.classList.remove('is-on');
  void el.offsetWidth;
  el.classList.add('is-on');
  clearTimeout(showEffortPop.t);
  showEffortPop.t = setTimeout(() => el.classList.remove('is-on'), 6000);
}

// Interactive Effort Segmented Controls
for (const [hiddenId, groupId, onSelect] of [
  ['effort', 'effortChoices', () => write(key('draft.' + today), values())],
  ['editEffort', 'editEffortChoices', () => captureEditModalState()],
]) {
  $(groupId).onclick = (e) => {
    const btn = e.target.closest('.effort-btn');
    if (!btn) return;
    syncEffortUI(hiddenId, groupId, btn.dataset.effort);
    onSelect?.();
    if (hiddenId === 'effort') showEffortPop(explainEffortSingle(btn.dataset.effort));
  };
}

// Interactive Weighted vs Bodyweight Toggles
for (const [hiddenId, groupId, weightGroupId] of [
  ['configWeighted', 'configTypeChoices', 'weightConfig'],
  ['newExWeighted', 'newExTypeChoices', 'newWeightConfig'],
]) {
  $(groupId).onclick = (e) => {
    const btn = e.target.closest('.effort-btn');
    if (!btn) return;
    syncWeightedTypeUI(hiddenId, groupId, weightGroupId, btn.dataset.weighted === '1');
  };
}

// Set Steppers + Input Autosave
attachStepperBehavior($('sets'), () => {
  updateSessionVolume();
  write(key('draft.' + today), values());
});
attachStepperBehavior($('load'), () => write(key('draft.' + today), values()));
attachStepperBehavior($('editLogSets'), () => {
  captureEditModalState();
  [...document.querySelectorAll('#editLogSets input.rep-input')].forEach((el, idx) => {
    const row = el.closest('.set-row');
    row.classList.toggle('is-met', el.value !== '' && Number(el.value) >= editingLog.goal[idx]);
  });
});
attachStepperBehavior($('editLogLoad'), captureEditModalState);

/* 중량 연동: 기본 중량을 바꾸면 같은 값이던 세트가, 한 세트 중량을 바꾸면 그 뒤에 같은 값이던 세트가 함께 바뀐다.
   (이미 끝낸 세트는 건드리지 않음) */
function propagateKg(container, input) {
  if (!input?.matches?.('.set-kg-input, #kg, #editKg')) return;
  const prev = input.dataset.prev;
  const next = input.value;
  if (next === '' || prev === undefined || prev === '') {
    if (next !== '') input.dataset.prev = next;
    return;
  }
  const inputs = [...container.querySelectorAll('input.set-kg-input')];
  const isSet = input.classList.contains('set-kg-input');
  const from = isSet ? inputs.indexOf(input) + 1 : 0;
  inputs.slice(from).forEach((el) => {
    if (el.closest('.set-row')?.classList.contains('is-done')) return;
    if (Number(el.value) === Number(prev)) {
      el.value = next;
      el.dataset.prev = next;
    }
  });
  input.dataset.prev = next;
}

$('session').oninput = (event) => {
  propagateKg($('sets'), event?.target);
  updateSessionVolume();
  write(key('draft.' + today), values());
};

$('extraKgBtn')?.addEventListener('click', () => {
  const on = !extraOn();
  setExtraOn(on);
  if (!on) {
    // 끄면 추가 중량은 0으로
    const d = values();
    d.kgs = d.kgs.map(() => 0);
    d.kg = 0;
    write(key('draft.' + today), d);
  } else write(key('draft.' + today), values());
  render();
});

$('fillGoal').onclick = () => {
  const inputs = [...document.querySelectorAll('#sets input.rep-input')];
  inputs.forEach((el, idx) => {
    el.value = String(target.reps[idx]);
  });
  updateSessionVolume();
  write(key('draft.' + today), values());
};

function changeSets(add) {
  const draft = values();
  if (add && draft.goals.length < 100) {
    draft.goals.push(draft.goals.at(-1));
    const filled = [...draft.reps].reverse().find((v) => v !== '' && v != null);
    draft.reps.push(filled ?? draft.goals.at(-1) ?? '');
    draft.kgs.push(draft.kgs.at(-1) ?? draft.kg);
  }
  if (!add && draft.goals.length > 1) {
    draft.goals.pop();
    draft.reps.pop();
    draft.kgs.pop();
  }
  if (write(key('draft.' + today), draft)) {
    render();
    document.querySelector('#sets .set-row:last-child input')?.focus();
  }
}



/* ==================== TODAY WORKOUT PLAN (한 장짜리 오늘 운동 목록) ==================== */
const planState = { panelOpen: true };
const currentPanelEl = $('currentPanel');

function fmtPlanSets(reps, kg, weighted) {
  const arr = (reps || []).filter((n) => Number.isFinite(Number(n)));
  if (!arr.length) return '';
  const same = arr.every((n) => n === arr[0]);
  const body = same ? `${arr.length}세트 X ${arr[0]}회` : `${arr.length}세트 · ${arr.join('/')}회`;
  return weighted && Number(kg) > 0 ? `+${kg}kg · ${body}` : body;
}

function planSummaryFor(ex) {
  try {
    const logs = sessionsFor(ex.id);
    const todayLog = logs.find((r) => r.date === today);
    if (todayLog) {
      return `${todayLog.reps.length}세트 · 총 ${total(todayLog.reps.map(Number))}회 완료`;
    }
    if (ex.id === id && target) return fmtPlanSets(target.reps, target.kg, Boolean(ex.weighted));
    const rec = recommend(settings(ex.id), logs.filter((r) => r.date < today), Boolean(ex.weighted), ex);
    return fmtPlanSets(rec.reps, rec.kg, Boolean(ex.weighted));
  } catch {
    return '';
  }
}

function renderOverviewExerciseSelect() {
  const sel = $('ovExSelect');
  if (!sel) return;
  const list = getExercises();
  sel.innerHTML = list.map((e) => `<option value="${escHtml(e.id)}"${e.id === id ? ' selected' : ''}>${escHtml(e.name)}</option>`).join('');
}

$('ovExSelect')?.addEventListener('change', (event) => {
  const next = event.target.value;
  if (!next || next === id) return;
  id = next;
  localStorage.setItem(prefix + 'selected', id);
  showAllHistory = false;
  render();
});

function renderWorkoutPlan() {
  const planEl = $('workoutPlan');
  if (!planEl) return;
  const list = getExercises();
  const showWelcome = shouldShowRoutineWelcome(list);
  $('workoutTop').hidden = showWelcome;
  planEl.hidden = showWelcome;
  currentPanelEl.hidden = showWelcome;
  if (showWelcome) {
    renderActionBar();
    return;
  }

  const rIds = getTodayRoutineIds(list);
  const byId = new Map(list.map((e) => [e.id, e]));
  const ids = rIds.length ? rIds : list.map((e) => e.id);
  const outside = !ids.includes(id) && byId.has(id);
  const doneCount = ids.filter((eid) => isExerciseDoneToday(eid)).length;
  $('wpCount').textContent = `총 ${ids.length}개`;
  $('wpDone').textContent = doneCount ? `· 완료 ${doneCount}` : '';
  $('wpAdd').hidden = list.length >= 30;

  const rows = $('wpRows');
  const nodes = [];
  const makeRow = (ex, idx, extra = false) => {
    const done = isExerciseDoneToday(ex.id);
    const active = ex.id === id;
    const el = document.createElement('div');
    el.className = `wp-row${active ? ' is-active' : ''}${done ? ' is-done' : ''}`;
    el.dataset.wpId = ex.id;
    const sub = planSummaryFor(ex);
    el.innerHTML = `
      <button type="button" class="wp-row-btn" data-wp-pick="${escHtml(ex.id)}" aria-expanded="${active ? String(planState.panelOpen) : 'false'}">
        <span class="wp-badge">${done ? '✓' : extra ? '＋' : idx + 1}</span>
        <span class="wp-main">
          <strong class="wp-name">${escHtml(ex.name)}</strong>
          <span class="wp-sub">${extra ? '오늘 순서 밖 · ' : ''}${escHtml(sub)}</span>
        </span>
        <span class="wp-chev" aria-hidden="true">${active ? (planState.panelOpen ? '⌃' : '⌄') : '›'}</span>
      </button>
      ${extra && rIds.length ? `<button type="button" class="wp-addroutine" data-wp-addroutine="${escHtml(ex.id)}">오늘 순서에 넣기</button>` : ''}`;
    return el;
  };
  ids.forEach((eid, idx) => {
    const ex = byId.get(eid);
    if (ex) nodes.push(makeRow(ex, idx));
  });
  if (outside) nodes.push(makeRow(byId.get(id), ids.length, true));
  rows.replaceChildren(...nodes);

  const activeRow = rows.querySelector('.wp-row.is-active');
  if (activeRow) activeRow.after(currentPanelEl);
  else rows.append(currentPanelEl);
  currentPanelEl.hidden = !planState.panelOpen;
  renderActionBar();
}

$('wpRows').addEventListener('click', (event) => {
  const add = event.target.closest('[data-wp-addroutine]');
  if (add) {
    saveTodayRoutineIds([...getTodayRoutineIds(), add.dataset.wpAddroutine]);
    render();
    return;
  }
  const pick = event.target.closest('[data-wp-pick]');
  if (!pick) return;
  const pickId = pick.dataset.wpPick;
  if (pickId === id) {
    planState.panelOpen = !planState.panelOpen;
    renderWorkoutPlan();
    return;
  }
  planState.panelOpen = true;
  switchToExerciseId(pickId);
  document.querySelector('.wp-row.is-active')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

$('wpReorder').addEventListener('click', openRoutineModal);
$('wpAdd').addEventListener('click', openAddExerciseModal);
$('wpManage').addEventListener('click', openManageExercisesModal);
$('wpImport').addEventListener('click', openImportMemoModal);
$('topImportBtn').addEventListener('click', openImportMemoModal);
$('wpCircuit').addEventListener('click', () => {
  if (!circuitState.open) $('circuitCard').querySelector('[data-cx-act="open"]')?.click();
  $('circuitCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

function setEmptyStateVisible(empty) {
  const tabs = $('partTabs');
  if (tabs) tabs.hidden = empty;
  if (empty) {
    for (const el of ['exerciseLayout', 'overviewSection', 'overviewExtra', 'calendarSection', 'communitySection', 'routineBar']) {
      const node = $(el);
      if (node) node.hidden = true;
    }
  }
}

function renderEmptyState() {
  setEmptyStateVisible(true);
  $('pageTitle').textContent = '운동을 만들어 주세요';
  $('exercise').textContent = '';
  $('todayBadge').hidden = true;
}


/* ==================== 달력 (내 운동 기록 보기 · 수정) ==================== */
const partColor = (p) => partColorFor(p, 0);

function collectDayRecords() {
  const map = new Map();
  for (const ex of getExercises()) {
    for (const rec of sessionsFor(ex.id)) {
      if (!map.has(rec.date)) map.set(rec.date, []);
      map.get(rec.date).push({ ex, rec });
    }
  }
  return map;
}

function renderCalendar() {
  const root = $('calendarSection');
  if (!root) return;
  const [ty, tm] = today.split('-').map(Number);
  if (calYear == null) {
    calYear = ty;
    calMonth = tm - 1;
  }
  if (!calSelected) calSelected = today;
  const byDate = collectDayRecords();
  const first = new Date(calYear, calMonth, 1);
  const lead = first.getDay(); // 일요일 시작
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const mk = (dd) => `${calYear}-${pad2(calMonth + 1)}-${pad2(dd)}`;

  let monthDays = 0;
  let monthSets = 0;
  for (let dd = 1; dd <= daysInMonth; dd++) {
    const list = byDate.get(mk(dd));
    if (list?.length) {
      monthDays++;
      monthSets += list.reduce((a, it) => a + it.rec.reps.length, 0);
    }
  }

  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span class="cal-cell is-empty"></span>');
  for (let dd = 1; dd <= daysInMonth; dd++) {
    const date = mk(dd);
    const list = byDate.get(date) || [];
    const parts = [...new Set(list.map((it) => it.ex.part))].slice(0, 3);
    const dow = (lead + dd - 1) % 7;
    cells.push(`
      <button type="button" class="cal-cell${list.length ? ' has-log' : ''}${date === today ? ' is-today' : ''}${date === calSelected ? ' is-selected' : ''}${dow === 0 ? ' is-sun' : ''}${dow === 6 ? ' is-sat' : ''}" data-cal-date="${date}" aria-label="${calMonth + 1}월 ${dd}일${list.length ? ` 운동 ${list.length}종목` : ''}">
        <span class="cal-num">${dd}</span>
        <span class="cal-dots">${parts.map((p) => `<i style="background:${partColor(p)}"></i>`).join('')}</span>
      </button>`);
  }

  const sel = byDate.get(calSelected) || [];
  const [sy, sm, sd] = calSelected.split('-').map(Number);
  const selLabel = new Date(sy, sm - 1, sd).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
  const detail = sel.length
    ? sel
        .map(({ ex, rec }) => {
          const ks = kgsFor(rec);
          return `
        <div class="cal-rec">
          <div class="cal-rec-main">
            <span class="cal-rec-dot" style="background:${partColor(ex.part)}"></span>
            <div>
              <strong>${escHtml(ex.name)}</strong>
              <small>${escHtml(ex.part)} · ${ex.weighted || Number(rec.kg) > 0 ? fmtKgs(rec) + ' · ' : ''}${rec.reps.length}세트${rec.restSec ? ' · 휴식 ' + fmtRest(rec.restSec) : ''}</small>
              <b>${rec.reps.join(' · ')}회 <em>(총 ${total(rec.reps)})</em></b>
            </div>
          </div>
          <div class="cal-rec-side">
            <span class="history-pill ${rec.effort === 'room' ? 'is-room' : 'is-hard'}">${rec.effort === 'room' ? '여유 2+' : '빠듯 0–1'}</span>
            <button type="button" class="mini-btn" data-cal-edit="${escHtml(ex.id)}" data-cal-edit-date="${rec.date}">수정</button>
          </div>
        </div>`;
        })
        .join('')
    : '<p class="empty">이 날은 운동 기록이 없어요.</p>';

  root.innerHTML = `
    <div class="card cal-card">
      <div class="cal-head">
        <button type="button" class="icon-close" data-cal-nav="-1" aria-label="이전 달">‹</button>
        <div class="cal-title">
          <strong>${calYear}년 ${calMonth + 1}월</strong>
          <small>운동한 날 ${monthDays}일 · 총 ${monthSets}세트</small>
        </div>
        <button type="button" class="icon-close" data-cal-nav="1" aria-label="다음 달">›</button>
        <button type="button" class="soft-btn cal-today-btn" data-cal-today="1">오늘</button>
      </div>
      <div class="cal-grid cal-dow"><span class="is-sun">일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span class="is-sat">토</span></div>
      <div class="cal-grid">${cells.join('')}</div>
    </div>
    <div class="card cal-detail">
      <div class="cal-detail-head">
        <h3>${selLabel}</h3>
        <button type="button" class="soft-btn" data-cal-add="${calSelected}">＋ 이 날 기록 추가</button>
      </div>
      ${detail}
    </div>`;
}

$('calendarSection').addEventListener('click', (event) => {
  const nav = event.target.closest('[data-cal-nav]');
  if (nav) {
    const next = new Date(calYear, calMonth + Number(nav.dataset.calNav), 1);
    calYear = next.getFullYear();
    calMonth = next.getMonth();
    renderCalendar();
    return;
  }
  if (event.target.closest('[data-cal-today]')) {
    const [y, m] = today.split('-').map(Number);
    calYear = y;
    calMonth = m - 1;
    calSelected = today;
    renderCalendar();
    return;
  }
  const dayBtn = event.target.closest('[data-cal-date]');
  if (dayBtn) {
    calSelected = dayBtn.dataset.calDate;
    renderCalendar();
    return;
  }
  const add = event.target.closest('[data-cal-add]');
  if (add) {
    $('memoInput').value = `${add.dataset.calAdd}\n`;
    openImportMemoModal();
    const ta = $('memoInput');
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
    return;
  }
  const edit = event.target.closest('[data-cal-edit]');
  if (edit) {
    const ex = getExercises().find((e) => e.id === edit.dataset.calEdit);
    if (!ex) return;
    calRestoreId = id;
    id = ex.id; // 수정 창은 현재 종목 기준이라 잠깐 바꿨다가 닫히면 되돌린다
    const rec = sessionsFor(ex.id).find((r) => r.date === edit.dataset.calEditDate);
    if (!rec) {
      id = calRestoreId;
      calRestoreId = null;
      return;
    }
    openEditModal(rec);
  }
});

$('editLogDialog').addEventListener('close', () => {
  if (calRestoreId == null) return;
  id = calRestoreId;
  calRestoreId = null;
  render();
});

function setViewMode(mode) {
  if (mode === 'exercise' && shouldShowRoutineWelcome()) skipTodayRoutinePrompt();
  viewMode = mode;
  localStorage.setItem(prefix + 'view', mode);
  render();
  if (mode === 'community') liveBoard.fetchLeaderboard();
}

for (const btn of document.querySelectorAll('#topNav .topnav-btn')) {
  btn.onclick = () => setViewMode(btn.dataset.view);
}
$('liveCountPill').onclick = (event) => {
  event.preventDefault();
  setViewMode('community');
};

function syncTopNav() {
  for (const btn of document.querySelectorAll('#topNav .topnav-btn')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.view === viewMode));
  }
}

/* ==================== FIRST RUN (EMPTY START) ==================== */
const FIRST_RUN_SUGGESTIONS = ['턱걸이', '푸쉬업', '딥스', '스쿼트', '벤치프레스', '데드리프트'];
let firstRunNames = [];
let firstRunDismissed = (() => {
  try {
    return sessionStorage.getItem('overload.firstRunBrowse') === '1';
  } catch {
    return false;
  }
})();

function hasAnyExerciseData() {
  const shortKeys = cloud.name
    ? Object.keys(records || {})
    : Object.keys(localStorage)
        .filter((k) => k.startsWith(prefix))
        .map((k) => k.slice(prefix.length));
  return shortKeys.some((k) => k === 'meta.exercises' || k.includes('.log.') || k.endsWith('.config') || k.startsWith('timer.'));
}

function renderFirstRun() {
  $('firstRunSuggest').innerHTML = FIRST_RUN_SUGGESTIONS.filter((n) => !firstRunNames.includes(n))
    .map((n) => `<button type="button" class="part-chip" data-fr-add="${escHtml(n)}">＋ ${escHtml(n)}</button>`)
    .join('');
  $('firstRunList').innerHTML = firstRunNames.length
    ? firstRunNames
        .map((n) => `<button type="button" class="part-chip" aria-pressed="true" data-fr-del="${escHtml(n)}" title="눌러서 빼기">${escHtml(n)} ✕</button>`)
        .join('')
    : '<span class="section-sub">아직 추가한 운동이 없어요.</span>';
  $('firstRunStart').disabled = !firstRunNames.length;
}

function addFirstRunName(raw) {
  const name = String(raw || '').trim().slice(0, 30);
  if (!name) return;
  if (firstRunNames.some((n) => n.toLowerCase() === name.toLowerCase())) {
    showNotice('이미 추가한 운동이에요.', true, $('firstRunNotice'));
    return;
  }
  if (firstRunNames.length >= 30) {
    showNotice('운동은 최대 30개까지 만들 수 있어요.', true, $('firstRunNotice'));
    return;
  }
  showNotice('', false, $('firstRunNotice'));
  firstRunNames.push(name);
  renderFirstRun();
}

function maybeShowFirstRun() {
  const dlg = $('firstRunDialog');
  if (!dlg || dlg.open || firstRunDismissed || !loaded) return;
  if (getExercises().length > 0 && hasAnyExerciseData()) return;
  firstRunNames = [];
  renderFirstRun();
  dlg.showModal();
  $('firstRunInput').focus();
}

$('firstRunDialog').oncancel = (event) => event.preventDefault();
$('firstRunInput').onkeydown = (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    addFirstRunName($('firstRunInput').value);
    $('firstRunInput').value = '';
  }
};
$('firstRunDialog').addEventListener('click', (event) => {
  const add = event.target.closest('[data-fr-add]');
  const del = event.target.closest('[data-fr-del]');
  if (add) addFirstRunName(add.dataset.frAdd);
  else if (del) {
    firstRunNames = firstRunNames.filter((n) => n !== del.dataset.frDel);
    renderFirstRun();
  }
});
$('firstRunDefaults').onclick = () => {
  // 그냥 둘러보기: 아무것도 저장하지 않고 창만 닫는다 (기본 운동으로 화면을 구경할 수 있어요)
  firstRunDismissed = true;
  try {
    sessionStorage.setItem('overload.firstRunBrowse', '1');
  } catch {}
  $('firstRunDialog').close();
  render();
};
$('firstRunForm').onsubmit = async (event) => {
  event.preventDefault();
  const pending = $('firstRunInput').value.trim();
  if (pending) {
    addFirstRunName(pending);
    $('firstRunInput').value = '';
  }
  if (!firstRunNames.length) {
    showNotice('운동을 하나 이상 추가해 주세요.', true, $('firstRunNotice'));
    return;
  }
  const items = [];
  const configs = [];
  for (const name of firstRunNames) {
    const inferred = inferCustomExerciseProps(name);
    const newId = 'ex_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + items.length;
    items.push({ id: newId, name, part: inferred.part, base: 8, weighted: inferred.weighted });
    configs.push({ fullKey: key('config', newId), value: { base: 8, count: 3, startKg: inferred.weighted ? 20 : 0, stepKg: 2.5 }, base: null });
  }
  const ok = await persistMany([{ fullKey: META_KEY, value: { items }, base: read(META_KEY) }, ...configs]);
  if (!ok) {
    showNotice('저장하지 못했어요. 잠시 후 다시 시도해 주세요.', true, $('firstRunNotice'));
    return;
  }
  id = items[0].id;
  localStorage.setItem(prefix + 'selected', id);
  viewMode = 'exercise';
  localStorage.setItem(prefix + 'view', 'exercise');
  $('firstRunDialog').close();
  render();
  syncPresenceAndBoard();
};

/* ==================== SET-BY-SET GUIDE (ACTION BAR + REST SHEET) ==================== */
const REST_SEC_KEY = prefix + 'restSeconds';
const REST_PRESETS = [30, 60, 90, 120, 150, 180];
const RING_LEN = 2 * Math.PI * 88;
const setGuide = { doneByKey: {}, sheetOpen: false, customOpen: false };
// 휴식 타이머도 새로고침 후 이어지게 저장
{
  const RK = 'overload.rest';
  let rest = null;
  try {
    const r = JSON.parse(localStorage.getItem(RK) || 'null');
    if (r && r.endsAt && Date.now() - r.endsAt < 10 * 60 * 1000) rest = r;
  } catch {}
  Object.defineProperty(setGuide, 'rest', {
    get: () => rest,
    set: (v) => {
      rest = v;
      try {
        if (v) localStorage.setItem(RK, JSON.stringify(v));
        else localStorage.removeItem(RK);
      } catch {}
    },
    enumerable: true,
  });
}

function getRestSeconds() {
  const n = Number(localStorage.getItem(REST_SEC_KEY));
  return Number.isFinite(n) && n >= 10 && n <= 900 ? Math.round(n) : 120;
}

function setRestSeconds(sec) {
  const v = Math.max(10, Math.min(900, Math.round(sec)));
  localStorage.setItem(REST_SEC_KEY, String(v));
  return v;
}

function isWorkoutRunning() {
  const run = getTimerRun();
  return Boolean(run.running && run.date === day());
}

function guideKey() {
  return id + ':' + today;
}

/* 세트 완료 표시도 저장: 새로고침해도 '1세트 완료'가 남아 있게 (종목·날짜·계정별) */
const doneStoreKey = (k) => `overload.setdone.${cloud.name || 'guest'}.${k}`;
class SavedSet extends Set {
  constructor(storeKey, init) {
    super(init);
    this.storeKey = storeKey;
  }
  persist() {
    try {
      if (this.size) localStorage.setItem(this.storeKey, JSON.stringify([...this]));
      else localStorage.removeItem(this.storeKey);
    } catch {}
  }
  add(v) {
    super.add(v);
    if (this.storeKey) this.persist();
    return this;
  }
  delete(v) {
    const r = super.delete(v);
    if (this.storeKey) this.persist();
    return r;
  }
  clear() {
    super.clear();
    if (this.storeKey) this.persist();
  }
}
function guideDone() {
  const gk = guideKey();
  if (!setGuide.doneByKey[gk]) {
    const sk = doneStoreKey(gk);
    let init = [];
    try {
      init = JSON.parse(localStorage.getItem(sk) || '[]');
    } catch {}
    setGuide.doneByKey[gk] = new SavedSet(sk, Array.isArray(init) ? init.filter(Number.isInteger) : []);
    // 지난 날짜 기록은 정리
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const kk = localStorage.key(i);
        if (kk && kk.startsWith('overload.setdone.') && !kk.endsWith(':' + today)) localStorage.removeItem(kk);
      }
    } catch {}
  }
  return setGuide.doneByKey[gk];
}

function fmtRest(sec) {
  const s = Math.max(0, Math.round(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

/* 권장 휴식시간: 목표 반복수 기준 (Schoenfeld 2016; Singer 2024; de Salles 2009) */
function recommendedRest() {
  const reps = (target?.reps || []).filter((n) => n > 0);
  const avg = reps.length ? reps.reduce((a, b) => a + b, 0) / reps.length : 8;
  if (avg <= 5) {
    return { sec: 180, why: '저반복(1~5회·고강도): 근력 향상엔 3분 이상 쉬는 쪽이 유리 (Schoenfeld 2016, de Salles 2009)' };
  }
  if (avg <= 12) {
    return { sec: 120, why: '6~12회: 근비대·근력 모두 1.5~2.5분 구간에서 효과가 충분 (Singer 2024: 90초 이후 이득은 완만)' };
  }
  return { sec: 90, why: '13회 이상(근지구력): 90초 안팎이면 충분, 길게 쉴 이득이 작음 (Singer 2024)' };
}

function parseRestInput(text) {
  const t = String(text).trim().replace(/분/g, ':').replace(/초/g, '');
  if (!t) return null;
  let sec;
  if (t.includes(':')) {
    const [m, sRaw] = t.split(':');
    const mm = Number(m || 0);
    const ss = Number(sRaw || 0);
    if (!Number.isFinite(mm) || !Number.isFinite(ss)) return null;
    sec = mm * 60 + ss;
  } else {
    const n = Number(t);
    if (!Number.isFinite(n)) return null;
    sec = n; // 숫자만 쓰면 초 단위 (예: 90 → 1:30)
  }
  return sec > 0 ? sec : null;
}

function restLeftSec() {
  const r = setGuide.rest;
  return r ? Math.ceil((r.endsAt - Date.now()) / 1000) : 0;
}

function firstTodoSetIdx() {
  const rows = document.querySelectorAll('#sets .set-row');
  const done = guideDone();
  for (let i = 0; i < rows.length; i++) if (!done.has(i)) return i;
  return -1;
}

/* ---------- 휴식 설정 요약 (세트 기록 카드 안) ---------- */
function renderRestSetting() {
  const el = $('restSetting');
  if (!el) return;
  el.innerHTML = `
    <span class="rest-label">세트 사이 휴식</span>
    <strong class="rest-val">${fmtRest(getRestSeconds())}</strong>
    <button type="button" class="soft-btn rest-open-btn" data-rest-open="1">변경 · 권장 보기</button>`;
}

/* ---------- 세트 행 꾸미기: 완료=회색, 현재=강조 ---------- */
function decorateSetRows() {
  const rows = [...document.querySelectorAll('#sets .set-row')];
  const done = guideDone();
  const nextIdx = rows.findIndex((_, i) => !done.has(i));
  rows.forEach((row, i) => {
    row.querySelector('.set-done-btn')?.remove();
    row.querySelector('.set-del-btn')?.remove();
    row.querySelector('.set-check-btn')?.remove();
    row.classList.toggle('is-done', done.has(i));
    row.classList.toggle('is-current', i === nextIdx);
    if (done.has(i)) {
      const undo = document.createElement('button');
      undo.type = 'button';
      undo.className = 'set-done-btn';
      undo.dataset.setUndo = String(i);
      undo.textContent = '↺';
      undo.title = '완료 취소';
      undo.setAttribute('aria-label', `${i + 1}세트 완료 취소`);
      row.append(undo);
    } else {
      // 세트마다 바로 누를 수 있는 완료 버튼 (지금 할 세트는 진하게)
      const chk = document.createElement('button');
      chk.type = 'button';
      chk.className = 'set-check-btn' + (i === nextIdx ? ' is-next' : '');
      chk.dataset.setCheck = String(i);
      chk.textContent = i === nextIdx ? '✓ 완료' : '✓';
      chk.setAttribute('aria-label', `${i + 1}세트 완료`);
      row.append(chk);
    }
    if (rows.length > 1) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'set-del-btn';
      del.dataset.setDel = String(i);
      del.textContent = '✕';
      del.title = `${i + 1}세트 삭제`;
      del.setAttribute('aria-label', `${i + 1}세트 삭제`);
      row.append(del);
    }
  });
  renderActionBar();
  pushLivePresence();
}

function removeSetAt(i) {
  const draft = values();
  if (draft.goals.length <= 1 || i < 0 || i >= draft.goals.length) return;
  draft.goals.splice(i, 1);
  draft.reps.splice(i, 1);
  draft.kgs.splice(i, 1);
  const done = guideDone();
  const shifted = [...done].filter((k) => k !== i).map((k) => (k > i ? k - 1 : k));
  done.clear();
  shifted.forEach((k) => done.add(k));
  setGuide.rest = null;
  if (write(key('draft.' + today), draft)) {
    render();
    renderRestBar();
    updateRestSheet();
  }
}

/* ---------- 하단 고정 액션바: [휴식 타이머] [세트 완료] ---------- */
function renderActionBar() {
  const bar = $('actionBar');
  if (!bar) return;
  const rows = document.querySelectorAll('#sets .set-row');
  const cx = circuitActive();
  const show =
    cx || (viewMode === 'exercise' && rows.length > 0 && getExercises().length > 0 && !$('currentPanel').hidden && !$('workoutPlan').hidden);
  bar.hidden = !show;
  document.body.classList.toggle('has-action-bar', show);
  bar.classList.toggle('is-circuit', cx);
  if (!show) return;
  if (cx) return renderCircuitActionBar();
  const done = guideDone();
  const doneCount = [...done].filter((k) => k < rows.length).length;
  const idx = firstTodoSetIdx();
  const exName = currentExercise()?.name || '';
  const nextName = getExercises().find((e) => e.id === nextExerciseIdAfter(id))?.name || '';
  $('abEx').innerHTML = `<b>${escHtml(exName)}</b> · ${doneCount}/${rows.length}세트${nextName ? ` <span class="ab-next">→ 다음 ${escHtml(nextName)}</span>` : ''}`;
  const doneBtn = $('abDone');
  const fin = idx === -1 ? finishStepAction() : null;
  doneBtn.textContent = idx === -1 ? fin.label : `${idx + 1}세트 완료`;
  doneBtn.classList.toggle('is-save', idx === -1);
  const running = isWorkoutRunning();
  $('abPause').textContent = running ? '⏸' : '▶';
  $('abTimer').classList.toggle('is-running', running);
  $('abTime').textContent = $('timerDisplay')?.textContent || '00:00';
}

function completeSet(i) {
  const done = guideDone();
  const rows = [...document.querySelectorAll('#sets .set-row')];
  if (i < 0 || i >= rows.length || done.has(i)) return;
  if (!isWorkoutRunning()) $('timerToggle').click(); // 첫 세트 완료 시 운동 타이머도 자동 시작
  const input = rows[i].querySelector('input');
  if (input && input.value === '') {
    input.value = String(target.reps[i] ?? 0);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  done.add(i);
  decorateSetRows();
  const next = rows.findIndex((_, k) => !done.has(k));
  if (next === -1) {
    setGuide.rest = null;
    renderRestBar();
    closeRestSheet();
    openEffortSheet();
  } else {
    startRest(next); // 세트 끝나면 바로 휴식 타이머 시작
    openRestSheet();
  }
}

/* 세트를 다 한 뒤 아래 버튼이 할 일:
   - 아직 이 운동을 기록 안 했거나 고친 게 있으면 → '이 운동 완료'(기록에 남기고 다음 목표 계산)
   - 이미 기록돼 있으면 → 다음 운동으로 / 마지막이면 운동 끝내기 */
function finishStepAction() {
  const ex = currentExercise();
  const saved = sessionsFor().find((r) => r.date === today);
  const v = values();
  const same =
    saved &&
    JSON.stringify(v.reps.map((x) => Number(x) || 0)) === JSON.stringify(saved.reps) &&
    (!v.effort || v.effort === saved.effort);
  if (!same) return { kind: 'save', label: `✓ ${ex?.name || '이 운동'} 완료` };
  const nextId = nextExerciseIdAfter(id);
  const nextEx = nextId && nextId !== id ? getExercises().find((e) => e.id === nextId) : null;
  if (nextEx && !isExerciseDoneToday(nextEx.id)) return { kind: 'next', label: `다음 운동 → ${nextEx.name}`, nextId: nextEx.id };
  const run = getTimerRun();
  if (run.finished && run.date === today && !run.running) return { kind: 'done', label: '✓ 오늘 운동 완료됨' };
  return { kind: 'finish', label: '✓ 운동 끝내기' };
}

function onActionDone() {
  if (circuitActive()) return onCircuitActionDone();
  const idx = firstTodoSetIdx();
  if (idx !== -1) {
    completeSet(idx);
    return;
  }
  const fin = finishStepAction();
  if (fin.kind === 'next') {
    id = fin.nextId;
    localStorage.setItem(prefix + 'selected', id);
    const nextEx = getExercises().find((e) => e.id === id);
    if (activePart !== 'ALL' && nextEx && nextEx.part !== activePart) {
      activePart = 'ALL';
      localStorage.setItem(prefix + 'part', 'ALL');
    }
    render();
    scrollToWorkoutTop();
    return;
  }
  if (fin.kind === 'finish') return $('timerFinish').click();
  if (fin.kind === 'done') return;
  if (!['room', 'hard'].includes($('effort').value)) {
    openEffortSheet();
    return;
  }
  $('session').requestSubmit();
}

/* ---------- 마지막 세트 후: 난이도 고르면 저장 + 바로 다음 운동 ---------- */
function openEffortSheet() {
  const nextId = nextExerciseIdAfter(id);
  const nextName = getExercises().find((e) => e.id === nextId)?.name;
  const sheet = $('effortSheet');
  sheet.innerHTML = `
    <div class="rs-handle" data-es="close"></div>
    <div class="rs-head">
      <strong>${escHtml(currentExercise()?.name || '')} 끝! 마지막 세트는 어땠나요?</strong>
      <button type="button" class="rs-close" data-es="close">나중에</button>
    </div>
    <p class="es-sub">${nextName ? `고르면 저장하고 바로 <b>${escHtml(nextName)}</b>(으)로 넘어가요.` : '고르면 오늘 기록을 저장해요.'}</p>
    <div class="es-choices">
      <button type="button" class="es-btn" data-es-effort="room"><strong>2회 이상 더 가능</strong><span>다음 세션 증량 · 반복 추가</span></button>
      <button type="button" class="es-btn" data-es-effort="hard"><strong>0–1회 더 가능</strong><span>현재 목표 유지</span></button>
    </div>`;
  sheet.hidden = false;
  $('restSheetBackdrop').hidden = false;
}

function closeEffortSheet() {
  $('effortSheet').hidden = true;
  if (!setGuide.sheetOpen) $('restSheetBackdrop').hidden = true;
}

$('effortSheet').addEventListener('click', (event) => {
  const eff = event.target.closest('[data-es-effort]');
  if (eff) {
    document.querySelector(`#effortChoices [data-effort="${eff.dataset.esEffort}"]`)?.click();
    closeEffortSheet();
    $('session').requestSubmit();
    return;
  }
  if (event.target.closest('[data-es="close"]')) closeEffortSheet();
});

/* ---------- 알림 ---------- */
function playRestDone() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      const ctx = new Ctx();
      const beep = (freq, start) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = freq;
        gain.gain.value = 0.08;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + 0.16);
      };
      beep(880, 0);
      beep(1175, 0.22);
    }
  } catch {
    // audio is optional
  }
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {
    // vibration is optional
  }
}

function goToNextSet(nextIdx) {
  const rows = [...document.querySelectorAll('#sets .set-row')];
  const row = rows[nextIdx];
  if (!row) return;
  row.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* ---------- 휴식 진행 ---------- */
function startRest(nextIdx, sec = getRestSeconds()) {
  setGuide.rest = {
    endsAt: Date.now() + sec * 1000,
    total: sec,
    nextIdx,
    exId: id,
    exName: currentExercise()?.name || '',
    alerted: false,
  };
  renderRestBar();
  updateRestSheet();
  pushLivePresence();
}

function stopRest(andGo = true) {
  const r = setGuide.rest;
  setGuide.rest = null;
  pushLivePresence();
  renderRestBar();
  closeRestSheet();
  if (andGo && r && r.exId === id) goToNextSet(r.nextIdx);
}

function tickRest() {
  const bar = $('abTime');
  if (bar) {
    bar.textContent = $('timerDisplay')?.textContent || '00:00';
    const running = isWorkoutRunning();
    $('abPause').textContent = running ? '⏸' : '▶';
    $('abTimer').classList.toggle('is-running', running);
  }
  const r = setGuide.rest;
  if (!r) return;
  const left = restLeftSec();
  if (left <= 0 && !r.alerted) {
    r.alerted = true;
    setGuide.rest = r;
    playRestDone();
    if (r.exId === id) goToNextSet(r.nextIdx);
  }
  renderRestBar();
  updateRestSheet();
}

/* 접힌 상태의 미니 휴식 바 (파스텔 + 물결). 물결 애니메이션이 매초 끊기지 않도록 DOM은 한 번만 만든다 */
function ensureRestBarDom(bar) {
  if (bar.dataset.built) return;
  const wave = (cls, y) =>
    `<path class="${cls}" d="M0 ${y} Q25 ${y - 12} 50 ${y} T100 ${y} T150 ${y} T200 ${y} T250 ${y} T300 ${y} T350 ${y} T400 ${y} T450 ${y} T500 ${y} T550 ${y} T600 ${y} T650 ${y} T700 ${y} T750 ${y} T800 ${y} V80 H0 Z"></path>`;
  bar.innerHTML = `
    <svg class="rb-waves" viewBox="0 0 800 80" preserveAspectRatio="none" aria-hidden="true">
      <g class="rb-wave rb-wave-a">${wave('rb-w1', 44)}</g>
      <g class="rb-wave rb-wave-b">${wave('rb-w2', 56)}</g>
    </svg>
    <button type="button" class="rest-bar-main" data-rest-open="1">
      <span class="rest-bar-label" id="rbLabel"></span>
      <strong class="rest-bar-time" id="rbTime"></strong>
    </button>
    <div class="rest-bar-actions">
      <button type="button" class="rb-skip" id="rbSkip" data-rest-act="skip"></button>
    </div>`;
  bar.dataset.built = '1';
}

function renderRestBar() {
  const bar = $('restBar');
  if (!bar) return;
  const r = setGuide.rest;
  if (!r || setGuide.sheetOpen) {
    bar.hidden = true;
    return;
  }
  ensureRestBarDom(bar);
  const left = restLeftSec();
  bar.hidden = false;
  const over = left <= 0;
  bar.className = over ? 'rest-bar is-over' : 'rest-bar';
  $('rbLabel').textContent = over ? `${r.exName} · 휴식 끝!` : `${r.exName} · 휴식 중 → 다음 ${r.nextIdx + 1}세트`;
  $('rbTime').textContent = over ? `${r.nextIdx + 1}세트 시작` : fmtRest(left);
  $('rbSkip').textContent = over ? '확인' : '건너뛰기';
}

/* ---------- 휴식 타이머 바텀시트 ---------- */
function buildRestSheet() {
  const sheet = $('restSheet');
  sheet.innerHTML = `
    <div class="rs-handle" data-rs="close"></div>
    <div class="rs-head">
      <strong>휴식 타이머</strong>
      <button type="button" class="rs-close" data-rs="close">접기 ▾</button>
    </div>
    <div class="rs-chips" id="rsChips"></div>
    <div class="rs-custom" id="rsCustom" hidden>
      <input id="restSecInput" class="rs-input" type="text" inputmode="numeric" autocomplete="off" placeholder="예: 90 또는 1:30" aria-label="휴식 시간 직접 입력">
      <button type="button" class="rs-apply" data-rs="apply">적용</button>
    </div>
    <div class="rs-ring-wrap rs-water-wrap">
      <svg class="rs-water" viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <clipPath id="rsClip"><circle cx="100" cy="100" r="92"></circle></clipPath>
          <linearGradient id="rsWaterGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#9ec3f5"></stop>
            <stop offset="1" stop-color="#b9b0f2"></stop>
          </linearGradient>
          <linearGradient id="rsVesselGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#dbeafe"></stop>
            <stop offset="0.55" stop-color="#e6efff"></stop>
            <stop offset="1" stop-color="#ece6ff"></stop>
          </linearGradient>
          <linearGradient id="rsVesselOver" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#d6f5e6"></stop>
            <stop offset="0.55" stop-color="#e4f8ee"></stop>
            <stop offset="1" stop-color="#e3f4ff"></stop>
          </linearGradient>
        </defs>
        <circle class="rs-vessel" cx="100" cy="100" r="92"></circle>
        <g clip-path="url(#rsClip)">
          <g id="rsLevel" class="rs-level">
            <g class="rs-wave rs-wave-back"><path d="M0 0 Q25 -9 50 0 T100 0 T150 0 T200 0 T250 0 T300 0 T350 0 T400 0 V260 H0 Z"></path></g>
            <g class="rs-wave rs-wave-front"><path d="M0 0 Q25 9 50 0 T100 0 T150 0 T200 0 T250 0 T300 0 T350 0 T400 0 V260 H0 Z"></path></g>
            <circle class="rs-bubble b1" cx="70" cy="190" r="4"></circle>
            <circle class="rs-bubble b2" cx="118" cy="200" r="3"></circle>
            <circle class="rs-bubble b3" cx="140" cy="185" r="5"></circle>
          </g>
        </g>
        <circle class="rs-vessel-rim" cx="100" cy="100" r="92"></circle>
      </svg>
      <div class="rs-ring-center">
        <strong id="rsTime">2:00</strong>
        <span id="rsSub"></span>
      </div>
    </div>
    <div class="rs-adj">
      <button type="button" data-rs="minus">− 10초</button>
      <button type="button" data-rs="plus">+ 10초</button>
    </div>
    <button type="button" class="rs-main" id="rsMain" data-rs="main">휴식 시작</button>
    <p class="rs-why" id="rsWhy"></p>`;
}

function renderRestChips() {
  const box = $('rsChips');
  if (!box) return;
  const cur = getRestSeconds();
  const reco = recommendedRest();
  const isPreset = REST_PRESETS.includes(cur);
  const chips = [
    `<button type="button" class="rs-chip is-reco${cur === reco.sec && !setGuide.customOpen ? ' is-active' : ''}" data-rs-sec="${reco.sec}">✨ 권장 ${fmtRest(reco.sec)}</button>`,
    ...REST_PRESETS.map(
      (sec) =>
        `<button type="button" class="rs-chip${cur === sec && !setGuide.customOpen && sec !== reco.sec ? ' is-active' : ''}" data-rs-sec="${sec}">${fmtRest(sec)}</button>`,
    ),
    `<button type="button" class="rs-chip${setGuide.customOpen || (!isPreset && cur !== reco.sec) ? ' is-active' : ''}" data-rs="custom">${!isPreset && cur !== reco.sec ? fmtRest(cur) + ' · ' : ''}직접 입력</button>`,
  ];
  box.innerHTML = chips.join('');
  $('rsWhy').textContent = '💡 ' + reco.why;
  $('rsCustom').hidden = !setGuide.customOpen;
}

function updateRestSheet() {
  if (!setGuide.sheetOpen || !$('rsTime')) return;
  const r = setGuide.rest;
  const left = restLeftSec();
  const main = $('rsMain');
  let frac = 1;
  let timeText;
  let sub;
  if (r && left > 0) {
    frac = Math.max(0, Math.min(1, (r.endsAt - Date.now()) / 1000 / r.total));
    timeText = fmtRest(left);
    sub = `다음 ${r.nextIdx + 1}세트 준비`;
    main.textContent = '휴식 중단';
    main.className = 'rs-main is-stop';
  } else if (r) {
    frac = 0;
    timeText = '0:00';
    sub = '휴식 끝!';
    main.textContent = `${r.nextIdx + 1}세트 시작`;
    main.className = 'rs-main is-go';
  } else {
    timeText = fmtRest(getRestSeconds());
    sub = '세트 사이 휴식';
    main.textContent = '휴식 시작';
    main.className = 'rs-main';
  }
  $('rsTime').textContent = timeText;
  $('rsSub').textContent = sub;
  // 물 높이: 남은 시간 비율만큼 차 있고, 시간이 지날수록 물이 줄어든다
  const y = 4 + (1 - frac) * 204;
  $('rsLevel').style.transform = `translateY(${y.toFixed(1)}px)`;
  const wrap = document.querySelector('.rs-water-wrap');
  wrap.classList.toggle('is-over', Boolean(r) && left <= 0);
  wrap.classList.toggle('is-idle', !r);
}

function openRestSheet() {
  buildRestSheet();
  setGuide.sheetOpen = true;
  setGuide.customOpen = false;
  $('restSheet').hidden = false;
  $('restSheetBackdrop').hidden = false;
  renderRestChips();
  updateRestSheet();
  renderRestBar();
}

function closeRestSheet() {
  setGuide.sheetOpen = false;
  setGuide.customOpen = false;
  $('restSheet').hidden = true;
  $('restSheetBackdrop').hidden = true;
  renderRestBar();
}

function applyRestSeconds(sec) {
  const v = setRestSeconds(sec);
  if (setGuide.rest) {
    setGuide.rest.endsAt = Date.now() + v * 1000;
    setGuide.rest.total = v;
    setGuide.rest.alerted = false;
  }
  renderRestSetting();
  renderRestChips();
  updateRestSheet();
}

function adjustRest(deltaSec) {
  const r = setGuide.rest;
  if (r) {
    r.endsAt = Math.max(Date.now() + 1000, r.endsAt + deltaSec * 1000);
    r.total = Math.max(10, r.total + deltaSec);
    r.alerted = false;
    updateRestSheet();
  } else {
    applyRestSeconds(getRestSeconds() + deltaSec);
  }
}

$('restSheet').addEventListener('click', (event) => {
  const chip = event.target.closest('[data-rs-sec]');
  if (chip) {
    setGuide.customOpen = false;
    applyRestSeconds(Number(chip.dataset.rsSec));
    return;
  }
  const act = event.target.closest('[data-rs]')?.dataset.rs;
  if (!act) return;
  if (act === 'close') closeRestSheet();
  else if (act === 'minus') adjustRest(-10);
  else if (act === 'plus') adjustRest(10);
  else if (act === 'custom') {
    setGuide.customOpen = !setGuide.customOpen;
    renderRestChips();
    if (setGuide.customOpen) {
      const input = $('restSecInput');
      input.value = fmtRest(getRestSeconds());
      input.focus();
      input.select();
    }
  } else if (act === 'apply') {
    const sec = parseRestInput($('restSecInput').value);
    if (sec != null) applyRestSeconds(sec);
    setGuide.customOpen = false;
    renderRestChips();
  } else if (act === 'main') {
    const r = setGuide.rest;
    if (!r) {
      if (circuitActive()) startCircuitRest(circuitNextRound());
      else {
        const idx = firstTodoSetIdx();
        startRest(idx === -1 ? 0 : idx);
      }
    } else {
      stopRest(true);
    }
  }
});

$('restSheet').addEventListener('keydown', (event) => {
  if (event.target.id === 'restSecInput' && event.key === 'Enter') {
    event.preventDefault();
    $('restSheet').querySelector('[data-rs="apply"]').click();
  }
});

$('restSheetBackdrop').addEventListener('click', () => {
  closeRestSheet();
  closeEffortSheet();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (setGuide.sheetOpen) closeRestSheet();
    if (!$('effortSheet').hidden) closeEffortSheet();
  }
});

/* 이벤트 위임: 세트 행 / 설정 요약 / 미니 바 / 액션바 */
$('sets').addEventListener('click', (event) => {
  const delBtn = event.target.closest('[data-set-del]');
  if (delBtn) {
    removeSetAt(Number(delBtn.dataset.setDel));
    return;
  }
  const chk = event.target.closest('[data-set-check]');
  if (chk) {
    completeSet(Number(chk.dataset.setCheck));
    return;
  }
  const undo = event.target.closest('[data-set-undo]');
  if (undo) {
    guideDone().delete(Number(undo.dataset.setUndo));
    setGuide.rest = null;
    decorateSetRows();
    renderRestBar();
  }
});

$('restSetting').addEventListener('click', (event) => {
  if (event.target.closest('[data-rest-open]')) openRestSheet();
});

$('restBar').addEventListener('click', (event) => {
  if (event.target.closest('[data-rest-act]')) {
    stopRest(true);
    return;
  }
  if (event.target.closest('[data-rest-open]')) openRestSheet();
});

$('abDone').addEventListener('click', onActionDone);
$('abRest').addEventListener('click', () => (setGuide.sheetOpen ? closeRestSheet() : openRestSheet()));
$('abTimer').addEventListener('click', () => {
  $('timerToggle').click();
  renderActionBar();
});

/* ==================== CIRCUIT (BUNDLED SET) LOGGING ==================== */
const circuitState = { open: false, members: null, touched: false, rounds: [{}], effort: '', done: new Set(), saved: null, kgOn: false };

/* 서킷 진행 상황도 단일 세트처럼 저장해서, 새로고침·앱 재실행 후에도 이어서 하게 한다 (오늘 날짜·계정별) */
const circuitDraftKey = () => `overload.circuit.${cloud.name || 'guest'}.${today}`;
function saveCircuitDraft() {
  if (!loaded) return; // 기록을 다 불러오기 전에 빈 상태로 덮어쓰지 않게
  try {
    const d = { runId: circuitState.runId || null, folded: Boolean(circuitState.folded), kgOn: circuitState.kgOn, open: circuitState.open, members: circuitState.members, touched: circuitState.touched, rounds: circuitState.rounds, effort: circuitState.effort, done: [...circuitState.done], saved: circuitState.saved };
    localStorage.setItem(circuitDraftKey(), JSON.stringify(d));
  } catch {}
}
function restoreCircuitDraft() {
  const k = circuitDraftKey();
  if (circuitState.loadedKey === k) return;
  circuitState.loadedKey = k;
  try {
    const d = JSON.parse(localStorage.getItem(k) || 'null');
    if (!d) return;
    Object.assign(circuitState, {
      open: Boolean(d.open),
      members: Array.isArray(d.members) ? d.members : null,
      touched: Boolean(d.touched),
      rounds: Array.isArray(d.rounds) && d.rounds.length ? d.rounds.map((r) => (r && typeof r === 'object' && !Array.isArray(r) ? r : {})) : [{}],
      effort: d.effort || '',
      done: new Set(Array.isArray(d.done) ? d.done : []),
      saved: d.saved || null,
      kgOn: Boolean(d.kgOn),
      folded: Boolean(d.folded),
      runId: d.runId || null,
    });
    // 지난 날짜 초안은 지운다
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const kk = localStorage.key(i);
      if (kk && kk.startsWith(`overload.circuit.${cloud.name || 'guest'}.`) && kk !== k) localStorage.removeItem(kk);
    }
  } catch {}
}

function circuitCandidates() {
  return getExercises().filter((ex) => !ex.weighted);
}

function circuitMembers() {
  const cands = circuitCandidates();
  const ids = new Set(cands.map((ex) => ex.id));
  // 로그인 기록을 아직 불러오기 전에는(운동 목록이 비었거나 기본값) 고른 종목을 건드리지 않는다
  if (!loaded) {
    const byId0 = new Map(cands.map((ex) => [ex.id, ex]));
    return (circuitState.members || []).map((i) => byId0.get(i)).filter(Boolean);
  }
  if (!circuitState.members) {
    const defaults = ['pull', 'push', 'dip', 'squat'].filter((i) => ids.has(i));
    circuitState.members = defaults.length ? defaults : cands.slice(0, 4).map((ex) => ex.id);
  }
  const kept = circuitState.members.filter((i) => ids.has(i));
  if (kept.length) circuitState.members = kept;
  else if (!circuitState.touched) circuitState.members = cands.slice(0, 4).map((ex) => ex.id);
  // 사용자가 정한 순서대로 (chip을 고른 순서 · ‹ › 로 바꾼 순서)
  const byId = new Map(cands.map((ex) => [ex.id, ex]));
  return circuitState.members.map((i) => byId.get(i)).filter(Boolean);
}

function collectCircuitGroups(limit = 5) {
  const groups = new Map();
  for (const ex of getExercises()) {
    for (const log of sessionsFor(ex.id)) {
      if (!log?.circuit?.id) continue;
      const g = groups.get(log.circuit.id) || { id: log.circuit.id, date: log.date, byEx: [] };
      g.byEx.push({ ex, log });
      groups.set(log.circuit.id, g);
    }
  }
  return [...groups.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, limit);
}

function renderCircuitHistory() {
  const groups = collectCircuitGroups();
  if (!groups.length) return '<p class="empty">아직 저장한 서킷 기록이 없어요.</p>';
  return groups
    .map((g) => {
      const roundCount = Math.max(...g.byEx.map(({ log }) => Number(log.circuit.rounds) || 0));
      const lines = [];
      for (let i = 0; i < roundCount; i += 1) {
        const parts = g.byEx.map(({ ex, log }) => `${escHtml(ex.name)} ${log.reps[(Number(log.circuit.start) || 0) + i] ?? 0}`);
        lines.push(`<li><b>${i + 1}세트</b> ${parts.join(' · ')}</li>`);
      }
      return `
        <div class="circuit-hist">
          <strong>${escHtml(g.date.slice(5).replace('-', '/'))} · ${g.byEx.length}종목 × ${roundCount}세트</strong>
          <ul>${lines.join('')}</ul>
        </div>`;
    })
    .join('');
}

function renderCircuit() {
  const root = $('circuitCard');
  if (!root) return;
  restoreCircuitDraft();
  saveCircuitDraft();
  if (!circuitState.open) {
    root.classList.add('is-collapsed');
    root.innerHTML = `
      <div class="circuit-collapsed">
        <div>
          <strong>묶음 세트(서킷)로 하시나요?</strong>
          <p class="section-sub">여러 종목을 묶어서 1세트로 입력할 수 있어요. 기본은 아래 단일 세트 기록이에요.</p>
        </div>
        <button type="button" class="soft-btn" data-cx-act="open">묶음 세트로 기록</button>
      </div>`;
    renderActionBar();
    return;
  }
  root.classList.remove('is-collapsed');
  const cands = circuitCandidates();
  const members = circuitMembers();
  const rounds = circuitState.rounds;
  // 단일 종목처럼 한 줄로 접기
  const nDone = [...circuitState.done].filter((k) => k < rounds.length).length;
  const label = members.map((m) => m.name).join('·') || '종목 선택 전';
  const sub = circuitState.saved
    ? `✓ ${circuitState.saved.rounds}세트 완료 · 기록에 저장됨`
    : `${nDone}/${rounds.length}세트${nDone ? ' 진행 중' : ''}${circuitState.kgOn ? ' · 중량+' : ''}`;
  root.classList.toggle('is-folded', Boolean(circuitState.folded));
  if (circuitState.folded) {
    root.innerHTML = `
      <div class="wp-row cx-fold-row${circuitState.saved ? ' is-done' : ''}">
        <button type="button" class="wp-row-btn" data-cx-act="unfold" aria-expanded="false">
          <span class="wp-badge">${circuitState.saved ? '✓' : '🔗'}</span>
          <span class="wp-main">
            <strong class="wp-name">서킷 · ${escHtml(label)}</strong>
            <span class="wp-sub">${escHtml(sub)}</span>
          </span>
          <span class="wp-chev" aria-hidden="true">⌄</span>
        </button>
      </div>`;
    renderActionBar();
    pushLivePresence();
    return;
  }
  // 펼친 상태도 단일 종목처럼: 맨 위 줄을 누르면 접힌다
  root.innerHTML = `
    <div class="wp-row is-active cx-fold-row cx-open-row${circuitState.saved ? ' is-done' : ''}">
      <button type="button" class="wp-row-btn" data-cx-act="fold" aria-expanded="true">
        <span class="wp-badge">${circuitState.saved ? '✓' : '🔗'}</span>
        <span class="wp-main">
          <strong class="wp-name">서킷 · ${escHtml(label)}</strong>
          <span class="wp-sub">${escHtml(sub)}</span>
        </span>
        <span class="wp-chev" aria-hidden="true">⌃</span>
      </button>
    </div>
    <div class="circuit-members" role="group" aria-label="묶을 종목">
      ${cands
        .map(
          (ex) =>
            `<button type="button" class="part-chip" data-cx-member="${escHtml(ex.id)}" aria-pressed="${circuitState.members.includes(ex.id)}">${escHtml(ex.name)}</button>`,
        )
        .join('')}
    </div>
    ${
      members.length
        ? `
    <div class="circuit-grid" style="grid-template-columns: 50px repeat(${members.length}, minmax(0, 1fr)) 44px;">
      <span></span>${members
        .map(
          (ex, mi) =>
            `<span class="circuit-head${members.length > 1 ? ' is-draggable' : ''}" data-cx-col="${mi}" title="끌어서 순서 바꾸기">${members.length > 1 ? '<i class="cx-grip" aria-hidden="true">⠿</i>' : ''}<em>${escHtml(ex.name)}</em></span>`,
        )
        .join('')}<span class="circuit-head">완료</span>
      ${rounds
        .map(
          (row, ri) =>
            `<span class="circuit-rn${circuitState.done.has(ri) ? ' is-done' : ''}">${ri + 1}세트</span>${members
              .map(
                (ex) =>
                  `<div class="cx-cell"><input type="number" inputmode="numeric" min="0" max="999" class="${circuitState.done.has(ri) ? 'is-done' : ''}" data-cx-round="${ri}" data-cx-ex="${escHtml(ex.id)}" value="${row[ex.id] ?? ''}" aria-label="${ri + 1}세트 ${escHtml(ex.name)} 횟수">${
                    circuitState.kgOn
                      ? `<label class="cx-kg${circuitState.done.has(ri) ? ' is-done' : ''}"><span>+</span><input type="number" inputmode="decimal" min="0" max="300" step="0.5" data-cx-round="${ri}" data-cx-ex="${escHtml(ex.id)}@kg" value="${row[ex.id + '@kg'] ?? ''}" placeholder="0" aria-label="${ri + 1}세트 ${escHtml(ex.name)} 추가 중량"><span>kg</span></label>`
                      : ''
                  }</div>`,
              )
              .join('')}<button type="button" class="cx-check${circuitState.done.has(ri) ? ' is-done' : ''}" data-cx-done="${ri}" aria-label="${ri + 1}세트 완료" aria-pressed="${circuitState.done.has(ri)}">✓</button>`,
        )
        .join('')}
    </div>
    <div class="set-tools">
      <button type="button" class="soft-btn" data-cx-act="add">＋ 세트 추가</button>
      <button type="button" class="soft-btn cx-kg-btn" data-cx-act="kg" aria-pressed="${circuitState.kgOn}">${circuitState.kgOn ? '중량+ 켜짐' : '중량+'}</button>
      <button type="button" class="soft-btn" data-cx-act="remove">− 마지막 세트 빼기</button>
      <button type="button" class="soft-btn cx-close-btn" data-cx-act="close" title="서킷을 닫고 단일 세트로">서킷 닫기</button>
    </div>
    <div class="effort-block">
      <span class="effort-label">마지막 세트가 어땠나요?</span>
      <div class="effort-choices" role="group" aria-label="서킷 마지막 세트 체감 난이도">
        <button type="button" class="effort-btn" data-cx-effort="room" aria-pressed="${circuitState.effort === 'room'}"><strong>2회 이상 더 가능</strong><span>다음엔 반복 추가</span></button>
        <button type="button" class="effort-btn" data-cx-effort="hard" aria-pressed="${circuitState.effort === 'hard'}"><strong>0–1회 더 가능</strong><span>현재 유지</span></button>
      </div>
    </div>
    <div class="submit-row"><button type="button" class="primary-btn" data-cx-act="save">✓ 서킷 완료</button></div>
    ${circuitSavedPanel()}`
        : '<p class="empty">묶을 종목을 하나 이상 골라 주세요.</p>'
    }
    <p role="status" class="notice" id="circuitNotice"></p>
  `;
  renderActionBar();
  pushLivePresence();
}

/* 서킷 저장 뒤 다음 할 일: 운동 끝내기 / 계속하기 */
function circuitSavedPanel() {
  const sv = circuitState.saved;
  if (!sv) return '';
  const run = getTimerRun();
  const finished = Boolean(run.finished && run.date === today && !run.running);
  return `<div class="cx-saved">
    <div><strong>✓ 서킷 ${sv.rounds}세트 완료 · 기록에 저장됨</strong><span>오늘 운동 시간 ${formatHumanDuration(getTodayWorkoutSeconds())}${finished ? ' · 운동 끝냄' : ''}</span></div>
    <div class="cx-saved-btns">
      ${finished ? '' : '<button type="button" class="primary-btn" data-cx-act="finish">✓ 운동 끝내기</button>'}
      <button type="button" class="soft-btn" data-cx-act="more">서킷 한 번 더</button>
      <button type="button" class="soft-btn" data-cx-act="close">단일 세트로</button>
    </div></div>`;
}

/* 서킷 한 세트 완료: 빈 칸은 앞 세트 값으로 채우고, 운동 타이머를 켜고, 휴식 타이머를 돌린다 */
function completeCircuitRound(ri) {
  const members = circuitMembers();
  const row = circuitState.rounds[ri];
  if (!row) return;
  if (circuitState.done.has(ri)) {
    circuitState.done.delete(ri);
    renderCircuit();
    return;
  }
  const prev = circuitState.rounds[ri - 1] || {};
  for (const ex of members) {
    if (row[ex.id] === undefined || row[ex.id] === '') row[ex.id] = prev[ex.id] ?? '';
    if (circuitState.kgOn && (row[ex.id + '@kg'] === undefined || row[ex.id + '@kg'] === '')) row[ex.id + '@kg'] = prev[ex.id + '@kg'] ?? '';
  }
  if (!members.some((ex) => Number(row[ex.id]) > 0)) {
    showNotice('이 세트의 횟수를 먼저 넣어 주세요.', true, $('circuitNotice'));
    return;
  }
  circuitState.done.add(ri);
  circuitState.saved = null;
  if (!isWorkoutRunning()) $('timerToggle').click();
  renderCircuit();
  startCircuitRest(ri + 1);
  openRestSheet(); // 단일 세트처럼 세트 끝나면 휴식 타이머 시트가 바로 뜬다
}

/* ---------- 서킷도 '하나의 운동'처럼: 아래 고정 바 · 휴식 시트 ---------- */
function circuitActive() {
  return circuitState.open && viewMode === 'exercise' && circuitMembers().length > 0 && !circuitState.saved && !circuitState.folded;
}
function circuitLabel() {
  return circuitMembers().map((ex) => ex.name).join('·');
}
function circuitNextRound() {
  const i = circuitState.rounds.findIndex((_, k) => !circuitState.done.has(k));
  return i === -1 ? circuitState.rounds.length : i;
}
function startCircuitRest(nextIdx) {
  setGuide.rest = { endsAt: Date.now() + getRestSeconds() * 1000, total: getRestSeconds(), nextIdx, exId: '__circuit__', exName: `서킷 ${circuitLabel()}`, alerted: false };
  renderRestBar();
  updateRestSheet();
  pushLivePresence();
}
function renderCircuitActionBar() {
  const n = circuitState.rounds.length;
  const doneCount = [...circuitState.done].filter((k) => k < n).length;
  const next = circuitNextRound();
  $('abEx').innerHTML = `<b>🔗 서킷</b> · ${doneCount}/${n}세트 <span class="ab-next">${escHtml(circuitLabel())}</span>`;
  const doneBtn = $('abDone');
  const allDone = next >= n && doneCount > 0;
  doneBtn.textContent = allDone ? '✓ 서킷 완료' : `${next + 1}세트 완료`;
  doneBtn.classList.toggle('is-save', allDone);
  $('abMore').hidden = !allDone;
  const running = isWorkoutRunning();
  $('abPause').textContent = running ? '⏸' : '▶';
  $('abTimer').classList.toggle('is-running', running);
  $('abTime').textContent = $('timerDisplay')?.textContent || '00:00';
}
function onCircuitActionDone() {
  const n = circuitState.rounds.length;
  const next = circuitNextRound();
  if (next < n) return completeCircuitRound(next);
  // 다 했으면 저장. 난이도를 아직 안 골랐으면 고르는 곳으로
  if (!['room', 'hard'].includes(circuitState.effort)) {
    const blk = $('circuitCard').querySelector('.effort-block');
    blk?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    blk?.classList.remove('is-ask');
    void blk?.offsetWidth;
    blk?.classList.add('is-ask');
    showNotice('마지막 세트가 어땠는지 고르면 서킷이 완료돼요.', true, $('circuitNotice'));
    circuitState.saveAfterEffort = true;
    return;
  }
  saveCircuit();
}
$('abMore')?.addEventListener('click', () => {
  // 세트 하나 더: 앞 세트와 같은 횟수로 추가하고 바로 완료
  const last = circuitState.rounds[circuitState.rounds.length - 1] || {};
  circuitState.rounds.push({ ...last });
  completeCircuitRound(circuitState.rounds.length - 1);
});

async function saveCircuit() {
  const members = circuitMembers();
  const noticeEl = $('circuitNotice');
  const rows = circuitState.rounds.filter((row) => members.some((ex) => Number(row[ex.id]) > 0));
  if (!members.length || !rows.length) {
    showNotice('종목과 완료한 반복 수를 한 번 이상 입력해 주세요.', true, noticeEl);
    return;
  }
  if (!['room', 'hard'].includes(circuitState.effort)) {
    showNotice('마지막 세트 체감 난이도를 선택해 주세요.', true, noticeEl);
    return;
  }
  // 서킷 한 판마다 고유 id: 같은 판을 다시 저장하면 그 판만 고쳐지고, '한 번 더'는 새 판으로 이어 붙는다
  if (!circuitState.runId || !String(circuitState.runId).startsWith('c-' + today)) circuitState.runId = `c-${today}-${Date.now().toString(36)}`;
  const circuitId = circuitState.runId;
  const entries = [];
  for (const ex of members) {
    const fullKey = key('log.' + today, ex.id);
    const existing = read(fullKey);
    const keepCount = existing?.circuit?.id === circuitId ? Number(existing.circuit.start) || 0 : existing?.reps?.length || 0;
    const baseReps = (existing?.reps || []).slice(0, keepCount);
    const baseGoal = (existing?.goal || []).slice(0, keepCount);
    const newReps = rows.map((row) => Math.max(0, Math.min(999, Math.round(Number(row[ex.id]) || 0))));
    const newKgs = rows.map((row) => Math.max(0, Math.min(300, Number(row[ex.id + '@kg']) || 0)));
    const baseKgs = kgsFor({ reps: baseReps, kg: existing?.kg ?? 0, kgs: Array.isArray(existing?.kgs) && existing.kgs.length === existing.reps?.length ? existing.kgs.slice(0, keepCount) : null });
    const allKgs = baseKgs.concat(newKgs);
    const hasKg = allKgs.some((k) => k > 0);
    if (baseReps.length + newReps.length > 100) {
      showNotice('한 종목의 하루 세트는 최대 100개예요.', true, noticeEl);
      return;
    }
    entries.push({
      fullKey,
      base: existing ?? null,
      value: {
        date: today,
        reps: baseReps.concat(newReps),
        kg: hasKg ? Math.max(...allKgs) : existing?.kg ?? 0,
        ...(hasKg ? { kgs: allKgs } : {}),
        effort: circuitState.effort,
        goal: baseGoal.concat(newReps.map((n) => Math.max(1, n))),
        targetKg: existing?.targetKg ?? 0,
        circuit: { id: circuitId, members: members.map((m) => m.id), start: baseReps.length, rounds: rows.length },
      },
    });
  }
  if (!(await persistMany(entries))) return;
  // 방금 한 세트들은 그대로 (완료 표시) 남겨 둔다. 새로 하려면 '서킷 한 번 더'
  circuitState.rounds = rows.map((r) => ({ ...r }));
  circuitState.done = new Set(rows.map((_, i) => i));
  circuitState.saved = { rounds: rows.length, at: Date.now() };
  circuitState.folded = true; // 끝낸 서킷은 접어 둔다
  if (setGuide.rest?.exId === '__circuit__') {
    setGuide.rest = null;
    renderRestBar();
  }
  render();
  showNotice(`서킷 ${rows.length}세트 완료! 종목별 기록에도 들어갔어요. 오늘 운동을 마쳤으면 "운동 끝내기"를 눌러 주세요.`, false, $('circuitNotice'));
  $('circuitCard').querySelector('.cx-saved')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

$('circuitCard').addEventListener('click', (event) => {
  const memberBtn = event.target.closest('[data-cx-member]');
  const effortBtn = event.target.closest('[data-cx-effort]');
  const actBtn = event.target.closest('[data-cx-act]');
  const mvBtn = event.target.closest('[data-cx-move]');
  if (mvBtn) {
    const ids = circuitMembers().map((m) => m.id);
    const i = Number(mvBtn.dataset.cxMove);
    const j = i + Number(mvBtn.dataset.dir);
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const others = (circuitState.members || []).filter((x) => !ids.includes(x));
    circuitState.members = [...ids, ...others];
    circuitState.touched = true;
    renderCircuit();
    return;
  }
  const doneBtn = event.target.closest('[data-cx-done]');
  if (doneBtn) {
    completeCircuitRound(Number(doneBtn.dataset.cxDone));
    return;
  }
  if (memberBtn) {
    const exId = memberBtn.dataset.cxMember;
    const set = new Set(circuitState.members || []);
    if (set.has(exId)) set.delete(exId);
    else set.add(exId);
    circuitState.members = [...set];
    circuitState.touched = true;
    renderCircuit();
  } else if (effortBtn) {
    circuitState.effort = effortBtn.dataset.cxEffort;
    renderCircuit();
    showEffortPop(explainEffortCircuit(circuitState.effort));
    if (circuitState.saveAfterEffort) {
      circuitState.saveAfterEffort = false;
      saveCircuit();
    }
  } else if (actBtn) {
    const act = actBtn.dataset.cxAct;
    if (act === 'open' || act === 'close') {
      circuitState.open = act === 'open';
      renderCircuit();
    } else if (act === 'add') {
      const last = circuitState.rounds[circuitState.rounds.length - 1] || {};
      circuitState.rounds.push({ ...last }); // 세트 추가 = 바로 앞 세트와 같은 횟수
      renderCircuit();
    } else if (act === 'remove') {
      if (circuitState.rounds.length > 1) {
        circuitState.rounds.pop();
        circuitState.done.delete(circuitState.rounds.length);
      }
      renderCircuit();
    } else if (act === 'fold' || act === 'unfold') {
      circuitState.folded = act === 'fold';
      renderCircuit();
    } else if (act === 'kg') {
      circuitState.kgOn = !circuitState.kgOn;
      if (!circuitState.kgOn) circuitState.rounds.forEach((r) => Object.keys(r).forEach((k) => k.endsWith('@kg') && delete r[k]));
      renderCircuit();
    } else if (act === 'finish') {
      $('timerFinish').click();
      renderCircuit();
    } else if (act === 'more') {
      const last = circuitState.rounds[circuitState.rounds.length - 1] || {};
      circuitState.rounds = [{ ...last }]; // 새 판은 방금 마지막 세트 횟수로 미리 채움
      circuitState.done = new Set();
      circuitState.effort = '';
      circuitState.runId = null;
      circuitState.saved = null;
      circuitState.folded = false;
      renderCircuit();
    } else if (act === 'save') {
      saveCircuit();
    }
  }
});

/* 서킷 종목 순서: 이름 칸을 끌어서 좌우로 옮긴다 (마우스·터치 모두) */
{
  let drag = null;
  const card = $('circuitCard');
  card.addEventListener('pointerdown', (e) => {
    const head = e.target.closest('.circuit-head.is-draggable');
    if (!head) return;
    e.preventDefault();
    drag = { from: Number(head.dataset.cxCol), to: Number(head.dataset.cxCol), head, x0: e.clientX };
    head.setPointerCapture?.(e.pointerId);
    head.classList.add('is-dragging');
  });
  card.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.head.style.transform = `translateX(${e.clientX - drag.x0}px)`;
    const heads = [...card.querySelectorAll('.circuit-head[data-cx-col]')];
    let to = drag.from;
    heads.forEach((h) => {
      const r = h.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right) to = Number(h.dataset.cxCol);
    });
    drag.to = to;
    heads.forEach((h) => h.classList.toggle('is-drop', Number(h.dataset.cxCol) === to && to !== drag.from));
  });
  const end = () => {
    if (!drag) return;
    const { from, to } = drag;
    drag = null;
    if (from === to) return renderCircuit();
    const ids = circuitMembers().map((m) => m.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    circuitState.members = [...ids, ...(circuitState.members || []).filter((x) => !ids.includes(x))];
    circuitState.touched = true;
    renderCircuit();
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
}

$('circuitCard').addEventListener('input', (event) => {
  const input = event.target.closest('[data-cx-round]');
  if (!input) return;
  const ri = Number(input.dataset.cxRound);
  const row = circuitState.rounds[ri];
  const k = input.dataset.cxEx;
  if (row && k.endsWith('@kg')) {
    // 같은 종목은 아직 안 한 세트도 같은 중량으로 (완료한 세트는 그때 든 무게 그대로)
    circuitState.rounds.forEach((r, j) => {
      if (j === ri || circuitState.done.has(j)) return;
      {
        r[k] = input.value;
        const el = $('circuitCard').querySelector(`input[data-cx-round="${j}"][data-cx-ex="${CSS.escape(k)}"]`);
        if (el) el.value = input.value;
      }
    });
  }
  if (row) row[k] = input.value;
  saveCircuitDraft();
});

$('addSet').onclick = () => changeSets(true);
$('removeSet').onclick = () => changeSets(false);

$('session').onsubmit = async (event) => {
  event.preventDefault();
  const result = values();
  const reps = result.reps.map(Number);
  if (!total(reps)) {
    showNotice('완료한 반복이 한 번 이상 있어야 저장할 수 있어요.', true);
    return;
  }
  if (!['room', 'hard'].includes(result.effort)) {
    $('effortChoices').classList.add('needs-attention');
    showNotice('마지막 세트 여유도를 선택해 주세요.', true);
    return;
  }
  const date = today;
  const wasSaved = Boolean(sessionsFor().find((r) => r.date === date));
  const finishedId = id;
  const finishedName = currentExercise().name;
  const payload = {
    date,
    reps,
    kg: usesKg() ? maxKg(result.kgs, isWeighted() ? result.kg : 0) : 0,
    ...(usesKg() && result.kgs.length === reps.length && (isWeighted() || result.kgs.some((v) => Number(v) > 0)) ? { kgs: result.kgs.map((v) => Math.max(0, Math.min(300, Number(v) || 0))) } : {}),
    effort: result.effort,
    goal: [...target.reps],
    targetKg: isWeighted() ? target.kg : 0,
  };
  if (!(await persist(key('log.' + date), payload, displayedBase))) return;
  removeDraft(key('draft.' + date));
  await flushTimerRecord(true);

  const rIds = getTodayRoutineIds();
  const nextId = !wasSaved ? nextExerciseIdAfter(finishedId) : null;
  if (nextId && nextId !== finishedId) {
    const nextEx = getExercises().find((e) => e.id === nextId);
    lastAutoAdvanced = { fromId: finishedId, fromName: finishedName, toId: nextId };
    id = nextId;
    localStorage.setItem(prefix + 'selected', id);
    if (activePart !== 'ALL' && nextEx && nextEx.part !== activePart) {
      activePart = 'ALL';
      localStorage.setItem(prefix + 'part', 'ALL');
    }
    showAllHistory = false;
    render();
    syncPresenceAndBoard({ forceScore: true });
    showNotice(`'${finishedName}' 저장 완료! 다음 순서 '${nextEx?.name || ''}'(으)로 넘어왔어요.`);
    scrollToWorkoutTop();
    return;
  }

  lastAutoAdvanced = null;
  render();
  syncPresenceAndBoard({ forceScore: true });
  if (rIds.length && rIds.includes(finishedId) && rIds.every((eid) => isExerciseDoneToday(eid))) {
    showNotice(
      wasSaved
        ? `'${finishedName}' 기록을 수정했어요! 오늘 정한 ${rIds.length}개 운동이 모두 완료 상태예요.`
        : `'${finishedName}'까지 오늘 정한 ${rIds.length}개 운동을 모두 완료했어요! 🎉`,
    );
  } else if (wasSaved) {
    showNotice(`'${finishedName}' 오늘 기록을 수정했어요.`);
  } else {
    showNotice(date + ' 운동 기록을 저장했어요.');
  }
};

$('deleteToday').onclick = () => {
  const saved = sessionsFor().find((r) => r.date === today);
  if (!saved) return;
  armTwoStepConfirm($('deleteToday'), '오늘 기록 삭제', '정말 삭제할까요?', () => {
    deleteSessionRecord(saved);
  });
};

// History Actions (Edit / Delete / Show All)
$('toggleAllHistory').onclick = () => {
  showAllHistory = !showAllHistory;
  drawProgress(sessionsFor());
};

$('history').onclick = (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const date = btn.dataset.date;
  const record = sessionsFor().find((r) => r.date === date);
  if (!record) return;
  if (btn.dataset.action === 'edit') {
    openEditModal(record);
    return;
  }
  if (btn.dataset.action === 'delete') {
    armTwoStepConfirm(btn, '삭제', '삭제 확인', () => {
      deleteSessionRecord(record);
    });
  }
};

// Edit Modal Events
$('editAddSet').onclick = () => {
  if (!editingLog || editingLog.goal.length >= 100) return;
  captureEditModalState();
  editingLog.goal.push(editingLog.goal.at(-1));
  editingLog.reps.push('');
  editingLog.kgs.push(editingLog.kgs.at(-1) ?? editingLog.kg);
  renderSetRows($('editLogSets'), editingLog.goal, editingLog.reps, { weighted: editUsesKg(), extra: !isWeighted(), base: editingLog.kg, kgs: editingLog.kgs });
  $('editAddSet').disabled = editingLog.goal.length >= 100;
  $('editRemoveSet').disabled = editingLog.goal.length <= 1;
  document.querySelector('#editLogSets .set-row:last-child input')?.focus();
};

$('editRemoveSet').onclick = () => {
  if (!editingLog || editingLog.goal.length <= 1) return;
  captureEditModalState();
  editingLog.goal.pop();
  editingLog.reps.pop();
  editingLog.kgs.pop();
  renderSetRows($('editLogSets'), editingLog.goal, editingLog.reps, { weighted: editUsesKg(), extra: !isWeighted(), base: editingLog.kg, kgs: editingLog.kgs });
  $('editAddSet').disabled = editingLog.goal.length >= 100;
  $('editRemoveSet').disabled = editingLog.goal.length <= 1;
};

$('editLogSets').oninput = (event) => {
  propagateKg($('editLogSets'), event?.target);
  captureEditModalState();
  [...document.querySelectorAll('#editLogSets input.rep-input')].forEach((el, idx) => {
    const row = el.closest('.set-row');
    row.classList.toggle('is-met', el.value !== '' && Number(el.value) >= editingLog.goal[idx]);
  });
};

$('editLogForm').onsubmit = async (event) => {
  event.preventDefault();
  if (!editingLog) return;
  captureEditModalState();
  const reps = editingLog.reps.map(Number);
  if (!total(reps)) {
    showNotice('완료한 반복이 한 번 이상 있어야 저장할 수 있어요.', true, $('editLogNotice'));
    return;
  }
  if (!['room', 'hard'].includes(editingLog.effort)) {
    $('editEffortChoices').classList.add('needs-attention');
    showNotice('마지막 세트 여유도를 선택해 주세요.', true, $('editLogNotice'));
    return;
  }
  const updated = {
    date: editingLog.date,
    reps,
    kg: editUsesKg() ? maxKg(editingLog.kgs, editingLog.kg) : 0,
    ...(editUsesKg() && editingLog.kgs.length === reps.length ? { kgs: editingLog.kgs.map((v) => Math.max(0, Math.min(300, Number(v) || 0))) } : {}),
    effort: editingLog.effort,
    goal: [...editingLog.goal],
    targetKg: editingLog.targetKg,
  };
  if (!(await persist(key('log.' + editingLog.date), updated, editingLog.originalRecord))) return;
  if (editingLog.date === today) removeDraft(key('draft.' + today));
  const savedDate = editingLog.date;
  $('editLogDialog').close();
  editingLog = null;
  render();
  showNotice(savedDate + ' 운동 기록을 수정했어요.');
};

$('deleteEditLog').onclick = () => {
  if (!editingLog) return;
  armTwoStepConfirm($('deleteEditLog'), '기록 삭제', '정말 삭제할까요?', () => {
    deleteSessionRecord(editingLog.originalRecord);
  });
};

$('editLogDialog').oncancel = clearDeleteConfirmations;
$('closeEditLog').onclick = () => {
  clearDeleteConfirmations();
  $('editLogDialog').close();
};
$('cancelEditLog').onclick = () => {
  clearDeleteConfirmations();
  $('editLogDialog').close();
};

// Exercise Settings / Rename / Delete Modal
$('settings').onclick = () => openConfigModal(false);
$('renameExBtn').onclick = () => openConfigModal('name');
$('heroPartBadge').onclick = () => openConfigModal('part');
$('config').oncancel = clearDeleteConfirmations;
$('cancel').onclick = () => {
  clearDeleteConfirmations();
  $('config').close();
};
$('cancelFooter').onclick = () => {
  clearDeleteConfirmations();
  $('config').close();
};

$('configForm').onsubmit = async (event) => {
  event.preventDefault();
  const trimmedName = $('exName').value.trim();
  if (!trimmedName) {
    showNotice('운동 이름을 입력해 주세요.', true, $('configNotice'));
    return;
  }

  const baseMeta = read(META_KEY);
  const baseConfig = read(key('config'));
  const partVal = $('exPart').value.trim().slice(0, 16) || '미분류';
  const weighted = $('configWeighted').value === '1';
  const baseCount = Number($('base').value);
  const setCount = Number($('count').value);
  const startKg = weighted ? Number($('startKg').value) : 0;
  const stepKg = weighted ? Number($('stepKg').value) : 2.5;

  const list = getExercises().map((item) =>
    item.id === id ? { ...item, name: trimmedName, part: partVal, base: baseCount, weighted } : item,
  );
  const metaValue = { items: list };
  const configValue = { base: baseCount, count: setCount, startKg, stepKg };

  const ok = await persistMany([
    { fullKey: META_KEY, value: metaValue, base: baseMeta },
    { fullKey: key('config'), value: configValue, base: baseConfig },
  ]);
  if (ok) {
    $('config').close();
    render();
    syncPresenceAndBoard();
    showNotice(`'${trimmedName}' 설정을 저장했어요.`);
  }
};

async function deleteExerciseById(targetId) {
  const list = getExercises();
  const ex = list.find((item) => item.id === targetId);
  if (!ex) return false;

  const baseMeta = read(META_KEY);
  const remaining = list.filter((item) => item.id !== ex.id);
  const entries = [{ fullKey: META_KEY, value: { items: remaining }, base: baseMeta }];

  const baseConfig = read(key('config', ex.id));
  if (baseConfig !== null) {
    entries.push({ fullKey: key('config', ex.id), value: null, base: baseConfig });
  }
  for (const log of sessionsFor(ex.id)) {
    entries.push({ fullKey: key('log.' + log.date, ex.id), value: null, base: log });
  }

  if (!(await persistMany(entries))) return false;
  removeDraft(key('draft.' + today, ex.id));
  if (id === ex.id && remaining.length) {
    id = remaining[0].id;
    localStorage.setItem(prefix + 'selected', id);
  }
  render();
  syncPresenceAndBoard();
  showNotice(`'${ex.name}' 운동과 기록을 삭제했어요.`);
  return true;
}

function renderManageExercisesList() {
  const list = getExercises();
  const canDelete = true;
  const partPool = [...new Set([...PRESET_PARTS, ...list.map((ex) => ex.part).filter((p) => p && p !== '미분류'), '미분류'])];
  $('manageExList').innerHTML = list
    .map((ex, idx) => {
      const cfg = settings(ex.id);
      const count = sessionsFor(ex.id).length;
      const modeLabel = ex.weighted ? '중량' : '맨몸';
      const partOptions = partPool
        .map((p) => `<option value="${escHtml(p)}"${ex.part === p ? ' selected' : ''}>${escHtml(p)}</option>`)
        .join('');
      return `
        <div class="manage-item">
          <div class="manage-item-info">
            <div class="manage-item-title">${escHtml(ex.name)}</div>
            <div class="manage-item-sub">${escHtml(ex.part)} · ${modeLabel} · 기본 ${cfg.base}회×${cfg.count}세트 · 기록 ${count}건</div>
          </div>
          <div class="manage-item-actions">
            <select class="manage-part-select" data-m-part="${escHtml(ex.id)}" aria-label="${escHtml(ex.name)} 부위 선택">${partOptions}</select>
            <button type="button" class="manage-order-btn" data-m-act="up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="위로 이동">↑</button>
            <button type="button" class="manage-order-btn" data-m-act="down" data-idx="${idx}" ${idx === list.length - 1 ? 'disabled' : ''} aria-label="아래로 이동">↓</button>
            <button type="button" class="mini-btn" data-m-act="edit" data-exid="${escHtml(ex.id)}">설정</button>
            <button type="button" class="mini-btn is-danger" data-m-act="delete" data-exid="${escHtml(ex.id)}" ${canDelete ? '' : 'disabled'}>삭제</button>
          </div>
        </div>
      `;
    })
    .join('');

  const missingDefaults = DEFAULT_EXERCISES.some((d) => !list.some((item) => item.id === d.id));
  $('restoreDefaultsBtn').hidden = !missingDefaults;
}

function openManageExercisesModal() {
  clearDeleteConfirmations();
  showNotice('', false, $('manageExNotice'));
  renderManageExercisesList();
  $('manageExercisesDialog').showModal();
}

$('manageExList').onchange = async (e) => {
  const sel = e.target.closest('select[data-m-part]');
  if (!sel) return;
  const targetId = sel.dataset.mPart;
  const nextPart = sel.value.trim() || '미분류';
  const baseMeta = read(META_KEY);
  const nextList = getExercises().map((item) => (item.id === targetId ? { ...item, part: nextPart } : item));
  if (await persist(META_KEY, { items: nextList }, baseMeta)) {
    render();
    renderManageExercisesList();
    showNotice(`부위를 '${nextPart}'(으)로 변경했어요.`, false, $('manageExNotice'));
  }
};

$('manageExList').onclick = async (e) => {
  const btn = e.target.closest('button[data-m-act]');
  if (!btn || btn.disabled) return;
  const act = btn.dataset.mAct;
  if (act === 'up' || act === 'down') {
    const list = getExercises();
    const idx = Number(btn.dataset.idx);
    const swapIdx = act === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= list.length) return;
    [list[idx], list[swapIdx]] = [list[swapIdx], list[idx]];
    const baseMeta = read(META_KEY);
    if (await persist(META_KEY, { items: list }, baseMeta)) {
      renderExerciseTabs();
      renderManageExercisesList();
    }
    return;
  }
  if (act === 'edit') {
    const exId = btn.dataset.exid;
    id = exId;
    localStorage.setItem(prefix + 'selected', id);
    $('manageExercisesDialog').close();
    render();
    openConfigModal(true);
    return;
  }
  if (act === 'delete') {
    const exId = btn.dataset.exid;
    armTwoStepConfirm(btn, '삭제', '삭제 확인', async () => {
      if (await deleteExerciseById(exId)) {
        renderManageExercisesList();
        showNotice('운동 종목을 삭제했어요.', false, $('manageExNotice'));
      }
    });
  }
};

$('restoreDefaultsBtn').onclick = async () => {
  const list = getExercises();
  const missing = DEFAULT_EXERCISES.filter((d) => !list.some((item) => item.id === d.id));
  if (!missing.length) return;
  const nextList = [...list, ...missing.map((d) => ({ ...d }))];
  if (nextList.length > 30) {
    showNotice('총 30개 종목 한도를 초과해 복원할 수 없어요.', true, $('manageExNotice'));
    return;
  }
  const baseMeta = read(META_KEY);
  if (await persist(META_KEY, { items: nextList }, baseMeta)) {
    render();
    renderManageExercisesList();
    showNotice('삭제했던 기본 종목을 복원했어요.', false, $('manageExNotice'));
  }
};

$('openAddFromManage').onclick = () => {
  $('manageExercisesDialog').close();
  openAddExerciseModal();
};
$('manageExercisesDialog').oncancel = clearDeleteConfirmations;
$('closeManageEx').onclick = () => {
  clearDeleteConfirmations();
  $('manageExercisesDialog').close();
};
$('doneManageEx').onclick = () => {
  clearDeleteConfirmations();
  $('manageExercisesDialog').close();
};

$('deleteExHeroBtn').onclick = () => {
  armTwoStepConfirm($('deleteExHeroBtn'), '삭제', '정말 삭제?', () => {
    deleteExerciseById(id);
  });
};

$('deleteExercise').onclick = () => {
  armTwoStepConfirm($('deleteExercise'), '운동 삭제', '기록도 삭제됨 · 확인', async () => {
    if (await deleteExerciseById(id)) {
      $('config').close();
    }
  });
};

// Add Custom Exercise Modal
$('addExerciseDialog').oncancel = clearDeleteConfirmations;
$('newExName').oninput = autoClassifyNewExercise;
$('closeAddEx').onclick = () => $('addExerciseDialog').close();
$('cancelAddEx').onclick = () => $('addExerciseDialog').close();

$('addExerciseForm').onsubmit = async (event) => {
  event.preventDefault();
  const trimmedName = $('newExName').value.trim();
  if (!trimmedName) {
    showNotice('운동 이름을 입력해 주세요.', true, $('addExNotice'));
    return;
  }
  const list = getExercises();
  if (list.length >= 30) {
    showNotice('운동은 최대 30개까지 추가할 수 있어요.', true, $('addExNotice'));
    return;
  }

  const baseMeta = read(META_KEY);
  const newId = 'ex_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const partVal = $('newExPart').value.trim().slice(0, 16) || '미분류';
  const weighted = $('newExWeighted').value === '1';
  const baseVal = Number($('newBase').value);
  const countVal = Number($('newCount').value);
  const startKg = weighted ? Number($('newStartKg').value) : 0;
  const stepKg = weighted ? Number($('newStepKg').value) : 2.5;

  const nextList = [...list, { id: newId, name: trimmedName, part: partVal, base: baseVal, weighted }];
  const ok = await persistMany([
    { fullKey: META_KEY, value: { items: nextList }, base: baseMeta },
    { fullKey: key('config', newId), value: { base: baseVal, count: countVal, startKg, stepKg }, base: null },
  ]);
  if (ok) {
    id = newId;
    if (activePart !== 'ALL' && activePart !== partVal) {
      activePart = partVal;
      localStorage.setItem(prefix + 'part', activePart);
    }
    localStorage.setItem(prefix + 'selected', newId);
    viewMode = 'exercise';
    localStorage.setItem(prefix + 'view', 'exercise');
    showAllHistory = false;
    $('addExerciseDialog').close();
    render();
    syncPresenceAndBoard();
    showNotice(`'${trimmedName}' (${partVal}) 운동을 추가했어요.`);
  }
};

// Account Modal & Sync
$('account').onclick = () => $('accountDialog').showModal();
$('closeAccount').onclick = () => $('accountDialog').close();
$('guestPanel').hidden = !!cloud.name;
$('memberPanel').hidden = !cloud.name;
$('account').classList.toggle('is-connected', !!cloud.name);
$('account').replaceChildren();
if (cloud.name) {
  const dot = document.createElement('span');
  dot.className = 'status-dot';
  $('account').append(dot, document.createTextNode(cloud.name));
} else {
  $('account').textContent = '로그인';
}
if (cloud.name) $('accountTitle').textContent = cloud.name + ' · 운동 계정';

$('loginForm').onsubmit = async (event) => {
  event.preventDefault();
  try {
    await cloud.login($('username').value);
  } catch (e) {
    status(e.message);
  }
};
$('logout').onclick = cloud.logout;
$('refresh').onclick = refresh;
$('import').onclick = async () => {
  if (busy) return;
  lock(true);
  try {
    const items = {};
    for (const k of Object.keys(localStorage).filter((k) => k.startsWith(prefix))) {
      const short = k.slice(prefix.length);
      if (short !== 'meta.exercises' && !short.startsWith('timer.') && !short.includes('.log.') && !short.endsWith('.config')) continue;
      const record = JSON.parse(localStorage.getItem(k));
      if (cloud.validRecord(short, record)) items[short] = record;
    }
    const result = await cloud.merge(items, null, true);
    records = result.records;
    loaded = true;
    render();
    status(result.count + '개 항목을 새로 가져왔어요.');
  } catch (e) {
    status(e.message);
  } finally {
    lock(false);
  }
};

window.addEventListener('focus', () => {
  if (cloud.name) refresh();
  else if (day() !== today) render();
  liveBoard.fetchLeaderboard();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && getTimerRun().running) {
    flushTimerRecord(false);
    syncPresenceAndBoard();
  }
});

window.addEventListener('beforeunload', () => {
  if (getTimerRun().running) flushTimerRecord(false);
});

let polling = false;
setInterval(async () => {
  if (
    !cloud.name ||
    !loaded ||
    busy ||
    polling ||
    document.hidden ||
    document.querySelector('dialog[open]') ||
    document.activeElement?.matches('input,select')
  ) {
    return;
  }
  polling = true;
  const before = records;
  try {
    const latest = (await cloud.download()).records;
    if (!busy && before === records && (day() !== today || JSON.stringify(records) !== JSON.stringify(latest))) {
      records = latest;
      render();
      status(cloud.name + ' · 계정 기록 동기화됨');
    }
  } catch (e) {
    status(e.message);
  } finally {
    polling = false;
  }
}, 30000);

window.addEventListener('storage', (e) => {
  if (!cloud.name && (e.key === META_KEY || e.key === TIMER_RUN_KEY || e.key?.startsWith(prefix + 'timer.') || e.key?.startsWith(key('log.')))) {
    render();
  }
});

// ==================== SMART MEMO PARSER & IMPORT ====================
let parsedMemoRows = [];
let parsedMemoSkipped = [];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function makeIsoDate(year, month, dayNum) {
  if (month < 1 || month > 12 || dayNum < 1 || dayNum > 31) return null;
  const d = new Date(year, month - 1, dayNum);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== dayNum) return null;
  return `${year}-${pad2(month)}-${pad2(dayNum)}`;
}

function inferShortYearDate(month, dayNum) {
  const nowStr = day();
  const [curY, curM, curD] = nowStr.split('-').map(Number);
  const nowDate = new Date(curY, curM - 1, curD);
  let candidate = makeIsoDate(curY, month, dayNum);
  if (!candidate) return null;
  const candDate = new Date(curY, month - 1, dayNum);
  // If parsed date is more than 7 days in the future relative to today, assume previous year
  if (candDate.getTime() - nowDate.getTime() > 7 * 86400000) {
    candidate = makeIsoDate(curY - 1, month, dayNum) || candidate;
  }
  return candidate;
}

function offsetDateDays(baseIso, deltaDays) {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function extractDateToken(rawLine) {
  let line = rawLine.trim();
  const baseToday = day();

  // Relative Korean keywords at start: 오늘, 어제, 그제, 그저께
  const relMatch = /^(오늘|어제|그저께|그제)(?:[\s:,\-\[\]()월화수목금토일요일]*)(.*)$/.exec(line);
  if (relMatch) {
    const delta = relMatch[1] === '오늘' ? 0 : relMatch[1] === '어제' ? -1 : -2;
    return { date: offsetDateDays(baseToday, delta), rest: relMatch[2].trim() };
  }

  // Full YYYY-MM-DD / YYYY.MM.DD / YYYY/MM/DD / YYYY년 M월 D일
  const fullPatterns = [
    /^[\[\(#*]*\s*(20\d{2})\s*[./\-년]\s*(\d{1,2})\s*[./\-월]\s*(\d{1,2})\s*일?\s*(?:\([월화수목금토일]\)|[월화수목금토일]요일)?[\]\)\s:,\-]*(.*)$/,
    /^[\[\(#*]*\s*(\d{2})\s*[./\-]\s*(\d{1,2})\s*[./\-]\s*(\d{1,2})\s*(?:\([월화수목금토일]\)|[월화수목금토일]요일)?[\]\)\s:,\-]*(.*)$/,
  ];
  for (let idx = 0; idx < fullPatterns.length; idx++) {
    const m = fullPatterns[idx].exec(line);
    if (m) {
      const y = idx === 0 ? Number(m[1]) : 2000 + Number(m[1]);
      const iso = makeIsoDate(y, Number(m[2]), Number(m[3]));
      if (iso) return { date: iso, rest: m[4].trim() };
    }
  }

  // Short M/D or M.D or M월 D일 at start (must NOT be e.g. 60kg or 5/5/5 reps like 3+ slashes)
  const shortPatterns = [
    /^[\[\(#*]*\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일?\s*(?:\([월화수목금토일]\)|[월화수목금토일]요일)?[\]\)\s:,\-]*(.*)$/,
    /^[\[\(#*]*\s*(\d{1,2})\s*[./]\s*(\d{1,2})(?!\s*[./]\s*\d)\s*(?:\([월화수목금토일]\)|[월화수목금토일]요일)?[\]\)\s:,\-]*(.*)$/,
  ];
  for (const re of shortPatterns) {
    const m = re.exec(line);
    if (m) {
      const month = Number(m[1]);
      const d = Number(m[2]);
      // Guard against decimal kg right at start or 12.5kg
      if (/^(?:kg|킬로|키로|k\b|회|개|세트|셋)/i.test(m[3])) continue;
      const iso = inferShortYearDate(month, d);
      if (iso) return { date: iso, rest: m[3].trim() };
    }
  }

  return { date: null, rest: line };
}

function normalizeExKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\s()\[\]\-·_/.,:]+/g, '');
}

const EXERCISE_ALIASES = {
  풀업: ['턱걸이'],
  친업: ['턱걸이'],
  치닝: ['턱걸이'],
  pullup: ['턱걸이'],
  chinup: ['턱걸이'],
  푸시업: ['푸쉬업'],
  팔굽혀펴기: ['푸쉬업'],
  팔굽: ['푸쉬업'],
  pushup: ['푸쉬업'],
  딥: ['딥스'],
  dips: ['딥스'],
  스쿼: ['스쿼트'],
  맨몸스쿼트: ['스쿼트'],
  squat: ['스쿼트'],
  턱걸: ['턱걸이'],
  pullups: ['턱걸이'],
  풀업스: ['턱걸이'],
  푸시업스: ['푸쉬업'],
  푸쉬업스: ['푸쉬업'],
  pushups: ['푸쉬업'],
  벤치: ['벤치프레스'],
  벤프: ['벤치프레스'],
  bench: ['벤치프레스'],
  benchpress: ['벤치프레스'],
  바벨벤치프레스: ['벤치프레스'],
  데드: ['데드리프트'],
  데드리프: ['데드리프트'],
  deadlift: ['데드리프트'],
  오버헤드프레스: ['숄더프레스'],
  ohp: ['숄더프레스', '오버헤드프레스'],
  밀프: ['숄더프레스', '밀리터리프레스'],
  랫풀: ['랫풀다운'],
  lat풀다운: ['랫풀다운'],
  latpulldown: ['랫풀다운'],
  바벨로우: ['바벨 로우'],
  백스쿼트: ['스쿼트'],
  레그프: ['레그프레스'],
  중량턱걸이: ['중량 풀업'],
  웨이티드풀업: ['중량 풀업'],
  weightedpullup: ['중량 풀업'],
};

function findMatchingExercise(rawName, list) {
  const norm = normalizeExKey(rawName);
  if (!norm) return null;
  // Exact normalized match
  const exact = list.find((ex) => normalizeExKey(ex.name) === norm);
  if (exact) return exact;
  // Alias lookup
  const targets = EXERCISE_ALIASES[norm];
  if (targets) {
    for (const t of targets) {
      const hit = list.find((ex) => normalizeExKey(ex.name) === normalizeExKey(t));
      if (hit) return hit;
    }
  }
  // 이름 일부만 적은 경우: 기존 종목 중 딱 하나만 포함 관계일 때 연결 ("벤치" ↔ "벤치프레스")
  if (norm.length >= 2) {
    const hits = list.filter((ex) => {
      const k = normalizeExKey(ex.name);
      return k.includes(norm) || (k.length >= 2 && norm.includes(k));
    });
    if (hits.length === 1) return hits[0];
  }
  return null;
}

function guessBodyPart(name) {
  return classifyExercisePart(name) || '전신';
}

/* ---------- 메모 파서: 숫자(세트·횟수) 해석 ----------
   지원: 3 3 3 3 / 3,3,3 / 3-3-3 / 8x3 / 3x12 / 8회 3세트 / 3세트 8회 / 5회씩 4세트 / 1세트 8 2세트 7 /
         3 3 3 3 *4 (뒤에 붙은 곱) / 5+3 (휴식-일시정지 세트 합산) / 8~10 (범위는 평균) */
function parseSetsAndReps(payloadText) {
  let s = String(payloadText || '').toLowerCase();
  let note = '';
  s = s.replace(/[(){}\[\]]/g, ' ').replace(/(?:씩|각각|각|정도|쯤|약|총)/g, ' ');
  s = s.replace(/\d+(?:\s*\+\s*\d+)+/g, (m) => String(m.split('+').reduce((a, b) => a + (Number(b) || 0), 0)));
  s = s.replace(/(\d+)\s*(?:회|개|번)?\s*[~～]\s*(\d+)/g, (_, a, b) => String(Math.round((Number(a) + Number(b)) / 2)));
  s = s.replace(/^[\s@x×*:,\-]+/, '').replace(/\s+/g, ' ').trim();
  if (!s) return { reps: [], note };

  const numsOf = (txt) => (txt.match(/\d+/g) || []).map(Number);
  const clampSet = (n) => Math.max(1, Math.min(30, n));
  const clampRep = (n) => Math.max(1, Math.min(999, n));

  // 1) 목록 + 뒤에 붙은 곱: "3 3 3 3 *4", "10 8 6 x2", "5 5 5 3세트"
  const listPart = '((?:\\d+\\s*(?:회|개|번|reps?)?[\\s,·/|\\-]+)+\\d+\\s*(?:회|개|번|reps?)?)';
  const mult = new RegExp('^' + listPart + '\\s*[x×*]\\s*(\\d+)\\s*(?:세트|셋|sets?|set|번|라운드)?$', 'i').exec(s) ||
    new RegExp('^' + listPart + '\\s+(\\d+)\\s*(?:세트|셋|sets?|set|라운드)$', 'i').exec(s);
  if (mult) {
    const list = numsOf(mult[1]).filter((n) => n > 0);
    const n = Number(mult[2]);
    const k = list.length;
    const allEq = list.every((v) => v === list[0]);
    if (n === k) {
      note = `끝의 '${n}'은 세트 수 확인으로 보고 ${k}세트로 읽었어요`;
      return { reps: list.slice(0, 100), note };
    }
    if (allEq && n > k) {
      note = `끝의 '${n}'을 총 세트 수로 보고 ${list[0]}회 × ${n}세트로 읽었어요`;
      return { reps: Array(clampSet(n)).fill(list[0]), note };
    }
    const rounds = Math.max(1, Math.min(10, n));
    note = `끝의 '${n}'을 ${rounds}라운드 반복으로 읽었어요`;
    const out = [];
    for (let i = 0; i < rounds; i++) out.push(...list);
    return { reps: out.slice(0, 100), note };
  }

  // 2) "1세트 8 2세트 7" 같은 번호표는 떼어 낸다
  const labelRe = /(\d+)\s*(?:세트|셋|sets?)\s*[:.\-)]?\s*(?=\d)/gi;
  const labels = [...s.matchAll(labelRe)];
  if (labels.length >= 2 && labels.every((m, i) => Number(m[1]) === i + 1)) {
    s = s.replace(labelRe, ' ');
  } else if (labels.length === 1 && labels[0].index === 0) {
    // "4세트 5 5 5 5" (목록) vs "4세트 12회" (4세트 × 12회)
    const tail = s.slice(labels[0][0].length);
    const tailNums = numsOf(tail);
    if (tailNums.length === 1 && !/[x×*]/.test(tail)) {
      return { reps: Array(clampSet(Number(labels[0][1]))).fill(clampRep(tailNums[0])), note };
    }
    s = tail;
  }

  // 3) 종류별 곱 표기 전개
  const rep = (r, sets) => ' ' + Array(clampSet(Number(sets))).fill(clampRep(Number(r))).join(' ') + ' ';
  s = s.replace(/(\d+)\s*(?:회|개|reps?)\s*[x×*]?\s*(\d+)\s*(?:세트|셋|sets?)/gi, (_, r, n) => rep(r, n));
  s = s.replace(/(\d+)\s*[x×*]\s*(\d+)\s*(?:세트|셋|sets?)/gi, (_, r, n) => rep(r, n));
  s = s.replace(/(\d+)\s*(?:세트|셋|sets?)\s*[x×*]?\s*(\d+)\s*(?:회|개|rep|reps)?/gi, (_, n, r) => rep(r, n));
  s = s.replace(/^(\d+)\s+(\d+)\s*(?:세트|셋|sets?)$/i, (_, r, n) => rep(r, n));
  s = s.replace(/(\d+)\s*[x×*]\s*(\d+)/gi, (_, aStr, bStr) => {
    const a = Number(aStr);
    const b = Number(bStr);
    if (!a || !b) return ' ';
    let repVal = a;
    let setCnt = b;
    if ((a <= 6 && b >= 7 && b <= 60) || (b > 20 && a <= 15)) {
      setCnt = a;
      repVal = b;
    }
    return rep(repVal, setCnt);
  });

  s = s.replace(/(?:회|개|reps?|번|세트|셋|sets?)/gi, ' ');
  const nums = s
    .split(/[\s,·/|~\-@x×*:]+/)
    .map((t) => t.trim())
    .filter((t) => /^\d{1,3}$/.test(t))
    .map((t) => Math.max(0, Math.min(999, Number(t))));
  return { reps: nums.filter((n) => n > 0).slice(0, 100), note };
}

/* ---------- 휴식 시간 해석 ----------
   "휴식시간 1분씩", "쉬는 시간 90초", "세트간 1:30", "1분 휴식", "rest 60s", "텀 2~3분", "휴식 60" */
const REST_KW_SRC = '(?:세트\\s*(?:간|사이)(?:\\s*(?:휴식(?:\\s*시간)?|쉬는\\s*시간|텀(?![가-힣])|간격))?|휴식(?:\\s*시간)?|쉬는\\s*시간|텀(?![가-힣])|인터벌|쉬(?:고|면서|었|엇|는)|쉼|\\brest(?:ing)?\\b|\\binterval\\b)';

function findRestTime(text) {
  let m;
  const mk = (sec, mm) => {
    let end = mm.index + mm[0].length;
    const tail = /^\s*(?:씩|정도|쯤|마다|간격)*/.exec(text.slice(end));
    end += tail ? tail[0].length : 0;
    return { sec: Math.max(5, Math.min(1800, Math.round(sec))), index: mm.index, end };
  };
  if ((m = /(\d{1,2}):(\d{2})/.exec(text))) return mk(Number(m[1]) * 60 + Number(m[2]), m);
  if ((m = /(\d+(?:\.\d+)?)\s*[~～\-]\s*(\d+(?:\.\d+)?)\s*(분|min|m(?![a-z])|초|sec|s(?![a-z가-힣]))/i.exec(text))) {
    const mid = (Number(m[1]) + Number(m[2])) / 2;
    return mk(/분|min|^m$/i.test(m[3]) ? mid * 60 : mid, m);
  }
  if ((m = /(\d+(?:\.\d+)?)\s*(?:분|min(?:ute)?s?|m(?![a-z]))\s*(?:(\d+)\s*(?:초|sec|s(?![a-z가-힣]))|(반))?/i.exec(text))) {
    return mk(Number(m[1]) * 60 + (m[2] ? Number(m[2]) : 0) + (m[3] ? 30 : 0), m);
  }
  if ((m = /(\d+)\s*(?:초|sec(?:onds?)?|s(?![a-z가-힣]))/i.exec(text))) return mk(Number(m[1]), m);
  if ((m = new RegExp(REST_KW_SRC + '\\s*[:：]?\\s*(\\d+)(?!\\d|\\s*[회개번세x×*])', 'i').exec(text))) {
    const v = Number(m[1]);
    return mk(v <= 10 ? v * 60 : v, { index: m.index + m[0].length - m[1].length, 0: m[1] });
  }
  return null;
}

function extractRest(line) {
  const kwRe = new RegExp(REST_KW_SRC, 'gi');
  if (!new RegExp(REST_KW_SRC, 'i').test(line)) return { line, sec: null, hadKw: false };
  const t = findRestTime(line);
  let out = line;
  if (t) out = (out.slice(0, t.index) + ' ' + out.slice(t.end)).replace(/약\s*$/, ' ');
  out = out
    .replace(kwRe, ' ')
    .replace(/(^|\s)(?:씩|정도|쯤|마다|으로|로|동안|두고|약|대략|간격으로|간격)(?=\s|$)/g, ' ')
    .replace(/[:：]+\s*$/, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { line: out, sec: t ? t.sec : null, hadKw: true };
}

const KG_TOKEN_RE = /(?<![\d.])([+-]?\d+(?:\.\d+)?)\s*(kg|킬로그램|킬로|키로|lbs?|파운드|k(?![a-z가-힣]))/gi;
const BW_TOKEN_RE = /(맨몸|자중|\bbw\b)/gi;
const NUM_TOKEN_RE = /^[\d.,·/|x×*~:+\-()@]+(?:세트|셋|sets?|set|회|개|번|reps?|라운드)?$/i;
const UNIT_TOKEN_RE = /^(?:세트|셋|sets?|set|회|개|번|reps?|라운드|x|×|\*|@)$/i;
const isPayloadToken = (t) => NUM_TOKEN_RE.test(t) || UNIT_TOKEN_RE.test(t);
const startsPayload = (t) => /^\(?\d/.test(t) || /^[x×*@]\d/i.test(t);

function toKg(num, unit) {
  let v = Number(num);
  if (/lb|파운드/i.test(unit)) v *= 0.45359237;
  return Math.max(0, Math.min(300, Math.round(Math.abs(v) * 100) / 100));
}

function splitNamePayload(text) {
  const tokens = text.split(/\s+/).filter(Boolean);
  // "턱걸이5 5 5" 처럼 이름 뒤에 숫자가 붙어 있으면 떼어 낸다
  const glue = tokens[0] && !startsPayload(tokens[0]) ? /^(.*?[가-힣A-Za-z)])(\d+(?:[x×*]\d+)?)$/.exec(tokens[0]) : null;
  if (glue && tokens.length >= 1 && glue[1].length >= 2) tokens.splice(0, 1, glue[1], glue[2]);
  if (tokens.length && startsPayload(tokens[0])) return { name: '', payload: tokens.filter(isPayloadToken), rest: [] };
  let i = tokens.findIndex((t, idx) => idx >= 1 && startsPayload(t));
  if (i === -1) {
    const glued = /^(.*?[^\d\s.,x×*:\-@])(\d.*)$/.exec(text);
    if (glued && glued[1].trim().length >= 2) return splitNamePayload(glued[1].trim() + ' ' + glued[2]);
    return { name: text.trim(), payload: [], rest: [] };
  }
  const name = tokens.slice(0, i).join(' ');
  const payload = [];
  while (i < tokens.length && isPayloadToken(tokens[i])) payload.push(tokens[i++]);
  return { name, payload, rest: tokens.slice(i) };
}

const payloadFromText = (txt) => txt.split(/\s+/).filter((t) => t && isPayloadToken(t)).join(' ');

/* 한 줄에서 (이름, [{kg, reps}...]) 를 뽑는다. 중량이 여러 개면 세트별 중량으로 나눈다. */
function parseExerciseLine(line, defaultKg, fixedName) {
  const notes = [];
  line = line.replace(/(\d\s*(?:회|개|번)?)\s*씩/g, '$1 ').replace(/(^|\s)각(?:각)?\s*(?=\d)/g, '$1').replace(/\s+/g, ' ').trim();
  // 단위 없는 "60x8x3" = 60kg × 8회 × 3세트
  line = line.replace(/(?<![\d.])(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+)\s*[x×*]\s*(\d+)(?![\d])/g, (m, a, b, c) =>
    Number(a) >= 20 || /\./.test(a) ? `${a}kg ${b}x${c}` : m,
  );
  const kgMatches = [...line.matchAll(KG_TOKEN_RE)].map((m) => ({ index: m.index, end: m.index + m[0].length, kg: toKg(m[1], m[2]) }));
  const bwMatches = kgMatches.length ? [...line.matchAll(BW_TOKEN_RE)].map((m) => ({ index: m.index, end: m.index + m[0].length, kg: 0 })) : [];
  const toks = [...kgMatches, ...bwMatches].sort((a, b) => a.index - b.index);

  if (toks.length >= 2) {
    const head = line.slice(0, toks[0].index).trim();
    const sp = fixedName ? { name: '', payload: head ? [payloadFromText(head)].filter(Boolean) : [] } : splitNamePayload(head);
    const repsFirst = sp.payload.length > 0;
    const name = fixedName || sp.name;
    const groups = [];
    toks.forEach((tk, i) => {
      let txt;
      if (repsFirst) txt = i === 0 ? sp.payload.join(' ') : line.slice(toks[i - 1].end, tk.index);
      else txt = line.slice(tk.end, i + 1 < toks.length ? toks[i + 1].index : line.length);
      const parsed = parseSetsAndReps(payloadFromText(txt));
      if (parsed.note) notes.push(parsed.note);
      if (parsed.reps.length) groups.push({ kg: tk.kg, reps: parsed.reps });
    });
    if (groups.length > 1) notes.push('중량이 여러 개라 세트마다 다른 중량으로 읽었어요');
    return { name, groups, notes, explicitKg: true };
  }

  let kg = defaultKg;
  let work = line;
  if (toks.length === 1) {
    kg = toks[0].kg;
    work = (line.slice(0, toks[0].index) + ' ' + line.slice(toks[0].end)).replace(/\s*@\s*/g, ' ').replace(/\s+/g, ' ').trim();
  }
  work = work.replace(BW_TOKEN_RE, ' ').replace(/\s+/g, ' ').trim();
  let name;
  let payloadTokens;
  if (fixedName) {
    name = fixedName;
    payloadTokens = work.split(/\s+/).filter(Boolean);
    const firstBad = payloadTokens.findIndex((t) => !isPayloadToken(t));
    if (firstBad !== -1) payloadTokens = payloadTokens.slice(0, firstBad);
  } else {
    const sp = splitNamePayload(work);
    name = sp.name;
    payloadTokens = sp.payload;
  }
  const parsed = parseSetsAndReps(payloadTokens.join(' '));
  if (parsed.note) notes.push(parsed.note);
  return { name, groups: parsed.reps.length ? [{ kg, reps: parsed.reps }] : [], notes, explicitKg: toks.length === 1 };
}

/* 요일/상대 날짜: 월요일, 지난주 화요일, N일 전, 엊그제 */
function weekdayDate(wdChar, lastWeek) {
  const idx = '일월화수목금토'.indexOf(wdChar);
  if (idx < 0) return null;
  const [y, m, d] = day().split('-').map(Number);
  const now = new Date(y, m - 1, d);
  let back = (now.getDay() - idx + 7) % 7;
  if (lastWeek) {
    const sinceMon = (now.getDay() + 6) % 7; // 이번 주 월요일부터 며칠 지났나
    back = sinceMon + 7 - ((idx + 6) % 7); // 지난주 같은 요일
  }
  return offsetDateDays(day(), -back);
}

function extractDateTokenPlus(line) {
  let m = /^(\d+)\s*일\s*전[\s:,\-]*(.*)$/.exec(line);
  if (m) return { date: offsetDateDays(day(), -Number(m[1])), rest: m[2].trim() };
  m = /^엊그제[\s:,\-]*(.*)$/.exec(line);
  if (m) return { date: offsetDateDays(day(), -2), rest: m[1].trim() };
  m = /^(지난\s*주\s*)?([월화수목금토일])요일[\s:,\-]*(.*)$/.exec(line);
  if (m) {
    const date = weekdayDate(m[2], Boolean(m[1]));
    if (date) return { date, rest: m[3].trim() };
  }
  return extractDateToken(line);
}

const MEMO_NOISE_RE = /(?:운동\s*시간|소요|칼로리|kcal|체중|몸무게|컨디션|수면|총\s*운동|오늘\s*운동\s*(?:끝|완료)|수고|완료!?$)/i;

function parseWorkoutMemo(rawText) {
  const existingList = getExercises();
  const lines = String(rawText || '').split(/\r?\n/);
  let currentDate = day();
  let currentExercise = '';
  let currentKg = 0;
  let pendingRest = null; // 종목 이름 줄 바로 아래에 적힌 휴식
  let restAll = null; // "전체 휴식 1분"
  let block = []; // 지금 종목의 기록들
  const rawEntries = [];
  const skipped = [];

  const applyEffort = (list, eff) => list.forEach((e) => (e.effort = eff));
  const applyRest = (list, sec) => list.forEach((e) => (e.rest = sec));
  const lastOf = () => block.at(-1) || rawEntries.at(-1) || null;

  for (let i = 0; i < lines.length; i++) {
    let full = lines[i].trim();
    if (!full) continue;

    // 마크다운/이모지/글머리표 정리
    full = full
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')
      .replace(/^(?:>+\s*)?#{1,6}\s*/, '')
      .replace(/\*\*|__|`/g, '')
      .replace(/^(?:[-*•·▪▸☑✔✓▶►→□☐]|\d+[.)\]])\s+/, '')
      .replace(/^\s*\[[^\]\d]{1,6}\]\s*/, '')
      .trim();
    if (!full || /^(?:#|\/\/)/.test(full)) continue;

    // 날짜
    const { date: parsedDate, rest: afterDate } = extractDateTokenPlus(full);
    let text = full;
    if (parsedDate) {
      currentDate = parsedDate;
      currentExercise = '';
      currentKg = 0;
      pendingRest = null;
      block = [];
      text = afterDate;
      if (!text) continue;
    }

    text = text.replace(/(?:#|\/\/).*$/, '').trim();
    if (!text) continue;
    if (MEMO_NOISE_RE.test(text) && !/\d+\s*(?:kg|회|세트)/i.test(text)) {
      skipped.push({ lineNo: i + 1, text: lines[i].trim() });
      continue;
    }

    // 한 줄에 종목이 여러 개: "턱걸이 5 5 4, 푸쉬업 20 15 10" / "...; ..."
    const segments = text
      .split(/\s*[;|]\s*|\s*[,/·]\s*(?=[가-힣A-Za-z][^\d,/·;|]*\d)/)
      .map((t) => t.trim())
      .filter(Boolean);

    for (let seg of segments) {
      // 1) 휴식
      const rs = extractRest(seg);
      seg = rs.line;
      const restSec = rs.sec;
      const SCOPE_RE = /(?:(?:전체|모든|전부|전\s*종목|공통)\s*(?:운동|종목|세트)?|전\s*운동)/g;
      const scopeAll = /(?:전체|모든|전부|전\s*종목|전\s*운동|공통)/.test(seg);
      if (rs.hadKw && restSec == null && !seg) {
        skipped.push({ lineNo: i + 1, text: lines[i].trim() });
        continue;
      }
      if (scopeAll) seg = seg.replace(SCOPE_RE, ' ').replace(/\s+/g, ' ').trim();

      // 2) 강도
      let effort = null;
      const rpe = /\brpe\s*(\d+(?:\.\d+)?)/i.exec(seg);
      if (rpe) effort = Number(rpe[1]) >= 9 ? 'hard' : 'room';
      if (/(?:여유|가벼움|가벼|쉬움|할만|\broom\b|2\+?\s*(?:이상\s*)?(?:더\s*)?가능|rir\s*[2-9])/i.test(seg)) effort = 'room';
      if (/(?:빠듯|빡셈|빡샘|힘듦|힘듬|겨우|실패|한계|무겁|무거움|0\s*[-~]\s*1|rir\s*[01]|\bhard\b|\bfail(?:ure)?\b)/i.test(seg)) effort = 'hard';
      seg = seg
        .replace(/\brpe\s*\d+(?:\.\d+)?/gi, ' ')
        .replace(/\(?\b(?:rir\s*[0-9]+|room|hard|fail(?:ure)?)\b\)?/gi, ' ')
        .replace(/\(?(?:여유(?:\s*2\+?)?|가벼움|쉬움|할만함|할만|빠듯(?:\s*0\s*[-~]\s*1)?|빡셈|빡샘|힘듦|힘듬|겨우|실패|한계|무겁|무거움|2\+?\s*(?:이상\s*)?(?:더\s*)?가능|0\s*[-~]\s*1\s*(?:회\s*)?(?:더\s*)?가능)\)?/g, ' ')
        .replace(/\((?:[^()\d]*)\)/g, ' ')
        .replace(/[\[\]]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      // 3) 이름도 숫자도 없이 휴식/강도만 적힌 줄 → 직전 종목에 붙인다
      if (!seg) {
        const targets = scopeAll ? rawEntries : block.length ? block : lastOf() ? [lastOf()] : [];
        if (restSec != null) {
          if (scopeAll) restAll = restSec;
          if (targets.length) applyRest(targets, restSec);
          else pendingRest = restSec;
        }
        if (effort) applyEffort(scopeAll ? rawEntries : [lastOf()].filter(Boolean), effort);
        continue;
      }

      // 4) 종목 이름 + 중량 만 있는 줄(머리말): "중량 풀업 +10kg", "턱걸이"
      const segNoKg = seg.replace(KG_TOKEN_RE, ' ').replace(BW_TOKEN_RE, ' ').replace(/\s+/g, ' ').trim();
      const payloadOnly = Boolean(segNoKg) && segNoKg.split(' ').every(isPayloadToken);
      const probe = parseExerciseLine(seg, 0, currentExercise && payloadOnly ? currentExercise : '');
      if (currentExercise && payloadOnly && !probe.explicitKg) probe.groups.forEach((g) => (g.kg = currentKg));
      const hasDigit = /\d/.test(segNoKg);
      if (!hasDigit) {
        currentExercise = seg.replace(KG_TOKEN_RE, ' ').replace(BW_TOKEN_RE, ' ').replace(/[:\-|]+$/, '').replace(/\s+/g, ' ').trim();
        const kgOnly = [...seg.matchAll(KG_TOKEN_RE)].at(-1);
        currentKg = kgOnly ? toKg(kgOnly[1], kgOnly[2]) : 0;
        block = [];
        pendingRest = restSec ?? null;
        if (currentExercise.length > 30 || !currentExercise) {
          skipped.push({ lineNo: i + 1, text: lines[i].trim() });
          currentExercise = '';
        }
        continue;
      }

      // 5) 기록 줄
      const reps_only = Boolean(currentExercise) && payloadOnly;
      const parsedLine = probe;
      if (!probe.name) {
        skipped.push({ lineNo: i + 1, text: lines[i].trim() });
        continue;
      }
      const rawName = parsedLine.name.replace(/[:\-|@]+$/, '').trim();
      if (!rawName || rawName.length > 30 || !parsedLine.groups.length) {
        skipped.push({ lineNo: i + 1, text: lines[i].trim() });
        continue;
      }
      if (!reps_only) {
        currentExercise = rawName;
        block = [];
        pendingRest = null;
      }
      const lineKgs = parsedLine.groups.flatMap((g) => g.reps.map(() => g.kg));
      const lineReps = parsedLine.groups.flatMap((g) => g.reps);
      currentKg = parsedLine.groups.at(-1).kg;
      const hasWeightToken = lineKgs.some((k) => k > 0);

      const matched = findMatchingExercise(rawName, existingList);
      const targetName = matched ? matched.name : rawName;
      const normKey = matched ? `id:${matched.id}` : `new:${normalizeExKey(rawName)}`;

      let entry = rawEntries.find((e) => e.date === currentDate && e.normKey === normKey);
      if (entry) {
        entry.reps = [...entry.reps, ...lineReps].slice(0, 100);
        entry.kgs = [...entry.kgs, ...lineKgs].slice(0, 100);
        entry.weighted = entry.weighted || hasWeightToken;
        if (effort) entry.effort = effort;
        entry.notes.push(...parsedLine.notes);
      } else {
        entry = {
          id: 'row_' + rawEntries.length,
          checked: true,
          date: currentDate,
          normKey,
          rawName,
          matchedEx: matched,
          name: targetName,
          part: matched ? matched.part : guessBodyPart(rawName),
          weighted: matched ? Boolean(matched.weighted || hasWeightToken) : hasWeightToken,
          reps: lineReps.slice(0, 100),
          kgs: lineKgs.slice(0, 100),
          effort: effort || 'hard',
          rest: null,
          notes: [...parsedLine.notes],
        };
        rawEntries.push(entry);
      }
      entry.kg = Math.max(0, ...entry.kgs);
      if (restSec != null) entry.rest = restSec;
      else if (pendingRest != null && entry.rest == null) entry.rest = pendingRest;
      if (scopeAll && restSec != null) restAll = restSec;
      if (!block.includes(entry)) block.push(entry);
    }
  }

  if (restAll != null) rawEntries.forEach((e) => (e.rest = restAll));
  rawEntries.forEach((e) => {
    e.notes = [...new Set(e.notes)];
    if (!e.weighted) e.kgs = e.kgs.map(() => 0);
  });
  return { entries: rawEntries, skipped };
}

function renderMemoPreview() {
  const wrap = $('memoPreviewWrap');
  const applyBtn = $('applyMemoBtn');
  const summaryEl = $('memoApplySummary');
  const noticeEl = $('importMemoNotice');
  showNotice('', false, noticeEl);

  const raw = $('memoInput').value;
  if (!raw.trim()) {
    parsedMemoRows = [];
    parsedMemoSkipped = [];
    wrap.hidden = true;
    wrap.innerHTML = '';
    applyBtn.disabled = true;
    summaryEl.textContent = '';
    return;
  }

  const overwrite = $('memoOverwrite').checked;
  const list = getExercises();
  const { entries, skipped } = parseWorkoutMemo(raw);
  parsedMemoRows = entries;
  parsedMemoSkipped = skipped;

  if (!entries.length) {
    wrap.hidden = false;
    wrap.innerHTML = `<p class="empty">인식된 운동 기록이 없어요. <code>턱걸이 5 5 4</code> 또는 <code>벤치프레스 60kg 8x3</code>처럼 종목과 횟수를 함께 적어 주세요.</p>`;
    applyBtn.disabled = true;
    summaryEl.textContent = skipped.length ? `인식 실패 ${skipped.length}줄` : '';
    return;
  }

  const newExercises = new Map();
  for (const row of entries) {
    if (!row.matchedEx && !newExercises.has(row.normKey)) {
      newExercises.set(row.normKey, { name: row.name, part: row.part, weighted: row.weighted });
    }
  }

  wrap.hidden = false;
  wrap.innerHTML = `
    <div class="memo-summary-bar">
      <span class="memo-stat-pill is-blue">총 ${entries.length}건 인식됨</span>
      ${newExercises.size ? `<span class="memo-stat-pill is-green">＋ 새 종목 ${newExercises.size}개 자동 생성</span>` : ''}
      ${skipped.length ? `<span class="memo-stat-pill">${skipped.length}줄 건너뜀</span>` : ''}
    </div>
    <div class="memo-rows">
      ${entries
        .map((row, idx) => {
          const existingLogs = row.matchedEx ? sessionsFor(row.matchedEx.id) : [];
          const hasExistingOnDate = existingLogs.some((r) => r.date === row.date);
          const repsText = `${row.reps.join('·')}회 (${total(row.reps)})`;
          return `
            <div class="memo-row${hasExistingOnDate && !overwrite ? ' is-conflict' : ''}" data-memo-idx="${idx}">
              <input type="checkbox" class="memo-row-check" ${row.checked ? 'checked' : ''} aria-label="이 기록 포함">
              <div class="memo-row-main">
                <div class="memo-row-top">
                  <span class="memo-date-chip">${escHtml(row.date)}</span>
                  <strong>${escHtml(row.name)}</strong>
                  <span class="ov-badge">${escHtml(row.part)}</span>
                  ${row.matchedEx ? '' : '<span class="history-pill is-today">새 종목</span>'}
                  ${hasExistingOnDate ? `<span class="history-pill ${overwrite ? 'is-room' : 'is-hard'}">${overwrite ? '덮어쓰기' : '기존 기록 유지됨'}</span>` : ''}
                </div>
                <div class="memo-row-sub">
                  <span>${row.weighted || row.kg > 0 ? fmtKgs({ kg: row.kg, kgs: row.kgs, reps: row.reps }) : '맨몸'} · ${row.reps.length}세트${row.rest ? ` · 휴식 ${fmtRest(row.rest)}` : ''}</span>
                  <b>${escHtml(repsText)}</b>
                </div>
                ${row.notes?.length ? `<div class="memo-row-note">${row.notes.map((n) => 'ⓘ ' + escHtml(n)).join('<br>')}</div>` : ''}
              </div>
              <button type="button" class="mini-btn memo-effort-btn" data-memo-effort="${idx}">
                ${row.effort === 'room' ? '여유 2+' : '빠듯 0–1'}
              </button>
            </div>
          `;
        })
        .join('')}
    </div>
    ${skipped.length ? `
      <details class="memo-skipped-box">
        <summary>인식하지 못한 줄 (${skipped.length}개)</summary>
        <ul>${skipped.slice(0, 8).map((s) => `<li><b>${s.lineNo}줄:</b> ${escHtml(s.text)}</li>`).join('')}</ul>
      </details>
    ` : ''}
  `;

  updateMemoApplyCounter();
}

function updateMemoApplyCounter() {
  const overwrite = $('memoOverwrite').checked;
  const activeCount = parsedMemoRows.filter((row) => {
    if (!row.checked) return false;
    if (!overwrite && row.matchedEx && sessionsFor(row.matchedEx.id).some((r) => r.date === row.date)) {
      return false;
    }
    return true;
  }).length;
  $('applyMemoBtn').disabled = activeCount === 0;
  $('memoApplySummary').textContent = activeCount > 0 ? `${activeCount}건 적용 가능` : '적용할 새 기록이 없어요';
}

function openImportMemoModal() {
  clearDeleteConfirmations();
  showNotice('', false, $('importMemoNotice'));
  renderMemoPreview();
  $('importMemoDialog').showModal();
  $('memoInput').focus();
}

$('closeImportMemo').onclick = () => $('importMemoDialog').close();
$('cancelImportMemo').onclick = () => $('importMemoDialog').close();
$('memoInput').addEventListener('input', renderMemoPreview);
$('memoOverwrite').addEventListener('change', renderMemoPreview);

$('memoClearBtn').onclick = () => {
  $('memoInput').value = '';
  renderMemoPreview();
  $('memoInput').focus();
};

$('memoSampleBtn').onclick = () => {
  const todayIso = day();
  const d1 = offsetDateDays(todayIso, -4);
  $('memoInput').value = [
    `${d1}`,
    `턱걸이`,
    `3 3 3 3 *4`,
    `휴식시간 1분씩`,
    `푸쉬업 20 15 10 빠듯`,
    `벤치프레스 60kg 8 8 70kg 6 6 여유`,
    ``,
    `어제`,
    `중량 풀업 +10kg 5x3, 딥스 8x3 휴식 90초`,
  ].join('\n');
  renderMemoPreview();
};

$('memoFileInput').onchange = async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    $('memoInput').value = text.slice(0, 50000);
    renderMemoPreview();
  } catch {
    showNotice('파일을 읽지 못했어요. 직접 텍스트를 붙여넣어 보세요.', true, $('importMemoNotice'));
  } finally {
    e.target.value = '';
  }
};

$('memoPreviewWrap').onclick = (e) => {
  const checkEl = e.target.closest('.memo-row-check');
  if (checkEl) {
    const rowIdx = Number(checkEl.closest('.memo-row').dataset.memoIdx);
    if (parsedMemoRows[rowIdx]) parsedMemoRows[rowIdx].checked = checkEl.checked;
    updateMemoApplyCounter();
    return;
  }
  const effBtn = e.target.closest('.memo-effort-btn');
  if (effBtn) {
    const rowIdx = Number(effBtn.dataset.memoEffort);
    const row = parsedMemoRows[rowIdx];
    if (!row) return;
    row.effort = row.effort === 'room' ? 'hard' : 'room';
    effBtn.textContent = row.effort === 'room' ? '여유 2+' : '빠듯 0–1';
  }
};

$('importMemoForm').onsubmit = async (e) => {
  e.preventDefault();
  const overwrite = $('memoOverwrite').checked;
  const list = getExercises();
  const baseMeta = read(META_KEY);
  const nextList = list.map((item) => ({ ...item }));
  const createdConfigs = new Map();
  const newExercisesCountStart = nextList.length;
  const entriesToSave = [];
  const importedIds = new Set();

  // Map normKey -> exerciseId (create missing exercises cleanly)
  const resolvedIdByNorm = new Map();
  for (const ex of nextList) {
    resolvedIdByNorm.set(`id:${ex.id}`, ex.id);
  }

  const chosen = parsedMemoRows.filter((row) => row.checked);
  for (const row of chosen) {
    let targetId = row.matchedEx?.id || resolvedIdByNorm.get(row.normKey);
    if (!targetId) {
      if (nextList.length >= 30) {
        showNotice(`최대 30개 종목 제한으로 '${row.name}'을 추가할 수 없어요.`, true, $('importMemoNotice'));
        return;
      }
      targetId = 'ex_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const baseReps = Math.max(1, Math.min(100, row.reps[0] || 8));
      const setCount = Math.max(1, Math.min(100, row.reps.length || 3));
      const weighted = Boolean(row.weighted || row.kg > 0);
      const exObj = { id: targetId, name: row.name.slice(0, 30), part: row.part, base: baseReps, weighted };
      nextList.push(exObj);
      resolvedIdByNorm.set(row.normKey, targetId);
      createdConfigs.set(targetId, {
        base: baseReps,
        count: setCount,
        startKg: weighted ? row.kg : 0,
        stepKg: 2.5,
      });
    }

    const existingLogs = sessionsFor(targetId);
    const existingSameDate = existingLogs.find((r) => r.date === row.date) || null;
    if (existingSameDate && !overwrite) continue;

    const cleanReps = row.reps.map((n) => Math.max(1, Math.min(999, Math.round(n)))).slice(0, 100);
    const cleanGoal = cleanReps.map((n) => Math.max(1, Math.min(100, n)));
    const isW = Boolean(row.weighted || row.kg > 0);
    const cleanKgs = cleanReps.map((_, i) => Math.max(0, Math.min(300, Number(row.kgs?.[i] ?? row.kg) || 0)));
    const topKg = isW ? Math.max(0, ...cleanKgs) : 0;
    const recordObj = {
      date: row.date,
      kg: topKg,
      ...(isW ? { kgs: cleanKgs } : {}),
      targetKg: topKg,
      effort: row.effort === 'hard' ? 'hard' : 'room',
      reps: cleanReps,
      goal: cleanGoal,
      ...(row.rest ? { restSec: Math.max(5, Math.min(1800, Math.round(row.rest))) } : {}),
    };

    importedIds.add(targetId);
    entriesToSave.push({
      fullKey: key('log.' + row.date, targetId),
      value: recordObj,
      base: existingSameDate,
    });
  }

  if (!entriesToSave.length) {
    showNotice('새로 적용할 기록이 없어요. 날짜 중복 시 덮어쓰기를 켜 보세요.', true, $('importMemoNotice'));
    return;
  }

  const batch = [];
  if (nextList.length !== newExercisesCountStart) {
    batch.push({ fullKey: META_KEY, value: { items: nextList }, base: baseMeta });
    for (const [newExId, cfgObj] of createdConfigs.entries()) {
      batch.push({ fullKey: key('config', newExId), value: cfgObj, base: null });
    }
  }
  batch.push(...entriesToSave);

  if (await persistMany(batch)) {
    const addedCount = nextList.length - newExercisesCountStart;
    const fromCalendar = viewMode === 'calendar';
    $('importMemoDialog').close();
    if (activePart !== 'ALL') {
      activePart = 'ALL';
      localStorage.setItem(prefix + 'part', 'ALL');
    }
    if (fromCalendar) {
      // 달력에서 가져왔으면 달력에 머문다
    } else if (importedIds.size === 1) {
      id = [...importedIds][0];
      viewMode = 'exercise';
      localStorage.setItem(prefix + 'selected', id);
      localStorage.setItem(prefix + 'view', 'exercise');
    } else {
      viewMode = 'overview';
      localStorage.setItem(prefix + 'view', 'overview');
    }
    render();
    syncPresenceAndBoard();
    const msg =
      `메모에서 ${entriesToSave.length}건의 기록을 적용했어요!` +
      (addedCount > 0 ? ` (새 종목 ${addedCount}개 자동 생성)` : '');
    showNotice(msg);
    status(msg);
    const ovRoot = $('overviewSection');
    if (viewMode === 'overview' && ovRoot) {
      const banner = document.createElement('p');
      banner.className = 'notice ov-import-banner';
      banner.setAttribute('role', 'status');
      banner.textContent = msg;
      ovRoot.prepend(banner);
    }
  }
};

// ==================== BODY PROFILE & SCIENCE MODAL ====================
function renderBodyProfileBtn() {
  const btn = $('bodyProfileBtn');
  if (!btn) return;
  const p = getBodyProfile();
  if (!p.configured) {
    btn.textContent = '신체 · 목표';
    btn.classList.remove('is-connected');
  } else {
    const goalTxt = p.targetWeight && p.targetWeight !== p.weight ? ` → ${p.targetWeight}kg` : '';
    btn.textContent = `${p.weight}kg${goalTxt}`;
    btn.classList.add('is-connected');
  }
}

function readBodyProfileFormDraft() {
  return {
    sex: $('bpSex').value === 'f' ? 'f' : 'm',
    height: $('bpHeight').value ? Number($('bpHeight').value) : null,
    weight: Number($('bpWeight').value) || 70,
    targetWeight: $('bpTargetWeight').value ? Number($('bpTargetWeight').value) : null,
    experience: $('bpExperience').value || 'intermediate',
    smm: $('bpSmm').value ? Number($('bpSmm').value) : null,
    bodyFat: $('bpBodyFat').value ? Number($('bpBodyFat').value) : null,
    configured: true,
  };
}

function updateBodyProfilePreview() {
  const preview = $('bpLivePreview');
  if (!preview) return;
  const draft = readBodyProfileFormDraft();
  const rx = computeScientificPrescription(draft);
  const bmiTxt = rx.bmi ? `BMI ${rx.bmi}` : '';
  const ffmiTxt = rx.normFfmi ? ` · 정규화 FFMI ${rx.normFfmi} (${rx.ffmiTier})` : '';
  const pullEq5 = estimateRepsForLoad(estimateCalisthenics1RM(draft.weight, 8), draft.weight + 5);
  preview.innerHTML = `
    <div class="bp-prev-head">
      <strong>${escHtml(rx.phaseLabel)}</strong>
      <span>${escHtml(bmiTxt + ffmiTxt)}</span>
    </div>
    <div class="bp-prev-grid">
      <div><span>주간 볼륨</span><b>${escHtml(rx.weeklySets)}</b></div>
      <div><span>권장 강도</span><b>${escHtml(rx.intensityPct)} (${escHtml(rx.repRange)})</b></div>
      <div><span>권장 여유</span><b>${escHtml(rx.rirTarget)} · 휴식 ${escHtml(rx.restTime)}</b></div>
      <div><span>맨몸 턱걸이 8회 환산</span><b>+5kg 약 ${pullEq5}회</b></div>
    </div>
  `;
}

function syncBodySexUI(val) {
  $('bpSex').value = val;
  for (const btn of $('bpSexChoices').querySelectorAll('.effort-btn')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.sex === val));
  }
}

function openBodyProfileModal() {
  clearDeleteConfirmations();
  const p = getBodyProfile();
  syncBodySexUI(p.sex);
  $('bpHeight').value = p.height ?? '';
  $('bpWeight').value = p.weight ?? 70;
  $('bpTargetWeight').value = p.targetWeight ?? '';
  $('bpExperience').value = p.experience || 'intermediate';
  $('bpSmm').value = p.smm ?? '';
  $('bpBodyFat').value = p.bodyFat ?? '';
  showNotice('', false, $('bpNotice'));
  updateBodyProfilePreview();
  $('bodyProfileDialog').showModal();
  $('bpWeight').focus();
}

$('bodyProfileBtn').onclick = openBodyProfileModal;
$('closeBodyProfile').onclick = () => $('bodyProfileDialog').close();
$('cancelBodyProfile').onclick = () => $('bodyProfileDialog').close();
$('bpSexChoices').onclick = (e) => {
  const btn = e.target.closest('.effort-btn');
  if (!btn) return;
  syncBodySexUI(btn.dataset.sex);
  updateBodyProfilePreview();
};
for (const fid of ['bpHeight', 'bpWeight', 'bpTargetWeight', 'bpExperience', 'bpSmm', 'bpBodyFat']) {
  $(fid)?.addEventListener('input', updateBodyProfilePreview);
  $(fid)?.addEventListener('change', updateBodyProfilePreview);
}

$('bpResetBtn').onclick = () => {
  localStorage.removeItem(BODY_PROFILE_KEY);
  $('bodyProfileDialog').close();
  render();
  showNotice('신체 정보를 기본값(70kg)으로 되돌렸어요.');
};

$('bodyProfileForm').onsubmit = (e) => {
  e.preventDefault();
  const nextProfile = readBodyProfileFormDraft();
  if (nextProfile.weight < 30 || nextProfile.weight > 200) {
    showNotice('체중은 30~200 kg 사이로 입력해 주세요.', true, $('bpNotice'));
    return;
  }
  localStorage.setItem(BODY_PROFILE_KEY, JSON.stringify(nextProfile));
  $('bodyProfileDialog').close();
  render();
  showNotice('신체 정보와 과학적 맞춤 강도 처방을 적용했어요.');
};

// ==================== TODAY ROUTINE ORDER MODAL & NAV ====================
function handleRoutineJumpClick(e) {
  const editBtn = e.target.closest('[data-rt-edit]');
  if (editBtn) {
    openRoutineModal();
    return;
  }
  const jumpBtn = e.target.closest('[data-rt-jump]');
  if (!jumpBtn || jumpBtn.disabled) return;
  const jumpId = jumpBtn.dataset.rtJump;
  if (jumpId) switchToExerciseId(jumpId, { scroll: true });
}

$('routineBar')?.addEventListener('click', handleRoutineJumpClick);
$('routineFooterNav')?.addEventListener('click', handleRoutineJumpClick);

async function submitCustomWelcomeExercise() {
  const input = $('rwCustomName');
  if (!input) return;
  await addCustomNamesToRoutineDraft(input.value, rwCustomState, {
    onDone: ({ pickedNames }) => {
      rwCustomState.note = pickedNames.length ? `'${pickedNames.join(', ')}' 순서에 담았어요.` : '';
      renderRoutineWelcomeBody();
      $('rwCustomName')?.focus();
    },
    onError: (msg) => {
      rwCustomState.note = msg;
      renderRoutineWelcomeBody();
      $('rwCustomName')?.focus();
    },
  });
}

$('routineWelcomeBody')?.addEventListener('input', (e) => {
  if (e.target.id === 'rwCustomName') {
    syncCustomDefaultsFromInput(e.target.value, rwCustomState, 'rwCustomWeightBtn', 'rwCustomPart');
  }
});

$('routineWelcomeBody')?.addEventListener('change', (e) => {
  if (e.target.id === 'rwCustomPart') {
    rwCustomState.part = e.target.value;
    rwCustomState.manualPart = true;
  }
});

$('routineWelcomeBody')?.addEventListener('keydown', (e) => {
  if (e.target.id === 'rwCustomName' && e.key === 'Enter') {
    e.preventDefault();
    submitCustomWelcomeExercise();
  }
});

$('routineWelcomeBody')?.addEventListener('click', (e) => {
  const weightBtn = e.target.closest('[data-rw-weight-toggle]');
  if (weightBtn) {
    rwCustomState.weighted = !rwCustomState.weighted;
    rwCustomState.manualWeight = true;
    weightBtn.dataset.weighted = rwCustomState.weighted ? '1' : '0';
    weightBtn.textContent = rwCustomState.weighted ? '중량' : '맨몸';
    weightBtn.classList.toggle('is-weighted', rwCustomState.weighted);
    return;
  }

  const customAddBtn = e.target.closest('[data-rw-custom-add]');
  if (customAddBtn) {
    submitCustomWelcomeExercise();
    return;
  }

  const catBtn = e.target.closest('[data-rw-catalog]');
  if (catBtn) {
    const st = { manualWeight: true, weighted: catBtn.dataset.w === '1', manualPart: true, part: catBtn.dataset.part };
    catBtn.disabled = true;
    addCustomNamesToRoutineDraft(catBtn.dataset.rwCatalog, st, {
      onDone: () => {
        rwCustomState.note = `'${catBtn.dataset.rwCatalog}'을(를) 담았어요.`;
        renderRoutineWelcomeBody();
      },
      onError: (msg) => {
        rwCustomState.note = msg;
        renderRoutineWelcomeBody();
      },
    }).then((ok) => {
      if (!ok) catBtn.disabled = false;
    });
    return;
  }

  const toggleBtn = e.target.closest('[data-rw-toggle]');
  if (toggleBtn) {
    rwCustomState.note = '';
    const eid = toggleBtn.dataset.rwToggle;
    const idx = routineDraftIds.indexOf(eid);
    if (idx >= 0) routineDraftIds.splice(idx, 1);
    else routineDraftIds.push(eid);
    renderRoutineWelcomeBody();
    return;
  }

  const partBtn = e.target.closest('[data-rw-part]');
  if (partBtn) {
    routineDraftPart = partBtn.dataset.rwPart || 'ALL';
    renderRoutineWelcomeBody();
    return;
  }

  const moveBtn = e.target.closest('[data-rw-move]');
  if (moveBtn) {
    const idx = Number(moveBtn.dataset.idx);
    const act = moveBtn.dataset.rwMove;
    if (act === 'left' && idx > 0) {
      [routineDraftIds[idx - 1], routineDraftIds[idx]] = [routineDraftIds[idx], routineDraftIds[idx - 1]];
    } else if (act === 'right' && idx < routineDraftIds.length - 1) {
      [routineDraftIds[idx], routineDraftIds[idx + 1]] = [routineDraftIds[idx + 1], routineDraftIds[idx]];
    } else if (act === 'remove') {
      routineDraftIds.splice(idx, 1);
    }
    renderRoutineWelcomeBody();
    return;
  }

  const lastBtn = e.target.closest('[data-rw-last]');
  if (lastBtn) {
    const last = getLastRoutinePresetIds();
    if (last.length) {
      routineDraftIds = [...last];
      renderRoutineWelcomeBody();
    }
    return;
  }

  const skipBtn = e.target.closest('[data-rw-skip]');
  if (skipBtn) {
    skipTodayRoutinePrompt();
    render();
    showNotice('순서 없이 진행할게요. 위 "오늘 순서 정하기" 버튼으로 언제든 순서를 정할 수 있어요.');
    return;
  }

  const startBtn = e.target.closest('[data-rw-start]');
  if (startBtn && !startBtn.disabled) {
    if (!routineDraftIds.length) return;
    const savedIds = saveTodayRoutineIds(routineDraftIds);
    const firstTodo = savedIds.find((eid) => !isExerciseDoneToday(eid)) || savedIds[0];
    switchToExerciseId(firstTodo, { scroll: true });
    const firstEx = getExercises().find((ex) => ex.id === firstTodo);
    showNotice(`오늘 운동 순서(${savedIds.length}종목)를 적용했어요! '${firstEx?.name || ''}'부터 시작해 보세요.`);
  }
});

function renderRoutineModal() {
  const list = getExercises();
  const byId = new Map(list.map((ex) => [ex.id, ex]));
  routineDraftIds = filterValidUniqueIds(routineDraftIds, list);
  const parts = ['ALL', ...allBodyParts(list)];
  if (!parts.includes(routineDraftPart)) routineDraftPart = 'ALL';

  $('rtSelectedTitle').textContent = `오늘 정한 순서 (${routineDraftIds.length}개)`;
  const lastPreset = getLastRoutinePresetIds(list);
  const loadLastBtn = $('rtLoadLastBtn');
  if (loadLastBtn) {
    const showLast = lastPreset.length > 0 && lastPreset.join(',') !== routineDraftIds.join(',');
    loadLastBtn.hidden = !showLast;
    if (showLast) loadLastBtn.textContent = `지난 순서 불러오기 (${lastPreset.length})`;
  }
  $('rtClearDraftBtn').disabled = routineDraftIds.length === 0;
  $('rtDisableBtn').hidden = getTodayRoutineIds(list).length === 0;

  const selList = $('rtSelectedList');
  if (!routineDraftIds.length) {
    selList.innerHTML = '<div class="rt-empty">아래에서 오늘 할 운동을 순서대로 눌러 담아주세요.</div>';
  } else {
    selList.innerHTML = routineDraftIds
      .map((eid, idx) => {
        const ex = byId.get(eid);
        const done = isExerciseDoneToday(eid);
        return `
          <div class="rt-selected-item" data-eid="${escHtml(eid)}">
            <button type="button" class="rt-drag-handle" aria-label="${escHtml(ex.name)} 끌어서 순서 바꾸기" title="끌어서 순서 바꾸기">⋮⋮</button>
            <span class="rt-seq-badge${done ? ' is-done' : ''}">${done ? '✓' : idx + 1}</span>
            <div class="rt-seq-info">
              <strong>${escHtml(ex.name)}</strong>
              <small>${escHtml(ex.part)} · ${ex.weighted ? '중량' : '맨몸'}${done ? ' · 오늘 완료' : ''}</small>
            </div>
            <div class="rt-seq-btns">
              <button type="button" class="manage-order-btn" data-rt-act="up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="순서 위로">↑</button>
              <button type="button" class="manage-order-btn" data-rt-act="down" data-idx="${idx}" ${idx === routineDraftIds.length - 1 ? 'disabled' : ''} aria-label="순서 아래로">↓</button>
              <button type="button" class="mini-btn is-danger" data-rt-act="remove" data-idx="${idx}" aria-label="순서에서 빼기">✕</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  $('rtPartFilter').innerHTML = parts
    .map(
      (p) =>
        `<button type="button" class="rt-filter-chip" data-rt-part="${escHtml(p)}" aria-pressed="${String(routineDraftPart === p)}">${p === 'ALL' ? '전체' : escHtml(p)}</button>`,
    )
    .join('');

  const filteredPool = routineDraftPart === 'ALL' ? list : list.filter((ex) => ex.part === routineDraftPart);
  $('rtPoolGrid').innerHTML = filteredPool
    .map((ex) => {
      const pickIdx = routineDraftIds.indexOf(ex.id);
      const picked = pickIdx >= 0;
      const done = isExerciseDoneToday(ex.id);
      return `
        <button type="button" class="rt-pool-btn${picked ? ' is-picked' : ''}" data-rt-toggle="${escHtml(ex.id)}">
          <span class="rt-pool-left">
            <span class="rt-pick-num">${picked ? pickIdx + 1 : '+'}</span>
            <span class="rt-pool-name">${escHtml(ex.name)}</span>
          </span>
          <span class="rt-pool-meta">${escHtml(ex.part)}${done ? ' · ✓' : ''}</span>
        </button>
      `;
    })
    .join('');
}

/* 순서 편집: 손잡이(⋮⋮)를 눌러 끌면 순서가 바뀐다 (마우스·터치 공통) */
(function setupRoutineDrag() {
  const list = $('rtSelectedList');
  if (!list) return;
  let drag = null;
  const items = () => [...list.querySelectorAll('.rt-selected-item')];
  const renumber = () => {
    items().forEach((el, i) => {
      const badge = el.querySelector('.rt-seq-badge');
      if (badge && !badge.classList.contains('is-done')) badge.textContent = String(i + 1);
    });
  };
  list.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.rt-drag-handle');
    if (!handle || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const item = handle.closest('.rt-selected-item');
    e.preventDefault();
    handle.setPointerCapture?.(e.pointerId);
    drag = { item, handle, pointerId: e.pointerId };
    item.classList.add('is-dragging');
    list.classList.add('is-sorting');
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const others = items().filter((el) => el !== drag.item);
    let before = null;
    for (const el of others) {
      const r = el.getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        before = el;
        break;
      }
    }
    const curNext = drag.item.nextElementSibling;
    if (before !== curNext && before !== drag.item) {
      list.insertBefore(drag.item, before);
      renumber();
    }
  });
  const finish = (e) => {
    if (!drag || (e && e.pointerId !== drag.pointerId)) return;
    const { item, handle } = drag;
    drag = null;
    handle.releasePointerCapture?.(e?.pointerId);
    item.classList.remove('is-dragging');
    list.classList.remove('is-sorting');
    const order = items().map((el) => el.dataset.eid);
    if (order.join(',') !== routineDraftIds.join(',')) {
      routineDraftIds = order;
    }
    renderRoutineModal();
  };
  list.addEventListener('pointerup', finish);
  list.addEventListener('pointercancel', finish);
})();

function openRoutineModal() {
  clearDeleteConfirmations();
  const current = getTodayRoutineIds();
  routineDraftIds = [...current];
  routineDraftPart = activePart !== 'ALL' ? activePart : 'ALL';
  rtCustomState.manualWeight = false;
  rtCustomState.manualPart = false;
  rtCustomState.weighted = false;
  rtCustomState.part = activePart !== 'ALL' ? activePart : '등';
  if ($('rtCustomName')) $('rtCustomName').value = '';
  if ($('rtCustomWeightBtn')) {
    $('rtCustomWeightBtn').dataset.weighted = '0';
    $('rtCustomWeightBtn').textContent = '맨몸';
    $('rtCustomWeightBtn').classList.remove('is-weighted');
  }
  if ($('rtCustomPart')) $('rtCustomPart').value = rtCustomState.part;
  showNotice('', false, $('rtNotice'));
  renderRoutineModal();
  $('routineDialog').showModal();
}

async function submitCustomModalExercise() {
  const input = $('rtCustomName');
  if (!input) return;
  await addCustomNamesToRoutineDraft(input.value, rtCustomState, {
    onDone: ({ pickedNames }) => {
      input.value = '';
      if ($('rtCustomWeightBtn')) {
        $('rtCustomWeightBtn').dataset.weighted = '0';
        $('rtCustomWeightBtn').textContent = '맨몸';
        $('rtCustomWeightBtn').classList.remove('is-weighted');
      }
      renderRoutineModal();
      if (pickedNames.length) showNotice(`'${pickedNames.join(', ')}' 순서에 추가했어요.`, false, $('rtNotice'));
      input.focus();
    },
    onError: (msg) => {
      showNotice(msg, true, $('rtNotice'));
      input.focus();
    },
  });
}

$('rtCustomName')?.addEventListener('input', (e) => {
  syncCustomDefaultsFromInput(e.target.value, rtCustomState, 'rtCustomWeightBtn', 'rtCustomPart');
});
$('rtCustomPart')?.addEventListener('change', (e) => {
  rtCustomState.part = e.target.value;
  rtCustomState.manualPart = true;
});
$('rtCustomName')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.keyCode === 13) {
    e.preventDefault();
    e.stopPropagation();
    submitCustomModalExercise();
  }
});
$('rtCustomWeightBtn')?.addEventListener('click', () => {
  rtCustomState.weighted = !rtCustomState.weighted;
  rtCustomState.manualWeight = true;
  const btn = $('rtCustomWeightBtn');
  btn.dataset.weighted = rtCustomState.weighted ? '1' : '0';
  btn.textContent = rtCustomState.weighted ? '중량' : '맨몸';
  btn.classList.toggle('is-weighted', rtCustomState.weighted);
});
$('rtCustomAddBtn')?.addEventListener('click', submitCustomModalExercise);

$('routineOpenBtn')?.addEventListener('click', openRoutineModal);
$('closeRoutine')?.addEventListener('click', () => $('routineDialog').close());
$('cancelRoutine')?.addEventListener('click', () => $('routineDialog').close());

$('rtPartFilter')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-rt-part]');
  if (!btn) return;
  routineDraftPart = btn.dataset.rtPart || 'ALL';
  renderRoutineModal();
});

$('rtPoolGrid')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-rt-toggle]');
  if (!btn) return;
  const exId = btn.dataset.rtToggle;
  const idx = routineDraftIds.indexOf(exId);
  if (idx >= 0) routineDraftIds.splice(idx, 1);
  else routineDraftIds.push(exId);
  showNotice('', false, $('rtNotice'));
  renderRoutineModal();
});

$('rtSelectedList')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-rt-act]');
  if (!btn || btn.disabled) return;
  const idx = Number(btn.dataset.idx);
  const act = btn.dataset.rtAct;
  if (act === 'up' && idx > 0) {
    [routineDraftIds[idx - 1], routineDraftIds[idx]] = [routineDraftIds[idx], routineDraftIds[idx - 1]];
  } else if (act === 'down' && idx < routineDraftIds.length - 1) {
    [routineDraftIds[idx], routineDraftIds[idx + 1]] = [routineDraftIds[idx + 1], routineDraftIds[idx]];
  } else if (act === 'remove') {
    routineDraftIds.splice(idx, 1);
  }
  renderRoutineModal();
});

$('rtLoadLastBtn')?.addEventListener('click', () => {
  const last = getLastRoutinePresetIds();
  if (last.length) {
    routineDraftIds = [...last];
    showNotice('', false, $('rtNotice'));
    renderRoutineModal();
  }
});

$('rtClearDraftBtn')?.addEventListener('click', () => {
  routineDraftIds = [];
  renderRoutineModal();
});

$('rtDisableBtn')?.addEventListener('click', () => {
  clearTodayRoutine();
  lastAutoAdvanced = null;
  $('routineDialog').close();
  render();
  showNotice('오늘 운동 순서 설정을 해제했어요.');
});

function applyRoutineModalOrder() {
  if (!routineDraftIds.length) {
    showNotice('오늘 할 운동을 1개 이상 선택해 주세요.', true, $('rtNotice'));
    return;
  }
  const savedIds = saveTodayRoutineIds(routineDraftIds);
  const firstTodo = savedIds.find((eid) => !isExerciseDoneToday(eid)) || savedIds[0];
  $('routineDialog').close();
  switchToExerciseId(firstTodo, { scroll: true });
  const firstEx = getExercises().find((ex) => ex.id === firstTodo);
  showNotice(`오늘 운동 순서(${savedIds.length}종목)를 적용했어요! '${firstEx?.name || ''}'부터 시작해 보세요.`);
}

$('rtSaveBtn')?.addEventListener('click', applyRoutineModalOrder);
$('routineForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (document.activeElement?.id === 'rtCustomName') return;
  applyRoutineModalOrder();
});

/* ---------- 실시간 채팅 ---------- */
function renderChat(list = liveBoard.getChat()) {
  const box = $('chatList');
  if (!box) return;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  box.innerHTML = list.length
    ? list
        .map((m) => {
          const mine = m.player_id === myPlayerId;
          const t = new Date(m.created_at);
          const hm = Number.isFinite(t.getTime()) ? `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}` : '';
          return `<div class="chat-msg${mine ? ' is-me' : ''}">${mine ? '' : `<span class="chat-name">${escHtml(m.nickname)}</span>`}<div class="chat-bubble">${escHtml(m.body)}</div><span class="chat-time">${hm}</span></div>`;
        })
        .join('')
    : '<p class="empty">아직 메시지가 없어요. 같이 운동하는 사람들에게 첫 인사를 건네 보세요 👋</p>';
  if (nearBottom || list.at(-1)?.player_id === myPlayerId) box.scrollTop = box.scrollHeight;
  $('chatNote').textContent =
    liveBoard.getChatPersist() === 'ok' ? '최근 3일 메시지가 보여요. 욕설·성적 표현은 보낼 수 없어요.' : '최근 3시간 메시지가 보여요. 새로고침해도 남아 있어요. 욕설·성적 표현은 보낼 수 없어요.';
  // 실시간 탭을 안 보고 있을 때 새 메시지 수
  const others = list.filter((m) => m.player_id !== myPlayerId).length;
  const onCommunity = !$('communitySection').hidden;
  if (onCommunity) renderChat.seen = others;
  const unread = Math.max(0, others - (renderChat.seen || 0));
  const badge = $('chatUnread');
  if (badge) {
    badge.hidden = !unread;
    badge.textContent = unread > 9 ? '9+' : String(unread);
  }
}
liveBoard.onChat((list) => renderChat(list));
$('chatForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('chatInput');
  const now = Date.now();
  if (now - (renderChat.lastSent || 0) < 1500) return showNotice('조금 천천히 보내 주세요.', true, $('chatNotice'));
  const err = await liveBoard.sendChat({ player_id: myPlayerId, nickname: myNickname }, input.value);
  if (err) return showNotice(err, true, $('chatNotice'));
  renderChat.lastSent = now;
  showNotice('', false, $('chatNotice'));
  input.value = '';
});
liveBoard.loadChatHistory();
renderChat();

// Live 1s Clock & Realtime Presence Init
liveBoard.onLiveBoardUpdate(() => renderCommunity());
setInterval(tickLiveClocksOnly, 1000);
setInterval(() => {
  if (!document.hidden && getTimerRun().running) {
    flushTimerRecord(false);
    liveBoard.syncWorkoutTimeScore({
      player_id: myPlayerId,
      nickname: myNickname,
      total_seconds: getTotalWorkoutSeconds(),
      today_seconds: getTodayWorkoutSeconds(),
      last_exercise: currentExercise()?.name || '',
      working_out: true,
    });
  }
  if (!document.hidden) liveBoard.fetchLeaderboard();
}, 25000);

if (cloud.name) refresh();
else {
  render();
  status(cloud.loginMessage || '이 기기에 저장 중 · 로그인하면 다른 기기에서도 기록을 볼 수 있어요.');
}

liveBoard.startPresence(buildPresenceMeta());
liveBoard.fetchLeaderboard({ force: true });
