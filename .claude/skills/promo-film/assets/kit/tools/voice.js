// Voices a film's narration one line at a time and checks every take.
//
//   node tools/voice.js <film>                     voice what is missing, with the best voice there is a key for
//   node tools/voice.js <film> --provider silent   silent stand-ins (to build and look at the film before paying)
//   node tools/voice.js <film> --provider edge     a free neural voice (needs Python and the edge-tts package)
//   node tools/voice.js <film> --provider google   Gemini TTS (needs a Google AI key, see tools/google.js)
//   ... --only B3,B7   only these lines      --force   voice again      --no-check   skip the transcript check
//   node tools/voice.js <film> --runs              where speech is in every clip (to put a cue on a word)
//
// Why line by line: a whole-film take drifts (one came back with one line and eleven minutes of silence), and a
// short line alone gets continued with invented words. So each line is one request with a brief that says "only
// this line", and each take is checked: the words (a listener's transcript against the line) and the pace.
// A beat with `join: true` is voiced in ONE request with the next beat (one sentence with a pause in it, shown on
// two cards) and cut at that pause, so the second half keeps the sentence's intonation.
// A line that is already voiced is kept. A silent stand-in is replaced as soon as a real voice is asked for.
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { PUB, brand, dur, arg, flag, positional, loadSpec } = require('./lib');
const { voPlan } = require('./voice-plan');
const { styleOf } = require('./voice-styles');
const { RATE, toPcm, speechRuns, slice, finishClip, silentClip, wordsOf, similarity } = require('./audio');
const google = require('./google');

const [id] = positional(['--provider', '--only']);
if (!id) { console.log('usage: node tools/voice.js <film> [--provider google|edge|silent] [--only B3,B7] [--force] [--no-check] [--runs]'); process.exit(1); }
const spec = loadSpec(id);
const profile = spec.voice || 'explainer';
const st = styleOf(profile);
const plan = voPlan(spec);
const dir = path.join(PUB, 'vo', spec.id);
const metaFile = path.join(dir, 'voice.json');
const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : { lines: {} };
const FORCE = flag('--force');
const NO_CHECK = flag('--no-check');
const ONLY = arg('--only') ? arg('--only').split(',') : null;
const RANK = { silent: 0, edge: 1, google: 2, external: 2 };

function python() {
  for (const c of ['python', 'python3', 'py']) {
    const r = spawnSync(c, ['-c', 'import edge_tts'], { encoding: 'utf8' });
    if (r.status === 0) return c;
  }
  return null;
}

if (flag('--runs')) {
  for (const p of plan) {
    if (!fs.existsSync(p.abs)) { console.log(`${p.id.padEnd(5)} not voiced`); continue; }
    const runs = speechRuns(toPcm(p.abs), RATE, -38);
    console.log(`${p.id.padEnd(5)} ${dur(p.abs).toFixed(2)} s  speech: ${runs.map((r) => `${r.a.toFixed(2)}-${r.b.toFixed(2)}`).join('  ')}   "${p.text}"`);
  }
  process.exit(0);
}

const py = python();
const provider = arg('--provider') || process.env.FILM_VOICE || (google.hasKey() ? 'google' : py ? 'edge' : 'silent');
if (!RANK.hasOwnProperty(provider) || provider === 'external') { console.log(`unknown provider "${provider}" (google, edge or silent)`); process.exit(1); }
if (provider === 'edge' && !py) { console.log('the edge voice needs Python with the edge-tts package: pip install edge-tts'); process.exit(1); }
if (provider === 'google' && !google.hasKey()) { console.log('no Google key: set GOOGLE_API_KEY or put it in .keys/google.txt (never paste a key into a chat or a script)'); process.exit(1); }
const voices = (brand().voice && brand().voice[profile]) || {};
const voice = provider === 'google' ? (voices.google || 'Kore') : provider === 'edge' ? (voices.edge || 'en-US-JennyNeural') : '';

let listenerDown = '';
const saveMeta = () => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(metaFile, JSON.stringify(meta, null, 1)); };
const record = (p, extra) => { meta.lines[p.id] = { file: path.basename(p.abs), provider, voice, ...extra }; saveMeta(); };
const wanted = (p) => {
  if (ONLY && !ONLY.includes(p.id)) return false;
  if (FORCE || !fs.existsSync(p.abs)) return true;
  const old = meta.lines[p.id];
  return !!old && old.file === path.basename(p.abs) && RANK[provider] > (RANK[old.provider] ?? 0);
};

/** Words and pace of a finished clip: { d, wpm, sim (null = not checked), heard, ok }. */
async function check(p) {
  const d = dur(p.abs);
  const wpm = Math.round(wordsOf(p.text).length / d * 60);
  let sim = null; let heard = '';
  if (!NO_CHECK && !listenerDown) {
    try { heard = await google.listen(p.abs); sim = similarity(p.text, heard); } catch (e) { listenerDown = e.message; }
  }
  const pace = wpm >= st.wpm[0] && wpm <= st.wpm[1];
  return { d, wpm, sim, heard, ok: pace && (sim === null || sim >= 0.8) };
}

async function googleGroup(g) {
  // one sentence: "a..." + "...b" -> "a... b"
  const text = g.map((p, k) => (k ? p.text.replace(/^\.\.\.\s*/, '') : p.text)).join(' ');
  const names = g.map((p) => p.id).join('+');
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    let take;
    try { take = await google.speak({ text, voice, style: st.style }); } catch (e) {
      if (e.allSpent) throw e;
      console.log(`  ${names} try ${attempt}: ${e.message.slice(0, 140)}`); continue;
    }
    const { pcm, rate, model } = take;
    const runs = speechRuns(pcm, rate);
    const total = pcm.length / 2 / rate;
    const spoken = runs.reduce((s, r) => s + (r.b - r.a), 0);
    if (!runs.length || total > 30 || spoken < 0.4) { console.log(`  ${names} try ${attempt}: bad take (${total.toFixed(1)} s, ${spoken.toFixed(1)} s of speech)`); continue; }
    const a0 = Math.max(0, runs[0].a - 0.08); const z0 = runs[runs.length - 1].b + 0.12;
    if (g.length === 1) {
      finishClip(slice(pcm, rate, a0, z0), rate, g[0].abs);
    } else {
      // the pause between the two halves: the longest gap near where the first half should end (by its share of the letters)
      const share = g[0].text.length / (g[0].text.length + g[1].text.length);
      const expect = a0 + (z0 - a0) * share;
      let best = null;
      for (let k = 0; k + 1 < runs.length; k += 1) {
        const gap = runs[k + 1].a - runs[k].b; const mid = (runs[k].b + runs[k + 1].a) / 2;
        const score = Math.min(gap, 1.5) * 3 - Math.abs(mid - expect) / Math.max(0.5, z0 - a0) * 6;
        if (gap >= 0.2 && (!best || score > best.score)) best = { score, at: mid };
      }
      if (!best) { console.log(`  ${names} try ${attempt}: no pause to cut at`); continue; }
      finishClip(slice(pcm, rate, a0, best.at - 0.02), rate, g[0].abs);
      finishClip(slice(pcm, rate, best.at + 0.02, z0), rate, g[1].abs);
    }
    const res = [];
    for (const p of g) res.push({ p, ...(await check(p)) });
    for (const r of res) console.log(`  ${r.p.id.padEnd(5)} ${r.d.toFixed(2)} s ${String(r.wpm).padStart(3)} wpm  ${r.sim === null ? 'words not checked' : `words ${r.sim.toFixed(2)}`}${r.ok ? '' : `  REJECTED${r.heard ? ` | heard: ${r.heard.slice(0, 90)}` : ''}`}${attempt > 1 ? `  (try ${attempt})` : ''}`);
    if (res.every((r) => r.ok)) { for (const r of res) record(r.p, { model, checked: r.sim === null ? 'no' : 'yes' }); return true; }
    for (const p of g) if (fs.existsSync(p.abs)) fs.unlinkSync(p.abs);
  }
  console.log(`  ${names}: FAILED after 4 tries`);
  return false;
}

function edgeLine(p) {
  // The free voice takes no brief: only pace and pitch. A "..." is said as a short pause.
  const text = p.text.replace(/^\.\.\.\s*/, '').replace(/\.\.\.\s*$/, '.').replace(/\.\.\./g, ',');
  const tmp = p.abs.replace(/\.wav$/i, '.edge.mp3');
  fs.mkdirSync(dir, { recursive: true });
  const tune = profile === 'trailer' ? ['--rate=-28%', '--pitch=-12Hz'] : ['--rate=-4%'];
  execFileSync(py, ['-m', 'edge_tts', '--voice', voice, ...tune, '--text', text, '--write-media', tmp], { stdio: 'pipe' });
  finishClip(toPcm(tmp), RATE, p.abs);
  fs.unlinkSync(tmp);
  const d = dur(p.abs);
  console.log(`  ${p.id.padEnd(5)} ${d.toFixed(2)} s ${String(Math.round(wordsOf(p.text).length / d * 60)).padStart(3)} wpm`);
  record(p, { checked: 'no' });
}

function silentLine(p) {
  const seconds = Math.max(0.9, wordsOf(p.text).length / (profile === 'trailer' ? 1.9 : 2.5));
  silentClip(seconds, p.abs);
  console.log(`  ${p.id.padEnd(5)} ${seconds.toFixed(2)} s  silent stand-in`);
  record(p, { checked: 'no' });
}

(async () => {
  fs.mkdirSync(dir, { recursive: true });
  // a changed line leaves its old clip behind: remove clips of these beats that the plan no longer names
  const live = new Set(plan.map((p) => path.basename(p.abs)));
  for (const f of fs.readdirSync(dir)) if (/\.wav$/i.test(f) && !live.has(f)) fs.unlinkSync(path.join(dir, f));

  console.log(`${id}: ${plan.length} lines, voice profile "${profile}", provider ${provider}${voice ? ` (${voice})` : ''}`);
  let failed = 0; let kept = 0;
  if (provider === 'google') {
    const groups = [];
    for (let i = 0; i < plan.length; i += 1) {
      const g = [plan[i]];
      while (plan[i].beat.join && i + 1 < plan.length && g.length < 2) { i += 1; g.push(plan[i]); }
      groups.push(g);
    }
    for (const g of groups) {
      if (!g.some(wanted)) { kept += g.length; continue; }
      try { if (!(await googleGroup(g))) failed += 1; } catch (e) {
        console.log(`\nSTOPPED: the Google key was refused (${e.message}).`);
        console.log('This is credit, quota or permission, not a fault of the line: do not retry in a loop. Tell the user;');
        console.log('lines already voiced are kept, and the rest can be voiced later or with another provider.');
        process.exit(3);
      }
    }
  } else {
    for (const p of plan) {
      if (!wanted(p)) { kept += 1; continue; }
      try { if (provider === 'edge') edgeLine(p); else silentLine(p); } catch (e) { failed += 1; console.log(`  ${p.id}: FAILED ${String(e.message).split('\n')[0].slice(0, 160)}`); }
    }
  }
  if (kept) console.log(`  ${kept} line(s) kept as they were`);
  if (listenerDown) console.log(`  NOTE: the listener stopped answering (${listenerDown.slice(0, 120)}); later takes were not checked for their words.`);
  if (provider === 'silent') console.log('  These are stand-ins: build and look at the film, then run this again with a real voice.');
  console.log(failed ? `${id}: ${failed} request(s) failed` : `${id}: narration ready`);
  if (failed) process.exitCode = 2;
})().catch((e) => { console.log('error:', e.message); process.exit(1); });
