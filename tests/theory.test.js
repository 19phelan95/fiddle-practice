'use strict';
/* Run with: node tests/theory.test.js */
const assert = require('assert');
const path = require('path');
const T = require(path.join(__dirname, '..', 'src', 'theory.js'));
const { buildExercise, RHYTHMS } = require(path.join(__dirname, '..', 'src', 'transport.js'));
const { detectPitch } = require(path.join(__dirname, '..', 'src', 'pitch.js'));

const names = (key) => key.degrees.map(T.noteName).join(' ');
const k = (l, a, m) => T.makeKey(l, a, m);

// Scale spellings
const expectScales = {
  'D major': 'D E F♯ G A B C♯', 'G major': 'G A B C D E F♯', 'A major': 'A B C♯ D E F♯ G♯',
  'E dorian': 'E F♯ G A B C♯ D', 'A dorian': 'A B C D E F♯ G', 'E minor': 'E F♯ G A B C D', 'B minor': 'B C♯ D E F♯ G A',
  'A mixolydian': 'A B C♯ D E F♯ G', 'D mixolydian': 'D E F♯ G A B C',
  'C major': 'C D E F G A B', 'A minor': 'A B C D E F G', 'D dorian': 'D E F G A B C', 'G mixolydian': 'G A B C D E F',
  'B dorian': 'B C♯ D E F♯ G♯ A', 'F♯ minor': 'F♯ G♯ A B C♯ D E', 'E major': 'E F♯ G♯ A B C♯ D♯',
  'F major': 'F G A B♭ C D E', 'D minor': 'D E F G A B♭ C', 'G dorian': 'G A B♭ C D E F', 'G minor': 'G A B♭ C D E♭ F', 'B♭ major': 'B♭ C D E♭ F G A',
};
assert.strictEqual(T.ALL_KEYS.length, Object.keys(expectScales).length);
T.ALL_KEYS.forEach((key) => assert.strictEqual(names(key), expectScales[key.name], key.name));

// Key signatures and parent majors
const sig = (key) => T.signatureText(key);
assert.strictEqual(sig(k('D', 0, 'major')), '2 sharps: F♯ C♯');
assert.strictEqual(sig(k('E', 0, 'dorian')), '2 sharps: F♯ C♯');
assert.strictEqual(sig(k('A', 0, 'dorian')), '1 sharp: F♯');
assert.strictEqual(sig(k('A', 0, 'major')), '3 sharps: F♯ C♯ G♯');
assert.strictEqual(sig(k('E', 0, 'major')), '4 sharps: F♯ C♯ G♯ D♯');
assert.strictEqual(sig(k('G', 0, 'minor')), '2 flats: B♭ E♭');
assert.strictEqual(sig(k('C', 0, 'major')), 'No sharps or flats');
assert.strictEqual(k('E', 0, 'dorian').parentName, 'D major');
assert.strictEqual(k('A', 0, 'mixolydian').parentName, 'D major');
assert.strictEqual(k('B', 0, 'minor').parentName, 'D major');
assert.strictEqual(k('A', 0, 'dorian').parentName, 'G major');
assert.strictEqual(k('G', 0, 'dorian').parentName, 'F major');
assert.strictEqual(k('G', 0, 'minor').parentName, 'B♭ major');
assert.strictEqual(k('F', 1, 'minor').parentName, 'A major');

// Staff positions and octaves
const D = k('D', 0, 'major');
const at = (key, midi) => T.noteFromMidi(key, midi);
assert.strictEqual(at(D, 55).staffStep, -5);            // G3: below two ledger lines
assert.strictEqual(at(D, 62).name + at(D, 62).octave, 'D4');
assert.strictEqual(at(D, 64).staffStep, 0);             // E4: bottom line
assert.strictEqual(at(D, 66).name, 'F♯');
assert.strictEqual(at(D, 83).staffStep, 11);            // B5
assert.strictEqual(at(D, 65), null);                    // F natural is not in D major

// Fingering in first position
const pos = (key, midi) => T.positionsFor(at(key, midi));
const say = (key, midi) => T.fingerText(pos(key, midi)[0]);
assert.strictEqual(say(D, 62), 'open D string');
assert.strictEqual(pos(D, 62).length, 2);               // also 4th finger on G
assert.strictEqual(T.fingerText(pos(D, 62)[1]), '4th finger on the G string');
assert.strictEqual(say(D, 66), '2nd finger (high) on the D string');
assert.strictEqual(say(D, 61), '3rd finger (high) on the G string');   // C sharp on G
assert.strictEqual(say(D, 67), '3rd finger on the D string');
assert.strictEqual(say(D, 73), '2nd finger (high) on the A string');   // C sharp on A
assert.strictEqual(say(D, 79), '2nd finger (low) on the E string');    // G on E
assert.strictEqual(say(D, 83), '4th finger on the E string');
const G = k('G', 0, 'major');
assert.strictEqual(say(G, 72), '2nd finger (low) on the A string');    // C natural
const F = k('F', 0, 'major');
assert.strictEqual(say(F, 70), '1st finger (low) on the A string');    // B flat
assert.strictEqual(say(F, 77), '1st finger (low) on the E string');    // F natural
const Gm = k('G', 0, 'minor');
assert.strictEqual(say(Gm, 75), '4th finger (low) on the A string');   // E flat on A
const A = k('A', 0, 'major');
assert.strictEqual(say(A, 68), '3rd finger (high) on the D string');   // G sharp on D

// Sequences
const seqNames = (s) => s.map((n) => n.name).join(' ');
assert.strictEqual(seqNames(T.buildSequence(D, 'scale', 'oct1')), 'D E F♯ G A B C♯ D C♯ B A G F♯ E D');
assert.strictEqual(seqNames(T.buildSequence(D, 'arpeggio', 'oct1', 0)), 'D F♯ A D A F♯ D');
assert.strictEqual(seqNames(T.buildSequence(D, 'thirds', 'oct1')), 'D F♯ E G F♯ A G B A C♯ B D D B C♯ A B G A F♯ G E F♯ D');
const full = T.buildSequence(D, 'scale', 'full');
assert.strictEqual(full[0].midi, 62);
assert.strictEqual(Math.max(...full.map((n) => n.midi)), 83);
assert.strictEqual(Math.min(...full.map((n) => n.midi)), 55);
assert.strictEqual(full[full.length - 1].midi, 62);
const g2 = T.buildSequence(G, 'scale', 'two');
assert.strictEqual(g2[0].midi, 55);
assert.strictEqual(Math.max(...g2.map((n) => n.midi)), 79);
assert.strictEqual(g2.length, 29);
assert.deepStrictEqual(T.rangeOptions(55).filter((o) => o.ok).map((o) => o.id), ['oct1', 'oct2', 'two', 'full']);
assert.deepStrictEqual(T.rangeOptions(62).filter((o) => o.ok).map((o) => o.id), ['oct1', 'full']);
assert.strictEqual(T.rangeOptions(62).length, 4);
// every sequence in every key stays inside first position and moves by sensible steps
T.ALL_KEYS.forEach((key) => {
  ['scale', 'arpeggio', 'thirds'].forEach((p) => ['oct1', 'oct2', 'two', 'full'].forEach((r) => {
    key.mode.chordDegrees.forEach((cd) => {
      const s = T.buildSequence(key, p, r, cd);
      assert.ok(s.length >= 5, key.name + ' ' + p + ' ' + r);
      s.forEach((n) => assert.ok(n.midi >= 55 && n.midi <= 83));
      for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i].midi - s[i - 1].midi) <= 9, key.name + ' ' + p + ' ' + r + ' leap');
    });
  }));
});

// Chords
const ch = (key, d) => T.chordInfo(key, d);
assert.strictEqual(D.mode.chordDegrees.map((d) => ch(D, d).name).join(' '), 'D G A Bm');
const Ed = k('E', 0, 'dorian');
assert.strictEqual(Ed.mode.chordDegrees.map((d) => ch(Ed, d).name).join(' '), 'Em D A G');
const Am = k('A', 0, 'mixolydian');
assert.strictEqual(Am.mode.chordDegrees.map((d) => ch(Am, d).name).join(' '), 'A G D Em');
const Bm = k('B', 0, 'minor');
assert.strictEqual(Bm.mode.chordDegrees.map((d) => ch(Bm, d).name).join(' '), 'Bm A G D');
assert.strictEqual(ch(D, 0).spelled, 'D F♯ A');

// Finger pattern summary
const fpG = T.fingerPattern(G);
assert.strictEqual(fpG.short, '2nd finger high on G D, low on A E');
assert.strictEqual(T.fingerPattern(k('A', 0, 'major')).short, '2nd finger high on every string');
assert.ok(fpG.tips[0].includes('high on the G and D strings') && fpG.tips[0].includes('low on the A and E strings'), fpG.tips[0]);
assert.ok(T.fingerPattern(D).tips.some((t) => t.includes('3rd finger high') && t.includes('C♯')), T.fingerPattern(D).tips.join(' | '));

// Exercise timing and bowing
const exReel = buildExercise(T.buildSequence(D, 'scale', 'oct1'), 'reel', 'slur2');
assert.strictEqual(exReel.totalBeats, 8);
assert.strictEqual(exReel.notes[1].beat, 0.5);
assert.strictEqual(exReel.strokes.length, 8);
assert.ok(exReel.strokes[0].down && !exReel.strokes[1].down);
const exJig = buildExercise(T.buildSequence(D, 'scale', 'oct1'), 'jig', 'two1');
assert.strictEqual(exJig.totalBeats, 6);
assert.deepStrictEqual(exJig.strokes.slice(0, 2).map((s) => [s.from, s.to]), [[0, 1], [2, 2]]);
const exHp = buildExercise(T.buildSequence(D, 'scale', 'oct1'), 'hornpipe', 'across');
assert.deepStrictEqual(exHp.strokes.slice(0, 3).map((s) => [s.from, s.to]), [[0, 0], [1, 2], [3, 4]]);
assert.ok(Math.abs(exHp.notes[1].beat - 2 / 3) < 1e-9);
Object.keys(RHYTHMS).forEach((r) => RHYTHMS[r].bowings.forEach((b) => {
  const ex = buildExercise(T.buildSequence(G, 'scale', 'two'), r, b.id);
  assert.strictEqual(ex.totalBeats % RHYTHMS[r].beats, 0);
  assert.strictEqual(ex.strokes[ex.strokes.length - 1].to, ex.notes.length - 1);
}));

// Pitch detection on fiddle-like tones (sawtooth with a little noise), all four strings and a high B
function synth(freq, sr, n) {
  const out = new Float32Array(n);
  let seed = 7;
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let h = 1; h <= 12 && h * freq < sr / 2; h++) v += Math.sin(2 * Math.PI * h * freq * i / sr + h) / h;
    seed = (seed * 16807) % 2147483647;
    out[i] = 0.25 * v + 0.01 * (seed / 2147483647 - 0.5);
  }
  return out;
}
[44100, 48000].forEach((sr) => {
  [196, 293.66, 440, 446.2, 659.25, 987.77, 207.65, 1318.5].forEach((f) => {
    const r = detectPitch(synth(f, sr, 4096), sr);
    assert.ok(r, 'no pitch for ' + f);
    const cents = 1200 * Math.log2(r.freq / f);
    assert.ok(Math.abs(cents) < 3, f + ' Hz at ' + sr + ': off by ' + cents.toFixed(2) + ' cents');
    assert.ok(r.clarity > 0.8);
  });
});
assert.strictEqual(detectPitch(new Float32Array(4096), 48000), null);

console.log('all checks passed:', T.ALL_KEYS.length, 'keys');
