'use strict';
/* The Practice screen: a timer, a daily routine, a streak and the last four weeks. Kept on this device only. */

const LogUI = (() => {
  const S = Store.data.settings;
  let running = false, lastTick = 0, timer = null, editing = false, selected = null;

  const clock = (secs) => Math.floor(secs / 60) + ':' + String(Math.floor(secs % 60)).padStart(2, '0');
  const practised = (d) => !!d && (d.secs >= 60 || (d.done && d.done.length > 0));

  function streak() {
    const days = Store.data.days, d = new Date();
    if (!practised(days[dayKey(d)])) d.setDate(d.getDate() - 1);
    let n = 0;
    while (practised(days[dayKey(d)])) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function monday() {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }
  function weekSecs() {
    const d = monday(), todayKey = dayKey(new Date());
    let sum = 0;
    for (let i = 0; i < 7; i++) {
      const k = dayKey(d);
      sum += (Store.data.days[k] || { secs: 0 }).secs;
      if (k === todayKey) break;
      d.setDate(d.getDate() + 1);
    }
    return sum;
  }
  function keyOfDay() {
    const d = new Date();
    const n = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return SESSION_KEYS[n % SESSION_KEYS.length];
  }

  function renderStats() {
    const t = Store.today();
    $('#log-timer').textContent = clock(t.secs);
    $('#log-timer').classList.toggle('running', running);
    const run = streak();
    $('#log-streak').textContent = run;
    $('#log-streak-label').textContent = run === 1 ? 'day in a row' : 'days in a row';
    $('#log-week').textContent = fmtDuration(weekSecs());
    $('#log-start').textContent = running ? 'Pause' : t.secs >= 1 ? 'Carry on' : 'Start practice';
  }

  function renderRoutine() {
    const t = Store.today();
    const kotd = keyOfDay().name;
    const text = (r) => r.id === 'r3' ? 'Scale of the day, ' + kotd + ', slowly with the drone' : r.text;
    $('#log-routine').innerHTML = Store.data.routine.map((r) => '<li><label for="rt-' + esc(r.id) + '"><input type="checkbox" id="rt-' + esc(r.id) + '" data-id="' + esc(r.id) + '"'
      + (t.done.includes(r.id) ? ' checked' : '') + '><span>' + esc(text(r)) + '</span></label>'
      + (r.id === 'r3' && !editing ? '<button type="button" class="link" data-kotd>Open</button>' : '')
      + (editing ? '<button type="button" class="del" data-del="' + esc(r.id) + '" aria-label="Remove ' + esc(r.text) + '">&times;</button>' : '') + '</li>').join('');
    $('#log-edit').textContent = editing ? 'Done' : 'Edit';
    $('#log-add-form').hidden = !editing;
  }

  function renderCal() {
    const d = monday();
    const todayKey = dayKey(new Date());
    let h = '', future = false;
    for (let i = 0; i < 7; i++) {
      const k = dayKey(d), rec = Store.data.days[k];
      const mins = rec ? rec.secs / 60 : 0;
      const lvl = mins >= 30 ? 4 : mins >= 20 ? 3 : mins >= 10 ? 2 : practised(rec) ? 1 : 0;
      h += '<button type="button" data-day="' + k + '" class="' + (lvl ? 'l' + lvl : '') + (k === todayKey ? ' today' : '') + (future ? ' future' : '') + '"'
        + (future ? ' disabled' : '') + ' aria-pressed="' + (k === selected) + '" aria-label="' + d.toDateString() + ', ' + Math.round(mins) + ' minutes">' + d.getDate() + '</button>';
      if (k === todayKey) future = true;
      d.setDate(d.getDate() + 1);
    }
    $('#log-cal').innerHTML = h;
  }

  function showDay(k) {
    selected = k;
    renderCal();
    const rec = Store.data.days[k];
    const [y, m, dd] = k.split('-').map(Number);
    const label = new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    if (!practised(rec)) { $('#log-day').textContent = label + ': no practice logged.'; return; }
    const steps = rec.done ? rec.done.length : 0;
    $('#log-day').textContent = label + ': ' + fmtDuration(rec.secs) + (steps ? ', ' + steps + ' routine step' + (steps > 1 ? 's' : '') + ' ticked' : '') + '.' + (rec.note ? ' Notes: ' + rec.note : '');
  }

  function render() {
    renderStats();
    renderRoutine();
    renderCal();
    $('#log-note').value = Store.today().note || '';
  }

  function tick() {
    const now = Date.now();
    Store.today().secs += Math.min((now - lastTick) / 1000, 5);
    lastTick = now;
    Store.save();
    renderStats();
  }
  function setRunning(on) {
    if (on === running) return;
    running = on;
    clearInterval(timer); timer = null;
    if (on) { lastTick = Date.now(); timer = setInterval(tick, 1000); }
    Store.save();
    renderStats();
    renderCal();
    App.refreshWake();
  }
  function nudge(secs) {
    const t = Store.today();
    t.secs = Math.max(0, t.secs + secs);
    Store.save();
    renderStats();
    renderCal();
  }

  let pendingRestore = null;
  async function saveBackup() {
    const text = Store.backup();
    const name = 'Fiddle Practice backup ' + dayKey(new Date()) + '.json';
    const file = (typeof File !== 'undefined') ? new File([text], name, { type: 'application/json' }) : null;
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Fiddle Practice back-up' });
        $('#bk-status').textContent = 'Back-up shared. Save it to Files or send it to yourself.';
        return;
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    $('#bk-status').textContent = 'Back-up saved as ' + name + '.';
  }
  function chooseRestore(file) {
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const b = JSON.parse(rd.result);
        if (!b || b.app !== 'fiddle-practice' || !b.data) throw new Error();
        pendingRestore = rd.result;
        const n = (b.data.tunes || []).length, d = Object.keys(b.data.days || {}).length;
        $('#bk-status').textContent = 'Back-up from ' + (b.saved || '').slice(0, 10) + ': ' + n + ' tunes, ' + d + ' practice days. This replaces everything on this device.';
        $('#bk-confirm').hidden = false;
      } catch (e) { $('#bk-status').textContent = 'That file is not a Fiddle Practice back-up.'; }
      $('#bk-file').value = '';
    };
    rd.readAsText(file);
  }

  function init() {
    $('#bk-save').addEventListener('click', saveBackup);
    $('#bk-file').addEventListener('change', (e) => chooseRestore(e.target.files && e.target.files[0]));
    $('#bk-no').addEventListener('click', () => { pendingRestore = null; $('#bk-confirm').hidden = true; $('#bk-status').textContent = ''; });
    $('#bk-yes').addEventListener('click', () => {
      try { Store.restore(pendingRestore); $('#bk-status').textContent = 'Restored. Reloading…'; setTimeout(() => location.reload(), 400); }
      catch (e) { $('#bk-status').textContent = e.message; }
      $('#bk-confirm').hidden = true;
    });
    $('#log-start').addEventListener('click', () => setRunning(!running));
    $('#log-plus').addEventListener('click', () => nudge(300));
    $('#log-minus').addEventListener('click', () => nudge(-300));
    document.addEventListener('visibilitychange', () => { if (document.hidden) setRunning(false); });
    $('#log-routine').addEventListener('change', (e) => {
      const id = e.target.getAttribute('data-id');
      if (!id) return;
      const t = Store.today();
      t.done = t.done.filter((x) => x !== id);
      if (e.target.checked) t.done.push(id);
      Store.save();
      renderStats();
      renderCal();
    });
    $('#log-routine').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-del]');
      if (!b) return;
      const id = b.getAttribute('data-del');
      Store.data.routine = Store.data.routine.filter((r) => r.id !== id);
      Store.save();
      renderRoutine();
    });
    $('#log-edit').addEventListener('click', () => { editing = !editing; renderRoutine(); });
    $('#log-add-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('#log-add-text').value.trim();
      if (!text) return;
      Store.data.routine.push({ id: 'r' + Date.now().toString(36), text });
      $('#log-add-text').value = '';
      Store.save();
      renderRoutine();
    });
    $('#log-note').addEventListener('input', (e) => { Store.today().note = e.target.value; Store.save(); });
    $('#log-cal').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-day]');
      if (b && !b.disabled) showDay(b.getAttribute('data-day'));
    });
    $('#log-routine').addEventListener('click', (e) => {
      if (!e.target.closest('[data-kotd]')) return;
      e.preventDefault();
      S.keyId = keyOfDay().id; S.pattern = 'scale'; S.drone = 'tonic'; Store.save();
      ScalesUI.render(); EarUI.keyChanged();
      App.show('scales');
    });
    render();
  }

  return { init, show: render, get running() { return running; } };
})();
