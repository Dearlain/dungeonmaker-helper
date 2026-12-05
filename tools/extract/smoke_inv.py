"""Inventory check: owned intermediate facilities cut their subtree from material totals."""
import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

docs, out = sys.argv[1], sys.argv[2]
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=docs)
handler.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8769), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
sys.stdout.reconfigure(encoding="utf-8")


def mats(pg):
    return pg.inner_text("#materials").replace("\n", " ")


def add_inv(pg, name, n):
    if not pg.locator("#inv-details").get_attribute("open") is not None:
        pg.click("#inv-details summary")
    pg.fill("#inv-search", name); pg.wait_for_timeout(100)
    row = pg.locator(".inv-row", has=pg.locator(f'.chipf:text-is("{name}")')).first
    for _ in range(n):
        row.locator('button[data-d="1"]').click()
        row = pg.locator(".inv-row", has=pg.locator(f'.chipf:text-is("{name}")')).first


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1400, "height": 1300})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://127.0.0.1:8769/"); pg.wait_for_selector(".card", state="attached")
    pg.click("button[data-tab=sim]"); pg.wait_for_timeout(200)
    pg.click('#slot-tabs button[data-slot="goal"]')
    pg.fill("#pal-search", "혼돈의 비"); pg.wait_for_timeout(100)
    pg.locator(".pal-item").first.click(); pg.click('[data-cell="1,0"]'); pg.click("#pal-clear")
    print("no inv :", mats(pg))
    add_inv(pg, "혼돈의 화살", 1)
    add_inv(pg, "화살", 3)
    pg.fill("#inv-search", "")
    print("with inv:", mats(pg))
    pg.click('.seg button[data-mode="direct"]')
    print("direct  :", mats(pg))
    pg.click('.seg button[data-mode="base"]')
    pg.screenshot(path=os.path.join(out, "12-inv.png"), full_page=True)
    pg.reload(); pg.wait_for_selector(".card", state="attached")
    pg.click("button[data-tab=sim]"); pg.wait_for_timeout(200)
    print("inv after reload:", pg.inner_text("#inv-total"))
    pg.click("button[data-tab=dex]")
    pg.fill("#dex-search", "화살"); pg.wait_for_timeout(100)
    pg.locator(".card").first.click()
    print("dex ctl:", pg.inner_text("#dex-inv"))
    b.close()
srv.shutdown()
print("errors:", errors)
