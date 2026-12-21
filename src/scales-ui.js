'use strict';
/* The Scales screen: fingerboard, stave, play-along, and the notes about the key. */

function beatDots(host, n, on, label) {
  let h = label ? '<span class="count">' + esc(label) + '</span>' : '';
  for (let i = 0; i < n; i++) h += '<i class="' + (i === on ? 'on' : '') + (i === 0 ? ' first' : '') + '"></i>';
  host.innerHTML = h;
}

const ScalesUI = (() => {
  const S = Store.data.settings;
  let key, seq, ex, fb, chords, rangeOpts, range, bowing, droneSig = '', hintTimer = null;
  let staves = [], sig = '', activeMidi = null, activeIdx = null;

  function compute() {
    key = keyById(S.keyId);
    S.keyId = key.id;
    chords = key.mode.chordDegrees.map((d) => chordInfo(key, d));
    if (!key.mode.chordDegrees.includes(S.chordDegree)) S.chordDegree = 0;
    const rootDeg = S.pattern === 'arpeggio' ? S.chordDegree : 0;
    rangeOpts = rangeOptions(lowestMidiOfDegree(key, rootDeg));
    if (S.pattern === 'thirds') rangeOpts[3].ok = false;      // thirds run within the octave(s)
    const want = S.pattern === 'arpeggio' ? (S.arpRange || 'oct1') : S.range;
    range = rangeOpts.some((o) => o.id === want && o.ok) ? want : rangeOpts[0].id;
    const R = RHYTHMS[S.rhythm] || RHYTHMS.slow;
    S.rhythm = R.id;
    bowing = R.bowings.some((b) => b.id === S.bowing) ? S.bowing : R.bowings[0].id;
    seq = buildSequence(key, S.pattern, range, rootDeg);
    ex = buildExercise(seq, S.rhythm, bowing);
  }
  /* Everything that decides which notes are played and when. If this is unchanged, playback carries on untouched. */
  function signature() {
    return [key.id, S.pattern, S.pattern === 'arpeggio' ? S.chordDegree : 0, range, S.rhythm, bowing].join('|');
  }
  function playing() { return Transport.st.running && Transport.st.mode === 'exercise'; }
  function meterOf(e) { return { beats: e.rhythm.beats, sub: 1, swing: false }; }

  function markers() {
    const inSeq = new Set(seq.map((n) => n.midi));
    const rootDeg = S.pattern === 'arpeggio' ? S.chordDegree : 0;
    const out = [];
    allNotes(key).forEach((n) => {
      positionsFor(n).forEach((p) => {
        const live = inSeq.has(n.midi);
        if (!p.primary && (!live || !S.showAlt)) return;
        out.push({
          midi: n.midi, string: p.string, offset: p.offset, alt: !p.primary,
          role: !live ? 'dim' : n.degree === rootDeg ? 'tonic' : 'note',
          label: S.labelMode === 'finger' ? String(p.finger) : S.labelMode === 'degree' ? String(n.degree + 1) : n.name,
          title: n.name + ', ' + fingerText(p),
        });
      });
    });
    return out;
  }

  /* The one line under the fingerboard: a pointer for this key, or what was just tapped. */
  function defaultHint() {
    if (S.pattern === 'arpeggio') {
      const c = chords.find((x) => x.rootDegree === S.chordDegree) || chords[0];
      return c.longName + ' chord: ' + c.spelled;
    }
    if (S.pattern === 'thirds') return 'Thirds skip a note: 1 to 3, 2 to 4, 3 to 5';
    return fingerPattern(key).short;
  }
  function hint(text, ms) {
    clearTimeout(hintTimer);
    $('#tapline').textContent = text;
    if (ms) hintTimer = setTimeout(() => { $('#tapline').textContent = defaultHint(); }, ms);
  }

  function renderAbout() {
    $('#about-title').textContent = 'About ' + key.name;
    $('#sheet-about-title').textContent = key.name;
    let h = '<p>' + esc(key.mode.blurb) + '</p>';
    if (key.mode.id === 'major') {
      const d = key.degrees;
      h += '<p>The same finger pattern also gives you <b>' + noteName(d[1]) + ' dorian</b>, <b>' + noteName(d[4]) + ' mixolydian</b> and <b>' + noteName(d[5]) + ' minor</b>. Only the home note changes.</p>';
    } else {
      h += '<p>It uses the same notes as <b>' + esc(key.parentName) + '</b>, so the fingers sit in the same places. Only the home note changes: here it is <b>' + noteName(key.tonic) + '</b>.</p>';
    }
    h += '<p>' + signatureText(key) + '. Backing chords you will hear most: <b>' + chords.map((c) => esc(c.name)).join(', ') + '</b>.</p>';
    const tunes = TUNES[key.id];
    if (tunes) h += '<div><p>Tunes usually played in ' + esc(key.name) + ':</p><ul class="tunes">' + tunes.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul></div>';
    $('#about-body').innerHTML = h;

    const fp = fingerPattern(key);
    $('#finger-tips').innerHTML = fp.tips.map((t) => '<li>' + esc(t) + '</li>').join('');
    let rows = '<div class="frow fhead"><b></b>' + ['open', '1st', '2nd', '3rd', '4th'].map((t) => '<div class="fcell">' + t + '</div>').join('') + '</div>';
    fp.perString.forEach((ps) => {
      rows += '<div class="frow"><b>' + ps.string + '</b>';
      for (let f = 0; f <= 4; f++) {
        const c = ps.cells.find((x) => x.finger === f);
        rows += c
          ? '<div class="fcell' + (c.degree === 0 ? ' tonic' : '') + '"><b>' + esc(c.name) + '</b><i>' + (c.qual || '&nbsp;') + '</i></div>'
          : '<div class="fcell"><b>&middot;</b><i>&nbsp;</i></div>';
      }
      rows += '</div>';
    });
    $('#finger-rows').innerHTML = rows;
  }

  function applyDrone() {
    let want = [];
    if (S.drone !== 'off') {
      const t = lowestMidiOfDegree(key, 0);
      want = S.drone === 'fifth' ? [t, t + 7] : [t];
    }
    const s = want.join(',');
    if (s === droneSig) return;
    droneSig = s;
    if (want.length) Sound.startDrone(want); else Sound.stopDrone();
    App.refreshWake();
  }

  function render() {
    compute();
    const newSig = signature();
    const changed = newSig !== sig;
    sig = newSig;
    if (changed && playing()) {
      // Keep going: the transport clicks out the bar, then starts the new pattern on the next bar line.
      activeMidi = activeIdx = null;
      Transport.swap(ex, meterOf(ex));
    }
    const set = (prop) => (id) => { S[prop] = id; Store.save(); render(); };
    $('#top-key-name').textContent = key.name;
    $('#top-key-sig').textContent = key.sharps.length ? key.sharps.map((l) => l + '♯').join(' ') : key.flats.length ? key.flats.map((l) => l + '♭').join(' ') : 'no ♯ or ♭';
    choice($('#seg-pattern'), [{ id: 'scale', label: 'Scale' }, { id: 'arpeggio', label: 'Arpeggio' }, { id: 'thirds', label: 'Thirds' }], S.pattern, set('pattern'));
    fb.render(markers());
    fb.setActive(activeMidi);
    $('#dots-toggle').textContent = { name: 'Names', finger: 'Fingers', degree: 'Steps 1–7' }[S.labelMode] || 'Names';
    renderRow2();
    if (changed || !staves.length) {
      hint(defaultHint());
      drawStaves();
      renderAbout();
    }
    choice($('#chips-rhythm'), Object.keys(RHYTHMS).map((id) => ({ id, label: RHYTHMS[id].label })), S.rhythm, set('rhythm'));
    const arpOpts = rangeOptions(lowestMidiOfDegree(key, S.chordDegree)).filter((o) => o.ok);
    $('#arp-range-field').hidden = S.pattern !== 'arpeggio' || arpOpts.length < 2;
    choice($('#chips-arp-range'), arpOpts.map((o) => ({ id: o.id, label: { oct1: arpOpts.length > 2 ? 'Low' : 'One octave', oct2: 'High', two: 'Both', full: 'All' }[o.id], title: o.title })), range, (id) => { S.arpRange = id; Store.save(); render(); });
    $('#sw-alt').checked = !!S.showAlt;
    $('#play-opts-cap').textContent = ex.rhythm.short;
    choice($('#chips-bowing'), ex.rhythm.bowings, bowing, set('bowing'));
    const home = noteName(key.tonic);
    choice($('#chips-drone'), [{ id: 'off', label: 'Off' }, { id: 'tonic', label: home }, { id: 'fifth', label: home + ' + ' + noteName(key.degrees[4]) }], S.drone, (id) => { S.drone = id; render(); });
    $('#sw-loop').checked = S.loop;
    $('#sw-click').checked = S.clickOn;
    $('#sw-listen').checked = !!S.listen;
    if (!playing()) beatDots($('#s-dots'), ex.rhythm.beats, -1);
    applyDrone();
  }

  function drawStaves() {
    const mini = $('#staff-mini');
    const bow = ex.bowing.groups.some((g) => g > 1) || !!ex.bowing.lead;
    staves = [renderStaff($('#staff'), key, ex, { bow: true }), renderStaff(mini, key, ex, { compact: true, bow, scale: 0.78, minWidth: mini.clientWidth - 10 })];
    staves.forEach((s) => s.setActive(activeIdx));
  }

  async function togglePlay() {
    if (playing()) { Transport.stop(); return; }
    if (S.listen) {
      const r = await Listen.start();
      if (!r.ok) { hint(r.msg, 8000); return; }
      Listen.owner = 'scales';
      fb.clearFlash();
      Listen.onResult((res) => {
        const cls = res.status === 'good' ? 'good' : res.status === 'sharp' ? 'sharp' : res.status === 'flat' ? 'flat' : 'bad';
        fb.flash(res.midi, cls, 1600);
        staves.forEach((s) => s.mark && s.mark(res.idx, cls));
        hint(Listen.advice(res), 2500);
      });
      hint('Listening. Play along with the clicks.', 3000);
    }
    Transport.st.notesOn = !S.listen;
    Transport.st.meter = meterOf(ex);
    Transport.st.loop = S.loop;
    Transport.st.clickOn = S.clickOn;
    Transport.start('exercise', ex);
  }
  /* The second row: octave choices for a scale or thirds, chord choices for an arpeggio. Always the same height. */
  function renderRow2() {
    const host = $('#scales-row2');
    let items, current, cap;
    if (S.pattern === 'arpeggio') {
      cap = 'Chord';
      items = chords.map((c) => ({ id: String(c.rootDegree), label: c.name, title: 'Arpeggio of ' + c.longName }));
      current = String(S.chordDegree);
    } else {
      cap = 'Octave';
      const ok = rangeOpts.filter((o) => o.ok);
      const two = ok.some((o) => o.id === 'two');
      items = ok.map((o) => ({ id: o.id, label: { oct1: two ? 'Low' : 'One', oct2: 'High', two: 'Both', full: ok.length > 3 ? 'All' : 'All notes' }[o.id], title: o.title }));
      current = range;
    }
    host.setAttribute('aria-label', cap);
    host.innerHTML = '<span class="row2-cap">' + cap + '</span>' + items.map((it) => '<button type="button" data-id="' + it.id + '" aria-pressed="' + (it.id === current) + '" aria-label="' + esc(it.title) + '">' + esc(it.label) + '</button>').join('');
  }

  function setDrawer(open) {
    $('#play-drawer').hidden = !open;
    $('#play-opts').setAttribute('aria-expanded', String(open));
  }
  function setActive(midi, idx) {
    activeMidi = midi; activeIdx = idx;
    fb.setActive(midi);
    staves.forEach((s) => s.setActive(idx));
  }

  function init() {
    S.drone = 'off';
    fb = createFingerboard($('#fb'), (midi, string) => {
      const n = noteFromMidi(key, midi);
      if (!n) return;
      const pos = positionsFor(n).find((p) => p.string === string) || positionsFor(n)[0];
      Sound.tone(midi, 0.9);
      hint(n.name + ': ' + fingerShort(pos), 3500);
      if (Transport.st.running) return;
      fb.setActive(midi);
      setTimeout(() => { if (!Transport.st.running) fb.setActive(null); }, 900);
    });
    const glyphSvg = (g) => '<svg viewBox="' + g.box[0] + ' ' + (-g.box[3]) + ' ' + (g.box[2] - g.box[0]) + ' ' + (g.box[3] - g.box[1]) + '" aria-hidden="true"><path d="' + g.d + '" transform="scale(1 -1)"/></svg>';
    $('#bowkey-down').innerHTML = glyphSvg(GLYPHS.downBow);
    $('#bowkey-up').innerHTML = glyphSvg(GLYPHS.upBow);
    $('#scales-row2').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-id]');
      if (!b) return;
      if (S.pattern === 'arpeggio') S.chordDegree = Number(b.getAttribute('data-id')); else S.range = b.getAttribute('data-id');
      Store.save(); render();
    });
    $('#dots-toggle').addEventListener('click', () => {
      const order = ['name', 'finger', 'degree'];
      S.labelMode = order[(order.indexOf(S.labelMode) + 1) % order.length];
      Store.save(); render();
    });
    $('#sw-alt').addEventListener('change', (e) => { S.showAlt = e.target.checked; Store.save(); render(); });
    $('#tempo-read').addEventListener('click', () => App.openMetro());
    $('#top-key').addEventListener('click', () => App.pickKey(S.keyId, (id) => { S.keyId = id; Store.save(); render(); EarUI.keyChanged(); }));
    $('#play-btn').addEventListener('click', togglePlay);
    $('#play-opts').addEventListener('click', () => setDrawer($('#play-drawer').hidden));
    $('#play-drawer-close').addEventListener('click', () => setDrawer(false));
    $('#sw-listen').addEventListener('change', (e) => { S.listen = e.target.checked; Store.save(); if (playing()) { Transport.stop(); } });
    $('#sw-loop').addEventListener('change', (e) => { S.loop = e.target.checked; Transport.st.loop = S.loop; Store.save(); });
    $('#sw-click').addEventListener('change', (e) => { S.clickOn = e.target.checked; if (Transport.st.mode === 'exercise') Transport.st.clickOn = S.clickOn; Store.save(); });
    holdRepeat($('#tempo-down'), () => Transport.setBpm(Transport.st.bpm - 2));
    holdRepeat($('#tempo-up'), () => Transport.setBpm(Transport.st.bpm + 2));
    Transport.on('tempo', (bpm) => { $('#tempo-val').textContent = bpm; });
    Transport.on('note', (e) => {
      if (Transport.st.mode !== 'exercise') return;
      setActive(e.midi, e.idx);
      if (Listen.active && ex.notes[e.idx]) {
        const n = ex.notes[e.idx];
        Listen.expect({ idx: e.idx, midi: e.midi, name: n.note.name, t0: e.time, t1: e.time + n.dur * 60 / Transport.st.bpm });
      }
    });
    Transport.on('beat', (e) => {
      if (Transport.st.mode !== 'exercise') return;
      if (e.countIn) setActive(null, null);
      beatDots($('#s-dots'), Transport.st.meter.beats, e.beatInBar, e.countIn ? 'Ready ' + e.left : '');
      $('#play-text').textContent = e.countIn ? 'Ready ' + e.left : 'Stop';
    });
    Transport.on('state', (st) => {
      const on = st.running && st.mode === 'exercise';
      $('#play-btn').classList.toggle('playing', on);
      $('#play-text').textContent = on ? 'Stop' : 'Play';
      if (!on) {
        if (Listen.active && Listen.owner === 'scales') { Listen.stop(); const s = Listen.summary(); if (s) hint(s, 20000); }
        setActive(null, null);
        if (ex) beatDots($('#s-dots'), ex.rhythm.beats, -1);
      }
    });
    render();
  }

  return { init, render, show: drawStaves, closeDrawer: () => setDrawer(false), get key() { return key; } };
})();
