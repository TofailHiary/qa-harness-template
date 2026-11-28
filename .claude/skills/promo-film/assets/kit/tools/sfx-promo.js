// Sound effects for promo films, synthesised from scratch (no samples, so no licence questions): every sound is
// computed here from oscillators, noise, filters and envelopes, written as 48 kHz stereo 16-bit WAV.
// Run through tools/sfx.js   -> public/sfx/*.wav
const fs = require('fs');
const path = require('path');

const SR = 48000;
const OUT = path.join(__dirname, '..', 'public', 'sfx');
fs.mkdirSync(OUT, { recursive: true });

// Deterministic noise (the same file every run).
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const white = () => rnd() * 2 - 1;

// State-variable filter (Chamberlin), cutoff/q can change every sample.
function svf() {
  let low = 0; let band = 0;
  return (x, fc, q) => {
    const f = 2 * Math.sin(Math.PI * Math.min(fc, SR / 6) / SR);
    const high = x - low - q * band;
    band += f * high; low += f * band;
    return { low, band, high };
  };
}

// Simple Schroeder reverb for a little space on hits and chimes.
function reverb(buf, mix = 0.25, decay = 0.78) {
  const combs = [1557, 1617, 1491, 1422].map((d) => ({ d, b: new Float32Array(d), i: 0 }));
  const aps = [225, 556].map((d) => ({ d, b: new Float32Array(d), i: 0 }));
  const out = new Float32Array(buf.length);
  for (let n = 0; n < buf.length; n += 1) {
    let s = 0;
    for (const c of combs) { const y = c.b[c.i]; c.b[c.i] = buf[n] + y * decay; c.i = (c.i + 1) % c.d; s += y; }
    s /= combs.length;
    for (const a of aps) { const y = a.b[a.i]; const v = -s + y; a.b[a.i] = s + y * 0.5; a.i = (a.i + 1) % a.d; s = v; }
    out[n] = buf[n] * (1 - mix) + s * mix;
  }
  return out;
}

function writeWav(name, left, right = left, peakDb = -3) {
  let peak = 0;
  for (let i = 0; i < left.length; i += 1) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const g = peak > 0 ? Math.pow(10, peakDb / 20) / peak : 1;
  const n = left.length;
  const b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i += 1) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i] * g)) * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i] * g)) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(path.join(OUT, `${name}.wav`), b);
  console.log(`${name}.wav ${(n / SR).toFixed(2)} s`);
}

const len = (s) => Math.round(s * SR);
const fadeEdges = (a, ms = 4) => { const k = len(ms / 1000); for (let i = 0; i < k && i < a.length; i += 1) { a[i] *= i / k; a[a.length - 1 - i] *= i / k; } return a; };
const pan = (mono, from, to) => {
  const L = new Float32Array(mono.length); const R = new Float32Array(mono.length);
  for (let i = 0; i < mono.length; i += 1) {
    const p = from + (to - from) * (i / mono.length); // -1 left .. 1 right
    const a = (p + 1) * Math.PI / 4;
    L[i] = mono[i] * Math.cos(a); R[i] = mono[i] * Math.sin(a);
  }
  return [L, R];
};

// 1. Whoosh: band-passed noise sweeping up then down, panned across.
function whoosh(dur = 0.7, lo = 260, hi = 4200, end = 700, from = -0.6, to = 0.6) {
  const n = len(dur); const f = svf(); const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const t = i / n;
    const fc = t < 0.55 ? lo * Math.pow(hi / lo, t / 0.55) : hi * Math.pow(end / hi, (t - 0.55) / 0.45);
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, t / 0.6 * 0.5 + (t > 0.6 ? (t - 0.6) / 0.4 * 0.5 : 0))), 1.6);
    out[i] = f(white(), fc, 0.7).band * env;
  }
  return pan(fadeEdges(out), from, to);
}

// 2. Riser: noise sweep plus a rising tone, swelling to a sudden stop (into the impact).
function riser(dur = 3.2) {
  const n = len(dur); const f = svf(); const out = new Float32Array(n);
  let ph1 = 0; let ph2 = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / n;
    const fc = 200 * Math.pow(30, t);
    const tone = 80 * Math.pow(4, t);
    ph1 += 2 * Math.PI * tone / SR; ph2 += 2 * Math.PI * tone * 1.007 / SR;
    const env = Math.pow(t, 2.2);
    out[i] = (f(white(), fc, 0.5).band * 0.8 + (Math.sin(ph1) + Math.sin(ph2)) * 0.18) * env;
  }
  const k = len(0.03); for (let i = 0; i < k; i += 1) out[n - 1 - i] *= i / k;
  return [out, out];
}

// 3. Impact: a deep pitched-down sub, a body thump and a noise crack, with a little space.
function impact(dur = 2.6, soft = false) {
  const n = len(dur); const out = new Float32Array(n); const f = svf();
  let ph = 0; let ph2 = 0;
  for (let i = 0; i < n; i += 1) {
    const s = i / SR;
    const fsub = 38 + 34 * Math.exp(-s / 0.12);
    ph += 2 * Math.PI * fsub / SR; ph2 += 2 * Math.PI * 118 / SR;
    const sub = Math.sin(ph) * Math.exp(-s / (soft ? 0.7 : 0.95));
    const body = Math.sin(ph2) * Math.exp(-s / 0.09) * 0.6;
    const crack = f(white(), 2200, 0.8).low * Math.exp(-s / 0.03) * (soft ? 0.4 : 0.9);
    const atk = Math.min(1, s / 0.004);
    out[i] = Math.tanh((sub + body + crack) * 1.6) * atk;
  }
  const wet = reverb(out, 0.22, 0.8);
  return [wet, wet];
}

// 4. UI tick and click.
function tick() {
  const n = len(0.06); const out = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i += 1) { const s = i / SR; ph += 2 * Math.PI * 2300 / SR; out[i] = Math.sin(ph) * Math.exp(-s / 0.012) + white() * Math.exp(-s / 0.002) * 0.3; }
  return [out, out];
}
function click(pitch = 1) {
  const n = len(0.05); const out = new Float32Array(n); const f = svf(); let ph = 0;
  for (let i = 0; i < n; i += 1) {
    const s = i / SR; ph += 2 * Math.PI * 900 * pitch / SR;
    out[i] = f(white(), 3200 * pitch, 0.9).band * Math.exp(-s / 0.0025) * 1.2 + Math.sin(ph) * Math.exp(-s / 0.008) * 0.5;
  }
  return out;
}

// 5. Typing: soft key clicks at human, uneven intervals.
function typing(dur = 2.0) {
  const n = len(dur); const out = new Float32Array(n);
  let t = 0.03;
  while (t < dur - 0.06) {
    const c = click(0.75 + rnd() * 0.4); const at = len(t); const g = 0.45 + rnd() * 0.4;
    for (let i = 0; i < c.length && at + i < n; i += 1) out[at + i] += c[i] * g;
    t += 0.07 + rnd() * 0.09 + (rnd() < 0.12 ? 0.12 : 0);
  }
  return [out, out];
}

// 6. Success chime: two bell notes, a fifth apart.
function chime() {
  const n = len(1.8); const out = new Float32Array(n);
  const bell = (f0, at, g) => {
    const parts = [[1, 1], [2.756, 0.45], [5.404, 0.25], [8.933, 0.12]];
    for (let i = len(at); i < n; i += 1) {
      const s = (i - len(at)) / SR;
      let v = 0;
      for (const [r, a] of parts) v += Math.sin(2 * Math.PI * f0 * r * s) * a * Math.exp(-s / (0.9 / r));
      out[i] += v * g * Math.min(1, s / 0.002);
    }
  };
  bell(1318.5, 0, 0.6); bell(1975.5, 0.11, 0.5);
  const wet = reverb(out, 0.3, 0.82);
  return [wet, wet];
}

// 7. Shimmer: a bright sparkle for the logo's light sweep.
function shimmer(dur = 1.2) {
  const n = len(dur); const L = new Float32Array(n); const R = new Float32Array(n);
  for (let k = 0; k < 18; k += 1) {
    const f0 = 3800 + rnd() * 5200; const at = rnd() * dur * 0.55; const p = rnd() * 2 - 1;
    for (let i = len(at); i < n; i += 1) {
      const s = (i - len(at)) / SR; const v = Math.sin(2 * Math.PI * f0 * s) * Math.exp(-s / 0.18) * Math.min(1, s / 0.003) * 0.25;
      L[i] += v * (1 - p) / 2; R[i] += v * (1 + p) / 2;
    }
  }
  return [reverb(L, 0.35, 0.8), reverb(R, 0.35, 0.8)];
}

// 8. Error blip: a muted low double buzz for "not tested" in the problem act.
function errorBlip() {
  const n = len(0.42); const out = new Float32Array(n); const f = svf();
  for (let i = 0; i < n; i += 1) {
    const s = i / SR; const on = (s < 0.11) || (s > 0.16 && s < 0.27);
    const sq = Math.sign(Math.sin(2 * Math.PI * 165 * s)) * 0.5 + Math.sin(2 * Math.PI * 82.5 * s) * 0.5;
    out[i] = on ? f(sq, 900, 1.2).low : f(0, 900, 1.2).low;
  }
  return [fadeEdges(out, 6), fadeEdges(Float32Array.from(out), 6)];
}

// 9. Reverse swell: noise rising into a cut (before a big transition).
function swell(dur = 1.3) {
  const n = len(dur); const out = new Float32Array(n); const f = svf();
  for (let i = 0; i < n; i += 1) { const t = i / n; out[i] = f(white(), 1500 + 9000 * t, 0.6).high * Math.pow(t, 3); }
  const k = len(0.02); for (let i = 0; i < k; i += 1) out[n - 1 - i] *= i / k;
  return [out, out];
}

writeWav('whoosh', ...whoosh(0.7), -4);
writeWav('whoosh-soft', ...whoosh(0.45, 400, 3000, 900, -0.3, 0.3), -8);
writeWav('whoosh-rev', ...whoosh(0.7, 260, 4200, 700, 0.6, -0.6), -4);
writeWav('riser', ...riser(3.2), -4);
writeWav('impact', ...impact(2.6), -1.5);
writeWav('impact-soft', ...impact(1.8, true), -4);
writeWav('tick', ...tick(), -10);
{ const c = click(1); writeWav('click', c, c, -9); }
writeWav('typing', ...typing(2.2), -12);
writeWav('chime', ...chime(), -8);
writeWav('shimmer', ...shimmer(1.2), -10);
writeWav('error', ...errorBlip(), -12);
writeWav('swell', ...swell(1.3), -6);
