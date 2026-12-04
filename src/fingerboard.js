'use strict';
/* The fingerboard chart: nut at the top, G D A E strings left to right, spaced the way a real neck is. */

const FB = { W: 300, H: 486, nutY: 74, endY: 476, openY: 46, scale: 1112, xs0: [72, 124, 176, 228], xs1: [57, 119, 181, 243] };
function fbY(offset) { return offset <= 0 ? FB.openY : FB.nutY + FB.scale * (1 - Math.pow(2, -offset / 12)); }
function fbX(string, y) {
  const t = Math.max(0, (y - FB.nutY) / (FB.endY - FB.nutY));
  return FB.xs0[string] + (FB.xs1[string] - FB.xs0[string]) * t;
}

function createFingerboard(svg, onTap) {
  svg.setAttribute('viewBox', '0 0 ' + FB.W + ' ' + FB.H);
  let base = '';
  base += '<path class="fb-peg" d="M58 3 H242 L248 ' + (FB.nutY - 6) + ' H52 Z"/>';
  base += '<path class="fb-board" d="M50 ' + FB.nutY + ' H250 L268 ' + FB.endY + ' Q150 ' + (FB.endY + 12) + ' 32 ' + FB.endY + ' Z"/>';
  base += '<rect class="fb-nut" x="48" y="' + (FB.nutY - 6) + '" width="204" height="7" rx="2"/>';
  [[2, '1'], [4, '2'], [5, '3'], [7, '4']].forEach(([off, lab]) => {
    const y = fbY(off);
    const x1 = fbX(0, y) - 22, x2 = fbX(3, y) + 22;
    base += '<line class="fb-tape" x1="' + x1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>';
    base += '<text class="fb-finger" x="14" y="' + (y + 4.5).toFixed(1) + '">' + lab + '</text>';
  });
  STRINGS.forEach((s, i) => {
    const w = [3.2, 2.5, 1.9, 1.3][i];
    base += '<path class="fb-string" stroke-width="' + w + '" d="M' + FB.xs0[i] + ' 25 V' + FB.nutY + ' L' + FB.xs1[i] + ' ' + FB.endY + '"/>';
    base += '<text class="fb-sname" x="' + FB.xs0[i] + '" y="17">' + s.name + '</text>';
  });
  base += '<text class="fb-finger fb-cap" x="14" y="' + (FB.nutY - 22) + '">finger</text>';
  svg.innerHTML = base + '<g class="fb-marks"></g><g class="fb-ghost" hidden><circle r="13"/></g>';
  const layer = svg.querySelector('.fb-marks');
  const ghost = svg.querySelector('.fb-ghost');

  function tapFrom(evt) {
    const g = evt.target.closest ? evt.target.closest('.mk') : null;
    if (!g || !onTap) return;
    onTap(Number(g.getAttribute('data-midi')), Number(g.getAttribute('data-s')), g);
  }
  svg.addEventListener('click', tapFrom);
  svg.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapFrom(e); } });

  function render(markers) {
    const order = { dim: 0, note: 1, tonic: 2 };
    const sorted = markers.slice().sort((a, b) => order[a.role] - order[b.role]);
    layer.innerHTML = sorted.map((m) => {
      const y = fbY(m.offset), x = fbX(m.string, y);
      const dim = m.role === 'dim';
      const r = dim ? 8 : m.offset === 0 ? 16 : 19;
      const cls = 'mk ' + m.role + (m.alt ? ' alt' : '') + (m.offset === 0 ? ' open' : '') + (m.label && m.label.length > 2 ? ' long' : '');
      return '<g class="' + cls + '" data-midi="' + m.midi + '" data-s="' + m.string + '" transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"'
        + ' role="button" tabindex="0" aria-label="' + (m.title || '') + '">'
        + '<circle class="hit" r="23"/><circle class="dot" r="' + r + '"/>'
        + (dim || m.label == null ? '' : '<text dy="0.36em">' + m.label + '</text>') + '</g>';
    }).join('');
  }
  function setActive(midi) {
    layer.querySelectorAll('.mk.on').forEach((g) => g.classList.remove('on'));
    if (midi == null) return;
    layer.querySelectorAll('.mk[data-midi="' + midi + '"]').forEach((g) => g.classList.add('on'));
  }
  function flash(midi, cls, ms) {
    const gs = layer.querySelectorAll('.mk[data-midi="' + midi + '"]');
    gs.forEach((g) => g.classList.add(cls));
    if (ms) setTimeout(() => gs.forEach((g) => g.classList.remove(cls)), ms);
  }
  function clearFlash(cls) { layer.querySelectorAll('.mk.' + cls).forEach((g) => g.classList.remove(cls)); }
  function setGhost(pos) {
    if (!pos) { ghost.setAttribute('hidden', ''); return; }
    const y = fbY(pos.offset), x = fbX(pos.string, y);
    ghost.removeAttribute('hidden');
    ghost.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
  }
  return { render, setActive, flash, clearFlash, setGhost };
}
