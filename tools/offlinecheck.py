"""Serve docs/ on localhost, let the service worker install, cut the network, and confirm the app still opens.

Usage: python3 offlinecheck.py
"""
import functools
import http.server
import pathlib
import threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT / "docs"))
handler.log_message = lambda *a, **k: None
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
port = server.server_address[1]
threading.Thread(target=server.serve_forever, daemon=True).start()
url = "http://localhost:%d/" % port

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.wait_for_timeout(800)
    cached = page.evaluate("caches.keys().then(async (ks) => { const c = await caches.open(ks[0]); return [ks, (await c.keys()).map((r) => new URL(r.url).pathname)]; })")
    print("caches:", cached)
    manifest = page.evaluate("fetch('manifest.webmanifest').then((r) => r.json()).then((m) => m.name + ' / ' + m.display)")
    print("manifest:", manifest)
    server.shutdown()          # the network is now gone
    ctx.set_offline(True)
    page.reload()
    page.wait_for_timeout(500)
    title = page.title()
    key = page.inner_text("#top-key-name")
    dots = page.locator("#fb .mk").count()
    page.click("#play-opts")          # phone width: the play-along options are in the drawer
    page.click("#chips-rhythm button[data-id=reel]")
    page.click(".tabs button[data-tab=log]")
    print("offline reload -> title:", title, "| key:", key, "| fingerboard dots:", dots, "| errors:", errors or "none")
    icon = page.evaluate("fetch('icon-180.png').then((r) => r.ok)")
    print("icon served offline:", icon)
    browser.close()
