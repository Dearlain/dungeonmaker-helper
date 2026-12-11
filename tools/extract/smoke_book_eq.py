"""서적·장비 도감과 이벤트 그림 확인: 도감 분류, 목록·칩·검색, 상세, 링크(#o= #q=), 몬스터·키워드·상태이상·이벤트와 이어지는 칩, iPhone 크기."""
import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


docs, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8772), functools.partial(Quiet, directory=docs))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8772/"
errors = []


def check(cond, msg):
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond:
        errors.append(msg)


def go(pg, h):
    pg.goto("about:blank"); pg.goto(URL + h); pg.wait_for_timeout(600)


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1400, "height": 1000})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("response", lambda r: r.status >= 400 and errors.append("HTTP %d %s" % (r.status, r.url)))
    go(pg, "")
    pg.click(".tabs button[data-tab=book]")
    cats = pg.locator("#book-cats .book-cat b").all_inner_texts()
    check("장비" in cats and "서적" in cats, "도감 categories: %s" % cats)

    # 서적
    pg.click("#book-cats [data-go=bk]")
    n = pg.locator("#bk-grid .card").count()
    check(n == 130, "book cards: %d" % n)
    pg.click("#bk-kinds button[data-type=시리즈]")
    pg.fill("#bk-search", "마왕의 군세"); pg.wait_for_timeout(100)
    pg.click("#bk-grid .card >> nth=1")
    d = pg.inner_text("#bk-detail")
    check("마왕의 군세 2권" in d and "시리즈" in d, "series detail")
    check(pg.locator("#bk-detail .chipf[data-book]").count() >= 3, "volume chips")
    pg.screenshot(path=os.path.join(out, "b1-book.png"))
    pg.click("#bk-kinds button[data-type='효과 책']"); pg.fill("#bk-search", "가속"); pg.wait_for_timeout(100)
    pg.click("#bk-grid .card >> nth=0")
    d = pg.inner_text("#bk-detail")
    check("/" in d and "마계 상점" in d and "등급" in d, "effect book: grade values + store unlock")
    pg.click("#bk-detail [data-buff]"); pg.wait_for_timeout(100)
    check(pg.is_visible("#tab-buff") and "서적" in pg.inner_text("#buff-detail"), "buff -> books section")

    go(pg, "#o=eSoulSummoner")
    d = pg.inner_text("#bk-detail")
    check(pg.is_visible("#tab-bk") and "읽으면 얻는 몬스터" in d and "이벤트에서 얻기" in d, "#o= summon book")

    # 장비
    go(pg, "#c=eq")
    check(pg.is_visible("#tab-eq"), "equip tab via #c=")
    n_gen = pg.locator("#eq-grid .card").count()
    check(50 <= n_gen <= 60, "default = 일반 장비: %d" % n_gen)
    pg.click("#eq-kinds button[data-type=전체]")
    check(pg.locator("#eq-grid .card").count() > 200, "전체 equip count")
    pg.fill("#eq-search", "사령관의 검"); pg.wait_for_timeout(100)
    pg.click("#eq-grid .card >> nth=0")
    d = pg.inner_text("#eq-detail")
    check("공격력" in d and "장비 스킬" in d, "equip detail")
    check("q=10" in pg.url, "hash " + pg.url)
    pg.screenshot(path=os.path.join(out, "b2-equip.png"))
    pg.click("#eq-kinds button[data-type='키워드 보석']"); pg.fill("#eq-search", ""); pg.wait_for_timeout(100)
    pg.click("#eq-grid .card >> nth=0")
    pg.click("#eq-detail .kw-btn"); pg.wait_for_timeout(100)
    check(pg.is_visible("#tab-kw") and "키워드 보석" in pg.inner_text("#kw-detail"), "keyword gem <-> keyword")

    # 몬스터 -> 보옥
    go(pg, "#m=1")
    check("이 몬스터의 보옥" in pg.inner_text("#mon-detail"), "monster shows its 보옥")
    pg.click("#mon-detail [data-equip]"); pg.wait_for_timeout(100)
    d = pg.inner_text("#eq-detail")
    check(pg.is_visible("#tab-eq") and "원래 몬스터" in d and "의식" in d and "고유 특성" in d, "보옥 detail")
    go(pg, "#m=" + pg.evaluate("String(MONS.find((m) => m.name === '각성 테티스').id)"))
    check("보옥으로 만들 수 없는" in pg.inner_text("#mon-detail"), "no-gem monster note")

    # 이벤트 그림
    go(pg, "#c=ev")
    imgs = pg.locator("#ev-list .ev-thumb")
    check(imgs.count() >= 70, "event thumbs: %d" % imgs.count())
    pg.click("#ev-list .ev-row >> nth=0")
    check(pg.locator("#ev-detail img.ev-img").count() == 1, "event detail image")
    pg.wait_for_function("[...document.querySelectorAll('#ev-list img')].slice(0,10).every(i => i.complete && i.naturalWidth > 0)", timeout=10000)
    ok = pg.evaluate("[...document.querySelectorAll('#ev-list img')].slice(0,10).every(i => i.complete && i.naturalWidth > 0)")
    check(ok, "event images load")
    pg.screenshot(path=os.path.join(out, "b3-event.png"))

    # 통합 검색
    go(pg, "#b=%EC%87%A0%EC%95%BD")  # 쇠약
    t = pg.inner_text("#book-results")
    check("장비" in t and "서적" in t, "book search groups include 장비·서적")

    m = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    m.on("pageerror", lambda e: errors.append(str(e)))
    for h, sel in (("#q=1001", "#eq-detail"), ("#o=eBegginerHaste", "#bk-detail"), ("#e=eAmber", "#ev-detail")):
        m.goto("about:blank"); m.goto(URL + h); m.wait_for_timeout(500)
        check(m.evaluate("document.documentElement.scrollWidth <= innerWidth"), "no horizontal scroll " + h)
        m.locator(sel).screenshot(path=os.path.join(out, "b4-mobile-%s.png" % h[1]))
    b.close()

srv.shutdown()
print("ERRORS:", errors if errors else "none")
sys.exit(1 if errors else 0)
