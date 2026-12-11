"""마계 상점 확인: 팩 선택, 종류·검색, 상세(팩·마석·앞 단계·도감 연결), 다른 도감의 '마계 상점에서 해금', 숨겨진 키워드, #p= 링크, iPhone."""
import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


docs, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8773), functools.partial(Quiet, directory=docs))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8773/"
errors = []


def check(cond, msg):
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond:
        errors.append(msg)


def go(pg, h):
    pg.goto("about:blank"); pg.goto(URL + h); pg.wait_for_timeout(700)


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1400, "height": 1000})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("response", lambda r: r.status >= 400 and errors.append("HTTP %d %s" % (r.status, r.url)))
    go(pg, "#c=shop")
    check(pg.is_visible("#tab-shop"), "shop tab")
    check(pg.locator("#shop-packs .pack").count() == 10, "9 packs + 전체")
    check(pg.locator("#shop-list .ev-row").count() > 1000, "all items listed")
    pg.click("#shop-packs [data-pack=eAdvancedPack]"); pg.wait_for_timeout(100)
    check("마석 20" in pg.inner_text("#shop-list .pack-sum"), "pack summary")
    n = pg.locator("#shop-list .ev-row").count()
    check(n == 36, "고급 팩 items: %d" % n)
    pg.screenshot(path=os.path.join(out, "s1-pack.png"))

    pg.click("#shop-packs [data-pack='']"); pg.fill("#shop-search", "몬스터 보관함"); pg.wait_for_timeout(100)
    pg.click("#shop-list .ev-row >> nth=0")
    d = pg.inner_text("#shop-detail")
    check("최대" in d and "마석" in d, "ability detail: " + d[:80].replace("\n", " "))

    pg.select_option("#shop-kind", "서적"); pg.fill("#shop-search", "가속 ~ 입문 (2단계)"); pg.wait_for_timeout(100)
    pg.click("#shop-list .ev-row >> nth=0")
    d = pg.inner_text("#shop-detail")
    check("먼저 해금해야 하는 것" in d and "도감에서 보기" in d, "prereq + link")
    pg.click("#shop-detail [data-book]"); pg.wait_for_timeout(100)
    check(pg.is_visible("#tab-bk") and "해금 방법" in pg.inner_text("#bk-detail") and pg.locator("#bk-detail [data-shop]").count() > 0, "book shows shop chips")
    pg.click("#bk-detail [data-shop] >> nth=0"); pg.wait_for_timeout(100)
    check(pg.is_visible("#tab-shop"), "shop chip -> shop")

    # 다른 도감에서
    for h, sel, label in (("#m=26", "#mon-detail", "monster"), ("#w=1004", "#mw-detail", "mawang"), ("#f=eMirror", "#dex-detail", "facility")):
        go(pg, h)
        check("마계 상점" in pg.inner_text(sel), label + " shows 마계 상점")
    go(pg, "#m=1")
    check("해금 필요" in pg.inner_text("#mon-detail"), "monster locked keyword")
    go(pg, "#k=eBrawler")
    check(pg.locator("#kw-detail .kw-locked").count() > 0 and "고대 사전" in pg.inner_text("#kw-detail"), "keyword marks locked monsters")
    check("환생 상점" not in pg.content(), "no 환생 상점 wording left")

    go(pg, "#b=%EB%B3%B4%EA%B4%80%ED%95%A8")  # 보관함
    check("마계 상점" in pg.inner_text("#book-results"), "book search includes shop")
    pg.click("#book-results [data-kind=shop] >> nth=0"); pg.wait_for_timeout(100)
    check("마석" in pg.inner_text("#book-detail"), "book side panel shop item")

    # 잠긴 것 정리
    go(pg, "#c=shop")
    check(pg.locator("#unlock-sum .ul-table tr").count() == 8, "summary table rows")
    btn = pg.locator("#unlock-sum .ul-go[data-k=mon][data-v=shop]")
    n_btn = int(btn.inner_text())
    btn.click(); pg.wait_for_timeout(200)
    check(pg.is_visible("#tab-mon") and pg.locator("#mon-grid .card").count() == n_btn, "summary -> monster list filtered (%d)" % n_btn)
    pg.screenshot(path=os.path.join(out, "s3-mon-shop.png"))
    pg.select_option("#tab-mon .unlock-sel", "other"); pg.wait_for_timeout(100)
    check(pg.locator("#mon-grid .card").count() >= 80, "monster 'other' filter (fallen heroes): %d" % pg.locator("#mon-grid .card").count())
    cases = [("#m=" + pg.evaluate("String(MONS.find((m) => m.name === '각성 테티스').id)"), "#mon-detail", ["해금 방법", "팩", "합성"]),
             ("#m=" + pg.evaluate("String(MONS.find((m) => m.name === '타락한 마법사').id)"), "#mon-detail", ["고문"]),
             ("#e=" + pg.evaluate("EVENTS.find((e) => e.name === '큐브 연구 ~ 2장').key"), "#ev-detail", ["앞 장"]),
             ("#q=46", "#eq-detail", ["도전모드"]),
             ("#f=eMeteor", "#dex-detail", ["해금 방법", "마계 상점"]),
             ("#f=eHeal", "#dex-detail", ["처음부터"])]
    for h, sel, words in cases:
        go(pg, h)
        t = pg.inner_text(sel)
        check(all(w in t for w in words), "%s has %s" % (h, words))
    go(pg, "#c=ev")
    pg.select_option("#tab-ev .unlock-sel", "pack:eAdventurePack"); pg.wait_for_timeout(100)
    check(pg.locator("#ev-list .ev-row").count() > 5, "event list filtered by 탐험 팩")

    m = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    m.on("pageerror", lambda e: errors.append(str(e)))
    m.goto(URL + "#p=eUnitKeyword_1"); m.wait_for_timeout(600)
    check(m.is_visible("#tab-shop") and "싸움꾼" in m.inner_text("#shop-detail"), "#p= link")
    check(m.evaluate("document.documentElement.scrollWidth <= innerWidth"), "no horizontal scroll")
    m.screenshot(path=os.path.join(out, "s2-mobile.png"))
    b.close()

srv.shutdown()
print("ERRORS:", errors if errors else "none")
sys.exit(1 if errors else 0)
