'use strict';
/* Timing: the metronome and the play-along share one clock, scheduled a little ahead on the audio clock so it never drifts. */

const RHYTHMS = {
  slow: {
    id: 'slow', short: 'Long', label: 'Long notes', offsets: [0], beats: 4, hint: 'One note per click. Use the whole bow and listen to the tuning.',
    bowings: [{ id: 'single', label: 'One bow per note', groups: [1] }, { id: 'slur2', label: 'Two notes per bow', groups: [2] }],
  },
  reel: {
    id: 'reel', short: 'Reel', label: 'Reel', offsets: [0, 0.5], beats: 4, hint: 'Two even notes per click: “black-and, deck-er”.',
    bowings: [
      { id: 'single', label: 'Single bows', groups: [1] },
      { id: 'slur2', label: 'Slur in twos', groups: [2] },
      { id: 'across', label: 'Slur across the beat', lead: 1, groups: [2] },
      { id: 'one3', label: 'One, then slur three', groups: [1, 3] },
    ],
  },
  hornpipe: {
    id: 'hornpipe', short: 'Hornpipe', label: 'Hornpipe', offsets: [0, 2 / 3], beats: 4, hint: 'Long, short, long, short: a bouncy swing, like “hump-ty, dump-ty”.',
    bowings: [
      { id: 'single', label: 'Single bows', groups: [1] },
      { id: 'across', label: 'Slur short into long', lead: 1, groups: [2] },
    ],
  },
  jig: {
    id: 'jig', short: 'Jig', label: 'Jig', offsets: [0, 1 / 3, 2 / 3], beats: 2, hint: 'Three notes per click: “rash-ers-and, saus-a-ges”.',
    bowings: [
      { id: 'single', label: 'Single bows', groups: [1] },
      { id: 'two1', label: 'Slur two, then one', groups: [2, 1] },
      { id: 'one2', label: 'One, then slur two', groups: [1, 2] },
    ],
  },
};

const TUNE_TYPES = [
  { id: 'plain', label: 'Plain', sig: '4/4', beats: 4, sub: 1, hint: 'A steady click, four to the bar.' },
  { id: 'reel', label: 'Reel', sig: '4/4', beats: 4, sub: 2, hint: 'Four clicks to the bar, two notes to each. Learn at 70 to 90; sessions run at about 200.' },
  { id: 'jig', label: 'Jig', sig: '6/8', beats: 2, sub: 3, hint: 'Two clicks to the bar, three notes to each. Learn at 60 to 80; sessions run at about 115.' },
  { id: 'slipjig', label: 'Slip jig', sig: '9/8', beats: 3, sub: 3, hint: 'Three clicks to the bar, three notes to each.' },
  { id: 'hornpipe', label: 'Hornpipe', sig: '4/4', beats: 4, sub: 2, swing: true, hint: 'Swung: long, short. Learn at 70 to 90; usually played at about 150.' },
  { id: 'polka', label: 'Polka', sig: '2/4', beats: 2, sub: 2, hint: 'Two clicks to the bar. Usually played at about 130.' },
  { id: 'slide', label: 'Slide', sig: '12/8', beats: 4, sub: 3, hint: 'Like a quick jig, four clicks to the bar.' },
  { id: 'waltz', label: 'Waltz', sig: '3/4', beats: 3, sub: 1, hint: 'Three clicks to the bar.' },
];

/* Lay a sequence of notes out in time and group it into bow strokes. Times are in beats (clicks). */
function buildExercise(seq, rhythmId, bowingId) {
  const R = RHYTHMS[rhythmId] || RHYTHMS.slow;
  const B = R.bowings.find((b) => b.id === bowingId) || R.bowings[0];
  const per = R.offsets.length;
  const notes = seq.map((n, i) => {
    const b = Math.floor(i / per), k = i % per;
    const start = b + R.offsets[k];
    const end = k + 1 < per ? b + R.offsets[k + 1] : b + 1;
    return { idx: i, midi: n.midi, note: n, beat: start, dur: end - start, stroke: 0 };
  });
  if (!notes.length) return { notes, strokes: [], totalBeats: R.beats, rhythm: R, bowing: B };
  const last = notes[notes.length - 1];
  const totalBeats = Math.ceil((last.beat + 1) / R.beats) * R.beats;
  last.dur = Math.min(totalBeats - last.beat, 2);
  const strokes = [];
  let i = 0, gi = 0;
  if (B.lead) { strokes.push({ from: 0, to: Math.min(B.lead, notes.length) - 1 }); i = B.lead; }
  while (i < notes.length) {
    const size = B.groups[gi % B.groups.length]; gi++;
    const to = Math.min(i + size, notes.length) - 1;
    strokes.push({ from: i, to });
    i = to + 1;
  }
  strokes.forEach((s, si) => { s.down = si % 2 === 0; for (let k = s.from; k <= s.to; k++) notes[k].stroke = si; });
  return { notes, strokes, totalBeats, rhythm: R, bowing: B };
}

const Transport = (() => {
  const st = { bpm: 80, running: false, mode: null, clickOn: true, subOn: true, loop: true, meter: { beats: 4, sub: 1, swing: false } };
  const handlers = {};
  let timer = null, rafId = null, nextBeatTime = 0, beatNo = 0, ex = null, queue = [], ended = false;
  let exStart = 0, barOrigin = 0, pending = null;

  function on(evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); }
  function emit(evt, data) { (handlers[evt] || []).forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } }); }

  function scheduleBeat(b, t) {
    const spb = 60 / st.bpm;
    if (st.mode === 'exercise' || st.mode === 'tune') {
      if (pending) {
        // A change was asked for mid-play: click out the rest of this bar, then start the new pattern on the bar line.
        const beats = st.meter.beats;
        const from = Math.max(b, pending.earliest);
        const swapAt = from + ((beats - ((from - barOrigin) % beats)) % beats);
        if (b < swapAt) {
          Sound.click(t, 'beat');
          queue.push({ time: t, type: 'beat', beatInBar: (b - barOrigin) % beats, countIn: true, left: swapAt - b });
          return true;
        }
        ex = pending.exercise; st.meter = pending.meter; exStart = barOrigin = b; pending = null;
      }
      const m = st.meter;
      if (b < exStart) {
        Sound.click(t, b === barOrigin ? 'accent' : 'beat');
        queue.push({ time: t, type: 'beat', beatInBar: b - barOrigin, countIn: true, left: exStart - b });
        return true;
      }
      let pos = b - exStart;
      if (pos >= ex.totalBeats) {
        if (!st.loop) { queue.push({ time: t, type: 'end' }); return false; }
        exStart += Math.floor(pos / ex.totalBeats) * ex.totalBeats;
        barOrigin = exStart;
        pos = b - exStart;
      }
      const inBar = pos % m.beats;
      if (st.clickOn) Sound.click(t, inBar === 0 ? 'accent' : 'beat');
      queue.push({ time: t, type: 'beat', beatInBar: inBar, countIn: false });
      ex.strokes.forEach((s) => {
        const first = ex.notes[s.from];
        if (first.beat < pos || first.beat >= pos + 1) return;
        const ns = [];
        for (let i = s.from; i <= s.to; i++) {
          const n = ex.notes[i];
          const time = t + (n.beat - pos) * spb;
          ns.push({ midi: n.midi, time, dur: n.dur * spb });
          queue.push({ time, type: 'note', idx: n.idx, midi: n.midi });
        }
        if (st.notesOn !== false) Sound.stroke(ns);
      });
      return true;
    }
    const m = st.meter;
    const inBar = b % m.beats;
    if (st.clickOn) {
      Sound.click(t, inBar === 0 ? 'accent' : 'beat');
      if (st.subOn && m.sub > 1) {
        for (let k = 1; k < m.sub; k++) Sound.click(t + (m.swing && m.sub === 2 ? 2 / 3 : k / m.sub) * spb, 'sub');
      }
    }
    queue.push({ time: t, type: 'beat', beatInBar: inBar, countIn: false });
    return true;
  }

  function tick() {
    const c = Sound.ctx;
    if (!c || !st.running) return;
    // If the clock ran on while this page was asleep, pick up from now instead of firing a burst of late clicks.
    if (nextBeatTime < c.currentTime - 0.3) nextBeatTime = c.currentTime + 0.05;
    while (!ended && nextBeatTime < c.currentTime + 0.12) {
      if (!scheduleBeat(beatNo, nextBeatTime)) { ended = true; break; }
      nextBeatTime += 60 / st.bpm;
      beatNo++;
    }
  }

  function frame() {
    if (!st.running) return;
    const c = Sound.ctx;
    const lag = Math.min(c.outputLatency || 0, 0.25);
    const tnow = c.currentTime - lag + 0.015;
    if (queue.length && queue.some((e) => e.time <= tnow)) {
      const due = queue.filter((e) => e.time <= tnow).sort((a, b) => a.time - b.time);
      queue = queue.filter((e) => e.time > tnow);
      for (const e of due) {
        if (e.type === 'end') { stop(); return; }
        emit(e.type, e);
      }
    }
    rafId = requestAnimationFrame(frame);
  }

  function halt() {
    clearInterval(timer); timer = null;
    cancelAnimationFrame(rafId); rafId = null;
    Sound.stopNotes();
    queue = [];
    st.running = false;
  }
  function start(mode, exercise) {
    const c = Sound.ensure();
    if (!c) return;
    halt();
    st.running = true; st.mode = mode; ex = exercise || null;
    beatNo = 0; ended = false;
    barOrigin = 0; pending = null;
    exStart = mode === 'exercise' || mode === 'tune' ? st.meter.beats : 0;   // one bar of count-in
    nextBeatTime = c.currentTime + 0.15;
    timer = setInterval(tick, 25);
    tick();
    rafId = requestAnimationFrame(frame);
    emit('state', st);
  }
  function stop() {
    if (!st.running) return;
    halt();
    st.mode = null;
    emit('state', st);
  }
  /* Change what is being played without stopping. Returns false if nothing is playing. */
  function swap(exercise, meter) {
    if (!st.running || (st.mode !== 'exercise' && st.mode !== 'tune')) return false;
    pending = { exercise, meter, earliest: beatNo + 1 };
    ended = false;
    queue = queue.filter((e) => e.type !== 'note' && e.type !== 'end');
    Sound.stopNotes();
    return true;
  }
  function setBpm(v) {
    st.bpm = Math.max(30, Math.min(260, Math.round(v)));
    emit('tempo', st.bpm);
  }

  return { st, on, start, stop, swap, setBpm };
})();

if (typeof module !== 'undefined') module.exports = { RHYTHMS, TUNE_TYPES, buildExercise };
