'use strict';
/* Small helpers, and everything that is remembered on this device (settings and the practice log). */

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

/* A row of buttons where exactly one is chosen. */
function choice(host, items, current, onPick) {
  host.innerHTML = items.map((it) => '<button type="button" data-id="' + esc(it.id) + '" aria-pressed="' + (it.id === current) + '"'
    + (it.title ? ' aria-label="' + esc(it.title) + '"' : '') + (it.disabled ? ' disabled' : '') + '>' + esc(it.label) + '</button>').join('');
  host.onclick = (e) => {
    const b = e.target.closest('button[data-id]');
    if (!b || b.disabled) return;
    onPick(b.getAttribute('data-id'));
  };
}

/* Holding a button down repeats it, for the tempo buttons. */
function holdRepeat(btn, fn) {
  let t1 = null, t2 = null;
  const clear = () => { clearTimeout(t1); clearInterval(t2); t1 = t2 = null; };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    fn();
    clear();
    t1 = setTimeout(() => { t2 = setInterval(fn, 90); }, 420);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, clear));
  btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } });
}

function dayKey(d) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function fmtDuration(secs) {
  const m = Math.round(secs / 60);
  if (m < 60) return m + ' min';
  return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
}

const Store = (() => {
  const KEY = 'fiddle-practice-v1';
  const defaults = () => ({
    settings: {
      keyId: 'D-major', pattern: 'scale', chordDegree: 0, range: 'oct1', labelMode: 'name',
      rhythm: 'slow', bowing: 'single', loop: true, clickOn: true, drone: 'off',
      bpm: 72, tuneType: 'reel', subOn: true,
      vol: { click: 0.8, notes: 0.8, drone: 0.5 }, a4: 440,
      earLevel: 'five', earCount: 2, earLabel: 'name', tunerMode: 'strings', tab: 'scales',
    },
    routine: [
      { id: 'r1', text: 'Tune up' },
      { id: 'r2', text: 'Long slow bows on the open strings' },
      { id: 'r3', text: 'Scale of the day, slowly, with the drone on' },
      { id: 'r4', text: 'Its arpeggio, then the scale in thirds' },
      { id: 'r5', text: 'The same scale in a jig or reel rhythm' },
      { id: 'r6', text: 'A tune, slowly, one phrase at a time' },
      { id: 'r7', text: 'Play something just for the fun of it' },
    ],
    days: {},
    ear: { best: {} },
  });
  let data = defaults();
  let ok = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      const d = defaults();
      data = Object.assign(d, saved);
      data.settings = Object.assign(defaults().settings, saved.settings || {});
      data.settings.vol = Object.assign(defaults().settings.vol, (saved.settings && saved.settings.vol) || {});
      data.ear = Object.assign({ best: {} }, saved.ear || {});
    }
  } catch (e) { ok = false; }
  let t = null;
  function flush() {
    clearTimeout(t); t = null;
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { ok = false; }
  }
  function save() { if (!t) t = setTimeout(flush, 400); }
  function today() {
    const k = dayKey(new Date());
    if (!data.days[k]) data.days[k] = { secs: 0, done: [], note: '' };
    return data.days[k];
  }
  function reset() { data.days = {}; data.ear = { best: {} }; data.routine = defaults().routine; flush(); }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  /* A back-up holds everything except the Claude key, which stays on this device only. */
  function backup() {
    flush();
    const copy = JSON.parse(JSON.stringify(data));
    if (copy.settings) delete copy.settings.claudeKey;
    return JSON.stringify({ app: 'fiddle-practice', version: 1, saved: new Date().toISOString(), data: copy }, null, 1);
  }
  function restore(text) {
    let b;
    try { b = JSON.parse(text); } catch (e) { throw new Error('That file is not a Fiddle Practice back-up.'); }
    if (!b || b.app !== 'fiddle-practice' || !b.data || typeof b.data !== 'object') throw new Error('That file is not a Fiddle Practice back-up.');
    const key = data.settings && data.settings.claudeKey;
    const next = Object.assign(defaults(), b.data);
    next.settings = Object.assign(defaults().settings, b.data.settings || {});
    if (key) next.settings.claudeKey = key;
    data = next;
    flush();
    return b;
  }
  return { get data() { return data; }, save, flush, today, reset, backup, restore, get ok() { return ok; } };
})();
