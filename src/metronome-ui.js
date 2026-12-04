'use strict';
/* The Metronome screen. */

const MetronomeUI = (() => {
  const S = Store.data.settings;
  let taps = [];

  function type() { return TUNE_TYPES.find((t) => t.id === S.tuneType) || TUNE_TYPES[0]; }
  function running() { return Transport.st.running && Transport.st.mode === 'metronome'; }
  function meterOf(t) { return { beats: t.beats, sub: t.sub, swing: !!t.swing }; }

  function render() {
    const t = type();
    choice($('#m-types'), TUNE_TYPES.map((x) => ({ id: x.id, label: x.label })), t.id, (id) => {
      S.tuneType = id; Store.save();
      if (running()) Transport.st.meter = meterOf(type());
      render();
    });
    $('#m-hint').textContent = t.sig + ' time. ' + t.hint;
    $('#m-sub').checked = S.subOn && t.sub > 1;
    $('#m-sub').disabled = t.sub < 2;
    if (!running()) beatDots($('#m-dots'), t.beats, -1);
  }

  function toggle() {
    if (running()) { Transport.stop(); return; }
    Transport.st.meter = meterOf(type());
    Transport.st.clickOn = true;
    Transport.st.subOn = S.subOn;
    Transport.start('metronome');
  }

  function tap() {
    Sound.ensure();
    const now = performance.now();
    taps = taps.filter((x) => now - x < 2500);
    taps.push(now);
    if (taps.length >= 2) {
      const span = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
      Transport.setBpm(60000 / span);
    }
    $('#m-tap').textContent = taps.length < 2 ? 'Keep tapping…' : 'Tap the tempo';
  }

  function init() {
    holdRepeat($('#m-minus'), () => Transport.setBpm(Transport.st.bpm - 1));
    holdRepeat($('#m-plus'), () => Transport.setBpm(Transport.st.bpm + 1));
    $('#m-slider').addEventListener('input', (e) => Transport.setBpm(Number(e.target.value)));
    $('#m-start').addEventListener('click', toggle);
    $('#m-tap').addEventListener('click', tap);
    $('#m-sub').addEventListener('change', (e) => { S.subOn = e.target.checked; Transport.st.subOn = S.subOn; Store.save(); });
    Transport.on('tempo', (bpm) => { $('#m-bpm').textContent = bpm; $('#m-slider').value = bpm; });
    Transport.on('beat', (e) => { if (Transport.st.mode === 'metronome') beatDots($('#m-dots'), Transport.st.meter.beats, e.beatInBar); });
    Transport.on('state', () => {
      const on = running();
      $('#m-start').classList.toggle('playing', on);
      $('#m-start-text').textContent = on ? 'Stop' : 'Start';
      if (!on) beatDots($('#m-dots'), type().beats, -1);
    });
    render();
  }

  return { init, render };
})();
