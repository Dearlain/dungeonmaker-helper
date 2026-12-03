"""Reproduce on a given URL: edits on 현재 and 목표 must stay separate."""
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1]
sys.stdout.reconfigure(encoding="utf-8")
errors = []


def put(pg, name, cell):
    pg.fill("#pal-search", name); pg.wait_for_timeout(80)
    pg.locator(".pal-item").first.click()
    pg.click(f'[data-cell="{cell}"]')
    pg.click("#pal-clear")


def filled(pg):
    return sorted(pg.locator(".cell.filled").evaluate_all("els => els.map(e => e.dataset.cell + '=' + e.title)"))


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 1400, "height": 1000})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url); pg.wait_for_selector(".card")
    print("app.js has slots:", pg.evaluate("typeof setSlot === 'function'"))
    pg.click("button[data-tab=sim]"); pg.wait_for_timeout(200)
    put(pg, "발리스타", "0,0")
    pg.click('#slot-tabs button[data-slot="goal"]'); pg.wait_for_timeout(100)
    print("goal after cur edit:", filled(pg))
    put(pg, "화살", "1,1")
    pg.click('#slot-tabs button[data-slot="cur"]'); pg.wait_for_timeout(100)
    print("cur after goal edit:", filled(pg))
    b.close()
print("errors:", errors)
