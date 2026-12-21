'use strict';
/* Sound: metronome clicks, a plain fiddle-like tone, and drones. Everything is synthesised, so nothing needs downloading. */

const Sound = (() => {
  let ctx = null, master = null;
  const bus = {};
  const vol = { click: 0.8, notes: 0.8, drone: 0.5 };
  let a4 = 440;
  const live = new Set();
  let drone = null;

  function setSession(type) {
    // On iPhone this keeps sound playing when the ring/silent switch is set to silent.
    try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) { /* not supported */ }
  }

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC({ latencyHint: 'interactive' });
      master = ctx.createDynamicsCompressor();
      master.threshold.value = -14; master.knee.value = 12; master.ratio.value = 5;
      master.attack.value = 0.003; master.release.value = 0.2;
      const out = ctx.createGain(); out.gain.value = 0.9;
      master.connect(out); out.connect(ctx.destination);
      ['click', 'notes', 'drone'].forEach((k) => {
        bus[k] = ctx.createGain(); bus[k].gain.value = vol[k]; bus[k].connect(master);
      });
      setSession('playback');
    }
    if (ctx.state !== 'running' && ctx.resume) ctx.resume().catch(() => {});
    return ctx;
  }

  function now() { return ctx ? ctx.currentTime : 0; }
  function freq(midi) { return a4 * Math.pow(2, (midi - 69) / 12); }

  const clickLog = [];
  function click(time, kind) {
    if (!ctx) return;
    clickLog.push(time); if (clickLog.length > 48) clickLog.shift();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = kind === 'accent' ? 1760 : kind === 'beat' ? 1175 : 880;
    const peak = kind === 'accent' ? 1 : kind === 'beat' ? 0.62 : 0.22;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);
    o.connect(g); g.connect(bus.click);
    o.start(time); o.stop(time + 0.09);
  }

  /* One bow stroke: one or more notes [{midi, time, dur}] played without re-attacking, so slurs sound slurred. */
  function stroke(notes, level) {
    if (!ctx || !notes.length) return;
    const t0 = Math.max(notes[0].time, ctx.currentTime);
    const last = notes[notes.length - 1];
    const t1 = Math.max(last.time + last.dur, t0 + 0.05);
    const len = t1 - t0;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 520; body.Q.value = 1.2; body.gain.value = 5;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.Q.value = 0.8;
    const g = ctx.createGain();
    const attack = Math.min(0.035, len * 0.25), release = Math.min(0.07, len * 0.3);
    const peak = (level == null ? 1 : level) * 0.42;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + attack);
    g.gain.setValueAtTime(peak, t1 - release);
    g.gain.linearRampToValueAtTime(0, t1);
    notes.forEach((n, i) => o.frequency.setValueAtTime(freq(n.midi), i === 0 ? t0 : n.time));
    o.connect(body); body.connect(lp); lp.connect(g); g.connect(bus.notes);
    o.start(t0); o.stop(t1 + 0.03);
    const h = { o, g };
    live.add(h);
    o.onended = () => live.delete(h);
    return h;
  }
  function tone(midi, dur) {
    if (!ensure()) return null;
    return stroke([{ midi, time: ctx.currentTime + 0.02, dur: dur || 0.9 }]);
  }
  function release(h) {
    if (!h || !ctx) return;
    const t = ctx.currentTime;
    try {
      h.g.gain.cancelScheduledValues(t);
      h.g.gain.setTargetAtTime(0, t, 0.015);
      h.o.stop(t + 0.08);
    } catch (e) { /* already stopped */ }
  }
  function stopNotes() { live.forEach(release); }

  function startDrone(midis) {
    if (!ensure()) return;
    stopDrone();
    const t = ctx.currentTime;
    const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.12);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.5;
    lp.connect(g); g.connect(bus.drone);
    const oscs = [];
    midis.forEach((m, i) => {
      [-3, 3].forEach((cents) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.value = freq(m); o.detune.value = cents;
        const og = ctx.createGain(); og.gain.value = i === 0 ? 0.2 : 0.11;
        o.connect(og); og.connect(lp); o.start(t);
        oscs.push(o);
      });
    });
    drone = { g, oscs, midis: midis.slice() };
  }
  function stopDrone() {
    if (!drone || !ctx) { drone = null; return; }
    const t = ctx.currentTime, d = drone;
    drone = null;
    d.g.gain.cancelScheduledValues(t);
    d.g.gain.setTargetAtTime(0, t, 0.06);
    d.oscs.forEach((o) => { try { o.stop(t + 0.4); } catch (e) { /* already stopped */ } });
  }

  function setVolume(kind, v) {
    vol[kind] = v;
    if (bus[kind]) bus[kind].gain.setTargetAtTime(v, ctx.currentTime, 0.02);
  }

  return {
    ensure, now, freq, click, stroke, tone, release, stopNotes, startDrone, stopDrone, setVolume, setSession,
    get ctx() { return ctx; },
    get a4() { return a4; },
    set a4(v) { a4 = v; },
    get droneOn() { return !!drone; },
    clickTimes: () => clickLog,
  };
})();
