#!/usr/bin/env node
// Speak a deck's narration: one sound file per build step that has a "narration:" line in the script.
//
//   node narrate.mjs <deck dir> [--out dir] [--voice en-US-AndrewNeural] [--rate -4%] [--only NN] [--dry]
//
// Writes <out>/NN-scene-step.wav (48 kHz, mono) and <out>/lines.json. render-film.mjs --narration <out>
// then gives each step at least the time its line needs, lowers the score under the voice and can show
// the lines as subtitles. Any other voice works the same way: put your own recordings in the folder
// under the same names.
//
//   --voice   an edge-tts voice (python -m edge_tts --list-voices). For example en-US-AndrewNeural,
//             en-US-JennyNeural, en-GB-RyanNeural, ar-SA-HamedNeural, ar-EG-SalmaNeural, de-DE-KatjaNeural
//   --rate    speaking rate, for example -4% for a calmer pace
//   --only    regenerate one line by its number (after editing its text)
//   --dry     list the lines and their estimated length, speak nothing
//
// Needs Python with the edge-tts package (python -m pip install edge-tts) and ffmpeg. edge-tts sends the
// text of each line to Microsoft's online speech service: do not narrate text that must stay private.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readScript, lineFile, needFfmpeg, FFMPEG, FFPROBE, run, argv } from './lib/common.mjs';

const { args, flag, has } = argv();
const outArg = flag('out', null), voice = flag('voice', 'en-US-AndrewNeural'), rate = flag('rate', '-4%'), only = flag('only', null), dry = has('dry');
const [deckArg] = args;
if (!deckArg) { console.error('usage: node narrate.mjs <deck dir> [--out dir] [--voice name] [--rate -4%] [--only NN] [--dry]'); process.exit(2); }
const deck = resolve(deckArg), out = resolve(outArg || join(deck, 'narration'));
if (!existsSync(join(deck, 'index.html'))) { console.error('no index.html in', deck); process.exit(2); }
const script = readScript(readFileSync(join(deck, 'index.html'), 'utf8'));
if (!script) { console.error('index.html has no <script type="text/markdown" id="talk"> block'); process.exit(1); }
const lines = script.steps.filter((s) => s.narration);
if (!lines.length) { console.error('the script has no "narration:" lines. Add one to each step that should be spoken (the "voiceover:" line stays the presenter\'s note).'); process.exit(1); }

if (dry) {
  let total = 0;
  for (const s of lines) { const est = s.narration.split(/\s+/).length / 2.6; total += est; console.log(`${lineFile(s)}  ~${est.toFixed(1)} s (step is ${s.seconds} s)  ${s.narration}`); }
  console.log(`${lines.length} lines, about ${total.toFixed(0)} s of speech (estimated at 2.6 words a second)`);
  process.exit(0);
}
needFfmpeg();
const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const probe = run(py, ['-m', 'edge_tts', '--version']);
if (probe.error || probe.status !== 0) { console.error(`edge-tts was not found (tried: ${py} -m edge_tts). Install it with: ${py} -m pip install edge-tts\nOr record the lines yourself and save them in ${out} as NN-scene-step.wav.`); process.exit(2); }
mkdirSync(out, { recursive: true });
const done = [];
for (const s of lines) {
  const wav = join(out, lineFile(s)), mp3 = join(out, lineFile(s, 'mp3'));
  if (only && String(s.index + 1).padStart(2, '0') !== String(only).padStart(2, '0')) {
    if (existsSync(wav)) done.push({ ...s, file: lineFile(s), spoken: parseFloat(run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', wav]).stdout) || 0 });
    continue;
  }
  // the text goes in a file, so quotes and other alphabets arrive unchanged
  const txt = join(out, lineFile(s, 'txt'));
  writeFileSync(txt, s.narration, 'utf8');
  const r = run(py, ['-m', 'edge_tts', '--voice', voice, `--rate=${rate}`, '--file', txt, '--write-media', mp3]);
  if (r.status !== 0 || !existsSync(mp3)) { console.error(`edge-tts failed on line ${s.index + 1} (${s.scene}:${s.step}):\n${(r.stderr || '').slice(-600)}`); process.exit(1); }
  // 48 kHz mono, the breath of silence at both ends removed, peaks brought to a common level
  const f = run(FFMPEG, ['-y', '-loglevel', 'error', '-i', mp3, '-af', 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12,areverse,loudnorm=I=-18:TP=-2:LRA=11', '-ar', '48000', '-ac', '1', wav]);
  if (f.status !== 0) { console.error('ffmpeg failed on', mp3, '\n', f.stderr); process.exit(1); }
  rmSync(mp3); rmSync(txt);
  const spoken = parseFloat(run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', wav]).stdout) || 0;
  done.push({ ...s, file: lineFile(s), spoken });
  console.log(`${lineFile(s)}  ${spoken.toFixed(2)} s${spoken + 0.7 > s.seconds ? `  (longer than the step's ${s.seconds} s: the film will hold the step until the line ends)` : ''}`);
}
writeFileSync(join(out, 'lines.json'), JSON.stringify({ voice, rate, lines: done.map((s) => ({ n: s.index + 1, scene: s.scene, step: s.step, file: s.file, seconds: +s.spoken.toFixed(3), text: s.narration })) }, null, 2) + '\n');
console.log(`${done.length} lines in ${out} (${done.reduce((a, s) => a + s.spoken, 0).toFixed(1)} s of speech, voice ${voice})`);
