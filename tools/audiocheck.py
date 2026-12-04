"""Check what the app actually schedules on the audio clock: click spacing, note pitches, note timing, slurs.

Usage: python3 audiocheck.py
"""
import math
import pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
url = (ROOT / "dist" / "preview" / "index.html").as_uri()

SPY = """
window.__log = [];
(() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  const orig = AC.prototype.createOscillator;
  AC.prototype.createOscillator = function () {
    const o = orig.call(this);
    const rec = { type: null, start: null, stop: null, freqs: [] };
    const f = o.frequency;
    const sv = f.setValueAtTime.bind(f);
    f.setValueAtTime = (v, t) => { rec.freqs.push([v, t]); return sv(v, t); };
    const st = o.start.bind(o), sp = o.stop.bind(o);
    o.start = (t) => { rec.type = o.type; rec.start = t; rec.value = f.value; window.__log.push(rec); return st(t); };
    o.stop = (t) => { rec.stop = t; return sp(t); };
    return o;
  };
  window.__ctxState = () => null;
})();
"""


def midi_freq(m):
    return 440 * 2 ** ((m - 69) / 12)


def close(a, b, tol):
    return abs(a - b) <= tol


def run_case(page, rhythm, bowing, bpm_clicks, wait_ms):
    page.goto(url)
    page.wait_for_timeout(200)
    page.click("#chips-rhythm button[data-id=%s]" % rhythm)
    page.click("#chips-bowing button[data-id=%s]" % bowing)
    for _ in range(bpm_clicks):
        page.click("#tempo-up")
    bpm = int(page.inner_text("#tempo-val"))
    page.evaluate("window.__log.length = 0")
    page.click("#play-btn")
    page.wait_for_timeout(wait_ms)
    log = page.evaluate("window.__log")
    page.click("#play-btn")
    return bpm, log


with sync_playwright() as p:
    browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    page = browser.new_page(viewport={"width": 820, "height": 1180})
    page.add_init_script(SPY)
    problems = []

    # Case 1: jig, slur two then one, D major one octave
    bpm, log = run_case(page, "jig", "two1", 14, 7000)
    spb = 60 / bpm
    clicks = sorted(r["start"] for r in log if r["type"] == "triangle")
    strokes = sorted((r for r in log if r["type"] == "sawtooth"), key=lambda r: r["start"])
    gaps = [b - a for a, b in zip(clicks, clicks[1:])]
    print("jig: bpm", bpm, "clicks", len(clicks), "strokes", len(strokes))
    print("  click gaps min/max: %.4f / %.4f (want %.4f)" % (min(gaps), max(gaps), spb))
    if not all(close(g, spb, 0.0005) for g in gaps):
        problems.append("jig click spacing drifts")
    notes = [fv for s in strokes for fv in s["freqs"]]
    want = [62, 64, 66, 67, 69, 71, 73, 74, 73, 71, 69, 67, 66, 64, 62]
    got = notes[: len(want)]
    t0 = clicks[2]  # after a two-click count-in
    for i, (m, (f, t)) in enumerate(zip(want, got)):
        if not close(f, midi_freq(m), 0.01):
            problems.append("jig note %d pitch %.2f, want %.2f" % (i, f, midi_freq(m)))
        if i < 14 and not close(t, t0 + i * spb / 3, 0.002):
            problems.append("jig note %d at %.4f, want %.4f" % (i, t, t0 + i * spb / 3))
    sizes = [len(s["freqs"]) for s in strokes[:6]]
    print("  first stroke sizes:", sizes, "(want 2,1,2,1,2,1)")
    if sizes != [2, 1, 2, 1, 2, 1]:
        problems.append("jig bowing groups wrong: %s" % sizes)

    # Case 2: hornpipe swing, single bows
    bpm, log = run_case(page, "hornpipe", "single", 4, 5000)
    spb = 60 / bpm
    clicks = sorted(r["start"] for r in log if r["type"] == "triangle")
    strokes = sorted((r for r in log if r["type"] == "sawtooth"), key=lambda r: r["start"])
    t0 = clicks[4]  # four-click count-in
    times = [s["freqs"][0][1] for s in strokes[:6]]
    wanted = [t0, t0 + spb * 2 / 3, t0 + spb, t0 + spb * 5 / 3, t0 + 2 * spb, t0 + spb * 8 / 3]
    print("hornpipe: bpm", bpm, "note times", ["%.3f" % (t - t0) for t in times], "want", ["%.3f" % (t - t0) for t in wanted])
    if not all(close(a, b, 0.002) for a, b in zip(times, wanted)):
        problems.append("hornpipe swing timing wrong")

    # Case 3: plain metronome in jig time with in-between clicks
    page.goto(url)
    page.click(".tabs button[data-tab=metronome]")
    page.click("#m-types button[data-id=jig]")
    page.evaluate("window.__log.length = 0")
    page.click("#m-start")
    page.wait_for_timeout(4000)
    log = page.evaluate("window.__log")
    bpm = int(page.inner_text("#m-bpm"))
    spb = 60 / bpm
    main = sorted(r["start"] for r in log if r["value"] > 1000)
    subs = sorted(r["start"] for r in log if r["value"] < 1000)
    accents = sorted(r["start"] for r in log if r["value"] > 1500)
    gm = [b - a for a, b in zip(main, main[1:])]
    print("metronome: bpm", bpm, "beats", len(main), "accents", len(accents), "subs", len(subs),
          "beat gap %.4f..%.4f want %.4f" % (min(gm), max(gm), spb))
    if not all(close(g, spb, 0.0005) for g in gm):
        problems.append("metronome spacing drifts")
    if not close(subs[0] - main[0], spb / 3, 0.001):
        problems.append("jig subdivision misplaced")
    if abs(len(accents) * 2 - len(main)) > 1:
        problems.append("accent is not every second click in jig time")
    state = page.evaluate("typeof AudioContext")
    browser.close()

print("problems:", problems if problems else "none")
