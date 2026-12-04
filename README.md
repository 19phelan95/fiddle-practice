# Fiddle Practice

An offline practice tool for a learner of Irish traditional fiddle. One web page, no accounts, no network once installed.

- **Scales**: 21 keys and modes (session keys first), scale / arpeggio / thirds, first-position fingerboard chart, treble stave with key signature, note names, finger numbers or scale steps.
- **Play along**: long notes, reel, hornpipe and jig rhythms with bowing patterns, count-in, drone on the home note.
- **Metronome**: eight tune types, tap tempo, soft in-between clicks.
- **Tuner**: microphone tuner for the open strings or any note, plus reference tones.
- **Ear**: hear the home note and a mystery note, tap it on the fingerboard.
- **Practice**: timer, daily routine, streak, four-week history. Stored on the device only.

## Where it lives

The repo is set up for GitHub Pages serving the `docs/` folder on `main`, so the app is at `https://<your-username>.github.io/fiddle-practice/`.

## Put it on an iPad or iPhone

iOS only runs it offline (and only allows the microphone) when it has been opened from an `https` address once.

1. Open the address above in Safari.
2. Share, then **Add to Home Screen**.
3. Open it from the Home Screen once while still online. After that it opens with no internet.
4. The first time the Tuner is used, allow the microphone.

To update it: change `src/`, run `python3 tools/build.py`, commit and push. The installed app picks up the new version the next time it is opened online, and shows it on the launch after that.

## Change it

```
python3 tools/build.py        # src/ -> docs/ (the site) and dist/preview (single file, no service worker)
python3 tools/icons.py        # re-render the icons from src/icon.svg
node tests/theory.test.js     # scale spellings, key signatures, fingerings, bowing, pitch detection
python3 tools/audiocheck.py   # click spacing, note pitches and swing timing on the audio clock
python3 tools/smoke.py        # every control, every key/pattern/range, in headless Chromium
python3 tools/layoutcheck.py  # same-size fingerboard box, no scrolling, even buttons, at several phone sizes
python3 tools/updatecheck.py <older docs folder>   # an installed copy picks up a new version
python3 tools/offlinecheck.py # installs the service worker, cuts the network, reopens
```

The browser checks need `pip install playwright` and a Chromium for it. `tools/extract_glyphs.py` regenerates `src/glyphs.js` from a copy of the Bravura font.

Where things live: `src/theory.js` (keys, spelling, fingering, the tune list per key), `src/transport.js` (rhythms, bowings, tune types, the clock), `src/audio.js` (all sound is synthesised), `src/pitch.js` (tuner), `src/*-ui.js` (one per screen), `src/styles.css`.

## Credits

The clef, sharp, flat and bow-mark shapes come from the Bravura music font, copyright Steinberg Media Technologies GmbH, used under the SIL Open Font License 1.1 (see `LICENSE-Bravura-OFL.txt`).
