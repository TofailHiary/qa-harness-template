// Still frames of a built film, for LOOKING at it before it is rendered: you cannot judge a film from its script.
//
//   node tools/stills.js <id> 0.5 3.2 7 12.4 ...          half-size PNGs in out/<id>/stills/
//   node tools/stills.js <id> 0.5 3.2 7 ... --sheet       ... and one picture of all of them: out/<id>/stills/sheet.png
//   node tools/stills.js <id> 9.6 --full                  one full-size frame (a cover picture)
//
// <id> is a built film ("<film>", "<film>-portrait", "<film>-tall"). Pick times inside every scene, and the
// moments that go wrong most: the first frame, a line at its longest, a real screen right after it lands, the
// frame before the title and the last frame.
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { ROOT, flag, positional } = require('./lib');

(async () => {
  const [id, ...times] = positional();
  if (!id || !times.length) { console.log('usage: node tools/stills.js <id> <seconds> [<seconds> ...] [--sheet] [--full]'); process.exit(1); }
  let bundler; let renderer;
  try { bundler = require('@remotion/bundler'); renderer = require('@remotion/renderer'); } catch (e) { console.log('Remotion is not installed in this project: run  npm install  in the film folder first.'); process.exit(1); }
  const out = path.join(ROOT, 'out', id, 'stills');
  fs.mkdirSync(out, { recursive: true });
  const serveUrl = await bundler.bundle({ entryPoint: path.join(ROOT, 'src', 'index.ts'), publicDir: path.join(ROOT, 'public') });
  // bundle() copies all of public/ (about 1 GB) into the temp folder and never removes it: 166 left-over copies
  // filled 98 GB of C: by 2026-11-29. Delete this run's copy when the process ends, after an error too.
  process.on('exit', () => { try { if (path.basename(serveUrl).startsWith('remotion-webpack-bundle-')) fs.rmSync(serveUrl, { recursive: true, force: true, maxRetries: 3 }); } catch { /* best effort */ } });
  const composition = await renderer.selectComposition({ serveUrl, id, inputProps: {} });
  const files = [];
  for (const t of times) {
    const frame = Math.min(composition.durationInFrames - 1, Math.max(0, Math.round(Number(t) * composition.fps)));
    const file = path.join(out, `${id}-${String(t).replace('.', '_')}.png`);
    await renderer.renderStill({ composition, serveUrl, output: file, frame, inputProps: composition.props, scale: flag('--full') ? 1 : 0.5 });
    files.push(file);
    console.log(path.relative(ROOT, file));
  }
  if (flag('--sheet') && files.length > 1) {
    // one picture of all frames, in reading order (the file names carry the times)
    const cols = files.length <= 4 ? files.length : composition.width > composition.height ? 4 : 6;
    const rows = Math.ceil(files.length / cols);
    const list = path.join(out, 'sheet.txt');
    fs.writeFileSync(list, `ffconcat version 1.0\n${files.map((f) => `file '${f.replace(/\\/g, '/')}'\nduration 1`).join('\n')}\n`);
    const cellW = Math.round((composition.width > composition.height ? 640 : 360));
    const sheet = path.join(out, 'sheet.png');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${cellW}:-2,tile=${cols}x${rows}:padding=8:margin=8:color=0x2a2a2a`, '-frames:v', '1', sheet]);
    fs.unlinkSync(list);
    console.log(`${path.relative(ROOT, sheet)}  (${cols} per row, in the order: ${times.join(', ')})`);
  }
})().catch((e) => { console.log('error:', String(e.message).split('\n').slice(0, 4).join(' | ')); process.exit(1); });
