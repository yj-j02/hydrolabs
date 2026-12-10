/* hydro Quant 공개 화면: GitHub Actions가 모아 둔 스냅샷(data/snapshot.json)을 읽어서 보여주기만 한다.
   주문·계좌·API 키·AI 기능은 없음. */
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let snap = null;
  let sel = localStorage.getItem('hq.sel') || '005930.KS';
  let range = localStorage.getItem('hq.range') || '6M';
  let showMA = localStorage.getItem('hq.ma') !== '0';

  /* ---------- 숫자 모양 ---------- */
  const isKR = (s) => /\.(KS|KQ)$/.test(s) || s === '^KS11' || s === '^KQ11';
  function fmtPx(s, v) {
    if (v == null) return '–';
    if (s === '^TNX') return v.toFixed(3) + '%';
    if (s === 'JPYKRW=X') return (v * 100).toFixed(2) + '원';
    if (s === 'KRW=X') return v.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '원';
    if (isKR(s) && !s.startsWith('^')) return Math.round(v).toLocaleString('ko-KR') + '원';
    const d = Math.abs(v) >= 1000 ? 2 : Math.abs(v) >= 1 ? 2 : 4;
    return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  const cls = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : 'flat');
  const sign = (x) => (x > 0 ? '+' : x < 0 ? '' : '');
  function fmtChg(s, q) {
    if (!q || q.pct == null) return '–';
    const chg = s === 'JPYKRW=X' && q.chg != null ? q.chg * 100 : q.chg;
    const abs = chg == null ? '' : `${sign(chg)}${s === '^TNX' ? chg.toFixed(3) : Math.abs(chg) >= 100 ? Math.round(chg).toLocaleString() : chg.toFixed(2)} `;
    return `${abs}(${sign(q.pct)}${q.pct.toFixed(2)}%)`;
  }
  const fmtBig = (v) => (v == null ? '–' : v >= 1e12 ? (v / 1e12).toFixed(2) + '조' : v >= 1e8 ? (v / 1e8).toFixed(1) + '억' : v.toLocaleString());

  /* ---------- 작은 선 그래프 ---------- */
  function spark(h, n = 66) {
    const c = (h?.c || []).slice(-n).filter((x) => x != null);
    if (c.length < 2) return '<svg></svg>';
    const mn = Math.min(...c), mx = Math.max(...c), W = 200, H = 46;
    const pts = c.map((v, i) => `${((i / (c.length - 1)) * W).toFixed(1)},${(H - 4 - ((v - mn) / (mx - mn || 1)) * (H - 8)).toFixed(1)}`);
    const col = c.at(-1) >= c[0] ? 'var(--up)' : 'var(--down)';
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts.join(' ')}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
  }

  /* ---------- 시장 ---------- */
  const GROUP = { kr: '한국', us: '미국', jp: '일본', fx: '환율', rate: '금리', cmd: '원자재', crypto: '코인' };
  function renderMarket() {
    $('indexGrid').innerHTML = snap.indices
      .map(({ s, name, group }) => {
        const q = snap.quotes[s];
        return `<button type="button" class="ix" data-open="${esc(s)}">
          <span class="grp">${GROUP[group] || ''}</span>
          <div class="nm">${esc(name)}</div>
          <div class="px">${fmtPx(s, q?.price)}</div>
          <div class="ch ${cls(q?.pct)}">${fmtChg(s, q)}</div>
          ${spark(snap.history[s])}
        </button>`;
      })
      .join('');
  }

  /* ---------- 종목 ---------- */
  const allItems = () => [...snap.watch, ...snap.indices];
  function renderList() {
    $('stockList').innerHTML = snap.watch
      .map(({ s, name }) => {
        const q = snap.quotes[s];
        return `<button type="button" class="row" data-sel="${esc(s)}" aria-current="${s === sel}">
          <span class="n">${esc(name)}</span><span class="p">${fmtPx(s, q?.price)}</span>
          <span class="s">${esc(s.replace(/\.(KS|KQ)$/, ''))}</span><span class="c ${cls(q?.pct)}">${q?.pct != null ? `${sign(q.pct)}${q.pct.toFixed(2)}%` : '–'}</span>
        </button>`;
      })
      .join('');
  }
  const RANGES = { '1M': 22, '3M': 66, '6M': 132, '1Y': 260 };
  function renderDetail() {
    const it = allItems().find((x) => x.s === sel) || snap.watch[0];
    if (!it) return;
    sel = it.s;
    const q = snap.quotes[sel] || {};
    const h = snap.history[sel];
    $('stockDetail').innerHTML = `
      <div class="dh">
        <div><h2>${esc(it.name)}<small>${esc(sel)}</small></h2>
          <div class="big">${fmtPx(sel, q.price)}<span class="${cls(q.pct)}">${fmtChg(sel, q)}</span></div></div>
      </div>
      <div class="ranges">${Object.keys(RANGES).map((r) => `<button type="button" data-range="${r}" aria-pressed="${r === range}">${r}</button>`).join('')}
        <span class="legend"><button type="button" class="tog" data-ma aria-pressed="${showMA}">이동평균</button>${showMA ? '<span><i style="background:#f59f00"></i>20일</span><span><i style="background:#7c5cff"></i>60일</span>' : ''}</span></div>
      <div class="chart-wrap"><canvas class="chart" id="chart"></canvas><div class="tip" id="tip" hidden></div></div>
      <div class="stats">
        <div class="stat"><span>전일 종가</span><b>${fmtPx(sel, q.prev)}</b></div>
        <div class="stat"><span>52주 최고</span><b>${fmtPx(sel, q.hi52)}</b></div>
        <div class="stat"><span>52주 최저</span><b>${fmtPx(sel, q.lo52)}</b></div>
        ${q.mcap ? `<div class="stat"><span>시가총액</span><b>${fmtBig(q.mcap)}${isKR(sel) ? '원' : ' $'}</b></div>` : ''}
        ${q.pe ? `<div class="stat"><span>PER</span><b>${q.pe.toFixed(1)}배</b></div>` : ''}
        ${q.vol ? `<div class="stat"><span>거래량</span><b>${fmtBig(q.vol)}</b></div>` : ''}
      </div>`;
    drawChart(h);
  }

  /* ---------- 캔들 차트 (canvas) ---------- */
  function ma(arr, n) {
    return arr.map((_, i) => {
      if (i < n - 1) return null;
      let s = 0;
      for (let k = i - n + 1; k <= i; k++) s += arr[k];
      return s / n;
    });
  }
  let chartState = null;
  function drawChart(h) {
    const cv = $('chart');
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth, H = cv.clientHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    if (!h || !h.c?.length) {
      g.fillStyle = '#8b95a1';
      g.font = '600 13px Pretendard, sans-serif';
      g.fillText('차트 데이터가 아직 없어요', 16, 30);
      chartState = null;
      return;
    }
    const N = RANGES[range];
    const all = h.c.map((c, i) => ({ t: h.t[i], o: h.o[i] ?? c, h: h.h[i] ?? c, l: h.l[i] ?? c, c }));
    const ma20 = ma(h.c, 20), ma60 = ma(h.c, 60);
    const off = Math.max(0, all.length - N);
    const bars = all.slice(off);
    const m20 = ma20.slice(off), m60 = ma60.slice(off);
    const padL = 8, padR = 62, padT = 10, padB = 24;
    const lows = bars.map((b) => b.l), highs = bars.map((b) => b.h);
    if (showMA) [...m20, ...m60].forEach((v) => v != null && (lows.push(v), highs.push(v)));
    let mn = Math.min(...lows), mx = Math.max(...highs);
    const pad = (mx - mn) * 0.06 || 1;
    mn -= pad;
    mx += pad;
    const cw = (W - padL - padR) / bars.length;
    const X = (i) => padL + cw * (i + 0.5);
    const Y = (v) => padT + (1 - (v - mn) / (mx - mn)) * (H - padT - padB);
    // 격자
    g.strokeStyle = '#eef1f5';
    g.fillStyle = '#8b95a1';
    g.font = '600 11px Pretendard, sans-serif';
    g.lineWidth = 1;
    for (let k = 0; k <= 4; k++) {
      const v = mn + ((mx - mn) * k) / 4;
      const y = Y(v);
      g.beginPath();
      g.moveTo(padL, y);
      g.lineTo(W - padR, y);
      g.stroke();
      g.fillText(fmtPx(sel, v).replace('원', ''), W - padR + 6, y + 4);
    }
    // 날짜
    const step = Math.max(1, Math.round(bars.length / 5));
    for (let i = 0; i < bars.length; i += step) g.fillText(bars[i].t.slice(5).replace('-', '/'), Math.max(padL, Math.min(W - padR - 30, X(i) - 14)), H - 6);
    // 캔들 (상승 빨강, 하락 파랑)
    const bw = Math.max(1, Math.min(9, cw * 0.65));
    bars.forEach((b, i) => {
      const upc = b.c >= b.o;
      g.strokeStyle = g.fillStyle = upc ? '#e5484d' : '#3182f6';
      g.beginPath();
      g.moveTo(X(i), Y(b.h));
      g.lineTo(X(i), Y(b.l));
      g.stroke();
      const y1 = Y(Math.max(b.o, b.c)), y2 = Y(Math.min(b.o, b.c));
      g.fillRect(X(i) - bw / 2, y1, bw, Math.max(1, y2 - y1));
    });
    const line = (arr, col) => {
      g.strokeStyle = col;
      g.lineWidth = 1.6;
      g.beginPath();
      let started = false;
      arr.forEach((v, i) => {
        if (v == null) return;
        if (!started) g.moveTo(X(i), Y(v)), (started = true);
        else g.lineTo(X(i), Y(v));
      });
      g.stroke();
    };
    if (showMA) {
      line(m20, '#f59f00');
      line(m60, '#7c5cff');
    }
    chartState = { bars, X, cw, padL, W, padR };
  }
  function onChartMove(e) {
    const tip = $('tip');
    if (!chartState || !tip) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.touches?.[0]?.clientX ?? e.clientX) - r.left;
    const i = Math.max(0, Math.min(chartState.bars.length - 1, Math.floor((x - chartState.padL) / chartState.cw)));
    const b = chartState.bars[i];
    if (!b) return;
    tip.hidden = false;
    tip.style.left = `${Math.min(r.width - 70, Math.max(70, chartState.X(i)))}px`;
    tip.style.top = '40px';
    tip.textContent = `${b.t} · 시 ${fmtPx(sel, b.o)} 고 ${fmtPx(sel, b.h)} 저 ${fmtPx(sel, b.l)} 종 ${fmtPx(sel, b.c)}`;
  }

  /* ---------- 뉴스·일정 ---------- */
  const ago = (t) => {
    if (!t) return '';
    const m = Math.round((Date.now() / 1000 - t) / 60);
    return m < 60 ? `${Math.max(1, m)}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
  };
  function renderNews() {
    const li = (n) => `<li><a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a><small>${esc(n.src || '')}${n.t ? ' · ' + ago(n.t) : ''}</small></li>`;
    $('newsKr').innerHTML = (snap.news?.kr || []).slice(0, 15).map(li).join('') || '<li class="empty">뉴스가 아직 없어요</li>';
    $('newsUs').innerHTML = (snap.news?.us || []).slice(0, 15).map(li).join('') || '<li class="empty">뉴스가 아직 없어요</li>';
    const rows = snap.earnings || [];
    if (!rows.length) {
      $('earnings').innerHTML = '<p class="empty">이번 주·다음 주 일정을 아직 못 가져왔어요</p>';
      return;
    }
    const byDay = new Map();
    rows.forEach((r) => {
      const d = (r.t || '').slice(0, 10) || '날짜 미정';
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d).push(r);
    });
    const WD = '일월화수목금토';
    const timing = { BMO: '장 전', AMC: '장 후', TAS: '시간 미정', TNS: '시간 미정' };
    $('earnings').innerHTML = [...byDay]
      .map(([d, list]) => {
        const dt = new Date(d + 'T12:00:00');
        const label = isNaN(dt) ? d : `${dt.getMonth() + 1}/${dt.getDate()} (${WD[dt.getDay()]})`;
        return `<div class="ev-day"><h3>${label}</h3>${list
          .slice(0, 12)
          .map(
            (r) =>
              `<div class="ev"><b>${esc(r.s)}</b><span class="nm">${esc(r.name || '')}</span><span class="r">${timing[r.timing] || ''}${r.est != null ? ` · 예상 EPS ${r.est}` : ''}${r.surp != null ? ` · <span class="${cls(r.surp)}">${sign(r.surp)}${r.surp.toFixed(1)}%</span>` : ''}</span></div>`,
          )
          .join('')}</div>`;
      })
      .join('');
  }

  /* ---------- 탭·이벤트 ---------- */
  function setTab(t) {
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === t)));
    ['market', 'stocks', 'news'].forEach((v) => ($(`view-${v}`).hidden = v !== t));
    localStorage.setItem('hq.tab', t);
    if (t === 'stocks') renderDetail();
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]');
    if (t) return setTab(t.dataset.tab);
    const o = e.target.closest('[data-open]');
    if (o) {
      sel = o.dataset.open;
      localStorage.setItem('hq.sel', sel);
      renderList();
      return setTab('stocks');
    }
    const s = e.target.closest('[data-sel]');
    if (s) {
      sel = s.dataset.sel;
      localStorage.setItem('hq.sel', sel);
      renderList();
      return renderDetail();
    }
    const r = e.target.closest('[data-range]');
    if (r) {
      range = r.dataset.range;
      localStorage.setItem('hq.range', range);
      return renderDetail();
    }
    if (e.target.closest('[data-ma]')) {
      showMA = !showMA;
      localStorage.setItem('hq.ma', showMA ? '1' : '0');
      return renderDetail();
    }
  });
  document.addEventListener('mousemove', (e) => e.target.id === 'chart' && onChartMove(e));
  document.addEventListener('touchmove', (e) => e.target.id === 'chart' && onChartMove(e), { passive: true });
  document.addEventListener('mouseout', (e) => e.target.id === 'chart' && $('tip') && ($('tip').hidden = true));
  let rz;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => !$('view-stocks').hidden && renderDetail(), 150);
  });

  /* ---------- 불러오기 ---------- */
  async function load() {
    try {
      const res = await fetch(`./data/snapshot.json?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status);
      snap = await res.json();
    } catch {
      $('updated').innerHTML = '아직 시장 데이터가 준비되지 않았어요. 잠시 후 다시 열어 주세요.';
      return;
    }
    const up = new Date(snap.updated);
    const mins = Math.round((Date.now() - up) / 60000);
    $('updated').innerHTML = `<b>${up.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</b> 기준 · ${
      mins < 60 ? `${Math.max(0, mins)}분 전` : `<span class="stale">${Math.round(mins / 60)}시간 전</span>`
    } 갱신 · 약 30분마다 새로 모아요`;
    renderMarket();
    renderList();
    renderNews();
    setTab(localStorage.getItem('hq.tab') || 'market');
  }
  load();
  setInterval(load, 5 * 60 * 1000);
})();
