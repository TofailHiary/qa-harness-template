// Brings in a voice take that was made somewhere else (another service, a connected tool, a human recording) as
// the clip of one line, or of two joined lines:
//
//   node tools/take-in.js <film> B5 take.wav          one line
//   node tools/take-in.js <film> B7+B8 take.wav       one sentence said in one take; it is cut at its pause
//
// It does what tools/voice.js does after a request: trims the take, cuts a pair at the pause between the halves,
// runs the usual clean-up and writes the clip where tools/build.js expects it. The words are NOT checked here:
// transcribe the take (or the finished film) and compare it with the line yourself.
const fs = require('fs');
const path = require('path');
const { PUB, dur, positional, loadSpec } = require('./lib');
const { voPlan } = require('./voice-plan');
const { RATE, toPcm, speechRuns, slice, finishClip, wordsOf } = require('./audio');

const [id, beatsArg, wav] = positional();
if (!id || !beatsArg || !wav) { console.log('usage: node tools/take-in.js <film> <B5 | B7+B8> <take file>'); process.exit(1); }
const spec = loadSpec(id);
const plan = voPlan(spec);
const g = beatsArg.split('+').map((b) => { const p = plan.find((x) => x.id === b); if (!p) throw new Error(`no beat ${b} in ${id}`); return p; });
if (g.length > 2) throw new Error('at most two beats in one take');

const pcm = toPcm(wav);
const runs = speechRuns(pcm, RATE);
const total = pcm.length / 2 / RATE;
const spoken = runs.reduce((s, r) => s + (r.b - r.a), 0);
if (!runs.length || total > 30 || spoken < 0.3) { console.log(`bad take: ${total.toFixed(1)} s, ${spoken.toFixed(1)} s of speech`); process.exit(2); }
const a0 = Math.max(0, runs[0].a - 0.08); const z0 = runs[runs.length - 1].b + 0.12;
console.log(`take: ${total.toFixed(2)} s, speech ${a0.toFixed(2)}-${z0.toFixed(2)}, pauses: ${runs.slice(1).map((r, i) => (r.a - runs[i].b).toFixed(2)).join(' ') || 'none'}`);
if (g.length === 1) {
  finishClip(slice(pcm, RATE, a0, z0), RATE, g[0].abs);
} else {
  const share = g[0].text.length / (g[0].text.length + g[1].text.length);
  const expect = a0 + (z0 - a0) * share;
  let best = null;
  for (let k = 0; k + 1 < runs.length; k += 1) {
    const gap = runs[k + 1].a - runs[k].b; const mid = (runs[k].b + runs[k + 1].a) / 2;
    const score = Math.min(gap, 1.5) * 3 - Math.abs(mid - expect) / Math.max(0.5, z0 - a0) * 6;
    if (gap >= 0.2 && (!best || score > best.score)) best = { score, at: mid, gap };
  }
  if (!best) { console.log('no pause to cut at: record the two lines as two takes'); process.exit(2); }
  console.log(`cut at ${best.at.toFixed(2)} s (a pause of ${best.gap.toFixed(2)} s)`);
  finishClip(slice(pcm, RATE, a0, best.at - 0.02), RATE, g[0].abs);
  finishClip(slice(pcm, RATE, best.at + 0.02, z0), RATE, g[1].abs);
}
const metaFile = path.join(PUB, 'vo', spec.id, 'voice.json');
const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : { lines: {} };
for (const p of g) {
  const d = dur(p.abs);
  meta.lines[p.id] = { file: path.basename(p.abs), provider: 'external', voice: '', checked: 'no' };
  console.log(`  ${p.id.padEnd(5)} ${d.toFixed(2)} s ${String(Math.round(wordsOf(p.text).length / d * 60)).padStart(3)} wpm  "${p.text}"`);
}
fs.writeFileSync(metaFile, JSON.stringify(meta, null, 1));
