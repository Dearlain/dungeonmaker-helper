"""Owned-flag check: owned cells drop out of material totals, persist, survive move, show in export."""
import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

docs, out = sys.argv[1], sys.argv[2]
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=docs)
handler.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8768), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
sys.stdout.reconfigure(encoding="utf-8")


def mats(pg):
    return pg.inner_text("#materials").replace("\n", " ")


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    ctx = b.new_context(**p.devices["iPhone 13"], accept_downloads=True)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://127.0.0.1:8768/"); pg.wait_for_selector(".card")
    pg.tap("button[data-tab=sim]"); pg.wait_for_timeout(200)
    pg.fill("#pal-search", "발리스타"); pg.wait_for_timeout(100)
    pg.tap(".pal-item")
    pg.tap('[data-cell="1,0"]'); pg.tap('[data-cell="0,1"]')
    pg.tap("#pal-clear")
    print("before:", mats(pg))
    pg.tap('[data-cell="1,0"]'); pg.tap('[data-own="1,0"]'); pg.wait_for_timeout(100)
    print("after own:", mats(pg))
    pg.screenshot(path=os.path.join(out, "10-owned.png"))
    pg.reload(); pg.wait_for_selector(".card")
    pg.tap("button[data-tab=sim]"); pg.wait_for_timeout(200)
    print("badges after reload:", pg.locator(".own-badge").count())
    pg.check("#img-with-list")
    with pg.expect_download() as dl:
        pg.tap("#btn-image")
    dl.value.save_as(os.path.join(out, "11-owned-export.png"))
    b.close()
srv.shutdown()
print("errors:", errors)
