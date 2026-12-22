"""Open the built app in headless Chromium, click through it, and save screenshots. Reports any console errors.

Usage: python3 shoot.py
"""
import pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
url = (ROOT / "dist" / "preview" / "index.html").as_uri()
shots = ROOT / "shots"
shots.mkdir(exist_ok=True)
errors = []


def run(browser, name, width, height, scheme):
    phone = width < 760
    ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=2, color_scheme=scheme, has_touch=True)
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(name + ": " + m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(name + " pageerror: " + str(e)))

    def drawer(open_it):
        if phone and page.locator("#play-drawer").is_hidden() == open_it:
            page.click("#play-opts")

    def shot(tag):
        page.screenshot(path=str(shots / (name + "-" + tag + ".png")))

    page.goto(url)
    page.wait_for_timeout(300)
    shot("1-scales")
    page.click("#seg-pattern button[data-id=arpeggio]")
    page.click("#scales-row2 button >> nth=3")
    page.click("#dots-toggle")
    shot("2-arpeggio")
    page.click("#seg-pattern button[data-id=scale]")
    page.click("#dots-toggle"); page.click("#dots-toggle")
    drawer(True)
    page.click("#chips-rhythm button[data-id=jig]")
    page.click("#chips-bowing button[data-id=two1]")
    page.click("#play-btn")
    page.wait_for_timeout(2600)
    shot("3-options-open-playing")
    drawer(False)
    page.wait_for_timeout(900)
    shot("4-playing")
    page.click("#play-btn")
    page.click("#btn-menu")
    page.wait_for_timeout(200)
    shot("5-menu")
    page.click("#menu-about")
    page.wait_for_timeout(200)
    shot("5b-about")
    page.click("#sheet-about [data-close]")
    page.click("#top-key")
    page.wait_for_timeout(150)
    shot("6-keys")
    page.click(".keyopt[data-id='G-major']")
    page.click("#scales-row2 button[data-id=two]")
    page.wait_for_timeout(150)
    shot("7-gmajor")
    page.click("#tempo-read")
    page.click("#m-types button[data-id=jig]")
    page.click("#m-start")
    page.wait_for_timeout(1200)
    shot("8-metronome")
    page.click("#sheet-metro [data-close]")
    page.click(".tabs button[data-tab=tunes]")
    page.wait_for_timeout(300)
    shot("8b-tunes")
    page.click(".tabs button[data-tab=tuner]")
    page.wait_for_timeout(150)
    shot("9-tuner")
    page.click("#top-stop")
    page.click(".tabs button[data-tab=ear]")
    page.wait_for_timeout(150)
    shot("10-ear-start")
    page.evaluate("for(let i=0;i<2;i++) document.querySelector('#ear-more').click()")
    page.click("#ear-new")
    page.wait_for_timeout(300)
    t = page.evaluate("__fiddleTest.earTarget()")
    w = [m for m in page.evaluate("[...document.querySelectorAll('#ear-answers button')].map(b=>+b.dataset.midi)") if m != t][0]
    page.click("#ear-answers button[data-midi='%d']" % w)
    page.wait_for_timeout(300)
    shot("11-ear")
    page.click(".tabs button[data-tab=log]")
    page.click("#log-plus")
    page.locator("#log-routine input").first.check()
    page.wait_for_timeout(200)
    shot("12-log")
    ctx.close()


with sync_playwright() as p:
    browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    run(browser, "phone", 390, 763, "light")        # iPhone 14 as a Home Screen app
    run(browser, "short", 390, 664, "dark")         # iPhone 14 inside Safari, toolbars showing
    run(browser, "ipad", 820, 1180, "light")
    browser.close()

print("errors:", errors if errors else "none")
