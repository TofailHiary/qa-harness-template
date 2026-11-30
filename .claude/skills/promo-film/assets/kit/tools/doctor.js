// Is this film project ready, and with what? Prints what works and what is missing, by name. A key is never shown.
//
//   node tools/doctor.js            tools, the brand, the sounds, which voice and music routes are open
//   node tools/doctor.js --keys     one tiny request per key and model: does the account still answer?
//   node tools/doctor.js --models   the voice, listener and music models each key can use (to fix tools/models.json)
//
// Run --keys before AND after heavy voice or music work. A prepaid credit that runs out answers HTTP 402, and it
// takes down everything else that uses the same account (a product's own AI features, for example). If a key is
// shared with something that must stay up, use a separate key with its own budget for film work.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { ROOT, PUB, brand, flag } = require('./lib');
const google = require('./google');

const ok = (b) => (b ? 'ok     ' : 'MISSING');
const has = (cmd, args = ['-version']) => spawnSync(cmd, args, { encoding: 'utf8' }).status === 0;

(async () => {
  if (flag('--keys')) {
    if (!google.hasKey()) { console.log('no Google key (GOOGLE_API_KEY, or .keys/google.txt)'); return; }
    for (const r of await google.probe()) console.log(`key #${r.key}  ${r.model.padEnd(30)} ${r.status}`);
    return;
  }
  if (flag('--models')) {
    if (!google.hasKey()) { console.log('no Google key (GOOGLE_API_KEY, or .keys/google.txt)'); return; }
    for (const r of await google.listModels('tts|lyria|flash')) console.log(`key #${r.key}: ${r.status}\n  ${r.models.join('\n  ') || '(none)'}`);
    return;
  }
  const major = Number(process.versions.node.split('.')[0]);
  const remotion = fs.existsSync(path.join(ROOT, 'node_modules', 'remotion'));
  const playwright = fs.existsSync(path.join(ROOT, 'node_modules', 'playwright'));
  const sfx = fs.existsSync(path.join(PUB, 'sfx', 'tr-tick.wav')) && fs.existsSync(path.join(PUB, 'sfx', 'whoosh.wav'));
  const py = ['python', 'python3', 'py'].find((c) => spawnSync(c, ['-c', 'import edge_tts'], { encoding: 'utf8' }).status === 0);
  const b = brand();
  const fonts = b.fonts.files.every((x) => fs.existsSync(path.join(PUB, x.file)));
  const logo = !b.logo.file || fs.existsSync(path.join(PUB, b.logo.file));
  const keys = google.keys().length;
  console.log('Needed to build and render');
  console.log(`  ${ok(major >= 18)} Node 18 or newer (this is ${process.versions.node})`);
  console.log(`  ${ok(has('ffmpeg'))} ffmpeg on the PATH`);
  console.log(`  ${ok(has('ffprobe'))} ffprobe on the PATH`);
  console.log(`  ${ok(remotion)} Remotion in node_modules${remotion ? '' : '   -> npm install'}`);
  console.log(`  ${ok(sfx)} the sound effects in public/sfx${sfx ? '' : '   -> node tools/sfx.js'}`);
  console.log(`  ${ok(fonts)} the brand's font files (brand.json "fonts.files")`);
  console.log(`  ${ok(logo)} the logo file${b.logo.file ? '' : ' (none set: the wordmark is used)'}`);
  console.log('Voice (one of these; without any, lines are silent stand-ins)');
  console.log(`  ${keys ? 'ok     ' : 'no     '} a Google AI key for Gemini TTS: ${keys} found (never printed)${keys ? '   -> node tools/doctor.js --keys' : ''}`);
  console.log(`  ${py ? 'ok     ' : 'no     '} the free voice: Python with edge-tts${py ? '' : '   -> pip install edge-tts'}`);
  console.log('  (a take made with any other service comes in through tools/take-in.js)');
  console.log('Music (one of these)');
  console.log(`  ${keys ? 'ok     ' : 'no     '} composed with Lyria through the same Google AI key`);
  console.log('  always  your own licensed track in public/music/, or a plain bed: node tools/music.js bed dark|warm');
  console.log('Only to capture real screens');
  console.log(`  ${playwright ? 'ok     ' : 'no     '} Playwright${playwright ? '' : '   -> npm i -D playwright@1.59.1 && npx playwright install chromium'}`);
  console.log(`Brand: ${b.name}, ${b.url}; ink ${b.colors.ink}, paper ${b.colors.paper}, accent ${b.colors.accent} with ${b.colors.onAccent} on it`);
  if (!(major >= 18 && has('ffmpeg') && has('ffprobe') && remotion)) process.exitCode = 2;
})().catch((e) => { console.log('error:', e.message); process.exit(1); });
