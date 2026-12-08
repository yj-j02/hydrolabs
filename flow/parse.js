/* flow · 붙여넣기 텍스트(공지·메일·공고)에서 일정/마감을 뽑는 해석기
   한국어·일본어 날짜 표현을 처리하고, 종류(마감/일정)·카테고리·전형 단계·회사를 추정한다. */

export const pad2 = (n) => String(n).padStart(2, '0');
export const toLocalIso = (d) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

const FW = '０１２３４５６７８９：／．（）～－';
const HW = '0123456789:/.()~-';
function normalize(s) {
  let out = '';
  for (const ch of String(s || '')) {
    const i = FW.indexOf(ch);
    out += i >= 0 ? HW[i] : ch;
  }
  return out.replace(/[　\t]/g, ' ').replace(/〜/g, '~');
}

const WD = '(?:\\s*[(（]\\s*[月火水木金土日월화수목금토일](?:요일|曜日|曜)?\\s*[)）])?';
const JOB_RE = /(締切|締め切り|〆切|期限|エントリー|ES|エントリーシート|適性検査|SPI|Web\s*テスト|webテスト|玉手箱|TAL|選考|面接|面談|説明会|セミナー|インターン|内定|本選考|早期選考|マイページ|グループワーク|GD|28卒|29卒|취활|면접|서류|지원서|채용|인턴)/i;
const SCHOOL_RE = /(과제|레포트|리포트|보고서|중간고사|기말고사|시험|퀴즈|발표|팀플|강의|수업|출석|LMS|이클래스|e-class|제출물|학점|휴강|보강)/i;
const PERSONAL_RE = /(장학|신청|서류 제출|여행|항공|비행기|숙소|예약|약속|생일|병원|은행|세금)/;
const WORK_RE = /(근로|알바|아르바이트|출근|근무)/;
const DEADLINE_RE = /(締切|締め切り|〆切|期限|まで|までに|提出|마감|까지|제출|신청 기간|접수)/;
const EVENT_RE = /(説明会|セミナー|面接|面談|選考会|グループワーク|GD|座談会|시험|고사|발표|면접|약속|미팅|회의|설명회|세션|출발|도착)/;

const STAGES = [
  ['offer', /(内々定|内定|최종 합격|합격)/],
  ['final', /(最終|최종)/],
  ['interview', /(面接|面談|選考会|グループワーク|\bGD\b|座談会|면접|그룹워크)/i],
  ['test', /(適性検査|SPI|Web\s*テスト|webテスト|玉手箱|\bTAL\b|TG-WEB|적성|인적성)/i],
  ['es', /(エントリーシート|\bES\b|履歴書|エントリー|서류|자기소개서|지원서)/i],
  ['info', /(説明会|セミナー|オープンカンパニー|설명회)/],
];

export function guessStage(text) {
  for (const [st, re] of STAGES) if (re.test(text)) return st;
  return null;
}

export function guessCategory(text) {
  if (JOB_RE.test(text)) return 'job';
  if (SCHOOL_RE.test(text)) return 'school';
  if (WORK_RE.test(text)) return 'work';
  if (PERSONAL_RE.test(text)) return 'personal';
  return 'personal';
}

export function guessCompany(text) {
  const t = normalize(text);
  let m = /(?:株式会社|\(株\)|㈱)\s*([^\s、。,【】\[\]「」()]{1,20})/.exec(t);
  if (m) return m[1];
  m = /([^\s、。,【】\[\]「」()]{1,20})\s*(?:株式会社|\(株\)|㈱)/.exec(t);
  if (m) return m[1];
  m = /^\s*([A-Za-z0-9가-힣ァ-ヶー一-龥・&.\s]{2,24}?)\s*(?:の)?\s*(?:会社説明会|説明会|本選考|早期選考|インターンシップ|インターン|採用|채용|설명회)/.exec(t);
  if (m && !/^(28卒|29卒|新卒|本|会社)$/.test(m[1].trim())) return m[1].trim();
  m = /[【\[]\s*([^】\]]{1,24})\s*[】\]]/.exec(t);
  if (m && !/(重要|必須|締切|お知らせ|リマインド|案内|공지|필독|중요|再送|自動送信)/.test(m[1])) {
    return m[1].replace(/(28卒|29卒|新卒|採用|本選考|インターン|事務局).*$/, '').trim() || null;
  }
  return null;
}

/* 한 줄 안의 날짜·시각을 모두 찾는다. 반환: [{index, end, y, mo, d, h, mi, hasTime, endH?, endMi?}] */
function findDates(line, now) {
  const s = normalize(line);
  const found = [];
  const push = (m, y, mo, d, rest) => {
    found.push({ index: m.index, end: m.index + m[0].length, y, mo: Number(mo), d: Number(d), ...rest });
  };
  const timeAfter = (str) => parseTimeHead(str);

  const patterns = [
    // 2026/12/10(水) 23:59, 2026-12-10, 2026.12.10
    [new RegExp(`(20\\d{2})\\s*[./-]\\s*(\\d{1,2})\\s*[./-]\\s*(\\d{1,2})${WD}`, 'g'), (m) => [Number(m[1]), m[2], m[3]]],
    // 2026年12月10日
    [new RegExp(`(20\\d{2})\\s*[年년]\\s*(\\d{1,2})\\s*[月월]\\s*(\\d{1,2})\\s*[日일]${WD}`, 'g'), (m) => [Number(m[1]), m[2], m[3]]],
    // 12月10日(水) / 12월 10일 (수)
    [new RegExp(`(?<![\\d年년])(\\d{1,2})\\s*[月월]\\s*(\\d{1,2})\\s*[日일]${WD}`, 'g'), (m) => [null, m[1], m[2]]],
    // 12/10(水)
    [new RegExp(`(?<![\\d/.-])(\\d{1,2})\\s*/\\s*(\\d{1,2})(?![\\d/])${WD}`, 'g'), (m) => [null, m[1], m[2]]],
    // 12.10 (뒤에 시각이 오거나 요일이 붙을 때만 — 소수와 헷갈리지 않게)
    [new RegExp(`(?<![\\d.])(\\d{1,2})\\.(\\d{1,2})(?![\\d.])(?=${WD}\\s*(?:\\d{1,2}:\\d{2}|[(（]|$|\\s*까지|\\s*마감))`, 'g'), (m) => [null, m[1], m[2]]],
  ];
  for (const [re, get] of patterns) {
    for (const m of s.matchAll(re)) {
      if (found.some((f) => m.index < f.end && m.index + m[0].length > f.index)) continue;
      const [y, mo, d] = get(m);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
      const t = timeAfter(s.slice(m.index + m[0].length));
      push(m, y, mo, d, t ? { h: t.h, mi: t.mi, hasTime: true, endH: t.endH, endMi: t.endMi, end: m.index + m[0].length + t.len } : { h: 23, mi: 59, hasTime: false });
    }
  }
  // 상대 날짜: 오늘/내일/모레/今日/明日/明後日
  const rel = /(오늘|내일|모레|今日|本日|明日|明後日)/g;
  for (const m of s.matchAll(rel)) {
    if (found.some((f) => m.index < f.end && m.index + m[0].length > f.index)) continue;
    const add = { 오늘: 0, 今日: 0, 本日: 0, 내일: 1, 明日: 1, 모레: 2, 明後日: 2 }[m[1]];
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add);
    const t = timeAfter(s.slice(m.index + m[0].length));
    found.push({
      index: m.index,
      end: m.index + m[0].length + (t ? t.len : 0),
      y: base.getFullYear(),
      mo: base.getMonth() + 1,
      d: base.getDate(),
      ...(t ? { h: t.h, mi: t.mi, hasTime: true, endH: t.endH, endMi: t.endMi } : { h: 23, mi: 59, hasTime: false }),
    });
  }
  return found.sort((a, b) => a.index - b.index);
}

/* 문자열 앞부분의 시각: "23:59", "23時59分", "오후 11시 59분", "正午", "자정", "10:00~12:00" */
function parseTimeHead(str) {
  const s = str;
  let m = /^\s*(?:,|、)?\s*(?:(오전|오후|午前|午後|AM|PM|am|pm)\s*)?(\d{1,2})\s*(?::|時|시)\s*(\d{1,2})?\s*(?:分|분)?\s*(반)?/.exec(s);
  if (m && (m[3] !== undefined || /時|시/.test(m[0]))) {
    let h = Number(m[2]);
    let mi = m[3] !== undefined ? Number(m[3]) : m[4] ? 30 : 0;
    const ap = m[1] || '';
    if (/오후|午後|pm/i.test(ap) && h < 12) h += 12;
    if (/오전|午前|am/i.test(ap) && h === 12) h = 0;
    if (h === 24) {
      h = 23;
      mi = 59;
    }
    if (h > 23 || mi > 59) return null;
    let len = m[0].length;
    const r = /^\s*[~\-–]\s*(?:(오전|오후|午前|午後)\s*)?(\d{1,2})\s*(?::|時|시)\s*(\d{1,2})?\s*(?:分|분)?/.exec(s.slice(len));
    let endH;
    let endMi;
    if (r) {
      endH = Number(r[2]);
      endMi = r[3] !== undefined ? Number(r[3]) : 0;
      if (/오후|午後/.test(r[1] || '') && endH < 12) endH += 12;
      if (endH <= 23) len += r[0].length;
      else endH = undefined;
    }
    return { h, mi, len, endH, endMi };
  }
  m = /^\s*(正午|정오)/.exec(s);
  if (m) return { h: 12, mi: 0, len: m[0].length };
  m = /^\s*(자정|深夜0時|24:00)/.exec(s);
  if (m) return { h: 23, mi: 59, len: m[0].length };
  return null;
}

function resolveYear(f, now) {
  if (f.y) return f.y;
  const y = now.getFullYear();
  const cand = new Date(y, f.mo - 1, f.d);
  const diffDays = (cand - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000;
  return diffDays < -60 ? y + 1 : y;
}

function cleanTitle(text) {
  return normalize(text)
    .replace(/^[\s\-*•·▶►→■□◆◇●○※☆★#>]+/, '')
    .replace(/[\s:：、,]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/([\u3040-\u30ff\u4e00-\u9fff])\s+([\u3040-\u30ff\u4e00-\u9fff])/g, '$1$2')
    .trim();
}

/* 메인: 텍스트 → 후보 목록 */
export function extractItems(rawText, now = new Date()) {
  const text = String(rawText || '');
  const lines = text.split(/\r?\n/);
  const out = [];
  let heading = '';
  let contextCompany = guessCompany(lines.slice(0, 3).join(' '));
  const blockCat = guessCategory(text);
  const SPECIFIC_CAT = (l) => (JOB_RE.test(l) ? 'job' : SCHOOL_RE.test(l) ? 'school' : WORK_RE.test(l) ? 'work' : PERSONAL_RE.test(l) ? 'personal' : null);

  lines.forEach((rawLine, lineNo) => {
    const line = rawLine.trim();
    if (!line) return;
    const dates = findDates(line, now);
    if (!dates.length) {
      // 날짜 없는 줄은 다음 줄의 제목 후보가 된다
      if (line.length <= 60 && !/^(https?:)/.test(line)) heading = cleanTitle(line);
      const co = guessCompany(line);
      if (co) contextCompany = co;
      return;
    }
    const nLine = normalize(line);
    dates.forEach((f, idx) => {
      const y = resolveYear(f, now);
      const at = new Date(y, f.mo - 1, f.d, f.h, f.mi);
      if (Number.isNaN(at.getTime())) return;
      // 제목: 날짜 앞뒤의 글자들, 너무 짧으면 바로 위 줄 제목 사용
      const before = nLine.slice(idx === 0 ? 0 : dates[idx - 1].end, f.index);
      const after = nLine.slice(f.end, idx + 1 < dates.length ? dates[idx + 1].index : undefined);
      const after2 = after.replace(/^\s*(?:までに|まで|까지)\s*/, ' ');
      let title = cleanTitle(
        `${before} ${after2}`
          .replace(/(까지|まで(?:に)?|마감|締切|締め切り|〆切|期限)\s*$/, '$1')
          .replace(/^\s*[:：~\-]\s*/, ''),
      );
      title = title.replace(/\s*[:：]?\s*(までに|まで|까지)\s*$/, '').replace(/[\s:：]+$/, '');
      title = title.replace(/^(일시|日時|日程|기한|期日|마감일|締切日|날짜)\s*[:：]?\s*/, '');
      const ctx = `${heading} ${line}`;
      const generic = /^(일시|日時|日程|기한|期日|期限|마감일?|締切日?|締め切り|〆切|날짜|제출\s*기한|提出期限|提出締切|受付期間|접수\s*기간|일정|기간)?$/;
      if (generic.test(title.replace(/[\s:：]/g, ''))) title = heading ? `${heading}${title ? ' · ' + title : ''}` : title;
      if (!title) title = '일정';
      const cat = SPECIFIC_CAT(line) || blockCat;
      const isDeadline = DEADLINE_RE.test(line) || (!EVENT_RE.test(ctx) && !f.endH);
      const kind = !isDeadline && f.hasTime ? 'event' : 'deadline';
      const item = {
        title: title.slice(0, 80),
        cat,
        kind,
        lineNo: lineNo + 1,
        hasTime: f.hasTime,
      };
      if (kind === 'event') {
        item.start = toLocalIso(at);
        const end = f.endH != null ? new Date(y, f.mo - 1, f.d, f.endH, f.endMi || 0) : new Date(at.getTime() + 60 * 60000);
        item.end = toLocalIso(end > at ? end : new Date(at.getTime() + 60 * 60000));
      } else {
        item.due = toLocalIso(at);
      }
      if (cat === 'job') {
        item.stage = guessStage(ctx) || null;
        item.company = guessCompany(line) || contextCompany || null;
        if (item.company) {
          const stripped = item.title.replace(new RegExp(`^[【\\[]\\s*${item.company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[】\\]]\\s*`), '').trim();
          if (stripped.length >= 2) item.title = stripped;
        }
      }
      out.push(item);
    });
  });
  // 같은 시각·같은 제목 중복 제거
  const seen = new Set();
  return out.filter((it) => {
    const k = `${it.title}|${it.due || it.start}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
