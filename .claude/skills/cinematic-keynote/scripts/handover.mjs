#!/usr/bin/env node
// Hand a deck over to another video tool (Remotion, an editor, a motion.md renderer): the talk as data.
// To get a film of the deck itself, use render-film.mjs instead: it needs no rebuild.
//
//   node handover.mjs <deck dir> [--out dir] [--fps 30]
//
// Writes into <out> (default: <deck>/handover):
//   talk.md      the deck's script exactly as written (motion.md format)
//   steps.json   one entry per build step, in order: scene, step, headline(s), narration, presenter's
//                note, transition, seconds, and the start frame and length in frames at the chosen fps
//   theme.json   the colours and fonts of theme.css, as plain values
// No dependencies. It reads the deck's files and changes nothing in the deck.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readScript, argv } from './lib/common.mjs';

const { args, flag } = argv();
const fps = +flag('fps', 30), outArg = flag('out', null);
const [deckArg] = args;
if (!deckArg || !(fps > 0)) { console.error('usage: node handover.mjs <deck dir> [--out dir] [--fps 30]'); process.exit(2); }
const deck = resolve(deckArg), out = resolve(outArg || join(deck, 'handover'));
if (!existsSync(join(deck, 'index.html'))) { console.error('no index.html in', deck); process.exit(2); }

const script = readScript(readFileSync(join(deck, 'index.html'), 'utf8'));
if (!script) { console.error('index.html has no <script type="text/markdown" id="talk"> block'); process.exit(1); }
if (!script.steps.length) { console.error('the script names no scenes (no "layout:" lines)'); process.exit(1); }
let frame = 0;
const steps = script.steps.map((s) => {
  const frames = Math.round(s.seconds * fps), e = { scene: s.scene, sceneIndex: s.sceneIndex, step: s.step, title: s.title, transition: s.transition, headlines: s.headlines, narration: s.narration, voiceover: s.voiceover, seconds: s.seconds, from: frame, durationInFrames: frames };
  frame += frames;
  return e;
});

// ---- the theme: every custom property of :root, from theme.css or whichever stylesheet declares them
const theme = {};
const cssFiles = ['theme.css', ...readdirSync(deck).filter((f) => f.endsWith('.css') && f !== 'theme.css')];
for (const f of cssFiles) {
  if (!existsSync(join(deck, f))) continue;
  const css = readFileSync(join(deck, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const blk of css.matchAll(/:root\s*\{([^}]*)\}/g))
    for (const d of blk[1].matchAll(/--([A-Za-z0-9-]+)\s*:\s*([^;]+);/g)) if (!(d[1] in theme)) theme[d[1]] = d[2].trim();
  if (Object.keys(theme).length && f === 'theme.css') break;
}
// the engine sets these at run time: they are not part of the brand
for (const k of ['u', 'sw', 'sh', 'ox', 'oy']) delete theme[k];

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'talk.md'), script.text.endsWith('\n') ? script.text : script.text + '\n');
const total = steps.reduce((a, s) => a + s.seconds, 0), scenes = steps[steps.length - 1].sceneIndex + 1;
writeFileSync(join(out, 'steps.json'), JSON.stringify({ title: script.header.title || null, fps, width: 1920, height: 1080, totalSeconds: +total.toFixed(2), durationInFrames: frame, scenes, steps }, null, 2) + '\n');
writeFileSync(join(out, 'theme.json'), JSON.stringify(theme, null, 2) + '\n');
console.log(`handover written to ${out}`);
console.log(`  ${scenes} scenes, ${steps.length} steps (${steps.filter((s) => s.narration).length} with narration), ${total.toFixed(1)} s = ${frame} frames at ${fps} fps; ${Object.keys(theme).length} theme values`);
