"""단계별 전체 check: every intermediate craft appears, grouped by step."""
import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

docs, out = sys.argv[1], sys.argv[2]
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=docs)
handler.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8772), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
sys.stdout.reconfigure(encoding="utf-8")


def put(pg, name, cell):
    pg.fill("#pal-search", name); pg.wait_for_timeout(80)
    pg.locator(".pal-item", has=pg.locator(f'text="{name}"')).first.click()
    pg.click(f'[data-cell="{cell}"]')
    pg.click("#pal-clear")


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1400, "height": 1500})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://127.0.0.1:8772/"); pg.wait_for_selector(".card", state="attached")
    pg.click("button[data-tab=sim]"); pg.wait_for_timeout(200)
    pg.click('#slot-tabs button[data-slot="goal"]')
    put(pg, "혼돈의 비", "0,0"); put(pg, "대폭발", "1,0")
    print("mode:", pg.get_attribute('.seg button[aria-pressed="true"][data-mode]', "data-mode"))
    for h in pg.locator("#materials h4").all_inner_texts():
        print(" ", h)
    for r in pg.locator("#materials .craft-row").all_inner_texts():
        print("    ", r.replace("\n", " "))
    pg.locator("#materials").screenshot(path=os.path.join(out, "14-steps.png"))
    b.close()
srv.shutdown()
print("errors:", errors)
