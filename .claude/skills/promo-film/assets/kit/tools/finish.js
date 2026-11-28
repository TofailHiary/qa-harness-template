// A film, finished: built, rendered and mastered in every frame, with cover pictures and a caption file.
//
//   node tools/finish.js <film> [--formats wide,portrait,tall] [--cover <seconds>] [--title "<name of the files>"]
//
//   -> out/deliver/<title>/<title> - 16x9.mp4      YouTube, LinkedIn, X
//                          <title> - 4x5.mp4       LinkedIn and Instagram feed
//                          <title> - 9x16.mp4      Shorts, Reels, TikTok, Stories
//                          <title> - cover 16x9.jpg (and 4x5, 9x16): the film opens on black, so give it a cover
//                          <title> - captions.en.srt
//
// The master is H.264 + AAC, 30 fps, BT.709 with the tags platforms expect (Remotion writes full-range BT.601,
// which shows as washed-out or too dark after an upload), loudness -14 LUFS. Run it when the film is right:
// it takes minutes, and nothing in it looks at the result for you.
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { ROOT, FORMATS, arg, positional, loadSpec, filmId, dur } = require('./lib');

const LABEL = { wide: '16x9', portrait: '4x5', tall: '9x16' };
const node = (script, args) => {
  const r = spawnSync(process.execPath, [path.join(__dirname, script), ...args], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
  if (r.status !== 0) { console.log(r.stdout); throw new Error(`${script} ${args.join(' ')} failed`); }
  return r.stdout;
};

(async () => {
  const [film] = positional(['--formats', '--cover', '--title']);
  if (!film) { console.log('usage: node tools/finish.js <film> [--formats wide,portrait,tall] [--cover <seconds>] [--title "<name>"]'); process.exit(1); }
  const spec = loadSpec(film);
  const formats = (arg('--formats') || FORMATS.join(',')).split(',').map((x) => x.trim()).filter(Boolean);
  for (const f of formats) if (!FORMATS.includes(f)) throw new Error(`unknown format "${f}"`);
  const title = (arg('--title') || spec.title || film).replace(/[\\/:*?"<>|]/g, ' ').trim();
  const dest = path.join(ROOT, 'out', 'deliver', title);
  fs.mkdirSync(dest, { recursive: true });
  const cover = arg('--cover');
  for (const f of formats) {
    const id = filmId(film, f);
    console.log(node('build.js', [film, '--format', f]).split('\n')[0]);
    node('render.js', [id]);
    const src = path.join(ROOT, 'out', id, `${id}.mp4`);
    const out = path.join(dest, `${title} - ${LABEL[f]}.mp4`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-map', '0:v:0', '-map', '0:a:0',
      '-vf', 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high', '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
      '-color_range', 'tv', '-c:a', 'copy', '-movflags', '+faststart', out]);
    console.log(`  ${path.relative(ROOT, out)}  ${dur(out).toFixed(1)} s  ${Math.round(fs.statSync(out).size / 1024)} KB`);
    if (cover !== null) {
      node('stills.js', [id, cover, '--full']);
      const png = path.join(ROOT, 'out', id, 'stills', `${id}-${String(cover).replace('.', '_')}.png`);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-q:v', '2', path.join(dest, `${title} - cover ${LABEL[f]}.jpg`)]);
    }
  }
  const srt = path.join(ROOT, 'out', filmId(film, formats[0]), `${filmId(film, formats[0])}.srt`);
  if (fs.existsSync(srt) && fs.statSync(srt).size > 0) fs.copyFileSync(srt, path.join(dest, `${title} - captions.en.srt`));
  console.log(`delivered: ${path.relative(ROOT, dest)}`);
})().catch((e) => { console.log('error:', e.message); process.exit(1); });
