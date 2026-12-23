'use strict';
/* App shell: tabs, the key picker, sound settings, keeping the screen awake, and start-up. */

const App = (() => {
  const S = Store.data.settings;
  const TABS = ['scales', 'tunes', 'tuner', 'ear', 'log'];
  const hooks = {
    tuner: { hide: () => TunerUI.hide() },
    ear: { show: () => EarUI.show(), hide: () => EarUI.hide() },
    scales: { show: () => ScalesUI.show() },
    tunes: { show: () => TunesUI.show(), hide: () => TunesUI.hide() },
    log: { show: () => LogUI.show() },
  };
  let current = null, wakeLock = null, keyPick = null;
  const phone = window.matchMedia('(max-width: 759px)');

  /* A few blocks live in different places on a phone: the full stave and the notes on the key go into a sheet,
     the play-along options into the drawer above the bar. */
  function relocate() {
    const small = phone.matches;
    (small ? $('#about-stave-slot') : $('#card-stave')).appendChild($('#staff'));
    (small ? $('#play-drawer-body') : $('#card-play')).appendChild($('#play-fields'));
    // The key notes are reading, not playing: on every screen size they live behind ⋯ › About this key.
    $('#about-sheet-body').appendChild($('#about-cards'));
    if (!small) ScalesUI.closeDrawer();
  }
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (current === 'scales') ScalesUI.show(); if (current === 'ear') EarUI.show(); if (current === 'tunes') TunesUI.redraw(); }, 200);
  });

  function topPill() {
    const st = Transport.st;
    const owner = st.mode === 'metronome' ? null : st.mode === 'tune' ? 'tunes' : 'scales';
    const show = st.running && current !== owner && $('#sheet-metro').hidden;
    $('#top-stop').hidden = !show;
    if (show) $('#top-stop-text').textContent = 'Stop';
  }

  function show(tab) {
    if (!TABS.includes(tab)) tab = 'scales';
    if (current && current !== tab && hooks[current] && hooks[current].hide) hooks[current].hide();
    current = tab;
    document.body.setAttribute('data-tab', tab);
    ScalesUI.closeDrawer();
    $$('.view').forEach((v) => { v.hidden = v.id !== 'view-' + tab; });
    $$('.tabs button').forEach((b) => {
      if (b.getAttribute('data-tab') === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    if (hooks[tab] && hooks[tab].show) hooks[tab].show();
    $('#main').scrollTop = 0;
    S.tab = tab;
    Store.save();
    try { history.replaceState(null, '', '#' + tab); } catch (e) { /* not allowed here */ }
    topPill();
  }

  function openMetro() { MetronomeUI.render(); openSheet('#sheet-metro'); }
  function openMenu() {
    const keyTab = current === 'scales' || current === 'ear';
    $('#menu-about').hidden = !keyTab;
    $('#menu-about-title').textContent = 'About ' + ScalesUI.key.name;
    const el = $('#mic-state');
    const say = (t) => { el.textContent = t; };
    say('Checking…');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) say('This browser does not offer a microphone to web apps.');
      else if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'microphone' }).then((p) => {
          say({ granted: 'Allowed. The tuner and Listen to me can hear you.',
            denied: 'Blocked. On the iPhone or iPad: Settings › Apps › Safari › Microphone › Ask, then reopen the app.',
            prompt: 'Not asked yet. The phone will ask the first time you press Listen on the Tuner.' }[p.state] || p.state);
        }).catch(() => say('This phone does not report it. Press Listen on the Tuner to be asked.'));
      } else say('This phone does not report it. Press Listen on the Tuner to be asked.');
    } catch (e) { say('This phone does not report it.'); }
    openSheet('#sheet-menu');
  }

  /* Sheets */
  function openSheet(id) {
    const s = $(id);
    s.hidden = false;
    const c = $('[data-close]', s);
    if (c) c.focus();
  }
  function closeSheets() { $$('.sheet').forEach((s) => { s.hidden = true; }); topPill(); }

  function pickKey(currentId, cb) {
    keyPick = cb;
    $('#keys-body').innerHTML = KEY_GROUPS.map((g) => '<div class="keygroup"><h3>' + esc(g.title) + '</h3><p>' + esc(g.hint) + '</p><div class="keygrid">'
      + g.items.map((k) => {
        const sig = k.sharps.length ? k.sharps.map((l) => l + '♯').join(' ') : k.flats.length ? k.flats.map((l) => l + '♭').join(' ') : 'no sharps or flats';
        return '<button type="button" class="keyopt" data-id="' + k.id + '" aria-pressed="' + (k.id === currentId) + '"><b>' + esc(k.name) + '</b><small>' + sig + '</small></button>';
      }).join('') + '</div></div>').join('');
    openSheet('#sheet-keys');
  }

  /* Keep the screen on while something is running. */
  async function refreshWake() {
    const need = Transport.st.running || LogUI.running || TunerUI.listening || Sound.droneOn;
    try {
      if (need && !wakeLock && navigator.wakeLock && !document.hidden) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } else if (!need && wakeLock) {
        const w = wakeLock; wakeLock = null;
        await w.release();
      }
    } catch (e) { wakeLock = null; }
  }

  function initSettings() {
    ['click', 'notes', 'drone'].forEach((k) => {
      const el = $('#vol-' + k);
      el.value = S.vol[k];
      Sound.setVolume(k, S.vol[k]);
      el.addEventListener('input', () => { S.vol[k] = Number(el.value); Sound.setVolume(k, S.vol[k]); Store.save(); });
      el.addEventListener('change', () => {
        Sound.ensure();
        if (k === 'click') Sound.click(Sound.now() + 0.03, 'beat');
        if (k === 'notes') Sound.tone(69, 0.5);
      });
    });
    const setA4 = (v) => { S.a4 = Math.max(432, Math.min(446, v)); Sound.a4 = S.a4; $('#a4-val').textContent = S.a4; Store.save(); };
    setA4(S.a4 || 440);
    $('#a4-down').addEventListener('click', () => setA4(S.a4 - 1));
    $('#a4-up').addEventListener('click', () => setA4(S.a4 + 1));
    $('#reset-btn').addEventListener('click', () => { $('#reset-confirm').hidden = false; });
    $('#reset-no').addEventListener('click', () => { $('#reset-confirm').hidden = true; });
    $('#reset-yes').addEventListener('click', () => { Store.reset(); $('#reset-confirm').hidden = true; LogUI.show(); EarUI.keyChanged(); closeSheets(); });
    $('#btn-menu').addEventListener('click', openMenu);
    $('#menu-about').addEventListener('click', () => { closeSheets(); openSheet('#sheet-about'); });
    $('#menu-sound').addEventListener('click', () => { closeSheets(); openSheet('#sheet-settings'); });
    $('#menu-metro').addEventListener('click', () => { closeSheets(); openMetro(); });
  }

  function init() {
    ['pointerdown', 'touchend', 'click'].forEach((ev) => document.addEventListener(ev, () => { Sound.ensure(); }, { passive: true }));
    // Wake the sound system on the first touch anywhere, with one silent sample, so the first real note starts at once.
    const warm = () => {
      const c = Sound.ensure();
      if (c) { try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(c.destination); s.start(0); } catch (e) { /* fine */ } }
    };
    document.addEventListener('pointerdown', warm, { once: true, capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { Transport.stop(); TunerUI.stop(); if (Listen.active) Listen.stop(); } else refreshWake(); });
    Transport.st.bpm = S.bpm || 72;
    Transport.on('tempo', (bpm) => { S.bpm = bpm; Store.save(); topPill(); });
    Transport.on('state', () => { topPill(); refreshWake(); });

    relocate();
    if (phone.addEventListener) phone.addEventListener('change', relocate); else phone.addListener(relocate);
    ScalesUI.init();
    MetronomeUI.init();
    TunerUI.init();
    EarUI.init();
    LogUI.init();
    TunesUI.init();
    initSettings();
    Transport.setBpm(Transport.st.bpm);

    $$('.tabs button').forEach((b) => b.addEventListener('click', () => show(b.getAttribute('data-tab'))));
    $('#top-stop').addEventListener('click', () => Transport.stop());
    $$('.sheet').forEach((s) => s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-close]')) closeSheets(); }));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSheets(); ScalesUI.closeDrawer(); } });
    $('#keys-body').addEventListener('click', (e) => {
      const b = e.target.closest('.keyopt');
      if (!b) return;
      closeSheets();
      if (keyPick) keyPick(b.getAttribute('data-id'));
    });
    window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (TABS.includes(t) && t !== current) show(t); });

    const fromHash = location.hash.slice(1);
    show(TABS.includes(fromHash) ? fromHash : 'scales');
  }

  return { init, show, pickKey, refreshWake, openSheet, closeSheets, openMetro };
})();

App.init();

/*__SW__*/
