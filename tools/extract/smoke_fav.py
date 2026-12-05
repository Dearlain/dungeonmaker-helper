import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

docs, out = sys.argv[1], sys.argv[2]
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=docs)
handler.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8766), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8766/"
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1400, "height": 900})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(URL); pg.wait_for_selector(".card", state="attached"); pg.click("button[data-tab=dex]")
    for name in ["발리스타", "혼돈의 비", "철의 장막"]:
        pg.fill("#dex-search", name); pg.wait_for_timeout(100)
        pg.locator(".card .star").first.click()
    pg.fill("#dex-search", ""); pg.wait_for_timeout(100)
    pg.locator(".card").nth(5).click()
    pg.locator(".card").nth(9).click()
    pg.reload(); pg.wait_for_selector(".card", state="attached"); pg.click("button[data-tab=dex]")
    print("fav row:", pg.locator(".quick-row.fav .chipf").count(), "recent:", pg.locator(".quick-row.recent .chipf").count())
    pg.check("#dex-fav-only"); pg.wait_for_timeout(100)
    print("fav-only cards:", pg.locator(".card").count())
    pg.screenshot(path=os.path.join(out, "8-fav.png"))
    pg.click("button[data-tab=sim]"); pg.wait_for_timeout(200)
    pg.click('#pal-types button[data-type="★"]'); pg.wait_for_timeout(100)
    print("palette favs:", pg.locator(".pal-item").count())
    b.close()
srv.shutdown()
print("errors:", errors)
