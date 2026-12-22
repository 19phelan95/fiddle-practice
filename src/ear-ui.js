'use strict';
/* Ear training, made easy: the home note, then a mystery note. Answer with the big note buttons (or the
   fingerboard). It starts with just two notes and adds one after every five right in a row. After a right
   answer the next note plays by itself, so one button (Start, then Again, then Next) is all he needs. */

const EarUI = (() => {
  const S = Store.data.settings;
  // The order notes join in: home, 5th, 3rd, 2nd, 4th, 6th, 7th, then the octave above. Easy to hear apart first.
  const ORDER = [0, 4, 2, 1, 3, 5, 6, 7];
  const MIN = 2, MAX = ORDER.length, TO_LEVEL_UP = 5;
  const LABELS = [{ id: 'name', label: 'Names' }, { id: 'finger', label: 'Fingers' }, { id: 'none', label: 'Blank' }];
  let fb, key, scale = [], pool = [], home = 62, target = null, lastTarget = null, tries = 0, answered = true;
  let run = 0, started = false, timer = null, stave = null;

  const count = () => Math.max(MIN, Math.min(MAX, S.earCount || MIN));
  function buildPool() {
    key = keyById(S.keyId);
    home = lowestMidiOfDegree(key, 0);
    // one octave up from the home note: degrees 0..6 plus the octave
    scale = allNotes(key).filter((n) => n.midi >= home && n.midi <= home + 12);
    const want = new Set(ORDER.slice(0, count()));
    pool = scale.filter((n, i) => want.has(n.midi === home + 12 ? 7 : n.degree) && !(n.midi === home + 12 && !want.has(7)));
  }
  const isHigh = (n) => n.midi === home + 12;
  function msg(text, cls) {
    const el = $('#ear-msg');
    el.textContent = text;
    el.className = 'strip-hint ear-msg' + (cls ? ' ' + cls : '');
  }
  function bar() {
    $('#ear-new').textContent = !started ? 'Start' : answered ? 'Next' : 'Again';
  }
  function progress() {
    const added = ORDER.slice(0, count()).length;
    $('#ear-stage').innerHTML = '<b>' + added + ' notes</b>' + (count() < MAX ? '' : ' · all of them');
    $('#ear-pips').innerHTML = count() < MAX ? Array.from({ length: TO_LEVEL_UP }, (_, i) => '<i' + (i < run ? ' class="on"' : '') + '></i>').join('') : '';
    $('#ear-pips').title = run + ' right in a row';
    $('#ear-fewer').disabled = count() <= MIN;
    $('#ear-more').disabled = count() >= MAX;
  }

  function answers() {
    $('#ear-answers').innerHTML = pool.map((n) =>
      '<button type="button" data-midi="' + n.midi + '"' + (n.degree === 0 && !isHigh(n) ? ' class="home"' : '') + ' aria-label="' + esc(n.name + (isHigh(n) ? ' high' : '')) + '">'
      + esc(n.name) + (isHigh(n) ? '<small>hi</small>' : '') + '</button>').join('');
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
    answers();
    if (target && answered) reveal();
    $('#ear-dots').textContent = (LABELS.find((l) => l.id === S.earLabel) || LABELS[0]).label;
    progress(); bar();
  }

  function mark(midi, cls) {
    const b = $('#ear-answers button[data-midi="' + midi + '"]');
    if (b) b.classList.add(cls);
    if (cls === 'bad' && b) b.disabled = true;
  }
  function reveal() {
    fb.flash(target.midi, 'good');
    mark(target.midi, 'good');
    if (stave) stave.setActive(pool.findIndex((n) => n.midi === target.midi));
  }

  function reset() {
    clearTimeout(timer);
    target = null; answered = true; started = false; run = 0;
    if (fb) fb.clearFlash();
    msg('Press Start, then tap the note');
    render();
  }

  function playQuestion(withHome) {
    const c = Sound.ensure();
    if (!c || !target) return;
    Sound.stopNotes();
    let t = c.currentTime + 0.06;
    if (withHome) { Sound.stroke([{ midi: home, time: t, dur: 0.6 }]); t += 0.85; }
    Sound.stroke([{ midi: target.midi, time: t, dur: 1.2 }]);
  }

  function next() {
    clearTimeout(timer);
    buildPool(); answers();
    let n;
    do { n = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && n.midi === lastTarget);
    target = n; lastTarget = n.midi; tries = 0; answered = false; started = true;
    fb.clearFlash();
    if (stave) stave.setActive(null);
    msg('Which note is it?');
    bar();
    playQuestion(true);
  }

  function levelUp() {
    if (count() >= MAX) return false;
    S.earCount = count() + 1; run = 0; Store.save();
    buildPool();
    const added = pool.find((n) => (isHigh(n) ? 7 : n.degree) === ORDER[count() - 1]);
    render();
    msg('Well done! Adding ' + (added ? added.name + (isHigh(added) ? ' (high)' : '') : 'a note'), 'good');
    return true;
  }

  function choose(midi) {
    if (!started || answered || !target) { Sound.tone(midi, 0.8); return; }
    if (!pool.some((p) => p.midi === midi)) { Sound.tone(midi, 0.6); return; }
    const n = pool.find((p) => p.midi === midi);
    clearTimeout(timer);
    tries++;
    Sound.stopNotes();
    if (midi === target.midi) {
      answered = true;
      run = tries === 1 ? run + 1 : 0;
      if (run > (Store.data.ear.best['n' + count()] || 0)) { Store.data.ear.best['n' + count()] = run; Store.save(); }
      Sound.tone(midi, 0.8);
      reveal();
      msg((tries === 1 ? 'Yes! ' : 'Yes. ') + target.name + (isHigh(target) ? ' (high)' : '') + ', ' + fingerShort(positionsFor(target)[0]), 'good');
      progress(); bar();
      timer = setTimeout(() => {
        if (run >= TO_LEVEL_UP && levelUp()) { timer = setTimeout(next, 1600); return; }
        next();
      }, 1400);
      return;
    }
    run = 0; progress();
    Sound.tone(midi, 0.5);
    fb.flash(midi, 'bad', 900);
    mark(midi, 'bad');
    msg('Not ' + n.name + ', it is ' + (target.midi > midi ? 'higher' : 'lower'), 'bad');
    timer = setTimeout(() => { if (!answered) playQuestion(false); }, 900);
  }

  function showMe() {
    if (!started || !target || answered) { msg('Press Start first'); return; }
    clearTimeout(timer);
    answered = true; run = 0;
    reveal();
    Sound.stopNotes();
    Sound.tone(target.midi, 1);
    msg('It was ' + target.name + (isHigh(target) ? ' (high)' : '') + ', ' + fingerShort(positionsFor(target)[0]) );
    progress(); bar();
  }

  function setCount(k) { S.earCount = k; run = 0; Store.save(); target = null; answered = true; clearTimeout(timer); fb.clearFlash(); render(); msg(started ? count() + ' notes now' : 'Press Start, then tap the note'); }

  function init() {
    if (S.earCount == null) S.earCount = MIN;
    fb = createFingerboard($('#ear-fb'), choose);
    $('#ear-answers').addEventListener('click', (e) => { const b = e.target.closest('button[data-midi]'); if (b && !b.disabled) choose(Number(b.dataset.midi)); });
    $('#ear-new').addEventListener('click', () => { if (started && !answered) playQuestion(false); else next(); });
    $('#ear-dots').addEventListener('click', () => {
      const i = LABELS.findIndex((l) => l.id === S.earLabel);
      S.earLabel = LABELS[(i + 1) % LABELS.length].id; Store.save(); render();
    });
    $('#ear-home').addEventListener('click', () => Sound.tone(home, 1));
    $('#ear-show').addEventListener('click', showMe);
    $('#ear-fewer').addEventListener('click', () => setCount(count() - 1));
    $('#ear-more').addEventListener('click', () => setCount(count() + 1));
    msg('Press Start, then tap the note');
    render();
    window.__fiddleTest = Object.assign(window.__fiddleTest || {}, { earTarget: () => (target && !answered ? target.midi : null) });
  }

  return { init, keyChanged: reset, show: render, hide() { clearTimeout(timer); }, get _target() { return target && !answered ? target.midi : null; } };
})();
