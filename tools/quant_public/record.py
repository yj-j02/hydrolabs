"""비공개 앱 서버(127.0.0.1:8800)를 실제 화면으로 열어서, 공개할 화면들이 부르는 /api/ 응답을 녹화한다.

python tools/quant_public/record.py <출력 폴더>
녹화하는 것: 시장 상황(지금·브리핑·뉴스·속보·지도) 화면, 그리고 아래 종목들의 종합(BQ)·차트(GP) 화면.
주문·계좌·AI·설정 요청은 녹화하지 않는다.
"""
import hashlib
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qsl, urlparse

from playwright.sync_api import sync_playwright

BASE = os.environ.get('HQ_BASE', 'http://127.0.0.1:8800')
SKIP = re.compile(r'^/api/(stream|order|acct|nh|nhplug|auto|strat|dip|ai|groq|telegram|notify|notion|keys|lan|quit|dart/config|ticks|quant|pnl|port|trades|tax)')
WS_TABS = ['지금', '브리핑', '뉴스·속보', '지도']
SYMBOLS = ['005930 KS Equity', '000660 KS Equity', '035420 KS Equity', '005380 KS Equity', 'NVDA US Equity', 'AAPL US Equity',
           'MSFT US Equity', 'GOOGL US Equity', 'AMZN US Equity', 'META US Equity', 'TSLA US Equity', 'TSM US Equity',
           'QQQ US Equity', 'SPY US Equity', 'SOXL US Equity', 'SPX Index', 'CCMP Index', 'KOSPI Index']
KST = timezone(timedelta(hours=9))


def norm(url):
    u = urlparse(url)
    q = sorted((k, v) for k, v in parse_qsl(u.query, keep_blank_values=True) if k not in ('k', '_'))
    return u.path + ('?' + '&'.join(f'{k}={v}' for k, v in q) if q else '')


def main(out):
    os.makedirs(out, exist_ok=True)
    files, quotes, version = {}, {}, {}

    def on_response(resp):
        try:
            if resp.request.method != 'GET' or resp.status != 200:
                return
            key = norm(resp.url)
            path = key.split('?')[0]
            if not path.startswith('/api/') or SKIP.match(path):
                return
            if 'json' not in (resp.headers.get('content-type') or ''):
                return
            data = resp.json()
            if path == '/api/quotes':
                if isinstance(data, dict):
                    quotes.update(data)
                return
            if path == '/api/version' and isinstance(data, dict):
                version.update(data)
            name = hashlib.sha1(key.encode()).hexdigest()[:16] + '.json'
            with open(os.path.join(out, name), 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
            files[key] = name
        except Exception as e:  # 한 응답이 실패해도 계속
            print('skip', resp.url, e)

    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 1600, 'height': 1000}, locale='ko-KR', timezone_id='Asia/Seoul')
        ctx.add_init_script("try{localStorage.setItem('sigterm.bootScreen','false');localStorage.setItem('sigterm.homeFirst','false');localStorage.setItem('sigterm.wsCur','3')}catch(e){}")
        pg = ctx.new_page()
        pg.on('response', on_response)
        pg.goto(BASE + '/', wait_until='domcontentloaded')
        pg.wait_for_timeout(8000)
        # 시장 상황 메뉴의 각 탭을 4개 패널로 열어서 모든 패널 데이터를 받는다
        try:
            pg.locator('#ws button', has_text='시장 상황').first.click()
        except Exception as e:
            print('menu click fail', e)
        for tab in WS_TABS:
            try:
                pg.locator('#subws button', has_text=tab).first.click()
                pg.wait_for_timeout(1500)
                pg.evaluate("document.querySelector('#layouts [data-l=\"4\"]')?.click()")
                pg.wait_for_timeout(9000)
                print('tab', tab, len(files), 'responses')
            except Exception as e:
                print('tab fail', tab, e)
        # 종목: 첫 패널 명령창에 '종목 BQ', '종목 GP'
        for sym in SYMBOLS:
            for fn in ('BQ', 'GP'):
                try:
                    cmd = pg.locator('.pnl-cmd').first
                    cmd.fill(f'{sym} {fn}')
                    cmd.press('Enter')
                    pg.wait_for_timeout(5000)
                except Exception as e:
                    print('sym fail', sym, fn, e)
            print('sym', sym, len(files), 'responses')
        pg.wait_for_timeout(3000)
        b.close()

    with open(os.path.join(out, 'quotes.json'), 'w', encoding='utf-8') as f:
        json.dump(quotes, f, ensure_ascii=False, separators=(',', ':'))
    idx = {'updated': datetime.now(KST).strftime('%m/%d %H:%M'), 'version': version, 'files': files, 'quotes': 'quotes.json'}
    with open(os.path.join(out, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False)
    print('recorded', len(files), 'responses,', len(quotes), 'quotes')
    if len(files) < 10:
        raise SystemExit('too few responses recorded')


if __name__ == '__main__':
    main(sys.argv[1])
