'use strict';
/* The fingerboard chart: nut at the top, G D A E strings left to right. It is drawn to fill whatever box it is given,
   with the finger positions spaced the way a real neck is (closer together as you go up). */

function createFingerboard(svg, onTap) {
  let g = null, markers = [], active = null;
  const sticky = {};

  function measure() {
    const box = svg.getBoundingClientRect();
    const w = Math.max(170, Math.round(box.width)), h = Math.max(240, Math.round(box.height));
    const L = 20, R = 5, endY = h - 9, nameY = 15;
    const inset = Math.min(14, (w - L - R) * 0.055);
    const bl0 = L + inset, br0 = w - R - inset, bl1 = L, br1 = w - R;
    const spread = (a, b, m, i) => a + (b - a) * (m + (i * (1 - 2 * m)) / 3);
    const x0 = [0, 1, 2, 3].map((i) => spread(bl0, br0, 0.115, i));
    const x1 = [0, 1, 2, 3].map((i) => spread(bl1, br1, 0.11, i));
    // The dots are as big as the tightest spot allows: 3rd-finger-high next to the 4th finger, or two strings side by side.
    let r = 19, openY = 0, nutY = 0, scale = 0;
    for (let k = 0; k < 4; k++) {
      const ro = r * 0.86;
      openY = nameY + 5 + ro;
      nutY = openY + ro + 9;
      scale = (endY - 7 - r - nutY) / (1 - Math.pow(2, -7 / 12));
      const tight = scale * (Math.pow(2, -6 / 12) - Math.pow(2, -7 / 12));
      r = Math.max(8, Math.min(19, tight * 0.47, (x0[1] - x0[0]) * 0.44));
    }
    return { w, h, L, endY, nameY, bl0, br0, bl1, br1, x0, x1, r, openY, nutY, scale };
  }
  function Y(off) { return off <= 0 ? g.openY : g.nutY + g.scale * (1 - Math.pow(2, -off / 12)); }
  function along(a, b, y) { return a + (b - a) * Math.max(0, (y - g.nutY) / (g.endY - g.nutY)); }
  function X(s, y) { return along(g.x0[s], g.x1[s], y); }

  function draw() {
    g = measure();
    svg.setAttribute('viewBox', '0 0 ' + g.w + ' ' + g.h);
    const f = (n) => n.toFixed(1);
    let s = '<path class="fb-peg" d="M' + f(g.bl0 + 5) + ' 2 H' + f(g.br0 - 5) + ' L' + f(g.br0) + ' ' + f(g.nutY - 5) + ' H' + f(g.bl0) + ' Z"/>';
    s += '<path class="fb-board" d="M' + f(g.bl0) + ' ' + f(g.nutY) + ' H' + f(g.br0) + ' L' + f(g.br1) + ' ' + f(g.endY)
      + ' Q' + f(g.w / 2) + ' ' + f(g.endY + 8) + ' ' + f(g.bl1) + ' ' + f(g.endY) + ' Z"/>';
    s += '<rect class="fb-nut" x="' + f(g.bl0 - 2) + '" y="' + f(g.nutY - 6) + '" width="' + f(g.br0 - g.bl0 + 4) + '" height="7" rx="2"/>';
    [[2, '1'], [4, '2'], [5, '3'], [7, '4']].forEach(([off, lab]) => {
      const y = Y(off);
      s += '<line class="fb-tape" x1="' + f(along(g.bl0, g.bl1, y) + 3) + '" x2="' + f(along(g.br0, g.br1, y) - 3) + '" y1="' + f(y) + '" y2="' + f(y) + '"/>';
      s += '<text class="fb-finger" x="' + f(g.L / 2) + '" y="' + f(y + 4.5) + '">' + lab + '</text>';
    });
    STRINGS.forEach((st, i) => {
      s += '<path class="fb-string" stroke-width="' + [3.2, 2.5, 1.9, 1.3][i] + '" d="M' + f(g.x0[i]) + ' ' + (g.nameY + 6) + ' V' + f(g.nutY) + ' L' + f(g.x1[i]) + ' ' + f(g.endY) + '"/>';
      s += '<text class="fb-sname" x="' + f(g.x0[i]) + '" y="' + g.nameY + '">' + st.name + '</text>';
    });
    svg.innerHTML = s + '<g class="fb-marks"></g>';
    paint();
  }

  function paint() {
    const layer = svg.querySelector('.fb-marks');
    if (!layer) return;
    const order = { dim: 0, note: 1, tonic: 2 };
    const r = g.r;
    layer.innerHTML = markers.slice().sort((a, b) => order[a.role] - order[b.role]).map((m) => {
      const y = Y(m.offset), x = X(m.string, y);
      const dim = m.role === 'dim';
      const rr = dim ? r * 0.42 : m.offset === 0 ? r * 0.86 : r;
      const long = m.label && m.label.length > 2;
      const cls = 'mk ' + m.role + (m.alt ? ' alt' : '') + (m.offset === 0 ? ' open' : '');
      return '<g class="' + cls + '" data-midi="' + m.midi + '" data-s="' + m.string + '" transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"'
        + ' role="button" tabindex="0" aria-label="' + (m.title || '') + '">'
        + '<circle class="hit" r="' + (r + 5).toFixed(1) + '"/><circle class="dot" r="' + rr.toFixed(1) + '"/>'
        + (dim || !m.label ? '' : '<text dy="0.36em" style="font-size:' + (r * (long ? 0.68 : 0.8)).toFixed(1) + 'px">' + m.label + '</text>') + '</g>';
    }).join('');
    if (active != null) mark(active, 'on', true);
    Object.keys(sticky).forEach((midi) => mark(midi, sticky[midi], true));
  }
  function mark(midi, cls, on) {
    svg.querySelectorAll('.mk[data-midi="' + midi + '"]').forEach((el) => el.classList.toggle(cls, on));
  }

  function tapFrom(evt) {
    const el = evt.target.closest ? evt.target.closest('.mk') : null;
    if (!el || !onTap) return;
    onTap(Number(el.getAttribute('data-midi')), Number(el.getAttribute('data-s')));
  }
  svg.addEventListener('click', tapFrom);
  svg.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapFrom(e); } });
  if (window.ResizeObserver) {
    new ResizeObserver(() => {
      const b = svg.getBoundingClientRect();
      if (b.width < 20 || b.height < 20) return;      // hidden tab
      if (!g || Math.abs(b.width - g.w) > 1 || Math.abs(b.height - g.h) > 1) draw();
    }).observe(svg);
  }

  return {
    render(list) { markers = list; if (!g) draw(); else paint(); },
    setActive(midi) {
      svg.querySelectorAll('.mk.on').forEach((el) => el.classList.remove('on'));
      active = midi;
      if (midi != null) mark(midi, 'on', true);
    },
    /* Colour a dot. With ms it fades back by itself; without, it stays until clearFlash. */
    flash(midi, cls, ms) {
      mark(midi, cls, true);
      if (ms) setTimeout(() => { if (sticky[midi] !== cls) mark(midi, cls, false); }, ms); else sticky[midi] = cls;
    },
    clearFlash() {
      Object.keys(sticky).forEach((midi) => { mark(midi, sticky[midi], false); delete sticky[midi]; });
      svg.querySelectorAll('.mk.good,.mk.bad,.mk.sharp,.mk.flat').forEach((el) => el.classList.remove('good', 'bad', 'sharp', 'flat'));
    },
  };
}
