"""Smoke test: serve docs/, drive the page in Chrome, take screenshots, test image export."""
import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

docs, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=docs)
handler.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8765), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8765/"

errors = []
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1400, "height": 1000}, accept_downloads=True)
    pg.on("console", lambda m: m.type == "error" and errors.append(m.text))
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(URL)
    pg.wait_for_selector(".card", state="attached"); pg.click("button[data-tab=dex]")
    print("cards:", pg.locator(".card").count())
    pg.fill("#dex-search", "발리")
    pg.wait_for_timeout(200)
    pg.locator(".card").first.click()
    pg.screenshot(path=os.path.join(out, "1-dex.png"))
    pg.fill("#dex-search", "ㅎㄷㅇㅂ")
    pg.wait_for_timeout(200)
    print("chosung hits:", [t for t in pg.locator(".card .nm").all_inner_texts()])
    pg.locator(".card").first.click()
    pg.screenshot(path=os.path.join(out, "2-dex-deep.png"))

    # simulator
    pg.click("button[data-tab=sim]")
    pg.wait_for_selector(".cell")
    def pick(name):
        pg.fill("#pal-search", name)
        pg.wait_for_timeout(100)
        pg.locator(".pal-item").first.click()
    pick("발리스타"); pg.click('[data-cell="0,0"]'); pg.click('[data-cell="1,1"]')
    pick("혼돈의 비"); pg.click('[data-cell="2,-1"]')
    pick("화살"); pg.click('[data-cell="1,0"]')
    pg.keyboard.press("Escape")
    pg.click('[data-cell="2,-1"]')
    print("materials:", pg.inner_text("#materials")[:300].replace("\n", " | "))
    pg.screenshot(path=os.path.join(out, "3-sim.png"), full_page=True)

    # 일반 5x5
    pg.select_option("#map-select", "eNone5")
    pick("철의 장막"); pg.click('[data-cell="4,2"]'); pg.click('[data-cell="0,-2"]')
    pg.keyboard.press("Escape")
    pg.screenshot(path=os.path.join(out, "4-normal5.png"))

    pg.check("#img-with-list")
    with pg.expect_download() as dl:
        pg.click("#btn-image")
    dl.value.save_as(os.path.join(out, "5-export.png"))

    # spider map
    pg.select_option("#map-select", "eSpider")
    pg.wait_for_timeout(200)
    pg.screenshot(path=os.path.join(out, "6-spider.png"))

    # mobile
    m = b.new_page(viewport={"width": 390, "height": 844})
    m.on("pageerror", lambda e: errors.append("mobile: " + str(e)))
    m.goto(URL)
    m.wait_for_selector(".card", state="attached"); m.click("button[data-tab=dex]")
    m.click("button[data-tab=sim]")
    m.wait_for_timeout(300)
    m.fill("#pal-search", "발리스타"); m.wait_for_timeout(100)
    m.locator(".pal-item").first.click()
    m.click('[data-cell="1,0"]')
    m.wait_for_timeout(200)
    m.screenshot(path=os.path.join(out, "7-mobile-sim.png"))
    b.close()
srv.shutdown()
print("errors:", errors)
