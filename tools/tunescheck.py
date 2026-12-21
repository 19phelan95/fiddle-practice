"""Tunes tab: open each tune, play, change toggles (notes must not move), import pasted ABC, edit, and photo reading with a stand-in for Claude.

Usage: python3 tunescheck.py
"""
import json, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
url = (ROOT / "dist" / "preview" / "index.html").as_uri()
shots = ROOT / "shots"; shots.mkdir(exist_ok=True)
errors = []
POS = "() => [...document.querySelectorAll('#pg-score .pg-ev')].map(g => g.getAttribute('data-id') + ':' + Math.round(g.getBBox().x * 10) / 10 + ':' + Math.round(g.querySelector('[class^=pg-ink], path').getBBox().y))"
FAKE_ABC = "X:1\nT:Stand-in Reel\nR:reel\nM:4/4\nL:1/8\nK:G\n|:\"G\"GABc dBAG|\"D\"FGAB cAFD:|\n%? Bar 2: the C might be a C sharp\n"

with sync_playwright() as p:
    b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    for name, w, h in (("phone", 390, 763), ("ipad", 820, 1180)):
        ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, has_touch=True)
        ctx.route("https://api.anthropic.com/**", lambda r: r.fulfill(status=200, content_type="application/json",
            body=json.dumps({"content": [{"type": "text", "text": "Here you go:\n```abc\n" + FAKE_ABC + "```"}]})))
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(name + ": " + str(e)))
        pg.on("console", lambda m: errors.append(name + " console: " + m.text) if m.type == "error" else None)
        pg.goto(url)
        pg.click(".tabs button[data-tab=tunes]"); pg.wait_for_timeout(250)
        pg.screenshot(path=str(shots / f"tunes-{name}-1.png"))
        before = pg.evaluate(POS)
        for grid in ("off", "beats", "1/8", "1/16", "auto"):
            pg.click("#pg-view"); pg.click(f"#pg-grid button[data-id='{grid}']"); pg.click("#sheet-pgview [data-close]")
            for k in ("names", "counts", "pulse", "chords", "shading"):
                pg.click("#pg-view"); pg.locator(f"label[for=pg-{k}]").click(); pg.click("#sheet-pgview [data-close]")
                if pg.evaluate(POS) != before: errors.append(f"{name}: notes moved with grid {grid} / {k}")
        for k in ("names", "counts", "pulse", "chords", "shading"):   # back on
            pg.click("#pg-view"); pg.locator(f"label[for=pg-{k}]").click(); pg.click("#sheet-pgview [data-close]")
        pg.click("#pg-play"); pg.wait_for_timeout(4200)
        on = pg.evaluate("document.querySelectorAll('#pg-score .pg-ev.on').length")
        now = pg.inner_text("#pg-now")
        pg.screenshot(path=str(shots / f"tunes-{name}-2-playing.png"))
        pg.click("#pg-play")
        print(name, "| lit notes while playing:", on, "| strip:", now)
        if on != 1: errors.append(f"{name}: expected one lit note while playing, got {on}")
        # jig with repeats and pickup
        pg.click("#top-tune"); pg.locator("#tune-list .open").nth(2).click(); pg.wait_for_timeout(200)
        pg.screenshot(path=str(shots / f"tunes-{name}-3-jig.png"))
        # paste ABC
        pg.click("#pg-view"); pg.click("#pg-add"); pg.fill("#imp-abc", "X:9\nT:Pasted Polka\nR:polka\nM:2/4\nL:1/8\nK:D\n|:\"D\"AF AF|\"A\"GE E2|\"D\"AF AF|\"A\"GE \"D\"D2:|")
        pg.click("#imp-check"); print(name, "| check says:", pg.inner_text("#imp-warn"))
        pg.click("#imp-save"); pg.wait_for_timeout(200)
        print(name, "| now showing:", pg.inner_text("#top-tune-name"), "/", pg.inner_text("#top-tune-sig"))
        # photo with a stand-in Claude answer
        pg.click("#pg-view"); pg.click("#pg-add")
        pg.locator("#imp-key-box summary").click() if not pg.locator("#imp-key").is_visible() else None
        pg.fill("#imp-key", "sk-ant-test")
        img = shots / f"tunes-{name}-1.png"
        pg.set_input_files("#imp-file", str(img))
        pg.wait_for_function("document.querySelector('#imp-abc').value.includes('Stand-in Reel')", timeout=15000)
        print(name, "| photo read status:", pg.inner_text("#imp-status"), "|", pg.inner_text("#imp-warn").replace("\n", " / "))
        pg.screenshot(path=str(shots / f"tunes-{name}-4-import.png"))
        pg.click("#imp-save"); pg.wait_for_timeout(200)
        print(name, "| check button:", pg.inner_text("#pg-check") if pg.locator("#pg-check").is_visible() else "hidden")
        pg.screenshot(path=str(shots / f"tunes-{name}-5-read.png"))
        over = pg.evaluate("document.documentElement.scrollWidth - innerWidth")
        if over > 0: errors.append(f"{name}: {over}px too wide")
        ctx.close()
    b.close()
print("errors:", errors or "none")
