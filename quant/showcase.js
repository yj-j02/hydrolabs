/* hydro Quant 화면 미리보기
   개인용 앱(hydro Quant)의 화면 구성을 같은 디자인(term.css)으로 다시 만든 공개 페이지.
   - 시장 화면: GitHub Actions가 30분마다 모으는 공개 데이터(data/snapshot.json)로 채움
   - 매매·계좌·AI·커리어 화면: 어떤 패널이 있는지 '구성'만 보여 줌 (실제 기능·데이터 없음) */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem('hqs.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('hqs.' + k, JSON.stringify(v)); } catch {} },
  };
  let S = null; // snapshot

  /* ---------- 숫자 ---------- */
  const isKR = (s) => /\.(KS|KQ)$/.test(s);
  const BBG = {
    '^KS11': 'KOSPI', '^KQ11': 'KOSDAQ', '^GSPC': 'SPX', '^IXIC': 'CCMP', '^DJI': 'INDU', '^SOX': 'SOX', '^N225': 'NKY', '^VIX': 'VIX',
    'KRW=X': 'USDKRW', 'JPYKRW=X': 'JPYKRW', '^TNX': 'US10Y', 'GC=F': 'GC1', 'CL=F': 'CL1', 'BTC-USD': 'XBT',
  };
  const tick = (s) => BBG[s] || s.replace(/\.(KS|KQ)$/, '');
  function px(s, v) {
    if (v == null) return '';
    if (s === '^TNX') return v.toFixed(3);
    if (s === 'JPYKRW=X') return (v * 100).toFixed(2);
    if (isKR(s)) return Math.round(v).toLocaleString('ko-KR');
    return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  const cls = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
  const sg = (v) => (v > 0 ? '+' : '');
  const chg = (s, q) => (q?.chg == null ? '' : sg(q.chg) + (s === 'JPYKRW=X' ? (q.chg * 100).toFixed(2) : s === '^TNX' ? q.chg.toFixed(3) : Math.abs(q.chg) >= 100 ? Math.round(q.chg).toLocaleString() : q.chg.toFixed(2)));
  const pct = (q) => (q?.pct == null ? '' : `${sg(q.pct)}${q.pct.toFixed(2)}%`);
  const nameOf = (s) => [...(S?.indices || []), ...(S?.watch || [])].find((x) => x.s === s)?.name || s;
  const ytd = (s) => {
    const h = S.history[s];
    if (!h?.c?.length) return null;
    const y = String(new Date().getFullYear());
    const i = h.t.findIndex((t) => t.startsWith(y));
    const base = i > 0 ? h.c[i - 1] : h.c[0];
    return base ? (h.c.at(-1) / base - 1) * 100 : null;
  };

  /* ---------- 화면 구성 (앱의 메뉴 그대로) ---------- */
  const IX = {
    WEI: [['아시아·한국', ['^KS11', '^KQ11', '^N225']], ['미국', ['^GSPC', '^IXIC', '^DJI', '^SOX']]],
    GLCO: [['에너지·금속', ['CL=F', 'GC=F']], ['디지털 자산', ['BTC-USD']]],
    FXC: [['원화', ['KRW=X', 'JPYKRW=X']]],
    GC: [['금리·변동성', ['^TNX', '^VIX']]],
  };
  const P = (fn, d, kind, opt = {}) => ({ fn, d, kind, ...opt });
  const LOCK = (fn, d, bullets) => P(fn, d, 'lock', { bullets });
  const MENU = [
    { name: '오늘', home: true, subs: [{ name: '오늘', layout: 1, panels: [P('TODAY', '🏠 오늘 (지금 할 일·시장·일정·브리핑·이번 달 손익)', 'today')] }] },
    {
      name: '시장 상황',
      subs: [
        { name: '지금', f: 'F4', layout: 4, panels: [P('WEI', '세계 주가지수', 'monitor', { g: 'WEI' }), P('GLCO', '원자재', 'monitor', { g: 'GLCO' }), P('FXC', '환율 크로스', 'monitor', { g: 'FXC' }), P('GC', '미 국채 금리·변동성', 'monitor', { g: 'GC' })] },
        { name: '종목·차트', layout: 2, panels: [P('W', '관심종목 (누르면 오른쪽 차트)', 'watch'), P('GP', '가격 차트', 'chart')] },
        { name: '수급·시간외', layout: 4, panels: [LOCK('FLOW', '🧭 내 종목 수급 (외국인·기관·개인 순매수, 시간외)', ['종목별 외국인·기관·개인 순매수 막대', '시간외 단일가 등락', '나무증권 연결 필요']), P('MKT', '지금 정규장인 시장 지수', 'monitor', { g: 'WEI' }), P('HEAD', '주요 헤드라인', 'news', { src: 'kr' }), LOCK('SQWK', '실시간 속보 스퀴크 + 키워드 알림', ['키워드가 들어간 속보가 오면 소리·배너', '소스별 색 구분'])] },
        { name: '브리핑', f: 'F1', layout: 4, panels: [P('BRIEF', '시장 브리핑 · 핵심 시세', 'brief'), P('HEAD', '주요 헤드라인', 'news', { src: 'kr' }), LOCK('EXPL', '지표 해설 (오르면·내리면 무슨 일이? 지금은 어떤 상태?)', ['VIX·금리·달러가 오르내릴 때 의미', '지금 값이 과거 대비 어디쯤인지']), P('EVTS', '실적 발표 일정 (미국 대형주)', 'earn')] },
        { name: '뉴스·속보', f: 'F2', layout: 4, panels: [P('TOP', '톱 뉴스 · 국내', 'news', { src: 'kr' }), P('NEWS', '뉴스 월 · 미국', 'news', { src: 'us' }), LOCK('SQWK', '실시간 속보 스퀴크 + 키워드 알림', ['실시간 속보 흐름', '키워드 알림·소리']), LOCK('MAP', '뉴스 지도 (세계 이슈 애니메이션)', ['기사 위치를 세계 지도에 점으로', '드래그·휠 확대'])] },
        { name: '지도', f: 'F3', layout: 1, panels: [LOCK('MAP', '뉴스 지도 (드래그·휠 확대 · 세계 이슈 애니메이션)', ['세계 지도 위에 지역별 이슈', '최근 1시간 확산 속도', '지역을 누르면 그 지역 뉴스'])] },
        { name: '예측시장', f: 'F5', layout: 1, panels: [LOCK('ODDS', '예측시장 (Kalshi 실시간 확률)', ['금리 인하·선거 등 확률 변화 그래프', '7일 추이'])] },
        { name: '리서치', f: 'F8', layout: 1, panels: [LOCK('RSCH', '리서치 (한국은행 이슈노트·증권사 리포트)', ['최신 리포트 목록', 'AI 요약'])] },
      ],
    },
    {
      name: '데이터 투자',
      subs: [
        { name: '실시간 신호', layout: 4, panels: [LOCK('SIG', '🚦 실시간 신호 (저장한 전략이 오늘 조건을 채웠는지)', ['전략별 오늘 신호 켜짐/꺼짐', '조건별 현재값']), LOCK('STB', '🧪 전략 빌더', ['복합 조건', '최대 20년 백테스트']), LOCK('DIP', '⚡ 급락 매수 실전', ['−10% 신호', '규칙대로 몇 주']), P('MKT', '시장 지수', 'monitor', { g: 'WEI' })] },
        { name: '모의 자동매매', layout: 4, panels: [LOCK('AUTO', '모의 자동매매 (확정 종가로 판단해 모의 계좌에 주문)', ['1회·일일 매수 한도', '연속 실패 자동 정지', '백테스트와 실제 비교']), LOCK('SIG', '🚦 실시간 신호', ['전략별 신호']), LOCK('STB', '🧪 전략 빌더', ['전략 저장']), P('MKT', '시장 지수', 'monitor', { g: 'WEI' })] },
        { name: '시나리오·위험', layout: 4, panels: [LOCK('RISK', '시나리오·위험 분석 (변동성·최대 낙폭·VaR·과거 폭락 재현)', ['보유 비중 기준 VaR 95%', '2008·2020 폭락 재현']), LOCK('ACCT', '💼 내 계좌', ['조회 전용']), LOCK('BETA', '베타 회귀 (지수 대비 민감도·상관·알파)', ['산점도·회귀선']), P('MKT', '시장 지수', 'monitor', { g: 'WEI' })] },
        { name: '전략 만들기', f: 'F10', layout: 4, panels: [LOCK('STB', '🧪 전략 빌더 (복합 조건·최대 20년 백테스트·추천 조합)', ['RSI·이동평균·급락 등 조건 조합', '60%/40% 기간 분리 검증', '수천 개 조합 자동 탐색']), LOCK('DIP', '⚡ 급락 매수 실전', ['실시간 신호', '내 매매 기록']), LOCK('LEV', '🎢 레버리지 ETF (급락 순위·손실 감쇠)', ['기초자산 대비 괴리']), LOCK('WKR', '📒 주간 매매 리포트', ['규칙과 비교', '가장 큰 실수'])] },
        { name: '전문가 방법', layout: 2, panels: [LOCK('GURU', '🎓 전문가 방법 (유명 투자자의 공개 원칙을 단순화한 규칙)', ['버핏·린치 등 기준으로 종목 거르기']), LOCK('FUND', '🏦 운용사 포트폴리오 (13F 공시)', ['보유 종목·비중·분기 변화'])] },
        { name: '운용사 포트폴리오', layout: 2, panels: [LOCK('FUND', '🏦 운용사 포트폴리오 (블랙록·버크셔 등 13F 공시)', ['보유 종목·비중', '분기별 사고판 종목']), LOCK('GURU', '🎓 전문가 방법', ['규칙 기반 종목 거르기'])] },
        { name: '퀀트 실험실', layout: 4, panels: [LOCK('QNT', '퀀트 실험실 (추천 전략·내 전략 오늘 신호·과거 성적)', ['전략 비교', '자동 검사']), LOCK('LEV', '🎢 레버리지 ETF', ['손실 감쇠']), LOCK('WKR', '📒 주간 매매 리포트', ['AI 리뷰']), LOCK('DIP', '⚡ 급락 매수', ['신호'])] },
      ],
    },
    { name: '내 계좌', subs: [{ name: '내 계좌', f: 'F6', layout: 4, panels: [LOCK('ACCT', '💼 내 계좌 (나무증권 실제 잔고·예수금·평가손익·최근 체결, 조회 전용)', ['보유 종목·평가손익', '예수금', '최근 체결']), LOCK('PNL', '💰 손익·세금 (실현·평가 손익, 해외주식 양도세 추정)', ['월별 손익 막대', '예상 양도세']), LOCK('PORT', '포트폴리오 (실시간 평가)', ['비중 도넛']), P('W', '관심종목', 'watch')] }] },
    { name: '커리어', subs: [{ name: '커리어', f: 'F9', layout: 4, panels: [LOCK('TODO', '할 일 (노션 연동)', ['노션 할 일 DB와 동기화']), LOCK('PIPE', '취업 전형 현황 + 할 일 그래프 (노션)', ['전형 단계별 기업 수']), P('N', '뉴스 검색', 'news', { src: 'kr' }), LOCK('CONV', '환율 계산기 + 일본 연봉 원화 환산', ['엔→원 실시간 환산'])] }] },
  ];
  let cur = store.get('cur', [1, 0]);
  if (!MENU[cur[0]]?.subs[cur[1]]) cur = [1, 0];
  let chartSym = store.get('chart', '005930.KS');
  const layouts = store.get('layouts', {});

  /* ---------- 상단·사이드 ---------- */
  function drawNav() {
    $('#ws').innerHTML = MENU.map((m, i) => `<button role="tab" data-m="${i}" aria-selected="${i === cur[0]}" class="${m.home ? 'home' : ''}">${esc(m.name)}${m.subs.every((s) => s.panels.every((p) => p.kind === 'lock')) ? ' <small class="lk">🔒</small>' : ''}</button>`).join('');
    const m = MENU[cur[0]];
    $('#subws').innerHTML = m.subs.length > 1
      ? m.subs.map((s, j) => `<button role="tab" data-s="${j}" aria-selected="${j === cur[1]}">${esc(s.name)}${s.f ? `<small>${s.f}</small>` : ''}</button>`).join('')
      : `<b>${esc(m.subs[0].name)}</b>`;
  }
  function drawTape() {
    const syms = ['^GSPC', '^IXIC', '^DJI', '^KS11', '^KQ11', '^N225', '^SOX', 'CL=F', 'GC=F', 'KRW=X', 'JPYKRW=X', '^TNX', '^VIX', 'BTC-USD'];
    const one = syms.map((s) => { const q = S.quotes[s]; return `<span class="tk"><b>${tick(s)}</b><span>${px(s, q?.price)}</span> <span class="q ${cls(q?.pct)}">${pct(q)}</span></span>`; }).join('');
    $('#tape-in').innerHTML = one + one;
  }

  /* ---------- 패널 ---------- */
  function panelHtml(p, i) {
    return `<section class="pnl${i === 0 ? ' on' : ''}" data-i="${i}"><div class="pnl-bar"><b class="pnl-no">${i + 1}</b><button class="pnl-nav" disabled>◀</button><button class="pnl-nav" disabled>▶</button><input class="pnl-cmd" placeholder="종목 또는 기능 입력" disabled aria-label="명령 (미리보기에서는 쓸 수 없어요)"><span class="pnl-title" title="${esc(p.fn)} ${esc(p.d)}"><b>${esc(p.fn)}</b>${esc(p.d)}</span>${p.kind === 'lock' ? '<span class="lk-badge">🔒 개인용 앱 전용</span>' : ''}<button class="pnl-max" data-max="${i}" title="최대화">□</button></div><div class="pnl-menu"></div><div class="pnl-body">${body(p, i)}</div></section>`;
  }
  const sect = (t, h) => `<div class="sect"><h4>${t}</h4>${h}</div>`;
  function monitor(groups) {
    let h = '<table class="t"><thead><tr><th class="l"></th><th class="l">티커</th><th class="l">이름</th><th>현재가</th><th>변동</th><th>변동%</th><th>YTD%</th><th>52주 고</th><th>52주 저</th></tr></thead><tbody>';
    let n = 0;
    for (const [g, list] of groups) {
      h += `<tr class="grp"><td colspan="9">${esc(g)}</td></tr>`;
      for (const s of list) {
        const q = S.quotes[s] || {};
        const y = ytd(s);
        h += `<tr class="row" data-chart="${esc(s)}"><td class="no">${++n})</td><td class="tick l">${tick(s)}</td><td class="nm">${esc(nameOf(s))}</td><td>${px(s, q.price)}</td><td class="${cls(q.chg)}">${chg(s, q)}</td><td class="${cls(q.pct)}">${pct(q)}</td><td class="${cls(y)}">${y == null ? '' : sg(y) + y.toFixed(1) + '%'}</td><td class="mute">${px(s, q.hi52)}</td><td class="mute">${px(s, q.lo52)}</td></tr>`;
      }
    }
    return h + '</tbody></table>';
  }
  const ago = (t) => { if (!t) return ''; const d = new Date(t * 1000); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const newsList = (items) => `<ul class="news">${(items || []).slice(0, 40).map((n, k) => `<li data-id="${k}"><span class="tm">${ago(n.t)}</span><span class="src" title="${esc(n.src)}">${esc((n.src || '').slice(0, 6))}</span><span class="hd"><a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a></span></li>`).join('') || '<li class="mute"><span></span><span></span><span>표시할 뉴스가 없습니다.</span></li>'}</ul>`;
  function body(p, i) {
    switch (p.kind) {
      case 'monitor':
        return monitor(IX[p.g]);
      case 'watch':
        return monitor([['한국', S.watch.filter((w) => isKR(w.s)).map((w) => w.s)], ['미국·ETF', S.watch.filter((w) => !isKR(w.s)).map((w) => w.s)]]);
      case 'chart':
        return `<div class="sc-chart-head" id="ch-head-${i}"></div><div class="sc-chart" id="chart-${i}"></div>`;
      case 'news':
        return newsList(S.news?.[p.src]);
      case 'earn':
        return earnTable();
      case 'brief':
        return brief();
      case 'today':
        return today();
      case 'lock':
        return lockBody(p);
      default:
        return '';
    }
  }
  function lockBody(p) {
    const sk = Array.from({ length: 6 }, (_, k) => `<div class="sk-row"><i style="width:${30 + ((k * 17) % 40)}%"></i><i style="width:14%"></i><i style="width:10%"></i></div>`).join('');
    return `<div class="lk-wrap"><div class="lk-card"><div class="lk-ico">🔒</div><b>${esc(p.fn)} · 개인용 앱 전용 화면</b><p>${esc(p.d)}</p>${p.bullets?.length ? `<ul>${p.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}<small>계좌·주문·API 키·AI가 필요한 화면이라 공개 미리보기에서는 구성만 보여줘요.</small></div><div class="sk">${sk}</div></div>`;
  }
  function earnTable() {
    const rows = S.earnings || [];
    if (!rows.length) return '<div class="msg">이번 주·다음 주 일정을 아직 못 가져왔어요.</div>';
    const T = { BMO: '장 전', AMC: '장 후' };
    return `<table class="t"><thead><tr><th class="l">날짜</th><th class="l">티커</th><th class="l">회사</th><th>시점</th><th>예상 EPS</th><th>서프라이즈</th></tr></thead><tbody>${rows
      .slice(0, 40)
      .map((r) => `<tr><td class="l mute">${esc((r.t || '').slice(5, 10).replace('-', '/'))}</td><td class="tick l">${esc(r.s)}</td><td class="nm">${esc(r.name || '')}</td><td class="mute">${T[r.timing] || ''}</td><td>${r.est ?? ''}</td><td class="${cls(r.surp)}">${r.surp == null ? '' : sg(r.surp) + r.surp.toFixed(1) + '%'}</td></tr>`)
      .join('')}</tbody></table>`;
  }
  function brief() {
    const core = ['^GSPC', '^IXIC', '^KS11', '^N225', 'KRW=X', '^TNX', 'CL=F', 'GC=F', '^VIX', 'BTC-USD'];
    const t = `<table class="t"><tbody>${core.map((s) => { const q = S.quotes[s] || {}; return `<tr class="row" data-chart="${esc(s)}"><td class="tick l">${tick(s)}</td><td class="nm">${esc(nameOf(s))}</td><td>${px(s, q.price)}</td><td class="${cls(q.pct)}">${pct(q)}</td></tr>`; }).join('')}</tbody></table>`;
    // 앱과 같은 방식의 간단한 시장 국면 점수: 위험자산 오르면 +, 공포지수·금·금리 오르면 −
    const w = [['^GSPC', 1, '주식'], ['^VIX', -1, '공포지수'], ['GC=F', -1, '금'], ['^TNX', -1, '미 국채 금리'], ['BTC-USD', 1, '비트코인']];
    const parts = w.map(([s, sign, nm]) => { const p = S.quotes[s]?.pct ?? 0; return { nm, p, sc: Math.max(-100, Math.min(100, p * sign * 40)) }; });
    const score = Math.round(parts.reduce((a, b) => a + b.sc, 0) / parts.length);
    const label = score > 20 ? '위험선호' : score < -20 ? '위험회피' : '혼조';
    const reg = `<div style="padding:8px 10px"><span class="${score > 20 ? 'up' : score < -20 ? 'down' : 'amber'}" style="font-size:18px;font-weight:800">${label}</span> <span class="mute">종합 점수 ${score} (−100~+100)</span></div><table class="t"><tbody>${parts.map((x) => `<tr><td class="l">${x.nm}</td><td class="${cls(x.p)}">${sg(x.p)}${x.p.toFixed(2)}%</td><td style="width:45%"><div class="sc-bar"><i class="${x.sc >= 0 ? 'up' : 'down'}" style="left:${x.sc >= 0 ? 50 : 50 + x.sc / 2}%;width:${Math.abs(x.sc) / 2}%"></i></div></td></tr>`).join('')}</tbody></table>`;
    return sect('핵심 시세', t) + sect('시장 국면 (자산 간 등락으로 계산)', reg);
  }
  function today() {
    const d = new Date();
    const WD = '일월화수목금토';
    const mk = ['^GSPC', '^IXIC', '^KS11', 'KRW=X', 'GC=F', '^VIX', 'BTC-USD'];
    const card = (cl, t, h, more = '') => `<section class="td-card ${cl}"><h3>${t}${more}</h3>${h}</section>`;
    const mkt = `<div class="sc-mini">${mk.map((s) => { const q = S.quotes[s] || {}; return `<div class="sc-mc" data-chart="${esc(s)}"><span>${esc(nameOf(s))}</span><b>${px(s, q.price)}</b><em class="${cls(q.pct)}">${pct(q)}</em></div>`; }).join('')}</div>`;
    const ev = (S.earnings || []).slice(0, 6).map((r) => `<div class="sc-ev"><b>${esc(r.s)}</b><span>${esc(r.name || '')}</span><em>${esc((r.t || '').slice(5, 10).replace('-', '/'))}</em></div>`).join('') || '<div class="msg">가까운 일정이 없어요.</div>';
    const hd = (S.news?.kr || []).slice(0, 5).map((n) => `<a class="sc-hd" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a>`).join('');
    return `<div class="today"><header class="td-top"><div><div class="td-date">${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일</div><h2>오늘 시장 한눈에</h2></div></header>
      <div class="td-grid"><div class="td-col main">
        ${card('td-now', '지금 할 일', lockBody({ fn: 'DIP', d: '감시 종목이 −10% 신호에 닿으면 여기에 할 일이 떠요', bullets: ['급락 매수 감시 종목', '창을 닫아도 서버가 계속 감시 · 텔레그램 알림'] }))}
        ${card('', '주요 헤드라인', hd || '<div class="msg">뉴스가 없어요</div>')}
      </div><div class="td-col side">
        ${card('', '시장', mkt)}
        ${card('', '실적 일정', ev)}
        ${card('', '이번 달', '<div class="msg">💰 실현 손익·예상 양도세는 개인용 앱에서 계좌를 연결하면 보여요.</div>')}
      </div></div></div>`;
  }

  /* ---------- 차트 ---------- */
  const charts = [];
  function drawCharts() {
    charts.splice(0).forEach((c) => c.remove());
    document.querySelectorAll('.sc-chart').forEach((el) => {
      const i = el.id.split('-')[1];
      const s = chartSym;
      const h = S.history[s];
      const q = S.quotes[s] || {};
      $(`#ch-head-${i}`).innerHTML = `<b>${esc(nameOf(s))}</b> <span class="mute">${tick(s)}</span> <span class="big">${px(s, q.price)}</span> <span class="${cls(q.pct)}">${chg(s, q)} (${pct(q)})</span>`;
      if (!h?.c?.length || !window.LightweightCharts) return;
      const dark = document.body.classList.contains('mode-dark');
      const c = LightweightCharts.createChart(el, {
        autoSize: true,
        layout: { background: { color: 'rgba(0,0,0,0)' }, textColor: dark ? '#9aa1ab' : '#6b7078', fontFamily: 'Pretendard, sans-serif', fontSize: 11 },
        grid: { vertLines: { color: dark ? 'rgba(255,255,255,.05)' : 'rgba(17,19,22,.06)' }, horzLines: { color: dark ? 'rgba(255,255,255,.05)' : 'rgba(17,19,22,.06)' } },
        rightPriceScale: { borderColor: dark ? 'rgba(255,255,255,.12)' : 'rgba(17,19,22,.12)' },
        timeScale: { borderColor: dark ? 'rgba(255,255,255,.12)' : 'rgba(17,19,22,.12)' },
      });
      const prec = isKR(s) ? 0 : s === '^TNX' ? 3 : 2;
      const cs = c.addCandlestickSeries({ upColor: '#2bd45a', downColor: '#ff3b30', borderVisible: false, wickUpColor: '#2bd45a', wickDownColor: '#ff3b30', priceFormat: { type: 'price', precision: prec, minMove: 1 / 10 ** prec } });
      cs.setData(h.t.map((t, k) => ({ time: t, open: h.o[k] ?? h.c[k], high: h.h[k] ?? h.c[k], low: h.l[k] ?? h.c[k], close: h.c[k] })).filter((b) => b.close != null));
      const ma = (n, col) => {
        const line = c.addLineSeries({ color: col, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
        line.setData(h.c.map((_, k) => (k < n - 1 ? null : { time: h.t[k], value: h.c.slice(k - n + 1, k + 1).reduce((a, b) => a + b, 0) / n })).filter(Boolean));
      };
      ma(20, '#f5a623');
      ma(60, '#8b5cf6');
      c.timeScale().fitContent();
      charts.push(c);
    });
  }

  /* ---------- 그리기 ---------- */
  function render() {
    drawNav();
    const sub = MENU[cur[0]].subs[cur[1]];
    const key = `${cur[0]}.${cur[1]}`;
    const lay = layouts[key] || sub.layout;
    const grid = $('#grid');
    grid.dataset.layout = String(Math.min(lay, sub.panels.length));
    grid.classList.remove('maxed');
    $('#layBtn').textContent = `패널 ${grid.dataset.layout} ▾`;
    grid.innerHTML = sub.panels.slice(0, Math.max(lay, 1)).map(panelHtml).join('');
    drawCharts();
  }
  document.addEventListener('click', (e) => {
    const m = e.target.closest('[data-m]');
    if (m) { cur = [+m.dataset.m, 0]; store.set('cur', cur); return render(); }
    const s = e.target.closest('[data-s]');
    if (s) { cur = [cur[0], +s.dataset.s]; store.set('cur', cur); return render(); }
    const row = e.target.closest('[data-chart]');
    if (row && !e.target.closest('a')) {
      chartSym = row.dataset.chart;
      store.set('chart', chartSym);
      // 차트가 있는 '종목·차트' 탭으로
      const subI = MENU[1].subs.findIndex((x) => x.panels.some((p) => p.kind === 'chart'));
      cur = [1, subI];
      store.set('cur', cur);
      return render();
    }
    const mx = e.target.closest('[data-max]');
    if (mx) {
      const pnl = mx.closest('.pnl');
      const on = !pnl.classList.contains('max');
      document.querySelectorAll('.pnl').forEach((x) => x.classList.remove('max'));
      pnl.classList.toggle('max', on);
      $('#grid').classList.toggle('maxed', on);
      return;
    }
    if (e.target.closest('#layBtn')) { $('#layouts').hidden = !$('#layouts').hidden; return; }
    const l = e.target.closest('[data-l]');
    if (l) { layouts[`${cur[0]}.${cur[1]}`] = +l.dataset.l; store.set('layouts', layouts); $('#layouts').hidden = true; return render(); }
    if (e.target.closest('#modeBtn')) {
      const dark = !document.body.classList.contains('mode-dark');
      document.body.classList.toggle('mode-dark', dark);
      document.body.classList.toggle('mode-light', !dark);
      $('#modeBtn').textContent = dark ? '라이트 모드' : '다크 모드';
      store.set('dark', dark);
      return render();
    }
    if (e.target.closest('#sideBtn')) document.body.classList.toggle('side-off');
    if (!e.target.closest('#layMenu')) $('#layouts').hidden = true;
  });

  async function load() {
    try {
      S = await (await fetch(`data/snapshot.json?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' })).json();
    } catch {
      S = { indices: [], watch: [], quotes: {}, history: {}, news: {}, earnings: [] };
      $('#conn span').textContent = '데이터 준비 중';
    }
    if (S.updated) {
      const up = new Date(S.updated);
      $('#conn span').textContent = `${String(up.getHours()).padStart(2, '0')}:${String(up.getMinutes()).padStart(2, '0')} 기준 · 30분 갱신`;
    }
    drawTape();
    render();
  }
  if (store.get('dark', false)) { document.body.classList.replace('mode-light', 'mode-dark'); $('#modeBtn').textContent = '라이트 모드'; }
  // 왼쪽 아래 시계 (앱과 같은 자리)
  const tickClock = () => {
    const k = new Date(Date.now() + 9 * 3600e3);
    const t = [k.getUTCHours(), k.getUTCMinutes(), k.getUTCSeconds()].map((x) => String(x).padStart(2, '0')).join(':');
    $('#clocks').innerHTML = `<div class="clk"><span class="cc"><i class="dot on"></i>대한민국</span><b>${t}</b></div>`;
  };
  tickClock();
  setInterval(tickClock, 1000);
  load();
})();
