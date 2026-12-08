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
let settings = { clientId: '', useGmail: true, gmailQuery: G.DEFAULT_QUERY, notify: false, ...load('settings', {}) };
let gcal = load('gcal', { fetchedAt: 0, events: [] });
let inbox = load('inbox', { items: [], dismissed: [] });
let filter = load('filter', 'all');
let warpH = 0;
let showDone = false;
let showAllVessels = false;
let editingId = null;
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
  for (const ev of gcal.events || []) {
    if (ev.start < to && ev.end > from) out.push({ ...ev, cat: ev.cat || 'personal', gcal: true });
  }
  return out.sort((a, b) => a.start - b.start);
}
const isExam = (o) => o.cat === 'school' && /(시험|고사|exam|テスト|試験|퀴즈)/i.test(o.title);
const isTrip = (o) => o.end - o.start >= 20 * HOUR;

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
    $('filters').hidden = true;
    return;
  }
  $('welcome').hidden = true;
  $('dash').hidden = false;
  $('filters').hidden = false;
  $('sampleBanner').hidden = !items.some((it) => it.sample);
  renderFilters();
  renderHero();
  renderVessels();
  renderWeek();
  renderRiver();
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
    const next = occurrences(now(), now() + 7 * DAY).filter(passFilter)[0];
    el.className = 'hero is-far';
    el.innerHTML = `<div class="hero-body"><p class="kicker">지금 급한 마감</p>
      <div class="hero-title">급한 마감이 없어요 🌊</div>
      <p class="hero-sub">${next ? `다음 일정: ${esc(next.title)} · ${fmtMD(next.start)} ${fmtHM(next.start)}` : '＋ 추가나 📋 붙여넣기로 마감을 넣어 보세요.'}</p>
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

/* 이번 주 수위: 하루 10시간을 가득으로 보고 고정 일정 + 마감 작업량을 쌓는다 */
const CAPACITY_MIN = 600;
function dayLoad(dayStart) {
  const dayEnd = addDays(dayStart, 1);
  const occ = occurrences(dayStart, dayEnd).filter(passFilter);
  let fixed = 0;
  let trip = false;
  let exam = false;
  for (const o of occ) {
    if (isTrip(o)) {
      trip = true;
      fixed += 480;
      continue;
    }
    if (isExam(o)) exam = true;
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
      return `<div class="wcol${i === 0 ? ' is-today' : ''}${over ? ' is-over' : ''}" title="고정 일정 ${fmtMin(Math.round(d.fixed))} · 마감 작업 ${fmtMin(d.work)}">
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
    <div class="wlegend"><span><i style="background:#1c457a"></i>고정 일정(수업·근로·약속)</span><span><i style="background:#86bcff"></i>마감 작업(예상 소요)</span><span><i class="dash"></i>하루 10시간</span></div>
    ${warn.length ? `<ul class="warns">${warn.map((w) => `<li>⚠ ${esc(w)}</li>`).join('')}</ul>` : '<p class="ok-line">이번 주엔 넘치는 날이 없어요.</p>'}`;
}

/* 14일 강 */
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
    <path d="M${x0} 82 C200 60 330 112 480 84 S700 66 ${x1} 92 L${x1} 150 C700 140 560 166 420 142 S200 160 ${x0} 150 Z" fill="url(#rvg)"/>`;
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
  let lastLabelEnd = [-999, -999];
  bands.forEach((b) => {
    const a = Math.max(x0, X(b.start));
    const z = Math.min(x1, X(Math.max(b.end, b.start + 3 * HOUR)));
    const trip = b.kind === 'trip';
    const label = `${trip ? '✈ ' : '📝 '}${b.title.slice(0, 12)}`;
    const lw = label.length * 10;
    const cx = (a + z) / 2;
    const row = cx - lw / 2 > lastLabelEnd[0] ? 0 : 1;
    lastLabelEnd[row] = cx + lw / 2;
    svg += `<rect x="${a}" y="44" width="${Math.max(10, z - a)}" height="152" rx="10" fill="${trip ? '#0b1f3a' : '#e6a100'}" opacity="${trip ? 0.06 : 0.14}"/>
      <text x="${cx}" y="${row ? 22 : 38}" text-anchor="middle" font-size="11" font-weight="800" fill="${trip ? '#6b7c93' : '#a06d00'}">${esc(label)}</text>`;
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
  $('river').innerHTML = `${svg}<p class="hint">물방울이 클수록 급해요. 노란 띠는 시험, 회색 띠는 여행처럼 며칠 이어지는 일정이에요. 물방울을 누르면 수정할 수 있어요.</p>`;
}

/* 오늘 타임라인 */
function renderToday() {
  const t = now();
  const d0 = startOfDay(t);
  const d1 = addDays(d0, 1);
  const occAll = occurrences(d0, d1).filter(passFilter).filter((o) => !isTrip(o));
  const hiddenPast = occAll.filter((o) => o.end <= d0 + Math.max(0, Math.min(new Date(t).getHours() - 1, 21)) * HOUR && o.end <= t);
  const occ = occAll.filter((o) => !hiddenPast.includes(o));
  const trips = occurrences(d0, d1).filter(isTrip);
  const dues = openDeadlines()
    .filter(passFilter)
    .filter((it) => parseLocal(it.due) >= d0 && parseLocal(it.due) < d1);
  const firstH = Math.min(8, ...occ.map((o) => new Date(Math.max(o.start, d0)).getHours()), ...dues.map((x) => new Date(parseLocal(x.due)).getHours()));
  const nowH = new Date(t).getHours();
  const startH = Math.max(firstH, Math.min(nowH - 1, 21)); // 지나간 시간은 접고 지금 1시간 전부터
  const PX = 34;
  const Y = (ms) => ((ms - (d0 + startH * HOUR)) / HOUR) * PX;
  const totalH = (24 - startH) * PX;
  let html = `<div class="tl" style="height:${totalH + 8}px">`;
  for (let h = startH; h <= 24; h++) html += `<div class="tl-hour" style="top:${(h - startH) * PX}px"><span>${pad2(h % 24)}</span></div>`;
  // 빈 시간 추천
  const busy = occ.map((o) => [Math.max(o.start, t), o.end]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  const gaps = [];
  let cur = t;
  for (const [a, b] of busy) {
    if (a - cur >= 40 * 60000) gaps.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (d1 - 30 * 60000 - cur >= 40 * 60000) gaps.push([cur, d1 - 30 * 60000]);
  const cands = openDeadlines()
    .filter(passFilter)
    .filter((it) => leftMs(it) >= 0);
  const used = new Set();
  gaps.slice(0, 3).forEach(([a, b]) => {
    const mins = Math.round((b - a) / 60000);
    const pick = cands.find((it) => !used.has(it.id) && (Number(it.est) || 60) <= mins) || null;
    if (pick) used.add(pick.id);
    const top = Y(a);
    const hgt = Math.max(30, Y(b) - top - 4);
    html += `<div class="tl-gap${hgt < 44 ? ' is-short' : ''}" style="top:${top + 2}px;height:${hgt}px">
      <span>빈 시간 ${fmtMin(mins)}</span>${pick ? `<b data-edit="${pick.id}">→ ${esc(pick.title)} <em>${fmtMin(Number(pick.est) || 60)}</em></b>` : ''}</div>`;
  });
  occ.forEach((o) => {
    const a = Math.max(o.start, d0 + startH * HOUR);
    const top = Y(a);
    const hgt = Math.max(22, Y(o.end) - top - 3);
    const past = o.end < t;
    html += `<div class="tl-ev cat-${o.cat}${past ? ' is-past' : ''}${o.gcal ? ' is-gcal' : ''}" style="top:${top + 1}px;height:${hgt}px" ${o.item ? `data-edit="${o.item.id}"` : ''}>
      <b>${catIcon(o.cat, 12)} ${esc(o.title)}</b><small>${fmtHM(o.start)}–${fmtHM(o.end)}${o.gcal ? ' · 캘린더' : ''}</small></div>`;
  });
  dues.forEach((it) => {
    const st = stageOf(leftMs(it) / HOUR);
    html += `<div class="tl-due is-${st}" style="top:${Math.max(0, Y(parseLocal(it.due))) - 9}px" data-edit="${it.id}"><i></i>${esc(it.title)} <em>${fmtHM(parseLocal(it.due))} 마감</em></div>`;
  });
  html += `<div class="tl-now" style="top:${Y(t)}px"><span>${fmtHM(t)}</span></div></div>`;
  const tripLine = trips.length ? `<p class="trip-line">✈ ${esc(trips[0].title)} 중이에요</p>` : '';
  const pastLine = hiddenPast.length ? `<p class="past-line">지나간 일정 ${hiddenPast.length}개 · ${hiddenPast.map((o) => esc(o.title)).slice(0, 3).join(', ')}</p>` : '';
  $('today').innerHTML = tripLine + pastLine + html;
  $('todayStats').innerHTML = `<span><b>${dues.length}</b>마감</span><span><b>${occAll.length}</b>일정</span>`;
  const nowEl = $('today').querySelector('.tl-now');
  if (nowEl && !renderToday.scrolled) {
    renderToday.scrolled = true;
  }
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
function openItem(it, presetKind) {
  const f = $('itemForm');
  f.reset();
  editingId = it?.id || null;
  $('itemDialogTitle').textContent = it ? '항목 수정' : '항목 추가';
  $('deleteItem').hidden = !it;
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
  const base = editingId ? items.find((x) => x.id === editingId) : { id: uid(), createdAt: now() };
  const it = { id: base.id, createdAt: base.createdAt || now(), kind: editKind, title: f.title.value.trim() };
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
  items = editingId ? items.map((x) => (x.id === editingId ? it : x)) : [...items, it];
  persist();
  $('itemDialog').close();
  render();
  toast(editingId ? '수정했어요' : '추가했어요');
});
$('deleteItem').onclick = () => {
  if (!editingId) return;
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

/* ---------------- 클릭 위임 ---------------- */
document.addEventListener('click', (e) => {
  const t = e.target;
  const close = t.closest('[data-close]');
  if (close) {
    close.closest('dialog')?.close();
    return;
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
  const ed = t.closest('[data-edit]');
  if (ed && !t.closest('a')) {
    const it = items.find((x) => x.id === ed.dataset.edit);
    if (it) openItem(it);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches?.('.vcard[data-edit]')) e.target.click();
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
    const from = startOfDay(Date.now()) - DAY;
    const events = await G.fetchCalendar(from, from + 31 * DAY);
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
  };
  save('settings', settings);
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
