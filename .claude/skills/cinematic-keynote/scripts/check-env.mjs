#!/usr/bin/env node
// What this machine can do, before any work starts: look at a deck, render a film, speak a narration.
//
//   node check-env.mjs [--software]
//
// Prints one line per tool with what was found and, when something is missing, the command that
// installs it. Exit code 0 when a deck can be checked; 1 when not even that is possible.
// Nothing is installed or changed by this script. In the QA harness template, python scripts/media_setup.py
// installs what is missing (the Playwright this skill's package.json pins, Chromium, ffmpeg, edge-tts).
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadPlaywright, chromiumArgs, FFMPEG, FFPROBE, argv } from './lib/common.mjs';
import { hasKey } from './lib/google.mjs';

const { has } = argv();
const software = has('software');
const rows = [];
const add = (what, ok, found, fix = '', optional = false) => rows.push({ what, ok, found, fix, optional });
const ver = (bin, args = ['-version']) => { const r = spawnSync(bin, args, { encoding: 'utf8' }); return r.error || r.status !== 0 ? null : (r.stdout || r.stderr || '').split('\n')[0].trim(); };

// Node
const major = +process.versions.node.split('.')[0];
add('Node', major >= 18, 'v' + process.versions.node, major >= 18 ? '' : 'Node 18 or newer is needed');

// Playwright + Chromium, and what draws the 3D
let canLook = false, gpu = null;
let pw = null;
{
  // loadPlaywright exits when it finds nothing: look without exiting
  const exit = process.exit, err = console.error;
  let missing = false;
  process.exit = () => { missing = true; throw new Error('no playwright'); };
  console.error = () => {};
  try { pw = loadPlaywright(); } catch { missing = true; }
  process.exit = exit; console.error = err;
  const skillDir = fileURLToPath(new URL('..', import.meta.url));
  if (missing || !pw) add('Playwright', false, 'not found', `npm install --prefix "${skillDir}" && npx --prefix "${skillDir}" playwright install chromium   (the version this skill's package.json pins; or any folder that has Playwright, named in PLAYWRIGHT_PATH)`);
}
if (pw) {
  try {
    const b = await pw.chromium.launch({ headless: true, args: chromiumArgs(software) });
    const p = await b.newPage();
    gpu = await p.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return null;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'WebGL2 (renderer hidden)';
    });
    const v = b.version();
    await b.close();
    canLook = true;
    add('Playwright + Chromium', true, 'Chromium ' + v);
    if (!gpu) add('3D drawing (WebGL2)', false, 'not available in the headless browser', 'the deck falls back to plain type; try again with --software');
    else {
      const soft = /swiftshader|llvmpipe|software/i.test(gpu);
      add('3D drawing (WebGL2)', true, gpu.replace(/^ANGLE \(|\)$/g, '').slice(0, 78) + (soft ? '  [software: a film renders many times slower]' : '  [graphics card]'));
    }
  } catch (e) {
    add('Playwright + Chromium', false, 'Playwright is there but Chromium did not start: ' + String(e.message || e).split('\n')[0].slice(0, 90), 'npx playwright install chromium');
  }
}

// ffmpeg / ffprobe: needed for a film and for narration
const ff = ver(FFMPEG), fp = ver(FFPROBE);
const ffFix = 'Windows: winget install Gyan.FFmpeg   macOS: brew install ffmpeg   Linux: your package manager (or set FFMPEG and FFPROBE)';
add('ffmpeg', !!ff, ff ? ff.slice(0, 60) : 'not found', ff ? '' : ffFix);
add('ffprobe', !!fp, fp ? fp.slice(0, 60) : 'not found', fp ? '' : ffFix);

// a voice: Python with edge-tts (optional; recorded files work without it)
const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const tts = ver(py, ['-m', 'edge_tts', '--version']);
add('Narration voice (edge-tts)', !!tts, tts ? tts.slice(0, 40) : 'not found', tts ? '' : `${py} -m pip install edge-tts   (optional: recorded voice files work without it)`, true);
// a directed voice: Gemini TTS on the user's own key (optional; the key is never shown)
const key = hasKey();
add('Directed voice (Gemini)', key, key ? 'a Google AI key is set (not shown): narrate.mjs --provider google' : 'no key', key ? '' : 'optional: GOOGLE_API_KEY in the environment for narrate.mjs --provider google (paid; never paste a key into a chat)', true);

const w = Math.max(...rows.map((r) => r.what.length));
for (const r of rows) console.log(`${r.ok ? 'ok     ' : r.optional ? 'no     ' : 'MISSING'}  ${r.what.padEnd(w)}  ${r.found}${r.fix ? `\n         ${' '.repeat(w)}  -> ${r.fix}` : ''}`);
const film = canLook && ff && fp;
console.log('');
console.log(`look at a deck (check-deck.mjs):   ${canLook ? 'yes' : 'no'}`);
console.log(`render a film (render-film.mjs):   ${film ? (gpu && !/swiftshader|llvmpipe|software/i.test(gpu) ? 'yes, on the graphics card' : 'yes, in software (slow: use --draft first, keep films short)') : 'no'}`);
const voices = [tts && ff && 'edge', key && ff && 'google'].filter(Boolean);
console.log(`speak a narration (narrate.mjs):   ${voices.length ? `yes (--provider ${voices.join(' or ')})` : 'no (recorded files named NN-scene-step.wav work instead)'}`);
process.exit(canLook ? 0 : 1);
