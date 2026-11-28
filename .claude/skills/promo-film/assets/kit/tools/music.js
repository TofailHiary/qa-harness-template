// Music for a film: composed from a description, measured, or a plain bed made here with no key at all.
//
//   node tools/music.js compose <name> "<description>"   Lyria, through a Google AI key -> public/music/<name>.wav
//   node tools/music.js map <file>                       length, loudness per 2 s, and the biggest rises (the hits)
//   node tools/music.js bed dark [seconds]               a low drone that slowly tightens  -> public/music/bed-dark.wav
//   node tools/music.js bed warm [seconds]               a soft major pad                  -> public/music/bed-warm.wav
//
// A film syncs to ONE moment of its track (music.hit in the script = that moment's time in the track, taken from
// `map`). A composed track is new music made for this film; a track from anywhere else needs a licence the user
// holds. The beds are synthesised here (oscillators, noise, filters): nothing to license, and plain on purpose:
// they keep a draft from being silent and they suit a trailer, but a product film deserves a composed track.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { PUB, positional } = require('./lib');

// ---------------------------------------------------------------- measure
function envelope(file, hop = 0.1) {
  const sr = 8000;
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const x = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4));
  const n = Math.floor(sr * hop);
  const out = [];
  for (let i = 0; i + n <= x.length; i += n) {
    let s = 0;
    for (let k = 0; k < n; k += 1) s += x[i + k] * x[i + k];
    out.push(20 * Math.log10(Math.sqrt(s / n) + 1e-9));
  }
  return { hop, db: out, dur: x.length / sr };
}
function hits(env, count = 6) {
  // Loudness rise from the previous 1.5 s to the next 0.5 s, peaks at least 4 s apart.
  const { db, hop } = env;
  const w1 = Math.round(1.5 / hop); const w2 = Math.round(0.5 / hop);
  const mean = (a, b) => { let s = 0; let c = 0; for (let i = Math.max(0, a); i < Math.min(db.length, b); i += 1) { s += db[i]; c += 1; } return c ? s / c : -90; };
  const rise = db.map((_, i) => mean(i, i + w2) - mean(i - w1, i));
  const picks = [];
  for (const [r, i] of rise.map((r, i) => [r, i]).sort((a, b) => b[0] - a[0])) {
    if (picks.length >= count) break;
    if (picks.every((p) => Math.abs(p.i - i) * hop >= 4)) picks.push({ i, t: Math.round(i * hop * 10) / 10, rise: Math.round(r * 10) / 10 });
  }
  return picks.sort((a, b) => a.t - b.t);
}
function mapTrack(file) {
  const env = envelope(file);
  const per = Math.round(2 / env.hop);
  const bars = [];
  for (let i = 0; i < env.db.length; i += per) {
    const seg = env.db.slice(i, i + per);
    const m = seg.reduce((a, b) => a + b, 0) / seg.length;
    bars.push(`${String(Math.round(i * env.hop)).padStart(4)}s ${String(Math.round(m)).padStart(4)} dB ${'#'.repeat(Math.max(0, Math.round((m + 50) / 2)))}`);
  }
  return `  length ${env.dur.toFixed(1)} s\n${bars.map((b) => `  ${b}`).join('\n')}\n  biggest rises: ${hits(env).map((x) => `${x.t}s (+${x.rise} dB)`).join(', ')}`;
}

// ---------------------------------------------------------------- the beds
const SR = 48000; const TAU = 2 * Math.PI;
let seed = 4711;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
function svf() {
  let low = 0; let band = 0;
  return (x, fc, q) => { const f = 2 * Math.sin(Math.PI * Math.min(fc, SR / 6) / SR); const high = x - low - q * band; band += f * high; low += f * band; return low; };
}
function reverb(buf, mix, decay, size, shift = 0) {
  const combs = [1557, 1617, 1491, 1422, 1277, 1356].map((d) => { const n = Math.round(d * size) + shift; return { d: n, b: new Float32Array(n), i: 0, lp: 0 }; });
  const out = new Float32Array(buf.length);
  for (let n = 0; n < buf.length; n += 1) {
    let s = 0;
    for (const c of combs) { const y = c.b[c.i]; c.lp += (y - c.lp) * 0.3; c.b[c.i] = buf[n] + c.lp * decay; c.i = (c.i + 1) % c.d; s += y; }
    out[n] = buf[n] * (1 - mix) + (s / combs.length) * mix;
  }
  return out;
}
function writeWav(file, L, R, peakDb) {
  let peak = 0;
  for (let i = 0; i < L.length; i += 1) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = peak > 0 ? Math.pow(10, peakDb / 20) / peak : 1;
  const n = L.length; const b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i += 1) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * g)) * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * g)) * 32767), 46 + i * 4);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, b);
}
/** One channel of a bed. dark: a D drone with a slow beat and a thin high tone that bends upward. warm: a C major pad. */
function bedChannel(mood, seconds, side) {
  const n = Math.round(seconds * SR); const out = new Float32Array(n); const lp = svf(); const air = svf();
  const notes = mood === 'dark'
    ? [[36.71, 1.0], [73.42, 0.55], [110.0, 0.2]]
    : [[65.41, 0.7], [130.81, 0.8], [196.0, 0.6], [293.66, 0.42], [329.63, 0.34]];
  const voices = [];
  for (const [hz, g] of notes) for (const cents of [-7, 0, 6]) voices.push({ hz: hz * Math.pow(2, (cents + side * 3) / 1200), g, ph: rnd() });
  let hi = 0;
  for (let i = 0; i < n; i += 1) {
    const s = i / SR; const u = s / seconds;
    let x = 0;
    for (const v of voices) { v.ph += v.hz / SR; if (v.ph >= 1) v.ph -= 1; x += (mood === 'dark' ? Math.sin(TAU * v.ph) : 2 * v.ph - 1) * v.g; }
    x /= voices.length * 0.4;
    const swell = 0.72 + 0.28 * Math.sin(TAU * (mood === 'dark' ? 0.045 : 0.07) * s + side);
    const cut = mood === 'dark' ? 220 + 260 * u : 520 + 260 * Math.sin(TAU * 0.05 * s);
    let y = lp(x, cut, 0.8) * swell;
    y += air((rnd() * 2 - 1), mood === 'dark' ? 260 : 900, 0.8) * (mood === 'dark' ? 0.22 : 0.05);
    if (mood === 'dark') {
      // from one third in: a thin string harmonic that bends slowly upward and never arrives
      const a = Math.max(0, (u - 0.33) / 0.67);
      hi += TAU * (587.33 * Math.pow(2, a * 0.5) * (1 + side * 0.002)) / SR;
      y += Math.sin(hi) * 0.05 * a * (0.7 + 0.3 * Math.sin(TAU * 5.1 * s));
    }
    out[i] = Math.tanh(y * 1.3) * Math.min(1, s / 2.5) * Math.min(1, (seconds - s) / 3);
  }
  return reverb(out, mood === 'dark' ? 0.3 : 0.38, 0.86, 2.4, side * 37);
}
function bed(mood, seconds) {
  if (!['dark', 'warm'].includes(mood)) throw new Error('bed: dark or warm');
  const file = path.join(PUB, 'music', `bed-${mood}.wav`);
  writeWav(file, bedChannel(mood, seconds, 0), bedChannel(mood, seconds, 1), -8);
  return file;
}

module.exports = { mapTrack, bed };

if (require.main === module) {
  (async () => {
    const [cmd, a, b] = positional();
    if (cmd === 'compose' && a && b) {
      const { compose } = require('./google');
      const r = await compose({ prompt: b, out: path.join(PUB, 'music', a) });
      console.log(`${path.relative(PUB, r.file)}${r.notes ? `\n  the model's notes: ${r.notes.slice(0, 300)}` : ''}\n${mapTrack(r.file)}`);
    } else if (cmd === 'map' && a) {
      console.log(mapTrack(a));
    } else if (cmd === 'bed' && a) {
      const f = bed(a, Number(b) || 70);
      console.log(`music/${path.basename(f)}\n${mapTrack(f)}`);
    } else {
      console.log('usage: node tools/music.js compose <name> "<description>" | map <file> | bed dark|warm [seconds]');
      process.exit(1);
    }
  })().catch((e) => { console.log('error:', e.message); process.exit(1); });
}
