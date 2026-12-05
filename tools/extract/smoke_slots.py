"""현재/목표 check: goal materials subtract what the current dungeon already has."""
import sys, os, threading, http.server, functools
from playwright.sync_api import sync_playwright

docs, out = sys.argv[1], sys.argv[2]
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=docs)
handler.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8770), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
sys.stdout.reconfigure(encoding="utf-8")


def mats(pg):
    return pg.inner_text("#materials").replace("\n", " ")


def put(pg, name, cell):
    pg.fill("#pal-search", name); pg.wait_for_timeout(80)
    pg.locator(".pal-item").first.click()
    pg.click(f'[data-cell="{cell}"]')
    pg.click("#pal-clear")


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    ctx = b.new_context(viewport={"width": 1400, "height": 1300})
    ctx.grant_permissions(["clipboard-read", "clipboard-write"])
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://127.0.0.1:8770/"); pg.wait_for_selector(".card", state="attached")
    pg.click("button[data-tab=sim]"); pg.wait_for_timeout(200)
    # 현재: 혼돈의 화살, 발리스타, 화살
    put(pg, "혼돈의 화살", "0,0"); put(pg, "발리스타", "1,0"); put(pg, "화살", "2,1")
    print("cur  :", mats(pg))
    # 목표: 현재 불러오기 -> 혼돈의 화살 자리에 혼돈의 비, 화살 빼기
    pg.click('#slot-tabs button[data-slot="goal"]')
    print("copy btn visible:", pg.is_visible("#btn-copy-cur"))
    pg.click("#btn-copy-cur")
    put(pg, "혼돈의 비", "0,0")
    pg.click('[data-cell="2,1"]'); pg.click('.cell-x')
    print("goal :", mats(pg))
    pg.screenshot(path=os.path.join(out, "13-goal.png"), full_page=True)
    # share link roundtrip
    pg.click("#btn-share"); pg.wait_for_timeout(200)
    url = pg.url
    pg2 = ctx.new_page(); pg2.on("pageerror", lambda e: errors.append("link: " + str(e)))
    pg2.evaluate("localStorage.clear()") if False else None
    pg2.goto(url); pg2.wait_for_selector(".cell")
    print("link slot:", pg2.get_attribute("#tab-sim", "data-slot"), "| link goal:", mats(pg2))
    # reload keeps both
    pg.goto("http://127.0.0.1:8770/"); pg.wait_for_selector(".card", state="attached"); pg.click("button[data-tab=sim]"); pg.wait_for_timeout(200)
    pg.click('#slot-tabs button[data-slot="cur"]')
    print("cur filled after reload:", pg.locator(".cell.filled").count())
    b.close()
srv.shutdown()
print("errors:", errors)
