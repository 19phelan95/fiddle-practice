'use strict';
/* PulseGrid: lays a tune out so that horizontal position is musical time, then draws it as SVG.
   Every timed thing (notehead, chord, note name, count, grid line, playhead) gets its x from one function:
   x = T + S * onset, where T is the bar's time-zero and S is pixels per quarter note, fixed for the whole tune.
   Display toggles never change S, T or any row position. */

const PulseGrid = (() => {
  const RR = (typeof R !== 'undefined') ? R : require('./rat.js').R;
  const SP = 10;                          // staff space
  const ROWS = { ending: 14, chord: 22, above: 38, staff: 40, below: 34, names: 18, counts: 17, pulse: 16, gap: 14 };
  const ROWS_DEFAULT = ROWS;
  const SYS_H = ROWS.ending + ROWS.chord + ROWS.above + ROWS.staff + ROWS.below + ROWS.names + ROWS.counts + ROWS.pulse + ROWS.gap;
  const MIN_SPACING = 20, P = 10, REPEAT_EGRESS = 9;
  const WRITTEN = [   // written note values in quarters, longest first
    { v: [4, 1], head: 'Whole', flags: 0, dots: 0 }, { v: [3, 1], head: 'Half', flags: 0, dots: 1 }, { v: [2, 1], head: 'Half', flags: 0, dots: 0 },
    { v: [3, 2], head: 'Black', flags: 0, dots: 1 }, { v: [1, 1], head: 'Black', flags: 0, dots: 0 }, { v: [3, 4], head: 'Black', flags: 1, dots: 1 },
    { v: [1, 2], head: 'Black', flags: 1, dots: 0 }, { v: [3, 8], head: 'Black', flags: 2, dots: 1 }, { v: [1, 4], head: 'Black', flags: 2, dots: 0 },
    { v: [3, 16], head: 'Black', flags: 3, dots: 1 }, { v: [1, 8], head: 'Black', flags: 3, dots: 0 },
  ];
  const STEP_IDX = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
  const SIG_STEPS = { sharp: { F: 8, C: 5, G: 9, D: 6, A: 3, E: 7, B: 4 }, flat: { B: 4, E: 7, A: 3, D: 6, G: 2, C: 5, F: 1 } };

  const isCompound = (m) => m.d === 8 && m.n % 3 === 0 && m.n > 3;
  const staffStep = (p) => STEP_IDX[p.step] + 7 * p.octave - 30;   // 0 = E4, bottom line

  /* The finest time between onsets anywhere in the tune decides how wide a quarter note must be. */
  function minGap(tune) {
    let g = 1;
    tune.measures.forEach((m) => {
      const ons = m.events.map((e) => e.onset).concat([m.dur]);
      for (let i = 1; i < ons.length; i++) {
        const d = RR.num(RR.sub(ons[i], ons[i - 1]));
        if (d > 0) g = Math.min(g, d);
      }
    });
    return Math.max(g, 1 / 8);
  }

  function headerWidth(tune, first) {
    const k = tune.key; const n = Math.abs(k.fifths || 0);
    return 34 + n * 10 + (first ? 26 : 0) + 8;
  }

  /* Pure layout: positions only, no drawing. */
  /* Row heights sized to the tune (not to the display toggles, so toggling still never moves a note): no chord row
     without chords, no ending row without endings, and only the room above and below the stave that its notes need. */
  function rowsFor(tune) {
    let hi = 8, lo = 0, deco = false, tup = false, chords = false, endings = false;
    tune.measures.forEach((m) => {
      if (m.chords && m.chords.length) chords = true;
      if (m.endings && m.endings.length) endings = true;
      (m.events || []).forEach((e) => {
        const ps = e.pitch ? [e.pitch] : (e.pitches || []);
        ps.forEach((q) => { const st = staffStep(q); if (st > hi) hi = st; if (st < lo) lo = st; });
        if (e.deco && e.deco.length) deco = true;
        if (e.tuplet) tup = true;
      });
    });
    return {
      ending: endings ? 14 : 0,
      chord: chords ? 22 : 0,
      above: Math.max(14, (hi - 8) * SP / 2 + 14) + (deco ? 12 : 0) + (tup ? 6 : 0),
      staff: 40,
      below: Math.max(18, -lo * SP / 2 + 14),
      names: ROWS.names, counts: ROWS.counts, pulse: ROWS.pulse, gap: 10,
    };
  }
  const heightOf = (r) => r.ending + r.chord + r.above + r.staff + r.below + r.names + r.counts + r.pulse + r.gap;

  const MULTI_MIN = 16;
  /* Closest two onsets in one bar (floored at a 32nd), so each line can be spaced for its own rhythm. */
  function barGap(m) {
    let g = 1;
    const ons = m.events.map((e) => e.onset).concat([m.dur]);
    for (let i = 1; i < ons.length; i++) { const d = RR.num(RR.sub(ons[i], ons[i - 1])); if (d > 0) g = Math.min(g, d); }
    return Math.max(g, 1 / 8);
  }

  /* Lines of 4 bars where they fit, else 2, else 1, so 8-bar parts keep their phrase shape; a part always starts a
     new line. Each line has one exact time scale (x = T + S × onset within the line), sized to the quickest notes
     in that line rather than the quickest notes anywhere in the tune, and stretched to use the width. */
  function layout(tune, opts) {
    const W = Math.max(280, opts.width || 600);
    const rows = rowsFor(tune), sysH = heightOf(rows);
    const margin = 6;
    const gap = minGap(tune);
    const Qmax = Math.max(...tune.measures.map((m) => RR.num(m.Q)), 1);
    const G1 = headerWidth(tune, true) + 10, G = headerWidth(tune, false) + 10;   // room for a repeat sign after the header
    const ms = tune.measures;

    // Group each counted bar with any pickup (or split-bar pickup) just before it.
    const units = [];
    let pend = [];
    ms.forEach((m, i) => {
      if (m.pickup && i < ms.length - 1) { pend.push(i); return; }
      units.push({ idx: pend.concat(i), startsPart: !!(ms[pend.length ? pend[0] : i].repeatStart) || pend.length > 0 && i > 0 && pend[0] > 0 });
      pend = [];
    });
    if (pend.length) units.push({ idx: pend, startsPart: false });

    const durOf = (u) => u.idx.reduce((a, i) => a + RR.num(ms[i].dur), 0);
    const egressOf = (u) => u.idx.reduce((a, i) => a + (ms[i].repeatEnd ? REPEAT_EGRESS : 0), 0);
    const gapOf = (u) => Math.min(...u.idx.map((i) => barGap(ms[i])));
    const want = opts.barsPerLine ? [opts.barsPerLine] : W >= 900 ? [8, 4, 2, 1] : [4, 2, 1];

    function spacingFor(group, usable) {
      const g = Math.min(...group.map(gapOf));
      const d = group.reduce((a, u) => a + durOf(u), 0), e = group.reduce((a, u) => a + egressOf(u), 0);
      let spacing = MIN_SPACING;
      if ((spacing / g) * d + e > usable) spacing = (usable - e) * g / d;
      return { Smin: spacing / g, spacing, d, e };
    }

    // Plan the lines
    const lines = [];
    let k = 0;
    while (k < units.length) {
      const first = lines.length === 0;
      const usable = W - margin * 2 - (first ? G1 : G) - 4;
      // how far until the next part starts (never run a line across into a new part)
      let partEnd = units.length;
      for (let j = k + 1; j < units.length; j++) if (units[j].startsPart) { partEnd = j; break; }
      let chosen = null;
      for (const n of want) {
        const group = units.slice(k, Math.min(k + n, partEnd));
        const fit = spacingFor(group, usable);
        // a fuller line may come down to 16px between its closest notes (any closer gets hard to read)
        if (fit.spacing >= MULTI_MIN - 0.01 || group.length === 1) { chosen = { n, group, fit, usable }; break; }
      }
      // A single bar may squeeze to 12px between the closest notes before it spills over.
      if (chosen.group.length === 1 && chosen.fit.spacing < 12) chosen.fit = { ...chosen.fit, Smin: 12 / gapOf(chosen.group[0]) };
      lines.push(chosen);
      k += chosen.group.length;
    }

    // A line with fewer bars than the rest (the first line, an ending) shouldn't stretch far wider than its neighbours.
    const natural = lines.map((ln) => Math.max(Math.min((ln.usable - ln.fit.e) / Math.max(ln.fit.d, ln.n * Qmax), ln.fit.Smin * 2.6, 190), ln.fit.Smin));
    const nMax = Math.max(...lines.map((ln) => ln.group.length));
    const ref = natural.filter((_, i) => lines[i].group.length === nMax).sort((x, y) => x - y);
    const Sref = ref.length ? ref[ref.length >> 1] : Infinity;
    const systems = [];
    let wide = W;
    lines.forEach((ln, li) => {
      const first = li === 0;
      const gutter = first ? G1 : G;
      // Stretch to the width this line would take with its full number of bars, so a short last line isn't spread out.
      const fullD = Math.max(ln.fit.d, ln.n * Qmax + (ln.fit.d - ln.group.length * Qmax > 0 ? ln.fit.d - ln.group.length * Qmax : 0));
      let S = Math.min((ln.usable - ln.fit.e) / fullD, ln.fit.Smin * 2.6, 190);
      if (ln.group.length < nMax) S = Math.min(S, Sref * 1.15);
      S = Math.max(S, ln.fit.Smin);
      const sys = { index: li, y: li * sysH, gutter, showMeter: first, bars: [], left: margin, S };
      let x = margin + gutter;
      ln.group.forEach((u) => u.idx.forEach((i) => {
        const m = ms[i], dur = RR.num(m.dur), egress = m.repeatEnd ? REPEAT_EGRESS : 0;
        if (i > 0 && RR.cmp(m.Q, ms[i - 1].Q) !== 0 && sys.bars.length === 0) sys.showMeter = true;
        const left = x, T = left + P;
        sys.bars.push({ measure: m, index: i, left, T, right: left + S * dur, egress, S, timeZero: T - (m.pickup ? S * (RR.num(m.Q) - dur) : 0) });
        x = left + S * dur + egress;
      }));
      sys.right = x;
      if (sys.showMeter && li > 0) sys.gutter = G1;
      wide = Math.max(wide, sys.right + margin);
      systems.push(sys);
    });
    const xOf = (bar, onset) => bar.T + bar.S * RR.num(onset);
    const S0 = systems.length ? systems[0].S : MIN_SPACING / gap;
    const perLine = Math.max(...lines.map((l) => l.group.length), 1);
    return { S: S0, P, W: Math.ceil(wide), systems, height: systems.length * sysH + 4, xOf, perLine, tooTight: wide > W + 0.5, gap, rows, sysH };
  }

  /* ---------- drawing ---------- */
  const f1 = (n) => (Math.round(n * 10) / 10).toString();
  function glyph(name, x, y, scale, cls) {
    const g = GLYPHS[name]; const s = scale || SP / (GLYPH_UPM / 4);
    return '<path class="' + (cls || 'pg-ink') + '" d="' + g.d + '" transform="translate(' + f1(x) + ' ' + f1(y) + ') scale(' + s + ' ' + (-s) + ')"/>';
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* Split a duration into written values, keeping tuplet notes at their written (unscaled) value. */
  function pieces(ev) {
    let written = ev.dur;
    if (ev.tuplet) written = RR.mul(ev.dur, RR.make(ev.tuplet.p, ev.tuplet.q));
    if (ev.whole) return [{ w: WRITTEN[0], frac: RR.make(1, 1), wholeBar: true }];
    const out = []; let left = written, guard = 0;
    while (RR.cmp(left, RR.ZERO) > 0 && guard++ < 8) {
      const w = WRITTEN.find((c) => RR.cmp(c.v, left) <= 0) || WRITTEN[WRITTEN.length - 1];
      out.push({ w, frac: RR.div(w.v, written) });
      left = RR.sub(left, w.v);
      if (RR.cmp(left, RR.ZERO) < 0) break;
    }
    return out;
  }

  function countLabels(m, preset, style) {
    // returns [{t (quarters from virtual bar start), label, level}] level 0 = beat, 1 = &, 2 = e/a
    const Q = RR.num(m.Q), out = [];
    const compound = isCompound(m.meter);
    if (compound) {
      const words = ['', 'la', 'li'];
      const n = Math.round(Q / 0.5);
      for (let i = 0; i < n; i++) {
        const beat = Math.floor(i / 3), sub = i % 3;
        if (preset === 'beats' || preset === '1/4') { if (sub) continue; }
        const label = style === 'sequential' ? String(i + 1) : sub === 0 ? String(beat + 1) : words[sub];
        out.push({ t: i * 0.5, label, level: sub === 0 ? 0 : 1 });
        if (preset === '1/16' && i < n) out.push({ t: i * 0.5 + 0.25, label: '', level: 2 });
      }
      return out;
    }
    const beatLen = 1;  // quarter counts, also for 2/2 (the pulse row carries the half notes)
    const nb = Math.round(Q / beatLen);
    for (let b = 0; b < nb; b++) {
      out.push({ t: b, label: String(b + 1), level: 0 });
      if (preset === '1/8' || preset === '1/16') out.push({ t: b + 0.5, label: '&', level: 1 });
      if (preset === '1/16') { out.push({ t: b + 0.25, label: 'e', level: 2 }); out.push({ t: b + 0.75, label: 'a', level: 2 }); }
    }
    return out.sort((a, b) => a.t - b.t);
  }
  function gridFor(m, preset) {
    if (preset !== 'auto') return preset;
    let need = '1/4';
    m.events.forEach((e) => {
      const q = RR.num(e.onset) * 4;
      if (!e.tuplet && Math.abs(q - Math.round(q)) < 1e-9) {
        if (Math.round(q) % 2 === 1) need = '1/16';
        else if (Math.round(q) % 4 === 2 && need === '1/4') need = '1/8';
      }
    });
    return need;
  }
  function pulseFor(tune, m) {
    const Q = RR.num(m.Q);
    if (isCompound(m.meter)) return { len: 1.5, n: Math.round(Q / 1.5) };
    const r = (tune.rhythm || '').toLowerCase();
    if (m.meter.d === 2 || /reel|hornpipe|barndance|fling|strathspey/.test(r) || (m.meter.n === 4 && m.meter.d === 4 && !r)) return { len: 2, n: Math.round(Q / 2) };
    if (m.meter.n === 2 && m.meter.d === 4) return { len: 1, n: 2 };
    return null;
  }

  function render(tune, L, show) {
    const out = [];
    let S = L.S;
    const noteX = {};   // event id -> x, for playhead and tests
    const ROWS = L.rows || ROWS_DEFAULT;
    L.systems.forEach((sys) => {
      const top = sys.y;
      const yEnding = top + ROWS.ending - 3;
      const yChord = top + ROWS.ending + ROWS.chord - 6;
      const staffTop = top + ROWS.ending + ROWS.chord + ROWS.above;
      const staffBot = staffTop + ROWS.staff;
      const yNames = staffBot + ROWS.below + 12;
      const yCounts = yNames + ROWS.names;
      const yPulse = yCounts + ROWS.pulse;
      const stepY = (d) => staffBot - d * SP / 2;
      const x0 = sys.left, x1 = sys.right;
      out.push('<g class="pg-sys" data-sys="' + sys.index + '">');

      // beat shading and grid (under everything, only in the timed area)
      S = sys.S || L.S;
      sys.bars.forEach((bar) => {
        const m = bar.measure, Q = RR.num(m.Q);
        const vStart = bar.timeZero;
        const inBar = (x) => x >= bar.left + 0.5 && x <= bar.right + 0.5;
        if (show.shading) {
          const beat = isCompound(m.meter) ? 1.5 : 1;
          for (let t = 0, k = 0; t < Q - 1e-9; t += beat, k++) {
            if (k % 2 === 0) continue;
            const a = Math.max(vStart + S * t - P, bar.left), b = Math.min(vStart + S * (t + beat) - P, bar.right);
            if (b > a) out.push('<rect class="pg-shade" x="' + f1(a) + '" y="' + f1(staffTop - 8) + '" width="' + f1(b - a) + '" height="' + f1(yCounts + 6 - staffTop + 8) + '"/>');
          }
        }
        const preset = gridFor(m, show.grid);
        if (show.grid !== 'off' && show.grid !== 'bars') {
          countLabels(m, show.grid === 'beats' ? 'beats' : preset, show.countStyle).forEach((c) => {
            const x = vStart + S * c.t;
            if (!inBar(x)) return;
            out.push('<line class="pg-grid l' + c.level + '" x1="' + f1(x) + '" x2="' + f1(x) + '" y1="' + f1(staffTop - 6) + '" y2="' + f1(yCounts + 4) + '"/>');
          });
        }
      });

      // staff lines and header
      for (let i = 0; i < 5; i++) out.push('<line class="pg-line" x1="' + f1(x0) + '" x2="' + f1(x1) + '" y1="' + (staffTop + i * SP) + '" y2="' + (staffTop + i * SP) + '"/>');
      out.push('<line class="pg-line" x1="' + f1(x0) + '" x2="' + f1(x0) + '" y1="' + staffTop + '" y2="' + staffBot + '"/>');
      let hx = x0 + 6;
      out.push(glyph('gClef', hx, stepY(2)));
      hx += 30;
      const k = tune.key;
      if (k.fifths > 0) Object.keys(k.sig).forEach((L2) => { out.push(glyph('sharp', hx, stepY(SIG_STEPS.sharp[L2]))); hx += 10; });
      if (k.fifths < 0) Object.keys(k.sig).forEach((L2) => { out.push(glyph('flat', hx, stepY(SIG_STEPS.flat[L2]))); hx += 10; });
      if (sys.showMeter) {
        const m = sys.bars[0] ? sys.bars[0].measure.meter : tune.meter;
        hx += 4;
        if (m.symbol === 'C') out.push(glyph('timeCommon', hx, stepY(4)));
        else if (m.symbol === 'cut') out.push(glyph('timeCut', hx, stepY(4)));
        else {
          const digits = (n, y) => { const s = String(n); const w = 17; const start = hx + (s.length === 1 ? 0 : -3); s.split('').forEach((d, i) => out.push(glyph('time' + d, start + i * w * 0.9, y))); };
          digits(m.n, stepY(6)); digits(m.d, stepY(2));
        }
      }

      sys.bars.forEach((bar, bi) => {
        const m = bar.measure;
        const xOf = (on) => L.xOf(bar, on);
        // bar lines
        const rx = bar.right + bar.egress;
        if (m.repeatStart) {
          const lx = bi === 0 ? bar.left - 7 : bar.left;
          out.push('<rect class="pg-ink" x="' + f1(lx - 4) + '" y="' + staffTop + '" width="3.5" height="' + SP * 4 + '"/>');
          out.push('<line class="pg-line" x1="' + f1(lx + 1.5) + '" x2="' + f1(lx + 1.5) + '" y1="' + staffTop + '" y2="' + staffBot + '"/>');
          out.push('<circle class="pg-ink" cx="' + f1(lx + 5.5) + '" cy="' + stepY(3) + '" r="1.8"/><circle class="pg-ink" cx="' + f1(lx + 5.5) + '" cy="' + stepY(5) + '" r="1.8"/>');
        }
        if (m.repeatEnd) {
          out.push('<circle class="pg-ink" cx="' + f1(rx - 9) + '" cy="' + stepY(3) + '" r="1.8"/><circle class="pg-ink" cx="' + f1(rx - 9) + '" cy="' + stepY(5) + '" r="1.8"/>');
          out.push('<line class="pg-line" x1="' + f1(rx - 5) + '" x2="' + f1(rx - 5) + '" y1="' + staffTop + '" y2="' + staffBot + '"/>');
          out.push('<rect class="pg-ink" x="' + f1(rx - 2) + '" y="' + staffTop + '" width="3.5" height="' + SP * 4 + '"/>');
        } else if (m.endBar === '||' || m.endBar === '|]') {
          out.push('<line class="pg-line" x1="' + f1(rx - (m.endBar === '|]' ? 5 : 3)) + '" x2="' + f1(rx - (m.endBar === '|]' ? 5 : 3)) + '" y1="' + staffTop + '" y2="' + staffBot + '"/>');
          if (m.endBar === '|]') out.push('<rect class="pg-ink" x="' + f1(rx - 2) + '" y="' + staffTop + '" width="3.5" height="' + SP * 4 + '"/>');
          else out.push('<line class="pg-line" x1="' + f1(rx) + '" x2="' + f1(rx) + '" y1="' + staffTop + '" y2="' + staffBot + '"/>');
        } else out.push('<line class="pg-line" x1="' + f1(rx) + '" x2="' + f1(rx) + '" y1="' + staffTop + '" y2="' + staffBot + '"/>');
        if (m.endings) {
          const prevSame = bi > 0 && sys.bars[bi - 1].measure.endings && sys.bars[bi - 1].measure.endings.join() === m.endings.join();
          const ex = bar.left + 1;
          out.push('<path class="pg-endbr" d="M' + f1(ex) + ' ' + f1(staffTop - 4) + (prevSame ? ' M' : ' L') + f1(ex) + ' ' + f1(yEnding) + ' H' + f1(rx - 3) + '"/>');
          if (!prevSame) out.push('<text class="pg-endnum" x="' + f1(ex + 4) + '" y="' + f1(yEnding + 11) + '">' + m.endings.join(', ') + '.</text>');
        }
        if (show.barNumbers && bi === 0) out.push('<text class="pg-barno" x="' + f1(bar.left + 2) + '" y="' + f1(staffTop - 4) + '">' + m.number + '</text>');

        // chords
        if (show.chords) m.chords.forEach((c) => out.push('<text class="pg-chord" x="' + f1(xOf(c.onset) - 5) + '" y="' + f1(yChord) + '">' + esc(c.symbol) + '</text>'));

        // counts and pulse row (positions are timed even when hidden)
        const preset = gridFor(m, show.grid);
        if (show.counts) {
          countLabels(m, show.grid === 'off' || show.grid === 'bars' || show.grid === 'beats' ? (show.grid === 'beats' ? 'beats' : preset) : preset, show.countStyle).forEach((c) => {
            const x = bar.timeZero + S * c.t;
            if (x < bar.left + 0.5 || x > bar.right + 0.5 || !c.label) return;
            out.push('<text class="pg-count l' + c.level + '" x="' + f1(x) + '" y="' + f1(yCounts) + '">' + c.label + '</text>');
          });
        }
        const pulse = pulseFor(tune, m);
        if (show.pulse && pulse) {
          for (let k2 = 0; k2 < pulse.n; k2++) {
            const x = bar.timeZero + S * k2 * pulse.len;
            if (x < bar.left + 0.5) continue;
            out.push('<text class="pg-pulse" x="' + f1(x) + '" y="' + f1(yPulse) + '">' + (k2 + 1) + '</text>');
          }
        }

        // notes
        const items = [];
        m.events.forEach((ev) => {
          const ps = pieces(ev);
          let on = ev.onset;
          ps.forEach((pc, pi) => {
            const d = RR.mul(ev.dur, pc.frac);
            items.push({ ev, pc, onset: on, x: pc.wholeBar ? (bar.left + bar.right) / 2 : xOf(on), first: pi === 0, last: pi === ps.length - 1, tieNext: pi < ps.length - 1 || ev.tieStart });
            on = RR.add(on, d);
          });
        });
        // beam groups
        const groups = [];
        items.forEach((it) => {
          const beamable = it.ev.kind === 'note' && it.pc.w.flags > 0;
          const g = groups[groups.length - 1];
          if (beamable && g && g.id === it.ev.beamGroup && g.open) g.items.push(it);
          else groups.push({ id: it.ev.beamGroup, items: [it], open: beamable });
        });
        groups.forEach((g) => {
          const notes = g.items.filter((it) => it.ev.kind === 'note');
          if (!notes.length) return;
          const avg = notes.reduce((a, it) => a + staffStep(it.ev.pitch), 0) / notes.length;
          const up = avg < 4;
          notes.forEach((it) => { it.up = up; it.y = stepY(staffStep(it.ev.pitch)); it.sx = it.x + (up ? 5.9 : -5.9); });
          g.beamed = g.open && notes.length > 1;
          if (g.beamed) {
            const a = notes[0], b = notes[notes.length - 1];
            const ideal = (it) => it.y + (up ? -32 : 32);
            let slope = (ideal(b) - ideal(a)) / Math.max(1, b.sx - a.sx);
            slope = Math.max(-0.12, Math.min(0.12, slope));
            let y0 = ideal(a);
            const lineAt = (x) => y0 + slope * (x - a.sx);
            const maxBeams = Math.max(...notes.map((it) => it.pc.w.flags));
            const minLen = 24 + (maxBeams - 1) * 7.5;
            notes.forEach((it) => {
              const need = up ? it.y - minLen : it.y + minLen;
              const got = lineAt(it.sx);
              if (up && got > need) y0 -= got - need;
              if (!up && got < need) y0 += need - got;
            });
            notes.forEach((it) => { it.stemEnd = lineAt(it.sx); });
            g.lineAt = lineAt; g.notes = notes; g.up = up;
          } else notes.forEach((it) => { it.stemEnd = it.y + (up ? -33 : 33); });
        });
        // draw note items
        items.forEach((it, idx) => {
          const ev = it.ev, w = it.pc.w;
          const on = ev.id;
          if (ev.kind === 'rest') {
            if (ev.invisible) return;
            const restName = it.pc.wholeBar || w.head === 'Whole' ? 'restWhole' : w.head === 'Half' ? 'restHalf' : w.flags === 0 ? 'restQuarter' : w.flags === 1 ? 'rest8' : w.flags === 2 ? 'rest16' : 'rest32';
            const ry = restName === 'restWhole' ? stepY(6) : restName === 'restHalf' ? stepY(4) : stepY(4);
            out.push('<g class="pg-ev" data-id="' + on + '">' + glyph(restName, it.x - 5, ry) + (w.dots ? glyph('dot', it.x + 9, stepY(5)) : '') + '</g>');
            return;
          }
          const d = staffStep(ev.pitch), y = it.y;
          let g = '<g class="pg-ev' + (ev.pitch && ev.pitch.step ? '' : '') + '" data-id="' + on + '">';
          for (let Lr = -2; Lr >= d; Lr -= 2) g += '<line class="pg-line" x1="' + f1(it.x - 9.5) + '" x2="' + f1(it.x + 9.5) + '" y1="' + stepY(Lr) + '" y2="' + stepY(Lr) + '"/>';
          for (let Lr = 10; Lr <= d; Lr += 2) g += '<line class="pg-line" x1="' + f1(it.x - 9.5) + '" x2="' + f1(it.x + 9.5) + '" y1="' + stepY(Lr) + '" y2="' + stepY(Lr) + '"/>';
          if (it.first && ev.pitch.shownAcc !== null && ev.pitch.shownAcc !== undefined) {
            const a = ev.pitch.shownAcc;
            g += glyph(a > 0 ? 'sharp' : a < 0 ? 'flat' : 'natural', it.x - 15, y);
          }
          if (it.first && ev.grace) ev.grace.pitches.forEach((gp, gi) => {
            const gx = it.x - 16 - (ev.grace.pitches.length - 1 - gi) * 7 - (ev.pitch.shownAcc != null ? 9 : 0);
            const gy = stepY(staffStep(gp));
            g += '<g class="pg-grace">' + glyph('headBlack', gx - 3.5, gy, SP / (GLYPH_UPM / 4) * 0.62) + '<line class="pg-stem" x1="' + f1(gx + 3.2) + '" x2="' + f1(gx + 3.2) + '" y1="' + f1(gy) + '" y2="' + f1(gy - 20) + '"/></g>';
          });
          g += glyph('head' + w.head, it.x - 6.3, y);
          if (w.dots) g += glyph('dot', it.x + 10, d % 2 === 0 ? y - SP / 2 : y);
          if (w.head !== 'Whole') {
            g += '<line class="pg-stem" x1="' + f1(it.sx) + '" x2="' + f1(it.sx) + '" y1="' + f1(y + (it.up ? -1 : 1)) + '" y2="' + f1(it.stemEnd) + '"/>';
            const grp = groups.find((gg) => gg.items.includes(it));
            if (w.flags && !(grp && grp.beamed)) g += glyph('flag' + (w.flags === 1 ? '8' : w.flags === 2 ? '16' : '32') + (it.up ? 'Up' : 'Down'), it.sx - 0.6, it.stemEnd);
          }
          if (ev.deco) ev.deco.forEach((dc, di) => {
            const dy = Math.min(staffTop - 10, it.up ? it.stemEnd - 8 : y - 12) - di * 12;
            if (dc === 'upbow') g += glyph('upBow', it.x - 3.6, dy, 0.029);
            else if (dc === 'downbow') g += glyph('downBow', it.x - 5.3, dy, 0.034);
            else g += '<text class="pg-deco" x="' + f1(it.x) + '" y="' + f1(dy) + '">' + ({ roll: '~', trill: 'tr', staccato: '·', fermata: '𝄐', mordent: '𝆔', accent: '>' }[dc] || '') + '</text>';
          });
          if (it.tieNext) {
            const nxt = items[idx + 1] && items[idx + 1].ev.kind === 'note' ? items[idx + 1] : null;
            const tx2 = nxt ? nxt.x - 5 : rx + 6;
            const ty = y + (it.up ? 7 : -7), bow = it.up ? 6 : -6;
            g += '<path class="pg-tie" d="M' + f1(it.x + 5) + ' ' + f1(ty) + ' Q' + f1((it.x + tx2) / 2) + ' ' + f1(ty + bow) + ' ' + f1(tx2) + ' ' + f1(ty) + '"/>';
          }
          if (show.names && it.first && !ev.tieStop) {
            g += '<text class="pg-name" x="' + f1(it.x) + '" y="' + f1(yNames) + '">' + ev.pitch.step + ABC.accText(ev.pitch.alter) + (show.octave ? ev.pitch.octave : '') + '</text>';
          }
          g += '</g>';
          out.push(g);
          if (it.first) noteX[on] = it.x;
        });
        // beams
        groups.filter((g) => g.beamed).forEach((g) => {
          const ns = g.notes, dir = g.up ? 1 : -1;
          const beamAt = (lvl, xa, xb) => {
            const off = (lvl - 1) * 7.5 * dir;
            const ya = g.lineAt(xa) + off, yb = g.lineAt(xb) + off;
            const t = 4.6 * dir;
            return '<path class="pg-ink" d="M' + f1(xa) + ' ' + f1(ya) + ' L' + f1(xb) + ' ' + f1(yb) + ' L' + f1(xb) + ' ' + f1(yb + t) + ' L' + f1(xa) + ' ' + f1(ya + t) + ' Z"/>';
          };
          out.push(beamAt(1, ns[0].sx - (g.up ? 0.6 : 0), ns[ns.length - 1].sx + (g.up ? 0.6 : 0)));
          const maxL = Math.max(...ns.map((n) => n.pc.w.flags));
          for (let lvl = 2; lvl <= maxL; lvl++) {
            let i = 0;
            while (i < ns.length) {
              if (ns[i].pc.w.flags < lvl) { i++; continue; }
              let j = i; while (j + 1 < ns.length && ns[j + 1].pc.w.flags >= lvl) j++;
              if (j > i) out.push(beamAt(lvl, ns[i].sx, ns[j].sx));
              else {
                const toLeft = i > 0 && (i === ns.length - 1 || ns[i - 1].pc.w.flags < ns[i + 1].pc.w.flags ? true : i === ns.length - 1);
                const stub = Math.min(10, S * L.gap * 0.45);
                out.push(toLeft ? beamAt(lvl, ns[i].sx - stub, ns[i].sx) : beamAt(lvl, ns[i].sx, ns[i].sx + stub));
              }
              i = j + 1;
            }
          }
          // tuplet number
          const tu = ns[0].ev.tuplet;
          if (tu && ns.every((n) => n.ev.tuplet && n.ev.tuplet.id === tu.id)) {
            const mx = (ns[0].sx + ns[ns.length - 1].sx) / 2;
            out.push('<text class="pg-tuplet" x="' + f1(mx) + '" y="' + f1(g.lineAt(mx) + (g.up ? -6 : 16)) + '">' + tu.p + '</text>');
          }
        });
        // unbeamed tuplets get a number too
        const seen = {};
        items.forEach((it) => {
          const tu = it.ev.tuplet;
          if (!tu || seen[tu.id] || groups.some((g) => g.beamed && g.notes.includes(it))) return;
          seen[tu.id] = true;
          out.push('<text class="pg-tuplet" x="' + f1(it.x + 8) + '" y="' + f1(staffTop - 10) + '">' + tu.p + '</text>');
        });
      });
      out.push('</g>');
    });
    return { svg: '<svg class="pg-svg" xmlns="http://www.w3.org/2000/svg" width="' + L.W + '" height="' + L.height + '" viewBox="0 0 ' + L.W + ' ' + L.height + '">' + out.join('') + '</svg>', noteX };
  }

  /* Notes to play, with repeats taken, as an exercise the shared clock can run. Clicks fall on the felt beat. */
  function toExercise(tune, range) {
    let order = ABC.playOrder(tune);
    if (range) { order = []; for (let i = range.from; i <= range.to; i++) order.push(i); }
    const m0 = tune.measures[order[0]] || tune.measures[0];
    const compound = isCompound(m0.meter);
    const click = compound ? 1.5 : (m0.meter.d === 2 ? 1 : 1);   // quarter-note clicks, dotted-quarter in jig time
    const clicksPerBar = Math.round(RR.num(m0.Q) / click);
    const notes = [];
    let t = m0.pickup ? RR.num(m0.Q) - RR.num(m0.dur) : 0;   // a pickup starts late in the first bar
    order.forEach((mi) => {
      const m = tune.measures[mi];
      m.events.forEach((ev) => {
        if (ev.kind === 'note') {
          if (ev.tieStop && notes.length && notes[notes.length - 1].midi === ev.pitch.midi && notes[notes.length - 1].open) {
            notes[notes.length - 1].dur += RR.num(ev.dur) / click;
          } else notes.push({ idx: notes.length, midi: ev.pitch.midi, beat: (t + RR.num(ev.onset)) / click, dur: RR.num(ev.dur) / click, id: ev.id, note: ev, open: false });
          notes[notes.length - 1].open = !!ev.tieStart;
        }
      });
      t += RR.num(m.dur);
    });
    notes.forEach((n, i) => { n.idx = i; });
    const last = notes[notes.length - 1];
    const totalBeats = last ? Math.ceil((last.beat + last.dur) / clicksPerBar - 1e-9) * clicksPerBar : clicksPerBar;
    return { notes, strokes: notes.map((n, i) => ({ from: i, to: i, down: i % 2 === 0 })), totalBeats, rhythm: { beats: clicksPerBar, offsets: [0] }, clickQuarters: click };
  }

  return { layout, render, toExercise, pieces, countLabels, SYS_H, P, MIN_SPACING };
})();

if (typeof module !== 'undefined') module.exports = { PulseGrid };
