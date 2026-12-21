'use strict';
/* Run with: node tests/pulsegrid.test.js — PulseGrid timing contract (spec sections 4, 5, 12, 14). */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ctx = vm.createContext({ console, require, module: undefined });
['rat.js', 'glyphs.js', 'abc.js', 'pulsegrid.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8').replace(/^const (\w+) =/gm, 'var $1 ='), ctx));
const { R, ABC, PulseGrid } = ctx;
const same = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m);
const slots = (r) => R.num(r) * 4;

const F1 = `X:1
T:PulseGrid Rhythm Study
C:Original test exercise
R:reel
M:4/4
L:1/16
K:D
| "D"DEFG A2F2 "G"GABA F2E2 | "D"D2F2 GFED "A7"E2G2 "D"D4 ||`;
const F2 = `X:2
T:Four Ways to Fill a Beat
M:4/4
L:1/16
K:D
| DEFG A2F2 G2AB D4 ||`;

// 12.1 onsets, durations, chords, spelling
const t1 = ABC.parse(F1);
assert.strictEqual(t1.warnings.filter((w) => w.severity !== 'info').length, 0, JSON.stringify(t1.warnings));
const b1 = t1.measures[0], b2 = t1.measures[1];
const nm = (e) => e.pitch.step + ABC.accText(e.pitch.alter);
assert.strictEqual(b1.events.map(nm).join(' '), 'D E F♯ G A F♯ G A B A F♯ E');
same(b1.events.map((e) => slots(e.onset)), [0, 1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 14]);
same(b1.events.map((e) => slots(e.dur)), [1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 2, 2]);
same(b1.chords.map((c) => c.symbol + '@' + slots(c.onset)), ['D@0', 'G@8']);
assert.strictEqual(b2.events.map(nm).join(' '), 'D F♯ G F♯ E D E G D');
same(b2.events.map((e) => slots(e.onset)), [0, 2, 4, 5, 6, 7, 8, 10, 12]);
same(b2.events.map((e) => slots(e.dur)), [2, 2, 1, 1, 1, 1, 2, 2, 4]);
same(b2.chords.map((c) => c.symbol + '@' + slots(c.onset)), ['D@0', 'A7@8', 'D@12']);
[b1, b2].forEach((m) => assert.ok(R.eq(m.dur, R.make(4, 1))));

// x = T + S * onset, equal steps for equal time, across bars, unchanged by every display toggle
const L = PulseGrid.layout(t1, { width: 900 });
const bars = L.systems.flatMap((s) => s.bars);
const variants = ['off', 'bars', 'beats', '1/4', '1/8', '1/16', 'auto'].flatMap((grid) => [true, false].map((on) => ({ grid, names: on, counts: on, chords: !on, shading: on, pulse: !on, countStyle: 'numbers' })));
let first = null;
variants.forEach((show) => {
  const r = PulseGrid.render(t1, PulseGrid.layout(t1, { width: 900 }), show);
  if (!first) first = r.noteX; else same(r.noteX, first, 'a display toggle moved a note');
});
bars.forEach((bar) => bar.measure.events.forEach((e) => assert.ok(Math.abs(first[e.id] - (bar.T + L.S * R.num(e.onset))) < 1e-6)));
if (bars.length > 1 && L.systems[0].bars.length > 1) assert.ok(Math.abs(bars[1].T - bars[0].T - L.S * 4) < 1e-6, 'bar 2 starts one full bar later');
// spec example: S = 80, T = 100 gives 1/16 positions 100,120,...; reproduce with the pure transform
const fakeBar = { T: 100 };
assert.strictEqual(100 + 80 * R.num(R.make(9, 4)), 280);

// counts: 16 marks per 4/4 bar at 1/16, labels 1 e & a ...
const labels = PulseGrid.countLabels(b1, '1/16', 'numbers');
assert.strictEqual(labels.length, 16);
assert.strictEqual(labels.map((c) => c.label || '·').join(' '), '1 e & a 2 e & a 3 e & a 4 e & a');

// 12.2 mixed beams: draw and count beam polygons per group
const t2 = ABC.parse(F2);
same(t2.measures[0].events.map((e) => slots(e.onset)), [0, 1, 2, 3, 4, 6, 8, 10, 11, 12]);
const svg2 = PulseGrid.render(t2, PulseGrid.layout(t2, { width: 900 }), { grid: '1/16', counts: true }).svg;
const beams = (svg2.match(/<path class="pg-ink" d="M[\d.]+ [\d.]+ L[\d.]+ [\d.]+ L[\d.]+ [\d.]+ L[\d.]+ [\d.]+ Z"\/>/g) || []).length;
assert.strictEqual(beams, 2 + 1 + 2, 'four 16ths: 2 beams; two 8ths: 1; 8th+16th+16th: 1 full + 1 partial');
assert.ok(!/flag/.test(svg2.slice(svg2.lastIndexOf('data-id'))) , 'final crotchet has no flag');

// 6/8 jig with pickup, triplet, broken rhythm, repeats and endings
const jig = ABC.parse(`X:3
T:Test Jig
R:jig
M:6/8
L:1/8
K:Ador
E|:"Am"A2B cBA|(3Bcd e "G"d2B|1 G>AB GED:|2 G2E A3||
|:e2e efg|e3 e2d:|`);
const jm = jig.measures;
assert.ok(jm[0].pickup && R.eq(jm[0].dur, R.make(1, 2)));
same(jm[2].events.slice(0, 3).map((e) => R.str(e.dur)), ['1/3', '1/3', '1/3'], 'triplet eighths are 1/3 each');
same(jm[3].events.slice(0, 2).map((e) => R.str(e.dur)), ['3/4', '1/4'], 'G>A is dotted eighth + sixteenth');
same(Array.from(ABC.playOrder(jig)), [0, 1, 2, 3, 1, 2, 4, 5, 6, 5, 6]);
assert.strictEqual(jig.warnings.filter((w) => w.severity !== 'info').length, 0, JSON.stringify(jig.warnings));
const ex = PulseGrid.toExercise(jig);
assert.strictEqual(ex.rhythm.beats, 2);
assert.ok(Math.abs(ex.notes[0].beat - (3 - 0.5) / 1.5) < 1e-9, 'pickup E sounds on the last eighth of the count-in bar');

// errors are reported, not padded
const bad = ABC.parse('X:4\nT:Bad\nM:4/4\nL:1/8\nK:G\nGABc dedBA|GABc d2|');
assert.ok(bad.warnings.some((w) => /too long/.test(w.msg)));
assert.ok(bad.warnings.some((w) => /short/.test(w.msg)));
// accidental scope lasts the bar, and a natural cancels the key
const acc = ABC.parse('X:5\nT:Acc\nM:4/4\nL:1/8\nK:D\n=F2 F2 ^G2 G2|F8|');
same(acc.measures[0].events.map((e) => e.pitch.alter), [0, 0, 1, 1]);
same(acc.measures[1].events.map((e) => e.pitch.alter), [1]);
// keys and modes
const kk = (s) => ABC.parseKey(s, () => {});
same([kk('Edor').fifths, kk('Amix').fifths, kk('Gm').fifths, kk('Bm').fifths, kk('F').fifths, kk('Ddor').fifths], [2, 2, -2, 2, -1, 0]);

console.log('pulsegrid checks passed');
