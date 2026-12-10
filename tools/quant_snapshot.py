"""hydro quant 공개용 시장 스냅샷.

GitHub Actions가 주기적으로 실행해서 public/quant/data/snapshot.json 을 만든다.
공개 무료 데이터(Yahoo 시세, Google 뉴스 RSS)만 쓰고, 계좌·주문·API 키·AI 기능은 전혀 포함하지 않는다.
한 부분이 실패해도 나머지는 만들고, 직전에 공개된 스냅샷 값으로 빈 곳을 채운다.
"""
import json
import math
import os
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone
from urllib.parse import quote_plus

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'quant', 'data', 'snapshot.json')
PREV_URL = 'https://yj-j02.github.io/hydrolabs/quant/data/snapshot.json'
KST = timezone(timedelta(hours=9))

INDICES = [
    ('^KS11', '코스피', 'kr'), ('^KQ11', '코스닥', 'kr'), ('^GSPC', 'S&P 500', 'us'), ('^IXIC', '나스닥', 'us'),
    ('^DJI', '다우', 'us'), ('^SOX', '필라델피아 반도체', 'us'), ('^N225', '니케이 225', 'jp'), ('^VIX', 'VIX 공포지수', 'us'),
    ('KRW=X', '원/달러', 'fx'), ('JPYKRW=X', '원/100엔', 'fx'), ('^TNX', '미 국채 10년', 'rate'),
    ('GC=F', '금', 'cmd'), ('CL=F', 'WTI 원유', 'cmd'), ('BTC-USD', '비트코인', 'crypto'),
]
WATCH = [
    ('005930.KS', '삼성전자'), ('000660.KS', 'SK하이닉스'), ('035420.KS', 'NAVER'), ('005380.KS', '현대차'),
    ('NVDA', '엔비디아'), ('AAPL', '애플'), ('MSFT', '마이크로소프트'), ('GOOGL', '알파벳'), ('AMZN', '아마존'),
    ('META', '메타'), ('TSLA', '테슬라'), ('TSM', 'TSMC'), ('QQQ', 'QQQ (나스닥100 ETF)'), ('SPY', 'SPY (S&P500 ETF)'),
    ('SOXL', 'SOXL (반도체 3배)'),
]


def num(v):
    try:
        f = float(v)
        return None if math.isnan(f) or math.isinf(f) else round(f, 4)
    except Exception:
        return None


def load_prev():
    try:
        with urllib.request.urlopen(PREV_URL, timeout=20) as r:
            return json.load(r)
    except Exception as e:
        print('prev snapshot unavailable:', e)
        return {}


def history_all(syms):
    import yfinance as yf
    out = {}
    for s in syms:
        for attempt in range(2):
            try:
                h = yf.Ticker(s).history(period='1y', interval='1d', auto_adjust=False)
                if h is None or h.empty:
                    break
                t, o, hi, lo, c, v = [], [], [], [], [], []
                for ts, r in h.iterrows():
                    close = num(r['Close'])
                    if close is None:
                        continue
                    t.append(ts.strftime('%Y-%m-%d'))
                    o.append(num(r['Open']))
                    hi.append(num(r['High']))
                    lo.append(num(r['Low']))
                    c.append(close)
                    v.append(num(r.get('Volume')))
                out[s] = {'t': t, 'o': o, 'h': hi, 'l': lo, 'c': c, 'v': v}
                break
            except Exception as e:
                print('history fail', s, e)
                time.sleep(2)
    return out


def quotes_all(syms):
    """Yahoo v7 quote(장중 현재가 포함). 실패하면 빈 dict — 그때는 일봉 마지막 값을 쓴다."""
    try:
        from yfinance.data import YfData
        out = {}
        d = YfData().get_raw_json('https://query1.finance.yahoo.com/v7/finance/quote?', params={'symbols': ','.join(syms), 'formatted': 'false'})
        for q in (d.get('quoteResponse') or {}).get('result') or []:
            out[q.get('symbol')] = {
                'price': num(q.get('regularMarketPrice')),
                'prev': num(q.get('regularMarketPreviousClose')),
                'chg': num(q.get('regularMarketChange')),
                'pct': num(q.get('regularMarketChangePercent')),
                'state': q.get('marketState'),
                'time': q.get('regularMarketTime'),
                'cur': q.get('currency'),
                'mcap': num(q.get('marketCap')),
                'hi52': num(q.get('fiftyTwoWeekHigh')),
                'lo52': num(q.get('fiftyTwoWeekLow')),
                'pe': num(q.get('trailingPE')),
                'vol': num(q.get('regularMarketVolume')),
            }
        return out
    except Exception as e:
        print('quote batch fail', e)
        return {}


def quote_from_hist(h):
    c = [x for x in (h or {}).get('c', []) if x is not None]
    if len(c) < 2:
        return None
    price, prev = c[-1], c[-2]
    return {'price': price, 'prev': prev, 'chg': round(price - prev, 4), 'pct': round((price / prev - 1) * 100, 4) if prev else None,
            'hi52': max(c), 'lo52': min(c), 'state': 'CLOSED', 'fromHistory': True}


def news(qtext, lang, n=25):
    import feedparser
    loc = {'ko': 'hl=ko&gl=KR&ceid=KR:ko'}.get(lang, 'hl=en-US&gl=US&ceid=US:en')
    url = f'https://news.google.com/rss/search?q={quote_plus(qtext)}+when:2d&{loc}'
    try:
        f = feedparser.parse(url)
        items = []
        for e in f.entries[:n]:
            src = getattr(e, 'source', None)
            title = e.get('title', '')
            srcname = src.get('title') if isinstance(src, dict) else None
            if srcname and title.endswith(' - ' + srcname):
                title = title[: -len(srcname) - 3]
            ts = e.get('published_parsed')
            items.append({'title': title, 'link': e.get('link'), 'src': srcname, 't': int(time.mktime(ts)) if ts else None})
        return items
    except Exception as e:
        print('news fail', qtext, e)
        return []


def earnings_week(min_cap=2e10):
    try:
        import yfinance as yf
        mon = date.today() - timedelta(days=date.today().weekday())
        cal = yf.Calendars(start=mon, end=mon + timedelta(days=14))
        df = cal.get_earnings_calendar(market_cap=min_cap, filter_most_active=False, start=mon, end=mon + timedelta(days=14), limit=100)
        rows = []
        if df is None or df.empty:
            return rows
        for sym, r in df.iterrows():
            ts = r.get('Event Start Date')
            txt = lambda v: v if isinstance(v, str) else None  # noqa: E731
            rows.append({'s': sym, 'name': txt(r.get('Company')), 'mcap': num(r.get('Marketcap')), 't': ts.isoformat() if hasattr(ts, 'isoformat') else None,
                         'timing': txt(r.get('Timing')), 'est': num(r.get('EPS Estimate')), 'rep': num(r.get('Reported EPS')), 'surp': num(r.get('Surprise(%)'))})
        rows.sort(key=lambda x: (x['t'] or '', -(x['mcap'] or 0)))
        return rows
    except Exception as e:
        print('earnings fail', e)
        return []


def main():
    prev = load_prev()
    idx_syms = [s for s, *_ in INDICES]
    w_syms = [s for s, _ in WATCH]
    hist = history_all(idx_syms + w_syms)
    quotes = quotes_all(idx_syms + w_syms)
    pq, ph = prev.get('quotes', {}), prev.get('history', {})
    for s in idx_syms + w_syms:
        if s not in hist and s in ph:
            hist[s] = ph[s]  # 이번에 못 받았으면 직전 값 유지
        if not quotes.get(s) or quotes[s].get('price') is None:
            q = quote_from_hist(hist.get(s)) or pq.get(s)
            if q:
                quotes[s] = q
    snap = {
        'updated': datetime.now(KST).isoformat(timespec='seconds'),
        'indices': [{'s': s, 'name': n, 'group': g} for s, n, g in INDICES],
        'watch': [{'s': s, 'name': n} for s, n in WATCH],
        'quotes': quotes,
        'history': hist,
        'news': {
            'kr': news('코스피 OR 증시 OR 환율', 'ko') or prev.get('news', {}).get('kr', []),
            'us': news('stock market OR Wall Street', 'en') or prev.get('news', {}).get('us', []),
        },
        'earnings': earnings_week() or prev.get('earnings', []),
        'note': '공개 무료 데이터(Yahoo Finance, Google News) 스냅샷 · 약 30분마다 갱신 · 투자 조언이 아닙니다',
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(snap, f, ensure_ascii=False, separators=(',', ':'))
    print('wrote', OUT, len(hist), 'histories,', len(quotes), 'quotes')
    if not hist and not prev:
        sys.exit(0)


if __name__ == '__main__':
    main()
