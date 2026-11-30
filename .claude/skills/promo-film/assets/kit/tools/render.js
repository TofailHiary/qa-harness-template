// Renders a built film to MP4 (H.264 + AAC), then sets its loudness to -14 LUFS with a true peak of at most
// -1 dBTP (two measured passes, the picture is not encoded again).
//
//   node tools/render.js <id> [--draft]     ->  out/<id>/<id>.mp4   (--draft: half size, fast, <id>-draft.mp4)
//
// <id> is a built film: "<film>", "<film>-portrait" or "<film>-tall" (tools/build.js --format). The first render
// downloads a headless browser for Remotion (about 100 MB, once per project).
const path = require('path');
const fs = require('fs');
const { execFileSync, spawnSync } = require('child_process');
const FILM = path.join(__dirname, '..');
const { bundle } = require(path.join(FILM, 'node_modules', '@remotion/bundler'));
const { renderMedia, selectComposition } = require(path.join(FILM, 'node_modules', '@remotion/renderer'));

(async () => {
  const id = process.argv[2];
  const draft = process.argv.includes('--draft');
  const out = path.join(FILM, 'out', id);
  fs.mkdirSync(out, { recursive: true });
  const raw = path.join(out, `${id}${draft ? '-draft' : ''}-raw.mp4`);
  const final = path.join(out, `${id}${draft ? '-draft' : ''}.mp4`);
  const t0 = Date.now();
  const serveUrl = await bundle({ entryPoint: path.join(FILM, 'src', 'index.ts'), publicDir: path.join(FILM, 'public') });
  // bundle() copies all of public/ (about 1 GB) into the temp folder and never removes it: 166 left-over copies
  // filled 98 GB of C: by 2026-11-29. Delete this run's copy when the process ends, after an error too.
  process.on('exit', () => { try { if (path.basename(serveUrl).startsWith('remotion-webpack-bundle-')) fs.rmSync(serveUrl, { recursive: true, force: true, maxRetries: 3 }); } catch { /* best effort */ } });
  const composition = await selectComposition({ serveUrl, id, inputProps: {} });
  let last = -1;
  await renderMedia({
    composition, serveUrl, codec: 'h264', outputLocation: raw, inputProps: composition.props,
    crf: draft ? 26 : 16, pixelFormat: 'yuv420p', audioCodec: 'aac', audioBitrate: '192k', scale: draft ? 0.5 : 1,
    concurrency: Math.max(2, require('os').cpus().length - 2),
    onProgress: ({ progress }) => { const p = Math.floor(progress * 10); if (p !== last) { last = p; console.log(`  ${id} ${p * 10}% (${Math.round((Date.now() - t0) / 1000)} s)`); } },
  });
  // Loudness: measure, then apply with the measured values (two-pass, linear) so the voice keeps its
  // dynamics. Resample to 48 kHz BEFORE the limiter: loudnorm works at 192 kHz, and resampling after the
  // limiter overshot (the first pilot measured -0.3 dBFS sample peaks, 0.0 dBTP). Then measure the ENCODED
  // file's true peak and limit lower until it is at most -1 dBTP.
  const m = spawnSync('ffmpeg', ['-hide_banner', '-i', raw, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=9:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
  const j = JSON.parse(m.stderr.slice(m.stderr.lastIndexOf('{'), m.stderr.lastIndexOf('}') + 1));
  // A film with no sound at all (a --preview build) has nothing to level.
  if (!(Number(j.input_i) > -60)) {
    fs.renameSync(raw, final);
    console.log(`  done ${final} (silent: nothing to level) in ${Math.round((Date.now() - t0) / 1000)} s`);
    return;
  }
  const truePeak = (f) => {
    const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
    const tp = r.stderr.match(/True peak:\s*[\r\n]+\s*Peak:\s*(-?[\d.]+|-inf)/);
    const li = r.stderr.match(/Integrated loudness:\s*[\r\n]+\s*I:\s*(-?[\d.]+)/);
    return { tp: tp ? Number(tp[1]) : 0, i: li ? Number(li[1]) : NaN };
  };
  let level = null;
  for (const limit of [0.75, 0.7, 0.65, 0.6]) {
    const af = `loudnorm=I=-14:TP=-1.5:LRA=9:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true,aresample=48000,alimiter=limit=${limit}:attack=5:release=80:level=false`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-c:v', 'copy', '-af', af, '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', final]);
    level = { limit, ...truePeak(final) };
    console.log(`  audio: limiter ${limit} -> ${level.i} LUFS, true peak ${level.tp} dBTP`);
    if (level.tp <= -1.0) break;
  }
  fs.unlinkSync(raw);
  const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size', '-of', 'csv=p=0', final]).toString().trim();
  console.log(`  done ${final} (${probe}) in ${Math.round((Date.now() - t0) / 1000)} s; input loudness ${j.input_i} LUFS; final ${level.i} LUFS, ${level.tp} dBTP`);
})().catch((e) => { console.log('error:', e.message.split('\n').slice(0, 3).join(' | ')); process.exit(1); });
