"""Old saves holding story-only altar keys (eSTAltar*) load as the normal altar and count toward materials."""
import sys, json, threading, http.server, functools
from playwright.sync_api import sync_playwright

docs, out = sys.argv[1], sys.argv[2]
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=docs)
handler.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8772), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
sys.stdout.reconfigure(encoding="utf-8")

state = {"v": 3, "slot": "goal", "matMode": "steps", "boards": {
    "cur": {"map": "eNone", "layouts": {"eNone": {"p": {"1,0": "eSTAltarUpg2"}}}},
    "goal": {"map": "eNone", "layouts": {"eNone": {"p": {"1,0": "eAltarUpg3"}}}}}}
prefs = {"favs": ["eSTAltar"], "recent": [], "inv": {"eSTAltarUpg1": 2}}

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1400, "height": 1300})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://127.0.0.1:8772/"); pg.wait_for_selector(".card", state="attached")
    pg.evaluate("([s, p]) => { localStorage.setItem('dmh-v1', s); localStorage.setItem('dmh-prefs-v1', p); }",
                [json.dumps(state), json.dumps(prefs)])
    pg.reload(); pg.wait_for_selector(".card", state="attached")
    pg.click("button[data-tab=sim]"); pg.wait_for_timeout(200)
    mats = pg.inner_text("#materials").replace("\n", " ")
    print("materials:", mats)
    if "제단 1단계" in mats or "제단 2단계" in mats.split("보관")[0]:
        errors.append("altar chain rebuilt from scratch")
    pg.fill("#pal-search", "제단"); pg.wait_for_timeout(100)
    names = pg.locator(".pal-item").all_inner_texts()
    print("palette:", [n.replace("\n", " ") for n in names])
    if len(names) != len(set(names)):
        errors.append("duplicate palette entries")
    saved = json.loads(pg.evaluate("localStorage.getItem('dmh-prefs-v1')"))
    print("prefs after load:", saved)
    if "eSTAltar" in json.dumps(saved):
        errors.append("story key kept in prefs")
    b.close()
srv.shutdown()
print("errors:", errors)
