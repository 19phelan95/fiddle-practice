'use strict';
/* The Scales screen: fingerboard, stave, play-along, and the notes about the key. */

function beatDots(host, n, on, label) {
  let h = label ? '<span class="count">' + esc(label) + '</span>' : '';
  for (let i = 0; i < n; i++) h += '<i class="' + (i === on ? 'on' : '') + (i === 0 ? ' first' : '') + '"></i>';
  host.innerHTML = h;
}

const ScalesUI = (() => {
  const S = Store.data.settings;
  let key, seq, ex, fb, staff, chords, rangeOpts, range, bowing, droneSig = '', tapTimer = null;

  function compute() {
    key = keyById(S.keyId);
    S.keyId = key.id;
    chords = key.mode.chordDegrees.map((d) => chordInfo(key, d));
    if (!key.mode.chordDegrees.includes(S.chordDegree)) S.chordDegree = 0;
    const rootDeg = S.pattern === 'arpeggio' ? S.chordDegree : 0;
    rangeOpts = rangeOptions(lowestMidiOfDegree(key, rootDeg));
    if (S.pattern === 'thirds') rangeOpts = rangeOpts.filter((o) => o.id !== 'full');
    range = rangeOpts.some((o) => o.id === S.range) ? S.range : rangeOpts[0].id;
    const R = RHYTHMS[S.rhythm] || RHYTHMS.slow;
    S.rhythm = R.id;
    bowing = R.bowings.some((b) => b.id === S.bowing) ? S.bowing : R.bowings[0].id;
    seq = buildSequence(key, S.pattern, range, rootDeg);
    ex = buildExercise(seq, S.rhythm, bowing);
  }

  function markers() {
    const inSeq = new Set(seq.map((n) => n.midi));
    const rootDeg = S.pattern === 'arpeggio' ? S.chordDegree : 0;
    const out = [];
    allNotes(key).forEach((n) => {
      positionsFor(n).forEach((p) => {
        const active = inSeq.has(n.midi);
        if (!active && !p.primary) return;
        out.push({
          midi: n.midi, string: p.string, offset: p.offset, alt: !p.primary,
          role: !active ? 'dim' : n.degree === rootDeg ? 'tonic' : 'note',
          label: S.labelMode === 'finger' ? String(p.finger) : S.labelMode === 'degree' ? String(n.degree + 1) : n.name,
          title: n.name + ', ' + fingerText(p),
        });
      });
    });
    return out;
  }

  function defaultTapline() {
    if (S.pattern === 'arpeggio') {
      const c = chords.find((x) => x.rootDegree === S.chordDegree) || chords[0];
      return 'The ' + c.longName + ' chord is ' + c.spelled + '. Tap any dot to hear it.';
    }
    if (S.pattern === 'thirds') return 'Thirds skip a note each time: 1 to 3, 2 to 4, 3 to 5. Tap any dot to hear it.';
    return 'Green dots are the home note. Tap any dot to hear it.';
  }

  function renderFingers() {
    const fp = fingerPattern(key);
    $('#finger-tips').innerHTML = fp.tips.map((t) => '<li>' + esc(t) + '</li>').join('');
    let h = '<div class="frow fhead"><b></b>' + ['open', '1st', '2nd', '3rd', '4th'].map((t) => '<div class="fcell">' + t + '</div>').join('') + '</div>';
    fp.perString.forEach((ps) => {
      h += '<div class="frow"><b>' + ps.string + '</b>';
      for (let f = 0; f <= 4; f++) {
        const c = ps.cells.find((x) => x.finger === f);
        h += c
          ? '<div class="fcell' + (c.degree === 0 ? ' tonic' : '') + '"><b>' + esc(c.name) + '</b><i>' + (c.qual || '&nbsp;') + '</i></div>'
          : '<div class="fcell"><b>&middot;</b><i>&nbsp;</i></div>';
      }
      h += '</div>';
    });
    $('#finger-rows').innerHTML = h;
  }

  function renderAbout() {
    $('#about-title').textContent = 'About ' + key.name;
    let h = '<p>' + esc(key.mode.blurb) + '</p>';
    if (key.mode.id === 'major') {
      const d = key.degrees;
      h += '<p>The same finger pattern also gives you <b>' + noteName(d[1]) + ' dorian</b>, <b>' + noteName(d[4]) + ' mixolydian</b> and <b>' + noteName(d[5]) + ' minor</b>. Only the home note changes.</p>';
    } else {
      h += '<p>It uses the same notes as <b>' + esc(key.parentName) + '</b>, so the fingers sit in the same places. Only the home note changes: here it is <b>' + noteName(key.tonic) + '</b>.</p>';
    }
    h += '<p>Backing chords you will hear most: <b>' + chords.map((c) => esc(c.name)).join(', ') + '</b>.</p>';
    const tunes = TUNES[key.id];
    if (tunes) h += '<div><p>Tunes usually played in ' + esc(key.name) + ':</p><ul class="tunes">' + tunes.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul></div>';
    $('#about-body').innerHTML = h;
  }

  function applyDrone() {
    let want = [];
    if (S.drone !== 'off') {
      const t = lowestMidiOfDegree(key, 0);
      want = S.drone === 'fifth' ? [t, t + 7] : [t];
    }
    const sig = want.join(',');
    if (sig === droneSig) return;
    droneSig = sig;
    if (want.length) Sound.startDrone(want); else Sound.stopDrone();
    App.refreshWake();
  }

  function render() {
    if (Transport.st.running && Transport.st.mode === 'exercise') Transport.stop();
    compute();
    const set = (prop) => (id) => { S[prop] = id; Store.save(); render(); };
    $('#key-name').textContent = key.name;
    $('#key-sig').textContent = signatureText(key);
    choice($('#seg-pattern'), [{ id: 'scale', label: 'Scale' }, { id: 'arpeggio', label: 'Arpeggio' }, { id: 'thirds', label: 'Thirds' }], S.pattern, set('pattern'));
    const cc = $('#chips-chord');
    cc.hidden = S.pattern !== 'arpeggio';
    choice(cc, chords.map((c) => ({ id: String(c.rootDegree), label: c.name })), String(S.chordDegree), (id) => { S.chordDegree = Number(id); Store.save(); render(); });
    fb.render(markers());
    choice($('#seg-label'), [{ id: 'name', label: 'Note names' }, { id: 'finger', label: 'Fingers' }, { id: 'degree', label: 'Steps 1–7' }], S.labelMode, set('labelMode'));
    $('#tapline').textContent = defaultTapline();
    staff = renderStaff($('#staff'), key, ex);
    choice($('#chips-range'), rangeOpts, range, set('range'));
    choice($('#chips-rhythm'), Object.keys(RHYTHMS).map((id) => ({ id, label: RHYTHMS[id].label })), S.rhythm, set('rhythm'));
    $('#rhythm-hint').textContent = ex.rhythm.hint;
    choice($('#chips-bowing'), ex.rhythm.bowings, bowing, set('bowing'));
    choice($('#chips-drone'), [{ id: 'off', label: 'Off' }, { id: 'tonic', label: noteName(key.tonic) + ' (home note)' }, { id: 'fifth', label: noteName(key.tonic) + ' and its 5th' }], S.drone, (id) => { S.drone = id; render(); });
    $('#sw-loop').checked = S.loop;
    $('#sw-click').checked = S.clickOn;
    renderFingers();
    renderAbout();
    beatDots($('#s-dots'), ex.rhythm.beats, -1);
    applyDrone();
  }

  function togglePlay() {
    if (Transport.st.running && Transport.st.mode === 'exercise') { Transport.stop(); return; }
    Transport.st.meter = { beats: ex.rhythm.beats, sub: 1, swing: false };
    Transport.st.loop = S.loop;
    Transport.st.clickOn = S.clickOn;
    Transport.start('exercise', ex);
  }

  function init() {
    S.drone = 'off';
    fb = createFingerboard($('#fb'), (midi, string) => {
      const n = noteFromMidi(key, midi);
      if (!n) return;
      const pos = positionsFor(n).find((p) => p.string === string) || positionsFor(n)[0];
      Sound.tone(midi, 0.9);
      $('#tapline').textContent = n.name + ': ' + fingerText(pos) + '.';
      if (Transport.st.running) return;
      fb.setActive(midi);
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => { if (!Transport.st.running) fb.setActive(null); }, 900);
    });
    const glyphSvg = (g) => '<svg viewBox="' + g.box[0] + ' ' + (-g.box[3]) + ' ' + (g.box[2] - g.box[0]) + ' ' + (g.box[3] - g.box[1]) + '" aria-hidden="true"><path d="' + g.d + '" transform="scale(1 -1)"/></svg>';
    $('#bowkey-down').innerHTML = glyphSvg(GLYPHS.downBow);
    $('#bowkey-up').innerHTML = glyphSvg(GLYPHS.upBow);
    $('#key-btn').addEventListener('click', () => App.pickKey(S.keyId, (id) => { S.keyId = id; Store.save(); render(); EarUI.keyChanged(); }));
    $('#play-btn').addEventListener('click', togglePlay);
    $('#sw-loop').addEventListener('change', (e) => { S.loop = e.target.checked; Transport.st.loop = S.loop; Store.save(); });
    $('#sw-click').addEventListener('change', (e) => { S.clickOn = e.target.checked; if (Transport.st.mode === 'exercise') Transport.st.clickOn = S.clickOn; Store.save(); });
    holdRepeat($('#tempo-down'), () => Transport.setBpm(Transport.st.bpm - 2));
    holdRepeat($('#tempo-up'), () => Transport.setBpm(Transport.st.bpm + 2));
    Transport.on('tempo', (bpm) => { $('#tempo-val').textContent = bpm; });
    Transport.on('note', (e) => { fb.setActive(e.midi); if (staff) staff.setActive(e.idx); });
    Transport.on('beat', (e) => {
      if (Transport.st.mode !== 'exercise') return;
      beatDots($('#s-dots'), Transport.st.meter.beats, e.beatInBar, e.countIn ? 'Ready ' + e.left : '');
      $('#play-text').textContent = e.countIn ? 'Ready ' + e.left : 'Stop';
    });
    Transport.on('state', (st) => {
      const playing = st.running && st.mode === 'exercise';
      $('#play-btn').classList.toggle('playing', playing);
      $('#play-text').textContent = playing ? 'Stop' : 'Play';
      if (!playing) {
        fb.setActive(null);
        if (staff) staff.setActive(null);
        if (ex) beatDots($('#s-dots'), ex.rhythm.beats, -1);
      }
    });
    render();
  }

  return { init, render, get key() { return key; } };
})();
