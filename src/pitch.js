'use strict';
/* Pitch detection for the tuner (the YIN method). Works on a short slice of microphone signal; no DOM here. */

function detectPitch(buf, sampleRate, fMin, fMax) {
  const n = buf.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += buf[i] * buf[i];
  const rms = Math.sqrt(sum / n);
  if (rms < 0.005) return null;
  const tauMax = Math.min(Math.floor(sampleRate / (fMin || 170)), (n >> 1) - 1);
  const tauMin = Math.max(2, Math.floor(sampleRate / (fMax || 2800)));
  const W = n - tauMax;
  const c = new Float32Array(tauMax + 2);
  c[0] = 1;
  let run = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; s += x * x; }
    run += s;
    c[tau] = run > 0 ? (s * tau) / run : 1;
  }
  let tau = -1;
  for (let t = tauMin; t < tauMax; t++) {
    if (c[t] < 0.12) {
      while (t + 1 < tauMax && c[t + 1] < c[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) {
    let best = tauMin;
    for (let t = tauMin; t < tauMax; t++) if (c[t] < c[best]) best = t;
    if (c[best] > 0.3) return null;
    tau = best;
  }
  const a = c[tau - 1], b = c[tau], d = c[tau + 1];
  const den = a - 2 * b + d;
  const shift = den > 1e-9 ? Math.max(-1, Math.min(1, (0.5 * (a - d)) / den)) : 0;
  return { freq: sampleRate / (tau + shift), clarity: 1 - b, rms };
}

if (typeof module !== 'undefined') module.exports = { detectPitch };
