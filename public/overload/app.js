import * as cloud from './account.js';
import * as liveBoard from './live-board.js';

const PRESET_PARTS = ['등', '가슴', '어깨', '하체', '팔', '코어', '전신'];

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
let viewMode = localStorage.getItem(prefix + 'view') === 'overview' ? 'overview' : 'exercise';
let activePart = localStorage.getItem(prefix + 'part') || 'ALL';
let ovMetric = 'growth'; // 'growth' | 'reps' | 'bars'
const ovHiddenIds = new Set();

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
  if (stored?.items?.length) {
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

const settings = (exerciseId = id) => {
  const ex = getExercises().find((item) => item.id === exerciseId) || { base: 8, weighted: false };
  return read(key('config', exerciseId)) || { base: ex.base, count: 3, startKg: ex.weighted ? 2.5 : 0, stepKg: 2.5 };
};

function showNotice(text, isError = false, targetEl = $('notice')) {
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
    working_out: Boolean(run.running && run.date === d),
    started_at: run.running && run.date === d ? run.startedAt : null,
    accumulated_today: todayAccumulated,
    accumulated_total: pastTotal + todayAccumulated,
    updated_at: new Date().toISOString(),
  };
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
  renderTimerControls();
  for (const el of document.querySelectorAll('[data-live-clock="1"]')) {
    const base = Number(el.dataset.base || 0);
    const started = el.dataset.started ? Number(el.dataset.started) : null;
    const running = el.dataset.running === '1';
    const cur = running && started ? base + Math.max(0, Math.floor((Date.now() - started) / 1000)) : base;
    el.textContent = el.dataset.format === 'human' ? formatHumanDuration(cur) : formatClock(cur);
  }
}

function renderCommunity() {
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

  if (!activeCount) {
    $('liveUsersList').innerHTML = `
      <div class="empty">아직 운동 타이머를 켠 사람이 없어요. <strong>운동 시작</strong>을 누르면 실시간 목록에 표시돼요!</div>
    `;
  } else {
    $('liveUsersList').innerHTML = activeWorkouts
      .slice(0, 8)
      .map((u) => {
        const isMe = u.player_id === myPlayerId;
        const sec = computeLiveUserSeconds(u, 'accumulated_today');
        return `
          <div class="live-user-row${isMe ? ' is-me' : ''}">
            <div class="live-user-left">
              <span class="live-user-dot"></span>
              <span class="live-user-name">${escHtml(u.nickname)}${isMe ? ' (나)' : ''}</span>
              <span class="live-user-ex">${escHtml(u.exercise || '운동 중')}</span>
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

function recommend(config, history, weighted = isWeighted()) {
  const last = history.at(-1);
  const initial = Array(config.count).fill(config.base);
  if (!last) {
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
    return { reps, kg, reason: '지난 운동은 마지막 세트가 빠듯했어요. 이번에도 같은 목표를 유지해요.' };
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

function renderSetRows(container, goals, actualReps) {
  container.innerHTML = goals
    .map((goalCount, i) => {
      const val = actualReps?.[i] ?? '';
      const met = val !== '' && Number(val) >= goalCount;
      return `
        <div class="set-row${met ? ' is-met' : ''}">
          <div class="set-meta">
            <span class="set-num">${i + 1}세트</span>
            <span class="set-goal-chip">목표 ${goalCount}회</span>
          </div>
          <div class="stepper">
            <button type="button" class="step-btn" data-step="-1" aria-label="${i + 1}세트 1회 빼기">−</button>
            <input aria-label="${i + 1}세트 실제 반복 수" type="number" min="0" max="999" required inputmode="numeric" placeholder="0" value="${val}">
            <span class="unit">회</span>
            <button type="button" class="step-btn" data-step="1" aria-label="${i + 1}세트 1회 더하기">＋</button>
          </div>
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
      <span class="load-label">실제 사용 중량</span>
      <div class="stepper">
        <button type="button" class="step-btn" data-step="-0.25" aria-label="중량 0.25kg 줄이기">−</button>
        <input id="${inputId}" required type="number" min="0" max="300" step="0.25" inputmode="decimal" value="${value ?? 0}">
        <span class="unit">kg</span>
        <button type="button" class="step-btn" data-step="0.25" aria-label="중량 0.25kg 늘리기">＋</button>
      </div>
    </div>
  `;
}

function updateSessionVolume() {
  const inputs = [...document.querySelectorAll('#sets input')];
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
    <p class="kpi-sub">${last.reps.length}세트 · ${weighted ? last.kg + ' kg' : '맨몸'}에서의 총 반복 수</p>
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
                <p class="history-sub">${weighted ? '+' + r.kg + ' kg' : '맨몸'} · ${r.reps.length}세트</p>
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

function sessionStrengthScore(rec, weighted) {
  const reps = total(rec?.reps || []);
  const kg = weighted ? Number(rec?.kg) || 0 : 0;
  return reps * (1 + kg * 0.05);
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
    .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === pts.length - 1 ? 3 : 2}" fill="${i === pts.length - 1 ? color : '#ffffff'}" stroke="${color}" stroke-width="1.6"/>`)
    .join('');
  return `
    <svg class="ov-spark-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      ${pts.length > 1 ? `<polyline fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${line}"/>` : ''}
      ${dots}
    </svg>
  `;
}

function renderOverview() {
  const root = $('overviewSection');
  if (!root) return;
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
    const last = logs.at(-1) || null;
    const baseScore = first ? Math.max(1, sessionStrengthScore(first, weighted)) : 1;
    const lastScore = last ? sessionStrengthScore(last, weighted) : 0;
    const growthPct = logs.length >= 2 ? Math.round(((lastScore - baseScore) / baseScore) * 100) : logs.length === 1 ? 0 : null;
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
      doneToday,
      totalReps,
      nextGoal,
      points: logs.map((r) => {
        const sc = sessionStrengthScore(r, weighted);
        const pct = Math.round((sc / baseScore) * 100);
        return {
          date: r.date,
          reps: total(r.reps),
          kg: weighted ? Number(r.kg) || 0 : 0,
          pct,
        };
      }),
    };
  });

  const doneCount = series.filter((s) => s.doneToday).length;
  const totalSessions = series.reduce((s, item) => s + item.logs.length, 0);
  const totalRepsAll = series.reduce((s, item) => s + item.totalReps, 0);
  const topGainer = [...series]
    .filter((s) => s.growthPct !== null)
    .sort((a, b) => b.growthPct - a.growthPct)[0];

  const activeSeries = series.filter((s) => !ovHiddenIds.has(s.ex.id) && s.points.length > 0);
  const dateSet = new Set();
  for (const s of activeSeries) {
    for (const p of s.points) dateSet.add(p.date);
  }
  const allDates = [...dateSet].sort().slice(-14);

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
                : `${s.growthPct > 0 ? '+' : ''}${s.growthPct}%`;
            return `
              <div class="ov-cbar-row">
                <div class="ov-cbar-meta">
                  <span class="ov-dot" style="background:${s.color}"></span>
                  <strong>${escHtml(s.ex.name)}</strong>
                  <span class="ov-badge">${s.weighted && s.last ? '+' + s.last.kg + 'kg' : s.weighted ? '중량' : '맨몸'}</span>
                  <span class="ov-delta ${s.growthPct > 0 ? 'is-up' : ''}">${pctBadge}</span>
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
  } else if (!activeSeries.length || !allDates.length) {
    chartHtml = '<p class="empty ov-empty">표시할 운동을 범례에서 하나 이상 선택해 주세요.</p>';
  } else {
    const isGrowth = ovMetric === 'growth';
    const rawValues = [];
    for (const s of activeSeries) {
      for (const p of s.points) {
        if (allDates.includes(p.date)) rawValues.push(isGrowth ? p.pct : p.reps);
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

    const xForDate = (d) => {
      if (allDates.length === 1) return padL + plotW / 2;
      const idx = allDates.indexOf(d);
      return padL + (idx / (allDates.length - 1)) * plotW;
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

    const labelStep = Math.max(1, Math.ceil(allDates.length / 6));
    const xTicks = allDates
      .map((d, idx) => {
        if (idx !== 0 && idx !== allDates.length - 1 && idx % labelStep !== 0) return '';
        const x = Math.round(xForDate(d) * 10) / 10;
        return `<text x="${x}" y="${H - 10}" text-anchor="middle" fill="#8b95a1" font-size="11" font-weight="600">${d.slice(5).replace('-', '/')}</text>`;
      })
      .join('');

    const polylines = activeSeries
      .map((s) => {
        const pts = s.points
          .filter((p) => allDates.includes(p.date))
          .map((p) => {
            const v = isGrowth ? p.pct : p.reps;
            return {
              x: Math.round(xForDate(p.date) * 10) / 10,
              y: Math.round(yForVal(v) * 10) / 10,
              p,
            };
          });
        if (!pts.length) return '';
        const poly = pts.map((pt) => `${pt.x},${pt.y}`).join(' ');
        const circles = pts
          .map((pt, idx) => {
            const isLast = idx === pts.length - 1;
            const tip = `${s.ex.name} (${pt.p.date}): ${pt.p.reps}회${pt.p.kg ? ' +' + pt.p.kg + 'kg' : ''} · 기준 대비 ${pt.p.pct}%`;
            return `<circle cx="${pt.x}" cy="${pt.y}" r="${isLast ? 4.5 : 3.2}" fill="${isLast ? s.color : '#ffffff'}" stroke="${s.color}" stroke-width="2"><title>${escHtml(tip)}</title></circle>`;
          })
          .join('');
        return `
          ${pts.length > 1 ? `<polyline fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="${poly}"/>` : ''}
          ${circles}
        `;
      })
      .join('');

    chartHtml = `
      <div class="ov-svg-wrap">
        <svg class="ov-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="전체 운동 비교 추이 차트">
          ${gridLines}
          ${xTicks}
          ${polylines}
        </svg>
      </div>
      <p class="ov-chart-note">${isGrowth ? '각 종목의 첫 기록(100%) 대비 점진적 과부하(반복 수 + 중량 가중치) 성장률을 한눈에 비교해요.' : '세션별 총 반복 수를 같은 날짜 축 위에서 비교해요. 점에 마우스를 올리면 상세 기록을 볼 수 있어요.'}</p>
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
      <div class="card ov-kpi-card">
        <span class="ov-kpi-label">최고 성장 종목</span>
        <strong class="ov-kpi-val">${topGainer ? escHtml(topGainer.ex.name) : '집계 중'}</strong>
        <span class="ov-kpi-sub">${topGainer ? `첫 기록 대비 ${topGainer.growthPct >= 0 ? '+' : ''}${topGainer.growthPct}%` : '2회 이상 기록 시 계산'}</span>
      </div>
    </div>

    <section class="card ov-chart-card">
      <div class="section-head">
        <div>
          <p class="kicker">COMPARISON</p>
          <h2>전체 운동 비교 그래프</h2>
        </div>
        <div class="rank-mode-tabs ov-metric-tabs" role="group" aria-label="비교 기준 선택">
          <button type="button" class="rank-mode-btn ov-metric-btn" data-metric="growth" aria-pressed="${ovMetric === 'growth'}">성장률 %</button>
          <button type="button" class="rank-mode-btn ov-metric-btn" data-metric="reps" aria-pressed="${ovMetric === 'reps'}">총 반복 수</button>
          <button type="button" class="rank-mode-btn ov-metric-btn" data-metric="bars" aria-pressed="${ovMetric === 'bars'}">목표 대비</button>
        </div>
      </div>

      ${ovMetric !== 'bars' && totalSessions > 0 ? `
        <div class="ov-legend" role="group" aria-label="종목 필터">
          ${series
            .map((s) => {
              const hasData = s.points.length > 0;
              const active = !ovHiddenIds.has(s.ex.id) && hasData;
              return `
                <button type="button" class="ov-legend-pill${active ? ' is-on' : ''}" data-ov-toggle="${escHtml(s.ex.id)}" ${hasData ? '' : 'disabled title="기록 없음"'}>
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

    <section class="ov-grid-wrap">
      <div class="ov-grid-head">
        <h2>${activePart === 'ALL' ? '부위별 묶음 · 종목별 성장 및 다음 목표' : `${escHtml(activePart)} 부위 종목 (${series.length})`}</h2>
        <span class="section-sub">카드를 누르면 해당 운동 기록 화면으로 바로 이동해요</span>
      </div>
      ${renderOverviewGroupedCards(series)}
    </section>
  `;

  for (const btn of root.querySelectorAll('.ov-metric-btn')) {
    btn.onclick = () => {
      ovMetric = btn.dataset.metric;
      renderOverview();
    };
  }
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
  const pctText = s.growthPct === null ? '대기 중' : `${s.growthPct > 0 ? '+' : ''}${s.growthPct}%`;
  const nextSummary = (s.weighted ? `+${s.nextGoal.kg}kg · ` : '') + s.nextGoal.reps.join('·') + '회';
  return `
    <button type="button" class="card ov-ex-card" data-jump-ex="${escHtml(s.ex.id)}">
      <div class="ov-ex-top">
        <div class="ov-ex-title">
          <span class="ov-dot" style="background:${s.color}"></span>
          <strong>${escHtml(s.ex.name)}</strong>
          <span class="ov-badge">${escHtml(s.ex.part)}</span>
        </div>
        <div class="ov-ex-tags">
          ${s.doneToday ? '<span class="history-pill is-today">오늘 완료</span>' : ''}
          <span class="ov-delta ${s.growthPct > 0 ? 'is-up' : ''}">${pctText}</span>
        </div>
      </div>
      <div class="ov-ex-mid">
        <div class="ov-ex-stats">
          <div><span>첫 기록</span><b>${firstText}</b></div>
          <div><span>최근 기록</span><b>${lastText}</b></div>
          <div><span>누적 세션</span><b>${s.logs.length}회</b></div>
        </div>
        ${buildSparklineSvg(s.logs, s.weighted, s.color)}
      </div>
      <div class="ov-ex-next">
        <span>다음 과부하 목표</span>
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

  const ovBtn = document.createElement('button');
  ovBtn.type = 'button';
  ovBtn.id = 'overviewTabBtn';
  ovBtn.className = 'exercise-tab is-overview';
  ovBtn.setAttribute('aria-pressed', String(viewMode === 'overview'));
  ovBtn.innerHTML =
    '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1.5" y="9" width="3" height="5.5" rx="1" fill="currentColor"/><rect x="6.5" y="5" width="3" height="9.5" rx="1" fill="currentColor"/><rect x="11.5" y="2" width="3" height="12.5" rx="1" fill="currentColor"/></svg>' +
    '<span>내 전체 운동 기록</span>';
  ovBtn.onclick = () => {
    viewMode = 'overview';
    localStorage.setItem(prefix + 'view', 'overview');
    render();
  };
  nav.append(ovBtn);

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
  rollTimerIfNewDay();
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
    }) + (viewMode === 'overview' ? ' · OVERVIEW' : ' · TODAY');
  $('pageTitle').textContent = viewMode === 'overview' ? '내 전체 운동 기록' : '오늘의 트레이닝';
  $('todayBadge').hidden = viewMode === 'overview' || !saved;
  $('exerciseLayout').hidden = viewMode === 'overview';
  $('overviewSection').hidden = viewMode !== 'overview';
  $('heroPartBadge').textContent = ex.part;
  $('exercise').textContent = ex.name;
  $('deleteExHeroBtn').hidden = getExercises().length <= 1;
  $('goal').textContent = (weighted ? '+' + target.kg + ' kg · ' : '') + target.reps.join(' · ') + '회';
  $('goalTotal').textContent = `목표 총 ${total(target.reps)}회`;
  $('reason').textContent = target.reason;

  if (saved) {
    const next = recommend(settings(), logs.filter((r) => r.date <= today));
    $('reason').textContent =
      '다음 운동 목표 · ' + (weighted ? '+' + next.kg + ' kg · ' : '') + next.reps.join(' · ') + '회. ' + next.reason;
  }

  const actual = draft || saved;
  renderWeightControl($('load'), 'kg', actual?.kg ?? target.kg);
  renderSetRows($('sets'), target.reps, actual?.reps);
  updateSessionVolume();

  $('addSet').disabled = target.reps.length >= 100;
  $('removeSet').disabled = target.reps.length <= 1;
  syncEffortUI('effort', 'effortChoices', actual?.effort || '');
  $('save').textContent = saved ? '오늘 기록 수정' : '오늘 기록 저장';
  $('deleteToday').hidden = !saved;
  showNotice('');
  renderPartTabs();
  renderExerciseTabs();
  renderTimerControls();
  if (viewMode === 'overview') renderOverview();
  else drawProgress(logs);
  renderCommunity();
}

function values() {
  return {
    base: displayedBase,
    goals: [...target.reps],
    reps: [...document.querySelectorAll('#sets input')].map((el) => el.value),
    kg: $('kg')?.value ?? 0,
    effort: $('effort').value,
  };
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
    effort: record.effort,
    originalRecord: structuredClone(record),
  };
  $('editLogMeta').textContent = `${record.date} · ${ex.name}`;
  renderWeightControl($('editLogLoad'), 'editKg', editingLog.kg);
  renderSetRows($('editLogSets'), editingLog.goal, editingLog.reps);
  $('editAddSet').disabled = editingLog.goal.length >= 100;
  $('editRemoveSet').disabled = editingLog.goal.length <= 1;
  syncEffortUI('editEffort', 'editEffortChoices', editingLog.effort);
  showNotice('', false, $('editLogNotice'));
  $('editLogDialog').showModal();
}

function captureEditModalState() {
  if (!editingLog) return;
  editingLog.reps = [...document.querySelectorAll('#editLogSets input')].map((el) => el.value);
  if ($('editKg')) editingLog.kg = $('editKg').value;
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
  $('deleteExercise').hidden = list.length <= 1;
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

function openAddExerciseModal() {
  clearDeleteConfirmations();
  $('newExName').value = '';
  setupPartPicker('newExPart', 'newPartChips', activePart !== 'ALL' ? activePart : '등');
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
  syncPresenceAndBoard({ forceScore: true });
  renderCommunity();
};

$('timerFinish').onclick = async () => {
  today = day();
  rollTimerIfNewDay();
  const finalSec = getTodayWorkoutSeconds();
  saveTimerRun({ running: false, finished: true, date: today, startedAt: null, baseSeconds: finalSec });
  await flushTimerRecord(true);
  renderTimerControls();
  syncPresenceAndBoard({ forceScore: true });
  renderCommunity();
  showNotice(`오늘 운동을 마쳤어요! (${formatHumanDuration(finalSec)} 기록됨)`);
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
  [...document.querySelectorAll('#editLogSets input')].forEach((el, idx) => {
    const row = el.closest('.set-row');
    row.classList.toggle('is-met', el.value !== '' && Number(el.value) >= editingLog.goal[idx]);
  });
});
attachStepperBehavior($('editLogLoad'), captureEditModalState);

$('session').oninput = () => {
  updateSessionVolume();
  write(key('draft.' + today), values());
};

$('fillGoal').onclick = () => {
  const inputs = [...document.querySelectorAll('#sets input')];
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
    draft.reps.push('');
  }
  if (!add && draft.goals.length > 1) {
    draft.goals.pop();
    draft.reps.pop();
  }
  if (write(key('draft.' + today), draft)) {
    render();
    document.querySelector('#sets .set-row:last-child input')?.focus();
  }
}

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
  const payload = {
    date,
    reps,
    kg: isWeighted() ? Number(result.kg) : 0,
    effort: result.effort,
    goal: [...target.reps],
    targetKg: isWeighted() ? target.kg : 0,
  };
  if (!(await persist(key('log.' + date), payload, displayedBase))) return;
  removeDraft(key('draft.' + date));
  await flushTimerRecord(true);
  render();
  syncPresenceAndBoard({ forceScore: true });
  showNotice(date + ' 운동 기록을 저장했어요.');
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
  renderSetRows($('editLogSets'), editingLog.goal, editingLog.reps);
  $('editAddSet').disabled = editingLog.goal.length >= 100;
  $('editRemoveSet').disabled = editingLog.goal.length <= 1;
  document.querySelector('#editLogSets .set-row:last-child input')?.focus();
};

$('editRemoveSet').onclick = () => {
  if (!editingLog || editingLog.goal.length <= 1) return;
  captureEditModalState();
  editingLog.goal.pop();
  editingLog.reps.pop();
  renderSetRows($('editLogSets'), editingLog.goal, editingLog.reps);
  $('editAddSet').disabled = editingLog.goal.length >= 100;
  $('editRemoveSet').disabled = editingLog.goal.length <= 1;
};

$('editLogSets').oninput = () => {
  captureEditModalState();
  [...document.querySelectorAll('#editLogSets input')].forEach((el, idx) => {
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
    kg: isWeighted() ? Number(editingLog.kg) : 0,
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
  if (list.length <= 1) return false;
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
  if (id === ex.id) {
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
  const canDelete = list.length > 1;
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
  const list = getExercises();
  if (list.length <= 1) return;
  armTwoStepConfirm($('deleteExHeroBtn'), '삭제', '정말 삭제?', () => {
    deleteExerciseById(id);
  });
};

$('deleteExercise').onclick = () => {
  const list = getExercises();
  if (list.length <= 1) return;
  armTwoStepConfirm($('deleteExercise'), '운동 삭제', '기록도 삭제됨 · 확인', async () => {
    if (await deleteExerciseById(id)) {
      $('config').close();
    }
  });
};

// Add Custom Exercise Modal
$('addExerciseDialog').oncancel = clearDeleteConfirmations;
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
  return null;
}

function guessBodyPart(name) {
  const s = normalizeExKey(name);
  if (/(벤치|푸쉬|푸시|체스트|딥스|플라이|인클라인|디클라인|팔굽|chest|bench|press)/.test(s) && !/(숄더|밀리|오버헤드|레그|shoulder|leg)/.test(s)) {
    return '가슴';
  }
  if (/(풀업|턱걸이|로우|랫풀|데드|친업|티바|백익스|pullup|chinup|row|deadlift|lat)/.test(s)) {
    return '등';
  }
  if (/(스쿼트|런지|레그|카프|햄스트링|힙|불가리안|스티프|squat|lunge|leg|calf)/.test(s)) {
    return '하체';
  }
  if (/(밀리터리|밀프|오버헤드|숄더|레터럴|사레레|후면|페이스풀|어깨|shoulder|ohp|lateral)/.test(s)) {
    return '어깨';
  }
  if (/(컬|이두|삼두|트라이셉|바이셉|해머|프렌치|푸시다운|푸쉬다운|팔|curl|tricep|bicep)/.test(s)) {
    return '팔';
  }
  if (/(플랭크|크런치|레그레이즈|복근|코어|행잉|윗몸|ab|core|plank)/.test(s)) {
    return '코어';
  }
  return '전신';
}

function parseSetsAndReps(payloadText) {
  let s = payloadText.trim();
  if (!s) return [];

  // Strip labeled set prefixes like "1세트 8 2세트 7" or "1set: 10"
  s = s.replace(/\d+\s*(?:세트|셋|set)\s*[:\-]?\s*(?=\d)/gi, ' ');

  // Expand explicit reps x sets: "8회 x 3세트", "12회 3세트", "12개 3셋", "10 x 4set"
  s = s.replace(/(\d+)\s*(?:회|개|reps?)\s*[x×*]?\s*(\d+)\s*(?:세트|셋|sets?)/gi, (_, r, sets) => {
    const repVal = Math.max(1, Math.min(999, Number(r)));
    const setCnt = Math.max(1, Math.min(30, Number(sets)));
    return Array(setCnt).fill(repVal).join(' ') + ' ';
  });
  s = s.replace(/(\d+)\s*[x×*]\s*(\d+)\s*(?:세트|셋|sets?)/gi, (_, r, sets) => {
    const repVal = Math.max(1, Math.min(999, Number(r)));
    const setCnt = Math.max(1, Math.min(30, Number(sets)));
    return Array(setCnt).fill(repVal).join(' ') + ' ';
  });

  // Expand explicit sets x reps: "3세트 12회", "4set x 10"
  s = s.replace(/(\d+)\s*(?:세트|셋|set|sets)\s*[x×*]?\s*(\d+)\s*(?:회|개|rep|reps)?/gi, (_, sets, r) => {
    const setCnt = Math.max(1, Math.min(30, Number(sets)));
    const repVal = Math.max(1, Math.min(999, Number(r)));
    return Array(setCnt).fill(repVal).join(' ') + ' ';
  });

  // Expand generic AxB: e.g. "8x3" -> [8,8,8], "3x12" -> [12,12,12]
  s = s.replace(/(\d+)\s*[x×*]\s*(\d+)/gi, (_, aStr, bStr) => {
    const a = Number(aStr);
    const b = Number(bStr);
    if (!a || !b) return ' ';
    let repVal = a;
    let setCnt = b;
    if (a <= 6 && b >= 7 && b <= 60) {
      setCnt = a;
      repVal = b;
    } else if (b > 20 && a <= 15) {
      setCnt = a;
      repVal = b;
    }
    setCnt = Math.min(30, setCnt);
    repVal = Math.min(999, repVal);
    return Array(setCnt).fill(repVal).join(' ') + ' ';
  });

  // Remove Korean unit suffixes
  s = s.replace(/(?:회|개|reps?|번)/gi, ' ');

  const nums = s
    .split(/[\s,·/|~\-]+/)
    .map((tok) => tok.trim())
    .filter((tok) => /^\d{1,3}$/.test(tok))
    .map((tok) => Math.max(0, Math.min(999, Number(tok))));

  return nums.filter((n) => n > 0).slice(0, 100);
}

function parseWorkoutMemo(rawText) {
  const existingList = getExercises();
  const lines = String(rawText || '').split(/\r?\n/);
  let currentDate = day();
  const rawEntries = [];
  const skipped = [];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!line) continue;

    // Strip common bullet prefixes
    line = line.replace(/^(?:[-*•✔✅▪▸]|\d+\.)\s+/, '').trim();
    if (!line) continue;

    // Try extracting date
    const { date: parsedDate, rest } = extractDateToken(line);
    if (parsedDate) {
      currentDate = parsedDate;
      line = rest;
      if (!line) continue; // Date-only header line
    }

    // Strip trailing comment after '#'
    line = line.replace(/#.*$/, '').trim();
    if (!line) continue;

    // Detect & remove effort keywords (default to 'hard' = 0–1 RIR when unwritten)
    let effort = 'hard';
    if (/(?:여유|가벼움|가벼|쉬움|할만|\broom\b|2\+?\s*(?:이상\s*)?(?:더\s*)?가능|rir\s*[2-9])/i.test(line)) {
      effort = 'room';
    }
    if (/(?:빠듯|빡셈|빡샘|힘듦|힘듬|겨우|실패|한계|무겁|무거움|0\s*[-~]\s*1|rir\s*[01]|\bhard\b)/i.test(line)) {
      effort = 'hard';
    }
    line = line
      .replace(/\(?\b(?:rir\s*[0-9]+|room|hard)\b\)?/gi, ' ')
      .replace(/\(?(?:여유(?:\s*2\+?)?|가벼움|쉬움|할만함|할만|빠듯(?:\s*0\s*[-~]\s*1)?|빡셈|빡샘|힘듦|힘듬|겨우|실패|한계|무겁|무거움|2\+?\s*(?:이상\s*)?(?:더\s*)?가능|0\s*[-~]\s*1\s*(?:회\s*)?(?:더\s*)?가능)\)?/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Detect weight token e.g. +10kg, 60kg, 12.5킬로, 5k
    let kg = 0;
    let hasWeightToken = false;
    const wMatch = /([+-]?\d+(?:\.\d+)?)\s*(?:kg|킬로그램|킬로|키로|k(?![a-z가-힣]))/i.exec(line);
    if (wMatch) {
      kg = Math.max(0, Math.min(300, Math.round(Number(wMatch[1]) * 100) / 100));
      hasWeightToken = kg > 0;
      line = (line.slice(0, wMatch.index) + ' ' + line.slice(wMatch.index + wMatch[0].length)).replace(/\s+/g, ' ').trim();
    }
    if (/(?:맨몸|자중|\bbw\b)/i.test(line)) {
      hasWeightToken = hasWeightToken || false;
      line = line.replace(/(?:맨몸|자중|\bbw\b)/gi, ' ').replace(/\s+/g, ' ').trim();
    }

    // Split exercise name from numeric rep/set payload (supports 세트/셋/set/sets/회/개/번/rep/reps + x/*)
    const splitMatch = /^(.+?)\s+((?:\d+\s*(?:세트|셋|sets?|회|개|번|reps?)?(?:[\s,·/|x×*~\-:]+|$))+)$/i.exec(line);
    if (!splitMatch) {
      skipped.push({ lineNo: i + 1, text: lines[i].trim() });
      continue;
    }

    const rawName = splitMatch[1].replace(/[:\-|]+$/, '').trim();
    const numericTail = splitMatch[2].trim();
    const reps = parseSetsAndReps(numericTail);

    if (!rawName || !reps.length || rawName.length > 30) {
      skipped.push({ lineNo: i + 1, text: lines[i].trim() });
      continue;
    }

    const matched = findMatchingExercise(rawName, existingList);
    const targetName = matched ? matched.name : rawName;
    const normKey = matched ? `id:${matched.id}` : `new:${normalizeExKey(rawName)}`;

    // Check if same day & exercise & weight already pushed -> merge sets smoothly!
    const existingSame = rawEntries.find((e) => e.date === currentDate && e.normKey === normKey && e.kg === kg);
    if (existingSame) {
      existingSame.reps = [...existingSame.reps, ...reps].slice(0, 100);
      existingSame.effort = effort;
    } else {
      rawEntries.push({
        id: 'row_' + rawEntries.length,
        checked: true,
        date: currentDate,
        normKey,
        rawName,
        matchedEx: matched,
        name: targetName,
        part: matched ? matched.part : guessBodyPart(rawName),
        weighted: matched ? Boolean(matched.weighted || hasWeightToken) : hasWeightToken,
        kg,
        reps,
        effort,
      });
    }
  }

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
                  <span>${row.weighted || row.kg > 0 ? `+${row.kg} kg` : '맨몸'} · ${row.reps.length}세트</span>
                  <b>${escHtml(repsText)}</b>
                </div>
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
  const d2 = offsetDateDays(todayIso, -2);
  $('memoInput').value = [
    `${d1}`,
    `턱걸이 5 5 4 4 여유`,
    `푸쉬업 10 10 10`,
    `벤치프레스 60kg 8x3 여유`,
    ``,
    `${d2}`,
    `중량 풀업 +10kg 5 5 5 여유`,
    `딥스 8 8 6 빠듯`,
    `스쿼트 15x3`,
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
    const recordObj = {
      date: row.date,
      kg: row.weighted || row.kg > 0 ? Math.max(0, Math.min(300, Number(row.kg))) : 0,
      targetKg: row.weighted || row.kg > 0 ? Math.max(0, Math.min(300, Number(row.kg))) : 0,
      effort: row.effort === 'hard' ? 'hard' : 'room',
      reps: cleanReps,
      goal: cleanGoal,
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
    $('importMemoDialog').close();
    if (activePart !== 'ALL') {
      activePart = 'ALL';
      localStorage.setItem(prefix + 'part', 'ALL');
    }
    if (importedIds.size === 1) {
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
