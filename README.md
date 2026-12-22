# Fiddle Practice

An offline practice tool for a learner of Irish traditional fiddle. One web page, no accounts, no network once installed.

- **Scales**: 21 keys and modes (session keys first), scale / arpeggio / thirds, first-position fingerboard chart, treble stave with key signature, note names, finger numbers or scale steps.
- **Play along**: long notes, reel, hornpipe and jig rhythms with bowing patterns, count-in, drone on the home note.
- **Metronome**: eight tune types, tap tempo, soft in-between clicks.
- **Tuner**: microphone tuner for the open strings or any note, plus reference tones.
- **Ear**: hear the home note and a mystery note, tap it on the fingerboard.
- **Practice**: timer, daily routine, streak, four-week history. Stored on the device only.
- **Tunes**: a PulseGrid view of a tune: horizontal position is musical time (x = T + S × onset, exact fractions), with grid, counts, main pulse, note names and chords as toggles that never move a note. Tunes come in as ABC (pasted) or from a photo that Claude reads into ABC (needs the internet and an Anthropic API key entered on the device). Play-along names the fingering of each note. The loop button plays just the bars you tap.
- **Listen to me** (Scales and Tunes): the app clicks but stays quiet, the microphone judges the middle of each note, and marks it in tune (within 20 cents), sharp or flat, with a summary of the notes that drift.
- **Back-up**: Practice tab, saves tunes, log, routine and settings to a file (the Claude key is left out) and restores from one.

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
node tests/pulsegrid.test.js  # ABC import, exact onsets, the spec's fixtures, layout invariance, repeats
python3 tools/listencheck.py  # Listen to me with a simulated fiddler (F♯ flat, C♯ sharp), bar looping, back-up and restore
python3 tools/tunescheck.py   # Tunes tab: toggles never move notes, play-along, paste, photo reading with a stand-in for Claude
python3 tools/audiocheck.py   # click spacing, note pitches and swing timing on the audio clock
python3 tools/smoke.py        # every control, every key/pattern/range, in headless Chromium
python3 tools/layoutcheck.py  # same-size fingerboard box, no scrolling, even buttons, at several phone sizes
python3 tools/updatecheck.py <older docs folder>   # an installed copy picks up a new version
python3 tools/offlinecheck.py # installs the service worker, cuts the network, reopens
```

The browser checks need `pip install playwright` and a Chromium for it. `tools/extract_glyphs.py` regenerates `src/glyphs.js` from a copy of the Bravura font.

Where things live: `src/theory.js` (keys, spelling, fingering, the tune list per key), `src/transport.js` (rhythms, bowings, tune types, the clock), `src/audio.js` (all sound is synthesised), `src/pitch.js` (tuner), `src/*-ui.js` (one per screen), `src/styles.css`.

## Credits

The clef, sharp, flat and bow-mark shapes come from the Bravura music font, copyright Steinberg Media Technologies GmbH, used under the SIL Open Font License 1.1 (see `LICENSE-Bravura-OFL.txt`). Text is set in Atkinson Hyperlegible, copyright Braille Institute of America, also SIL Open Font License 1.1 (see `LICENSE-AtkinsonHyperlegible-OFL.txt`); the two font files are in `src/fonts/` and get built into the page so it works offline.

## Built-in tunes

`src/tunes-oneill.js` holds 30 session tunes from Captain Francis O'Neill's *The Dance Music of Ireland* (Chicago, 1907), which is in the public domain. The ABC transcriptions are Frank Nordberg's (Musica Viva), from John Chambers' O'Neill's collection. Only the headers were tidied, plus one bar line missing in the book (The woman of the house). These are O'Neill's 1907 settings; some differ from how the tunes are played in sessions today.
