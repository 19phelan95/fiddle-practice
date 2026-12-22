"""Build Fiddle Practice from src/ into two outputs.

docs/           index.html + sw.js + manifest + icons: the site GitHub Pages serves. Add to Home Screen from there.
dist/preview/   index.html only, with no service worker or manifest links: for previewing in a sandboxed viewer.

Usage: python3 build.py   (run from anywhere)
"""
import hashlib
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
DIST = ROOT / "dist"

JS_ORDER = [
    "glyphs.js", "rat.js", "theory.js", "audio.js", "transport.js", "fingerboard.js", "staff.js", "store.js", "pitch.js", "listen.js",
    "scales-ui.js", "metronome-ui.js", "tuner-ui.js", "ear-ui.js", "log-ui.js", "abc.js", "pulsegrid.js", "reader.js", "tunes-oneill.js", "tunes-ui.js", "app.js",
]

PWA_HEAD = """<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Fiddle">
<meta name="theme-color" content="#eef1ea" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1512" media="(prefers-color-scheme: dark)">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" type="image/png" href="icon-192.png">"""

SW_REGISTER = """if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // A newer version has just been installed. Show it now, unless he is in the middle of something.
    if (!hadController || reloaded || Transport.st.running || LogUI.running || TunerUI.listening) return;
    reloaded = true;
    Store.flush();
    location.reload();
  });
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}"""

MANIFEST = {
    "name": "Fiddle Practice",
    "short_name": "Fiddle",
    "description": "Scales, arpeggios, fingerings, metronome, tuner and ear training for the fiddle. Works offline.",
    "start_url": "./",
    "scope": "./",
    "display": "standalone",
    "orientation": "any",
    "background_color": "#eef1ea",
    "theme_color": "#1c6b50",
    "icons": [
        {"src": "icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
        {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
        {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
    ],
}


SRC_HASH = hashlib.sha256(b''.join(p.read_bytes() for p in sorted(SRC.rglob('*')) if p.is_file())).hexdigest()[:7]
import datetime
VERSION = datetime.date.today().strftime('%Y.%m.%d') + '-' + SRC_HASH


def assemble(pwa):
    html = (SRC / "template.html").read_text()
    css = (SRC / "styles.css").read_text()
    import base64
    for w in ("400", "700"):   # Atkinson Hyperlegible (SIL OFL), built in so it works offline
        data = base64.b64encode((SRC / "fonts" / ("atkinson-hyperlegible-latin-%s-normal.woff2" % w)).read_bytes()).decode()
        css = css.replace("__FONT_%s__" % w, "data:font/woff2;base64," + data)
    js = "\n".join((SRC / name).read_text() for name in JS_ORDER)
    js = js.replace("/*__SW__*/", SW_REGISTER if pwa else "")
    js = "(function () {\n" + js + "\n})();"
    assert "</script" not in js.lower()
    html = html.replace("<!--__PWA_HEAD__-->", PWA_HEAD if pwa else "")
    html = html.replace("/*__CSS__*/", css)
    html = html.replace("/*__JS__*/", js)
    return html.replace("__BUILD__", VERSION)


def main():
    pwa_dir = ROOT / "docs"
    prev_dir = DIST / "preview"
    pwa_dir.mkdir(parents=True, exist_ok=True)
    prev_dir.mkdir(parents=True, exist_ok=True)

    page = assemble(True)
    (pwa_dir / "index.html").write_text(page)
    (prev_dir / "index.html").write_text(assemble(False))
    (pwa_dir / "manifest.webmanifest").write_text(json.dumps(MANIFEST, indent=2))
    (pwa_dir / ".nojekyll").write_text("")

    version = hashlib.sha256(page.encode()).hexdigest()[:10]
    sw = (SRC / "sw.js").read_text().replace("__VERSION__", version)
    (pwa_dir / "sw.js").write_text(sw)
    print("built", version, len(page), "bytes")


if __name__ == "__main__":
    main()
