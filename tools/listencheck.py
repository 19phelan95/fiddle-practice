"""Listen-to-me, looping and back-up, checked with a simulated fiddler instead of a real microphone.

The stand-in microphone is an oscillator that follows the lit note on the fingerboard, playing F sharp 35 cents flat
and C sharp 30 cents sharp and every other note in tune. The app should judge exactly that.

Usage: python3 listencheck.py
"""
import json, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
url = (ROOT / "dist" / "preview" / "index.html").as_uri()
shots = ROOT / "shots"
errors = []
FAKE_MIC = """
(() => {
  const DETUNE = { 66: -35, 78: -35, 61: 30, 73: 30 };
  navigator.mediaDevices.getUserMedia = async () => {
    const ac = new AudioContext();
    const osc = ac.createOscillator(); osc.type = 'sawtooth';
    const g = ac.createGain(); g.gain.value = 0;
    const dest = ac.createMediaStreamDestination();
    osc.connect(g); g.connect(dest); osc.start();
    const follow = () => {
      const on = document.querySelector('#fb .mk.on');
      if (!on) { g.gain.setTargetAtTime(0, ac.currentTime, 0.01); return; }
      const m = +on.getAttribute('data-midi');
      osc.frequency.setValueAtTime(440 * Math.pow(2, (m - 69) / 12) * Math.pow(2, (DETUNE[m] || 0) / 1200), ac.currentTime);
      g.gain.setTargetAtTime(0.3, ac.currentTime, 0.01);
    };
    new MutationObserver(follow).observe(document.querySelector('#fb'), { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
    window.__fakeMic = true;
    return dest.stream;
  };
})();
"""

with sync_playwright() as p:
    b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 763}, device_scale_factor=2, has_touch=True, accept_downloads=True)
    pg = ctx.new_page()
    pg.add_init_script(FAKE_MIC)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(url)
    # --- Scales: D major scale, long notes, listening
    pg.click("#play-opts")
    pg.locator("label[for=sw-listen]").click()
    pg.locator("label[for=sw-loop]").click()     # one pass only
    pg.click("#play-opts")
    for _ in range(10): pg.click("#tempo-up")    # 92 a minute
    pg.click("#play-btn")
    pg.wait_for_timeout(1500)
    pg.screenshot(path=str(shots / "listen-1-playing.png"))
    pg.wait_for_function("document.querySelector('#play-text').textContent === 'Play'", timeout=30000)
    summary = pg.inner_text("#tapline")
    print("scales summary:", summary)
    pg.screenshot(path=str(shots / "listen-2-done.png"))
    if "13 of 15" in summary or "11 of 15" in summary:
        pass
    if "11 of 15 in tune" not in summary or "F♯" not in summary or "C♯" not in summary or "flat" not in summary or "sharp" not in summary:
        errors.append("scales: expected 11 of 15 in tune with F♯ flat and C♯ sharp, got: " + summary)
    marks = pg.evaluate("[...document.querySelectorAll('#staff .st-note')].map(g => g.classList.contains('good') ? 'g' : g.classList.contains('sharp') ? 's' : g.classList.contains('flat') ? 'f' : g.classList.contains('bad') ? 'x' : '-').join('')")
    print("stave marks:", marks)
    if marks != "ggfggggsgsggggfgg"[:15] and marks != "ggfgggsgsgggfgg":
        errors.append("scales: unexpected stave marks " + marks)
    # --- Tunes: loop bar 2 of the rhythm study
    pg.click(".tabs button[data-tab=tunes]"); pg.wait_for_timeout(200)
    # a short two-bar study of its own, so the run-through below finishes quickly
    pg.click("#pg-view"); pg.click("#pg-add")
    pg.fill("#imp-abc", 'X:1\nT:PulseGrid Rhythm Study\nR:reel\nM:4/4\nL:1/16\nK:D\n| "D"DEFG A2F2 "G"GABA F2E2 | "D"D2F2 GFED "A7"E2G2 "D"D4 ||')
    pg.click("#imp-save"); pg.wait_for_timeout(200)
    ids_bar2 = pg.evaluate("(() => { const t = document.querySelectorAll('#pg-score .pg-ev'); return [...t].map(g => g.getAttribute('data-id')); })()")
    pg.click("#pg-loopbtn")
    print("loop prompt:", pg.inner_text("#pg-now"))
    pg.locator("#pg-score .pg-ev").nth(14).click(force=True)
    pg.locator("#pg-score .pg-ev").nth(16).click(force=True)
    print("loop set:", pg.inner_text("#pg-now"))
    pg.screenshot(path=str(shots / "listen-3-loop.png"))
    lit = set()
    pg.click("#pg-play")
    for _ in range(40):
        pg.wait_for_timeout(150)
        lit.update(pg.evaluate("[...document.querySelectorAll('#pg-score .pg-ev.on')].map(g => g.getAttribute('data-id'))"))
    pg.click("#pg-play")
    bar2 = set(ids_bar2[12:])
    print("lit while looping:", sorted(lit, key=lambda s: int(s[1:])))
    if not lit or not lit <= bar2: errors.append("loop played notes outside bar 2: " + str(sorted(lit - bar2)))
    pg.click("#pg-loopbtn")
    print("after clearing:", pg.inner_text("#pg-now"))
    # --- Tunes listening wiring (the stand-in only follows the Scales fingerboard, so nothing is heard here)
    pg.click("#pg-view"); pg.locator("label[for=pg-listen]").click(); pg.locator("label[for=pg-loop]").click(); pg.click("#sheet-pgview [data-close]")
    pg.click("#pg-play")
    pg.wait_for_function("document.querySelector('#pg-play-text').textContent === 'Play'", timeout=30000)
    print("tunes summary:", pg.inner_text("#pg-now"))
    if "Nothing was heard" not in pg.inner_text("#pg-now"): errors.append("tunes: listening summary missing")
    # --- Back-up and restore
    pg.click(".tabs button[data-tab=log]")
    pg.click("#log-plus")
    pg.click("#btn-menu")
    with pg.expect_download() as dl:
        pg.click("#bk-save")
    path = dl.value.path()
    data = json.loads(pathlib.Path(path).read_text())
    print("backup:", dl.value.suggested_filename, "| tunes:", len(data["data"]["tunes"]), "| has key:", "claudeKey" in data["data"]["settings"])
    pg.click("#menu-sound"); pg.click("#reset-btn"); pg.click("#reset-yes")
    pg.click(".tabs button[data-tab=log]")
    before = pg.inner_text("#log-timer")
    pg.click("#btn-menu")
    pg.set_input_files("#bk-file", path)
    pg.wait_for_selector("#bk-confirm:not([hidden])")
    print("restore says:", pg.inner_text("#bk-status"))
    pg.click("#bk-yes"); pg.wait_for_timeout(1200)
    pg.click(".tabs button[data-tab=log]")
    print("timer before / after restore:", before, "/", pg.inner_text("#log-timer"))
    if pg.inner_text("#log-timer") == before: errors.append("restore did not bring the practice time back")
    pg.click("#btn-menu")
    pg.set_input_files("#bk-file", {"name": "x.json", "mimeType": "application/json", "buffer": b'{"hello":1}'})
    pg.wait_for_timeout(300)
    print("bad file says:", pg.inner_text("#bk-status"))
    pg.screenshot(path=str(shots / "listen-4-backup.png"))
    b.close()
print("errors:", errors or "none")
