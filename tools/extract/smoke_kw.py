"""키워드 도감 확인: 도감 첫 화면 분류, 목록·분류 칩·검색, 상세(단계·몬스터·함께 붙는 키워드), 통합 검색, #k= 링크, 다른 화면의 키워드 버튼, iPhone 크기."""
import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

docs, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=docs)
handler.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8771), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8771/"
errors = []


def check(cond, msg):
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond:
        errors.append(msg)


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1400, "height": 1000})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(URL); pg.wait_for_selector("#book-cats .book-cat", state="attached"); pg.click(".tabs button[data-tab=book]")
    cats = pg.locator("#book-cats .book-cat b").all_inner_texts()
    check("키워드" in cats and cats.index("키워드") == cats.index("몬스터") + 1, "도감 categories: %s" % cats)

    pg.click("#book-cats [data-go=kw]")
    check(pg.is_visible("#tab-kw"), "keyword tab opens")
    n_all = pg.locator("#kw-grid .card").count()
    check(n_all == 34, "keyword cards: %d" % n_all)
    pg.click("#kw-cats button[data-type=직업]")
    n_job = pg.locator("#kw-grid .card").count()
    check(0 < n_job < n_all, "직업 chip: %d" % n_job)
    pg.click("#kw-cats button[data-type=전체]")
    pg.fill("#kw-search", "화염"); pg.wait_for_timeout(100)
    check(pg.locator("#kw-grid .card .nm").first.inner_text() == "화염", "name match first")
    pg.click("#kw-grid .card >> nth=0")
    d = pg.inner_text("#kw-detail")
    check("단계별 효과" in d and "이 키워드를 가진 몬스터" in d and "함께 붙는 키워드" in d, "detail sections")
    check(pg.locator("#kw-detail .mchip").count() > 3, "monster chips: %d" % pg.locator("#kw-detail .mchip").count())
    check("k=eFlame" in pg.url, "hash: " + pg.url)
    pg.screenshot(path=os.path.join(out, "k1-kw-detail.png"), full_page=False)

    # 함께 붙는 키워드 -> 다른 키워드, 몬스터 칩 -> 몬스터 -> 키워드 버튼 -> 키워드
    pg.click("#kw-detail .kw-list .kw-btn >> nth=0"); pg.wait_for_timeout(100)
    check("k=" in pg.url and "k=eFlame" not in pg.url, "co-keyword button opens another keyword")
    pg.click("#kw-detail .mchip >> nth=0"); pg.wait_for_timeout(100)
    check(pg.is_visible("#tab-mon"), "monster chip opens monster")
    pg.click("#mon-detail .kw-btn >> nth=0"); pg.wait_for_timeout(100)
    check(pg.is_visible("#tab-kw"), "monster keyword button opens keyword")

    # 상태이상 -> 키워드
    pg.goto("about:blank"); pg.goto(URL + "#u=eHaste"); pg.wait_for_timeout(500)
    check(pg.locator("#buff-detail .kw-btn").count() > 0, "가속 lists keywords")
    if pg.locator("#buff-detail .kw-btn").count():
        pg.click("#buff-detail .kw-btn >> nth=0"); pg.wait_for_timeout(100)
        check(pg.is_visible("#tab-kw"), "buff keyword button opens keyword")

    # 통합 검색 + 오른쪽 패널
    pg.goto("about:blank"); pg.goto(URL + "#b=%EC%95%94%EC%82%B4%EC%9E%90"); pg.wait_for_timeout(500)
    check("키워드" in pg.inner_text("#book-results"), "book search has 키워드 group")
    pg.click("#book-results [data-kind=kw] >> nth=0"); pg.wait_for_timeout(100)
    check("단계별 효과" in pg.inner_text("#book-detail"), "book side panel shows keyword")
    pg.click("#book-detail [data-kw-filter]"); pg.wait_for_timeout(100)
    check(pg.is_visible("#tab-mon") and pg.locator("#mon-kw").input_value() == "eAssasin", "filter button -> monster list")

    # 링크로 바로 열기 + iPhone
    m = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    m.on("pageerror", lambda e: errors.append(str(e)))
    m.goto(URL + "#k=eUndead"); m.wait_for_timeout(500)
    check(m.is_visible("#tab-kw") and "불사" in m.inner_text("#kw-detail"), "#k= link opens 불사")
    check(m.evaluate("document.documentElement.scrollWidth <= innerWidth"), "no horizontal scroll on iPhone")
    m.locator("#kw-detail").screenshot(path=os.path.join(out, "k2-kw-mobile.png"))
    b.close()

srv.shutdown()
print("ERRORS:", errors if errors else "none")
sys.exit(1 if errors else 0)
