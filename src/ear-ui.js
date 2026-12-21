'use strict';
/* Ear training: hear the home note, then a mystery note, and tap the mystery note on the fingerboard. */

const EarUI = (() => {
  const S = Store.data.settings;
  const LEVELS = [{ id: 'five', label: 'First five' }, { id: 'octave', label: 'One octave' }, { id: 'all', label: 'All notes' }];
  const LABELS = [{ id: 'name', label: 'Names' }, { id: 'finger', label: 'Fingers' }, { id: 'none', label: 'Blank' }];
  const INTRO = 'Tap New note to hear a mystery note';
  let fb, key, pool = [], home = 62, target = null, lastTarget = null, tries = 0, answered = true;
  let asked = 0, right = 0, streak = 0, replay = null, stave = null;

  function buildPool() {
    key = keyById(S.keyId);
    home = lowestMidiOfDegree(key, 0);
    const all = allNotes(key);
    pool = S.earLevel === 'all' ? all : all.filter((n) => n.midi >= home && n.midi <= home + (S.earLevel === 'octave' ? 12 : 7));
  }
  function msg(text, cls) {
    const el = $('#ear-msg');
    el.textContent = text;
    el.className = 'strip-hint ear-msg' + (cls ? ' ' + cls : '');
  }
  function best() { return Store.data.ear.best[S.earLevel] || 0; }
  function score() {
    $('#ear-score').textContent = right + ' of ' + asked;
    $('#ear-streak').textContent = streak;
    $('#ear-best').textContent = best();
  }

  function render() {
    buildPool();
    if (!LABELS.some((l) => l.id === S.earLabel)) S.earLabel = 'name';
    const inPool = new Set(pool.map((n) => n.midi));
    fb.render(allNotes(key).map((n) => {
      const p = positionsFor(n)[0];
      const live = inPool.has(n.midi);
      return {
        midi: n.midi, string: p.string, offset: p.offset,
        role: !live ? 'dim' : n.degree === 0 ? 'tonic' : 'note',
        label: S.earLabel === 'name' ? n.name : S.earLabel === 'finger' ? String(p.finger) : '',
        title: S.earLabel === 'none' ? fingerText(p) : n.name + ', ' + fingerText(p),
      };
    }));
    const host = $('#ear-staff');
    stave = renderStaff(host, key, buildExercise(pool, 'slow', 'single'), { compact: true, plain: true, scale: 0.78, minWidth: host.clientWidth - 10 });
    if (target && answered) reveal();
    choice($('#ear-levels'), LEVELS, S.earLevel, (id) => { S.earLevel = id; Store.save(); reset(); });
    $('#ear-dots').textContent = (LABELS.find((l) => l.id === S.earLabel) || LABELS[0]).label;
    score();
  }

  function reveal() {
    fb.flash(target.midi, 'good');
    if (stave) stave.setActive(pool.findIndex((n) => n.midi === target.midi));
  }

  function reset() {
    clearTimeout(replay);
    target = null; answered = true; asked = 0; right = 0; streak = 0;
    if (fb) fb.clearFlash();
    msg(INTRO);
    render();
  }

  function playQuestion(withHome) {
    const c = Sound.ensure();
    if (!c || !target) return;
    Sound.stopNotes();
    let t = c.currentTime + 0.06;
    if (withHome) { Sound.stroke([{ midi: home, time: t, dur: 0.7 }]); t += 1.0; }
    Sound.stroke([{ midi: target.midi, time: t, dur: 1.2 }]);
  }

  function next() {
    clearTimeout(replay);
    buildPool();
    let n;
    do { n = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && n.midi === lastTarget);
    target = n; lastTarget = n.midi; tries = 0; answered = false;
    fb.clearFlash();
    if (stave) stave.setActive(null);
    msg('Home note, then the mystery note');
    playQuestion(true);
  }

  function finish(text, cls) {
    answered = true; asked++;
    if (streak > best()) { Store.data.ear.best[S.earLevel] = streak; Store.save(); }
    msg(text, cls);
    score();
  }

  function onTap(midi) {
    const n = noteFromMidi(key, midi);
    if (!n) return;
    if (answered || !target || !pool.some((p) => p.midi === midi)) { Sound.tone(midi, 0.8); return; }
    clearTimeout(replay);
    tries++;
    const where = n.name + ': ' + fingerShort(positionsFor(n)[0]);
    Sound.stopNotes();
    if (midi === target.midi) {
      if (tries === 1) { right++; streak++; } else streak = 0;
      Sound.tone(midi, 0.9);
      reveal();
      finish((tries === 1 ? 'Yes, first time! ' : 'Yes. ') + where, 'good');
      return;
    }
    Sound.tone(midi, 0.6);
    fb.flash(midi, 'bad', 900);
    msg('Not ' + n.name + ', it is ' + (target.midi > midi ? 'higher' : 'lower') + '. Listen again.', 'bad');
    replay = setTimeout(() => { if (!answered) playQuestion(false); }, 1000);
  }

  function showMe() {
    if (!target || answered) { msg('Tap New note first'); return; }
    clearTimeout(replay);
    streak = 0;
    reveal();
    Sound.stopNotes();
    Sound.tone(target.midi, 1);
    finish('It was ' + target.name + ': ' + fingerShort(positionsFor(target)[0]), '');
  }

  function init() {
    fb = createFingerboard($('#ear-fb'), onTap);
    $('#ear-new').addEventListener('click', next);
    $('#ear-again').addEventListener('click', () => {
      if (target && !answered) playQuestion(false);
      else if (target) Sound.tone(target.midi, 1);
      else msg('Tap New note first');
    });
    $('#ear-dots').addEventListener('click', () => {
      const i = LABELS.findIndex((l) => l.id === S.earLabel);
      S.earLabel = LABELS[(i + 1) % LABELS.length].id; Store.save(); render();
      if (target && answered) reveal();
    });
    $('#ear-home').addEventListener('click', () => Sound.tone(home, 1));
    $('#ear-show').addEventListener('click', showMe);
    msg(INTRO);
    render();
  }

  return { init, keyChanged: reset, show: render, hide() { clearTimeout(replay); } };
})();
