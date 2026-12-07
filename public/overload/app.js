import * as cloud from './account.js';
import * as liveBoard from './live-board.js';

const DEFAULT_EXERCISES = [
  { id: 'pull', name: '턱걸이', base: 4, weighted: false },
  { id: 'push', name: '푸쉬업', base: 8, weighted: false },
  { id: 'dip', name: '딥스', base: 5, weighted: false },
  { id: 'squat', name: '스쿼트', base: 12, weighted: false },
  { id: 'weighted', name: '중량 풀업', base: 4, weighted: true },
];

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

function getExercises() {
  const stored = read(META_KEY);
  if (stored?.items?.length) {
    return stored.items.map((item) => ({ ...item }));
  }
  return DEFAULT_EXERCISES.map((item) => ({ ...item }));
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

function recommend(config, history) {
  const weighted = isWeighted();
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

function renderExerciseTabs() {
  const list = getExercises();
  const nav = $('exercises');
  nav.replaceChildren();

  for (const ex of list) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'exercise-tab';
    btn.dataset.id = ex.id;
    btn.setAttribute('aria-pressed', String(ex.id === id));
    btn.textContent = ex.name;

    if (sessionsFor(ex.id).some((r) => r.date === today)) {
      const dot = document.createElement('span');
      dot.className = 'tab-dot';
      dot.title = '오늘 기록 완료';
      btn.append(dot);
    }

    btn.onclick = () => {
      id = ex.id;
      localStorage.setItem(prefix + 'selected', ex.id);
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
    }) + ' · TODAY';
  $('todayBadge').hidden = !saved;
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
  renderExerciseTabs();
  renderTimerControls();
  drawProgress(logs);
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

function openConfigModal(focusName = false) {
  clearDeleteConfirmations();
  const list = getExercises();
  const ex = currentExercise();
  const c = settings();
  $('exName').value = ex.name;
  syncWeightedTypeUI('configWeighted', 'configTypeChoices', 'weightConfig', Boolean(ex.weighted));
  for (const field of ['base', 'count', 'startKg', 'stepKg']) $(field).value = c[field];
  $('deleteExercise').hidden = list.length <= 1;
  showNotice('', false, $('configNotice'));
  $('config').showModal();
  if (focusName) {
    $('exName').focus();
    $('exName').select();
  }
}

function openAddExerciseModal() {
  clearDeleteConfirmations();
  $('newExName').value = '';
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

// Community Ranking Tabs & Nickname Modal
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
$('renameExBtn').onclick = () => openConfigModal(true);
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
  const weighted = $('configWeighted').value === '1';
  const baseCount = Number($('base').value);
  const setCount = Number($('count').value);
  const startKg = weighted ? Number($('startKg').value) : 0;
  const stepKg = weighted ? Number($('stepKg').value) : 2.5;

  const list = getExercises().map((item) =>
    item.id === id ? { ...item, name: trimmedName, base: baseCount, weighted } : item,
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
  $('manageExList').innerHTML = list
    .map((ex, idx) => {
      const cfg = settings(ex.id);
      const count = sessionsFor(ex.id).length;
      const modeLabel = ex.weighted ? '중량' : '맨몸';
      return `
        <div class="manage-item">
          <div class="manage-item-info">
            <div class="manage-item-title">${escHtml(ex.name)}</div>
            <div class="manage-item-sub">${modeLabel} · 기본 ${cfg.base}회×${cfg.count}세트 · 기록 ${count}건</div>
          </div>
          <div class="manage-item-actions">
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
  const weighted = $('newExWeighted').value === '1';
  const baseVal = Number($('newBase').value);
  const countVal = Number($('newCount').value);
  const startKg = weighted ? Number($('newStartKg').value) : 0;
  const stepKg = weighted ? Number($('newStepKg').value) : 2.5;

  const nextList = [...list, { id: newId, name: trimmedName, base: baseVal, weighted }];
  const ok = await persistMany([
    { fullKey: META_KEY, value: { items: nextList }, base: baseMeta },
    { fullKey: key('config', newId), value: { base: baseVal, count: countVal, startKg, stepKg }, base: null },
  ]);
  if (ok) {
    id = newId;
    localStorage.setItem(prefix + 'selected', newId);
    showAllHistory = false;
    $('addExerciseDialog').close();
    render();
    syncPresenceAndBoard();
    showNotice(`'${trimmedName}' 운동을 추가했어요.`);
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
