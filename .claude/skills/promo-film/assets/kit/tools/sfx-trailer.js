// Sound design for teaser trailers, synthesised from scratch (oscillators, noise, filters, envelopes: no
// samples, so no licence questions). 48 kHz stereo 16-bit WAV in public/sfx/tr-*.wav.
// Run through tools/sfx.js
const fs = require('fs');
const path = require('path');

const SR = 48000;
const OUT = path.join(__dirname, '..', 'public', 'sfx');
fs.mkdirSync(OUT, { recursive: true });

let seed = 20261128;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const white = () => rnd() * 2 - 1;
const len = (s) => Math.round(s * SR);
const TAU = 2 * Math.PI;

function svf() {
  let low = 0; let band = 0;
  return (x, fc, q) => {
    const f = 2 * Math.sin(Math.PI * Math.min(fc, SR / 6) / SR);
    const high = x - low - q * band;
    band += f * high; low += f * band;
    return { low, band, high };
  };
}

// Schroeder reverb; `size` scales the delay lines (1 = small room, 2.4 = a dark hall).
function reverb(buf, mix = 0.25, decay = 0.8, size = 1, shift = 0) {
  const combs = [1557, 1617, 1491, 1422, 1277, 1356].map((d) => { const n = Math.round(d * size) + shift; return { d: n, b: new Float32Array(n), i: 0, lp: 0 }; });
  const aps = [225, 556, 441].map((d) => { const n = Math.round(d * size) + shift; return { d: n, b: new Float32Array(n), i: 0 }; });
  const out = new Float32Array(buf.length);
  for (let n = 0; n < buf.length; n += 1) {
    let s = 0;
    for (const c of combs) { const y = c.b[c.i]; c.lp += (y - c.lp) * 0.35; c.b[c.i] = buf[n] + c.lp * decay; c.i = (c.i + 1) % c.d; s += y; }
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
const tailFade = (a, ms = 30) => { const k = len(ms / 1000); for (let i = 0; i < k && i < a.length; i += 1) a[a.length - 1 - i] *= i / k; return a; };

// A watch movement: a hard click, a small metallic ring and a wooden body, in a quiet room.
function tick(ring = 2100, body = 640, bright = 1) {
  const n = len(0.5); const out = new Float32Array(n); const f = svf();
  for (let i = 0; i < n; i += 1) {
    const s = i / SR;
    const click = f(white(), 3800 * bright, 0.9).band * Math.exp(-s / 0.0018) * 1.4;
    const r = Math.sin(TAU * ring * s) * Math.exp(-s / 0.011) * 0.55 + Math.sin(TAU * ring * 1.71 * s) * Math.exp(-s / 0.006) * 0.25;
    const b = Math.sin(TAU * body * s) * Math.exp(-s / 0.02) * 0.5;
    out[i] = (click + r + b) * Math.min(1, s / 0.0003);
  }
  return [tailFade(reverb(out, 0.16, 0.6, 1.3)), tailFade(reverb(out, 0.16, 0.6, 1.3, 23))];
}

// The big low hit: a stack of detuned saws on D (D1, D2, A2) through a filter that opens and closes, a sub, a
// crack of noise at the front, soft saturation and a dark hall. One side is detuned a little for width.
function braam(dur = 5.2, side = 0) {
  const n = len(dur); const out = new Float32Array(n); const f = svf(); const fn = svf();
  const notes = [[36.71, 1.0], [73.42, 0.8], [110.0, 0.42], [146.83, 0.2]];
  const voices = [];
  for (const [hz, g] of notes) for (const cents of [-9, 0, 8]) voices.push({ hz: hz * Math.pow(2, (cents + side * 3) / 1200), g, ph: rnd() });
  let sub = 0;
  for (let i = 0; i < n; i += 1) {
    const s = i / SR;
    let x = 0;
    for (const v of voices) { v.ph += v.hz / SR; if (v.ph >= 1) v.ph -= 1; x += (2 * v.ph - 1) * v.g; }
    x /= voices.length * 0.45;
    const cut = 140 + 1500 * Math.exp(-s / 0.55) * Math.min(1, s / 0.03) + 240 * Math.exp(-s / 2.2);
    const amp = Math.min(1, s / 0.022) * (0.55 * Math.exp(-s / 1.5) + 0.45 * Math.exp(-s / 0.5));
    const tone = f(x, cut, 0.55).low * amp;
    sub += TAU * (36.71 + 16 * Math.exp(-s / 0.09)) / SR;
    const subV = Math.sin(sub) * Math.exp(-s / 1.7) * Math.min(1, s / 0.006) * 0.9;
    const crack = fn(white(), 2600, 0.8).low * Math.exp(-s / 0.045) * 0.55;
    out[i] = Math.tanh((tone * 1.9 + subV + crack) * 1.5);
  }
  return tailFade(reverb(out, 0.3, 0.86, 2.4, side * 37), 300);
}

// A tight punch for a line that lands: sub drop, a knock, a crack; short tail.
function punch(dur = 1.8) {
  const n = len(dur); const out = new Float32Array(n); const f = svf();
  let ph = 0; let ph2 = 0;
  for (let i = 0; i < n; i += 1) {
    const s = i / SR;
    ph += TAU * (40 + 58 * Math.exp(-s / 0.07)) / SR; ph2 += TAU * 132 / SR;
    const sub = Math.sin(ph) * Math.exp(-s / 0.42);
    const knock = Math.sin(ph2) * Math.exp(-s / 0.05) * 0.55;
    const crack = f(white(), 1900, 0.8).low * Math.exp(-s / 0.02) * 0.7;
    out[i] = Math.tanh((sub + knock + crack) * 1.7) * Math.min(1, s / 0.003);
  }
  return [tailFade(reverb(out, 0.2, 0.74, 1.8), 120), tailFade(reverb(out, 0.2, 0.74, 1.8, 29), 120)];
}

// The floor drops: a long sub that sinks, with a low rumble.
function boom(dur = 4.6) {
  const n = len(dur); const out = new Float32Array(n); const f = svf();
  let ph = 0;
  for (let i = 0; i < n; i += 1) {
    const s = i / SR;
    ph += TAU * (27 + 38 * Math.exp(-s / 0.45)) / SR;
    const sub = Math.sin(ph) * Math.exp(-s / 1.5);
    const rumble = f(white(), 110, 0.7).low * Math.exp(-s / 0.9) * 0.6;
    out[i] = Math.tanh((sub + rumble) * 1.4) * Math.min(1, s / 0.008);
  }
  return [tailFade(out, 400), tailFade(Float32Array.from(out), 400)];
}

// Tension that keeps rising: octave-spaced tones climbing under a bell-shaped level curve (it never seems to
// arrive), plus a noise sweep; swells, then stops dead.
function rise(dur = 4.0, side = 0) {
  const n = len(dur); const out = new Float32Array(n); const f = svf();
  const K = 6; const phases = new Float64Array(K);
  for (let i = 0; i < n; i += 1) {
    const t = i / n;
    let x = 0;
    for (let k = 0; k < K; k += 1) {
      const pos = (k + t * 1.6) / K;                    // 0..1.27 across the stack
      const hz = 55 * Math.pow(2, pos * 5.2) * (1 + side * 0.004);
      phases[k] += TAU * hz / SR;
      const w = Math.exp(-Math.pow((pos - 0.55) / 0.26, 2));
      x += Math.sin(phases[k]) * w;
    }
    const noise = f(white(), 300 * Math.pow(24, t), 0.5).band * 0.55;
    out[i] = (x * 0.32 + noise) * Math.pow(t, 1.9);
  }
  return tailFade(reverb(out, 0.22, 0.8, 2.0, side * 31), 18);
}

// The air goes out of the room: a reverse swell into a dead stop (before a hit, or before silence).
function suck(dur = 1.1) {
  const n = len(dur); const out = new Float32Array(n); const f = svf(); let ph = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / n;
    ph += TAU * (60 + 240 * t * t) / SR;
    out[i] = (f(white(), 900 + 7000 * t, 0.6).high * 0.9 + Math.sin(ph) * 0.35) * Math.pow(t, 3.2);
  }
  return [tailFade(out, 12), tailFade(Float32Array.from(out), 12)];
}

// One note of the ostinato: a short, muted low string: saws through a closing filter, a little bow noise.
function pluck(hz = 73.42, dur = 0.42, bright = 1) {
  const n = len(dur); const out = new Float32Array(n); const f = svf(); const fn = svf();
  const vs = [-6, 0, 7].map((c) => ({ hz: hz * Math.pow(2, c / 1200), ph: rnd() }));
  for (let i = 0; i < n; i += 1) {
    const s = i / SR;
    let x = 0;
    for (const v of vs) { v.ph += v.hz / SR; if (v.ph >= 1) v.ph -= 1; x += 2 * v.ph - 1; }
    const cut = 160 + 900 * bright * Math.exp(-s / 0.05);
    const bow = fn(white(), 1400, 0.9).band * Math.exp(-s / 0.012) * 0.3;
    out[i] = (f(x / 3, cut, 0.7).low * 1.4 + bow) * Math.min(1, s / 0.004) * Math.exp(-s / 0.11);
  }
  return [tailFade(reverb(out, 0.14, 0.6, 1.5), 40), tailFade(reverb(out, 0.14, 0.6, 1.5, 19), 40)];
}

// A low held tone under the black: D with a slow beat between two close tones (for the first seconds and the tails).
function drone(dur = 8.0) {
  const n = len(dur); const L = new Float32Array(n); const R = new Float32Array(n); const f = svf(); const g = svf();
  for (let i = 0; i < n; i += 1) {
    const s = i / SR;
    const env = Math.min(1, s / 1.2) * Math.min(1, (dur - s) / 1.6);
    const a = Math.sin(TAU * 36.71 * s) + 0.5 * Math.sin(TAU * 73.42 * s + 0.3 * Math.sin(TAU * 0.11 * s));
    const b = Math.sin(TAU * 36.95 * s) + 0.5 * Math.sin(TAU * 73.9 * s);
    const air = f(white(), 240, 0.8).low * 0.25;
    const air2 = g(white(), 260, 0.8).low * 0.25;
    L[i] = Math.tanh((a * 0.5 + air) * 1.2) * env;
    R[i] = Math.tanh((b * 0.5 + air2) * 1.2) * env;
  }
  return [L, R];
}

// The rise that never arrives (a Shepard glissando): octave-spaced tones climb for ever under a fixed bell of
// level, so the ear hears a pitch that keeps rising and gets nowhere. Voiced as a low string section: each tone is
// three detuned band-limited saws with a quieter stack a fifth above, a nervous bow tremolo, bow noise, a filter
// that keeps the whole thing below the voice, and a dark hall. The level is flat (the film sets the swell); it
// opens a little over its last 18 s and stops dead: a film plays its END.
function shepard(dur = 34, side = 0) {
  const n = len(dur); const out = new Float32Array(n); const lp = svf(); const lp2 = svf(); const bow = svf();
  const K = 8; const base = 27.5; const rate = 1 / 6.0;
  const det = [-9, 0, 8].map((c) => Math.pow(2, (c + side * 3) / 1200));
  const stacks = [[1, 1.0], [1.4983, 0.3]];
  const ph = new Float64Array(stacks.length * K * det.length);
  for (let i = 0; i < ph.length; i += 1) ph[i] = rnd();
  const tph = det.map(() => rnd() * TAU);
  const blep = (t, dt) => { if (t < dt) { const u = t / dt; return u + u - u * u - 1; } if (t > 1 - dt) { const u = (t - 1) / dt; return u * u + u + u + 1; } return 0; };
  for (let i = 0; i < n; i += 1) {
    const s = i / SR;
    const u = Math.max(0, Math.min(1, (s - (dur - 18)) / 18));
    const centre = 2.35 + 0.55 * u;                       // octaves above 27.5 Hz: 140 Hz -> 205 Hz
    // bowed tremolo: each of the three desks shakes at its own speed
    const tr = det.map((_, d) => 1 - 0.34 * (0.5 + 0.5 * Math.sin(TAU * (9.2 + d * 1.1) * s + tph[d] + 0.9 * Math.sin(TAU * (0.31 + d * 0.07) * s))));
    let x = 0; let q = 0;
    for (const [mul, g] of stacks) {
      for (let k = 0; k < K; k += 1) {
        const pos = (k + rate * s) % K;
        const w = Math.exp(-Math.pow((pos - centre) / 0.95, 2));
        const dt0 = base * Math.pow(2, pos) * mul / SR;
        for (let d = 0; d < det.length; d += 1) {
          const dt = dt0 * det[d];
          ph[q] += dt; if (ph[q] >= 1) ph[q] -= 1;
          if (w > 2e-4 && dt < 0.2) x += (2 * ph[q] - 1 - blep(ph[q], dt)) * w * g * tr[d];
          q += 1;
        }
      }
    }
    const cut = 620 + 360 * u + 760 * u * u * u;
    const y = lp2(lp(x * 0.2, cut, 0.9).low, cut * 1.15, 1.2).low;
    const hair = bow(white(), 480 + 260 * u, 0.5).band * (0.035 + 0.03 * u) * (0.6 + 0.4 * Math.sin(TAU * 7.3 * s));
    out[i] = Math.tanh((y + hair) * (1.5 + 1.3 * u * u)) * Math.min(1, s / 0.5);
  }
  return tailFade(reverb(out, 0.4, 0.88, 2.6, side * 41), 22);
}

writeWav('tr-tick', ...tick(2100, 640, 1), -9);
writeWav('tr-tock', ...tick(1480, 430, 0.8), -10);
writeWav('tr-braam', braam(5.2, 0), braam(5.2, 1), -1.5);
writeWav('tr-punch', ...punch(1.8), -2.5);
writeWav('tr-boom', ...boom(4.6), -2.5);
writeWav('tr-rise', rise(4.0, 0), rise(4.0, 1), -5);
writeWav('tr-rise-short', rise(2.0, 0), rise(2.0, 1), -6);
writeWav('tr-suck', ...suck(1.1), -7);
writeWav('tr-pluck', ...pluck(73.42, 0.42, 1), -8);
writeWav('tr-pluck-hi', ...pluck(87.31, 0.42, 1.2), -8);
writeWav('tr-drone', ...drone(8.0), -10);
writeWav('tr-shepard', shepard(34, 0), shepard(34, 1), -6);
