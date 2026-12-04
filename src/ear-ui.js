'use strict';
/* Ear training: hear the home note, then a mystery note, and tap the mystery note on the fingerboard. */

const EarUI = (() => {
  const S = Store.data.settings;
  const LEVELS = [{ id: 'five', label: 'First five notes' }, { id: 'octave', label: 'One octave' }, { id: 'all', label: 'Every note' }];
  let fb, key, pool = [], home = 62, target = null, lastTarget = null, tries = 0, answered = true;
  let asked = 0, right = 0, streak = 0, replay = null;

  function buildPool() {
    key = keyById(S.keyId);
    home = lowestMidiOfDegree(key, 0);
    const all = allNotes(key);
    pool = S.earLevel === 'all' ? all : all.filter((n) => n.midi >= home && n.midi <= home + (S.earLevel === 'octave' ? 12 : 7));
  }
  function msg(text, cls) {
    const el = $('#ear-msg');
    el.textContent = text;
    el.className = 'ear-msg' + (cls ? ' ' + cls : '');
  }
  function best() { return Store.data.ear.best[S.earLevel] || 0; }
  function score() {
    $('#ear-score').textContent = right + ' of ' + asked;
    $('#ear-streak').textContent = streak;
    $('#ear-best').textContent = best();
    $('#ear-new').textContent = !answered ? 'Skip this one' : asked ? 'Next note' : 'Play a note';
  }

  function render() {
    buildPool();
    $('#ear-key-name').textContent = key.name;
    const inPool = new Set(pool.map((n) => n.midi));
    fb.render(allNotes(key).map((n) => {
      const p = positionsFor(n)[0];
      const live = inPool.has(n.midi);
      return {
        midi: n.midi, string: p.string, offset: p.offset,
        role: !live ? 'dim' : n.degree === 0 ? 'tonic' : 'note',
        label: S.earNames ? n.name : '',
        title: S.earNames ? n.name + ', ' + fingerText(p) : fingerText(p),
      };
    }));
    choice($('#ear-levels'), LEVELS, S.earLevel, (id) => { S.earLevel = id; Store.save(); reset(); });
    $('#ear-names').checked = S.earNames;
    score();
  }

  function reset() {
    clearTimeout(replay);
    target = null; answered = true; asked = 0; right = 0; streak = 0;
    msg('You will hear the home note, then a mystery note. Tap the mystery note on the fingerboard.');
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
    fb.clearFlash('good'); fb.clearFlash('bad');
    msg('Listen: the home note, then the mystery note. Which dot is the mystery note?');
    score();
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
    const where = n.name + ' is ' + fingerText(positionsFor(n)[0]) + '.';
    if (midi === target.midi) {
      if (tries === 1) { right++; streak++; } else streak = 0;
      Sound.stopNotes();
      Sound.tone(midi, 0.9);
      fb.flash(midi, 'good');
      finish((tries === 1 ? 'Yes, first time. ' : 'Yes, that is it. ') + where, 'good');
      return;
    }
    Sound.stopNotes();
    Sound.tone(midi, 0.6);
    fb.flash(midi, 'bad', 900);
    msg('Not ' + n.name + '. The mystery note is ' + (target.midi > midi ? 'higher' : 'lower') + ' than that. Listen again.', 'bad');
    replay = setTimeout(() => { if (!answered) playQuestion(false); }, 1000);
  }

  function showMe() {
    if (!target || answered) { msg('Press “Play a note” first.'); return; }
    clearTimeout(replay);
    streak = 0;
    fb.flash(target.midi, 'good');
    Sound.stopNotes();
    Sound.tone(target.midi, 1);
    finish('It was ' + target.name + ': ' + fingerText(positionsFor(target)[0]) + '.', '');
  }

  function init() {
    fb = createFingerboard($('#ear-fb'), onTap);
    $('#ear-new').addEventListener('click', next);
    $('#ear-again').addEventListener('click', () => { if (target && !answered) playQuestion(false); else if (target) { Sound.tone(target.midi, 1); } else msg('Press “Play a note” first.'); });
    $('#ear-home').addEventListener('click', () => Sound.tone(home, 1));
    $('#ear-show').addEventListener('click', showMe);
    $('#ear-names').addEventListener('change', (e) => { S.earNames = e.target.checked; Store.save(); render(); if (target && answered) fb.flash(target.midi, 'good'); });
    $('#ear-key-btn').addEventListener('click', () => App.pickKey(S.keyId, (id) => { S.keyId = id; Store.save(); ScalesUI.render(); reset(); }));
    render();
  }

  return { init, keyChanged: reset, hide() { clearTimeout(replay); } };
})();
