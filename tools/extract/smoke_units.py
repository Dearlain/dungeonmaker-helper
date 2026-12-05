"""몬스터 도감 · 이벤트 탭 확인: 목록, 상세, 키워드 필터, 탭 사이 이동, 링크(#m= #e=), iPhone 크기."""
import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

docs, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=docs)
handler.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8768), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8768/"
errors = []


def check(cond, msg):
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond:
        errors.append(msg)


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1400, "height": 1000})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(URL); pg.wait_for_selector("#dex-grid .card", state="attached")

    # 몬스터 도감
    pg.click("button[data-tab=mon]")
    n_all = pg.locator("#mon-grid .card").count()
    check(n_all > 100, "monster cards: %d" % n_all)
    pg.fill("#mon-search", "테티스"); pg.wait_for_timeout(100)
    pg.click("#mon-grid .card")
    d = pg.inner_text("#mon-detail")
    check("테티스" in d and "생명력" in d and "합성 재료" in d, "Tethys detail with stats + recipe")
    pg.screenshot(path=os.path.join(out, "u1-mon-detail.png"), full_page=False)
    pg.click("#mon-detail .kw-btn >> nth=0"); pg.wait_for_timeout(100)
    check(pg.locator("#mon-kw").input_value() != "", "keyword button filters the list")
    pg.fill("#mon-search", "")
    n_kw = pg.locator("#mon-grid .card").count()
    check(0 < n_kw < n_all, "keyword filter count %d" % n_kw)
    pg.select_option("#mon-kw", "")
    pg.click("#mon-kinds button[data-type=타락용사]")
    check(all("타락한" in t for t in pg.locator("#mon-grid .card .nm").all_inner_texts()), "fallen-hero chip")

    # 이벤트
    pg.click("button[data-tab=ev]")
    check(pg.locator("#ev-list .ev-row").count() >= 70, "event rows: %d" % pg.locator("#ev-list .ev-row").count())
    pg.fill("#ev-search", "불의 계약"); pg.wait_for_timeout(100)
    pg.click("#ev-list .ev-row >> nth=1")
    d = pg.inner_text("#ev-detail")
    check("등장 조건" in d and "불의 폭풍" in d, "fire contract ch.2 shows facility condition")
    pg.screenshot(path=os.path.join(out, "u2-ev-detail.png"), full_page=False)
    # 이벤트 → 몬스터 칩 → 몬스터 탭
    pg.click("#ev-detail .mchip >> nth=0")
    check(not pg.locator("#tab-mon").is_hidden() and pg.inner_text("#mon-detail").find("관련 이벤트") >= 0, "event -> monster link")
    # 이벤트 → 시설 칩 → 시설 도감, 시설 상세에 관련 이벤트
    pg.click("button[data-tab=ev]")
    pg.click("#ev-detail .ev-terms-list .chipf[data-key]")
    check(not pg.locator("#tab-dex").is_hidden() and "이 시설이 나오는 이벤트" in pg.inner_text("#dex-detail"), "event -> facility link")
    # 확률 분기
    pg.click("button[data-tab=ev]"); pg.fill("#ev-search", "슬라임 경주"); pg.wait_for_timeout(100)
    pg.click("#ev-list .ev-row")
    check("25%" in pg.inner_text("#ev-detail"), "slime race shows 25%")
    pg.fill("#ev-search", "테티스"); pg.wait_for_timeout(100)
    print("   search 테티스 ->", pg.locator("#ev-list .ev-row").count())

    # 직접 링크
    pg.goto(URL + "#m=24"); pg.reload(); pg.wait_for_selector("#mon-detail h2")
    check(not pg.locator("#tab-mon").is_hidden() and "테티스" in pg.inner_text("#mon-detail h2"), "#m= link")
    pg.goto(URL + "#e=eSlimeRace"); pg.reload(); pg.wait_for_selector("#ev-detail h2")
    check("슬라임 경주" in pg.inner_text("#ev-detail h2"), "#e= link")

    # iPhone
    ctx = b.new_context(**p.devices["iPhone 13"])
    m = ctx.new_page()
    m.on("pageerror", lambda e: errors.append(str(e)))
    m.goto(URL); m.wait_for_selector("#dex-grid .card", state="attached")
    m.screenshot(path=os.path.join(out, "u3-mobile-top.png"))
    m.tap("button[data-tab=ev]")
    m.tap("#ev-list .ev-row >> nth=0"); m.wait_for_timeout(600)
    m.screenshot(path=os.path.join(out, "u4-mobile-ev.png"))
    m.tap("button[data-tab=mon]")
    m.tap("#mon-grid .card >> nth=0"); m.wait_for_timeout(600)
    m.screenshot(path=os.path.join(out, "u5-mobile-mon.png"))
    w = m.evaluate("document.documentElement.scrollWidth")
    check(w <= 390, "no horizontal overflow on iPhone (%d)" % w)
    b.close()
srv.shutdown()
print("errors:", errors)
