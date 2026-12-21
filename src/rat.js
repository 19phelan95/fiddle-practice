'use strict';
/* Exact fractions for musical time, in quarter-note units: a quarter is 1, an eighth 1/2, a triplet eighth 1/3.
   A value is [numerator, denominator], always reduced, denominator positive. Floats only at drawing time. */

const R = (() => {
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a || 1; }
  function make(n, d) {
    if (d === undefined) d = 1;
    if (!Number.isInteger(n) || !Number.isInteger(d) || d === 0) throw new Error('bad fraction ' + n + '/' + d);
    if (d < 0) { n = -n; d = -d; }
    const g = gcd(n, d);
    const r = [n / g, d / g];
    if (!Number.isSafeInteger(r[0] * 64) || !Number.isSafeInteger(r[1] * 64)) throw new Error('fraction too large');
    return r;
  }
  const add = (a, b) => make(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
  const sub = (a, b) => make(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
  const mul = (a, b) => make(a[0] * b[0], a[1] * b[1]);
  const div = (a, b) => make(a[0] * b[1], a[1] * b[0]);
  const cmp = (a, b) => a[0] * b[1] - b[0] * a[1];
  const eq = (a, b) => a[0] === b[0] && a[1] === b[1];
  const num = (a) => a[0] / a[1];
  const str = (a) => (a[1] === 1 ? String(a[0]) : a[0] + '/' + a[1]);
  const parse = (s) => { const m = /^(-?\d+)(?:\/(\d+))?$/.exec(String(s).trim()); if (!m) throw new Error('bad fraction ' + s); return make(+m[1], m[2] ? +m[2] : 1); };
  const ZERO = [0, 1];
  return { make, add, sub, mul, div, cmp, eq, num, str, parse, ZERO, gcd };
})();

if (typeof module !== 'undefined') module.exports = { R };
