/* flow · Google 연동 (브라우저 OAuth 토큰 · 읽기 전용)
   Google Identity Services 토큰 클라이언트로 접근 토큰을 받고, Calendar / Gmail REST API를 직접 부른다.
   토큰은 메모리에만 두고(약 1시간 유효), 서버로 보내지 않는다. */

export const DEFAULT_QUERY =
  'newer_than:21d (subject:(締切 OR 期限 OR 〆切 OR 選考 OR 面接 OR 適性検査 OR 説明会 OR エントリー OR 마감 OR 제출 OR 면접 OR 과제 OR 신청) OR from:(mynavi.jp OR hrmos.co OR openwork.jp OR wantedly.com OR rikunabi.com OR onecareer.jp OR inu.ac.kr))';

const SCOPE_CAL = 'https://www.googleapis.com/auth/calendar.readonly';
const SCOPE_MAIL = 'https://www.googleapis.com/auth/gmail.readonly';

let token = null;
let tokenExp = 0;
let tokenClient = null;
let clientKey = '';
const listeners = new Set();

export const isConnected = () => Boolean(token && Date.now() < tokenExp);
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Google 로그인 스크립트를 불러오지 못했어요'));
    document.head.appendChild(s);
  });
}

export async function connect(clientId, { gmail = true, interactive = true } = {}) {
  if (isConnected()) return token;
  await loadGis();
  const scope = [SCOPE_CAL, gmail ? SCOPE_MAIL : null].filter(Boolean).join(' ');
  const key = `${clientId}|${scope}`;
  return new Promise((resolve, reject) => {
    const handle = (resp) => {
      if (resp.error) {
        reject(new Error(resp.error_description || resp.error));
        return;
      }
      token = resp.access_token;
      tokenExp = Date.now() + (Number(resp.expires_in) || 3600) * 1000 - 60000;
      emit();
      resolve(token);
    };
    if (!tokenClient || clientKey !== key) {
      tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope,
        callback: handle,
        error_callback: (err) => reject(new Error(err?.message || err?.type || '로그인 창이 닫혔어요')),
      });
      clientKey = key;
    } else {
      tokenClient.callback = handle;
    }
    tokenClient.requestAccessToken({ prompt: interactive ? '' : 'none' });
  });
}

export function disconnect() {
  if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token, () => {});
  token = null;
  tokenExp = 0;
  emit();
}

async function api(url) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 401) {
    token = null;
    emit();
    throw new Error('로그인이 만료됐어요. 다시 연결해 주세요');
  }
  if (!r.ok) {
    let msg = `${r.status}`;
    try {
      msg = (await r.json())?.error?.message || msg;
    } catch {
      /* 본문 없음 */
    }
    throw new Error(msg);
  }
  return r.json();
}

/* 기본 캘린더 일정 → {title, start, end, cat, gid} */
export async function fetchCalendar(fromMs, toMs) {
  const p = new URLSearchParams({
    timeMin: new Date(fromMs).toISOString(),
    timeMax: new Date(toMs).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '2500',
  });
  const data = await api(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${p}`);
  return (data.items || [])
    .filter((ev) => ev.status !== 'cancelled')
    .map((ev) => {
      const allDay = Boolean(ev.start?.date);
      const s = allDay ? localDate(ev.start.date) : Date.parse(ev.start?.dateTime);
      const e = allDay ? localDate(ev.end.date) : Date.parse(ev.end?.dateTime);
      return { gid: ev.id, title: ev.summary || '(제목 없음)', start: s, end: e > s ? e : s + 3600000, cat: guessCat(ev.summary || ''), allDay };
    })
    .filter((ev) => Number.isFinite(ev.start));
}
const localDate = (d) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).getTime();
};
function guessCat(t) {
  if (/(面接|説明会|選考|ES|インターン|면접|설명회|채용)/.test(t)) return 'job';
  if (/(수업|강의|시험|고사|과제|발표|팀플|강의실)/.test(t)) return 'school';
  if (/(근로|알바|출근|근무)/.test(t)) return 'work';
  return 'personal';
}

/* Gmail 검색 → [{id, subject, body}] */
export async function fetchMails(query, max = 25) {
  const p = new URLSearchParams({ q: query, maxResults: String(max) });
  const list = await api(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${p}`);
  const out = [];
  for (const m of list.messages || []) {
    try {
      const msg = await api(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=full`);
      const headers = msg.payload?.headers || [];
      const subject = headers.find((h) => h.name.toLowerCase() === 'subject')?.value || '';
      out.push({ id: m.id, subject, body: bodyText(msg.payload).slice(0, 6000) });
    } catch {
      /* 한 통 실패는 건너뛴다 */
    }
  }
  return out;
}

function b64(data) {
  const s = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(s, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}
function bodyText(part) {
  if (!part) return '';
  const plain = findPart(part, 'text/plain');
  if (plain?.body?.data) return b64(plain.body.data);
  const html = findPart(part, 'text/html');
  if (html?.body?.data) {
    return b64(html.body.data)
      .replace(/<(br|\/p|\/div|\/tr|\/li)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/[ \t]+/g, ' ');
  }
  return part.body?.data ? b64(part.body.data) : '';
}
function findPart(part, mime) {
  if (part.mimeType === mime) return part;
  for (const p of part.parts || []) {
    const f = findPart(p, mime);
    if (f) return f;
  }
  return null;
}
