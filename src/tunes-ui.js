'use strict';
const LOOP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a6 6 0 0 1 6-6h8M15 3l3 3-3 3M20 12a6 6 0 0 1-6 6H6M9 21l-3-3 3-3"/></svg>';
/* The Tunes tab: a library of tunes, shown on the PulseGrid time grid, played along with the fingering named. */

const TunesUI = (() => {
  const S = Store.data.settings;
  const SEEDS = [
    'X:1\nT:PulseGrid Rhythm Study\nC:Original test exercise\nR:reel\nM:4/4\nL:1/16\nK:D\n| "D"DEFG A2F2 "G"GABA F2E2 | "D"D2F2 GFED "A7"E2G2 "D"D4 ||',
    'X:2\nT:Four Ways to Fill a Beat\nC:Original test exercise\nM:4/4\nL:1/16\nK:D\n| DEFG A2F2 G2AB D4 ||',
    'X:3\nT:PulseGrid Jig Study\nC:Original test exercise\nR:jig\nM:6/8\nL:1/8\nK:Ador\nE|:"Am"A2B cBA|(3Bcd e "G"d2B|1 G>AB GED:|2 G2E A3||\n|:"C"e2e efg|"Am"e3 e2d:|',
  ];
  const GRIDS = [{ id: 'off', label: 'Off' }, { id: 'beats', label: 'Beats' }, { id: '1/8', label: '1/8' }, { id: '1/16', label: '1/16' }, { id: 'auto', label: 'Auto' }];
  const MODELS = [{ id: 'claude-opus-5-5', label: 'Most accurate' }, { id: 'claude-sonnet-5-5', label: 'Cheaper' }];
  let tune = null, layoutW = 0, noteX = {}, exercise = null, onId = null, editingId = null;
  let L = null, loop = null, picking = null, loopTuneId = null;

  function lib() {
    const d = Store.data;
    if (!Array.isArray(d.tunes)) { d.tunes = SEEDS.map((abc, i) => ({ id: 'seed' + (i + 1), abc, added: Date.now() })); Store.save(); }
    if (!S.tunesV2) {   // once: the three test exercises give way to the O'Neill's tunes (only if never edited)
      d.tunes = d.tunes.filter((t) => !(/^seed\d$/.test(t.id) && SEEDS.includes(t.abc)));
      if (!S.tuneId || /^seed\d$/.test(S.tuneId)) S.tuneId = 'oneill-203';
      S.tunesV2 = true; Store.save();
    }
    const hidden = new Set(S.hiddenTunes || []);
    return d.tunes.concat(ONEILL_TUNES.filter((t) => !hidden.has(t.id)).map((t) => ({ id: t.id, abc: t.abc, builtin: true })));
  }
  const own = () => Store.data.tunes;
  const meta = {};   // parsed title/type per tune id, so the list doesn't re-read every tune each time
  function info(t) {
    if (meta[t.id] && meta[t.id].abc === t.abc) return meta[t.id];
    let m;
    try { const p = ABC.parse(t.abc); m = { title: p.title, type: typeOf(p.rhythm), line: describe(p), bars: p.measures.length }; }
    catch (e) { m = { title: 'Unreadable tune', type: 'other', line: '', bars: 0 }; }
    m.abc = t.abc; meta[t.id] = m; return m;
  }
  function typeOf(r) {
    r = (r || '').toLowerCase();
    if (/slip|hop/.test(r)) return 'slip';
    if (/jig/.test(r)) return 'jig';
    if (/reel/.test(r)) return 'reel';
    if (/hornpipe/.test(r)) return 'hornpipe';
    if (/polka/.test(r)) return 'polka';
    return 'other';
  }
  const TYPES = [{ id: 'all', label: 'All' }, { id: 'jig', label: 'Jigs' }, { id: 'reel', label: 'Reels' }, { id: 'hornpipe', label: 'Hornpipes' }, { id: 'slip', label: 'Slip jigs' }, { id: 'mine', label: 'Mine' }];
  const GROUP = { jig: 'Jigs', reel: 'Reels', hornpipe: 'Hornpipes', slip: 'Slip jigs', polka: 'Polkas', other: 'Other' };
  let filter = 'all', query = '';
  function prefs() {
    if (!S.pg || !S.pg.v2) S.pg = Object.assign({}, S.pg || {}, { v2: true, grid: '1/8', names: false, counts: true, pulse: false, chords: true, shading: true, countStyle: (S.pg && S.pg.countStyle) || 'numbers', loop: S.pg ? S.pg.loop !== false : true });
    return S.pg;
  }
  function current() {
    const all = lib();
    return all.find((t) => t.id === S.tuneId) || all[0] || null;
  }
  function describe(t) {
    const bits = [];
    if (t.rhythm) bits.push(t.rhythm.charAt(0).toUpperCase() + t.rhythm.slice(1));
    bits.push(t.meter.symbol === 'cut' ? '2/2' : t.meter.n + '/' + t.meter.d);
    bits.push(t.key.given ? t.key.name : 'key not given');
    return bits.join(' · ');
  }

  function draw() {
    const host = $('#pg-score');
    const rec = current();
    if (!rec) { tune = null; host.innerHTML = '<p class="pg-empty">No tunes yet. Tap Add to read a photo or paste ABC.</p>'; $('#top-tune-name').textContent = 'Tunes'; $('#top-tune-sig').textContent = ''; return; }
    tune = ABC.parse(rec.abc);
    $('#top-tune-name').textContent = tune.title;
    $('#top-tune-sig').textContent = describe(tune);
    const w = innerW(host) || 360;   // the box's own padding isn't drawing room
    drawnW = w;
    layoutW = w;
    const p = prefs();
    L = PulseGrid.layout(tune, { width: w });
    if (loopTuneId !== rec.id) { loop = null; picking = null; loopTuneId = rec.id; }
    const r = PulseGrid.render(tune, L, p);
    host.innerHTML = r.svg;
    // A little too wide (quick triplets in the first bar): shrink the whole score to fit rather than scroll sideways.
    const fit = L.tooTight && L.W <= w * 1.15;
    if (fit) { const svg = host.querySelector('svg'); svg.setAttribute('width', w); svg.setAttribute('height', Math.round(L.height * w / L.W)); }
    host.classList.toggle('scroll', L.tooTight && !fit);
    drawLoop();
    loopButton();
    noteX = r.noteX;
    const issues = tune.warnings.filter((x) => x.severity !== 'info');
    const btn = $('#pg-check');
    btn.hidden = !issues.length;
    btn.textContent = issues.length === 1 ? '1 thing to check' : issues.length + ' things to check';
    idleLine();
    exercise = null;
    if (onId) mark(onId);
  }
  /* ---- looping a few bars ---- */
  function barAt(x, y) {
    for (const s of L.systems) {
      if (y < s.y || y > s.y + (L.sysH || PulseGrid.SYS_H)) continue;
      for (const b of s.bars) if (x >= b.left - 2 && x <= b.right + b.egress + 2) return b.index;
    }
    return null;
  }
  function drawLoop() {
    const svg = $('#pg-score svg');
    if (!svg || !L) return;
    svg.querySelectorAll('.pg-loopg').forEach((g) => g.remove());
    const lo = picking && picking.from != null ? { from: picking.from, to: picking.from } : loop;
    if (!lo) return;
    let h = '';
    L.systems.forEach((s) => s.bars.forEach((b) => {
      if (b.index < lo.from || b.index > lo.to) return;
      const top = s.y + 10, bot = s.y + (L.sysH || PulseGrid.SYS_H) - 16;
      h += '<rect class="pg-loop" x="' + b.left + '" y="' + top + '" width="' + (b.right + b.egress - b.left) + '" height="' + (bot - top) + '"/>';
      if (b.index === lo.from) h += '<line class="pg-loopedge" x1="' + b.left + '" x2="' + b.left + '" y1="' + top + '" y2="' + bot + '"/>';
      if (b.index === lo.to) h += '<line class="pg-loopedge" x1="' + (b.right + b.egress) + '" x2="' + (b.right + b.egress) + '" y1="' + top + '" y2="' + bot + '"/>';
    }));
    svg.insertAdjacentHTML('afterbegin', '<g class="pg-loopg">' + h + '</g>');
  }
  function loopButton() {
    const b = $('#pg-loopbtn');
    b.classList.toggle('picking', !!picking);
    b.innerHTML = picking ? 'Cancel' : LOOP_ICON + (loop ? 'Looping' : 'Loop');
    b.setAttribute('aria-pressed', String(!!loop && !picking));
    $('#pg-score').classList.toggle('picking', !!picking);
  }
  function barLabel(i) { const m = tune.measures[i]; return m.pickup ? 'the pickup' : 'bar ' + m.number; }
  function loopText() {
    if (!loop) return '';
    return loop.from === loop.to ? 'Looping ' + barLabel(loop.from) : 'Looping ' + barLabel(loop.from) + ' to ' + barLabel(loop.to).replace('bar ', '');
  }
  function onLoopButton() {
    if (picking) { picking = null; idleLine(); }
    else if (loop) { loop = null; idleLine(); restartIfPlaying(); }
    else { picking = { from: null }; $('#pg-now').textContent = 'Tap the first bar to loop'; }
    drawLoop(); loopButton();
  }
  function onScoreTap(e) {
    if (!picking || !L) return;
    const svg = $('#pg-score svg'), r = svg.getBoundingClientRect();
    const i = barAt(e.clientX - r.left, e.clientY - r.top);
    if (i == null) return;
    if (picking.from == null) { picking.from = i; $('#pg-now').textContent = 'Now tap the last bar (or the same one again)'; drawLoop(); return; }
    loop = { from: Math.min(picking.from, i), to: Math.max(picking.from, i) };
    picking = null;
    drawLoop(); loopButton(); idleLine();
    restartIfPlaying();
  }
  function restartIfPlaying() {
    if (!playing()) return;
    exercise = PulseGrid.toExercise(tune, loop);
    Transport.st.loop = loop ? true : prefs().loop;
    Transport.swap(exercise, { beats: exercise.rhythm.beats, sub: 1, swing: false });
  }

  function idleLine() {
    if (!tune) return;
    if (loop) { $('#pg-now').textContent = loopText() + '. Tap the loop button to clear.'; return; }
    const chords = tune.measures.some((m) => m.chords.length);
    $('#pg-now').textContent = describe(tune);
  }
  function mark(id) {
    const host = $('#pg-score');
    host.querySelectorAll('.pg-ev.on').forEach((g) => g.classList.remove('on'));
    onId = id;
    if (!id) return;
    const g = host.querySelector('.pg-ev[data-id="' + id + '"]');
    if (!g) return;
    g.classList.add('on');
    // keep the line being played in view, a little below the top, inside the score's own scroll box
    const box = host.scrollHeight > host.clientHeight + 2 ? host : $('#main');
    const r = g.getBoundingClientRect(), br = box.getBoundingClientRect();
    const margin = Math.min(60, br.height * 0.18);
    if (r.top < br.top + margin || r.bottom > br.bottom - margin) box.scrollTo({ top: box.scrollTop + r.top - br.top - margin, behavior: 'smooth' });
  }

  /* Music view: just the score and a slim strip of controls. Comes on by itself when a phone is turned sideways
     on Tunes (unless he left it this session), or with the full-screen button. */
  const sideways = window.matchMedia('(orientation: landscape) and (max-height: 520px)');
  let onTab = false, leftThisSession = false;
  function musicView() {
    const want = onTab && (S.musicView || (sideways.matches && !leftThisSession));
    const was = document.documentElement.classList.contains('music-view');
    document.documentElement.classList.toggle('music-view', want);
    $('#pg-focus').setAttribute('aria-pressed', String(want));
    if (want !== was && onTab) requestAnimationFrame(() => draw());
  }
  /* Which side is the camera notch on? iOS pads both sides equally when sideways, but only one side needs it. */
  function notchSide() {
    let a = screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : window.orientation;
    if (typeof a !== 'number') a = 0;
    a = ((a % 360) + 360) % 360;
    const root = document.documentElement;
    root.classList.toggle('notch-left', a === 90);
    root.classList.toggle('notch-right', a === 270);
  }
  notchSide();
  window.addEventListener('orientationchange', () => setTimeout(notchSide, 50));
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', notchSide);

  function enterMusicView() { S.musicView = true; leftThisSession = false; Store.save(); musicView(); }
  function leaveMusicView() { S.musicView = false; if (sideways.matches) leftThisSession = true; Store.save(); musicView(); }
  sideways.addEventListener ? sideways.addEventListener('change', () => { if (!sideways.matches) leftThisSession = false; musicView(); }) : sideways.addListener(musicView);
  // redraw when the score's box changes width (turning the phone, entering music view)
  let drawnW = 0;
  function innerW(el) { const cs = getComputedStyle(el); return el.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0); }
  if (window.ResizeObserver) new ResizeObserver(() => { const w = innerW($('#pg-score')); if (onTab && w > 0 && Math.abs(w - drawnW) > 8) draw(); }).observe($('#pg-score'));

  function playing() { return Transport.st.running && Transport.st.mode === 'tune'; }
  function clearResults() { $('#pg-score').querySelectorAll('.pg-ev[class*="res-"]').forEach((g) => g.classList.remove('res-good', 'res-sharp', 'res-flat', 'res-bad')); }
  async function togglePlay() {
    if (playing()) { Transport.stop(); return; }
    if (!tune || !tune.measures.length) return;
    exercise = PulseGrid.toExercise(tune, loop);
    if (!exercise.notes.length) return;
    if (prefs().listen) {
      const r = await Listen.start();
      if (!r.ok) { $('#pg-now').textContent = r.msg; return; }
      Listen.owner = 'tunes';
      clearResults();
      Listen.onResult((res) => {
        const g = $('#pg-score .pg-ev[data-id="' + res.id + '"]');
        if (g) { g.classList.remove('res-good', 'res-sharp', 'res-flat', 'res-bad'); g.classList.add('res-' + (res.status === 'good' || res.status === 'sharp' || res.status === 'flat' ? res.status : 'bad')); }
        $('#pg-now').textContent = Listen.advice(res);
      });
    }
    Transport.st.notesOn = !prefs().listen;
    Transport.st.meter = { beats: exercise.rhythm.beats, sub: 1, swing: false };
    Transport.st.loop = loop ? true : prefs().loop;
    Transport.st.clickOn = true;
    Transport.start('tune', exercise);
  }

  /* ---- library and import ---- */
  function renderLibrary() {
    const cur = current();
    choice($('#tune-filter'), TYPES, filter, (id) => { filter = id; renderLibrary(); });
    const q = query.trim().toLowerCase().replace(/^the /, '');
    const rows = lib().map((t) => Object.assign({ t }, info(t)))
      .filter((r) => filter === 'all' || (filter === 'mine' ? !r.t.builtin : r.type === filter))
      .filter((r) => !q || r.title.toLowerCase().includes(q));
    const sortKey = (x) => x.title.toLowerCase().replace(/^the /, '');
    rows.sort((a, b) => sortKey(a) < sortKey(b) ? -1 : 1);
    const order = filter === 'mine' ? ['mine'] : ['jig', 'reel', 'hornpipe', 'slip', 'polka', 'other'];
    let html = '';
    if (filter === 'mine') {
      html = rows.map(row).join('');
    } else {
      order.forEach((g) => {
        const inG = rows.filter((r) => r.type === g);
        if (inG.length) html += '<li class="tl-group">' + GROUP[g] + ' <small>' + inG.length + '</small></li>' + inG.map(row).join('');
      });
    }
    $('#tune-list').innerHTML = html || '<li><p class="hint">' + (q ? 'No tune called “' + esc(query.trim()) + '”.' : 'No tunes here yet.') + '</p></li>';
    const hidden = (S.hiddenTunes || []).length;
    $('#tunes-unhide').hidden = !hidden;
    $('#tunes-unhide').textContent = 'Bring back ' + hidden + ' hidden tune' + (hidden > 1 ? 's' : '');
    function row(r) {
      return '<li class="' + (cur && cur.id === r.t.id ? 'cur' : '') + '"><button type="button" class="open" data-id="' + r.t.id + '"><b>' + esc(r.title) + '</b><small>' + esc(r.line) + ' · ' + r.bars + ' bars' + (r.t.builtin ? ' · O’Neill’s' : '') + '</small></button>'
        + '<button type="button" class="del" data-del="' + r.t.id + '">' + (r.t.builtin ? 'Hide' : 'Remove') + '</button></li>';
    }
  }
  function openImport(rec) {
    editingId = rec ? rec.id : null;
    $('#sheet-import-title').textContent = rec ? 'Edit tune' : 'Add a tune';
    $('#imp-photo-box').hidden = !!rec;
    $('#imp-abc-title').textContent = rec ? 'The tune as ABC' : 'Or paste the tune as ABC';
    $('#imp-abc-hint').hidden = !!rec;
    $('#imp-abc').value = rec ? rec.abc : '';
    $('#imp-warn').innerHTML = '';
    status('');
    $('#imp-key').value = S.claudeKey || '';
    choice($('#imp-model'), MODELS, S.claudeModel || MODELS[0].id, (id) => { S.claudeModel = id; Store.save(); choice($('#imp-model'), MODELS, id, () => {}); });
    $('#imp-key-box').open = !S.claudeKey && !rec;
    App.openSheet('#sheet-import');
    if (rec) checkAbc();
  }
  function status(text, cls) { const el = $('#imp-status'); el.textContent = text; el.className = 'imp-status' + (cls ? ' ' + cls : ''); }
  function checkAbc() {
    const src = $('#imp-abc').value.trim();
    const list = $('#imp-warn');
    if (!src) { list.innerHTML = ''; return null; }
    const tunes = ABC.splitTunes(src);
    if (!tunes.length) { list.innerHTML = '<li class="error">No K: (key) line was found, so this does not read as an ABC tune.</li>'; return null; }
    const t = ABC.parse(tunes[0]);
    const items = t.warnings.map((w) => '<li class="' + (w.severity === 'error' ? 'error' : '') + '">' + esc(w.msg) + '</li>');
    if (tunes.length > 1) items.unshift('<li>This holds ' + tunes.length + ' tunes; only the first, ' + esc(t.title) + ', is saved.</li>');
    if (!items.length) items.push('<li class="ok">' + esc(t.title) + ': ' + t.measures.length + ' bars, every bar adds up.</li>');
    list.innerHTML = items.join('');
    return { t, abc: tunes[0] };
  }
  function saveAbc() {
    const r = checkAbc();
    if (!r) return;
    const all = lib();
    if (editingId) {
      const rec = all.find((x) => x.id === editingId);
      if (rec && rec.builtin) {
        const id = 't' + Date.now();
        own().push({ id, abc: r.abc, added: Date.now() });
        S.hiddenTunes = (S.hiddenTunes || []).concat(editingId); S.tuneId = id;
      } else { const mine = own().find((x) => x.id === editingId); if (mine) mine.abc = r.abc; S.tuneId = editingId; }
    }
    else { const id = 't' + Date.now().toString(36); own().unshift({ id, abc: r.abc, added: Date.now() }); S.tuneId = id; }
    Store.save();
    App.closeSheets();
    if (playing()) Transport.stop();
    draw();
    $('#main').scrollTop = 0;
  }
  async function readPhotos(files) {
    if (!files.length) return;
    const key = ($('#imp-key').value || '').trim();
    if (!key) { $('#imp-key-box').open = true; status('Add the API key below first, then choose the photo again.', 'bad'); $('#imp-file').value = ''; return; }
    S.claudeKey = key; Store.save();
    $('#imp-file').disabled = true;
    try {
      const abc = await Reader.read(files, key, S.claudeModel || MODELS[0].id, (t) => status(t));
      $('#imp-abc').value = abc;
      const r = checkAbc();
      status(r && !r.t.warnings.some((w) => w.severity !== 'info') ? 'Read. Compare it with the page, then Save.' : 'Read, with things to check below. Fix them in the ABC or save as is.', 'good');
    } catch (e) {
      status(e.message, 'bad');
    } finally { $('#imp-file').disabled = false; $('#imp-file').value = ''; }
  }

  function renderPrefs() {
    const p = prefs();
    choice($('#pg-grid'), GRIDS, p.grid, (id) => { p.grid = id; Store.save(); renderPrefs(); draw(); });
    ['names', 'counts', 'pulse', 'chords', 'shading', 'loop', 'listen'].forEach((k) => { $('#pg-' + k).checked = !!p[k]; });
    choice($('#pg-countstyle'), [{ id: 'numbers', label: '1 la li' }, { id: 'sequential', label: '1 2 3 4 5 6' }], p.countStyle, (id) => { p.countStyle = id; Store.save(); renderPrefs(); draw(); });
  }

  function init() {
    lib();
    renderPrefs();
    $('#top-tune').addEventListener('click', () => { renderLibrary(); App.openSheet('#sheet-tunes'); });
    $('#tune-list').addEventListener('click', (e) => {
      const o = e.target.closest('.open'), d = e.target.closest('.del');
      if (o) { S.tuneId = o.getAttribute('data-id'); Store.save(); if (playing()) Transport.stop(); App.closeSheets(); draw(); $('#main').scrollTop = 0; }
      if (d) {
        const id = d.getAttribute('data-del');
        const builtin = id.startsWith('oneill-');
        if (!builtin && d.textContent !== 'Sure?') { const was = d.textContent; d.textContent = 'Sure?'; setTimeout(() => { d.textContent = was; }, 3000); return; }
        if (builtin) S.hiddenTunes = (S.hiddenTunes || []).concat(id);
        else Store.data.tunes = own().filter((t) => t.id !== id);
        Store.save(); renderLibrary(); draw();
      }
    });
    $('#tune-search').addEventListener('input', (e) => { query = e.target.value; renderLibrary(); });
    $('#tunes-unhide').addEventListener('click', () => { S.hiddenTunes = []; Store.save(); renderLibrary(); });
    $('#tunes-add').addEventListener('click', () => { App.closeSheets(); openImport(null); });
    $('#pg-focus').addEventListener('click', () => (document.documentElement.classList.contains('music-view') ? leaveMusicView() : enterMusicView()));
    $('#pg-exit').addEventListener('click', leaveMusicView);
    $('#pg-add').addEventListener('click', () => { App.closeSheets(); openImport(null); });
    $('#pg-tempo-read').addEventListener('click', () => App.openMetro());
    $('#imp-file').addEventListener('change', (e) => readPhotos(Array.from(e.target.files || [])));
    $('#imp-check').addEventListener('click', checkAbc);
    $('#imp-save').addEventListener('click', saveAbc);
    $('#imp-key').addEventListener('change', (e) => { S.claudeKey = e.target.value.trim(); Store.save(); });
    $('#pg-view').addEventListener('click', () => App.openSheet('#sheet-pgview'));
    ['names', 'counts', 'pulse', 'chords', 'shading'].forEach((k) => $('#pg-' + k).addEventListener('change', (e) => { prefs()[k] = e.target.checked; Store.save(); draw(); }));
    $('#pg-listen').addEventListener('change', (e) => { prefs().listen = e.target.checked; Store.save(); if (playing()) Transport.stop(); });
    $('#pg-loopbtn').addEventListener('click', onLoopButton);
    $('#pg-score').addEventListener('click', onScoreTap);
    $('#pg-loop').addEventListener('change', (e) => { prefs().loop = e.target.checked; if (playing()) Transport.st.loop = e.target.checked; Store.save(); });
    $('#pg-edit').addEventListener('click', () => { const rec = current(); App.closeSheets(); if (rec) openImport(rec); });
    $('#pg-check').addEventListener('click', () => { const rec = current(); if (rec) openImport(rec); });
    $('#pg-play').addEventListener('click', togglePlay);
    holdRepeat($('#pg-tempo-down'), () => Transport.setBpm(Transport.st.bpm - 2));
    holdRepeat($('#pg-tempo-up'), () => Transport.setBpm(Transport.st.bpm + 2));
    Transport.on('tempo', (bpm) => { $('#pg-tempo-val').textContent = bpm; });
    Transport.on('note', (e) => {
      if (Transport.st.mode !== 'tune' || !exercise) return;
      const n = exercise.notes[e.idx];
      if (!n) return;
      mark(n.id);
      if (Listen.active && Listen.owner === 'tunes') Listen.expect({ idx: e.idx, id: n.id, midi: n.midi, name: n.note.pitch.step + ABC.accText(n.note.pitch.alter), t0: e.time, t1: e.time + n.dur * 60 / Transport.st.bpm });
      const ev = n.note, sp = ev.pitch;
      const name = sp.step + ABC.accText(sp.alter);
      const pos = (sp.midi >= LOW_MIDI && sp.midi <= HIGH_MIDI) ? positionsFor({ midi: sp.midi, letterIdx: 'CDEFGAB'.indexOf(sp.step) })[0] : null;
      $('#pg-now').textContent = name + (pos ? ': ' + fingerShort(pos) : ': above first position');
    });
    Transport.on('beat', (e) => {
      if (Transport.st.mode !== 'tune') return;
      beatDots($('#pg-dots'), Transport.st.meter.beats, e.beatInBar, e.countIn ? 'Ready ' + e.left : '');
      $('#pg-play-text').textContent = e.countIn ? 'Ready ' + e.left : 'Stop';
    });
    Transport.on('state', () => {
      const on = playing();
      $('#pg-play').classList.toggle('playing', on);
      $('#pg-play-text').textContent = on ? 'Stop' : 'Play';
      if (!on) {
        mark(null); idleLine(); beatDots($('#pg-dots'), 4, -1);
        if (Listen.active && Listen.owner === 'tunes') { Listen.stop(); const s = Listen.summary(); if (s) $('#pg-now').textContent = s; }
      }
    });
  }

  return {
    init,
    show() { onTab = true; musicView(); if (!tune || Math.abs((innerW($('#pg-score')) || 0) - layoutW) > 2) draw(); },
    hide() { onTab = false; musicView(); },
    redraw: draw,
  };
})();
