/* 에브리타임 시간표 캡처 → 고정 일정 인식 (브라우저 안에서만 처리, 이미지는 어디로도 올라가지 않아요)
   1) 색 블록(수업)을 찾아 위치로 요일·시간을 계산
   2) OCR(tesseract.js, 한국어)로 블록 안 글자(과목명·장소)와 요일·시간 눈금을 읽음
   결과는 항상 미리보기에서 사람이 고칠 수 있게 넘긴다. */

const TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
const WORKER_PATH = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js';
const CORE_PATH = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1';
const LANG_PATH = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/kor@1.0.0/4.0.0_best_int';

const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
const DAY_NUM = [1, 2, 3, 4, 5, 6, 0]; // 월→1 … 일→0 (Date.getDay 기준)

const median = (a) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const tidyLine = (t) =>
  cleanKo(t)
    .replace(/(?<=\d)\s+(?=\d)/g, '')
    .replace(/^[^가-힣A-Za-z0-9(]+|[^가-힣A-Za-z0-9)]+$/g, '')
    .trim();
const cleanKo = (t) => t.replace(/(?<=[가-힣])\s+(?=[가-힣])/g, '').trim();

async function loadBitmap(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

/* 연결된 색 영역(수업 블록) 찾기: 작은 캔버스에서 채도 있는 픽셀을 묶는다 */
function findBlocks(canvas) {
  const SW = 480;
  const scale = SW / canvas.width;
  const SH = Math.round(canvas.height * scale);
  const c = document.createElement('canvas');
  c.width = SW;
  c.height = SH;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(canvas, 0, 0, SW, SH);
  const { data } = g.getImageData(0, 0, SW, SH);
  const mask = new Uint8Array(SW * SH);
  for (let i = 0; i < SW * SH; i++) {
    const r = data[i * 4];
    const gg = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const chroma = Math.max(r, gg, b) - Math.min(r, gg, b);
    mask[i] = chroma >= 20 ? 1 : 0;
  }
  const dil = mask; // 글자 구멍이 있어도 블록 바깥 테두리는 이어져 있어서 그대로 묶는다 (옆 열 블록과 붙지 않게 부풀리지 않음)
  const seen = new Uint8Array(SW * SH);
  const out = [];
  const stack = [];
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) {
      const idx = y * SW + x;
      if (!dil[idx] || seen[idx]) continue;
      let x0 = x, x1 = x, y0 = y, y1 = y, area = 0;
      stack.push(idx);
      seen[idx] = 1;
      while (stack.length) {
        const p = stack.pop();
        const px = p % SW;
        const py = (p / SW) | 0;
        area++;
        if (px < x0) x0 = px;
        if (px > x1) x1 = px;
        if (py < y0) y0 = py;
        if (py > y1) y1 = py;
        if (px > 0 && dil[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack.push(p - 1); }
        if (px < SW - 1 && dil[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack.push(p + 1); }
        if (py > 0 && dil[p - SW] && !seen[p - SW]) { seen[p - SW] = 1; stack.push(p - SW); }
        if (py < SH - 1 && dil[p + SW] && !seen[p + SW]) { seen[p + SW] = 1; stack.push(p + SW); }
      }
      const bx0 = x0 / scale;
      const bx1 = (x1 + 1) / scale;
      const by0 = y0 / scale;
      const by1 = (y1 + 1) / scale;
      const w = bx1 - bx0;
      const h = by1 - by0;
      if (area >= 30 && w > canvas.width * 0.05 && h > canvas.height * 0.018) out.push({ x0: bx0, x1: bx1, y0: by0, y1: by1, w, h });
    }
  return out;
}


/* 블록 한 칸을 잘라서 '배경색과 다른 픽셀 = 글씨'로 흑백 변환 (흰 글씨든 검은 글씨든 읽히게) */
function inkCrop(canvas, b) {
  const pad = 4;
  const sx = Math.max(0, Math.floor(b.x0 + pad));
  const sy = Math.max(0, Math.floor(b.y0 + pad));
  const sw = Math.max(8, Math.floor(b.w - pad * 2));
  const sh = Math.max(8, Math.floor(b.h - pad * 2));
  const K = Math.max(2, Math.min(4, 90 / Math.max(14, sh / 3)));
  const src = document.createElement('canvas');
  src.width = sw;
  src.height = sh;
  const sg = src.getContext('2d', { willReadFrequently: true });
  sg.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  const img = sg.getImageData(0, 0, sw, sh);
  const d = img.data;
  // 배경색 = 테두리 띠 픽셀의 중앙값
  const rs = [], gs = [], bs = [];
  for (let y = 0; y < sh; y++)
    for (let x = 0; x < sw; x++) {
      if (x < 3 || y < 3 || x >= sw - 3 || y >= sh - 3) {
        const i = (y * sw + x) * 4;
        rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]);
      }
    }
  const bg = [median(rs), median(gs), median(bs)];
  for (let i = 0; i < d.length; i += 4) {
    const dist = Math.hypot(d[i] - bg[0], d[i + 1] - bg[1], d[i + 2] - bg[2]);
    const v = dist > 55 ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  sg.putImageData(img, 0, 0);
  const out = document.createElement('canvas');
  const P = 16;
  out.width = Math.round(sw * K) + P * 2;
  out.height = Math.round(sh * K) + P * 2;
  const og = out.getContext('2d');
  og.fillStyle = '#fff';
  og.fillRect(0, 0, out.width, out.height);
  og.imageSmoothingEnabled = true;
  og.drawImage(src, P, P, Math.round(sw * K), Math.round(sh * K));
  out.bg = bg;
  return out;
}

function fmtTime(h) {
  let total = Math.round(h * 60 / 5) * 5; // 5분 단위
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(Math.max(0, Math.min(23, hh))).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/* 눈금 숫자(9,10,11,12,1,2…)로 y → 시각 변환식을 만든다 */
function fitHourAxis(words, W, leftLimit) {
  const nums = words
    .filter((w) => /^\d{1,2}$/.test(w.text.trim()) && (w.bbox.x0 + w.bbox.x1) / 2 < leftLimit)
    .map((w) => ({ y: (w.bbox.y0 + w.bbox.y1) / 2, n: Number(w.text.trim()) }))
    .filter((p) => p.n >= 1 && p.n <= 24)
    .sort((a, b) => a.y - b.y);
  if (nums.length < 2) return null;
  let prev = -1;
  const pts = nums.map((p) => {
    let h = p.n;
    while (h <= prev && h + 12 <= 24) h += 12;
    prev = h;
    return { y: p.y, h };
  });
  const fit = (arr) => {
    const n = arr.length;
    const sy = arr.reduce((a, p) => a + p.y, 0);
    const sh = arr.reduce((a, p) => a + p.h, 0);
    const syy = arr.reduce((a, p) => a + p.y * p.y, 0);
    const syh = arr.reduce((a, p) => a + p.y * p.h, 0);
    const den = n * syy - sy * sy;
    if (!den) return null;
    const a = (n * syh - sy * sh) / den;
    return { a, b: (sh - a * sy) / n };
  };
  let f = fit(pts);
  if (!f || f.a <= 0) return null;
  const kept = pts.filter((p) => Math.abs(f.a * p.y + f.b - p.h) < 0.45);
  if (kept.length >= 2 && kept.length < pts.length) f = fit(kept) || f;
  if (!f || f.a <= 0) return null;
  return { ...f, count: kept.length >= 2 ? kept.length : pts.length };
}

export async function recognizeTimetable(file, onStatus = () => {}) {
  const img = await loadBitmap(file);
  // OCR이 잘 읽도록 너비 1400~1800px로 맞춘다
  const targetW = Math.max(1400, Math.min(1800, img.naturalWidth));
  const sc = targetW / img.naturalWidth;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * sc);
  canvas.height = Math.round(img.naturalHeight * sc);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const W = canvas.width;
  const H = canvas.height;

  onStatus('수업 블록을 찾는 중…');
  const blocksRaw = findBlocks(canvas);

  onStatus('글자 인식 엔진을 불러오는 중… (처음 한 번만 몇 초 걸려요)');
  const Tesseract = (await import(/* @vite-ignore */ TESS_URL)).default || (await import(/* @vite-ignore */ TESS_URL));
  const worker = await Tesseract.createWorker('kor', 1, {
    workerPath: WORKER_PATH,
    corePath: CORE_PATH,
    langPath: LANG_PATH,
    logger: (m) => {
      if (m.status === 'recognizing text') onStatus(`글자를 읽는 중… ${Math.round((m.progress || 0) * 100)}%`);
    },
  });
  let words = [];
  const blockTexts = new Map();
  try {
    const res = await worker.recognize(canvas, {}, { blocks: true });
    const d = res.data;
    words = d.words || (d.blocks || []).flatMap((b) => (b.paragraphs || []).flatMap((p) => (p.lines || []).flatMap((l) => l.words || [])));
    words = words.filter((w) => w.text && w.text.trim());
    // 수업 블록은 한 칸씩 따로 읽으면 훨씬 정확하다. 같은 과목(같은 색·같은 높이)이 여러 요일에 있으면 다수결로 고른다
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    const readBlock = async (b) => {
      const crop = inkCrop(canvas, b);
      b.bg = crop.bg;
      try {
        const r = await worker.recognize(crop, {}, { blocks: true });
        const dd = r.data;
        let ls = dd.lines || (dd.blocks || []).flatMap((bl) => (bl.paragraphs || []).flatMap((p) => p.lines || []));
        ls = ls.map((l) => ({ t: tidyLine(l.text || '') })).filter((l) => l.t.replace(/[^가-힣A-Za-z0-9]/g, '').length >= 1);
        if (!ls.length) ls = (dd.text || '').split('\n').map((t) => ({ t: tidyLine(t) })).filter((l) => l.t.replace(/[^가-힣A-Za-z0-9]/g, '').length >= 1);
        return ls;
      } catch {
        return [];
      }
    };
    const results = new Map();
    let i = 0;
    for (const b of blocksRaw) {
      i++;
      onStatus(`수업 이름을 읽는 중… ${i}/${blocksRaw.length}`);
      results.set(b, await readBlock(b));
    }
    // 그룹: 배경색이 비슷하고 시간대(높이)가 같은 블록
    const keyOf = (b) => `${b.bg.map((v) => Math.round(v / 24)).join(',')}|${Math.round(b.y0 / 10)}|${Math.round(b.y1 / 10)}`;
    const groups = new Map();
    for (const b of blocksRaw) {
      const k = keyOf(b);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(b);
    }
    for (const g of groups.values()) {
      const tally = new Map();
      for (const b of g) {
        const sig = results.get(b).map((l) => l.t).join('\n');
        if (sig) tally.set(sig, (tally.get(sig) || 0) + 1);
      }
      if (!tally.size) continue;
      // 가장 많이 나온 결과(동률이면 글자가 더 많은 쪽)
      const best = [...tally.entries()].sort((a, c) => c[1] - a[1] || c[0].length - a[0].length)[0][0];
      const lines = best.split('\n').map((t) => ({ t }));
      for (const b of g) blockTexts.set(b, lines);
    }
  } finally {
    await worker.terminate();
  }

  const warnings = [];
  // ---- 요일 머리글 ----
  const headers = words
    .filter((w) => /^[월화수목금토일]$/.test(w.text.trim()) && w.bbox.y1 < H * 0.22)
    .map((w) => ({ idx: DAYS.indexOf(w.text.trim()), x: (w.bbox.x0 + w.bbox.x1) / 2, y: (w.bbox.y0 + w.bbox.y1) / 2 }));
  // 같은 줄(y)에 있는 것만
  let hdr = [];
  if (headers.length) {
    const my = median(headers.map((h) => h.y));
    hdr = headers.filter((h) => Math.abs(h.y - my) < H * 0.02).sort((a, b) => a.x - b.x);
  }

  // ---- 눈금 ----
  const leftLimit = W * 0.15;
  const axis = fitHourAxis(words, W, leftLimit);

  // 블록 거르기: 가장 흔한 너비의 0.55~1.4배
  const widths = blocksRaw.map((b) => b.w);
  const typicalW = median(widths);
  let blocks = blocksRaw.filter((b) => b.w > typicalW * 0.55 && b.w < typicalW * 1.45);
  if (!blocks.length) throw new Error('수업 블록을 못 찾았어요. 시간표 화면 전체가 나오게 캡처했는지 확인해 주세요.');

  // ---- 열(요일) 위치 ----
  let colOf; // block → 요일 index(0=월)
  let pitch;
  if (hdr.length >= 3) {
    // 머리글 x를 요일 index에 맞춰 직선 적합
    const n = hdr.length;
    const sx = hdr.reduce((a, h) => a + h.idx, 0);
    const sy = hdr.reduce((a, h) => a + h.x, 0);
    const sxx = hdr.reduce((a, h) => a + h.idx * h.idx, 0);
    const sxy = hdr.reduce((a, h) => a + h.idx * h.x, 0);
    const den = n * sxx - sx * sx;
    pitch = den ? (n * sxy - sx * sy) / den : typicalW;
    const x00 = (sy - pitch * sx) / n; // 월요일 열 중심
    colOf = (b) => Math.round(((b.x0 + b.x1) / 2 - x00) / pitch);
  } else {
    const leftEdge = Math.max(W * 0.07, ...words.filter((w) => /^\d{1,2}$/.test(w.text.trim()) && w.bbox.x1 < leftLimit).map((w) => w.bbox.x1 + 4));
    let best = null;
    for (const n of [5, 6, 7]) {
      const p = (W - leftEdge) / n;
      const err = Math.abs(typicalW / p - 0.95);
      if (!best || err < best.err) best = { n, p, err };
    }
    pitch = best.p;
    colOf = (b) => Math.floor(((b.x0 + b.x1) / 2 - leftEdge) / pitch);
    warnings.push('요일 머리글을 못 읽어서 열 위치로 요일을 추정했어요. 요일이 맞는지 확인해 주세요.');
  }

  // ---- 시각 변환 ----
  let toHour;
  if (axis) {
    // 눈금 숫자는 줄보다 조금 아래(약 9분 지점)에 찍혀 있어서 숫자 기준 시각보다 실제가 늦다., 블록 가장자리가 15분 눈금(:00/:15/:30/:45)에 가장 잘 맞는 보정값을 고른다
    // 수업 시작은 보통 :00/:15/:30/:45인데 끝(예: 17:50)은 아닐 때가 많아서 시작선만 기준으로 삼는다
    const edges = blocks.map((b) => b.y0);
    let bestD = 0;
    let bestErr = Infinity;
    for (let d = -6; d <= 23; d += 1) {
      const err = edges.reduce((a, y) => {
        const h = axis.a * y + axis.b + d / 60;
        const frac = (h * 4) % 1;
        const dist = Math.min(frac, 1 - frac) / 4;
        return a + dist * dist;
      }, 0) + 1e-6 * (d - 8) * (d - 8);
      if (err < bestErr - 1e-12) {
        bestErr = err;
        bestD = d;
      }
    }
    toHour = (y) => axis.a * y + axis.b + bestD / 60;
    if (axis.count < 3) warnings.push('시간 눈금을 일부만 읽었어요. 시간이 맞는지 확인해 주세요.');
  } else {
    // 눈금을 못 읽으면 머리글 아래부터 9시 시작에 한 칸을 약 1시간으로 가정
    const top = Math.min(...blocks.map((b) => b.y0));
    const hdrBottom = hdr.length ? median(hdr.map((h) => h.y)) + H * 0.03 : top - 0.2 * H;
    const hourPx = (typicalW * 0.9) / 1.4;
    toHour = (y) => 9 + (y - hdrBottom) / hourPx;
    warnings.push('시간 눈금을 못 읽어서 시작을 9시로 가정했어요. 시간을 꼭 확인해 주세요.');
  }

  // ---- 블록 글자 ----
  const rows = [];
  for (const b of blocks) {
    const lns = [...(blockTexts.get(b) || [])];
    let place = '';
    if (lns.length >= 2) {
      const last = lns[lns.length - 1];
      // 강의실은 보통 숫자(14-115, 12-108)나 관·호·실이 들어간다. 숫자 없는 마지막 줄은 줄바꿈된 과목명으로 본다
      if (last.t.length <= 16 && /(\d|관|호|실|강의동)/.test(last.t)) place = lns.pop().t;
    }
    // 좁은 칸에서 이름이 글자 단위로 줄바꿈되므로, 한글끼리 이어지는 줄은 공백 없이 붙인다
    let title = lns.reduce((acc, l) => (acc && /[가-힣]$/.test(acc) && /^[가-힣]/.test(l.t) ? acc + l.t : acc ? `${acc} ${l.t}` : l.t), '').trim();
    if (!place && lns.length === 1 && /^[\d\-.\s]+$/.test(title)) {
      place = title; // 숫자뿐이면 이름이 아니라 강의실
      title = '';
    }
    const day = colOf(b);
    rows.push({
      title: title || '(과목명 확인)',
      place,
      day,
      start: fmtTime(toHour(b.y0)),
      end: fmtTime(toHour(b.y1)),
      unsure: !title,
    });
  }

  // 같은 과목·같은 시간은 요일을 합친다
  const merged = new Map();
  for (const r of rows) {
    if (r.day < 0 || r.day > 6) continue;
    const key = `${r.title}|${r.start}|${r.end}`;
    const m = merged.get(key);
    if (m) {
      if (!m.days.includes(DAY_NUM[r.day])) m.days.push(DAY_NUM[r.day]);
      if (!m.place && r.place) m.place = r.place;
    } else merged.set(key, { title: r.title, place: r.place, days: [DAY_NUM[r.day]], start: r.start, end: r.end, unsure: r.unsure });
  }
  const result = [...merged.values()].sort((a, b) => a.days[0] - b.days[0] || a.start.localeCompare(b.start));
  if (result.some((r) => r.unsure)) warnings.push('읽지 못한 과목명이 있어요. "(과목명 확인)"을 직접 고쳐 주세요.');
  return { rows: result, warnings };
}
