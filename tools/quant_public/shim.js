/* hydro Quant 공개판: 앱의 /api/ 요청을 GitHub가 30분마다 녹화해 둔 응답(./api/)으로 돌려준다.
   주문·계좌·AI·키 설정 같은 기능은 공개판에 없으므로 막는다. */
(() => {
  const BASE = new URL('./api/', document.currentScript.src).href;
  const BLOCK = /^\/api\/(order|acct|nh|nhplug|auto|strat|dip|ai|groq|telegram|notify|notion|keys|lan|quit|dart\/config|ticks|quant|pnl|port|trades|tax)/;
  let idxP = null;
  const index = () => (idxP ||= fetch(BASE + 'index.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : { files: {}, quotes: 'quotes.json' })).catch(() => ({ files: {} })));
  let quotesP = null;
  const quotes = () => (quotesP ||= index().then((ix) => fetch(BASE + (ix.quotes || 'quotes.json')).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))));
  const norm = (u) => {
    const url = new URL(u, location.origin);
    const q = [...url.searchParams.entries()].filter(([k]) => k !== 'k' && k !== '_').sort(([a], [b]) => a.localeCompare(b));
    return url.pathname.replace(/^.*?(\/api\/)/, '/api/') + (q.length ? '?' + q.map(([k, v]) => `${k}=${v}`).join('&') : '');
  };
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const nope = (msg) => json({ detail: msg || '공개 버전에서는 볼 수 없는 화면이에요. (시장·뉴스·종목 화면만 공개돼요)' }, 404);
  const realFetch = window.fetch.bind(window);

  async function answer(path, method) {
    const p = path.split('?')[0];
    if (method !== 'GET' || BLOCK.test(p)) return nope('공개 버전에서는 주문·계좌·AI·설정 기능을 쓸 수 없어요.');
    if (p === '/api/status') return json({ ok: true, public: true });
    if (p === '/api/version') return json((await index()).version || {});
    if (p === '/api/quotes') {
      const want = (new URL(path, location.origin).searchParams.get('s') || '').split(',').filter(Boolean);
      const all = await quotes();
      const out = {};
      want.forEach((s) => all[s] && (out[s] = all[s]));
      return json(out);
    }
    const ix = await index();
    const key = norm(path);
    const file = ix.files?.[key];
    if (file) {
      const r = await realFetch(BASE + file);
      if (r.ok) return new Response(await r.text(), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    // 같은 경로의 다른 쿼리라도 하나 있으면 (예: 다른 기간) 그걸로 보여 준다
    const near = Object.keys(ix.files || {}).find((k) => k.split('?')[0] === p && (p !== '/api/history' && p !== '/api/profile' && p !== '/api/financials'));
    if (near) return answer(near, 'GET');
    return nope('공개 버전은 30분마다 미리 받아 둔 데이터만 보여줘요. 이 종목·화면은 아직 받아 두지 않았어요.');
  }

  window.fetch = (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const method = (init.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
    let path;
    try {
      path = new URL(url, location.href).pathname.includes('/api/') ? norm(url) : null;
    } catch {
      path = null;
    }
    if (!path) return realFetch(input, init);
    return answer(path, method);
  };

  // 실시간 스트림 대신 녹화된 시세를 한 번 흘려보낸다
  const RealES = window.EventSource;
  window.EventSource = function (url) {
    if (!String(url).includes('/api/')) return new RealES(url);
    const es = { onmessage: null, onopen: null, onerror: null, close() {}, addEventListener() {}, readyState: 1 };
    setTimeout(async () => {
      es.onopen && es.onopen();
      const q = await quotes();
      es.onmessage && es.onmessage({ data: JSON.stringify({ q, ws: false }) });
      // 연결 표시가 끊김으로 바뀌지 않도록 주기적으로 빈 신호
      setInterval(() => es.onmessage && es.onmessage({ data: '{}' }), 15000);
    }, 50);
    return es;
  };
})();
