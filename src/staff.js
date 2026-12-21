'use strict';
/* The stave: treble clef, key signature, the notes of the exercise with their names, slurs and bow marks. */

const SIG_STEPS = {
  sharp: { F: 8, C: 5, G: 9, D: 6, A: 3, E: 7, B: 4 },
  flat: { B: 4, E: 7, A: 3, D: 6, G: 2, C: 5, F: 1 },
};

/* opt.compact leaves out the row of note names; opt.scale shrinks the whole drawing (used for the strip on a phone). */
function renderStaff(host, key, ex, opt) {
  const compact = !!(opt && opt.compact), plain = !!(opt && opt.plain), zoom = (opt && opt.scale) || 1;
  const sp = 10, top = 62, bottom = top + 4 * sp;
  const stepY = (d) => bottom - d * sp / 2;
  const gs = sp / (GLYPH_UPM / 4);
  const glyph = (g, x, y, cls, scale) => '<path class="' + (cls || 'st-ink') + '" d="' + g.d + '" transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') scale(' + (scale || gs) + ' ' + (-(scale || gs)) + ')"/>';
  let out = '';
  let x = 8;
  out += glyph(GLYPHS.gClef, x, stepY(2));
  x += 34;
  key.sharps.forEach((L) => { out += glyph(GLYPHS.sharp, x, stepY(SIG_STEPS.sharp[L])); x += 11; });
  key.flats.forEach((L) => { out += glyph(GLYPHS.flat, x, stepY(SIG_STEPS.flat[L])); x += 10; });
  x += 16;

  const per = ex.rhythm.offsets.length, beats = ex.rhythm.beats, dx = 31;
  const xs = [], barAt = [];
  ex.notes.forEach((n, i) => {
    if (i > 0) {
      const onBeat = Math.abs(n.beat - Math.round(n.beat)) < 1e-6;
      x += dx;
      if (per > 1 && onBeat) x += 7;
      if (!plain && onBeat && Math.round(n.beat) % beats === 0) { x += 6; barAt.push(i); }
    }
    xs.push(x);
  });
  const natural = Math.ceil(x + 30);
  const width = Math.max(natural, Math.floor(((opt && opt.minWidth) || 0) / zoom));
  if (width > natural) { const add = (width - natural) / xs.length; xs.forEach((v, i) => { xs[i] = v + add * (i + 0.5); }); }
  const bars = barAt.map((i) => (xs[i - 1] + xs[i]) / 2);
  const ys = ex.notes.map((n) => stepY(n.note.staffStep));

  for (let i = 0; i < 5; i++) out += '<line class="st-line" x1="2" x2="' + (width - 2) + '" y1="' + (top + i * sp) + '" y2="' + (top + i * sp) + '"/>';
  bars.forEach((bx) => { out += '<line class="st-line" x1="' + bx.toFixed(1) + '" x2="' + bx.toFixed(1) + '" y1="' + top + '" y2="' + bottom + '"/>'; });
  out += '<line class="st-line" x1="' + (width - 7) + '" x2="' + (width - 7) + '" y1="' + top + '" y2="' + bottom + '"/>';
  out += '<line class="st-end" x1="' + (width - 3) + '" x2="' + (width - 3) + '" y1="' + top + '" y2="' + bottom + '"/>';

  ex.notes.forEach((n, i) => {
    const d = n.note.staffStep, cx = xs[i], cy = ys[i];
    for (let L = -2; L >= d; L -= 2) out += '<line class="st-line" x1="' + (cx - 10.5) + '" x2="' + (cx + 10.5) + '" y1="' + stepY(L) + '" y2="' + stepY(L) + '"/>';
    for (let L = 10; L <= d; L += 2) out += '<line class="st-line" x1="' + (cx - 10.5) + '" x2="' + (cx + 10.5) + '" y1="' + stepY(L) + '" y2="' + stepY(L) + '"/>';
    const up = d < 4;
    const tonic = n.note.degree === 0;
    out += '<g class="st-note' + (tonic ? ' tonic' : '') + '" data-i="' + i + '">'
      + '<line class="st-stem" x1="' + (cx + (up ? 5.9 : -5.9)).toFixed(1) + '" x2="' + (cx + (up ? 5.9 : -5.9)).toFixed(1) + '" y1="' + (cy + (up ? -1 : 1)) + '" y2="' + (cy + (up ? -31 : 31)) + '"/>'
      + '<ellipse cx="' + cx.toFixed(1) + '" cy="' + cy + '" rx="6.4" ry="4.5" transform="rotate(-22 ' + cx.toFixed(1) + ' ' + cy + ')"/>'
      + (compact ? '' : '<text class="st-name" x="' + cx.toFixed(1) + '" y="153">' + n.note.name + '</text>') + '</g>';
  });

  (plain || (opt && opt.bow === false) ? [] : ex.strokes).forEach((s) => {
    const x1 = xs[s.from], x2 = xs[s.to];
    if (s.to > s.from) {
      let yTop = 1e9;
      for (let i = s.from; i <= s.to; i++) yTop = Math.min(yTop, ys[i] - (ex.notes[i].note.staffStep < 4 ? 35 : 10));
      const ya = Math.min(yTop - 3, top - 6);
      out += '<path class="st-slur" d="M' + (x1 - 1).toFixed(1) + ' ' + ya + ' Q' + ((x1 + x2) / 2).toFixed(1) + ' ' + (ya - 11) + ' ' + (x2 + 1).toFixed(1) + ' ' + ya + '"/>';
    }
    out += s.down
      ? glyph(GLYPHS.downBow, x1 - 5.3, 17, 'st-bow', 0.034)
      : glyph(GLYPHS.upBow, x1 - 3.6, 19, 'st-bow', 0.029);
  });

  const tall = compact ? 136 : 162;
  host.innerHTML = '<svg class="staff-svg" width="' + Math.round(width * zoom) + '" height="' + Math.round(tall * zoom) + '" viewBox="0 0 ' + width + ' ' + tall + '" role="img" aria-label="'
    + key.name + ' on the treble stave: ' + ex.notes.map((n) => n.note.name).join(' ') + '">' + out + '</svg>';
  host.scrollLeft = 0;
  const groups = host.querySelectorAll('.st-note');

  function setActive(idx) {
    host.querySelectorAll('.st-note.on').forEach((g) => g.classList.remove('on'));
    if (idx == null || !groups[idx]) return;
    groups[idx].classList.add('on');
    if (host.scrollWidth > host.clientWidth + 4) {
      const target = Math.max(0, xs[idx] * zoom - host.clientWidth * 0.45);
      if (Math.abs(host.scrollLeft - target) > 40) host.scrollTo({ left: target, behavior: 'smooth' });
    }
  }
  function mark(idx, cls) {
    const g = groups[idx];
    if (!g) return;
    g.classList.remove('good', 'sharp', 'flat', 'bad');
    g.classList.add(cls);
  }
  return { setActive, mark, width };
}
