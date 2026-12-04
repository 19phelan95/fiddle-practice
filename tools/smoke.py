"""Press every control at least once and render every key, pattern and range. Reports script errors and sideways overflow.

Usage: python3 smoke.py
"""
import pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
url = (ROOT / "dist" / "preview" / "index.html").as_uri()
errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    ctx = browser.new_context(viewport={"width": 320, "height": 568}, has_touch=True)
    page = ctx.new_page()
    page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.goto(url)

    def overflow(label):
        over = page.evaluate("Math.max(document.documentElement.scrollWidth - innerWidth, document.querySelector('#main').scrollWidth - document.querySelector('#main').clientWidth)")
        if over > 0:
            errors.append("%s: sideways overflow %d px at 320 wide" % (label, over))

    # every key x pattern x range x label mode
    key_ids = page.evaluate("(() => { document.querySelector('#key-btn').click(); const ids = [...document.querySelectorAll('.keyopt')].map(b => b.dataset.id); document.querySelector('#sheet-keys [data-close]').click(); return ids; })()")
    combos = 0
    for kid in key_ids:
        page.click("#key-btn")
        page.click(".keyopt[data-id='%s']" % kid)
        for pat in ("scale", "arpeggio", "thirds"):
            page.click("#seg-pattern button[data-id=%s]" % pat)
            chords = page.evaluate("[...document.querySelectorAll('#chips-chord button')].map(b => b.dataset.id)") if pat == "arpeggio" else [None]
            for ch in chords:
                if ch is not None:
                    page.click("#chips-chord button[data-id='%s']" % ch)
                for rid in page.evaluate("[...document.querySelectorAll('#chips-range button')].map(b => b.dataset.id)"):
                    page.click("#chips-range button[data-id=%s]" % rid)
                    n = page.evaluate("[document.querySelectorAll('#fb .mk:not(.dim)').length, document.querySelectorAll('#staff .st-note').length]")
                    if n[0] < 3 or n[1] < 5:
                        errors.append("%s %s %s: only %s dots/notes" % (kid, pat, rid, n))
                    combos += 1
        overflow(kid)
    print("rendered", combos, "key/pattern/range combinations across", len(key_ids), "keys")

    # rhythms and bowings, with a moment of playback each
    page.click("#seg-pattern button[data-id=scale]")
    for r in ("slow", "reel", "hornpipe", "jig"):
        page.click("#chips-rhythm button[data-id=%s]" % r)
        for b in page.evaluate("[...document.querySelectorAll('#chips-bowing button')].map(b => b.dataset.id)"):
            page.click("#chips-bowing button[data-id=%s]" % b)
            page.click("#play-btn")
            page.wait_for_timeout(350)
            page.click("#play-btn")
    for m in ("finger", "degree", "name"):
        page.click("#seg-label button[data-id=%s]" % m)
    for d in ("tonic", "fifth", "off"):
        page.click("#chips-drone button[data-id=%s]" % d)
        page.wait_for_timeout(120)
    page.locator("label[for=sw-loop]").click()
    page.locator("label[for=sw-click]").click()
    page.click("#play-btn")
    try:   # not looping: must stop by itself after one pass
        page.wait_for_function("document.querySelector('#play-text').textContent === 'Play'", timeout=25000)
    except Exception:
        errors.append("play-along did not stop after one pass with repeat off")
    page.locator("#fb .mk.note").first.click()
    tap = page.inner_text("#tapline")
    print("tap line:", tap)

    # metronome
    page.click(".tabs button[data-tab=metronome]")
    for t in page.evaluate("[...document.querySelectorAll('#m-types button')].map(b => b.dataset.id)"):
        page.click("#m-types button[data-id=%s]" % t)
    page.click("#m-start"); page.wait_for_timeout(300)
    for _ in range(4):
        page.click("#m-tap"); page.wait_for_timeout(500)
    print("tapped tempo ->", page.inner_text("#m-bpm"), "(tapped every 0.5 s, want about 120)")
    page.click("#m-plus"); page.click("#m-minus")
    page.locator("#m-slider").fill("96")
    page.click(".tabs button[data-tab=tuner]")
    if page.locator("#top-stop").is_hidden():
        errors.append("stop pill missing while the metronome runs on another tab")
    overflow("tuner+pill")
    page.click("#top-stop")

    # tuner (no microphone here, so it must fail politely)
    page.click("#t-mode button[data-id=notes]")
    page.click("#t-listen"); page.wait_for_timeout(400)
    print("tuner without a mic says:", page.inner_text("#t-status"))
    page.locator("#t-refs button").nth(2).click(); page.wait_for_timeout(200)
    page.locator("#t-refs button").nth(2).click()
    overflow("tuner")

    # ear training
    page.click(".tabs button[data-tab=ear]")
    for lvl in ("octave", "all", "five"):
        page.click("#ear-levels button[data-id=%s]" % lvl)
    page.click("#ear-new"); page.wait_for_timeout(200)
    page.click("#ear-again"); page.click("#ear-home"); page.click("#ear-show")
    print("ear after Show me:", page.inner_text("#ear-msg"), "|", page.inner_text("#ear-score"))
    page.click("#ear-new"); page.wait_for_timeout(150)
    for i in range(page.locator("#ear-fb .mk:not(.dim)").count()):
        page.locator("#ear-fb .mk:not(.dim)").nth(i).click()
        page.wait_for_timeout(60)
    print("ear after tapping every dot:", page.inner_text("#ear-msg"), "|", page.inner_text("#ear-score"))
    page.locator("label[for=ear-names]").click()
    page.click("#ear-key-btn"); page.click(".keyopt[data-id='E-dorian']")
    overflow("ear")

    # practice log
    page.click(".tabs button[data-tab=log]")
    page.click("#log-plus"); page.click("#log-plus"); page.click("#log-minus")
    page.click("#log-edit")
    page.fill("#log-add-text", "Bow hold check")
    page.click("#log-add-form button[type=submit]")
    page.locator("#log-routine .del").first.click()
    page.click("#log-edit")
    page.locator("#log-routine input").first.check()
    page.fill("#log-note", "Slow jig bowing felt better today.")
    page.locator("#log-cal button.today").click()
    print("log day line:", page.inner_text("#log-day"))
    print("streak:", page.inner_text("#log-streak"), page.inner_text("#log-streak-label"), "| week:", page.inner_text("#log-week"))
    page.click("#log-kotd")
    print("key of the day opened:", page.inner_text("#key-name"))
    overflow("log")

    # settings, and that everything survives a reload
    page.click("#btn-settings")
    page.locator("#vol-click").fill("0.4"); page.locator("#vol-notes").fill("0.6"); page.locator("#vol-drone").fill("0.3")
    page.click("#a4-up"); page.click("#a4-down"); page.click("#a4-up")
    page.click("#sheet-settings [data-close]")
    page.wait_for_timeout(600)
    page.reload()
    page.click(".tabs button[data-tab=log]")
    kept = page.evaluate("[document.querySelector('#log-note').value, document.querySelector('#a4-val').textContent, document.querySelector('#log-routine').textContent.includes('Bow hold check')]")
    print("after reload: note, A4, added step kept ->", kept)
    page.click("#btn-settings"); page.click("#reset-btn"); page.click("#reset-yes")
    page.click(".tabs button[data-tab=log]")
    print("after erase: timer", page.inner_text("#log-timer"))
    browser.close()

print("errors:", errors if errors else "none")
