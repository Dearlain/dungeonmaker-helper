"""iPhone-size check: tap to place, tap to select, tap x to remove."""
import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

docs, out = sys.argv[1], sys.argv[2]
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=docs)
handler.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8767), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    ctx = b.new_context(**p.devices["iPhone 13"])
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://127.0.0.1:8767/"); pg.wait_for_selector(".card", state="attached")
    pg.tap("button[data-tab=sim]"); pg.wait_for_timeout(200)
    pg.fill("#pal-search", "발리스타"); pg.wait_for_timeout(100)
    pg.tap(".pal-item")
    pg.tap('[data-cell="1,0"]'); pg.tap('[data-cell="0,1"]')
    pg.tap("#pal-clear")
    pg.tap('[data-cell="1,0"]'); pg.wait_for_timeout(100)
    print("x visible:", pg.locator(".cell-x").count())
    pg.screenshot(path=os.path.join(out, "9-mobile-x.png"))
    pg.tap(".cell-x"); pg.wait_for_timeout(100)
    print("filled after remove:", pg.locator(".cell.filled").count())
    b.close()
srv.shutdown()
print("errors:", errors)
