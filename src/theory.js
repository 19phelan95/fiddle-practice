'use strict';
/* Music theory for a fiddle in first position: keys, modes, note spelling, fingering, patterns. No DOM here. */

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

const MODES = {
  major: {
    id: 'major', name: 'major', steps: [0, 2, 4, 5, 7, 9, 11], parentDegree: 0, chordDegrees: [0, 3, 4, 5],
    blurb: 'The bright, settled scale: do, re, mi. Most polkas, hornpipes and plenty of jigs and reels.',
  },
  mixolydian: {
    id: 'mixolydian', name: 'mixolydian', steps: [0, 2, 4, 5, 7, 9, 10], parentDegree: 4, chordDegrees: [0, 6, 3, 4],
    blurb: 'A major scale with the 7th note lowered. It is the sound of the pipes.',
  },
  dorian: {
    id: 'dorian', name: 'dorian', steps: [0, 2, 3, 5, 7, 9, 10], parentDegree: 1, chordDegrees: [0, 6, 3, 2],
    blurb: 'Sounds minor, but with a bright 6th note. Most “minor” Irish tunes are really dorian.',
  },
  minor: {
    id: 'minor', name: 'minor', steps: [0, 2, 3, 5, 7, 8, 10], parentDegree: 5, chordDegrees: [0, 6, 5, 2],
    blurb: 'The natural minor scale. Darker than dorian because the 6th note is lower.',
  },
};

const STRINGS = [
  { name: 'G', midi: 55, letterIdx: 4 },
  { name: 'D', midi: 62, letterIdx: 1 },
  { name: 'A', midi: 69, letterIdx: 5 },
  { name: 'E', midi: 76, letterIdx: 2 },
];
const LOW_MIDI = 55;   // open G string
const HIGH_MIDI = 83;  // B, 4th finger on the E string

function accText(acc) { return acc === 1 ? '♯' : acc === -1 ? '♭' : acc === 2 ? '𝄪' : acc === -2 ? '𝄫' : ''; }
function noteName(n) { return n.letter + accText(n.acc); }
function spell(letterIdx, pc) {
  let acc = (pc - LETTER_PC[letterIdx] + 12) % 12;
  if (acc > 6) acc -= 12;
  return { letterIdx, letter: LETTERS[letterIdx], acc, pc };
}

function makeKey(tonicLetter, tonicAcc, modeId) {
  const mode = MODES[modeId];
  const li = LETTERS.indexOf(tonicLetter);
  const tpc = (LETTER_PC[li] + tonicAcc + 12) % 12;
  const degrees = mode.steps.map((st, i) => Object.assign(spell((li + i) % 7, (tpc + st) % 12), { degree: i }));
  const byPc = {};
  degrees.forEach((d) => { byPc[d.pc] = d; });
  const pd = mode.parentDegree;
  const parent = spell((li - pd + 7) % 7, (tpc - MODES.major.steps[pd] + 12) % 12);
  const key = {
    id: tonicLetter + (tonicAcc === 1 ? 's' : tonicAcc === -1 ? 'b' : '') + '-' + modeId,
    tonic: degrees[0], mode, degrees, byPc, parent,
    sharps: SHARP_ORDER.filter((L) => degrees.some((d) => d.letter === L && d.acc === 1)),
    flats: FLAT_ORDER.filter((L) => degrees.some((d) => d.letter === L && d.acc === -1)),
  };
  key.name = noteName(key.tonic) + ' ' + mode.name;
  key.parentName = noteName(parent) + ' major';
  return key;
}

function signatureText(key) {
  const n = key.sharps.length || key.flats.length;
  if (!n) return 'No sharps or flats';
  const kind = key.sharps.length ? 'sharp' : 'flat';
  const list = (key.sharps.length ? key.sharps.map((l) => l + '♯') : key.flats.map((l) => l + '♭')).join(' ');
  return n + ' ' + kind + (n > 1 ? 's' : '') + ': ' + list;
}

/* A sounding note in this key, or null if that pitch is not in the scale. */
function noteFromMidi(key, midi) {
  const d = key.byPc[((midi % 12) + 12) % 12];
  if (!d) return null;
  const octave = Math.floor((midi - d.acc) / 12) - 1;
  return {
    midi, letter: d.letter, letterIdx: d.letterIdx, acc: d.acc, degree: d.degree, octave,
    name: d.letter + accText(d.acc),
    staffStep: d.letterIdx + 7 * octave - 30, // diatonic steps above E4, the bottom line of the treble staff
  };
}

/* Any pitch as a note, spelled the way this key would spell it when it can, otherwise with a plain sharp or flat. */
function anyNoteFromMidi(key, midi) {
  const inKey = key ? noteFromMidi(key, midi) : null;
  if (inKey) return Object.assign(inKey, { inKey: true });
  const pc = ((midi % 12) + 12) % 12;
  const useFlats = key && key.flats.length > 0;
  const table = useFlats
    ? [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]]
    : [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [5, 1], [6, 0]];
  const [letterIdx, acc] = table[pc];
  const octave = Math.floor((midi - acc) / 12) - 1;
  return { midi, letter: LETTERS[letterIdx], letterIdx, acc, octave, name: LETTERS[letterIdx] + accText(acc), degree: -1, inKey: false,
    staffStep: letterIdx + 7 * octave - 30 };
}

function allNotes(key) {
  const out = [];
  for (let m = LOW_MIDI; m <= HIGH_MIDI; m++) { const n = noteFromMidi(key, m); if (n) out.push(n); }
  return out;
}

function lowestMidiOfDegree(key, degree) {
  const pc = key.degrees[degree].pc;
  for (let m = LOW_MIDI; m <= HIGH_MIDI; m++) if (m % 12 === pc) return m;
  return LOW_MIDI;
}

/* Where a note sits on the fingerboard. Finger numbers follow first position; offset is semitones above the open string. */
function fingerFor(note, string, offset) {
  let finger = [0, 1, 1, 2, 2, 3, 3, 4][offset];
  let qual = ['', 'low', '', 'low', 'high', '', 'high', ''][offset];
  if (offset === 6 && (note.letterIdx - string.letterIdx + 7) % 7 === 4) { finger = 4; qual = 'low'; }
  return { finger, qual };
}
function positionsFor(note) {
  const out = [];
  STRINGS.forEach((s, si) => {
    const offset = note.midi - s.midi;
    if (offset >= 0 && offset <= 7) out.push(Object.assign({ string: si, offset }, fingerFor(note, s, offset)));
  });
  out.sort((a, b) => a.offset - b.offset);
  out.forEach((p, i) => { p.primary = i === 0; });
  return out;
}
function fingerText(pos) {
  if (pos.offset === 0) return 'open ' + STRINGS[pos.string].name + ' string';
  const ord = ['', '1st', '2nd', '3rd', '4th'][pos.finger];
  return ord + ' finger' + (pos.qual ? ' (' + pos.qual + ')' : '') + ' on the ' + STRINGS[pos.string].name + ' string';
}

function fingerShort(pos) {
  if (pos.offset === 0) return 'open ' + STRINGS[pos.string].name + ' string';
  return ['', '1st', '2nd', '3rd', '4th'][pos.finger] + ' finger' + (pos.qual ? ' (' + pos.qual + ')' : '') + ', ' + STRINGS[pos.string].name + ' string';
}

/* Which range choices fit in first position for a pattern that starts on a given pitch. */
/* Always the same four choices, so the buttons never move; "ok" says whether the choice fits in first position. */
function rangeOptions(rootLow) {
  const two = rootLow + 24 <= HIGH_MIDI;
  return [
    { id: 'oct1', label: two ? 'Low' : 'One', title: two ? 'Lower octave' : 'One octave', ok: true },
    { id: 'oct2', label: 'High', title: 'Upper octave', ok: two },
    { id: 'two', label: 'Both', title: 'Two octaves', ok: two },
    { id: 'full', label: 'All', title: 'Every note in first position', ok: true },
  ];
}
function rangeBounds(rootLow, rangeId) {
  const fitsTwo = rootLow + 24 <= HIGH_MIDI;
  if (rangeId === 'full') return [LOW_MIDI, HIGH_MIDI];
  if (rangeId === 'oct2' && fitsTwo) return [rootLow + 12, rootLow + 24];
  if (rangeId === 'two' && fitsTwo) return [rootLow, rootLow + 24];
  return [rootLow, rootLow + 12];
}

function chordInfo(key, rootDegree) {
  const d = key.degrees;
  const root = d[rootDegree], third = d[(rootDegree + 2) % 7], fifth = d[(rootDegree + 4) % 7];
  const t = (third.pc - root.pc + 12) % 12, f = (fifth.pc - root.pc + 12) % 12;
  const quality = f === 6 ? 'dim' : t === 3 ? 'm' : '';
  return {
    rootDegree, degrees: [rootDegree, (rootDegree + 2) % 7, (rootDegree + 4) % 7],
    name: noteName(root) + quality,
    longName: noteName(root) + (quality === 'm' ? ' minor' : quality === 'dim' ? ' diminished' : ' major'),
    spelled: [root, third, fifth].map(noteName).join(' '),
  };
}

/* Up from the start note to the top of the pool, down to the bottom, and back up to the start note. */
function fullCompass(pool, startMidi) {
  const s = pool.findIndex((n) => n.midi === startMidi);
  const up = pool.slice(s);
  const down = pool.slice(0, pool.length - 1).reverse();
  const back = pool.slice(1, s + 1);
  return up.concat(down, back);
}
function upAndDown(list) { return list.concat(list.slice(0, -1).reverse()); }

/* The notes to play, in order. pattern: 'scale' | 'arpeggio' | 'thirds'. */
function buildSequence(key, pattern, rangeId, chordDegree) {
  const all = allNotes(key);
  if (pattern === 'arpeggio') {
    const chord = chordInfo(key, chordDegree || 0);
    const rootLow = lowestMidiOfDegree(key, chord.rootDegree);
    const tones = all.filter((n) => chord.degrees.includes(n.degree));
    if (rangeId === 'full') return fullCompass(tones, rootLow);
    const [lo, hi] = rangeBounds(rootLow, rangeId);
    return upAndDown(tones.filter((n) => n.midi >= lo && n.midi <= hi));
  }
  const rootLow = lowestMidiOfDegree(key, 0);
  if (pattern === 'thirds') {
    const [lo, hi] = rangeId === 'full' ? [rootLow, HIGH_MIDI] : rangeBounds(rootLow, rangeId);
    const s = all.filter((n) => n.midi >= lo && n.midi <= hi);
    const seq = [];
    for (let i = 0; i + 2 < s.length; i++) seq.push(s[i], s[i + 2]);
    for (let i = s.length - 1; i >= 2; i--) seq.push(s[i], s[i - 2]);
    return seq;
  }
  if (rangeId === 'full') return fullCompass(all, rootLow);
  const [lo, hi] = rangeBounds(rootLow, rangeId);
  return upAndDown(all.filter((n) => n.midi >= lo && n.midi <= hi));
}

/* Plain-language notes on where the fingers sit, string by string. */
function fingerPattern(key) {
  const all = allNotes(key);
  const perString = STRINGS.map((s, si) => {
    const cells = [];
    all.forEach((n) => {
      const off = n.midi - s.midi;
      if (off < 0 || off > 7) return;
      cells.push(Object.assign({ name: n.name, offset: off, degree: n.degree }, fingerFor(n, s, off)));
    });
    return { string: s.name, cells };
  });
  const tips = [];
  const ord = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th' };
  const list = (arr) => (arr.length > 1 ? arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1] : arr[0]);
  const hi2 = [], lo2 = [];
  perString.forEach((ps) => ps.cells.forEach((c) => {
    if (c.finger === 2 && c.qual === 'high') hi2.push(ps.string);
    if (c.finger === 2 && c.qual === 'low') lo2.push(ps.string);
  }));
  if (hi2.length && lo2.length) tips.push('2nd finger: high on the ' + list(hi2) + ' string' + (hi2.length > 1 ? 's' : '') + ', low on the ' + list(lo2) + ' string' + (lo2.length > 1 ? 's' : '') + '.');
  else if (hi2.length) tips.push('2nd finger is high on every string, close to the 3rd finger.');
  else if (lo2.length) tips.push('2nd finger is low on every string, close to the 1st finger.');
  [[1, 'low', 'pulled back towards the nut'], [3, 'high', 'stretched up towards the 4th'], [4, 'low', 'pulled back towards the 3rd']].forEach(([f, q, how]) => {
    const hits = [];
    perString.forEach((ps) => ps.cells.forEach((c) => { if (c.finger === f && c.qual === q) hits.push(c.name + ' on the ' + ps.string + ' string'); }));
    if (hits.length) tips.push(ord[f] + ' finger ' + q + ' (' + how + ') for ' + list(hits) + '.');
  });
  const short = hi2.length && lo2.length ? '2nd finger high on ' + hi2.join(' ') + ', low on ' + lo2.join(' ')
    : hi2.length ? '2nd finger high on every string' : '2nd finger low on every string';
  return { perString, tips, short };
}

/* The keys offered, most useful first for someone learning Irish traditional music. */
const KEY_GROUPS = [
  { title: 'Start here', hint: 'The three big session keys', keys: [['D', 0, 'major'], ['G', 0, 'major'], ['A', 0, 'major']] },
  { title: 'Minor-sounding tunes', hint: 'Dorian first, it is far more common', keys: [['E', 0, 'dorian'], ['A', 0, 'dorian'], ['E', 0, 'minor'], ['B', 0, 'minor']] },
  { title: 'Pipe tunes', hint: 'Mixolydian', keys: [['A', 0, 'mixolydian'], ['D', 0, 'mixolydian']] },
  { title: 'Later on', hint: 'Less common, and the flat keys', keys: [
    ['C', 0, 'major'], ['A', 0, 'minor'], ['D', 0, 'dorian'], ['G', 0, 'mixolydian'], ['B', 0, 'dorian'], ['F', 1, 'minor'], ['E', 0, 'major'],
    ['F', 0, 'major'], ['D', 0, 'minor'], ['G', 0, 'dorian'], ['G', 0, 'minor'], ['B', -1, 'major']] },
];
const ALL_KEYS = [];
KEY_GROUPS.forEach((g) => { g.items = g.keys.map((k) => makeKey(k[0], k[1], k[2])); g.items.forEach((k) => ALL_KEYS.push(k)); });
const SESSION_KEYS = ALL_KEYS.slice(0, 9);
function keyById(id) { return ALL_KEYS.find((k) => k.id === id) || ALL_KEYS[0]; }

/* A few well-known session tunes usually played in each key. */
const TUNES = {
  'D-major': ['The Silver Spear (reel)', 'The Boys of Bluehill (hornpipe)', 'Haste to the Wedding (jig)', 'The Merry Blacksmith (reel)'],
  'G-major': ['The Kesh (jig)', 'Out on the Ocean (jig)', 'Off to California (hornpipe)', 'The Irish Washerwoman (jig)'],
  'A-major': ['The Mason’s Apron (reel)', 'Britches Full of Stitches (polka)'],
  'E-dorian': ['Morrison’s Jig', 'The Swallowtail Jig', 'Drowsy Maggie (reel)', 'Cooley’s Reel'],
  'A-dorian': ['The Lilting Banshee (jig)', 'The Cliffs of Moher (jig)', 'The Sligo Maid (reel)', 'The Star of Munster (reel)'],
  'E-minor': ['The Butterfly (slip jig)', 'The Rights of Man (hornpipe)'],
  'B-minor': ['The Musical Priest (reel)'],
  'A-mixolydian': ['The High Reel', 'The Red-Haired Boy (reel)'],
  'D-mixolydian': ['Banish Misfortune (jig)', 'Old Hag You Have Killed Me (jig)'],
};

if (typeof module !== 'undefined') {
  module.exports = { LETTERS, MODES, STRINGS, LOW_MIDI, HIGH_MIDI, makeKey, signatureText, noteFromMidi, anyNoteFromMidi, allNotes,
    lowestMidiOfDegree, positionsFor, fingerText, fingerShort, rangeOptions, rangeBounds, chordInfo, buildSequence, fingerPattern,
    KEY_GROUPS, ALL_KEYS, SESSION_KEYS, keyById, TUNES, noteName };
}
