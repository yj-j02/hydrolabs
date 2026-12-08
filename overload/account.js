const sessionKey = 'overload.5apps.session';
const pendingKey = 'overload.5apps.login';
const returnUrl = location.origin + location.pathname;
const validName = (name) => typeof name === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(name);
const exerciseIdPattern = '(?:pull|push|dip|squat|weighted|ex_[a-z0-9_]{2,32})';
const exerciseIdExact = new RegExp('^' + exerciseIdPattern + '$');
const logKey = new RegExp('^' + exerciseIdPattern + '\\.log\\.(\\d{4}-\\d{2}-\\d{2})$');
const configKey = new RegExp('^' + exerciseIdPattern + '\\.config$');
const timerKey = /^timer\.(\d{4}-\d{2}-\d{2})$/;
const metaKey = 'meta.exercises';
const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const weight = (n) => Number.isFinite(n) && n >= 0 && n <= 300;

export function validRecord(key, r) {
  if (!r || typeof r !== 'object') return false;
  if (key === metaKey) {
    if (!Array.isArray(r.items) || r.items.length > 30) return false;
    const seen = new Set();
    return r.items.every((item) => {
      if (!item || typeof item !== 'object') return false;
      if (!exerciseIdExact.test(item.id) || seen.has(item.id)) return false;
      seen.add(item.id);
      return (
        typeof item.name === 'string' &&
        item.name.trim().length >= 1 &&
        item.name.trim().length <= 30 &&
        (item.part === undefined || (typeof item.part === 'string' && item.part.trim().length <= 16)) &&
        integer(item.base, 1, 100) &&
        typeof item.weighted === 'boolean'
      );
    });
  }
  if (configKey.test(key)) {
    return integer(r.base, 1, 100) && integer(r.count, 1, 100) && weight(r.startKg) && weight(r.stepKg) && r.stepKg > 0;
  }
  const timerMatch = timerKey.exec(key);
  if (timerMatch) {
    return r.date === timerMatch[1] && integer(r.seconds, 0, 86400);
  }
  const match = logKey.exec(key);
  return (
    !!match &&
    r.date === match[1] &&
    weight(r.kg) &&
    weight(r.targetKg) &&
    ['room', 'hard'].includes(r.effort) &&
    Array.isArray(r.reps) &&
    Array.isArray(r.goal) &&
    integer(r.reps.length, 1, 100) &&
    r.reps.length === r.goal.length &&
    r.reps.every((n) => integer(n, 0, 999)) &&
    (r.restSec === undefined || integer(r.restSec, 0, 7200)) &&
    (r.kgs === undefined || (Array.isArray(r.kgs) && r.kgs.length === r.reps.length && r.kgs.every((k) => weight(k)))) &&
    r.goal.every((n) => integer(n, 1, 100))
  );
}

export async function login(input) {
  const name = input.trim().toLowerCase().replace(/@5apps\.com$/, '');
  if (!validName(name)) throw Error('5apps 사용자 이름을 확인해 주세요.');
  const response = await fetch('https://5apps.com/.well-known/webfinger?resource=' + encodeURIComponent('acct:' + name + '@5apps.com'));
  if (!response.ok) throw Error('저장소를 찾을 수 없어요. 5apps Storage 가입 상태와 사용자 이름을 확인해 주세요.');
  const profile = await response.json();
  const link = profile.links.find((l) => l.href === 'https://storage.5apps.com/' + name);
  const endpoint = link?.properties?.['http://tools.ietf.org/rfc6749#section-4.2'];
  if (endpoint !== 'https://5apps.com/rs/oauth/' + name) throw Error('계정의 인증 주소를 확인할 수 없어요.');
  const state = crypto.randomUUID();
  sessionStorage.setItem(pendingKey, JSON.stringify({ name, state }));
  const params = new URLSearchParams({ response_type: 'token', client_id: location.origin, scope: 'overload:rw', redirect_uri: returnUrl, state });
  location.assign(endpoint + '?' + params);
}

const fragment = new URLSearchParams(location.hash.slice(1));
export let loginMessage = '';
if (fragment.has('access_token') || fragment.has('error')) {
  const pending = JSON.parse(sessionStorage.getItem(pendingKey) || 'null');
  history.replaceState(null, '', location.pathname + location.search);
  sessionStorage.removeItem(pendingKey);
  if (pending && validName(pending.name) && pending.state === fragment.get('state') && fragment.get('access_token')) {
    sessionStorage.setItem(sessionKey, JSON.stringify({ name: pending.name, token: fragment.get('access_token') }));
  } else loginMessage = '로그인을 완료하지 못했어요. 다시 연결해 주세요.';
}

const session = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
export const name = session?.name;

export function logout() {
  for (const key of Object.keys(sessionStorage)) if (key.startsWith('overload.draft.')) sessionStorage.removeItem(key);
  sessionStorage.removeItem(sessionKey);
  location.reload();
}

async function request(options = {}) {
  const response = await fetch('https://storage.5apps.com/' + name + '/overload/workouts.json', {
    ...options,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + session.token, ...options.headers },
  });
  if ([401, 403].includes(response.status)) throw Error('계정 연결이 만료됐어요. 로그아웃 후 다시 로그인해 주세요.');
  return response;
}

export async function download() {
  const response = await request();
  if (response.status === 404) return { records: {}, etag: null };
  if (!response.ok) throw Error('계정 기록을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
  const records = await response.json();
  const etag = response.headers.get('ETag');
  if (!etag || !records || Array.isArray(records) || typeof records !== 'object' || !Object.entries(records).every(([key, r]) => validRecord(key, r))) {
    throw Error('저장된 기록의 형식을 확인할 수 없어요.');
  }
  return { records, etag };
}

export async function mergeMany(updates, importOnly = false) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { records, etag } = await download();
    let count = 0;
    for (const { key, value: r, base } of updates) {
      const current = Object.hasOwn(records, key) ? records[key] : null;
      if (r === null) {
        if (importOnly || current === null) continue;
        if (JSON.stringify(current) !== JSON.stringify(base ?? null)) {
          const error = Error('다른 기기에서 이 기록을 수정했어요. 최신 기록을 확인한 뒤 다시 시도해 주세요.');
          error.conflict = true;
          throw error;
        }
        delete records[key];
        count++;
        continue;
      }
      if (!validRecord(key, r)) throw Error('입력 값을 다시 확인해 주세요.');
      if (importOnly && Object.hasOwn(records, key)) continue;
      if (JSON.stringify(current) === JSON.stringify(r)) continue;
      if (!importOnly && JSON.stringify(current) !== JSON.stringify(base ?? null)) {
        const error = Error('다른 기기에서 이 기록을 수정했어요. 최신 기록을 확인한 뒤 다시 저장해 주세요.');
        error.conflict = true;
        throw error;
      }
      records[key] = r;
      count++;
    }
    if (!count) return { records, count };
    const headers = { 'Content-Type': 'application/json', ...(etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }) };
    const response = await request({ method: 'PUT', headers, body: JSON.stringify(records) });
    if (response.ok) return { records, count };
    if (response.status !== 412) throw Error('계정에 저장하지 못했어요. 입력을 유지했으니 다시 시도해 주세요.');
  }
  throw Error('다른 기기에서 저장 중이에요. 잠시 뒤 다시 시도해 주세요.');
}

export async function merge(changes, base, importOnly = false) {
  const updates = Object.entries(changes).map(([key, value]) => ({ key, value, base }));
  return mergeMany(updates, importOnly);
}
