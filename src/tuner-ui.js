'use strict';
/* The Tuner screen: listens through the microphone and shows whether a note is flat, sharp or in tune. */

const TunerUI = (() => {
  const S = Store.data.settings;
  let stream = null, src = null, analyser = null, buf = null, timer = null, hist = [], lastHeard = 0, listening = false;
  let shown = null, shownNote = null, lastText = 0;   // the needle glides towards each new reading; the words change at most ~6 times a second
  let ref = null, refTimer = null;

  function status(text, good) {
    const el = $('#t-status');
    el.textContent = text;
    el.classList.toggle('good', !!good);
  }
  /* Pitch trace, like Ableton's tuner: the last few seconds of how far off the note was, so a wobble, a drift or a
     note settling in shows at a glance. The middle line is in tune; the green band is within 5 cents. */
  const TRACE_SECS = 5, trace = [];
  let traceRaf = 0;
  function traceAdd(cents) { trace.push({ t: performance.now(), c: cents }); if (!traceRaf) traceRaf = requestAnimationFrame(drawTrace); }
  function traceGap() { trace.push({ t: performance.now(), c: null }); }
  function drawTrace() {
    traceRaf = 0;
    const cv = $('#t-trace');
    if (!cv || !cv.clientWidth) return;
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const css = getComputedStyle(document.documentElement);
    const col = (v) => css.getPropertyValue(v).trim();
    const yOf = (c) => h / 2 - Math.max(-50, Math.min(50, c)) / 50 * (h / 2 - 4);
    g.fillStyle = col('--accent-soft'); g.fillRect(0, yOf(5), w, yOf(-5) - yOf(5));
    g.strokeStyle = col('--line'); g.lineWidth = 1;
    [-25, 25].forEach((c) => { g.beginPath(); g.moveTo(0, yOf(c)); g.lineTo(w, yOf(c)); g.stroke(); });
    g.strokeStyle = col('--accent'); g.globalAlpha = .5; g.beginPath(); g.moveTo(0, yOf(0)); g.lineTo(w, yOf(0)); g.stroke(); g.globalAlpha = 1;
    g.fillStyle = col('--muted'); g.font = '11px ' + col('--body');
    g.fillText('sharp', 4, 12); g.fillText('flat', 4, h - 4);
    const now = performance.now();
    while (trace.length && now - trace[0].t > TRACE_SECS * 1000 + 200) trace.shift();
    g.lineWidth = 2.5; g.lineJoin = 'round'; g.lineCap = 'round';
    let open = false;
    trace.forEach((p) => {
      const x = w - (now - p.t) / (TRACE_SECS * 1000) * w;
      if (p.c == null) { if (open) g.stroke(); open = false; return; }
      g.strokeStyle = Math.abs(p.c) <= 5 ? col('--good') : col('--ink');
      if (!open) { g.beginPath(); g.moveTo(x, yOf(p.c)); open = true; } else { g.lineTo(x, yOf(p.c)); g.stroke(); g.beginPath(); g.moveTo(x, yOf(p.c)); }
    });
    if (open) g.stroke();
    // keep animating only while there is a line still scrolling across; in silence the trace rests (saves battery)
    const lastSound = trace.reduce((t, p) => (p.c != null ? p.t : t), 0);
    if (listening && now - lastSound < TRACE_SECS * 1000 + 200) traceRaf = requestAnimationFrame(drawTrace);
  }

  function idle() {
    $('#t-note').innerHTML = '&ndash;';
    $('#t-note').classList.add('idle');
    $('#t-needle').className = 't-needle';
    $('#t-needle').style.transform = '';
    $$('#t-strings span, #t-refs button').forEach((s) => s.classList.remove('on'));
    status(listening
      ? (S.tunerMode === 'strings' ? 'Listening…' : 'Listening. Play any note, long and steady.')
      : 'Press Listen, then play or sing');
  }

  function show(f) {
    const mf = 69 + 12 * Math.log2(f / Sound.a4);
    $('#t-note').classList.remove('idle');
    let target, label, extra = '';
    // Like a chromatic tuner: any pitch shows its nearest note. Near an open string (within 70 cents) it becomes
    // that string, lights its button and gives tighten/loosen advice.
    let si = -1;
    STRINGS.forEach((s, i) => { if (Math.abs(mf - s.midi) <= 0.7 && (si < 0 || Math.abs(mf - s.midi) < Math.abs(mf - STRINGS[si].midi))) si = i; });
    const strings = si >= 0;
    $$('#t-refs button').forEach((b, i) => b.classList.toggle('on', i === si));
    if (strings) {
      target = STRINGS[si].midi;
      label = STRINGS[si].name;
      $('#t-note').innerHTML = esc(label) + '<small>string</small>';
    } else {
      target = Math.round(mf);
      const n = anyNoteFromMidi(ScalesUI.key, target);
      label = n.name;
      if (target >= LOW_MIDI && target <= HIGH_MIDI && positionsFor(n).length) extra = ' On the fiddle, ' + n.name + ' is ' + fingerText(positionsFor(n)[0]) + '.';
      $('#t-note').innerHTML = esc(label) + '<small>' + (Math.floor(target / 12) - 1) + '</small>';
    }
    const raw = (mf - target) * 100;
    // Same note: glide quickly towards the new reading. New note: jump straight there.
    shown = (shownNote === target && shown != null) ? shown + (raw - shown) * 0.45 : raw;
    shownNote = target;
    const cents = shown;
    traceAdd(raw);
    const needle = $('#t-needle');
    needle.style.transform = 'translateX(' + (Math.max(-50, Math.min(50, cents)) * 0.8 / 100 * needle.parentNode.clientWidth) + 'px)';
    const good = Math.abs(cents) <= 5;
    needle.className = 't-needle live' + (good ? ' good' : '');
    const now = performance.now();
    if (now - lastText < 160) return;
    lastText = now;
    let text;
    if (good) text = 'In tune.';
    else if (strings) {
      const far = Math.abs(cents) > 50;
      text = cents < 0
        ? (far ? 'Much too low. Tighten the ' + label + ' string.' : 'A little flat. Tighten it slightly.')
        : (far ? 'Much too high. Loosen the ' + label + ' string.' : 'A little sharp. Loosen it slightly.');
    } else {
      text = cents < 0 ? 'A little flat.' : 'A little sharp.';
    }
    status(text + extra, good);
  }

  function sample() {
    if (!analyser) return;
    analyser.getFloatTimeDomainData(buf);
    const r = detectPitch(buf, Sound.ctx.sampleRate, 65, 1400);   // low enough for a man's singing voice
    const now = performance.now();
    if (r && r.clarity > 0.8 && r.freq > 65 && r.freq < 1400) {
      // Drop a single reading that jumps an octave or more away (a bow change or a harmonic), unless it repeats.
      const prev = hist[hist.length - 1];
      hist.push(r.freq);
      if (hist.length > 3) hist.shift();
      if (prev && Math.abs(Math.log2(r.freq / prev)) > 0.9 && !(hist.length > 2 && Math.abs(Math.log2(hist[hist.length - 2] / r.freq)) < 0.05)) { lastHeard = now; return; }
      lastHeard = now;
      show(r.freq);
    } else if (now - lastHeard > 600) {
      hist = []; shown = shownNote = null;
      if (trace.length && trace[trace.length - 1].c != null) traceGap();
      idle();
    }
  }
  let lastSample = 0;
  function loop(ts) {
    if (!listening) return;
    if (!ts || ts - lastSample >= 24) { lastSample = ts || 0; sample(); }   // up to ~40 readings a second
    timer = requestAnimationFrame(loop);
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
    analyser.fftSize = 2048;   // ~43 ms of sound: enough for the G string, short enough to feel instant
    src.connect(analyser);
    buf = new Float32Array(analyser.fftSize);
    hist = []; lastHeard = 0; listening = true; shown = shownNote = null; lastText = 0;
    timer = requestAnimationFrame(loop);
    $('#t-listen').textContent = 'Stop';
    idle();
    App.refreshWake();
  }

  function stop() {
    cancelAnimationFrame(timer); timer = null;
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

  function render() { S.tunerMode = 'strings'; }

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
