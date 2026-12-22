'use strict';
/* "Listen to me": the microphone follows him while the app clicks, and each note is marked in tune, sharp, flat,
   a different note, or not heard. Only the middle of each note is judged, so the bow change and the finger
   landing don't count against him, and moments right after a click are skipped so the click isn't heard as a note. */

const Listen = (() => {
  const IN_TUNE = 20;          // cents either way that count as in tune
  const WRONG = 70;            // further than this is a different note
  let stream = null, src = null, analyser = null, buf = null, timer = null, active = false;
  let windows = [], results = [], handler = null;

  async function start() {
    if (active) return { ok: true };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return { ok: false, msg: 'This browser cannot give the app a microphone.' };
    Sound.setSession('auto');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      Sound.setSession('playback');
      let framed = false;
      try { framed = window.self !== window.top; } catch (x) { framed = true; }
      if (framed) return { ok: false, msg: 'Listening needs the installed app; the microphone is blocked in this preview.' };
      if (e && e.name === 'NotAllowedError') return { ok: false, msg: 'The microphone is blocked: Settings › Apps › Safari › Microphone › Ask, then try again.' };
      return { ok: false, msg: 'The microphone could not start (' + ((e && e.name) || 'error') + ').' };
    }
    const c = Sound.ensure();
    Sound.setSession('play-and-record');
    src = c.createMediaStreamSource(stream);
    analyser = c.createAnalyser();
    analyser.fftSize = 2048;
    src.connect(analyser);
    buf = new Float32Array(analyser.fftSize);
    windows = []; results = [];
    active = true;
    timer = setInterval(sample, 20);
    return { ok: true };
  }

  function stop() {
    clearInterval(timer); timer = null;
    // judge whatever was still open
    windows.forEach(finish); windows = [];
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (src) { try { src.disconnect(); } catch (e) { /* gone */ } }
    stream = src = analyser = null;
    if (active) Sound.setSession('playback');
    active = false;
  }

  /* A note the app expects now: midi, and its start and end on the audio clock. */
  function expect(n) {
    if (!active) return;
    const len = n.t1 - n.t0;
    windows.push(Object.assign({ from: n.t0 + Math.min(0.3 * len, 0.12) + 0.04, to: n.t1 - Math.min(0.15 * len, 0.06), cents: [] }, n));
  }

  function median(a) { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; }

  function finish(w) {
    let status, cents = null, heard = null;
    const good = w.cents.filter((c) => Math.abs(c) <= 600);
    if (good.length < 2) status = 'missed';
    else {
      cents = median(good);
      if (Math.abs(cents) > WRONG) { status = 'wrong'; heard = w.midi + Math.round(cents / 100); }
      else status = Math.abs(cents) <= IN_TUNE ? 'good' : cents > 0 ? 'sharp' : 'flat';
    }
    const r = { idx: w.idx, id: w.id, midi: w.midi, name: w.name, status, cents: cents == null ? null : Math.round(cents), heard };
    results.push(r);
    if (handler) handler(r);
  }

  function sample() {
    const c = Sound.ctx;
    if (!analyser || !c) return;
    const now = c.currentTime - Math.min(c.baseLatency || 0, 0.05) - 0.03;   // the mic hears a little later than the clock
    // close windows whose time has passed
    const done = windows.filter((w) => now > w.to + 0.05);
    windows = windows.filter((w) => now <= w.to + 0.05);
    done.forEach(finish);
    const open = windows.filter((w) => now >= w.from && now <= w.to);
    if (!open.length) return;
    if (Sound.clickTimes().some((t) => now >= t - 0.01 && now <= t + 0.11)) return;
    analyser.getFloatTimeDomainData(buf);
    const r = detectPitch(buf, c.sampleRate, 170, 1100);
    if (!r || r.clarity < 0.85) return;
    open.forEach((w) => w.cents.push(1200 * Math.log2(r.freq / Sound.freq(w.midi))));
    // Judge a note as soon as it has settled (six steady readings), instead of waiting for it to end.
    const settled = open.filter((w) => {
      const k = w.cents.length;
      if (k < 6) return false;
      const last = w.cents.slice(-5);
      return Math.max(...last) - Math.min(...last) < 15;
    });
    if (settled.length) {
      windows = windows.filter((w) => !settled.includes(w));
      settled.forEach(finish);
    }
  }

  /* Plain-words summary of a pass: how many in tune and which notes drift. */
  function summary() {
    const judged = results.filter((r) => r.status !== 'missed');
    if (!results.length) return '';
    if (!judged.length) return 'Nothing was heard. Play a little louder, or hold the phone closer to the fiddle.';
    const inTune = results.filter((r) => r.status === 'good').length;
    const byName = {};
    results.filter((r) => r.status === 'sharp' || r.status === 'flat' || r.status === 'good').forEach((r) => {
      (byName[r.name] = byName[r.name] || []).push(r.cents);
    });
    const drift = Object.keys(byName).map((n) => ({ n, c: byName[n].reduce((a, b) => a + b, 0) / byName[n].length, k: byName[n].length }))
      .filter((d) => Math.abs(d.c) > IN_TUNE).sort((a, b) => Math.abs(b.c) - Math.abs(a.c)).slice(0, 2);
    let s = inTune + ' of ' + results.length + ' in tune';
    if (drift.length) s += ' · ' + drift.map((d) => d.n + ' ' + Math.abs(Math.round(d.c)) + '¢ ' + (d.c > 0 ? 'sharp' : 'flat')).join(', ');
    const missed = results.filter((r) => r.status === 'missed').length;
    if (missed) s += ' · ' + missed + ' not heard';
    return s;
  }
  function advice(r) {
    if (r.status === 'good') return r.name + ': in tune';
    if (r.status === 'sharp') return r.name + ': ' + r.cents + ' cents sharp, ease the finger back towards the scroll';
    if (r.status === 'flat') return r.name + ': ' + (-r.cents) + ' cents flat, move the finger up towards the bridge';
    if (r.status === 'wrong') return r.name + ' expected, heard something else';
    return r.name + ': not heard';
  }

  return {
    owner: null,
    start, stop, expect, summary, advice,
    onResult(fn) { handler = fn; },
    get active() { return active; }, get results() { return results; },
    _finishForTest: finish, IN_TUNE, WRONG,
  };
})();

if (typeof module !== 'undefined') module.exports = { Listen };
