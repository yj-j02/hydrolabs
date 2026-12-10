"""hydro Quant 공개판 만들기: 비공개 앱의 화면 파일(static/)을 복사해 공개용으로 고친다.

python tools/quant_public/build.py <비공개 저장소 경로> <녹화된 api 폴더> <출력: public/quant>
- 메뉴를 '시장 상황'(지금·브리핑·뉴스·속보·지도)만 남긴다
- AI·방송·API 키·휴대폰·번역·소리 버튼을 숨긴다
- vendor 라이브러리는 CDN으로, /api/ 요청은 shim.js가 녹화본으로 답한다
"""
import json
import os
import re
import shutil
import sys

PUBLIC_WS = [3, 0, 1, 2]
PUBLIC_MENU = "['시장 상황', [3, '지금'], [0, '브리핑'], [1, '뉴스·속보'], [2, '지도']]"


def patch(s, old, new, label):
    if old not in s:
        raise SystemExit(f'patch target not found: {label}')
    return s.replace(old, new, 1)


def main(priv, api_dir, out):
    src = os.path.join(priv, 'static')
    keep_data = os.path.join(out, 'data')
    tmp = out + '.__new'
    if os.path.exists(tmp):
        shutil.rmtree(tmp)
    shutil.copytree(src, tmp, ignore=shutil.ignore_patterns('changelog.json'))
    shutil.copytree(api_dir, os.path.join(tmp, 'api'))
    here = os.path.dirname(os.path.abspath(__file__))
    shutil.copy(os.path.join(here, 'shim.js'), os.path.join(tmp, 'shim.js'))

    # ---------- term.js
    p = os.path.join(tmp, 'term.js')
    s = open(p, encoding='utf-8').read()
    s = re.sub(r"  const MENU = \[\n.*?\n  \];", "  const MENU = [\n    " + PUBLIC_MENU + ",\n  ];", s, count=1, flags=re.S)
    if PUBLIC_MENU not in s:
        raise SystemExit('patch target not found: MENU')
    s = patch(s, "const menuOf = (i) => MENU.find((m) => m.slice(1).some(([w]) => w === i));",
              "const menuOf = (i) => MENU.find((m) => m.slice(1).some(([w]) => w === i)) || MENU[0];", 'menuOf')
    s = patch(s, "  if (store.get('homeFirst', true)) store.set('wsCur', HOME_WS);",
              f"  if (!{PUBLIC_WS}.includes(store.get('wsCur', 3))) store.set('wsCur', 3);  // 공개판: 시장 화면부터", 'homeFirst')
    s = patch(s, "  function switchWs(i, reset) {\n",
              f"  function switchWs(i, reset) {{\n    if (!{PUBLIC_WS}.includes(i)) i = 3;  // 공개판에 없는 화면(계좌·퀀트·커리어 등)은 열지 않음\n", 'switchWs')
    s = s.replace("fetch('vendor/world-110m.json')", "fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json')")
    open(p, 'w', encoding='utf-8').write(s)

    # ---------- index.html
    p = os.path.join(tmp, 'index.html')
    h = open(p, encoding='utf-8').read()
    cdn = {
        'vendor/d3.min.js': 'https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js',
        'vendor/topojson.min.js': 'https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js',
        'vendor/lightweight-charts.js': 'https://cdn.jsdelivr.net/npm/lightweight-charts@4.2.3/dist/lightweight-charts.standalone.production.js',
        'vendor/qrcode.min.js': 'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js',
    }
    for a, b in cdn.items():
        h = h.replace(f'src="{a}"', f'src="{b}"')
    h = re.sub(r'<script src="term\.js', '<script src="shim.js"></script>\n<script src="term.js', h, count=1)
    style = """<style>
#tvBtn, #aiBtn, #tbLink, #tbSay, #chat, #keys, #verBtn, #conn, .ws-pins, .pnl-pin { display: none !important; }
#pubBar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 7px 16px; font: 600 12px/1.5 Pretendard, sans-serif; color: #4e5968; background: linear-gradient(120deg, #dbeafe, #e6efff 55%, #ece6ff); }
#pubBar b { color: #0b1f3a; }
#pubBar a { margin-left: auto; color: #1b64da; font-weight: 800; text-decoration: none; }
</style>"""
    h = h.replace('</head>', style + '\n</head>', 1)
    ix = json.load(open(os.path.join(api_dir, 'index.json'), encoding='utf-8'))
    bar = (f'<div id="pubBar"><b>hydro Quant 공개판</b><span>{ix.get("updated", "")} 기준 · 약 30분마다 갱신되는 화면이에요. '
           '실시간 시세가 아니며 투자 조언이 아닙니다. 주문·계좌·AI 기능은 빠져 있어요.</span><a href="../">← hydro labs</a></div>')
    h = h.replace('<header id="top">', bar + '\n<header id="top">', 1)
    open(p, 'w', encoding='utf-8').write(h)

    # 매니페스트는 공개판 이름으로
    mp = os.path.join(tmp, 'manifest.json')
    if os.path.exists(mp):
        m = json.load(open(mp, encoding='utf-8'))
        m['start_url'] = './'
        m['name'] = 'hydro Quant 공개판'
        json.dump(m, open(mp, 'w', encoding='utf-8'), ensure_ascii=False)

    # 교체 (예전 간단 화면의 data/ 는 대체 화면용으로 남겨 둔다)
    if os.path.isdir(keep_data):
        shutil.copytree(keep_data, os.path.join(tmp, 'data'))
    if os.path.exists(out):
        shutil.rmtree(out)
    os.rename(tmp, out)
    print('built public quant app ->', out)


if __name__ == '__main__':
    main(*sys.argv[1:4])
