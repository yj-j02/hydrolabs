/* Supabase-backed live active-workout presence & workout-time leaderboard for Overload */
import { isBadName, safeName } from './name-filter.js';

const SUPABASE_URL = 'https://yjxududnzimqlgroqjpz.supabase.co';
const SUPABASE_KEY = 'sb_publishable_9p1RoYd6uc8JjepQ6HOanA_VjSRFSPh';
const TABLE_NAME = 'overload_leaderboard';
const CHANNEL_NAME = 'overload-workout-lobby';

let sbClient = null;
let sbInitPromise = null;
let presenceChannel = null;
let syncReplyT = null;
let rtStatus = 'connecting'; // 'connecting' | 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED' | 'no_sdk'
export const getRtStatus = () => rtStatus;
// 기록 테이블이 있으면 몇 초마다 새 메시지를 한 번 더 읽어 온다 (실시간 수신을 놓쳐도 보이게)
setInterval(() => {
  if (typeof document !== 'undefined' && !document.hidden && chatPersist === 'ok') loadChatHistory();
}, 6000);
let onlineUsers = [];
let cachedRows = [];
let lastFetchAt = 0;
let lastSyncHash = '';
let dbState = 'unknown'; // 'unknown' | 'ok' | 'missing_table' | 'error'
let sdkError = '';
const listeners = new Set();
/* ---- 채팅: 실시간(Realtime broadcast) + 테이블이 있으면 최근 기록도 저장 ---- */
const CHAT_TABLE = 'overload_chat';
// 새로고침해도 남도록 이 기기에 최근 메시지를 보관 (기록 테이블이 없어도 동작)
const CHAT_CACHE = 'overload.chat.cache';
const CHAT_KEEP_MS = 3 * 60 * 60 * 1000; // 3시간
let chatMsgs = (() => {
  try {
    const arr = JSON.parse(localStorage.getItem(CHAT_CACHE) || '[]');
    const cut = Date.now() - CHAT_KEEP_MS;
    return Array.isArray(arr) ? arr.filter((m) => m && m.id && typeof m.body === 'string' && Date.parse(m.created_at) > cut) : [];
  } catch {
    return [];
  }
})();
function saveChatCache() {
  try {
    const cut = Date.now() - CHAT_KEEP_MS;
    localStorage.setItem(CHAT_CACHE, JSON.stringify(chatMsgs.filter((m) => Date.parse(m.created_at) > cut).slice(-80)));
  } catch {}
}
let chatPersist = 'unknown'; // 'unknown' | 'ok' | 'missing'
const chatListeners = new Set();
function chatNotify() {
  for (const fn of chatListeners) {
    try {
      fn(getChat());
    } catch {}
  }
}
export function onChat(fn) {
  chatListeners.add(fn);
  return () => chatListeners.delete(fn);
}
export const getChatPersist = () => chatPersist;
export function getChat() {
  return chatMsgs.map((m) => ({ ...m, nickname: cleanDisplayName(m.nickname), body: isBadName(m.body) ? '(가려진 메시지)' : m.body }));
}
function pushChat(m) {
  if (!m || !m.id || chatMsgs.some((x) => x.id === m.id)) return;
  // 실시간으로 받은 것과 기록(테이블)에서 다시 읽은 같은 메시지는 하나로
  const t = Date.parse(m.created_at);
  if (chatMsgs.some((x) => x.player_id === m.player_id && x.body === m.body && Math.abs(Date.parse(x.created_at) - t) < 15000)) return;
  if (!(Date.parse(m.created_at) > Date.now() - CHAT_KEEP_MS)) return;
  chatMsgs = [...chatMsgs, m].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).slice(-80);
  saveChatCache();
  chatNotify();
}
export async function loadChatHistory() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${CHAT_TABLE}?select=id,player_id,nickname,body,created_at&order=created_at.desc&limit=50`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    });
    if (res.status === 404) {
      chatPersist = 'missing';
      chatNotify();
      return;
    }
    if (!res.ok) return;
    chatPersist = 'ok';
    const rows = await res.json();
    for (const r of rows.reverse()) pushChat({ ...r, id: String(r.id) });
    chatNotify();
  } catch {}
}
/** 메시지 보내기. 실패하면 이유 문자열, 성공하면 '' */
export async function sendChat(me, text) {
  const body = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!body) return '메시지를 입력해 주세요.';
  if (isBadName(body)) return '욕설·성적 표현은 보낼 수 없어요.';
  if (!presenceChannel) return '실시간 연결 중이에요. 잠시 후 다시 보내 주세요.';
  const msg = { id: `${me.player_id}-${Date.now()}`, player_id: me.player_id, nickname: me.nickname, body, created_at: new Date().toISOString() };
  pushChat(msg);
  try {
    await presenceChannel.send({ type: 'broadcast', event: 'chat', payload: msg });
  } catch {}
  if (chatPersist !== 'missing') {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${CHAT_TABLE}`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ player_id: msg.player_id, nickname: msg.nickname, body: msg.body }),
      });
      if (res.status === 404) chatPersist = 'missing';
      else if (res.ok) chatPersist = 'ok';
    } catch {}
  }
  return '';
}

const EXCLUDED_NAME_RE = /^(무명|익명|temp|dummy)$/i;
const EXCLUDED_CONTAINS_RE = /(테스터|테스트|tester|livetest|^test\d*$|^test[-_0-9]+|admin|관리자)/i;

export function isExcludedName(name = '') {
  const n = String(name || '').trim();
  return !n || EXCLUDED_NAME_RE.test(n) || EXCLUDED_CONTAINS_RE.test(n) || isBadName(n);
}

export function cleanDisplayName(name = '') {
  return safeName(String(name || '').trim(), '트레이너');
}

export const getDbState = () => dbState;
export const getSdkError = () => sdkError;

function notify() {
  for (const fn of listeners) {
    try {
      fn({ onlineUsers: getOnlineUsers(), rows: getLeaderboardRows(), dbState });
    } catch {}
  }
}

export function onLiveBoardUpdate(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getOnlineUsers() {
  return onlineUsers
    .filter((u) => !isExcludedName(u?.nickname))
    .map((u) => ({ ...u, nickname: cleanDisplayName(u.nickname) }));
}

export function getLeaderboardRows() {
  return cachedRows
    .filter((r) => !isExcludedName(r?.nickname))
    .map((r) => ({ ...r, nickname: cleanDisplayName(r.nickname) }));
}

async function getClient() {
  if (sbClient) return sbClient;
  if (sbInitPromise) return sbInitPromise;
  if (typeof window === 'undefined') return null;

  sbInitPromise = (async () => {
    try {
      const mod = await import('./vendor-supabase.js');
      sbClient = mod.createClient(SUPABASE_URL, SUPABASE_KEY, {
        realtime: { params: { eventsPerSecond: 4 } },
      });
      sdkError = '';
      return sbClient;
    } catch (err) {
      sdkError = String(err?.message || err);
      console.warn('[overload-live] Supabase SDK init failed:', sdkError);
      return null;
    }
  })();

  return sbInitPromise;
}

export async function startPresence(myMeta) {
  if (typeof window === 'undefined') return;
  const sb = await getClient();
  if (!sb) {
    rtStatus = 'no_sdk';
    notify();
    return;
  }
  if (presenceChannel) {
    try {
      await presenceChannel.track(myMeta);
    } catch {}
    return;
  }

  presenceChannel = sb.channel(CHANNEL_NAME, {
    config: { presence: { key: myMeta.player_id || 'anon' }, broadcast: { self: false } },
  });

  presenceChannel
    .on('broadcast', { event: 'chat' }, ({ payload }) => {
      if (payload && typeof payload.body === 'string') pushChat({ ...payload, body: payload.body.slice(0, 200) });
    })
    // 새로 들어온 사람이 '최근 메시지 주세요' 하면, 접속 중인 사람이 자기가 가진 최근 메시지를 보내 준다
    .on('broadcast', { event: 'chat_sync_req' }, () => {
      clearTimeout(syncReplyT);
      syncReplyT = setTimeout(() => {
        const recent = chatMsgs.filter((m) => Date.parse(m.created_at) > Date.now() - CHAT_KEEP_MS).slice(-40);
        if (recent.length) presenceChannel?.send({ type: 'broadcast', event: 'chat_sync', payload: { msgs: recent } }).catch(() => {});
      }, 300 + Math.random() * 1200);
    })
    .on('broadcast', { event: 'chat_sync' }, ({ payload }) => {
      for (const m of (payload?.msgs || []).slice(-40)) if (m && typeof m.body === 'string' && m.id) pushChat({ ...m, body: m.body.slice(0, 200) });
    })
    .on('presence', { event: 'sync' }, () => {
      const state = presenceChannel.presenceState();
      const list = [];
      for (const [key, metas] of Object.entries(state || {})) {
        if (Array.isArray(metas) && metas.length) {
          list.push({ key, ...metas[0] });
        }
      }
      onlineUsers = list;
      notify();
    })
    .subscribe(async (status, err) => {
      rtStatus = status;
      if (err) console.warn('[overload-live] realtime:', status, err?.message || err);
      notify();
      if (status === 'SUBSCRIBED') {
        try {
          await presenceChannel.track(myMeta);
        } catch {}
        try {
          await presenceChannel.send({ type: 'broadcast', event: 'chat_sync_req', payload: {} });
        } catch {}
      }
    });
}

export async function updatePresence(myMeta) {
  if (presenceChannel) {
    try {
      await presenceChannel.track(myMeta);
    } catch {}
  }
}

export async function fetchLeaderboard({ force = false } = {}) {
  if (typeof window === 'undefined') return cachedRows;
  if (!force && dbState === 'missing_table') return cachedRows;
  const now = Date.now();
  if (!force && cachedRows.length && now - lastFetchAt < 12000) return cachedRows;

  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/${TABLE_NAME}?select=player_id,nickname,total_seconds,today_seconds,last_exercise,working_out,updated_at&order=total_seconds.desc,today_seconds.desc&limit=50`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } },
    );
    if (res.status === 404) {
      dbState = 'missing_table';
      notify();
      return cachedRows;
    }
    if (res.ok) {
      dbState = 'ok';
      cachedRows = await res.json();
      lastFetchAt = now;
      notify();
      return cachedRows;
    }
    dbState = 'error';
    notify();
  } catch {
    dbState = 'error';
  }
  return cachedRows;
}

export async function syncWorkoutTimeScore(entry, { force = false } = {}) {
  if (typeof window === 'undefined' || !entry?.player_id) return false;
  if (isExcludedName(entry.nickname)) return false;
  if (dbState === 'missing_table') return false;

  const hash = JSON.stringify([
    entry.player_id,
    entry.nickname,
    entry.total_seconds,
    entry.today_seconds,
    entry.last_exercise,
    entry.working_out,
  ]);
  if (!force && hash === lastSyncHash) return true;
  lastSyncHash = hash;

  const payload = {
    player_id: entry.player_id,
    nickname: entry.nickname,
    total_seconds: Math.max(0, Math.round(entry.total_seconds || 0)),
    today_seconds: Math.max(0, Math.round(entry.today_seconds || 0)),
    last_exercise: entry.last_exercise || '',
    working_out: Boolean(entry.working_out),
    updated_at: new Date().toISOString(),
  };

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${TABLE_NAME}?on_conflict=player_id`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 404) {
      dbState = 'missing_table';
      notify();
      return false;
    }
    if (res.ok) {
      dbState = 'ok';
      return true;
    }
    dbState = 'error';
  } catch {
    dbState = 'error';
  }
  return false;
}
