#!/usr/bin/env node
// Speak a deck's narration: one sound file per build step that has a "narration:" line in the script.
//
//   node narrate.mjs <deck dir> [--out dir] [--provider edge|google] [--voice name] [--only NN] [--dry]
//
// Writes <out>/NN-scene-step.wav (48 kHz, mono) and <out>/lines.json. render-film.mjs --narration <out>
// then gives each step at least the time its line needs, lowers the score under the voice and can show
// the lines as subtitles. Any other voice works the same way: put your own recordings in the folder
// under the same names.
//
//   --provider edge     the default: a free neural voice, through Python and the edge-tts package.
//                       --voice: one of python -m edge_tts --list-voices (en-US-AndrewNeural,
//                       en-US-JennyNeural, en-GB-RyanNeural, ar-SA-HamedNeural, ar-EG-SalmaNeural,
//                       de-DE-KatjaNeural ...); --rate: the speaking rate, for example -4% for a calmer pace
//   --provider google   a directed voice, Gemini TTS, on the user's own Google AI key (GOOGLE_API_KEY in
//                       the environment; it is never printed). --voice: a Gemini voice (Kore, Charon, Puck,
//                       Aoede, Erinome, Fenrir ...); --style "how to say it" or --style-file brief.txt: the
//                       delivery brief (who speaks, to whom, how fast); only the line itself is spoken. Every
//                       take is checked: a listener model writes down what it hears, and a take whose words
//                       differ from the line is made once more (--no-check skips the check). Each line costs
//                       one or two paid requests: run --dry first and tell the user what will be spent.
//   --only     regenerate one line by its number (after editing its text)
//   --dry      list the lines and their estimated length, speak nothing
//
// Needs ffmpeg; the edge voice needs Python with edge-tts (python -m pip install edge-tts). Each provider
// sends the text of every line to its online service (Microsoft for edge-tts, Google for Gemini): do not
// narrate text that must stay private; record it instead.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readScript, lineFile, needFfmpeg, FFMPEG, FFPROBE, run, argv } from './lib/common.mjs';
import * as google from './lib/google.mjs';

// The brief a Gemini voice gets when --style is not given. The last sentence is added to every brief: without it
// a short line invites the model to go on with invented words.
const DEFAULT_STYLE = `# AUDIO PROFILE: The narrator of a short explainer film
A warm, clear, mid-range voice. Someone who knows the subject explains it to an interested listener.

### DIRECTOR'S NOTES
Style: calm, confident and natural; a person talking, not an advertisement. No hype, no announcer voice, no exclamation.
Pace: unhurried, about 150 words per minute. Short pauses at commas. Numbers are said clearly.
Diction: every word understood on a phone speaker.`;
const ONLY_THE_LINE = 'The transcript is ONE short passage. Say only its words, exactly as written, one time, and stop. Never add, repeat or continue with any other words.';
// 48 kHz mono, the breath of silence at both ends removed, peaks brought to a common level
const CLEAN = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12,areverse,loudnorm=I=-18:TP=-2:LRA=11';

const { args, flag, has } = argv();
const provider = flag('provider', 'edge');
const G = provider === 'google';
const outArg = flag('out', null), only = flag('only', null), dry = has('dry'), noCheck = has('no-check');
const voice = flag('voice', G ? 'Kore' : 'en-US-AndrewNeural'), rate = flag('rate', '-4%');
const styleFile = flag('style-file', null), styleArg = flag('style', null);
const [deckArg] = args;
if (!deckArg || !['edge', 'google'].includes(provider)) { console.error('usage: node narrate.mjs <deck dir> [--out dir] [--provider edge|google] [--voice name] [--rate -4%] [--style "brief" | --style-file f] [--no-check] [--only NN] [--dry]'); process.exit(2); }
const deck = resolve(deckArg), out = resolve(outArg || join(deck, 'narration'));
if (!existsSync(join(deck, 'index.html'))) { console.error('no index.html in', deck); process.exit(2); }
const script = readScript(readFileSync(join(deck, 'index.html'), 'utf8'));
if (!script) { console.error('index.html has no <script type="text/markdown" id="talk"> block'); process.exit(1); }
const lines = script.steps.filter((s) => s.narration);
if (!lines.length) { console.error('the script has no "narration:" lines. Add one to each step that should be spoken (the "voiceover:" line stays the presenter\'s note).'); process.exit(1); }
const style = G ? `${styleFile ? readFileSync(styleFile, 'utf8').trim() : styleArg || DEFAULT_STYLE}\n${ONLY_THE_LINE}` : '';
const check = G && !noCheck;
const picked = (s) => !only || String(s.index + 1).padStart(2, '0') === String(only).padStart(2, '0');

if (dry) {
  let total = 0;
  for (const s of lines) { const est = s.narration.split(/\s+/).length / 2.6; total += est; console.log(`${lineFile(s)}  ~${est.toFixed(1)} s (step is ${s.seconds} s)  ${s.narration}`); }
  console.log(`${lines.length} lines, about ${total.toFixed(0)} s of speech (estimated at 2.6 words a second)`);
  const n = lines.filter(picked).length;
  if (G) console.log(`with --provider google: ${n} request(s) to Gemini TTS${check ? ` and ${n} to the listener` : ''} on the user's key, more for a line that is made again; voice ${voice}`);
  process.exit(0);
}
needFfmpeg();
const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
if (G) {
  if (!google.hasKey()) { console.error(`--provider google needs a Google AI key in the environment (GOOGLE_API_KEY). Never paste a key into a chat or a script.\nWithout one: --provider edge, or recordings saved in ${out} as NN-scene-step.wav.`); process.exit(2); }
} else {
  const probe = run(py, ['-m', 'edge_tts', '--version']);
  if (probe.error || probe.status !== 0) { console.error(`edge-tts was not found (tried: ${py} -m edge_tts). Install it with: ${py} -m pip install edge-tts\nOr record the lines yourself and save them in ${out} as NN-scene-step.wav.`); process.exit(2); }
}
mkdirSync(out, { recursive: true });
const seconds = (f) => parseFloat(run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', f]).stdout) || 0;

function edgeTake(s, wav) {
  const mp3 = join(out, lineFile(s, 'mp3')), txt = join(out, lineFile(s, 'txt'));
  writeFileSync(txt, s.narration, 'utf8');   // the text goes in a file, so quotes and other alphabets arrive unchanged
  const r = run(py, ['-m', 'edge_tts', '--voice', voice, `--rate=${rate}`, '--file', txt, '--write-media', mp3]);
  if (r.status !== 0 || !existsSync(mp3)) { console.error(`edge-tts failed on line ${s.index + 1} (${s.scene}:${s.step}):\n${(r.stderr || '').slice(-600)}`); process.exit(1); }
  const f = run(FFMPEG, ['-y', '-loglevel', 'error', '-i', mp3, '-af', CLEAN, '-ar', '48000', '-ac', '1', wav]);
  if (f.status !== 0) { console.error('ffmpeg failed on', mp3, '\n', f.stderr); process.exit(1); }
  rmSync(mp3); rmSync(txt);
  return {};
}

let listenerDown = '';
async function googleTake(s, wav) {
  let heard = null, match = null, model = '', takes = 0;
  for (;;) {
    takes += 1;
    const t = await google.speak({ text: s.narration, voice, style });
    model = t.model;
    const raw = join(out, lineFile(s, 'pcm'));
    writeFileSync(raw, t.pcm);
    const f = run(FFMPEG, ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', String(t.rate), '-ac', '1', '-i', raw, '-af', CLEAN, '-ar', '48000', '-ac', '1', wav]);
    rmSync(raw, { force: true });
    if (f.status !== 0) { console.error('ffmpeg failed on the take of line', s.index + 1, '\n', f.stderr); process.exit(1); }
    if (!check || listenerDown) break;
    try { heard = await google.listen(wav, FFMPEG); match = google.similarity(s.narration, heard); } catch (e) { listenerDown = e.message; break; }
    if (match >= 0.8 || takes >= 2) break;
    console.log(`  ${lineFile(s)}: the listener heard "${heard}" (${Math.round(match * 100)}% of the words): one more take`);
  }
  return { model, takes, heard, match: match === null ? null : +match.toFixed(2) };
}

const done = [];
try {
  for (const s of lines) {
    const wav = join(out, lineFile(s));
    if (!picked(s)) {
      if (existsSync(wav)) done.push({ ...s, file: lineFile(s), spoken: seconds(wav) });
      continue;
    }
    const extra = G ? await googleTake(s, wav) : edgeTake(s, wav);
    const spoken = seconds(wav);
    done.push({ ...s, ...extra, file: lineFile(s), spoken });
    const warn = extra.match !== undefined && extra.match !== null && extra.match < 0.8 ? `  CHECK: heard "${extra.heard}"` : '';
    console.log(`${lineFile(s)}  ${spoken.toFixed(2)} s${spoken + 0.7 > s.seconds ? `  (longer than the step's ${s.seconds} s: the film will hold the step until the line ends)` : ''}${warn}`);
  }
} catch (e) {
  if (!e.allSpent) throw e;
  console.error(`the Google AI key was refused or could not be reached: ${e.message}\nStopped: nothing more was asked of the key. The lines made so far are in ${out}. Tell the user, and offer --provider edge or recorded files instead of trying again.`);
  process.exit(1);
}
const record = { provider, voice, ...(G ? { style } : { rate }), lines: done.map((s) => ({ n: s.index + 1, scene: s.scene, step: s.step, file: s.file, seconds: +s.spoken.toFixed(3), text: s.narration, ...(s.model ? { model: s.model, takes: s.takes } : {}), ...(s.heard != null ? { heard: s.heard, match: s.match } : {}) })) };
writeFileSync(join(out, 'lines.json'), JSON.stringify(record, null, 2) + '\n');
const flagged = done.filter((s) => s.match !== undefined && s.match !== null && s.match < 0.8);
console.log(`${done.length} lines in ${out} (${done.reduce((a, s) => a + s.spoken, 0).toFixed(1)} s of speech, ${provider} voice ${voice})`);
if (check) console.log(listenerDown ? `NOTE: the listener stopped answering (${listenerDown.slice(0, 160)}); later takes were not checked for their words.` : flagged.length ? `CHECK ${flagged.length} line(s): the listener heard other words (lines.json: "heard"). Fix the line or make it again with --only.` : 'every take was heard as written by the listener');
