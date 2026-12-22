'use strict';
/* ABC import for single-melody traditional tunes. Produces exact rational events per bar (quarter-note units),
   keeps chord symbols at their true onsets, and reports anything it cannot read instead of guessing. */

const ABC = (() => {
  const RR = (typeof R !== 'undefined') ? R : require('./rat.js').R;
  const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const STEP_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const MAJOR_FIFTHS = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
  const MODES = [
    { id: 'major', names: ['', 'maj', 'major', 'ion', 'ionian'], deg: 0 },
    { id: 'dorian', names: ['dor', 'dorian'], deg: 1 },
    { id: 'phrygian', names: ['phr', 'phrygian'], deg: 2 },
    { id: 'lydian', names: ['lyd', 'lydian'], deg: 3 },
    { id: 'mixolydian', names: ['mix', 'mixolydian'], deg: 4 },
    { id: 'minor', names: ['m', 'min', 'minor', 'aeo', 'aeolian'], deg: 5 },
    { id: 'locrian', names: ['loc', 'locrian'], deg: 6 },
  ];
  const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
  const SHARP_ORDER = 'FCGDAEB', FLAT_ORDER = 'BEADGCF';
  const ACC_TXT = { 1: '♯', '-1': '♭', 2: '𝄪', '-2': '𝄫', 0: '' };

  function parseKey(text, warn) {
    const t = text.trim();
    if (!t || /^none$/i.test(t)) return { tonic: 'C', acc: 0, mode: 'major', fifths: 0, sig: {}, name: 'no key signature', given: false };
    if (/^H[Pp]/.test(t)) { warn('Bagpipe key signatures (K:HP) are not supported; reading it as no key signature.'); return parseKey('none', warn); }
    const m = /^([A-Ga-g])([#b♯♭]?)\s*([A-Za-z]*)\s*(.*)$/.exec(t);
    if (!m) { warn('Could not read the key "' + t + '"; using C major.'); return parseKey('C', warn); }
    const letter = m[1].toUpperCase();
    const acc = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
    const word = m[3].toLowerCase();
    let mode = MODES.find((md) => md.names.includes(word)) || MODES.find((md) => md.names.some((n) => n.length >= 3 && word.startsWith(n.slice(0, 3)) && n.startsWith(word.slice(0, 3))));
    if (!mode) { warn('Could not read the mode "' + m[3] + '"; using major.'); mode = MODES[0]; }
    if (m[4] && m[4].trim() && !/^(clef|treble|octave|transpose|middle|stafflines)/i.test(m[4].trim())) warn('Extra key settings "' + m[4].trim() + '" are not supported and were left out.');
    const li = STEPS.indexOf(letter);
    const parentLetter = STEPS[(li - mode.deg + 7) % 7];
    const tonicPc = (STEP_PC[letter] + acc + 12) % 12;
    const parentPc = (tonicPc - MAJOR_STEPS[mode.deg] + 12) % 12;
    let pacc = (parentPc - STEP_PC[parentLetter] + 12) % 12; if (pacc > 6) pacc -= 12;
    const parentName = parentLetter + (pacc === 1 ? '#' : pacc === -1 ? 'b' : '');
    let fifths = MAJOR_FIFTHS[parentName];
    if (fifths === undefined) { warn('The key ' + letter + (acc ? ACC_TXT[acc] : '') + ' ' + mode.id + ' needs double sharps or flats; not supported.'); fifths = 0; }
    const sig = {};
    if (fifths > 0) for (let i = 0; i < fifths; i++) sig[SHARP_ORDER[i]] = 1;
    if (fifths < 0) for (let i = 0; i < -fifths; i++) sig[FLAT_ORDER[i]] = -1;
    return { tonic: letter, acc, mode: mode.id, fifths, sig, name: letter + ACC_TXT[acc] + ' ' + mode.id, given: true };
  }

  function parseMeter(text, warn) {
    const t = text.trim();
    if (t === 'C') return { n: 4, d: 4, symbol: 'C' };
    if (t === 'C|') return { n: 2, d: 2, symbol: 'cut' };
    if (/^none$/i.test(t)) { warn('Unmetered tunes (M:none) are shown as 4/4 for now.'); return { n: 4, d: 4 }; }
    const m = /^(\d+)\s*\/\s*(\d+)$/.exec(t);
    if (!m) { warn('Could not read the time signature "' + t + '"; using 4/4.'); return { n: 4, d: 4 }; }
    return { n: +m[1], d: +m[2] };
  }
  const barLength = (meter) => RR.make(meter.n * 4, meter.d);

  /* Split a paste into separate tunes on X: lines. */
  function splitTunes(text) {
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    const out = []; let cur = null;
    lines.forEach((ln) => {
      if (/^X:/.test(ln)) { if (cur) out.push(cur.join('\n')); cur = [ln]; } else if (cur) cur.push(ln); else if (ln.trim()) { cur = [ln]; }
    });
    if (cur) out.push(cur.join('\n'));
    return out.filter((t) => /K:/.test(t));
  }

  function parse(text) {
    const warnings = [];
    let barNo = 0;
    const warn = (msg, severity) => warnings.push({ bar: barNo, msg, severity: severity || 'warning' });
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    const head = { title: '', titles: [], composer: '', rhythm: '', source: '', tempo: '' };
    let meter = { n: 4, d: 4 }, unit = null, key = null, bodyStart = -1, meterGiven = false;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i].replace(/%.*$/, '');
      const f = /^([A-Za-z]):\s?(.*)$/.exec(ln);
      if (!f) { if (key) { bodyStart = i; break; } continue; }
      const [, k, v] = f;
      if (k === 'T') { head.titles.push(v.trim()); if (!head.title) head.title = v.trim(); }
      else if (k === 'C') head.composer = v.trim();
      else if (k === 'R') head.rhythm = v.trim();
      else if (k === 'S' || k === 'O') head.source = (head.source ? head.source + '; ' : '') + v.trim();
      else if (k === 'Q') head.tempo = v.trim();
      else if (k === 'M') { meter = parseMeter(v, warn); meterGiven = true; }
      else if (k === 'L') { const m = /^(\d+)\/(\d+)$/.exec(v.trim()); if (m) unit = RR.make(+m[1] * 4, +m[2]); else warn('Could not read the note length "' + v + '".'); }
      else if (k === 'V') { warn('This file has more than one voice. Only the first is shown; check it is the melody.'); }
      else if (k === 'K') { key = parseKey(v, warn); bodyStart = i + 1; break; }
    }
    if (!key) { warn('No K: line, so no key was found; using C major.', 'error'); key = parseKey('C', warn); bodyStart = bodyStart < 0 ? lines.length : bodyStart; }
    if (!meterGiven) warn('No time signature (M:) was given; assuming 4/4.', 'info');
    if (!unit) unit = (meter.n / meter.d) < 0.75 ? RR.make(1, 4) : RR.make(1, 2);   // ABC default: 1/16 below 3/4, else 1/8

    const initialMeter = meter, initialKey = key;
    const measures = [];
    let cur = null;
    const newMeasure = () => { cur = { events: [], chords: [], annotations: [], meter, key, dur: RR.ZERO, repeatStart: false, repeatEnd: false, endings: null, endBar: '|' }; };
    newMeasure();
    let accMem = {}, beamGroup = 0, gapBefore = true, pendingChords = [], pendingDeco = [], pendingGrace = null;
    let tuplet = null, broken = null, lastNote = null, tieOpen = null, evId = 0, tupletId = 0, voiceCount = 0, stopBody = false;

    function closeMeasure(barTok) {
      if (pendingChords.length) { pendingChords.forEach((c) => cur.chords.push({ onset: cur.dur, symbol: c })); pendingChords = []; }
      cur.endBar = barTok;
      measures.push(cur);
      newMeasure();
      accMem = {}; gapBefore = true;
    }

    function readDuration(s, i) {
      let m = /^(\d*)(\/*)(\d*)/.exec(s.slice(i));
      let n = 1, d = 1;
      if (m[1]) n = +m[1];
      if (m[2]) {
        if (m[3]) d = +m[3] * Math.pow(2, m[2].length - 1);
        else d = Math.pow(2, m[2].length);
      }
      return { mult: RR.make(n, d), len: m[0].length };
    }

    function pitchOf(accStr, letter, octMarks) {
      const step = letter.toUpperCase();
      let octave = letter === step ? 4 : 5;
      for (const c of octMarks) octave += c === "'" ? 1 : -1;
      const memKey = step + octave;
      let alter, shown = null;
      if (accStr) {
        alter = { '^': 1, '^^': 2, '_': -1, '__': -2, '=': 0 }[accStr];
        shown = alter;
        accMem[memKey] = alter;
      } else if (memKey in accMem) alter = accMem[memKey];
      else alter = cur.key.sig[step] || 0;
      return { step, alter, octave, midi: 12 * (octave + 1) + STEP_PC[step] + alter, shownAcc: shown };
    }

    function addEvent(ev) {
      if (tuplet) {
        ev.dur = RR.mul(ev.dur, RR.make(tuplet.q, tuplet.p));
        ev.tuplet = { id: tuplet.id, p: tuplet.p, q: tuplet.q, first: tuplet.left === tuplet.r, last: tuplet.left === 1 };
        if (--tuplet.left <= 0) tuplet = null;
      }
      if (broken && lastNote) {
        const [a, b] = broken.dir === '>' ? [broken.big, broken.small] : [broken.small, broken.big];
        const old = lastNote.dur;
        lastNote.dur = RR.mul(lastNote.dur, a);
        cur.dur = RR.add(cur.dur, RR.sub(lastNote.dur, old));
        ev.dur = RR.mul(ev.dur, b);
        ev.onset = cur.dur;
        broken = null;
      }
      ev.id = 'e' + (++evId);
      ev.onset = cur.dur;
      ev.bar = barNo;
      if (gapBefore || ev.kind === 'rest') beamGroup++;
      ev.beamGroup = beamGroup;
      if (ev.kind === 'rest') beamGroup++;
      gapBefore = false;
      if (pendingChords.length) { pendingChords.forEach((c) => cur.chords.push({ onset: cur.dur, symbol: c })); pendingChords = []; }
      if (pendingDeco.length) { ev.deco = pendingDeco; pendingDeco = []; }
      if (pendingGrace) { ev.grace = pendingGrace; pendingGrace = null; }
      if (tieOpen && ev.kind === 'note') {
        if (tieOpen.pitch.midi === ev.pitch.midi) { ev.tieStop = true; } else warn('A tie joins two different notes; the tie was dropped.');
        tieOpen = null;
      }
      cur.events.push(ev);
      cur.dur = RR.add(cur.dur, ev.dur);
      lastNote = ev;
    }

    const body = lines.slice(bodyStart);
    for (let li = 0; li < body.length && !stopBody; li++) {
      let s = body[li];
      const q = /^\s*%\?\s*(.*)$/.exec(s);
      if (q) { warnings.push({ bar: measures.length, msg: q[1], severity: 'check' }); continue; }
      const fl = /^([A-Za-z]):\s?(.*)$/.exec(s);
      if (fl) {
        const [, k, v] = fl;
        if (k === 'K') { cur.key = key = parseKey(v, warn); }
        else if (k === 'M') { meter = parseMeter(v, warn); if (!cur.events.length) cur.meter = meter; }
        else if (k === 'L') { const m = /^(\d+)\/(\d+)$/.exec(v.trim()); if (m) unit = RR.make(+m[1] * 4, +m[2]); }
        else if (k === 'V') { if (++voiceCount > 1) { warn('Only the first voice is shown.'); stopBody = true; } }
        else if (k === 'P') cur.annotations.push('Part ' + v.trim());
        else if (k === 'X' || k === 'T' && !cur.events.length && measures.length === 0) { /* header repeated */ }
        continue;
      }
      s = s.replace(/%.*$/, '');
      let i = 0;
      while (i < s.length) {
        const c = s[i];
        if (c === ' ' || c === '\t') { gapBefore = true; i++; continue; }
        if (c === '\\' || c === '`' || c === 'y') { i++; continue; }
        if (c === '"') {
          const j = s.indexOf('"', i + 1);
          const txt = j < 0 ? s.slice(i + 1) : s.slice(i + 1, j);
          i = j < 0 ? s.length : j + 1;
          if (/^[\^_<>@]/.test(txt)) cur.annotations.push(txt.slice(1));
          else if (txt.trim()) pendingChords.push(txt.trim().replace(/#/g, '♯').replace(/(^[A-G]|\/[A-G])b/g, '$1♭'));
          continue;
        }
        if (c === '!' || c === '+') {
          const j = s.indexOf(c, i + 1);
          const d = j < 0 ? s.slice(i + 1) : s.slice(i + 1, j);
          i = j < 0 ? s.length : j + 1;
          pendingDeco.push(d);
          continue;
        }
        if ('~.HLMOPSTuvJR'.includes(c)) { pendingDeco.push({ '~': 'roll', '.': 'staccato', H: 'fermata', T: 'trill', u: 'upbow', v: 'downbow', M: 'mordent', P: 'pralltriller', L: 'accent', O: 'coda', S: 'segno', J: 'slide', R: 'roll' }[c] || c); i++; continue; }
        if (c === '{') {
          const j = s.indexOf('}', i);
          const inner = j < 0 ? s.slice(i + 1) : s.slice(i + 1, j);
          i = j < 0 ? s.length : j + 1;
          const g = []; const re = /(\^\^|\^|__|_|=)?([A-Ga-g])([',]*)/g; let m;
          const saved = accMem; accMem = Object.assign({}, accMem);
          while ((m = re.exec(inner))) g.push(pitchOf(m[1], m[2], m[3]));
          accMem = saved;
          pendingGrace = { pitches: g, acciaccatura: inner.startsWith('/') };
          continue;
        }
        if (c === '(') {
          const m = /^\((\d)(?::(\d?))?(?::(\d?))?/.exec(s.slice(i));
          if (m) {
            const p = +m[1];
            const compound = meter.n % 3 === 0 && meter.n > 3 && meter.d === 8;
            let q = m[2] ? +m[2] : ({ 2: 3, 3: 2, 4: 3, 6: 2, 8: 3 }[p] || (compound ? 3 : 2));
            const r = m[3] ? +m[3] : p;
            tuplet = { p, q, r, left: r, id: 't' + (++tupletId) };
            i += m[0].length; continue;
          }
          i++; continue;   // slur start: not timed
        }
        if (c === ')') { i++; continue; }
        if (c === '-') { if (lastNote && lastNote.kind === 'note') { lastNote.tieStart = true; tieOpen = lastNote; } i++; continue; }
        if (c === '>' || c === '<') {
          let n = 0; while (s[i] === c) { n++; i++; }
          const small = RR.make(1, Math.pow(2, n)), big = RR.sub(RR.make(2, 1), small);
          broken = { dir: c, big, small };
          continue;
        }
        if (c === '[' && /^\[[A-Za-z]:/.test(s.slice(i))) {
          const j = s.indexOf(']', i);
          const inner = s.slice(i + 1, j < 0 ? s.length : j);
          i = j < 0 ? s.length : j + 1;
          const k = inner[0], v = inner.slice(2);
          if (k === 'K') { cur.key = key = parseKey(v, warn); }
          else if (k === 'M') { meter = parseMeter(v, warn); if (!cur.events.length) cur.meter = meter; }
          else if (k === 'L') { const m = /^(\d+)\/(\d+)$/.exec(v.trim()); if (m) unit = RR.make(+m[1] * 4, +m[2]); }
          continue;
        }
        if (c === '[' && /^\[\d/.test(s.slice(i))) {
          const m = /^\[([\d,\-]+)/.exec(s.slice(i));
          cur.endings = m[1].split(',').map(Number).filter(Boolean);
          i += m[0].length; continue;
        }
        if (c === '|' || c === ':' || (c === '[' && s[i + 1] === '|') || (c === ']' && s[i - 1] !== undefined)) {
          let j = i; while (j < s.length && '|:[]'.includes(s[j]) && !(s[j] === '[' && s[j + 1] !== '|')) j++;   // a '[' after a bar line starts an ending, an inline field or a double stop
          const tok = s.slice(i, j);
          i = j;
          const endNum = /^(\d[\d,\-]*)/.exec(s.slice(i));
          const startsRepeat = /:$/.test(tok) || /:\|?:?$/.test(tok) && tok.endsWith(':');
          const endsRepeat = /^:/.test(tok);
          if (!cur.events.length && !measures.length) {
            if (startsRepeat) cur.repeatStart = true;
          } else if (cur.events.length || cur.dur[0] > 0) {
            if (endsRepeat) cur.repeatEnd = true;
            const tokClean = tok.replace(/:/g, '');
            closeMeasure(tokClean === '||' || tokClean === '|]' || tokClean === '[|' ? tokClean : '|');
            barNo++;
            if (startsRepeat) cur.repeatStart = true;
          } else {
            if (endsRepeat && measures.length) measures[measures.length - 1].repeatEnd = true;
            if (startsRepeat) cur.repeatStart = true;
          }
          if (endNum) { cur.endings = endNum[1].split(',').map(Number).filter(Boolean); i += endNum[0].length; }
          continue;
        }
        if (c === '[') {   // notes sounded together: a double stop
          const j = s.indexOf(']', i);
          const inner = s.slice(i + 1, j < 0 ? s.length : j);
          i = j < 0 ? s.length : j + 1;
          const re = /(\^\^|\^|__|_|=)?([A-Ga-g])([',]*)(\d*\/*\d*)/g; let m, best = null, bestDur = null;
          while ((m = re.exec(inner))) {
            const p = pitchOf(m[1], m[2], m[3]);
            const d = readDuration(m[4] || '', 0);
            if (!best || p.midi > best.midi) { best = p; bestDur = d.mult; }
          }
          const d2 = readDuration(s, i); i += d2.len;
          if (best) {
            warn('Double stop [' + inner + ']: only the top note is shown.', 'info');
            addEvent({ kind: 'note', pitch: best, dur: RR.mul(RR.mul(unit, bestDur), d2.mult) });
          }
          continue;
        }
        const nm = /^(\^\^|\^|__|_|=)?([A-Ga-g])([',]*)/.exec(s.slice(i));
        if (nm) {
          i += nm[0].length;
          const d = readDuration(s, i); i += d.len;
          addEvent({ kind: 'note', pitch: pitchOf(nm[1], nm[2], nm[3]), dur: RR.mul(unit, d.mult) });
          continue;
        }
        if (c === 'z' || c === 'x') {
          i++;
          const d = readDuration(s, i); i += d.len;
          addEvent({ kind: 'rest', invisible: c === 'x', dur: RR.mul(unit, d.mult) });
          continue;
        }
        if (c === 'Z' || c === 'X') {
          i++;
          const m = /^\d*/.exec(s.slice(i)); i += m[0].length;
          const bars = m[0] ? +m[0] : 1;
          for (let b = 0; b < bars; b++) {
            addEvent({ kind: 'rest', whole: true, dur: barLength(meter) });
            if (b < bars - 1) { closeMeasure('|'); barNo++; }
          }
          continue;
        }
        if (c === '&') { warn('Voice overlay (&) is not supported; the rest of that bar was skipped.'); const j = s.indexOf('|', i); i = j < 0 ? s.length : j; continue; }
        warn('Skipped an unreadable symbol "' + c + '".');
        i++;
      }
    }
    if (cur.events.length) closeMeasure('|]');
    if (tieOpen) warn('A tie at the end has no note to join.');

    // Classify and check bar lengths.
    // Old books (O'Neill's) split a bar around a repeat: "... d2 :| |: a | ..." – the short bar before the repeat
    // and the pickup after it add up to one bar. Mark that pickup so neither is reported as a mistake.
    measures.forEach((m) => { m.Q = barLength(m.meter); });
    const pickups = [];
    measures.forEach((m, idx) => {
      const nx = measures[idx + 1];
      if (idx > 0 && nx && RR.cmp(m.dur, m.Q) < 0 && RR.cmp(nx.dur, nx.Q) < 0 && RR.eq(RR.add(m.dur, nx.dur), m.Q) && !m.midPickup) {
        nx.midPickup = true; pickups.push(nx.dur);
      }
    });
    measures.forEach((m, idx) => {
      m.Q = barLength(m.meter);
      const c = RR.cmp(m.dur, m.Q);
      m.index = idx;
      if (c > 0) warnings.push({ bar: idx, msg: 'Bar ' + (idx + 1) + ' is too long by ' + RR.str(RR.sub(m.dur, m.Q)) + ' of a beat.', severity: 'error' });
      else if (c < 0) {
        if (idx === 0) m.pickup = true;
        else {
          m.short = true;
          const pick = measures[0].pickup ? measures[0].dur : RR.ZERO;
          const before = measures[idx + 1];
          const completesPickup = RR.eq(RR.add(m.dur, pick), m.Q) || pickups.some((pk) => RR.eq(RR.add(m.dur, pk), m.Q));
          if (m.midPickup) m.pickup = true;
          else if (!completesPickup && !(before && before.pickupLike)) warnings.push({ bar: idx, msg: 'Bar ' + (idx + 1) + ' is short by ' + RR.str(RR.sub(m.Q, m.dur)) + ' of a beat.', severity: 'warning' });
        }
      }
    });
    let n = measures[0] && measures[0].pickup ? 0 : 1;
    measures.forEach((m) => { m.number = m.midPickup ? n : n++; });
    // the bar numbers on warnings so far are raw indexes; restate them as written bar numbers
    warnings.forEach((w) => { if (typeof w.bar === 'number' && measures[w.bar]) w.barNumber = measures[w.bar].number; });

    return {
      title: head.title || 'Untitled', titles: head.titles, composer: head.composer, rhythm: head.rhythm, source: head.source, tempo: head.tempo,
      meter: initialMeter, key: initialKey, measures, warnings, abc: text,
    };
  }

  /* The order bars are played in: repeats taken, first and second endings chosen. */
  function playOrder(tune) {
    const ms = tune.measures, out = [];
    let i = 0, start = 0, pass = 1, guard = 0;
    while (i < ms.length && guard++ < 10000) {
      const m = ms[i];
      if (m.repeatStart && pass === 1) start = i;
      if (m.endings && !m.endings.includes(pass)) { i++; continue; }
      out.push(i);
      if (m.repeatEnd && pass === 1) { pass = 2; i = start; continue; }
      if (m.repeatEnd) { pass = 1; start = i + 1; }
      i++;
      if (pass === 2 && i < ms.length && !ms[i].endings && ms[i - 1].endings) { pass = 1; start = i; }
    }
    return out;
  }

  const accText = (a) => ACC_TXT[a] || '';
  return { parse, splitTunes, parseKey, parseMeter, playOrder, barLength, accText, STEP_PC };
})();

if (typeof module !== 'undefined') module.exports = { ABC };
