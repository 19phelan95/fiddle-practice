"""Open the built app in headless Chromium, click through it, and save screenshots. Reports any console errors.

Usage: python3 shoot.py [preview|pwa]
"""
import pathlib
import sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
which = sys.argv[1] if len(sys.argv) > 1 else "preview"
url = (ROOT / "dist" / which / "index.html").as_uri()
shots = ROOT / "shots"
shots.mkdir(exist_ok=True)
errors = []


def run(browser, name, width, height, scheme):
    ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=2, color_scheme=scheme, has_touch=True)
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(name + ": " + m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(name + " pageerror: " + str(e)))
    page.goto(url)
    page.wait_for_timeout(300)
    page.screenshot(path=str(shots / (name + "-1-scales.png")))
    # arpeggio, fingers, jig rhythm, then play
    page.click("#seg-pattern button[data-id=arpeggio]")
    page.click("#seg-label button[data-id=finger]")
    page.screenshot(path=str(shots / (name + "-2-arpeggio.png")))
    page.click("#seg-pattern button[data-id=scale]")
    page.click("#seg-label button[data-id=name]")
    page.click("#chips-rhythm button[data-id=jig]")
    page.click("#chips-bowing button[data-id=two1]")
    page.click("#play-btn")
    page.wait_for_timeout(2600)
    page.screenshot(path=str(shots / (name + "-3-playing.png")), full_page=False)
    page.evaluate("document.querySelector('#main').scrollTop = 520")
    page.wait_for_timeout(200)
    page.screenshot(path=str(shots / (name + "-4-scrolled.png")))
    page.evaluate("document.querySelector('#main').scrollTop = 1400")
    page.wait_for_timeout(200)
    page.screenshot(path=str(shots / (name + "-5-cards.png")))
    page.click("#play-btn")
    page.evaluate("document.querySelector('#main').scrollTop = 0")
    page.click("#key-btn")
    page.wait_for_timeout(150)
    page.screenshot(path=str(shots / (name + "-6-keys.png")))
    page.click(".keyopt[data-id='G-minor']")
    page.click("#chips-rhythm button[data-id=slow]")
    page.wait_for_timeout(150)
    page.screenshot(path=str(shots / (name + "-7-gminor.png")))
    page.click("#key-btn")
    page.click(".keyopt[data-id='A-dorian']")
    page.click(".tabs button[data-tab=metronome]")
    page.click("#m-types button[data-id=jig]")
    page.click("#m-start")
    page.wait_for_timeout(1500)
    page.screenshot(path=str(shots / (name + "-8-metronome.png")))
    page.click(".tabs button[data-tab=tuner]")
    page.wait_for_timeout(150)
    page.screenshot(path=str(shots / (name + "-9-tuner.png")))
    page.click("#top-stop")
    page.click(".tabs button[data-tab=ear]")
    page.click("#ear-new")
    page.wait_for_timeout(300)
    page.locator("#ear-fb .mk.note").first.click()
    page.wait_for_timeout(300)
    page.screenshot(path=str(shots / (name + "-10-ear.png")))
    page.click(".tabs button[data-tab=log]")
    page.click("#log-plus")
    page.click("#log-plus")
    page.locator("#log-routine input").first.check()
    page.click("#log-start")
    page.wait_for_timeout(1200)
    page.screenshot(path=str(shots / (name + "-11-log.png")))
    page.evaluate("document.querySelector('#main').scrollTop = 900")
    page.wait_for_timeout(150)
    page.screenshot(path=str(shots / (name + "-12-log2.png")))
    page.click("#btn-settings")
    page.wait_for_timeout(150)
    page.screenshot(path=str(shots / (name + "-13-settings.png")))
    over = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    if over > 0:
        errors.append(name + ": page scrolls sideways by %d px" % over)
    ctx.close()


with sync_playwright() as p:
    browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    run(browser, "phone", 390, 844, "light")
    run(browser, "ipad", 820, 1180, "light")
    run(browser, "phone-dark", 390, 844, "dark")
    browser.close()

print("errors:", errors if errors else "none")
