/* flow · hydro labs — 마감·일정 통합 대시보드 (빌드 없는 ES 모듈) */
import { extractItems, pad2, toLocalIso } from './parse.js';
import * as G from './google.js';

const $ = (id) => document.getElementById(id);
const P = 'hydro.flow.v1.';
const HOUR = 3600000;
const DAY = 86400000;
const WD = ['일', '월', '화', '수', '목', '금', '토'];

/* ---------------- 카테고리 · 급한 정도 ---------------- */
const ICON = {
  school: '<path d="M3 5.5 10 2l7 3.5-7 3.5z"/><path d="M6 7.3V12c0 1.1 1.8 2 4 2s4-.9 4-2V7.3"/>',
  job: '<rect x="2.5" y="6" width="15" height="10" rx="2"/><path d="M7 6V4.5A1.5 1.5 0 0 1 8.5 3h3A1.5 1.5 0 0 1 13 4.5V6M2.5 10.5h15"/>',
  work: '<rect x="4" y="2.5" width="12" height="15" rx="2"/><circle cx="10" cy="8" r="2.2"/><path d="M6.8 14c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4"/>',
  personal: '<path d="M10 16.5s-6-3.6-6-8A3.4 3.4 0 0 1 10 6a3.4 3.4 0 0 1 6 2.5c0 4.4-6 8-6 8z"/>',
  project: '<path d="M12.5 3.5a3.5 3.5 0 0 0-3.3 4.6L3.5 13.8a1.5 1.5 0 0 0 2.1 2.1l5.7-5.7a3.5 3.5 0 0 0 4.6-3.3l-2.1 2.1-2.1-.5-.5-2.1z"/>',
  routine: '<path d="M4 10a6 6 0 0 1 10.3-4.2L16 7.5M16 3.5v4h-4M16 10a6 6 0 0 1-10.3 4.2L4 12.5M4 16.5v-4h4"/>',
};
const CATS = {
  school: { label: '학교' },
  job: { label: '취활' },
  work: { label: '근로' },
  personal: { label: '개인' },
  project: { label: '프로젝트' },
  routine: { label: '루틴' },
};
const catIcon = (cat, size = 14) =>
  `<svg class="ci" width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[cat] || ICON.personal}</svg>`;

const STAGES = {
  far: { c1: '#3182f6', c2: '#86bcff', name: '여유' },
  calm: { c1: '#14a99a', c2: '#74e0d3', name: '3~7일' },
  warm: { c1: '#e6a100', c2: '#ffd866', name: '1~3일' },
  hot: { c1: '#f26b0f', c2: '#ffb26b', name: '24시간' },
  crit: { c1: '#e5484d', c2: '#ff9a9a', name: '3시간' },
  over: { c1: '#8b95a1', c2: '#c3ccd8', name: '지남' },
};
function stageOf(hoursLeft) {
  if (hoursLeft < 0) return 'over';
  if (hoursLeft < 3) return 'crit';
  if (hoursLeft < 24) return 'hot';
  if (hoursLeft < 72) return 'warm';
  if (hoursLeft < 168) return 'calm';
  return 'far';
}
const JOB_STAGES = [
  ['info', '설명회'],
  ['es', 'ES'],
  ['test', '적성'],
  ['interview', '면접'],
  ['final', '최종'],
  ['offer', '내정'],
];
const stageIdx = (s) => JOB_STAGES.findIndex(([k]) => k === s);

/* ---------------- 상태 · 저장 ---------------- */
const load = (k, fallback) => {
  try {
    const v = localStorage.getItem(P + k);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem(P + k, JSON.stringify(v));
  } catch {
    /* 저장 공간 부족 등 */
  }
};

let items = load('items', null);
// OAuth 클라이언트 ID는 공개 값이라 코드에 넣어도 안전해요(웹 앱 + 승인된 원본으로만 동작). 설정에서 바꿀 수 있어요.
const DEFAULT_CLIENT_ID = '887841056596-38uspm2ckuoiqe1e4jbu037kqqiaekpo.apps.googleusercontent.com';
let settings = { clientId: '', useGmail: true, gmailQuery: G.DEFAULT_QUERY, notify: false, ...load('settings', {}) };
if (!settings.clientId) settings.clientId = DEFAULT_CLIENT_ID;
// 시간표 학기 기간 (예준 님이 알려준 값으로 시작, 시간표 창에서 추가·삭제)
if (!Array.isArray(settings.terms)) settings.terms = [{ name: '2026-2학기', from: '2026-09-01', until: '2026-12-21' }, { name: '계절학기', from: '2026-12-22', until: '2027-01-13' }];
let gcal = load('gcal', { fetchedAt: 0, events: [] });
let inbox = load('inbox', { items: [], dismissed: [] });
let filter = load('filter', 'all');
let warpH = 0;
let showDone = false;
let showAllVessels = false;
let weekSel = null;
let agendaDays = Number(load('agendaDays', 14)) || 14;
let agendaAll = false;
let collapsed = load('collapsed', {});
let tab = load('tab', 'dash');
let calCursor = null; // 보고 있는 달(그 달 1일 ms)
let calSel = null; // 선택한 날(자정 ms)
let statPeriod = load('statPeriod', '30');
let statStatus = 'all';
let editingId = null;
let gDraft = null; // 구글 캘린더 일정을 고칠 때 임시 사본
let editKind = 'deadline';
let pasteRows = [];

const now = () => Date.now() + warpH * HOUR;
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const persist = () => save('items', items);

/* ---------------- 날짜 도우미 ---------------- */
function parseLocal(s) {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(s);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime();
}
const startOfDay = (t) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const addDays = (t, n) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes()).getTime();
};
const fmtMD = (t) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`;
};
const fmtHM = (t) => {
  const d = new Date(t);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};
function fmtLeft(ms) {
  const neg = ms < 0;
  const a = Math.abs(ms);
  const d = Math.floor(a / DAY);
  const h = Math.floor((a % DAY) / HOUR);
  const m = Math.floor((a % HOUR) / 60000);
  let s;
  if (d >= 2) s = `${d}일${h ? ` ${h}시간` : ''}`;
  else if (d === 1) s = `1일 ${h}시간`;
  else if (h >= 1) s = `${h}시간 ${m}분`;
  else s = `${m}분`;
  return neg ? `${s} 지남` : s;
}
function fmtClock(ms) {
  const a = Math.max(0, ms);
  const d = Math.floor(a / DAY);
  const h = Math.floor((a % DAY) / HOUR);
  const m = Math.floor((a % HOUR) / 60000);
  const s = Math.floor((a % 60000) / 1000);
  const hms = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  return d ? `<small>${d}일</small> ${hms}` : hms;
}
const fmtMin = (min) => (min >= 60 ? `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ''}` : `${min}분`);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ---------------- 항목 계산 ---------------- */
const passFilter = (it) => filter === 'all' || it.cat === filter;
const deadlines = () => (items || []).filter((it) => it.kind === 'deadline');
const openDeadlines = () =>
  deadlines()
    .filter((it) => (it.status || 'open') === 'open' && parseLocal(it.due))
    .sort((a, b) => parseLocal(a.due) - parseLocal(b.due));

function leftMs(it) {
  return parseLocal(it.due) - now();
}
function fracOf(it) {
  const due = parseLocal(it.due);
  const created = it.createdAt || due - 7 * DAY;
  const win = Math.min(Math.max(due - created, HOUR), 21 * DAY);
  return Math.max(0, Math.min(1, (due - now()) / win));
}

/* 일정(반복 포함)과 구글 캘린더 일정을 기간 안에서 펼친다 */
function occurrences(from, to) {
  const out = [];
  for (const it of items || []) {
    if (it.kind !== 'event') continue;
    const s = parseLocal(it.start);
    const e = parseLocal(it.end) || (s ? s + HOUR : null);
    if (!s) continue;
    const dur = Math.max(15 * 60000, e - s);
    if (it.repeat?.length) {
      for (let d = startOfDay(from); d < to; d = addDays(d, 1)) {
        const day = new Date(d);
        if (!it.repeat.includes(day.getDay())) continue;
        if (d < startOfDay(s)) continue;
        if (it.until && d > parseLocal(it.until)) continue;
        const st = new Date(day.getFullYear(), day.getMonth(), day.getDate(), new Date(s).getHours(), new Date(s).getMinutes()).getTime();
        if (st + dur > from && st < to) out.push({ title: it.title, cat: it.cat, start: st, end: st + dur, item: it, repeat: true });
      }
    } else if (s < to && s + dur > from) {
      out.push({ title: it.title, cat: it.cat, start: s, end: s + dur, item: it });
    }
  }
  const taken = new Set(items.filter((x) => x.gid).map((x) => x.gid));
  const hidden = new Set(settings.hiddenGid || []);
  for (const ev of gcal.events || []) {
    if (taken.has(ev.gid) || hidden.has(ev.gid)) continue; // flow로 가져와 고친 일정·숨긴 일정
    if (ev.start < to && ev.end > from) out.push({ ...ev, cat: ev.cat || 'personal', gcal: true });
  }
  return out.sort((a, b) => a.start - b.start);
}
// 일정 하나를 누르면 고칠 수 있게: flow 항목은 data-edit, 구글 캘린더 일정은 data-gedit
const editAttr = (o) => (o.item ? `data-edit="${o.item.id}"` : o.gcal && o.gid ? `data-gedit="${esc(o.gid)}"` : '');
const EXAM_RE = /(시험|고사|기말|중간|exam|midterm|final|テスト|試験|퀴즈|quiz)/i;
const isExam = (o) => o.cat === 'school' && EXAM_RE.test(o.title);
// 30시간 넘게 이어지면 여행(며칠짜리), 20~30시간이면 '종일' 일정(할 일 메모·기념일 등). 종일 일정은 작업 시간으로 계산하지 않는다
const isTrip = (o) => o.end - o.start >= 30 * HOUR;
const isAllDay = (o) => o.end - o.start >= 20 * HOUR && !isTrip(o);
// '머무는 일정'(숙박·체류·여행 중·종일 메모)은 할 일이 아니라 그냥 그곳에 있는 것이라 작업 시간에 넣지 않는다.
// 자동: 종일/12시간 이상/숙박 같은 단어가 든 제목. 수동: 수위 상세에서 '계산에서 빼기'
const STAY_RE = /(숙박|숙소|호텔|체류|민박|게스트하우스|에어비앤비|airbnb|stay|hotel|hostel|宿泊|ホテル|滞在|민박)/i;
const noLoadKey = (o) => (o.item ? o.item.id : o.gid || `${o.title}@${o.start}`);
const isManualNoLoad = (o) => (settings.noLoad || []).includes(noLoadKey(o));
const isManualLoad = (o) => (settings.forceLoad || []).includes(noLoadKey(o));
const isAutoStay = (o) => Boolean(o.allDay) || o.end - o.start >= 12 * HOUR || STAY_RE.test(o.title);
const isStay = (o) => (isManualNoLoad(o) || isAutoStay(o)) && !isManualLoad(o);

/* ---------------- 물통 SVG ---------------- */
let svgSeq = 0;
function vessel(frac, stage, { w = 86, h = 112, label, pulse = false, dim = 1 } = {}) {
  const { c1, c2 } = STAGES[stage];
  const id = `v${++svgSeq}`;
  const inner = h - 16;
  const y = 8 + (1 - Math.max(0, Math.min(1, frac))) * inner;
  const wave = (yy, a) => {
    let d = `M-60 ${yy}`;
    for (let x = -60; x < w + 60; x += 40) d += ` q10 ${-a} 20 0 t20 0`;
    return `${d} V${h + 10} H-60Z`;
  };
  const txt = label ?? `${Math.round(frac * 100)}%`;
  const light = frac > 0.5;
  return `<svg class="vessel${pulse ? ' is-pulse' : ''}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <defs>
      <clipPath id="${id}c"><rect x="8" y="8" width="${w - 16}" height="${inner}" rx="${Math.min(24, w / 3.6)}"/></clipPath>
      <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient>
    </defs>
    ${pulse ? `<rect class="pulse-ring" x="2" y="2" width="${w - 4}" height="${h - 4}" rx="${Math.min(28, w / 3.2)}" fill="none" stroke="${c1}" stroke-width="3"/>` : ''}
    <rect class="vbody" x="8" y="8" width="${w - 16}" height="${inner}" rx="${Math.min(24, w / 3.6)}" fill="#eef2f8" stroke="${c1}" stroke-opacity=".45" stroke-width="2"/>
    <g clip-path="url(#${id}c)" opacity="${dim}">
      <g class="wave-a"><path d="${wave(y, 5)}" fill="url(#${id}g)"/></g>
      <g class="wave-b"><path d="${wave(y + 5, 4)}" fill="${c1}" opacity=".45"/></g>
    </g>
    <text x="${w / 2}" y="${h / 2 + 6}" text-anchor="middle" font-size="${w > 100 ? 26 : 16}" font-weight="900" fill="${light ? '#ffffff' : c1}">${txt}</text>
  </svg>`;
}

/* ---------------- 렌더 ---------------- */
function render() {
  svgSeq = 0;
  if (items === null) {
    $('welcome').hidden = false;
    $('dash').hidden = true;
    $('calView').hidden = true;
    $('statsView').hidden = true;
    $('tabs').hidden = true;
    $('filters').hidden = true;
    return;
  }
  $('welcome').hidden = true;
  $('filters').hidden = false;
  $('tabs').hidden = false;
  $('dash').hidden = tab !== 'dash';
  $('calView').hidden = tab !== 'cal';
  $('statsView').hidden = tab !== 'stats';
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('is-on', b.dataset.tab === tab));
  $('sampleBanner').hidden = !items.some((it) => it.sample);
  renderFilters();
  if (tab === 'cal') {
    renderCalendar();
    return renderTop();
  }
  if (tab === 'stats') {
    renderStats();
    return renderTop();
  }
  renderHero();
  renderExams();
  renderAgenda();
  renderVessels();
  renderWeek();
  renderRiver();
  applyCollapse();
  renderToday();
  renderRoutines();
  renderInbox();
  renderPipeline();
  renderProjects();
  renderTop();
}

function renderTop() {
  const d = new Date(now());
  $('clockLine').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일 ${fmtHM(d)}`;
  $('warpBadge').hidden = !warpH;
  $('warpBadge').textContent = `⏩ 시간 빨리 감기 +${warpH}시간 (디버그) · 설정에서 0으로`;
  const gOn = G.isConnected();
  $('googleBtn').classList.toggle('is-on', gOn);
  $('googleBtn').querySelector('span').textContent = gOn ? `Google 연결됨${gcal.events?.length ? ` · 일정 ${gcal.events.length}` : ''}` : 'Google 연결';
  $('notifyBtn').classList.toggle('is-on', Boolean(settings.notify && 'Notification' in window && Notification.permission === 'granted'));
}

function renderFilters() {
  const open = items.filter((it) => (it.kind === 'deadline' && (it.status || 'open') === 'open') || it.kind === 'event' || it.kind === 'project');
  const counts = {};
  open.forEach((it) => (counts[it.cat] = (counts[it.cat] || 0) + 1));
  const keys = ['all', 'school', 'job', 'work', 'personal', 'project'];
  $('filters').innerHTML = keys
    .map((k) => {
      const n = k === 'all' ? open.length : counts[k] || 0;
      return `<button type="button" class="filter${filter === k ? ' is-on' : ''}" data-filter="${k}">${k === 'all' ? '전체' : catIcon(k) + CATS[k].label}<em>${n}</em></button>`;
    })
    .join('');
}

function renderHero() {
  const list = openDeadlines().filter(passFilter);
  const upcoming = list.filter((it) => leftMs(it) >= 0);
  const overdue = list.filter((it) => leftMs(it) < 0);
  const el = $('hero');
  const it = upcoming[0];
  if (!it) {
    const t = now();
    const occ = occurrences(t - DAY, t + 14 * DAY).filter(passFilter).filter((o) => !isTrip(o) && !isStay(o));
    const live = occ.filter((o) => o.start <= t && t < o.end);
    const next = occ.filter((o) => o.start > t).sort((a, b) => a.start - b.start)[0];
    el.className = 'hero is-far';
    el.innerHTML = `<div class="hero-body"><p class="kicker">급한 마감 없음 🌊 · 다음 일정까지</p>
      ${
        next
          ? `<div class="hero-title">${catIcon(next.cat)} ${esc(next.title)}</div>
      <div class="hero-clock" data-cd="${next.start}">${fmtClock(next.start - t)}</div>
      <p class="hero-sub">${dday(next.start) === 0 ? '오늘' : dday(next.start) === 1 ? '내일' : fmtMD(next.start)} ${fmtHM(next.start)} 시작${next.item?.note ? ` · ${esc(next.item.note)}` : ''}</p>`
          : '<div class="hero-title">앞으로 2주 동안 일정이 없어요</div><p class="hero-sub">＋ 추가나 📋 붙여넣기로 일정·마감을 넣어 보세요.</p>'
      }
      ${live.length ? `<p class="hero-live"><i class="live-dot"></i>지금 ${live.map((o) => `${esc(o.title)} <b>${fmtMin(Math.max(1, Math.round((o.end - t) / 60000)))} 남음</b>`).join(' · ')}</p>` : ''}
      ${overdue.length ? `<p class="hero-over">지난 마감 ${overdue.length}개 정리 필요</p>` : ''}</div>`;
    return;
  }
  const left = leftMs(it);
  const st = stageOf(left / HOUR);
  const due = parseLocal(it.due);
  const est = Number(it.est) || 0;
  let plan = '';
  if (est) {
    const slack = left - est * 60000;
    plan = slack > 0 ? ` · 예상 ${fmtMin(est)} → 지금 시작하면 여유 ${fmtLeft(slack)}` : ` · 예상 ${fmtMin(est)} → 지금 바로 시작해야 해요`;
  }
  el.className = `hero is-${st}`;
  el.innerHTML = `
    ${vessel(fracOf(it), st, { w: 132, h: 168, pulse: st === 'crit' })}
    <div class="hero-body">
      <p class="kicker">${catIcon(it.cat)} ${CATS[it.cat]?.label || ''} · 가장 급한 마감${st === 'crit' ? ' · 3시간 이내' : ''}</p>
      <div class="hero-title">${it.company ? `${esc(it.company)} · ` : ''}${esc(it.title)}</div>
      <div class="hero-clock" data-cd="${due}">${fmtClock(left)}</div>
      <p class="hero-sub">마감 ${fmtMD(due)} ${fmtHM(due)}${plan}</p>
      <div class="hero-btns">
        ${it.link ? `<a class="hbtn solid" href="${esc(it.link)}" target="_blank" rel="noopener">열기 ↗</a>` : ''}
        <button type="button" class="hbtn${it.link ? '' : ' solid'}" data-done="${it.id}">✓ 완료</button>
        <button type="button" class="hbtn" data-skip="${it.id}">진행 안 함</button>
        <button type="button" class="hbtn" data-edit="${it.id}">수정</button>
      </div>
      ${overdue.length ? `<p class="hero-over">지난 마감 ${overdue.length}개 · 아래 회색 물통을 정리해 주세요</p>` : ''}
    </div>`;
}

function vesselCard(it) {
  const left = leftMs(it);
  const st = stageOf(left / HOUR);
  const due = parseLocal(it.due);
  const sub = it.company || (it.cat === 'job' && it.stage ? JOB_STAGES[stageIdx(it.stage)]?.[1] : '') || CATS[it.cat]?.label;
  return `<div class="vcard is-${st}" data-edit="${it.id}" role="button" tabindex="0">
    <span class="vcat" title="${CATS[it.cat]?.label || ''}">${catIcon(it.cat, 13)}</span>
    <button type="button" class="vdone" data-done="${it.id}" title="완료">✓</button>
    ${vessel(fracOf(it), st, { label: st === 'over' ? '!' : undefined, pulse: st === 'crit' })}
    <b class="vtitle">${esc(it.title)}</b>
    <small class="vsub">${esc(sub || '')}</small>
    <span class="vleft" style="color:${STAGES[st].c1}" data-left="${due}">${fmtLeft(left)}</span>
    <span class="vdue">${fmtMD(due)} ${fmtHM(due)}</span>
  </div>`;
}

function renderVessels() {
  const list = openDeadlines().filter(passFilter);
  const upcoming = list.filter((it) => leftMs(it) >= 0);
  const overdue = list.filter((it) => leftMs(it) < 0);
  const all = [...upcoming, ...overdue];
  const limit = showAllVessels ? all.length : 12;
  let html = all.slice(0, limit).map(vesselCard).join('');
  if (!all.length) html = '<p class="empty">진행 중인 마감이 없어요.</p>';
  if (all.length > limit) html += `<button type="button" class="vmore" data-more="1">＋ ${all.length - limit}개 더 보기</button>`;
  if (showDone) {
    const done = deadlines()
      .filter((it) => it.status && it.status !== 'open')
      .filter(passFilter)
      .sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0))
      .slice(0, 30);
    html += `<div class="done-list"><h4>완료·정리한 마감</h4>${
      done.length
        ? done
            .map(
              (it) =>
                `<div class="done-row"><span>${catIcon(it.cat)} ${esc(it.title)}</span><em>${{ done: '완료', skip: '안 함', wait: '결과 대기' }[it.status]}</em><button type="button" class="ghost" data-reopen="${it.id}">되돌리기</button></div>`,
            )
            .join('')
        : '<p class="empty">아직 없어요.</p>'
    }</div>`;
  }
  $('vessels').innerHTML = html;
  $('toggleDone').textContent = showDone ? '완료한 것 숨기기' : '완료한 것 보기';
}

/* 이번 주 수위: 하루 N시간(기본 12, 설정에서 변경)을 가득으로 보고 고정 일정 + 마감 작업량을 쌓는다 */
let CAPACITY_MIN = (Number(settings.capacityH) || 12) * 60;
const capLabel = () => `${CAPACITY_MIN / 60}시간`;
function dayLoad(dayStart) {
  const dayEnd = addDays(dayStart, 1);
  const occ = occurrences(dayStart, dayEnd).filter(passFilter);
  let fixed = 0;
  let trip = false;
  let exam = false;
  for (const o of occ) {
    if (isTrip(o)) trip = true;
    if (isExam(o)) exam = true;
    if (isStay(o)) continue;
    fixed += (Math.min(o.end, dayEnd) - Math.max(o.start, dayStart)) / 60000;
  }
  const dues = openDeadlines()
    .filter(passFilter)
    .filter((it) => {
      const t = parseLocal(it.due);
      return t >= dayStart && t < dayEnd;
    });
  const work = dues.reduce((a, it) => a + (Number(it.est) || 60), 0);
  return { fixed: Math.min(fixed, 900), work, dues, trip, exam, occ };
}

const CAT_COLOR = { school: '#1c457a', job: '#5b5bd6', work: '#51707f', personal: '#9a5cc6', project: '#d9822b', routine: '#2f9e6b' };
function weekDetail(d) {
  const dayStart = d.t;
  const dayEnd = addDays(dayStart, 1);
  const parts = [];
  for (const o of d.occ) {
    const stay = isStay(o);
    const min = stay ? 0 : Math.round((Math.min(o.end, dayEnd) - Math.max(o.start, dayStart)) / 60000);
    const manual = isManualNoLoad(o);
    parts.push({
      work: false,
      stay,
      key: noLoadKey(o),
      auto: isAutoStay(o),
      title: o.title,
      cat: o.cat,
      min,
      id: o.item?.id,
      sub: stay ? `머무는 일정 · 계산 안 함${manual ? ' (직접 뺌)' : ''}` : `${fmtHM(Math.max(o.start, dayStart))}–${fmtHM(Math.min(o.end, dayEnd))}${o.gcal ? ' · 캘린더' : ''}`,
    });
  }
  for (const it of d.dues) {
    const min = Number(it.est) || 60;
    parts.push({ work: true, title: it.title, cat: it.cat, min, id: it.id, sub: `${fmtHM(parseLocal(it.due))} 마감${it.est ? '' : ' · 예상 시간 없음→1시간'}` });
  }
  parts.sort((a, b) => b.min - a.min);
  const sum = parts.reduce((a, p) => a + p.min, 0);
  const scale = Math.max(sum, CAPACITY_MIN);
  const over = sum - CAPACITY_MIN;
  const bar = parts.map((p) => `<i class="${p.work ? 'is-work' : ''}" style="width:${(p.min / scale) * 100}%;background:${p.work ? '' : CAT_COLOR[p.cat] || '#1c457a'}" title="${esc(p.title)} ${fmtMin(p.min)}"></i>`).join('');
  const rows = parts
    .map(
      (p) => `<div class="wd-row${p.id ? '' : ' is-static'}" ${p.id ? `data-edit="${p.id}"` : ''}>
        <i class="sw${p.work ? ' is-work' : ''}" style="${p.work ? '' : `background:${CAT_COLOR[p.cat] || '#1c457a'}`}"></i>
        <div><b>${catIcon(p.cat, 13)} ${esc(p.title)}</b><small>${p.work ? '마감 작업' : '고정 일정'} · ${p.sub}</small></div>
        <em>${p.min ? fmtMin(p.min) : '–'}<span>${p.min ? `${Math.round((p.min / CAPACITY_MIN) * 100)}%` : '계산 안 함'}</span></em>
        ${p.work ? '' : `<button type="button" class="wd-toggle" data-noload="${esc(p.key)}" data-to="${p.stay ? 'load' : 'skip'}">${p.stay ? '계산에 넣기' : '계산에서 빼기'}</button>`}
      </div>`,
    )
    .join('');
  const top = parts[0];
  const note = !parts.length
    ? '이 날은 비어 있어요.'
    : over > 0
      ? `하루 ${capLabel()}보다 <b>${fmtMin(over)}</b> 넘쳐요. 가장 큰 건 <b>${esc(top.title)}</b>(${fmtMin(top.min)})예요. 마감을 다른 날로 당기거나 예상 시간을 줄여 보세요.`
      : `<b>${fmtMin(CAPACITY_MIN - sum)}</b> 여유가 있어요.`;
  return `<div class="wd ${over > 0 ? 'is-over' : ''}">
    <div class="wd-head"><h4>${fmtMD(d.t)}</h4><span>합계 <b>${fmtMin(sum)}</b> / ${capLabel()}</span><button type="button" class="ghost" data-wk-close="1">닫기</button></div>
    <div class="wd-bar"><div class="wd-track">${bar}</div><u style="left:${(CAPACITY_MIN / scale) * 100}%"></u></div>
    <p class="wd-note">${note}</p>
    <div class="wd-list">${rows}</div>
  </div>`;
}

function renderWeek() {
  const t0 = startOfDay(now());
  const days = Array.from({ length: 7 }, (_, i) => ({ t: addDays(t0, i), ...dayLoad(addDays(t0, i)) }));
  const W = 74;
  const H = 150;
  const warn = [];
  const cols = days
    .map((d, i) => {
      const total = d.fixed + d.work;
      const lv = total / CAPACITY_MIN;
      const fixedH = Math.min(1.15, d.fixed / CAPACITY_MIN) * (H - 24);
      const workH = Math.min(1.15 - Math.min(1.15, d.fixed / CAPACITY_MIN), d.work / CAPACITY_MIN) * (H - 24);
      const top = H - 8 - fixedH - workH;
      const over = lv > 1;
      const id = `wk${i}`;
      const date = new Date(d.t);
      const jobDue = d.dues.some((x) => x.cat === 'job');
      if (over) warn.push(`${fmtMD(d.t)} 물이 넘쳐요 · 예상 ${fmtMin(Math.round(total))}`);
      else if (d.exam && jobDue) warn.push(`${fmtMD(d.t)} 시험 날에 취활 마감이 겹쳐요`);
      else if (d.trip && d.dues.length) warn.push(`${fmtMD(d.t)} 여행 중 마감 ${d.dues.length}개`);
      const dots = d.dues
        .slice(0, 5)
        .map((x) => `<i style="background:${STAGES[stageOf(leftMs(x) / HOUR)].c1}" title="${esc(x.title)}"></i>`)
        .join('');
      const wave = (yy) => `M-40 ${yy} q10 -3.5 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 V${H} H-40Z`;
      return `<div class="wcol${i === 0 ? ' is-today' : ''}${over ? ' is-over' : ''}${weekSel === i ? ' is-sel' : ''}" data-wk="${i}" role="button" tabindex="0" aria-pressed="${weekSel === i}" title="눌러서 무엇이 쌓였는지 보기">
        <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
          <defs><clipPath id="${id}"><rect x="10" y="14" width="${W - 20}" height="${H - 22}" rx="16"/></clipPath></defs>
          <rect x="10" y="14" width="${W - 20}" height="${H - 22}" rx="16" fill="#eef2f8"/>
          <line x1="6" y1="${H - 8 - (H - 24)}" x2="${W - 6}" y2="${H - 8 - (H - 24)}" stroke="${over ? '#e5484d' : '#c3cfdf'}" stroke-dasharray="3 3"/>
          <g clip-path="url(#${id})">
            <g class="wave-a"><path d="${wave(top)}" fill="${over ? '#ff9a9a' : '#86bcff'}"/></g>
            <rect x="0" y="${H - 8 - fixedH}" width="${W}" height="${fixedH + 8}" fill="#1c457a"/>
          </g>
          ${over ? `<text x="${W / 2}" y="10" text-anchor="middle" font-size="10" font-weight="900" fill="#e5484d">넘침</text>` : ''}
          <text x="${W / 2}" y="${Math.max(30, top - 6)}" text-anchor="middle" font-size="12" font-weight="900" fill="${lv > 0.75 ? '#ffffff' : '#0b1f3a'}" ${lv > 0.75 ? `transform="translate(0 ${Math.min(40, H - top - 20)})"` : ''}>${Math.round(lv * 100)}%</text>
        </svg>
        <b>${i === 0 ? '오늘' : `${date.getMonth() + 1}/${date.getDate()}`}</b>
        <small>${WD[date.getDay()]}${d.exam ? ' · 시험' : ''}${d.trip ? ' · ✈' : ''}</small>
        <span class="wdots">${dots}</span>
      </div>`;
    })
    .join('');
  $('week').innerHTML = `<div class="wcols">${cols}</div>
    <div class="wlegend"><span><i style="background:#1c457a"></i>고정 일정(수업·근로·약속)</span><span><i style="background:#86bcff"></i>마감 작업(예상 소요)</span><span><i class="dash"></i>하루 ${capLabel()}</span></div>
    ${weekSel != null && days[weekSel] ? weekDetail(days[weekSel]) : '<p class="wk-hint">물통을 누르면 그날 무엇이 쌓였는지 볼 수 있어요.</p>'}
    ${warn.length ? `<ul class="warns">${warn.map((w) => `<li>⚠ ${esc(w)}</li>`).join('')}</ul>` : '<p class="ok-line">이번 주엔 넘치는 날이 없어요.</p>'}`;
}


/* ---------------- 시험 D-day · 다가오는 일정 ---------------- */
const dday = (t) => Math.round((startOfDay(t) - startOfDay(now())) / DAY);
const ddLabel = (n) => (n === 0 ? 'D-DAY' : n > 0 ? `D-${n}` : `D+${-n}`);
const ddTone = (n) => (n <= 1 ? 'crit' : n <= 3 ? 'hot' : n <= 7 ? 'warm' : n <= 14 ? 'calm' : 'far');
function upcomingExams(days = 90) {
  const t0 = startOfDay(now());
  const seen = new Set();
  const out = [];
  for (const o of occurrences(t0, t0 + days * DAY).filter(passFilter)) {
    if (!isExam(o) || isTrip(o)) continue;
    const k = `${o.title}|${dayKey(o.start)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ title: o.title, at: o.start, id: o.item?.id, gid: o.gcal ? o.gid : null });
  }
  for (const it of openDeadlines().filter(passFilter)) {
    if (it.cat !== 'school' || !EXAM_RE.test(it.title)) continue;
    const at = parseLocal(it.due);
    if (at < t0 || at > t0 + days * DAY) continue;
    const k = `${it.title}|${dayKey(at)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ title: it.title, at, id: it.id, dl: true });
  }
  return out.sort((a, b) => a.at - b.at);
}
function renderExams() {
  const ex = upcomingExams();
  const el = $('examStrip');
  el.hidden = !ex.length;
  if (!ex.length) return;
  el.innerHTML = `<div class="ex-head"><b>시험 D-day</b><small>시험은 미리미리 · 가까울수록 빨개져요</small></div>
    <div class="ex-list">${ex
      .slice(0, 8)
      .map((e) => {
        const n = dday(e.at);
        return `<div class="ex-chip is-${ddTone(n)}" ${e.id ? `data-edit="${e.id}"` : e.gid ? `data-gedit="${esc(e.gid)}"` : ''}><b class="ex-dd">${n <= 0 ? '<i class="ex-live"></i>' : ''}${ddLabel(n)}</b><span>${esc(e.title)}</span><small>${fmtMD(e.at)}${e.dl ? ` ${fmtHM(e.at)}` : new Date(e.at).getHours() || new Date(e.at).getMinutes() ? ` ${fmtHM(e.at)}` : ''}</small></div>`;
      })
      .join('')}</div>`;
}
function renderAgenda() {
  const t0 = startOfDay(now());
  const end = t0 + agendaDays * DAY;
  const entries = [];
  for (const o of occurrences(now() - 0, end).filter(passFilter)) {
    const stay = isStay(o);
    if (o.end <= now() && !isTrip(o)) continue; // 이미 끝난 오늘 일정은 뺀다
    const trip = isTrip(o);
    const at = Math.max(o.start, startOfDay(now()));
    entries.push({ at, kind: trip ? 'trip' : stay ? 'stay' : 'ev', o });
  }
  for (const it of openDeadlines().filter(passFilter)) {
    const due = parseLocal(it.due);
    if (due >= now() && due < end) entries.push({ at: due, kind: 'dl', it });
  }
  entries.sort((a, b) => a.at - b.at || (a.kind === 'dl') - (b.kind === 'dl'));
  const days = new Map();
  entries.forEach((e) => {
    const k = dayKey(e.at);
    if (!days.has(k)) days.set(k, []);
    days.get(k).push(e);
  });
  $('agRange').innerHTML = [7, 14, 30].map((n) => `<button type="button" class="schip${agendaDays === n ? ' is-on' : ''}" data-ag-days="${n}">${n}일</button>`).join('');
  if (!entries.length) {
    $('agenda').innerHTML = '<p class="empty">이 기간에는 일정도 마감도 없어요. 푹 쉬세요 🌊</p>';
    return;
  }
  const LIMIT = 9;
  let count = 0;
  let html = '';
  for (const [k, list] of days) {
    if (!agendaAll && count >= LIMIT) break;
    const d = new Date(`${k}T00:00`);
    const n = dday(d.getTime());
    const label = n === 0 ? '오늘' : n === 1 ? '내일' : n === 2 ? '모레' : `${WD[d.getDay()]}요일`;
    html += `<div class="ag-day"><h4><b>${label}</b><small>${fmtMD(d.getTime())}${n > 1 ? ` · ${n}일 뒤` : ''}</small></h4>`;
    for (const e of list) {
      if (!agendaAll && count >= LIMIT) break;
      count++;
      if (e.kind === 'dl') {
        const st = stageOf(leftMs(e.it) / HOUR);
        const exam = e.it.cat === 'school' && EXAM_RE.test(e.it.title);
        html += `<div class="ag-row is-dl" data-edit="${e.it.id}"><span class="ag-t"><i class="ag-dot" style="background:${STAGES[st].c1}"></i>${fmtHM(e.at)}</span><b>${esc((e.it.company ? `${e.it.company} ` : '') + e.it.title)}</b>${exam ? `<em class="ag-dd is-${ddTone(n)}">${ddLabel(n)}</em>` : '<em class="ag-tag">마감</em>'}</div>`;
      } else {
        const o = e.o;
        const exam = isExam(o);
        const when = e.kind === 'trip' ? '여행' : e.kind === 'stay' ? '종일' : fmtHM(o.start);
        const extra = e.kind === 'trip' ? ` <small>${fmtMD(o.start)}~${fmtMD(o.end - 1)}</small>` : e.kind === 'ev' ? ` <small>~${fmtHM(o.end)}</small>` : '';
        html += `<div class="ag-row cat-${o.cat}${e.kind === 'stay' || e.kind === 'trip' ? ' is-stay' : ''}" ${editAttr(o)}><span class="ag-t">${when}</span><b>${catIcon(o.cat, 12)} ${esc(o.title)}${extra}</b>${exam ? `<em class="ag-dd is-${ddTone(dday(o.start))}">${ddLabel(dday(o.start))}</em>` : ''}</div>`;
      }
    }
    html += '</div>';
  }
  if (!agendaAll && entries.length > count) html += `<button type="button" class="vmore ag-more" data-ag-more="1">＋ ${entries.length - count}개 더 보기</button>`;
  else if (agendaAll && entries.length > LIMIT) html += '<button type="button" class="vmore ag-more" data-ag-more="0">접기</button>';
  $('agenda').innerHTML = html;
}
function applyCollapse() {
  const r = Boolean(collapsed.river);
  $('river').hidden = r;
  $('riverToggle').textContent = r ? '보이기' : '숨기기';
  $('riverToggle').closest('.card').classList.toggle('is-collapsed', r);
}

/* 14일 강 */
/* 강 폭 = 그날 해야 할 양(고정 일정 + 마감 예상 시간). 바쁜 날일수록 강이 불어나요 */
function riverBody(x0, x1, X, day0, t0) {
  const CY = 118;
  const pts = [];
  for (let i = 0; i <= 15; i++) {
    const d = addDays(day0, i);
    const L = dayLoad(d);
    const ratio = Math.min(1.15, (L.fixed + L.work) / CAPACITY_MIN);
    const half = 10 + ratio * 58;
    pts.push({ x: X(d + 12 * HOUR), h: half, load: L.fixed + L.work });
  }
  // 첫 점은 '지금' 선에서 시작
  pts.unshift({ x: x0, h: pts[0].h, load: pts[0].load });
  const vis = pts.filter((p, i) => p.x >= x0 - 1 && (i === 0 || pts[i - 1].x <= x1 + 60));
  const curve = (arr, sign) => {
    const P = arr.map((p) => [p.x, CY + sign * p.h]);
    let d = '';
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return { start: P[0], d };
  };
  const top = curve(vis, -1);
  const bot = curve([...vis].reverse(), 1);
  const tips = vis
    .slice(1)
    .filter((p) => p.x <= x1)
    .map((p) => `<rect x="${(p.x - (x1 - x0) / 28).toFixed(1)}" y="44" width="${((x1 - x0) / 14).toFixed(1)}" height="152" fill="transparent"><title>예상 ${fmtMin(Math.round(p.load))} / 하루 ${Math.round(CAPACITY_MIN / 60)}시간 기준</title></rect>`)
    .join('');
  return `<clipPath id="rvclip"><rect x="${x0}" y="0" width="${x1 - x0}" height="240"/></clipPath>
    <g clip-path="url(#rvclip)"><path d="M${top.start[0]} ${top.start[1]}${top.d} L${bot.start[0]} ${bot.start[1]}${bot.d} Z" fill="url(#rvg)"/></g>${tips}`;
}
function renderRiver() {
  const W = 900;
  const H = 226;
  const x0 = 40;
  const x1 = W - 16;
  const t0 = now();
  const span = 14 * DAY;
  const X = (t) => x0 + ((t - t0) / span) * (x1 - x0);
  const day0 = startOfDay(t0);
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="river" preserveAspectRatio="xMinYMid meet">
    <defs><linearGradient id="rvg" x1="0" x2="1">
      <stop offset="0" stop-color="#e5484d" stop-opacity=".2"/><stop offset=".08" stop-color="#f26b0f" stop-opacity=".16"/>
      <stop offset=".22" stop-color="#e6a100" stop-opacity=".13"/><stop offset=".5" stop-color="#14a99a" stop-opacity=".11"/>
      <stop offset="1" stop-color="#3182f6" stop-opacity=".1"/></linearGradient></defs>
    ${riverBody(x0, x1, X, day0, t0)}`;
  for (let i = 0; i <= 14; i++) {
    const t = addDays(day0, i);
    if (t < t0 - DAY) continue;
    const xx = X(t);
    if (xx < x0 - 1) continue;
    const d = new Date(t);
    svg += `<line x1="${xx}" y1="44" x2="${xx}" y2="196" stroke="#e3e9f2" stroke-dasharray="2 4"/>
      <text x="${xx + (x1 - x0) / 28}" y="216" text-anchor="middle" font-size="11" font-weight="700" fill="${d.getDay() === 0 ? '#e5484d' : d.getDay() === 6 ? '#3182f6' : '#8b95a1'}">${d.getMonth() + 1}/${d.getDate()}</text>`;
  }
  // 여행·시험 띠 (라벨은 두 줄로 엇갈려 겹치지 않게)
  const occ = occurrences(t0, t0 + span).filter(passFilter);
  const bands = occ.filter((o) => isTrip(o) || isExam(o)).map((o) => ({ ...o, kind: isTrip(o) ? 'trip' : 'exam' }));
  const rowY = [38, 25, 12];
  const rowEnd = rowY.map(() => -999);
  const txtW = (str) => [...str].reduce((acc, ch) => acc + (ch.charCodeAt(0) > 255 ? 11.5 : 6.6), 0);
  bands.forEach((b) => {
    const a = Math.max(x0, X(b.start));
    const z = Math.min(x1, X(Math.max(b.end, b.start + 3 * HOUR)));
    const trip = b.kind === 'trip';
    const icon = trip ? '✈ ' : '📝 ';
    const title = b.title.length > 14 ? `${b.title.slice(0, 13)}…` : b.title;
    const label = icon + title;
    const lw = txtW(label) + 6;
    // 띠 시작점에 맞춰 왼쪽 정렬, 앞 라벨과 겹치지 않는 가장 위쪽 줄에 놓는다
    let lx = Math.min(a, x1 - lw);
    let row = rowEnd.findIndex((end) => lx > end);
    let shown = label;
    if (row < 0) {
      // 줄이 모두 찼으면 아이콘만 (이름은 마우스를 올리면 보여요)
      shown = icon.trim();
      row = rowEnd.indexOf(Math.min(...rowEnd));
      lx = Math.max(lx, rowEnd[row] + 2);
    }
    rowEnd[row] = lx + txtW(shown) + 6;
    svg += `<rect x="${a}" y="44" width="${Math.max(10, z - a)}" height="152" rx="10" fill="${trip ? '#0b1f3a' : '#e6a100'}" opacity="${trip ? 0.06 : 0.14}"><title>${esc(b.title)}</title></rect>
      <text x="${lx}" y="${rowY[row]}" font-size="11" font-weight="800" fill="${trip ? '#6b7c93' : '#a06d00'}"><title>${esc(b.title)}</title>${esc(shown)}</text>`;
  });
  svg += `<line x1="${x0}" y1="44" x2="${x0}" y2="196" stroke="#0b1f3a" stroke-width="2.5"/><text x="${x0}" y="216" text-anchor="middle" font-size="11" font-weight="900" fill="#0b1f3a">지금</text>`;
  // 물방울: 라벨은 오른쪽, 라벨 길이까지 고려해 레인 배정
  const dues = openDeadlines()
    .filter(passFilter)
    .filter((it) => leftMs(it) >= 0 && leftMs(it) <= span);
  const lanes = [120, 92, 148, 64, 176];
  const laneEnd = lanes.map(() => -999);
  dues.forEach((it) => {
    const due = parseLocal(it.due);
    const st = stageOf(leftMs(it) / HOUR);
    const xx = X(due);
    const r = { crit: 11, hot: 10, warm: 8.5, calm: 7.5, far: 6.5 }[st] || 6.5;
    const c = STAGES[st].c1;
    const full = (it.company ? `${it.company} ` : '') + it.title;
    const label = full.length > 14 ? `${full.slice(0, 13)}…` : full;
    const lw = [...label].reduce((a2, ch) => a2 + (ch.charCodeAt(0) > 255 ? 11 : 6.4), 0);
    let li = laneEnd.findIndex((end) => xx - r > end + 6);
    if (li < 0) li = laneEnd.indexOf(Math.min(...laneEnd));
    laneEnd[li] = xx + r + 5 + lw;
    const y = lanes[li];
    svg += `<g class="drop${st === 'crit' ? ' is-pulse' : ''}" data-edit="${it.id}" style="cursor:pointer">
      <ellipse cx="${xx + r * 0.6}" cy="${y + r * 0.9}" rx="${r * 1.6}" ry="${r * 0.35}" fill="${c}" opacity=".15"/>
      <circle cx="${xx}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${xx - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.28}" fill="#fff" opacity=".6"/>
      <text x="${xx + r + 5}" y="${y + 4}" font-size="11" font-weight="800" fill="${c}" paint-order="stroke" stroke="#ffffff" stroke-width="3">${esc(label)}</text></g>`;
  });
  svg += '</svg>';
  $('river').innerHTML = `${svg}<p class="hint">강이 넓어지는 날은 할 일(일정+마감 예상 시간)이 많은 날이에요. 물방울이 클수록 급해요. 노란 띠는 시험, 회색 띠는 여행처럼 며칠 이어지는 일정이에요. 물방울을 누르면 수정할 수 있어요.</p>`;
}

/* 오늘 타임라인 */
let todayOff = 0; // 0 = 오늘, 1 = 내일 … (‹ › 버튼)
function renderToday() {
  const t = now();
  const isToday = todayOff === 0;
  const d0 = addDays(startOfDay(t), todayOff);
  const d1 = addDays(d0, 1);
  const occAllRaw = occurrences(d0, d1).filter(passFilter).filter((o) => !isTrip(o));
  const isChip = (o) => isAutoStay(o) && !isManualLoad(o);
  const allDays = occAllRaw.filter(isChip);
  const occAll = occAllRaw.filter((o) => !isChip(o));
  const hiddenPast = !isToday ? [] : occAll.filter((o) => o.end <= d0 + Math.max(0, Math.min(new Date(t).getHours() - 1, 21)) * HOUR && o.end <= t);
  const occ = occAll.filter((o) => !hiddenPast.includes(o));
  const trips = occurrences(d0, d1).filter(isTrip);
  const dues = openDeadlines()
    .filter(passFilter)
    .filter((it) => parseLocal(it.due) >= d0 && parseLocal(it.due) < d1);
  const firstH = Math.min(8, ...occ.map((o) => new Date(Math.max(o.start, d0)).getHours()), ...dues.map((x) => new Date(parseLocal(x.due)).getHours()));
  const nowH = new Date(t).getHours();
  // 지나간 시간은 접고 지금 1시간 전부터. 단 '지금'이 항상 범위 안에 들어오도록 nowH를 넘지 않게 한다
  const startH = isToday ? Math.max(0, Math.min(Math.max(firstH, Math.min(nowH - 1, 21)), nowH)) : Math.max(0, Math.min(firstH, 21));
  const baseT = d0 + startH * HOUR;
  const PX = 34;
  const Y = (ms) => ((ms - (d0 + startH * HOUR)) / HOUR) * PX;
  const totalH = (24 - startH) * PX;
  let html = `<div class="tl" style="height:${totalH + 8}px">`;
  for (let h = startH; h <= 24; h++) html += `<div class="tl-hour" style="top:${(h - startH) * PX}px"><span>${pad2(h % 24)}</span></div>`;
  // 겹치는 일정은 나란히(레인) 배치
  const minDur = (26 / PX) * HOUR; // 화면에서 최소 높이만큼은 차지한다고 보고 겹침 판단
  const lay = [...occ].sort((x, y) => x.start - y.start || y.end - x.end).map((o) => ({ o, s: Math.max(o.start, baseT), e: Math.max(o.end, Math.max(o.start, baseT) + minDur) }));
  let cluster = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    const n = Math.max(1, ...cluster.map((x) => x.lane + 1));
    cluster.forEach((x) => (x.n = n));
    cluster = [];
  };
  for (const x of lay) {
    if (x.s >= clusterEnd) {
      flush();
      clusterEnd = -Infinity;
    }
    const used = new Set(cluster.filter((y) => y.e > x.s).map((y) => y.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    x.lane = lane;
    cluster.push(x);
    clusterEnd = Math.max(clusterEnd, x.e);
  }
  flush();
  const laneOf = new Map(lay.map((x) => [x.o, x]));
  occ.forEach((o) => {
    const a = Math.max(o.start, d0 + startH * HOUR);
    const top = Y(a);
    const hgt = Math.max(22, Y(o.end) - top - 3);
    const L = laneOf.get(o) || { lane: 0, n: 1 };
    const pos = L.n > 1 ? `left:calc(4px + (100% - 8px) * ${L.lane} / ${L.n});right:auto;width:calc((100% - 8px) / ${L.n} - 3px);` : '';
    const past = o.end < t;
    const live = isToday && o.start <= t && t < o.end;
    html += `<div class="tl-ev cat-${o.cat}${past ? ' is-past' : ''}${live ? ' is-live' : ''}${o.gcal ? ' is-gcal' : ''}${hgt < 38 ? ' is-short' : ''}${L.n > 1 ? ' is-split' : ''}" style="${pos}top:${Math.max(0, top) + 1}px;height:${hgt}px" ${editAttr(o)}>
      <b>${live ? '<i class="live-dot"></i>' : ''}${catIcon(o.cat, 12)} ${esc(o.title)}</b><small>${fmtHM(o.start)}–${fmtHM(o.end)}${live ? ` · ${fmtMin(Math.max(1, Math.round((o.end - t) / 60000)))} 남음` : ''}${o.gcal ? ' · 캘린더' : ''}</small></div>`;
  });
  dues.forEach((it) => {
    const st = stageOf(leftMs(it) / HOUR);
    html += `<div class="tl-due is-${st}" style="top:${Math.max(0, Y(parseLocal(it.due))) - 9}px" data-edit="${it.id}"><i></i>${esc(it.title)} <em>${fmtHM(parseLocal(it.due))} 마감</em></div>`;
  });
  html += `${isToday ? `<div class="tl-now" style="top:${Y(t)}px"><span>${fmtHM(t)}</span></div>` : ''}</div>`;
  const liveNow = isToday ? occAll.filter((o) => o.start <= t && t < o.end) : [];
  const dd = new Date(d0);
  $('todayTitle').textContent = todayOff === 0 ? '오늘' : todayOff === 1 ? '내일' : todayOff === 2 ? '모레' : todayOff === -1 ? '어제' : `${dd.getMonth() + 1}/${dd.getDate()}(${WD[dd.getDay()]})`;
  $('todayKicker').textContent = todayOff === 0 ? 'TODAY' : `${dd.getMonth() + 1}/${dd.getDate()} (${WD[dd.getDay()]}) · ${todayOff > 0 ? `${todayOff}일 뒤` : `${-todayOff}일 전`}`;
  $('todayReset').hidden = isToday;
  const liveLine = liveNow.length
    ? `<div class="live-line"><i class="live-dot"></i><div><b>지금 진행 중</b>${liveNow.map((o) => `<span>${esc(o.title)} <em>${fmtMin(Math.max(1, Math.round((o.end - t) / 60000)))} 남음</em></span>`).join('')}</div></div>`
    : '';
  const allDayLine = allDays.length ? `<p class="allday-line"><b>머무는 일정·종일</b>${allDays.map((o) => `<span ${editAttr(o)}>${esc(o.title)}</span>`).join('')}</p>` : '';
  const tripLine = trips.length ? `<p class="trip-line">✈ ${esc(trips[0].title)} 중이에요</p>` : '';
  const pastLine = hiddenPast.length ? `<p class="past-line">지나간 일정 ${hiddenPast.length}개 · ${hiddenPast.map((o) => esc(o.title)).slice(0, 3).join(', ')}</p>` : '';
  $('today').innerHTML = liveLine + tripLine + allDayLine + pastLine + html;
  $('todayStats').innerHTML = `<span><b>${dues.length}</b>마감</span><span><b>${occAll.length + allDays.length}</b>일정</span>`;
  const nowEl = $('today').querySelector('.tl-now');
  if (nowEl && !renderToday.scrolled) {
    renderToday.scrolled = true;
  }
}


/* ---------------- 탭 ---------------- */
function setTab(k) {
  tab = k;
  save('tab', k);
  window.scrollTo({ top: 0 });
  render();
}

/* ---------------- 캘린더 탭 ---------------- */
const STATUS_LABEL = { done: '완료', skip: '안 함', wait: '결과 대기', open: '진행' };
function renderCalendar() {
  const t = now();
  if (calCursor == null) {
    const d = new Date(t);
    calCursor = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  }
  if (calSel == null) calSel = startOfDay(t);
  const first = new Date(calCursor);
  const gridStart = addDays(calCursor, -first.getDay());
  const rows = Math.ceil((first.getDay() + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7);
  const gridEnd = addDays(gridStart, rows * 7);
  const occ = occurrences(gridStart, gridEnd).filter(passFilter);
  const dls = deadlines().filter(passFilter).filter((it) => {
    const due = parseLocal(it.due);
    return due != null && due >= gridStart && due < gridEnd;
  });
  const byDay = {};
  const push = (k, v) => (byDay[k] = byDay[k] || []).push(v);
  for (const o of occ) {
    // 여러 날에 걸친 일정은 걸친 날마다 표시
    for (let d = startOfDay(o.start); d < o.end && d < gridEnd; d = addDays(d, 1)) push(dayKey(d), { type: 'ev', o, at: Math.max(o.start, d) });
  }
  for (const it of dls) push(dayKey(parseLocal(it.due)), { type: 'dl', it, at: parseLocal(it.due) });
  Object.values(byDay).forEach((arr) => arr.sort((a, b) => a.at - b.at));

  const chipHtml = (x) => {
    if (x.type === 'ev') return `<span class="cc cat-${x.o.cat}${isTrip(x.o) ? ' is-trip' : ''}">${isTrip(x.o) ? '✈ ' : ''}${esc(x.o.title)}</span>`;
    const st = x.it.status || 'open';
    const stage = st === 'open' ? stageOf(leftMs(x.it) / HOUR) : null;
    const bg = stage ? STAGES[stage].c1 : '#a7b2c1';
    return `<span class="cc cd${st !== 'open' ? ' is-finished' : ''}"><i style="background:${bg}"></i>${esc(x.it.title)}</span>`;
  };
  const today = dayKey(t);
  let cells = '';
  for (let i = 0; i < rows * 7; i++) {
    const d = addDays(gridStart, i);
    const k = dayKey(d);
    const dd = new Date(d);
    const list = byDay[k] || [];
    const out = dd.getMonth() !== first.getMonth();
    const dlCount = list.filter((x) => x.type === 'dl' && (x.it.status || 'open') === 'open').length;
    cells += `<button type="button" class="cday${out ? ' is-out' : ''}${k === today ? ' is-today' : ''}${startOfDay(d) === calSel ? ' is-sel' : ''}${dd.getDay() === 0 ? ' is-sun' : ''}${dd.getDay() === 6 ? ' is-sat' : ''}" data-cal-day="${startOfDay(d)}">
      <b>${dd.getDate()}${dlCount ? `<em>${dlCount}</em>` : ''}</b>
      <span class="cchips">${list.slice(0, 3).map(chipHtml).join('')}</span>
      ${list.length > 3 ? `<small>+${list.length - 3}</small>` : ''}
      <span class="cdots">${list.slice(0, 6).map((x) => `<i style="background:${x.type === 'ev' ? CAT_COLOR[x.o.cat] || '#1c457a' : (x.it.status || 'open') === 'open' ? STAGES[stageOf(leftMs(x.it) / HOUR)].c1 : '#a7b2c1'}"></i>`).join('')}</span>
    </button>`;
  }
  // 선택한 날 상세
  const selKey = dayKey(calSel);
  const sel = byDay[selKey] || [];
  const selRows = sel
    .map((x) => {
      if (x.type === 'ev') {
        const live = x.o.start <= t && t < x.o.end;
        return `<div class="cd-row cat-${x.o.cat}${live ? ' is-live' : ''}" ${editAttr(x.o)}><i class="bar"></i><div><b>${live ? '<i class="live-dot"></i>' : ''}${catIcon(x.o.cat, 13)} ${esc(x.o.title)}</b><small>${isTrip(x.o) ? '여러 날' : isAllDay(x.o) ? '종일' : `${fmtHM(x.o.start)}–${fmtHM(x.o.end)}`}${x.o.gcal ? ' · 구글 캘린더' : ''}${x.o.repeat ? ' · 반복' : ''}</small></div></div>`;
      }
      const it = x.it;
      const st = it.status || 'open';
      const stage = st === 'open' ? stageOf(leftMs(it) / HOUR) : null;
      return `<div class="cd-row is-dl${st !== 'open' ? ' is-finished' : ''}" data-edit="${it.id}"><i class="bar" style="background:${stage ? STAGES[stage].c1 : '#a7b2c1'}"></i><div><b>${catIcon(it.cat, 13)} ${esc(it.title)}</b><small>${fmtHM(x.at)} 마감 · ${st === 'open' ? fmtLeft(leftMs(it)) : STATUS_LABEL[st]}${it.company ? ` · ${esc(it.company)}` : ''}</small></div>${st === 'open' ? `<button type="button" class="ghost" data-done="${it.id}">완료</button>` : `<button type="button" class="ghost" data-reopen="${it.id}">되돌리기</button>`}</div>`;
    })
    .join('');
  const sd = new Date(calSel);
  const dlN = sel.filter((x) => x.type === 'dl').length;
  $('calView').innerHTML = `<div class="cal-layout">
    <section class="card cal-card">
      <div class="cal-head">
        <div><p class="kicker">CALENDAR</p><h2>${first.getFullYear()}년 ${first.getMonth() + 1}월</h2></div>
        <div class="cal-nav">
          <button type="button" class="ghost" data-cal-nav="-1" aria-label="이전 달">‹</button>
          <button type="button" class="ghost" data-cal-nav="0">오늘</button>
          <button type="button" class="ghost" data-cal-nav="1" aria-label="다음 달">›</button>
        </div>
      </div>
      <div class="cal-wd">${WD.map((w, i) => `<span class="${i === 0 ? 'is-sun' : i === 6 ? 'is-sat' : ''}">${w}</span>`).join('')}</div>
      <div class="cal-grid" style="--rows:${rows}">${cells}</div>
      <div class="cal-legend"><span><i style="background:#1c457a"></i>수업·일정</span><span><i style="background:#5b5bd6"></i>취활</span><span><i class="ring"></i>마감(색=급한 정도)</span><span><i style="background:#a7b2c1"></i>끝낸 마감</span></div>
    </section>
    <section class="card cal-detail">
      <div class="card-head"><div><p class="kicker">${sd.getFullYear()}.${pad2(sd.getMonth() + 1)}.${pad2(sd.getDate())}</p><h2>${sd.getMonth() + 1}월 ${sd.getDate()}일 ${WD[sd.getDay()]}요일 <small>${sel.length ? `일정 ${sel.length - dlN}개 · 마감 ${dlN}개` : '비어 있는 날이에요'}</small></h2></div></div>
      <div class="cd-list">${selRows || '<p class="empty">이 날은 아무것도 없어요.</p>'}</div>
      <div class="cd-add"><button type="button" class="btn" data-cal-add="deadline">＋ 마감 추가</button><button type="button" class="btn" data-cal-add="event">＋ 일정 추가</button></div>
    </section>
  </div>`;
}

/* ---------------- 기록 탭 (완료 · 못한 것 · 비율) ---------------- */
function statBuckets() {
  const t = now();
  const days = statPeriod === 'all' ? Infinity : Number(statPeriod);
  const from = days === Infinity ? -Infinity : t - days * DAY;
  const all = deadlines().filter(passFilter);
  const rows = [];
  let running = 0;
  for (const it of all) {
    const due = parseLocal(it.due);
    if (due == null) continue;
    const st = it.status || 'open';
    let k;
    if (st === 'done') k = 'done';
    else if (st === 'skip') k = 'skip';
    else if (st === 'wait') k = 'wait';
    else if (due < t) k = 'missed';
    else {
      running++;
      continue;
    }
    const rel = st === 'open' ? due : it.doneAt || due;
    if (rel < from || rel > t + DAY) continue;
    rows.push({ it, k, due, rel, late: k === 'done' && it.doneAt && it.doneAt > due });
  }
  return { rows, running };
}
const ST_META = {
  done: { label: '완료', color: '#00c471' },
  missed: { label: '놓침', color: '#e5484d' },
  skip: { label: '안 함', color: '#a7b2c1' },
  wait: { label: '결과 대기', color: '#f5a623' },
};
function donutSvg(counts, total, centerBig, centerSmall) {
  const R = 54;
  const C = 2 * Math.PI * R;
  let off = 0;
  const segs = ['done', 'wait', 'skip', 'missed']
    .filter((k) => counts[k] > 0)
    .map((k) => {
      const len = (counts[k] / total) * C;
      const el = `<circle class="dseg" cx="70" cy="70" r="${R}" fill="none" stroke="${ST_META[k].color}" stroke-width="18" stroke-dasharray="${Math.max(0, len - 2)} ${C - Math.max(0, len - 2)}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`;
      off += len;
      return el;
    })
    .join('');
  return `<svg class="donut" viewBox="0 0 140 140" role="img" aria-label="${centerSmall} ${centerBig}">
    <circle cx="70" cy="70" r="${R}" fill="none" stroke="#eef2f8" stroke-width="18"/>${segs}
    <text x="70" y="68" text-anchor="middle" font-size="28" font-weight="900" fill="#0b1f3a">${centerBig}</text>
    <text x="70" y="88" text-anchor="middle" font-size="11" font-weight="800" fill="#8b95a1">${centerSmall}</text>
  </svg>`;
}
function renderStats() {
  const t = now();
  const { rows, running } = statBuckets();
  const counts = { done: 0, missed: 0, skip: 0, wait: 0 };
  rows.forEach((r) => counts[r.k]++);
  const total = rows.length;
  const onTime = rows.filter((r) => r.k === 'done' && !r.late).length;
  const rate = total ? Math.round((counts.done / total) * 100) : 0;
  const onRate = counts.done ? Math.round((onTime / counts.done) * 100) : 0;

  // 카테고리별
  const cats = ['school', 'job', 'work', 'personal', 'project'];
  const catRows = cats
    .map((c) => {
      const rs = rows.filter((r) => r.it.cat === c);
      if (!rs.length) return '';
      const n = (k) => rs.filter((r) => r.k === k).length;
      const seg = (k) => (n(k) ? `<i style="width:${(n(k) / rs.length) * 100}%;background:${ST_META[k].color}" title="${ST_META[k].label} ${n(k)}"></i>` : '');
      return `<div class="cat-row"><span>${catIcon(c)} ${CATS[c].label}</span><div class="cat-bar">${seg('done')}${seg('wait')}${seg('skip')}${seg('missed')}</div><em>${Math.round((n('done') / rs.length) * 100)}%<small>${n('done')}/${rs.length}</small></em></div>`;
    })
    .join('');

  // 주간 추이 (최근 8주, 마감일 기준)
  const monday = (() => {
    const d = new Date(startOfDay(t));
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getTime();
  })();
  const weeks = Array.from({ length: 8 }, (_, i) => monday - (7 - i) * 7 * DAY);
  const allRows = (() => {
    const keep = statPeriod;
    statPeriod = 'all';
    const r = statBuckets().rows;
    statPeriod = keep;
    return r;
  })();
  const wk = weeks.map((w0) => {
    const rs = allRows.filter((r) => r.due >= w0 && r.due < w0 + 7 * DAY);
    return { w0, d: rs.filter((r) => r.k === 'done').length, m: rs.filter((r) => r.k === 'missed').length, o: rs.filter((r) => r.k === 'skip' || r.k === 'wait').length };
  });
  const maxW = Math.max(3, ...wk.map((w) => w.d + w.m + w.o));
  const wkBars = wk
    .map((w, i) => {
      const H = 110;
      const hh = (n) => (n / maxW) * H;
      const x = i * 44 + 8;
      let y = 124;
      const seg = (n, color) => {
        if (!n) return '';
        y -= hh(n);
        return `<rect x="${x}" y="${y}" width="28" height="${hh(n)}" rx="4" fill="${color}"/>`;
      };
      const d0 = new Date(w.w0);
      return `${seg(w.d, ST_META.done.color)}${seg(w.o, ST_META.skip.color)}${seg(w.m, ST_META.missed.color)}
        <text x="${x + 14}" y="140" text-anchor="middle" font-size="10" font-weight="700" fill="#8b95a1">${d0.getMonth() + 1}/${d0.getDate()}</text>
        ${w.d + w.m + w.o ? `<text x="${x + 14}" y="${y - 4}" text-anchor="middle" font-size="10" font-weight="800" fill="#3f5675">${w.d + w.m + w.o}</text>` : ''}`;
    })
    .join('');

  // 루틴 최근 14일
  const routines = items.filter((it) => it.kind === 'routine');
  const rtRows = routines
    .map((it) => {
      const set = new Set(it.doneDates || []);
      const cells = Array.from({ length: 14 }, (_, i) => {
        const k = dayKey(addDays(t, i - 13));
        return `<i class="${set.has(k) ? 'on' : ''}" title="${k}"></i>`;
      }).join('');
      const n = Array.from({ length: 14 }, (_, i) => set.has(dayKey(addDays(t, i - 13)))).filter(Boolean).length;
      return `<div class="rt-stat"><span>${esc(it.title)}</span><div class="rt-cells">${cells}</div><em>${Math.round((n / 14) * 100)}%</em></div>`;
    })
    .join('');

  // 목록
  const shown = rows.filter((r) => statStatus === 'all' || r.k === statStatus).sort((a, b) => b.rel - a.rel).slice(0, 60);
  const chip = (k, label, n) => `<button type="button" class="schip${statStatus === k ? ' is-on' : ''}" data-stat-status="${k}">${k !== 'all' ? `<i style="background:${ST_META[k].color}"></i>` : ''}${label}<em>${n}</em></button>`;
  const list = shown
    .map((r) => {
      const it = r.it;
      const badge = r.k === 'done' ? (r.late ? '<span class="bd late">지각 완료</span>' : '<span class="bd ok">기한 내</span>') : r.k === 'missed' ? `<span class="bd miss">${fmtLeft(t - r.due).replace(' 지남', '')} 지남</span>` : `<span class="bd">${ST_META[r.k].label}</span>`;
      const act =
        r.k === 'missed'
          ? `<button type="button" class="ghost" data-done="${it.id}">지금 완료</button><button type="button" class="ghost" data-skip="${it.id}">안 함</button>`
          : `<button type="button" class="ghost" data-reopen="${it.id}">되돌리기</button>`;
      return `<div class="st-row"><i class="dot" style="background:${ST_META[r.k].color}"></i><div class="st-main" data-edit="${it.id}"><b>${catIcon(it.cat, 13)} ${esc(it.title)}</b><small>마감 ${fmtMD(r.due)} ${fmtHM(r.due)}${r.k === 'done' && it.doneAt ? ` · 완료 ${fmtMD(it.doneAt)} ${fmtHM(it.doneAt)}` : ''}${it.company ? ` · ${esc(it.company)}` : ''}</small></div>${badge}<div class="st-act">${act}</div></div>`;
    })
    .join('');

  const periodBtn = (k, label) => `<button type="button" class="schip${statPeriod === k ? ' is-on' : ''}" data-stat-period="${k}">${label}</button>`;
  $('statsView').innerHTML = `<div class="stats-top">
      <div><p class="kicker">RECORD</p><h2>끝낸 것 · 놓친 것</h2></div>
      <div class="stat-periods">${periodBtn('7', '7일')}${periodBtn('30', '30일')}${periodBtn('90', '90일')}${periodBtn('all', '전체')}</div>
    </div>
    ${
      total
        ? `<div class="stats-grid">
      <section class="card stat-hero">
        ${donutSvg(counts, total, `${rate}%`, '완료율')}
        <div class="stat-legend">
          ${['done', 'missed', 'skip', 'wait'].map((k) => `<div><i style="background:${ST_META[k].color}"></i><span>${ST_META[k].label}</span><b>${counts[k]}</b></div>`).join('')}
          <p>마감이 지난 ${total}개 중 ${counts.done}개를 끝냈어요${running ? ` · 아직 진행 중 ${running}개` : ''}</p>
        </div>
      </section>
      <section class="card stat-ontime">
        <p class="kicker">ON TIME</p><h3>기한 안에 끝낸 비율</h3>
        <div class="ot-big">${counts.done ? `${onRate}<small>%</small>` : '–'}</div>
        <div class="ot-bar"><i style="width:${onRate}%"></i></div>
        <p class="ot-sub">완료 ${counts.done}개 중 기한 내 <b>${onTime}</b>개 · 지각 <b>${counts.done - onTime}</b>개</p>
      </section>
      <section class="card stat-cat"><p class="kicker">BY CATEGORY</p><h3>카테고리별 완료율</h3>${catRows || '<p class="empty">데이터가 없어요.</p>'}</section>
      <section class="card stat-weeks"><p class="kicker">WEEKLY</p><h3>주별 마감 결과 <small>최근 8주 · 마감일 기준</small></h3>
        <svg viewBox="0 0 360 148" class="wk-svg" role="img" aria-label="주별 마감 결과">${wkBars}</svg>
        <div class="stat-mini-legend"><span><i style="background:${ST_META.done.color}"></i>완료</span><span><i style="background:${ST_META.skip.color}"></i>안 함·대기</span><span><i style="background:${ST_META.missed.color}"></i>놓침</span></div>
      </section>
      ${rtRows ? `<section class="card stat-rt"><p class="kicker">ROUTINE</p><h3>루틴 최근 14일</h3>${rtRows}</section>` : ''}
    </div>`
        : `<section class="card"><p class="empty">이 기간에는 마감이 지난(또는 끝낸) 항목이 없어요.${running ? ` 진행 중인 마감은 ${running}개예요.` : ''}</p></section>`
    }
    <section class="card stat-list">
      <div class="card-head"><div><p class="kicker">LOG</p><h2>작업 기록 <small>눌러서 수정 · 놓친 건 바로 완료 처리할 수 있어요</small></h2></div></div>
      <div class="stat-chips">${chip('all', '전체', total)}${chip('done', '완료', counts.done)}${chip('missed', '놓침', counts.missed)}${chip('skip', '안 함', counts.skip)}${chip('wait', '결과 대기', counts.wait)}</div>
      <div class="st-list">${list || '<p class="empty">해당하는 기록이 없어요.</p>'}</div>
    </section>`;
}

/* 루틴 */
const dayKey = (t) => toLocalIso(new Date(t)).slice(0, 10);
function streakOf(it) {
  const set = new Set(it.doneDates || []);
  let s = 0;
  let t = now();
  if (!set.has(dayKey(t))) t = addDays(t, -1);
  while (set.has(dayKey(t))) {
    s++;
    t = addDays(t, -1);
  }
  return s;
}
function renderRoutines() {
  const list = items.filter((it) => it.kind === 'routine');
  const today = dayKey(now());
  $('routines').innerHTML =
    list
      .map((it) => {
        const done = (it.doneDates || []).includes(today);
        const dots = Array.from({ length: 7 }, (_, i) => {
          const k = dayKey(addDays(now(), i - 6));
          return `<i class="${(it.doneDates || []).includes(k) ? 'on' : ''}"></i>`;
        }).join('');
        const s = streakOf(it);
        return `<div class="rt${done ? ' is-done' : ''}">
          <button type="button" class="rt-check" data-routine="${it.id}" aria-label="${esc(it.title)} 오늘 체크">${done ? '✓' : ''}</button>
          <span class="rt-title" data-edit="${it.id}">${esc(it.title)}</span>
          <span class="rt-dots">${dots}</span>
          <span class="rt-streak">${s ? `🔥${s}` : ''}</span>
        </div>`;
      })
      .join('') + `<button type="button" class="ghost add-line" data-add="routine">＋ 루틴 추가</button>`;
}

/* 받은 후보 */
function renderInbox() {
  const list = inbox.items || [];
  $('inboxCard').hidden = !G.isConnected() && !list.length;
  $('inbox').innerHTML = list.length
    ? list
        .map((c) => {
          const t = parseLocal(c.due || c.start);
          const st = c.due ? stageOf((t - now()) / HOUR) : 'far';
          const conflict = conflictNote(c);
          return `<div class="ib">
            <i style="background:${STAGES[st].c1}"></i>
            <div class="ib-main"><b>${catIcon(c.cat, 12)} ${esc(c.company ? c.company + ' · ' : '')}${esc(c.title)}</b>
            <small>${c.due ? '마감' : '일정'} ${fmtMD(t)} ${fmtHM(t)} · ${esc((c.from || '').slice(0, 30))}</small>
            ${conflict ? `<em class="warn-chip">${esc(conflict)}</em>` : ''}</div>
            <div class="ib-btns"><button type="button" class="mini blue" data-ib-add="${c.cid}">추가</button><button type="button" class="mini" data-ib-skip="${c.cid}">무시</button></div>
          </div>`;
        })
        .join('')
    : `<p class="empty">${G.isConnected() ? '새로 찾은 일정이 없어요.' : ''}</p>`;
}
function conflictNote(c) {
  const t = parseLocal(c.start || c.due);
  if (!t) return '';
  const s = c.start ? t : t - HOUR;
  const e = c.end ? parseLocal(c.end) : t;
  const hit = occurrences(s - 1, e + 1).find((o) => o.start < e && o.end > s);
  return hit ? `${hit.title}과 겹침` : '';
}

/* 취활 흐름 */
function renderPipeline() {
  const jobs = items.filter((it) => it.cat === 'job' && (it.kind === 'deadline' || it.kind === 'event'));
  const byCo = new Map();
  for (const it of jobs) {
    const key = (it.company || it.title).trim();
    if (!byCo.has(key)) byCo.set(key, []);
    byCo.get(key).push(it);
  }
  if (!byCo.size) {
    $('pipeline').innerHTML = '<p class="empty">취활 항목에 회사와 전형 단계를 넣으면 회사별 흐름이 보여요.</p>';
    return;
  }
  const cos = [...byCo.entries()].map(([name, list]) => {
    const best = Math.max(0, ...list.map((x) => stageIdx(x.stage)).filter((x) => x >= 0));
    const open = list.filter((x) => x.kind === 'deadline' ? (x.status || 'open') === 'open' || x.status === 'wait' : parseLocal(x.end || x.start) > now());
    const closed = !open.length && list.some((x) => x.status === 'skip');
    const next = open
      .map((x) => parseLocal(x.due || x.start))
      .filter((x) => x >= now())
      .sort((a, b) => a - b)[0];
    return { name, best, closed, next };
  });
  const reached = JOB_STAGES.map((_, i) => cos.filter((c) => c.best >= i));
  const max = Math.max(1, reached[0].length);
  const W = 330;
  const H = 150;
  const bw = W / JOB_STAGES.length;
  const cy = 66;
  const scale = (n) => (n / max) * 84;
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="pipe">`;
  JOB_STAGES.forEach(([, label], i) => {
    const all = reached[i].length;
    const act = reached[i].filter((c) => !c.closed).length;
    const hA = Math.max(all ? 6 : 2, scale(all));
    const x = i * bw + 8;
    if (i > 0) {
      const pa = Math.max(reached[i - 1].length ? 6 : 2, scale(reached[i - 1].length));
      svg += `<path d="M${x - bw + 30} ${cy - pa / 2} C${x - 8} ${cy - pa / 2} ${x - 14} ${cy - hA / 2} ${x} ${cy - hA / 2} L${x} ${cy + hA / 2} C${x - 14} ${cy + hA / 2} ${x - 8} ${cy + pa / 2} ${x - bw + 30} ${cy + pa / 2}Z" fill="#3182f6" opacity="${0.18 + i * 0.06}"/>`;
    }
    const hAct = all ? (act / all) * hA : 0;
    svg += `<rect x="${x}" y="${cy - hA / 2}" width="30" height="${hA}" rx="7" fill="#c3ccd8"/>`;
    if (hAct) svg += `<rect x="${x}" y="${cy - hA / 2}" width="30" height="${hAct}" rx="7" fill="#0b1f3a"/>`;
    svg += `<text x="${x + 15}" y="${cy - hA / 2 - 6}" text-anchor="middle" font-size="12" font-weight="900" fill="#0b1f3a">${all}</text>
      <text x="${x + 15}" y="${cy + 66}" text-anchor="middle" font-size="11" font-weight="800" fill="#3f5675">${label}</text>`;
  });
  svg += '</svg>';
  const active = cos.filter((c) => !c.closed).sort((a, b) => (a.next || Infinity) - (b.next || Infinity));
  const closedN = cos.length - active.length;
  const chips = active
    .slice(0, 12)
    .map((c) => {
      const st = c.next ? stageOf((c.next - now()) / HOUR) : null;
      return `<span class="co"><i style="background:${st ? STAGES[st].c1 : '#c3ccd8'}"></i>${esc(c.name)}<em>${JOB_STAGES[c.best][1]}</em></span>`;
    })
    .join('');
  $('pipeline').innerHTML = `${svg}<p class="hint">막대 높이 = 그 단계까지 간 회사 수 · 남색은 진행 중, 회색은 정리됨(${closedN}곳)</p><div class="cos">${chips}</div>`;
}

/* 프로젝트 */
function renderProjects() {
  const list = items.filter((it) => it.kind === 'project');
  $('projects').innerHTML =
    list
      .map((it) => {
        const days = Math.floor((now() - (it.lastTouched || it.createdAt || now())) / DAY);
        const lv = Math.max(0.04, 1 - days / 14);
        const touched = days <= 0;
        return `<div class="pj">
          ${vessel(lv, 'far', { w: 54, h: 64, label: '', dim: 0.35 + 0.65 * lv })}
          <div class="pj-main"><b data-edit="${it.id}">${esc(it.title)}</b>
            <small>${touched ? '오늘 손댔어요' : `${days}일째 안 건드림`}${it.note ? ` · ${esc(it.note.slice(0, 30))}` : ''}</small></div>
          <button type="button" class="mini${touched ? '' : ' blue'}" data-touch="${it.id}">${touched ? '✓ 오늘' : '오늘 작업함'}</button>
        </div>`;
      })
      .join('') + `<button type="button" class="ghost add-line" data-add="project">＋ 프로젝트 추가</button>`;
}

/* ---------------- 매초 갱신 ---------------- */
let lastFull = 0;
function tick() {
  const t = now();
  document.querySelectorAll('[data-cd]').forEach((el) => {
    el.innerHTML = fmtClock(Number(el.dataset.cd) - t);
  });
  if (t - lastFull > 30000 || stageChanged()) {
    lastFull = t;
    render();
  }
  checkNotifications();
}
let lastStageSig = '';
function stageChanged() {
  const sig = openDeadlines()
    .map((it) => stageOf(leftMs(it) / HOUR)[0])
    .join('');
  if (sig !== lastStageSig) {
    lastStageSig = sig;
    return true;
  }
  return false;
}

/* ---------------- 알림 ---------------- */
function checkNotifications() {
  if (!settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  const sent = load('notified', {});
  let changed = false;
  for (const it of openDeadlines()) {
    const h = leftMs(it) / HOUR;
    for (const th of [24, 3]) {
      const key = `${it.id}:${th}:${it.due}`;
      if (h > 0 && h <= th && !sent[key]) {
        sent[key] = Date.now();
        changed = true;
        try {
          new Notification(`⏳ ${th === 3 ? '3시간' : '24시간'} 안에 마감`, { body: `${it.company ? it.company + ' · ' : ''}${it.title} — ${fmtMD(parseLocal(it.due))} ${fmtHM(parseLocal(it.due))}`, icon: '../logos/flow_app_icon.svg' });
        } catch {
          /* 일부 모바일 브라우저는 페이지 알림 미지원 */
        }
      }
    }
  }
  if (changed) save('notified', sent);
}

/* ---------------- 토스트 ---------------- */
let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3200);
}

/* ---------------- 항목 편집 ---------------- */
function fillCatSelect(kind) {
  const keys = kind === 'event' || kind === 'deadline' ? ['school', 'job', 'work', 'personal', 'project'] : [];
  $('catSelect').innerHTML = keys.map((k) => `<option value="${k}">${CATS[k].label}</option>`).join('');
}
function setKind(kind) {
  editKind = kind;
  document.querySelectorAll('#kindSeg button').forEach((b) => b.classList.toggle('is-on', b.dataset.kind === kind));
  const cur = $('catSelect').value;
  fillCatSelect(kind);
  if (cur && [...$('catSelect').options].some((o) => o.value === cur)) $('catSelect').value = cur;
  $('catSelect').closest('.field').hidden = kind === 'routine' || kind === 'project';
  document.querySelectorAll('#itemForm [data-show]').forEach((el) => (el.hidden = el.dataset.show !== kind));
  syncCatFields();
}
function syncCatFields() {
  const cat = $('catSelect').value;
  document.querySelectorAll('#itemForm [data-show-cat]').forEach((el) => (el.hidden = !(el.dataset.showCat === cat && (editKind === 'deadline' || editKind === 'event'))));
}
function openItem(it, presetKind, presetDay) {
  const f = $('itemForm');
  f.reset();
  editingId = it?.id || null;
  $('itemDialogTitle').textContent = it ? '항목 수정' : '항목 추가';
  $('deleteItem').hidden = !it;
  $('deleteItem').textContent = it?.gid && gDraft?.id === it.id ? 'flow에서 숨기기' : '삭제';
  $('gcalNote').hidden = !it?.gid;
  $('repeatDays').innerHTML = WD.map((w, i) => `<label><input type="checkbox" value="${i}" ${it?.repeat?.includes(i) ? 'checked' : ''}><span>${w}</span></label>`).join('');
  const kind = it?.kind || presetKind || 'deadline';
  fillCatSelect(kind);
  setKind(kind);
  if (it) {
    f.title.value = it.title || '';
    if (it.cat && [...$('catSelect').options].some((o) => o.value === it.cat)) f.cat.value = it.cat;
    f.due.value = it.due || '';
    f.est.value = it.est || '';
    f.start.value = it.start || '';
    f.end.value = it.end || '';
    f.company.value = it.company || '';
    f.stage.value = it.stage || '';
    f.link.value = it.link || '';
    f.note.value = it.note || '';
    f.status.value = it.status || 'open';
  } else {
    const t = new Date(now() + DAY);
    t.setHours(23, 59, 0, 0);
    f.due.value = toLocalIso(t);
    const s = new Date(now() + HOUR);
    s.setMinutes(0, 0, 0);
    f.start.value = toLocalIso(s);
    f.end.value = toLocalIso(new Date(s.getTime() + HOUR));
    if (filter !== 'all' && [...$('catSelect').options].some((o) => o.value === filter)) f.cat.value = filter;
    if (presetDay) {
      const k = dayKey(presetDay);
      f.due.value = `${k}T23:59`;
      f.start.value = `${k}T09:00`;
      f.end.value = `${k}T10:00`;
    }
  }
  syncCatFields();
  $('itemDialog').showModal();
  setTimeout(() => f.title.focus(), 30);
}
$('kindSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-kind]');
  if (b) setKind(b.dataset.kind);
});
$('catSelect').addEventListener('change', syncCatFields);
$('itemForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const base = (editingId && (items.find((x) => x.id === editingId) || (gDraft?.id === editingId ? gDraft : null))) || { id: uid(), createdAt: now() };
  // 원래 있던 정보(시간표 종료일·학기·출처·구글 연결 등)는 그대로 두고 폼에 있는 값만 덮어쓴다
  const it = { ...base, id: base.id, createdAt: base.createdAt || now(), kind: editKind, title: f.title.value.trim() };
  delete it.repeat;
  if (!it.title) return;
  if (editKind === 'routine') {
    Object.assign(it, { cat: 'routine', doneDates: base.doneDates || [] });
  } else if (editKind === 'project') {
    Object.assign(it, { cat: 'project', lastTouched: base.lastTouched || now(), note: f.note.value.trim() });
  } else {
    it.cat = f.cat.value || 'personal';
    it.link = f.link.value.trim();
    it.note = f.note.value.trim();
    if (it.cat === 'job') {
      it.company = f.company.value.trim();
      it.stage = f.stage.value || null;
    }
    if (editKind === 'deadline') {
      if (!parseLocal(f.due.value)) return toast('마감 일시를 넣어 주세요');
      it.due = f.due.value;
      it.est = Number(f.est.value) || 0;
      it.status = f.status.value || 'open';
      if (it.status !== 'open') it.doneAt = base.doneAt || Date.now();
      if (base.due && base.due !== it.due && it.status === 'open') it.createdAt = now(); // 마감이 바뀌면 물통을 새로 채운다
    } else {
      if (!parseLocal(f.start.value)) return toast('시작 시간을 넣어 주세요');
      it.start = f.start.value;
      it.end = parseLocal(f.end.value) > parseLocal(f.start.value) ? f.end.value : toLocalIso(new Date(parseLocal(f.start.value) + HOUR));
      const rep = [...$('repeatDays').querySelectorAll('input:checked')].map((x) => Number(x.value));
      if (rep.length) it.repeat = rep;
    }
  }
  if (base.sample) it.sample = true;
  const exists = editingId && items.some((x) => x.id === editingId);
  items = exists ? items.map((x) => (x.id === editingId ? it : x)) : [...items, it];
  gDraft = null;
  persist();
  $('itemDialog').close();
  render();
  toast(exists ? '수정했어요' : base.gid ? '구글 일정을 flow에서 고쳤어요' : '추가했어요');
});
$('deleteItem').onclick = () => {
  if (!editingId) return;
  if (gDraft?.id === editingId) {
    if (!confirm(`'${gDraft.title}'을(를) flow에서 숨길까요? (구글 캘린더 원본은 그대로예요)`)) return;
    settings = { ...settings, hiddenGid: [...new Set([...(settings.hiddenGid || []), gDraft.gid])] };
    save('settings', settings);
    gDraft = null;
    $('itemDialog').close();
    render();
    return toast('flow에서 숨겼어요');
  }
  const it = items.find((x) => x.id === editingId);
  if (!confirm(`'${it?.title}'을(를) 지울까요?`)) return;
  items = items.filter((x) => x.id !== editingId);
  persist();
  $('itemDialog').close();
  render();
  toast('지웠어요');
};

/* ---------------- 붙여넣기 ---------------- */
function renderPastePreview() {
  pasteRows = extractItems($('pasteInput').value, new Date(now())).map((r, i) => ({ ...r, pid: i, on: true }));
  $('pastePreview').innerHTML = pasteRows.length
    ? pasteRows
        .map((r) => {
          const t = parseLocal(r.due || r.start);
          const st = r.due ? stageOf((t - now()) / HOUR) : 'far';
          return `<label class="pv">
            <input type="checkbox" data-pid="${r.pid}" checked>
            <i style="background:${STAGES[st].c1}"></i>
            <span class="pv-main">
              <input class="pv-title" data-pid-title="${r.pid}" value="${esc(r.title)}">
              <small>${catIcon(r.cat, 12)} ${CATS[r.cat].label} · ${r.kind === 'deadline' ? '마감' : '일정'} ${fmtMD(t)} ${fmtHM(t)}${r.end ? `–${fmtHM(parseLocal(r.end))}` : ''}${r.company ? ` · ${esc(r.company)}` : ''}${r.stage ? ` · ${JOB_STAGES[stageIdx(r.stage)][1]}` : ''}${r.hasTime ? '' : ' · 시간 없음→23:59'}</small>
            </span>
            <select data-pid-cat="${r.pid}">${['school', 'job', 'work', 'personal', 'project'].map((k) => `<option value="${k}"${k === r.cat ? ' selected' : ''}>${CATS[k].label}</option>`).join('')}</select>
          </label>`;
        })
        .join('')
    : $('pasteInput').value.trim()
      ? '<p class="empty">날짜를 못 찾았어요. "12/10 23:59", "12월 10일 오후 3시", "2026/12/10(水)" 같은 표기가 있어야 해요.</p>'
      : '';
  $('pasteCount').textContent = pasteRows.length ? `${pasteRows.length}개 찾음` : '';
  $('pasteApply').disabled = !pasteRows.length;
}
$('pasteInput').addEventListener('input', renderPastePreview);
$('pastePreview').addEventListener('change', (e) => {
  const pid = e.target.dataset.pid ?? e.target.dataset.pidCat;
  const r = pasteRows.find((x) => String(x.pid) === String(pid));
  if (!r) return;
  if (e.target.dataset.pid != null) r.on = e.target.checked;
  if (e.target.dataset.pidCat != null) r.cat = e.target.value;
});
$('pastePreview').addEventListener('input', (e) => {
  const r = pasteRows.find((x) => String(x.pid) === e.target.dataset.pidTitle);
  if (r) r.title = e.target.value;
});
$('pasteApply').onclick = () => {
  const add = pasteRows.filter((r) => r.on).map((r) => toItem(r, 'paste'));
  items = [...items, ...add];
  persist();
  $('pasteDialog').close();
  render();
  toast(`${add.length}개 추가했어요`);
};
function toItem(r, source) {
  const it = { id: uid(), createdAt: now(), kind: r.kind, cat: r.cat, title: r.title.trim() || '일정', source };
  if (r.kind === 'deadline') Object.assign(it, { due: r.due, status: 'open', est: r.cat === 'job' && r.stage === 'test' ? 60 : r.cat === 'job' ? 90 : 60 });
  else Object.assign(it, { start: r.start, end: r.end });
  if (r.cat === 'job') Object.assign(it, { company: r.company || '', stage: r.stage || null });
  if (r.link) it.link = r.link;
  return it;
}


/* ---------------- 시간표(고정 일정) ---------------- */
let ttRows = [];
const TT_CATS = [['school', '수업'], ['work', '근로'], ['personal', '약속·기타'], ['job', '취활']];
function ttBlank() {
  return { on: true, title: '', place: '', days: [], start: '09:00', end: '10:30', cat: 'school' };
}
function ttDup(r) {
  return (items || []).some((it) => it.kind === 'event' && it.repeat?.length && it.title === r.title && (it.start || '').slice(11, 16) === r.start && r.days.every((d) => it.repeat.includes(d)));
}
function renderTT() {
  $('ttRows').innerHTML = ttRows.length
    ? ttRows
        .map(
          (r, i) => `<div class="tt-row${r.on ? '' : ' is-off'}${r.unsure ? ' is-unsure' : ''}" data-i="${i}">
      <label class="tt-on"><input type="checkbox" data-f="on" ${r.on ? 'checked' : ''}></label>
      <input class="tt-title" data-f="title" value="${esc(r.title)}" placeholder="과목·일정 이름">
      <div class="tt-days">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button type="button" class="${r.days.includes(d) ? 'on' : ''}" data-day="${d}">${WD[d]}</button>`).join('')}</div>
      <div class="tt-time"><input type="time" data-f="start" value="${r.start}"><span>~</span><input type="time" data-f="end" value="${r.end}"></div>
      <select data-f="cat">${TT_CATS.map(([k, l]) => `<option value="${k}" ${r.cat === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <input class="tt-place" data-f="place" value="${esc(r.place || '')}" placeholder="장소 (선택)">
      <button type="button" class="tt-del" data-del="1" aria-label="이 줄 삭제">✕</button>
      ${ttDup(r) ? '<em class="tt-dup">이미 비슷한 일정이 있어요</em>' : ''}
    </div>`,
        )
        .join('')
    : '<p class="empty">캡처를 올리거나 한 줄을 직접 추가하세요.</p>';
  const n = ttRows.filter((r) => r.on && r.title.trim() && r.days.length && r.start < r.end).length;
  $('ttCount').textContent = ttRows.length ? `${n}개 추가 가능` : '';
  $('ttApply').disabled = !n;
  renderTTPreview();
}
/* 인식 결과를 시간표 모양으로 다시 그려서 원본 캡처와 나란히 보여준다 */
let ttImgUrl = '';
// 과목마다 확실히 다른 색. 채도는 낮추고(연한 바탕 + 진한 왼쪽 선 + 진한 글씨) hydro의 파랑을 첫 색으로
const TT_PAL = [
  ['#e7f0ff', '#1b64da', '#0e3a80'],
  ['#e2f6f4', '#0f9b8e', '#0a4a44'],
  ['#efeaff', '#6e56cf', '#33246e'],
  ['#fff0e6', '#e07a2e', '#6b330a'],
  ['#e6f6ea', '#2f9e55', '#144a27'],
  ['#ffe9f0', '#d6457a', '#6b1636'],
  ['#fff7dc', '#c99a00', '#5e4700'],
  ['#e3f4fb', '#0b8fc4', '#06415c'],
  ['#eef0f5', '#4a5d7a', '#1f2a3d'],
];
let ttColorMap = new Map();
const ttColor = (t) => {
  const k = t.trim();
  if (!ttColorMap.has(k)) ttColorMap.set(k, TT_PAL[ttColorMap.size % TT_PAL.length]);
  return ttColorMap.get(k);
};
function renderTTPreview() {
  const el = $('ttPreview');
  const toM = (t) => (/^\d\d:\d\d$/.test(t || '') ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
  const rs = ttRows.map((r, i) => ({ r, i, s: toM(r.start), e: toM(r.end) })).filter((x) => x.r.title.trim() && x.r.days.length && x.s != null && x.e != null && x.e > x.s);
  if (!rs.length && !ttImgUrl) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  ttColorMap = new Map(); // 목록 순서대로 과목마다 다른 색
  ttRows.forEach((r) => r.title.trim() && ttColor(r.title));
  const order = [1, 2, 3, 4, 5, 6, 0];
  const used = new Set(rs.flatMap((x) => x.r.days));
  const cols = order.filter((d) => d >= 1 && d <= 5 ? true : used.has(d));
  const h0 = rs.length ? Math.min(9, Math.floor(Math.min(...rs.map((x) => x.s)) / 60)) : 9;
  const h1 = rs.length ? Math.max(18, Math.ceil(Math.max(...rs.map((x) => x.e)) / 60)) : 18;
  const PX = 30; // 1시간 높이
  const hours = [];
  for (let h = h0; h < h1; h++) hours.push(h);
  const blocks = rs
    .flatMap((x) =>
      x.r.days
        .filter((d) => cols.includes(d))
        .map((d) => {
          const ci = cols.indexOf(d);
          const top = ((x.s - h0 * 60) / 60) * PX;
          const ht = ((x.e - x.s) / 60) * PX;
          return `<button type="button" class="ttp-b${x.r.on ? '' : ' is-off'}${x.r.unsure ? ' is-unsure' : ''}" data-ttp="${x.i}" style="left:calc(${ci} * 100% / ${cols.length} + 1px);width:calc(100% / ${cols.length} - 2px);top:${top}px;height:${ht - 1}px;--bg:${ttColor(x.r.title)[0]};--ac:${ttColor(x.r.title)[1]};--tx:${ttColor(x.r.title)[2]}" title="${esc(x.r.title)} ${x.r.start}~${x.r.end}"><b>${esc(x.r.title)}</b>${ht > 34 ? `<small>${x.r.start}</small>` : ''}${ht > 52 && x.r.place ? `<small>${esc(x.r.place)}</small>` : ''}</button>`;
        }),
    )
    .join('');
  const grid = `<div class="ttp-grid">
    <div class="ttp-head" style="grid-template-columns:22px repeat(${cols.length}, 1fr)"><span></span>${cols.map((d) => `<span>${WD[d]}</span>`).join('')}</div>
    <div class="ttp-body" style="height:${hours.length * PX}px">
      <div class="ttp-axis">${hours.map((h) => `<span style="height:${PX}px">${h > 12 ? h - 12 : h}</span>`).join('')}</div>
      <div class="ttp-cols" style="background-size:100% ${PX}px, calc(100% / ${cols.length}) 100%">${blocks}</div>
    </div></div>`;
  el.innerHTML = `<div class="ttp-pane"><h4>인식한 시간표 <small>칸을 누르면 아래 줄로 이동</small></h4>${grid}</div>${ttImgUrl ? `<div class="ttp-pane"><h4>올린 캡처</h4><img class="ttp-img" src="${ttImgUrl}" alt="올린 시간표 캡처"></div>` : ''}`;
}
$('ttPreview').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ttp]');
  if (!b) return;
  const row = $('ttRows').querySelector(`.tt-row[data-i="${b.dataset.ttp}"]`);
  if (!row) return;
  row.scrollIntoView({ behavior: 'smooth', block: 'center' });
  row.classList.remove('is-flash');
  void row.offsetWidth;
  row.classList.add('is-flash');
  row.querySelector('.tt-title')?.focus({ preventScroll: true });
});
function applyTerm(x) {
  $('ttTerm').value = x.name;
  const t = new Date(now());
  const monday = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7));
  $('ttFrom').value = x.from || dayKey(monday.getTime());
  $('ttUntil').value = x.until || '';
}
function renderTerms() {
  const terms = settings.terms || [];
  const name = $('ttTerm').value.trim();
  $('ttTerms').innerHTML =
    terms
      .map((x, i) => `<span class="tt-term${x.name === name ? ' on' : ''}"><button type="button" data-term="${i}"><b>${esc(x.name)}</b><small>${x.from ? x.from.slice(5).replace('-', '/') : '지금'} ~ ${x.until ? x.until.slice(2).replace(/-/g, '.') : '계속'}</small></button><i data-term-del="${i}" role="button" aria-label="${esc(x.name)} 기간 삭제">✕</i></span>`)
      .join('') || '<small class="hint">아직 저장된 학기가 없어요. 이름과 기간을 넣고 추가하면 다음에 한 번에 고를 수 있어요.</small>';
  // 이미 등록한 시간표
  const groups = new Map();
  (items || []).filter((it) => it.source === 'timetable').forEach((it) => groups.set(it.term || '시간표', (groups.get(it.term || '시간표') || 0) + 1));
  $('ttSaved').innerHTML = groups.size
    ? `<h4>등록된 시간표</h4>${[...groups].map(([n, c]) => `<div class="tt-saved-row"><span><b>${esc(n)}</b> · 일정 ${c}개</span><button type="button" class="ghost" data-term-clear="${esc(n)}">전부 지우기</button></div>`).join('')}`
    : '';
}
function openTimetable() {
  ttRows = [];
  if (ttImgUrl) URL.revokeObjectURL(ttImgUrl);
  ttImgUrl = '';
  const t = new Date(now());
  const monday = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7));
  $('ttFrom').value = dayKey(monday.getTime());
  $('ttUntil').value = '';
  $('ttTerm').value = '';
  const today = dayKey(now());
  const cur = (settings.terms || []).find((x) => (!x.from || x.from <= today) && (!x.until || x.until >= today));
  if (cur) applyTerm(cur);
  renderTerms();
  $('ttStatus').hidden = true;
  $('ttWarns').hidden = true;
  ttRows.push(ttBlank());
  renderTT();
  $('ttDialog').showModal();
}
async function ttHandleFile(file) {
  if (!file || !file.type.startsWith('image/')) return toast('이미지 파일을 올려 주세요');
  if (ttImgUrl) URL.revokeObjectURL(ttImgUrl);
  ttImgUrl = URL.createObjectURL(file);
  renderTTPreview();
  const st = $('ttStatus');
  st.hidden = false;
  st.classList.remove('is-err');
  st.textContent = '불러오는 중…';
  try {
    const { recognizeTimetable } = await import('./timetable.js?v=20261209-g4');
    const { rows, warnings } = await recognizeTimetable(file, (m) => (st.textContent = m));
    const existing = ttRows.filter((r) => r.title.trim());
    ttRows = [...existing, ...rows.map((r) => ({ on: true, title: r.title, place: r.place, days: r.days, start: r.start, end: r.end, cat: /근로|알바/.test(r.title) ? 'work' : 'school', unsure: r.unsure }))];
    st.textContent = `${rows.length}개 수업을 찾았어요. 요일·시간·이름이 맞는지 확인하고 고쳐 주세요.`;
    const w = $('ttWarns');
    w.hidden = !warnings.length;
    w.innerHTML = warnings.map((x) => `<li>⚠ ${esc(x)}</li>`).join('');
    renderTT();
  } catch (err) {
    st.classList.add('is-err');
    st.textContent = `인식에 실패했어요: ${err.message || err}. 아래에서 직접 입력할 수도 있어요.`;
  }
}
$('ttBtn').onclick = openTimetable;
$('ttTerm').addEventListener('input', renderTerms);
$('ttTerms').addEventListener('click', (e) => {
  const del = e.target.closest('[data-term-del]');
  if (del) {
    settings = { ...settings, terms: settings.terms.filter((_, i) => i !== Number(del.dataset.termDel)) };
    save('settings', settings);
    return renderTerms();
  }
  const b = e.target.closest('[data-term]');
  if (b) {
    applyTerm(settings.terms[Number(b.dataset.term)]);
    renderTerms();
  }
});
$('ttSaved').addEventListener('click', (e) => {
  const b = e.target.closest('[data-term-clear]');
  if (!b) return;
  if (b.dataset.armed !== '1') {
    b.dataset.armed = '1';
    b.textContent = '정말 지울까요? 한 번 더';
    return;
  }
  const n = b.dataset.termClear;
  const before = items.length;
  items = items.filter((it) => !(it.source === 'timetable' && (it.term || '시간표') === n));
  persist();
  render();
  renderTerms();
  toast(`${n} 일정 ${before - items.length}개를 지웠어요`);
});
$('ttDrop').addEventListener('click', () => $('ttFile').click());
$('ttDrop').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') $('ttFile').click();
});
$('ttFile').addEventListener('change', (e) => {
  ttHandleFile(e.target.files?.[0]);
  e.target.value = '';
});
$('ttDrop').addEventListener('dragover', (e) => {
  e.preventDefault();
  $('ttDrop').classList.add('is-over');
});
$('ttDrop').addEventListener('dragleave', () => $('ttDrop').classList.remove('is-over'));
$('ttDrop').addEventListener('drop', (e) => {
  e.preventDefault();
  $('ttDrop').classList.remove('is-over');
  ttHandleFile(e.dataTransfer.files?.[0]);
});
document.addEventListener('paste', (e) => {
  if (!$('ttDialog').open) return;
  const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
  if (f) {
    e.preventDefault();
    ttHandleFile(f);
  }
});
$('ttAddRow').onclick = () => {
  ttRows.push(ttBlank());
  renderTT();
};
$('ttRows').addEventListener('input', (e) => {
  const row = e.target.closest('.tt-row');
  const f = e.target.dataset.f;
  if (!row || !f) return;
  const r = ttRows[Number(row.dataset.i)];
  r[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (f === 'title') r.unsure = false;
  row.classList.toggle('is-off', !r.on);
  const n = ttRows.filter((x) => x.on && x.title.trim() && x.days.length && x.start < x.end).length;
  $('ttCount').textContent = `${n}개 추가 가능`;
  $('ttApply').disabled = !n;
});
$('ttRows').addEventListener('click', (e) => {
  const row = e.target.closest('.tt-row');
  if (!row) return;
  const i = Number(row.dataset.i);
  const day = e.target.closest('[data-day]');
  if (day) {
    const d = Number(day.dataset.day);
    const r = ttRows[i];
    r.days = r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d];
    return renderTT();
  }
  if (e.target.closest('[data-del]')) {
    ttRows.splice(i, 1);
    renderTT();
  }
});
$('ttApply').onclick = () => {
  const from = parseLocal($('ttFrom').value) ?? startOfDay(now());
  const until = $('ttUntil').value ? `${$('ttUntil').value}T23:59` : undefined;
  const termName = $('ttTerm').value.trim();
  const add = ttRows
    .filter((r) => r.on && r.title.trim() && r.days.length && r.start < r.end && !ttDup(r))
    .map((r) => {
      // 시작일 이후 처음 오는 선택 요일 날짜를 첫 발생일로 둔다
      let d = from;
      for (let k = 0; k < 7 && !r.days.includes(new Date(d).getDay()); k++) d = addDays(d, 1);
      const k = dayKey(d);
      const it = { id: uid(), createdAt: now(), kind: 'event', cat: r.cat, title: r.title.trim(), start: `${k}T${r.start}`, end: `${k}T${r.end}`, repeat: [...r.days].sort(), source: 'timetable' };
      if (until) it.until = until;
      if (termName) it.term = termName;
      if (r.place?.trim()) it.note = r.place.trim();
      return it;
    });
  if (!add.length) return toast('추가할 새 일정이 없어요 (이미 있는 건 건너뛰어요)');
  items = [...(items || []), ...add];
  persist();
  if (termName) {
    const rec = { name: termName, from: $('ttFrom').value, until: $('ttUntil').value };
    const rest = (settings.terms || []).filter((x) => x.name !== termName);
    // 기존 학기를 다시 쓰는 경우 시작일을 '이번 주 월요일'로 덮어쓰지 않는다
    const old = (settings.terms || []).find((x) => x.name === termName);
    if (old && !old.from) rec.from = '';
    settings = { ...settings, terms: [...rest, rec].sort((a, b) => (a.until || '9').localeCompare(b.until || '9')) };
    save('settings', settings);
  }
  $('ttDialog').close();
  render();
  toast(`고정 일정 ${add.length}개를 추가했어요`);
};

/* ---------------- 클릭 위임 ---------------- */
document.addEventListener('click', (e) => {
  const t = e.target;
  const close = t.closest('[data-close]');
  if (close) {
    close.closest('dialog')?.close();
    return;
  }
  const col = t.closest('[data-collapse]');
  if (col) {
    collapsed = { ...collapsed, [col.dataset.collapse]: !collapsed[col.dataset.collapse] };
    save('collapsed', collapsed);
    return applyCollapse();
  }
  const agd = t.closest('[data-ag-days]');
  if (agd) {
    agendaDays = Number(agd.dataset.agDays);
    save('agendaDays', agendaDays);
    return renderAgenda();
  }
  const agm = t.closest('[data-ag-more]');
  if (agm) {
    agendaAll = agm.dataset.agMore === '1';
    return renderAgenda();
  }
  const nl = t.closest('[data-noload]');
  if (nl) {
    const k = nl.dataset.noload;
    const toLoad = nl.dataset.to === 'load';
    const drop = (arr) => (arr || []).filter((x) => x !== k);
    settings = {
      ...settings,
      noLoad: toLoad ? drop(settings.noLoad) : [...drop(settings.noLoad), k],
      forceLoad: toLoad ? [...drop(settings.forceLoad), k] : drop(settings.forceLoad),
    };
    save('settings', settings);
    return renderWeek();
  }
  const tb = t.closest('[data-tab]');
  if (tb) return setTab(tb.dataset.tab);
  const cn = t.closest('[data-cal-nav]');
  if (cn) {
    const v = Number(cn.dataset.calNav);
    const base = new Date(v === 0 ? now() : calCursor);
    calCursor = new Date(base.getFullYear(), base.getMonth() + v, 1).getTime();
    if (v === 0) calSel = startOfDay(now());
    return renderCalendar();
  }
  const cdy = t.closest('[data-cal-day]');
  if (cdy) {
    calSel = Number(cdy.dataset.calDay);
    const sd = new Date(calSel);
    if (sd.getMonth() !== new Date(calCursor).getMonth()) calCursor = new Date(sd.getFullYear(), sd.getMonth(), 1).getTime();
    return renderCalendar();
  }
  const cadd = t.closest('[data-cal-add]');
  if (cadd) return openItem(null, cadd.dataset.calAdd, calSel);
  const ssn = t.closest('[data-stat-status]');
  if (ssn) {
    statStatus = ssn.dataset.statStatus;
    return renderStats();
  }
  const spd = t.closest('[data-stat-period]');
  if (spd) {
    statPeriod = spd.dataset.statPeriod;
    save('statPeriod', statPeriod);
    return renderStats();
  }
  if (t.closest('[data-wk-close]')) {
    weekSel = null;
    return renderWeek();
  }
  const wk = t.closest('[data-wk]');
  if (wk) {
    const i = Number(wk.dataset.wk);
    weekSel = weekSel === i ? null : i;
    return renderWeek();
  }
  const done = t.closest('[data-done]');
  if (done) {
    e.stopPropagation();
    return setStatus(done.dataset.done, 'done');
  }
  const skip = t.closest('[data-skip]');
  if (skip) return setStatus(skip.dataset.skip, 'skip');
  const reopen = t.closest('[data-reopen]');
  if (reopen) return setStatus(reopen.dataset.reopen, 'open');
  const rt = t.closest('[data-routine]');
  if (rt) return toggleRoutine(rt.dataset.routine);
  const touch = t.closest('[data-touch]');
  if (touch) {
    items = items.map((x) => (x.id === touch.dataset.touch ? { ...x, lastTouched: now() } : x));
    persist();
    return render();
  }
  const ibAdd = t.closest('[data-ib-add]');
  if (ibAdd) return acceptCandidate(ibAdd.dataset.ibAdd);
  const ibSkip = t.closest('[data-ib-skip]');
  if (ibSkip) return dismissCandidate(ibSkip.dataset.ibSkip);
  const add = t.closest('[data-add]');
  if (add) return openItem(null, add.dataset.add);
  const more = t.closest('[data-more]');
  if (more) {
    showAllVessels = true;
    return renderVessels();
  }
  const fl = t.closest('[data-filter]');
  if (fl) {
    filter = fl.dataset.filter;
    save('filter', filter);
    return render();
  }
  const td = t.closest('[data-tday]');
  if (td) {
    const v = Number(td.dataset.tday);
    todayOff = v === 0 ? 0 : Math.max(-7, Math.min(30, todayOff + v));
    return renderToday();
  }
  const ge = t.closest('[data-gedit]');
  if (ge && !t.closest('a')) {
    const ev = (gcal.events || []).find((x) => x.gid === ge.dataset.gedit);
    if (!ev) return;
    gDraft = { id: uid(), createdAt: now(), kind: 'event', title: ev.title, cat: ev.cat || 'personal', start: toLocalIso(new Date(ev.start)), end: toLocalIso(new Date(ev.end)), gid: ev.gid, source: 'gcal' };
    return openItem(gDraft);
  }
  const ed = t.closest('[data-edit]');
  if (ed && !t.closest('a')) {
    const it = items.find((x) => x.id === ed.dataset.edit);
    if (it) openItem(it);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches?.('.vcard[data-edit], .wcol[data-wk]')) e.target.click();
});

function setStatus(id, status) {
  items = items.map((x) => (x.id === id ? { ...x, status, doneAt: status === 'open' ? undefined : Date.now() } : x));
  persist();
  render();
  if (status === 'done') toast('완료! 🌊');
}
function toggleRoutine(id) {
  const k = dayKey(now());
  items = items.map((x) => {
    if (x.id !== id) return x;
    const set = new Set(x.doneDates || []);
    if (set.has(k)) set.delete(k);
    else set.add(k);
    return { ...x, doneDates: [...set].sort().slice(-120) };
  });
  persist();
  renderRoutines();
}

/* ---------------- Google ---------------- */
function acceptCandidate(cid) {
  const c = inbox.items.find((x) => x.cid === cid);
  if (!c) return;
  items = [...items, toItem(c, 'gmail')];
  inbox.items = inbox.items.filter((x) => x.cid !== cid);
  inbox.dismissed = [...(inbox.dismissed || []), cid].slice(-500);
  save('inbox', inbox);
  persist();
  render();
  toast('추가했어요');
}
function dismissCandidate(cid) {
  inbox.items = inbox.items.filter((x) => x.cid !== cid);
  inbox.dismissed = [...(inbox.dismissed || []), cid].slice(-500);
  save('inbox', inbox);
  renderInbox();
}
async function syncGoogle(interactive) {
  if (!settings.clientId) {
    openSettings();
    toast('먼저 OAuth 클라이언트 ID를 넣어 주세요');
    return;
  }
  try {
    $('googleBtn').classList.add('is-busy');
    await G.connect(settings.clientId, { gmail: settings.useGmail, interactive });
    const from = startOfDay(Date.now()) - 180 * DAY; // 지난 6개월 기록도 가져와서 달력·기록에서 볼 수 있게
    const events = await G.fetchCalendar(from, startOfDay(Date.now()) + 120 * DAY);
    gcal = { fetchedAt: Date.now(), events };
    save('gcal', gcal);
    let found = 0;
    if (settings.useGmail) {
      const mails = await G.fetchMails(settings.gmailQuery || G.DEFAULT_QUERY, 25);
      const known = new Set([...(inbox.dismissed || []), ...inbox.items.map((x) => x.cid)]);
      const existing = new Set(items.map((x) => `${x.title}|${x.due || x.start}`));
      for (const m of mails) {
        const cands = extractItems(`${m.subject}\n${m.body}`, new Date());
        for (const c of cands) {
          const t = parseLocal(c.due || c.start);
          if (!t || t < Date.now() - DAY || t > Date.now() + 120 * DAY) continue;
          const cid = `${m.id}:${c.due || c.start}`;
          if (known.has(cid) || existing.has(`${c.title}|${c.due || c.start}`)) continue;
          known.add(cid);
          if (!c.title || c.title === '일정') c.title = m.subject.slice(0, 60);
          inbox.items.push({ ...c, cid, from: m.subject, link: `https://mail.google.com/mail/u/0/#all/${m.id}` });
          found++;
        }
      }
      inbox.items = inbox.items.slice(-60);
      save('inbox', inbox);
    }
    render();
    toast(`캘린더 일정 ${events.length}개${settings.useGmail ? ` · 메일 후보 ${found}개` : ''}`);
  } catch (err) {
    console.warn(err);
    toast(`Google 연결 실패: ${err.message || err}`);
  } finally {
    $('googleBtn').classList.remove('is-busy');
    renderTop();
  }
}

/* ---------------- 설정 ---------------- */
function openSettings() {
  $('clientIdInput').value = settings.clientId || '';
  $('useGmail').checked = settings.useGmail !== false;
  $('gmailQuery').value = settings.gmailQuery || G.DEFAULT_QUERY;
  $('originHint').textContent = location.origin;
  $('capacityInput').value = CAPACITY_MIN / 60;
  $('warpRange').value = warpH;
  $('warpLabel').textContent = `${warpH}시간`;
  $('settingsDialog').showModal();
}
$('settingsBtn').onclick = openSettings;
$('saveSettings').onclick = () => {
  settings = {
    ...settings,
    clientId: $('clientIdInput').value.trim(),
    useGmail: $('useGmail').checked,
    gmailQuery: $('gmailQuery').value.trim() || G.DEFAULT_QUERY,
    capacityH: Math.min(24, Math.max(4, Number($('capacityInput').value) || 12)),
  };
  CAPACITY_MIN = settings.capacityH * 60;
  save('settings', settings);
  render();
  $('settingsDialog').close();
  toast('저장했어요');
};
$('warpRange').addEventListener('input', (e) => {
  warpH = Number(e.target.value) || 0;
  $('warpLabel').textContent = `${warpH}시간`;
  render();
});
$('exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify({ app: 'flow', v: 1, exportedAt: new Date().toISOString(), items }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `flow-backup-${dayKey(Date.now())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.items)) throw new Error('형식이 달라요');
    items = data.items.filter((x) => x && x.id && x.kind && x.title);
    persist();
    render();
    toast(`${items.length}개 불러왔어요`);
  } catch (err) {
    toast(`불러오기 실패: ${err.message}`);
  }
  e.target.value = '';
});
$('loadSampleBtn').onclick = () => {
  items = [...(items || []).filter((x) => !x.sample), ...sampleItems()];
  persist();
  $('settingsDialog').close();
  render();
};
$('wipeBtn').onclick = () => {
  if (!confirm('flow의 모든 항목을 지울까요? 되돌릴 수 없어요.')) return;
  items = [];
  persist();
  inbox = { items: [], dismissed: [] };
  save('inbox', inbox);
  $('settingsDialog').close();
  render();
};

/* ---------------- 상단 버튼 ---------------- */
$('addBtn').onclick = () => openItem(null, 'deadline');
$('pasteBtn').onclick = () => {
  $('pasteInput').value = '';
  renderPastePreview();
  $('pasteDialog').showModal();
  setTimeout(() => $('pasteInput').focus(), 30);
};
$('googleBtn').onclick = () => syncGoogle(true);
$('syncBtn').onclick = () => syncGoogle(true);
$('notifyBtn').onclick = async () => {
  if (!('Notification' in window)) return toast('이 브라우저는 알림을 지원하지 않아요');
  if (settings.notify && Notification.permission === 'granted') {
    settings.notify = false;
    save('settings', settings);
    renderTop();
    return toast('알림을 껐어요');
  }
  const p = await Notification.requestPermission();
  settings.notify = p === 'granted';
  save('settings', settings);
  renderTop();
  toast(p === 'granted' ? '마감 24시간·3시간 전에 알려 드릴게요 (탭이 열려 있을 때)' : '알림 권한이 없어요');
};
$('toggleDone').onclick = () => {
  showDone = !showDone;
  renderVessels();
};
$('startSample').onclick = () => {
  items = sampleItems();
  persist();
  render();
};
$('startEmpty').onclick = () => {
  items = [];
  persist();
  render();
  toast('＋ 추가나 📋 붙여넣기로 시작해 보세요');
};
$('clearSample').onclick = () => {
  items = items.filter((x) => !x.sample);
  persist();
  render();
};

/* ---------------- 예시 데이터 (지금 시각 기준) ---------------- */
function sampleItems() {
  const t = now();
  const at = (h) => toLocalIso(new Date(t + h * HOUR));
  const dayAt = (d, hh, mm = 0) => {
    const x = new Date(startOfDay(t) + d * DAY);
    x.setHours(hh, mm, 0, 0);
    return toLocalIso(x);
  };
  const mk = (o) => ({ id: uid(), sample: true, createdAt: t - (o.age || 5) * DAY, ...o });
  const monday = (() => {
    const d = new Date(startOfDay(t));
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  })();
  const weekly = (title, days, sh, sm, eh, em) => {
    const s = new Date(monday);
    s.setHours(sh, sm, 0, 0);
    const e = new Date(monday);
    e.setHours(eh, em, 0, 0);
    return mk({ kind: 'event', cat: title.startsWith('교내') ? 'work' : 'school', title, start: toLocalIso(s), end: toLocalIso(e), repeat: days });
  };
  return [
    weekly('통계학', [2, 4], 10, 30, 12, 0),
    weekly('경영학원론', [1, 4], 13, 0, 14, 30),
    weekly('심리학', [1], 15, 0, 17, 50),
    weekly('마케팅', [2, 3], 15, 0, 16, 30),
    weekly('일본어회화', [2], 13, 0, 14, 50),
    weekly('영어', [3], 10, 30, 12, 20),
    weekly('교내 근로', [3], 13, 30, 18, 0),
    weekly('교내 근로', [4], 15, 0, 18, 0),
    weekly('교내 근로', [5], 12, 0, 18, 0),
    mk({ kind: 'deadline', cat: 'job', title: '適性検査(SPI) 受検', company: 'ミナト証券', stage: 'test', due: at(2.6), est: 40, age: 6 }),
    mk({ kind: 'deadline', cat: 'job', title: '면접 일정 회신', company: '青葉商事', stage: 'interview', due: at(19), est: 15, age: 3 }),
    mk({ kind: 'deadline', cat: 'school', title: '통계학 과제 3 제출', due: at(41), est: 120, age: 7 }),
    mk({ kind: 'deadline', cat: 'job', title: 'ES 제출', company: 'Kumo Tech', stage: 'es', due: at(52), est: 90, age: 9 }),
    mk({ kind: 'deadline', cat: 'personal', title: '장학금 서류 신청', due: at(98), est: 30, age: 10 }),
    mk({ kind: 'deadline', cat: 'school', title: '심리학 보고서', due: dayAt(5, 23, 59), est: 180, age: 14 }),
    mk({ kind: 'deadline', cat: 'job', title: '인턴 엔트리', company: '東邦リサーチ', stage: 'es', due: dayAt(6, 12, 0), est: 60, age: 3 }),
    mk({ kind: 'deadline', cat: 'job', title: 'Webテスト', company: 'Nova Games', stage: 'test', due: dayAt(6, 23, 59), est: 50, age: 4 }),
    mk({ kind: 'deadline', cat: 'job', title: '本選考 ES', company: 'Sora Bank', stage: 'es', due: dayAt(12, 23, 59), est: 120, age: 2 }),
    mk({ kind: 'deadline', cat: 'personal', title: '여행 숙소 체크인 정보 확인', due: dayAt(8, 21, 0), est: 15, age: 2 }),
    mk({ kind: 'deadline', cat: 'job', title: '설명회 앙케트 회신', company: '北斗物流', stage: 'info', due: at(-3), est: 10, age: 4 }),
    mk({ kind: 'deadline', cat: 'job', title: 'ES 제출', company: '일신컨설팅', stage: 'es', due: at(-60), est: 60, status: 'skip', doneAt: Date.now() - DAY }),
    mk({ kind: 'deadline', cat: 'job', title: 'ES 제출', company: 'Hikari 상사', stage: 'interview', due: at(-200), est: 60, status: 'wait', doneAt: Date.now() - 5 * DAY }),
    mk({ kind: 'event', cat: 'job', title: '一次面接', company: '青葉商事', stage: 'interview', start: dayAt(3, 10, 0), end: dayAt(3, 11, 0) }),
    mk({ kind: 'event', cat: 'job', title: '会社説明会', company: 'Sora Bank', stage: 'info', start: dayAt(1, 19, 0), end: dayAt(1, 20, 0) }),
    mk({ kind: 'event', cat: 'school', title: '심리학 기말시험', start: dayAt(6, 12, 0), end: dayAt(6, 13, 30) }),
    mk({ kind: 'event', cat: 'school', title: '통계학 기말시험', start: dayAt(7, 10, 30), end: dayAt(7, 12, 0) }),
    mk({ kind: 'event', cat: 'personal', title: '도쿄 여행', start: dayAt(9, 13, 0), end: dayAt(13, 11, 0) }),
    mk({ kind: 'event', cat: 'personal', title: '친구 약속', start: dayAt(0, 19, 30), end: dayAt(0, 21, 0) }),
    mk({ kind: 'routine', cat: 'routine', title: 'SPI 1문제', doneDates: [-1, -2, -3, -5].map((d) => dayKey(t + d * DAY)) }),
    mk({ kind: 'routine', cat: 'routine', title: '면접 질문 1개 연습', doneDates: [-1, -2].map((d) => dayKey(t + d * DAY)) }),
    mk({ kind: 'routine', cat: 'routine', title: '운동 (overload)', doneDates: [0, -1, -2, -3, -4, -6].map((d) => dayKey(t + d * DAY)) }),
    mk({ kind: 'project', cat: 'project', title: '주식 앱', lastTouched: t - 1 * DAY, note: '백테스트 화면' }),
    mk({ kind: 'project', cat: 'project', title: '게임 THE GENERAL', lastTouched: t - 9 * DAY }),
  ];
}

/* ---------------- 시작 ---------------- */
if (new URLSearchParams(location.search).has('warp')) warpH = Number(new URLSearchParams(location.search).get('warp')) || 0;
G.onChange(() => renderTop());
render();
if (items) lastStageSig = openDeadlines()
  .map((it) => stageOf(leftMs(it) / HOUR)[0])
  .join('');
setInterval(tick, 1000);
(function morning() {
  if (!items || !items.length) return;
  const k = dayKey(Date.now());
  if (load('lastOpen', '') === k) return;
  save('lastOpen', k);
  const d0 = startOfDay(now());
  const dues = openDeadlines().filter((it) => parseLocal(it.due) >= d0 && parseLocal(it.due) < d0 + DAY).length;
  const ev = occurrences(d0, d0 + DAY).length;
  setTimeout(() => toast(`좋은 하루예요 · 오늘 마감 ${dues}개, 일정 ${ev}개`), 600);
})();
