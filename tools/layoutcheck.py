"""Layout rules, checked at several phone sizes:
- the fingerboard box is the same size and in the same place on Scales (every pattern and key) and on Ear
- the one-screen tabs do not scroll
- buttons in a group are all the same size, whatever their labels
- the bottom bar is the same height on every tab, and its buttons do not change size when their text changes

Usage: python3 layoutcheck.py
"""
import pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
url = (ROOT / "dist" / "preview" / "index.html").as_uri()
SIZES = [("iPhone 14, Home Screen", 390, 763), ("iPhone 14, Safari", 390, 664), ("iPhone SE, Home Screen", 375, 647),
         ("iPhone Pro Max, Home Screen", 430, 851), ("small Android", 360, 700), ("iPad portrait", 820, 1180)]
GROUPS = ["#seg-pattern button", "#scales-row2 button", "#ear-answers button", "#view-ear .bar button.ghost",
          "#t-refs button", "#chips-rhythm button", "#chips-bowing button", "#chips-drone button", ".tabs button"]
problems = []

RECT = "(sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10); }"
SIZES_OF = "(sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; })"


def same(a, b, tol=0.6):
    return all(abs(x - y) <= tol for x, y in zip(a, b))


with sync_playwright() as p:
    browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    for name, w, h in SIZES:
        phone = w < 760
        page = browser.new_context(viewport={"width": w, "height": h}, has_touch=True).new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(url)
        page.wait_for_timeout(250)
        tab = lambda t: (page.click(".tabs button[data-tab=%s]" % t), page.wait_for_timeout(120))

        # 1. fingerboard box
        boxes = {}
        boxes["scale"] = page.evaluate(RECT, "#fb")
        for pat in ("arpeggio", "thirds", "scale"):
            page.click("#seg-pattern button[data-id=%s]" % pat)
            page.wait_for_timeout(60)
            boxes[pat] = page.evaluate(RECT, "#fb")
        for kid in ("G-minor", "A-mixolydian", "D-major"):
            page.click("#top-key"); page.click(".keyopt[data-id='%s']" % kid); page.wait_for_timeout(60)
            boxes[kid] = page.evaluate(RECT, "#fb")
        page.click("#seg-pattern button[data-id=arpeggio]"); page.click("#scales-row2 button >> nth=3"); page.wait_for_timeout(60)
        boxes["chord"] = page.evaluate(RECT, "#fb")
        page.click("#dots-toggle"); page.wait_for_timeout(60)
        boxes["fingers"] = page.evaluate(RECT, "#fb")
        page.click("#dots-toggle"); page.click("#dots-toggle")
        page.click("#seg-pattern button[data-id=scale]"); page.wait_for_timeout(60)
        boxes["scale again"] = page.evaluate(RECT, "#fb")
        dot = float(page.get_attribute("#fb .mk.note:not(.open):not(.alt) .dot", "r"))
        tab("ear")
        boxes["ear"] = page.evaluate(RECT, "#ear-fb")
        page.evaluate("for(let i=0;i<8;i++) document.querySelector('#ear-more').click()"); page.click("#ear-new"); page.wait_for_timeout(150)
        boxes["ear playing"] = page.evaluate(RECT, "#ear-fb")
        ear_dot = float(page.get_attribute("#ear-fb .mk.note:not(.open) .dot", "r"))
        ref = boxes["scale"]
        for k, b in boxes.items():
            if not same(ref, b):
                problems.append("%s: fingerboard box differs for %s: %s vs %s" % (name, k, b, ref))
        if abs(dot - ear_dot) > 0.05:
            problems.append("%s: dots differ in size between Scales and Ear" % name)

        # 2. no scrolling on the one-screen tabs (phones)
        scroll = {}
        for t in ("scales", "tunes", "tuner", "ear", "log"):
            tab(t)
            scroll[t] = page.evaluate("document.querySelector('#main').scrollHeight - document.querySelector('#main').clientHeight")
            if phone and t != "log" and scroll[t] > 1:
                problems.append("%s: %s tab scrolls by %d px" % (name, t, scroll[t]))
            over = page.evaluate("document.documentElement.scrollWidth - innerWidth")
            if over > 0:
                problems.append("%s: %s tab is %d px too wide" % (name, t, over))

        # 3. uniform buttons within each group, and rail rows equal across both tabs
        tab("scales")
        if phone:
            page.click("#play-opts")
        sizes = {}
        for sel in GROUPS:
            for t in ("scales", "tuner", "ear"):
                if page.locator(sel).first.is_visible():
                    break
                tab(t)
                if t == "scales" and phone and page.locator("#play-drawer").is_hidden():
                    page.click("#play-opts")
            got = page.evaluate(SIZES_OF, sel)
            sizes[sel] = got
            if not got:
                problems.append("%s: nothing visible for %s" % (name, sel))
            elif not all(same(got[0], g) for g in got):
                problems.append("%s: uneven buttons in %s: %s" % (name, sel, got))
        tab("scales")
        rows = {"scales seg": page.evaluate(RECT, "#seg-pattern")[1:4:2], "scales row2": page.evaluate(RECT, "#scales-row2")[1:4:2]}
        tab("ear")
        rows.update({"ear seg": page.evaluate(RECT, "#ear-answers")[1:4:2], "ear row2": page.evaluate(RECT, "#view-ear .row2")[1:4:2]})
        if not (same(rows["scales seg"], rows["ear seg"]) and same(rows["scales row2"], rows["ear row2"])):
            problems.append("%s: top rows differ between Scales and Ear: %s" % (name, rows))
        rail_h = {k: v[1] for k, v in rows.items()}

        # 4. bars: same height everywhere; Play and New note keep their size as the text changes
        bars = {}
        for t in ("scales", "tunes", "tuner", "ear"):
            tab(t)
            bars[t] = page.evaluate(RECT, "#view-%s .bar" % t)[3]
        if max(bars.values()) - min(bars.values()) > 0.6:
            problems.append("%s: bar heights differ: %s" % (name, bars))
        tab("scales")
        w0 = page.evaluate(RECT, "#play-btn")
        page.click("#play-btn"); page.wait_for_timeout(350)
        w1 = page.evaluate(RECT, "#play-btn"); label1 = page.inner_text("#play-text")
        page.wait_for_timeout(4200)
        w2 = page.evaluate(RECT, "#play-btn"); label2 = page.inner_text("#play-text")
        page.click("#play-btn")
        if not (same(w0, w1) and same(w0, w2)):
            problems.append("%s: Play button changes size with its text: %s %s %s" % (name, w0, w1, w2))

        print("%-28s box %s | dot radius %.1f | row2 %.0f px | bar %.0f px | scroll %s | Play as '%s'/'%s' | errors %s" % (
            name, [round(v) for v in ref], dot, rail_h["scales row2"], bars["scales"], scroll, label1, label2, errs or "none"))
        if errs:
            problems.append("%s: script errors %s" % (name, errs))
        page.context.close()
    browser.close()

print("problems:", problems if problems else "none")
