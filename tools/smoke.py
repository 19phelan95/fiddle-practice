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
    ids = lambda sel: page.evaluate("(s) => [...document.querySelectorAll(s)].map((b) => b.dataset.id)", sel)

    def overflow(label):
        over = page.evaluate("Math.max(document.documentElement.scrollWidth - innerWidth, document.querySelector('#main').scrollWidth - document.querySelector('#main').clientWidth)")
        if over > 0:
            errors.append("%s: sideways overflow %d px at 320 wide" % (label, over))

    # every key x pattern x chord x range
    page.click("#top-key")
    key_ids = ids(".keyopt")
    page.click("#sheet-keys [data-close]")
    combos = 0
    for kid in key_ids:
        page.click("#top-key")
        page.click(".keyopt[data-id='%s']" % kid)
        for pat in ("scale", "thirds", "arpeggio"):
            page.click("#seg-pattern button[data-id=%s]" % pat)
            for ch in (ids("#scales-row2 button") if pat == "arpeggio" else [None]):
                if ch is not None:
                    page.click("#scales-row2 button[data-id='%s']" % ch)
                for rid in (ids("#scales-row2 button") if pat != "arpeggio" else [None]):
                    if rid is not None:
                        page.click("#scales-row2 button[data-id=%s]" % rid)
                    n = page.evaluate("[document.querySelectorAll('#fb .mk:not(.dim)').length, document.querySelectorAll('#staff .st-note').length, document.querySelectorAll('#staff-mini .st-note').length]")
                    if n[0] < 3 or n[1] < 5 or n[1] != n[2]:
                        errors.append("%s %s %s: only %s dots/notes" % (kid, pat, rid, n))
                    combos += 1
        if len(ids("#scales-row2 button")) != 4:
            errors.append(kid + ": arpeggio row does not have four chords")
        page.click("#seg-pattern button[data-id=scale]")
        if not 1 <= len(ids("#scales-row2 button")) <= 4:
            errors.append(kid + ": octave row has %d choices" % len(ids("#scales-row2 button")))
        overflow(kid)
    print("rendered", combos, "key/pattern/chord/range combinations across", len(key_ids), "keys")

    # the dots toggle cycles names -> fingers -> steps -> names; second positions are hidden until asked for
    seen = []
    for _ in range(3):
        page.click("#dots-toggle"); seen.append(page.inner_text("#dots-toggle"))
    if seen != ["Fingers", "Steps 1–7", "Names"]:
        errors.append("dots toggle cycles " + str(seen))
    if page.locator("#fb .mk.alt").count():
        errors.append("second positions shown by default")

    # rhythms and bowings, with a moment of playback each; Play stays reachable with the drawer open
    page.click("#play-opts")
    for r in ("slow", "reel", "hornpipe", "jig"):
        page.click("#chips-rhythm button[data-id=%s]" % r)
        for b in ids("#chips-bowing button"):
            page.click("#chips-bowing button[data-id=%s]" % b)
            page.click("#play-btn")
            page.wait_for_timeout(350)
            page.click("#play-btn")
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
    page.locator("label[for=sw-alt]").click()
    if not page.locator("#fb .mk.alt").count():
        errors.append("second positions switch shows nothing")
    page.locator("label[for=sw-alt]").click()
    page.click("#play-opts")
    page.click("#seg-pattern button[data-id=arpeggio]")
    page.click("#play-opts")
    if page.locator("#arp-range-field").is_hidden():
        errors.append("arpeggio range not in the options for an arpeggio")
    for rid in ids("#chips-arp-range button"):
        page.click("#chips-arp-range button[data-id=%s]" % rid)
    page.click("#play-opts")
    page.click("#seg-pattern button[data-id=scale]")
    if not page.locator("#play-drawer").is_hidden():
        errors.append("options drawer did not close")
    page.locator("#fb .mk.note").first.click()
    print("hint after a tap:", page.inner_text("#tapline"))
    page.click("#btn-menu")
    print("menu mic line:", page.inner_text("#mic-state"), "| version", page.inner_text("#app-version"))
    if page.locator("#menu-about").is_hidden():
        errors.append("About this key missing from the menu on Scales")
    page.click("#menu-about")
    about = page.inner_text("#sheet-about .sheet-body")
    if "Where the fingers sit" not in about or page.locator("#sheet-about #staff .st-note").count() < 5:
        errors.append("the key sheet is missing the stave or the finger notes")
    page.click("#sheet-about [data-close]")

    # metronome, from the tempo readout
    page.click("#tempo-read")
    if page.locator("#sheet-metro").is_hidden():
        errors.append("tempo readout did not open the metronome")
    for t in ids("#m-types button"):
        page.click("#m-types button[data-id=%s]" % t)
    page.click("#m-start"); page.wait_for_timeout(300)
    for _ in range(4):
        page.click("#m-tap"); page.wait_for_timeout(500)
    print("tapped tempo ->", page.inner_text("#m-bpm"), "(tapped every 0.5 s, want about 120)")
    page.click("#m-plus"); page.click("#m-minus")
    page.click("#sheet-metro [data-close]")
    page.click(".tabs button[data-tab=tuner]")
    if page.locator("#top-stop").is_hidden():
        errors.append("stop pill missing while the metronome runs on another tab")
    overflow("tuner+pill")
    page.click("#top-stop")

    # tuner (no microphone here, so it must fail politely)
    page.click("#t-listen"); page.wait_for_timeout(400)
    print("tuner without a mic says:", page.inner_text("#t-status"))
    page.locator("#t-refs button").nth(2).click(); page.wait_for_timeout(200)
    page.locator("#t-refs button").nth(2).click()
    overflow("tuner")

    # ear training
    page.click(".tabs button[data-tab=ear]")
    if page.locator("#ear-answers button").count() != 2:
        errors.append("ear should start with two note buttons, has %d" % page.locator("#ear-answers button").count())
    for lab in ("finger", "none", "name"):
        page.click("#ear-dots")
    if page.inner_text("#ear-new") != "Start":
        errors.append("ear main button should say Start")
    page.click("#ear-new"); page.wait_for_timeout(200)
    if page.inner_text("#ear-new") != "Again":
        errors.append("ear main button should say Again while a note is asked")
    page.click("#ear-home"); page.click("#ear-show")
    print("ear after Show me:", page.inner_text("#ear-msg"), "| button:", page.inner_text("#ear-new"))
    # a wrong answer disables that button and says higher/lower; five right in a row adds a note by itself
    page.click("#ear-new"); page.wait_for_timeout(150)
    t = page.evaluate("__fiddleTest.earTarget()")
    wrong = [m for m in page.evaluate("[...document.querySelectorAll('#ear-answers button')].map(b=>+b.dataset.midi)") if m != t]
    page.click("#ear-answers button[data-midi='%d']" % wrong[0])
    if not page.locator("#ear-answers button[data-midi='%d']" % wrong[0]).is_disabled() or "Not " not in page.inner_text("#ear-msg"):
        errors.append("wrong ear answer not marked")
    page.click("#ear-answers button[data-midi='%d']" % t)
    page.wait_for_timeout(1600)
    for k in range(5):
        t = None
        for _ in range(30):
            t = page.evaluate("__fiddleTest.earTarget()")
            if t: break
            page.wait_for_timeout(100)
        page.click("#ear-answers button[data-midi='%d']" % t)
        page.wait_for_timeout(150)
        if k < 4 and page.locator("#ear-pips i.on").count() != k + 1:
            errors.append("ear run pips show %d after %d right" % (page.locator("#ear-pips i.on").count(), k + 1))
    page.wait_for_timeout(1700)
    print("ear after five right:", page.inner_text("#ear-msg"), "|", page.inner_text("#ear-stage"))
    if page.locator("#ear-answers button").count() != 3:
        errors.append("five right in a row did not add a note")
    page.evaluate("for(let i=0;i<8;i++) document.querySelector('#ear-more').click()")
    if page.locator("#ear-answers button").count() != 8 or not page.locator("#ear-more").is_disabled():
        errors.append("More did not reach eight notes")
    page.click("#ear-new"); page.wait_for_timeout(150)
    for i in range(page.locator("#ear-fb .mk:not(.dim)").count()):
        page.locator("#ear-fb .mk:not(.dim)").nth(i).click()
        page.wait_for_timeout(60)
    page.evaluate("for(let i=0;i<8;i++) document.querySelector('#ear-fewer').click()")
    print("ear after tapping every dot:", page.inner_text("#ear-msg"), "|", page.inner_text("#ear-stage"))
    page.click("#top-key"); page.click(".keyopt[data-id='E-dorian']")
    if page.inner_text("#top-key-name") != "E dorian":
        errors.append("key did not change from the Ear tab")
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
    page.click("#log-start"); page.wait_for_timeout(1200); page.click("#log-start")
    page.click("#log-routine [data-kotd]")
    print("key of the day opened:", page.inner_text("#top-key-name"))
    overflow("log")

    # settings, and that everything survives a reload
    page.click("#btn-menu"); page.click("#menu-sound")
    page.locator("#vol-click").fill("0.4"); page.locator("#vol-notes").fill("0.6"); page.locator("#vol-drone").fill("0.3")
    page.click("#a4-up"); page.click("#a4-down"); page.click("#a4-up")
    page.click("#sheet-settings [data-close]")
    page.wait_for_timeout(600)
    page.reload()
    page.click(".tabs button[data-tab=log]")
    kept = page.evaluate("[document.querySelector('#log-note').value, document.querySelector('#a4-val').textContent, document.querySelector('#log-routine').textContent.includes('Bow hold check')]")
    print("after reload: note, A4, added step kept ->", kept)
    page.click("#btn-menu"); page.click("#menu-sound"); page.click("#reset-btn"); page.click("#reset-yes")
    page.click(".tabs button[data-tab=log]")
    print("after erase: timer", page.inner_text("#log-timer"))
    browser.close()

print("errors:", errors if errors else "none")
