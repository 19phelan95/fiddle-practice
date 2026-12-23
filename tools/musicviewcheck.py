"""Music view: comes on by itself on a sideways phone, fits its controls on screen, follows the music while playing,
and can be entered and left with the buttons when upright."""
import pathlib, sys
from playwright.sync_api import sync_playwright
URL = (pathlib.Path(__file__).resolve().parent.parent / "dist/preview/index.html").as_uri()
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    for vw in [(844, 390), (667, 375), (390, 844), (375, 667)]:
        pg = b.new_page(viewport={"width": vw[0], "height": vw[1]}, has_touch=True)
        pg.on("pageerror", lambda e: errors.append("page error: %s" % e))
        pg.goto(URL); pg.click(".tabs button[data-tab=tunes]"); pg.wait_for_timeout(300)
        side = vw[0] > vw[1]
        on = pg.evaluate("document.documentElement.classList.contains('music-view')")
        if on != side: errors.append("%s: music view %s by itself" % (vw, "came on" if on else "did not come on"))
        if not side: pg.click("#pg-focus"); pg.wait_for_timeout(300)
        box = pg.evaluate("(()=>{const r=document.querySelector('#pg-score').getBoundingClientRect();return [r.width,r.height]})()")
        share = box[0] * box[1] / (vw[0] * vw[1])
        btns = pg.evaluate("[...document.querySelectorAll('#pg-bar > button')].filter(b=>b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return r.left>=-1 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 && r.width>=40 && r.height>=40})")
        if not all(btns) or len(btns) != 6: errors.append("%s: controls off screen or too small" % (vw,))
        if share < 0.75: errors.append("%s: music gets only %.0f%% of the screen" % (vw, share * 100))
        for _ in range(12): pg.click("#pg-tempo-up")
        # start scrolled to the far end, so the score has to bring the opening notes back into view
        pg.evaluate("(()=>{const s=document.querySelector('#pg-score');s.scrollTop=s.scrollHeight;return null})()")
        start = pg.evaluate("document.querySelector('#pg-score').scrollTop")
        pg.click("#pg-play")
        seen = []; maxscroll = 0
        for _ in range(28):   # ~14 s: is the note being played always on screen?
            pg.wait_for_timeout(500)
            maxscroll = max(maxscroll, pg.evaluate("document.querySelector('#pg-score').scrollTop"))
            seen.append(pg.evaluate("(()=>{const g=document.querySelector('#pg-score .pg-ev.on');if(!g)return null;const r=g.getBoundingClientRect(),b=document.querySelector('#pg-score').getBoundingClientRect();return r.top>=b.top-2&&r.bottom<=b.bottom+2})()"))
        lit = [v for v in seen if v is not None]
        # a moment off screen while the smooth scroll catches up (e.g. jumping back for a repeat) is fine
        moved = pg.evaluate("document.querySelector('#pg-score').scrollTop") != start or maxscroll != start
        followed = len(lit) > 10 and lit.count(False) <= 2 and (moved or start == 0)
        pg.click("#pg-play")
        if not followed: errors.append("%s: score did not follow the music" % (vw,))
        pg.click("#pg-exit"); pg.wait_for_timeout(200)
        if pg.evaluate("document.documentElement.classList.contains('music-view')"): errors.append("%s: Exit did not leave music view" % (vw,))
        pg.click(".tabs button[data-tab=scales]")
        if pg.evaluate("document.documentElement.classList.contains('music-view')"): errors.append("%s: music view stayed on another tab" % (vw,))
        print(vw, "music gets %.0f%% of the screen" % (share * 100), "| follows while playing:", followed)
        pg.close()
    b.close()
print("errors:", errors or "none")
sys.exit(1 if errors else 0)
