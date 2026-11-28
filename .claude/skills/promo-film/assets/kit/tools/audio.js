// Sound helpers for the voice tools: reading a take, finding where speech is, and the clean-up every clip gets.
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const RATE = 24000;

/** Any sound file as 16-bit mono PCM at 24 kHz. */
const toPcm = (file) => execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 's16le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 28 });

/**
 * Where speech is in a 16-bit mono PCM buffer: [{ a, b }] in seconds. Frames quieter than `floorDb` below the
 * loudest frame are silence; runs closer than 0.16 s are one run (a stop consonant is not a pause).
 */
function speechRuns(pcm, rate = RATE, floorDb = -42) {
  const n = Math.floor(pcm.length / 2); const hop = Math.round(rate * 0.02);
  const env = []; let peak = 1;
  for (let i = 0; i + hop <= n; i += hop) {
    let s = 0;
    for (let k = 0; k < hop; k += 1) { const v = pcm.readInt16LE((i + k) * 2); s += v * v; }
    const r = Math.sqrt(s / hop); env.push(r); peak = Math.max(peak, r);
  }
  const thr = peak * Math.pow(10, floorDb / 20);
  const runs = []; let start = null;
  env.forEach((r, i) => {
    if (r > thr && start === null) start = i;
    if (r <= thr && start !== null) { runs.push({ a: start * 0.02, b: i * 0.02 }); start = null; }
  });
  if (start !== null) runs.push({ a: start * 0.02, b: env.length * 0.02 });
  const out = [];
  for (const r of runs) { if (out.length && r.a - out[out.length - 1].b < 0.16) out[out.length - 1].b = r.b; else out.push({ ...r }); }
  return out.filter((r) => r.b - r.a >= 0.06);
}
const slice = (pcm, rate, a, b) => pcm.subarray(Math.max(0, Math.round(a * rate)) * 2, Math.min(pcm.length / 2, Math.round(b * rate)) * 2);

/**
 * PCM -> a finished clip: 48 kHz mono WAV, silence trimmed at both ends, set to -16 LUFS with ONE measured gain
 * and a peak limiter, short fades. Not a dynamic loudness filter: on clips this short it leaves a click at the
 * start and a burst after the speech.
 */
function finishClip(pcmBuf, rate, out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const pcm = out.replace(/\.wav$/i, '.pcm');
  fs.writeFileSync(pcm, pcmBuf);
  const trim = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08,areverse';
  const trimmed = out.replace(/\.wav$/i, '.trim.wav');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', String(rate), '-ac', '1', '-i', pcm, '-af', trim, '-ar', '48000', '-c:a', 'pcm_f32le', trimmed]);
  const meas = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', trimmed, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const li = Number((meas.match(/Integrated loudness:\s*[\r\n]+\s*I:\s*(-?[\d.]+)/) || [])[1]);
  const gain = Number.isFinite(li) && li > -60 ? -16 - li : 0;
  const d = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', trimmed]).toString().trim());
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', trimmed,
    '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:attack=5:release=50:level=false,afade=t=in:d=0.01,afade=t=out:st=${Math.max(0, d - 0.03).toFixed(3)}:d=0.03`,
    '-ar', '48000', '-c:a', 'pcm_s16le', out]);
  fs.unlinkSync(trimmed);
  fs.unlinkSync(pcm);
  return out;
}

/** A silent clip of a given length: the stand-in for a line that is not voiced yet. */
function silentClip(seconds, out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', seconds.toFixed(2), '-c:a', 'pcm_s16le', out]);
  return out;
}

const wordsOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9\s'-]/g, ' ').split(/[\s-]+/).filter(Boolean);

// Same first two letters and at most one letter apart once doubled letters and a final "ed" / "s" are dropped:
// a word that sounds the same is the same word to a listener ("guessed" is written down as "guest").
function soundsLike(a, b) {
  const norm = (w) => w.replace(/(.)\1+/g, '$1').replace(/(ed|s)$/, '');
  const p = norm(a); const q = norm(b);
  if (p.length < 3 || q.length < 3 || p.slice(0, 2) !== q.slice(0, 2) || Math.abs(p.length - q.length) > 1) return false;
  let i = 0; let j = 0; let edits = 0;
  while (i < p.length && j < q.length) {
    if (p[i] === q[j]) { i += 1; j += 1; continue; }
    edits += 1; if (edits > 1) return false;
    if (p.length > q.length) i += 1; else if (q.length > p.length) j += 1; else { i += 1; j += 1; }
  }
  return edits + (p.length - i) + (q.length - j) <= 1;
}

/** How much of a line a transcript holds, 0..1 (1 = every word, nothing added). */
function similarity(line, heard) {
  const x = wordsOf(line); const pool = wordsOf(heard); const total = pool.length;
  if (!x.length) return 1;
  if (x.join('') === pool.join('')) return 1;   // "mockup" written down as "mock up"
  let hit = 0;
  for (const w of x) {
    let i = pool.indexOf(w);
    if (i < 0) i = pool.findIndex((p) => soundsLike(w, p));
    if (i >= 0) { hit += 1; pool.splice(i, 1); }
  }
  return Math.min(hit / x.length, total ? hit / total : 0);
}

module.exports = { RATE, toPcm, speechRuns, slice, finishClip, silentClip, wordsOf, similarity };
