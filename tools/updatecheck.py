"""Check that an installed copy picks up a new version: old site -> this build -> a later build.

Usage: python3 updatecheck.py /path/to/older/docs
"""
import functools
import http.server
import pathlib
import shutil
import sys
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
old_docs = pathlib.Path(sys.argv[1])
new_docs = ROOT / "docs"
site = pathlib.Path(tempfile.mkdtemp())


def put(src):
    for f in src.iterdir():
        if f.is_file():
            shutil.copy(f, site / f.name)


put(old_docs)
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(site))
handler.log_message = lambda *a, **k: None
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = "http://localhost:%d/" % server.server_address[1]

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_context(viewport={"width": 390, "height": 763}).new_page()
    page.goto(url)
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.wait_for_timeout(600)
    print("1. installed the older version; has the new header key button:", page.locator("#top-key").count() == 1)

    put(new_docs)                      # the update is published
    page.reload()                      # next launch: still the saved copy, new one installs behind it
    page.wait_for_timeout(5000)       # browsers start the update check a moment after the page has loaded
    first = page.locator("#top-key").count() == 1
    page.reload()                      # the launch after that
    page.wait_for_timeout(600)
    print("2. after publishing this build: shown on first launch:", first, "| shown on the launch after:", page.locator("#top-key").count() == 1)

    html = (site / "index.html").read_text().replace("<title>Fiddle Practice</title>", "<title>Fiddle Practice next</title>")
    (site / "index.html").write_text(html)
    (site / "sw.js").write_text((site / "sw.js").read_text().replace("const CACHE = 'fiddle-practice-", "const CACHE = 'fiddle-practice-next"))
    page.reload()                      # a later update: this build reloads itself once the new copy is in
    try:
        page.wait_for_function("document.title === 'Fiddle Practice next'", timeout=15000)
        same_launch = True
    except Exception:
        same_launch = False
    page.wait_for_timeout(800)
    print("3. a later update shows within the same launch:", same_launch, "| caches:", page.evaluate("caches.keys()"))
    browser.close()
server.shutdown()
