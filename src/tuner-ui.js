'use strict';
/* The Tuner screen: listens through the microphone and shows whether a note is flat, sharp or in tune. */

const TunerUI = (() => {
  const S = Store.data.settings;
  let stream = null, src = null, analyser = null, buf = null, timer = null, hist = [], lastHeard = 0, listening = false;
  let ref = null, refTimer = null;

  function status(text, good) {
    const el = $('#t-status');
    el.textContent = text;
    el.classList.toggle('good', !!good);
  }
  function idle() {
    $('#t-note').innerHTML = '&ndash;';
    $('#t-note').classList.add('idle');
    $('#t-needle').className = 't-needle';
    $('#t-needle').style.left = '50%';
    $$('#t-strings span').forEach((s) => s.classList.remove('on'));
    status(listening
      ? (S.tunerMode === 'strings' ? 'Listening. Bow one open string, long and steady.' : 'Listening. Play any note, long and steady.')
      : 'Press Listen and bow one string. Or tap G, D, A or E to hear that note.');
  }

  function show(f) {
    const mf = 69 + 12 * Math.log2(f / Sound.a4);
    $('#t-note').classList.remove('idle');
    let target, label, extra = '';
    const strings = S.tunerMode === 'strings';
    if (strings) {
      let si = 0;
      STRINGS.forEach((s, i) => { if (Math.abs(mf - s.midi) < Math.abs(mf - STRINGS[si].midi)) si = i; });
      target = STRINGS[si].midi;
      label = STRINGS[si].name;
      $$('#t-strings span').forEach((s, i) => s.classList.toggle('on', i === si));
      $('#t-note').innerHTML = esc(label) + '<small>string</small>';
    } else {
      target = Math.round(mf);
      const n = anyNoteFromMidi(ScalesUI.key, target);
      label = n.name;
      if (target >= LOW_MIDI && target <= HIGH_MIDI) extra = ' ' + n.name + ' is ' + fingerText(positionsFor(n)[0]) + '.';
      $('#t-note').textContent = label;
    }
    const cents = (mf - target) * 100;
    const needle = $('#t-needle');
    needle.style.left = (50 + Math.max(-50, Math.min(50, cents)) * 0.8) + '%';
    const good = Math.abs(cents) <= 6;
    needle.className = 't-needle live' + (good ? ' good' : '');
    let text;
    if (good) text = 'In tune.';
    else if (strings) {
      const far = Math.abs(cents) > 50;
      text = cents < 0
        ? (far ? 'Much too low. Tighten the ' + label + ' string.' : 'A little flat. Tighten it slightly.')
        : (far ? 'Much too high. Loosen the ' + label + ' string.' : 'A little sharp. Loosen it slightly.');
    } else {
      text = cents < 0 ? 'A little flat. Lean the finger towards the bridge.' : 'A little sharp. Lean the finger back towards the scroll.';
    }
    status(text + extra, good);
  }

  function sample() {
    if (!analyser) return;
    analyser.getFloatTimeDomainData(buf);
    const r = detectPitch(buf, Sound.ctx.sampleRate);
    const now = performance.now();
    if (r && r.clarity > 0.8 && r.freq > 180 && r.freq < 2700) {
      hist.push(r.freq);
      if (hist.length > 5) hist.shift();
      lastHeard = now;
      const sorted = hist.slice().sort((a, b) => a - b);
      show(sorted[sorted.length >> 1]);
    } else if (now - lastHeard > 900) {
      hist = [];
      idle();
    }
  }

  function fail(text) {
    listening = false;
    $('#t-listen').textContent = 'Listen';
    status(text);
  }

  async function start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      fail('This browser cannot give the app a microphone. Open it from Safari or the Home Screen icon.');
      return;
    }
    // Ask for the microphone first, before any sound is set up. On iPhone the "playback" sound mode the app uses
    // can stop the request from ever showing, so the mode goes back to automatic while the microphone is asked for.
    Sound.setSession('auto');
    status('Asking for the microphone…');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      Sound.setSession('playback');
      let framed = false;
      try { framed = window.self !== window.top; } catch (x) { framed = true; }
      const name = (e && e.name) || 'Error';
      if (framed) fail('The tuner cannot use the microphone inside this preview. It works in the installed app.');
      else if (name === 'NotAllowedError') fail('The microphone was blocked. On the iPhone or iPad: Settings › Apps › Safari › Microphone › Ask, then press Listen again. (' + name + ')');
      else if (name === 'NotFoundError') fail('No microphone was found on this device. (' + name + ')');
      else fail('The microphone could not start: ' + name + '. Close the app fully and try again.');
      return;
    }
    const c = Sound.ensure();
    Sound.setSession('play-and-record');
    try {
      src = c.createMediaStreamSource(stream);
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
      fail('The microphone started but the app could not hear it: ' + ((e && e.name) || 'Error') + '.');
      return;
    }
    analyser = c.createAnalyser();
    analyser.fftSize = 4096;
    src.connect(analyser);
    buf = new Float32Array(analyser.fftSize);
    hist = []; lastHeard = 0; listening = true;
    timer = setInterval(sample, 70);
    $('#t-listen').textContent = 'Stop';
    idle();
    App.refreshWake();
  }

  function stop() {
    clearInterval(timer); timer = null;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (src) { try { src.disconnect(); } catch (e) { /* already gone */ } }
    stream = src = analyser = null;
    if (listening) Sound.setSession('playback');
    listening = false;
    $('#t-listen').textContent = 'Listen';
    idle();
    App.refreshWake();
  }

  function stopRef() {
    clearTimeout(refTimer);
    if (ref) { Sound.release(ref.h); ref.btn.classList.remove('sounding'); ref = null; }
  }
  function playRef(btn, midi) {
    const same = ref && ref.btn === btn;
    stopRef();
    if (same) return;
    ref = { btn, h: Sound.tone(midi, 5) };
    btn.classList.add('sounding');
    refTimer = setTimeout(stopRef, 5000);
  }

  function render() {
    choice($('#t-mode'), [{ id: 'strings', label: 'Tune the strings' }, { id: 'notes', label: 'Check any note' }], S.tunerMode, (id) => {
      S.tunerMode = id; Store.save(); hist = []; render(); idle();
    });
    $('#t-strings').hidden = S.tunerMode !== 'strings';
  }

  function init() {
    $('#t-strings').innerHTML = STRINGS.map((s) => '<span>' + s.name + '</span>').join('');
    $('#t-refs').innerHTML = STRINGS.map((s) => '<button type="button" class="ghost" data-midi="' + s.midi + '" aria-label="Play the ' + s.name + ' string note">' + s.name + '</button>').join('');
    $('#t-refs').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-midi]');
      if (b) playRef(b, Number(b.getAttribute('data-midi')));
    });
    $('#t-listen').addEventListener('click', () => { if (listening) stop(); else start(); });
    render();
    idle();
  }

  return { init, stop, hide() { stop(); stopRef(); }, get listening() { return listening; } };
})();
