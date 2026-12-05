"""고문 상성 탭: 포로 선택, 도구 선택 시 정렬, 모바일(iPhone) 화면."""
import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

docs, out = sys.argv[1], sys.argv[2]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


handler = functools.partial(Quiet, directory=docs)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8768), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    for name, ctx in (("desk", b.new_context(viewport={"width": 1400, "height": 1000})), ("phone", b.new_context(**p.devices["iPhone 13"]))):
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto("http://127.0.0.1:8768/"); pg.wait_for_selector(".card", state="attached")
        pg.click("button[data-tab=tort]"); pg.wait_for_timeout(200)
        pg.select_option("#tort-tool", "eTentacle"); pg.wait_for_timeout(200)
        first = pg.locator("#tort-grid .card").first
        print(name, "first card:", first.inner_text().replace("\n", " "))
        first.click(); pg.wait_for_timeout(1200)
        print(name, "on-chip:", pg.locator("#tort-detail .tool-chip.on").inner_text().split("\n")[0])
        print(name, "page wider than viewport:", pg.evaluate("document.documentElement.scrollWidth > window.innerWidth"))
        pg.screenshot(path=os.path.join(out, "t-%s.png" % name))
    b.close()
srv.shutdown()
print("errors:", errors)
