/* Supabase-backed live active-workout presence & workout-time leaderboard for Overload */
import { isBadName, safeName } from './name-filter.js';

const SUPABASE_URL = 'https://yjxududnzimqlgroqjpz.supabase.co';
const SUPABASE_KEY = 'sb_publishable_9p1RoYd6uc8JjepQ6HOanA_VjSRFSPh';
const TABLE_NAME = 'overload_leaderboard';
const CHANNEL_NAME = 'overload-workout-lobby';

let sbClient = null;
let sbInitPromise = null;
let presenceChannel = null;
let onlineUsers = [];
let cachedRows = [];
let lastFetchAt = 0;
let lastSyncHash = '';
let dbState = 'unknown'; // 'unknown' | 'ok' | 'missing_table' | 'error'
let sdkError = '';
const listeners = new Set();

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
  if (!sb) return;
  if (presenceChannel) {
    try {
      await presenceChannel.track(myMeta);
    } catch {}
    return;
  }

  presenceChannel = sb.channel(CHANNEL_NAME, {
    config: { presence: { key: myMeta.player_id || 'anon' } },
  });

  presenceChannel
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
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        try {
          await presenceChannel.track(myMeta);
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
