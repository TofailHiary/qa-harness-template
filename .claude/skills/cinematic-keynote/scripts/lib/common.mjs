// Shared by the skill's scripts: a static server that wraps index.html the way the artifact host does,
// and a loader that finds Playwright wherever this machine keeps it.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.csv': 'text/csv' };

// Serve a deck folder on 127.0.0.1. index.html gets the doctype/head/body wrapper the artifact host adds.
export async function serveDeck(root, port = 0) {
  const base = normalize(resolve(root));
  const server = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p === '/') p = '/index.html';
      const file = normalize(join(base, p));
      if (!file.startsWith(base)) { res.writeHead(403).end(); return; }
      let body = await readFile(file);
      if (p === '/index.html') body = Buffer.from('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body>' + body.toString('utf8') + '</body></html>');
      res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
  return { server, url: `http://127.0.0.1:${server.address().port}/` };
}

// Playwright is looked for in PLAYWRIGHT_PATH (a folder that contains node_modules/playwright), the
// current folder, the deck folder and the scripts folder.
export function loadPlaywright(extraBases = []) {
  const here = fileURLToPath(new URL('..', import.meta.url));
  const bases = [process.env.PLAYWRIGHT_PATH, process.cwd(), ...extraBases, here].filter(Boolean);
  for (const name of ['playwright', 'playwright-core'])
    for (const b of bases) { try { return createRequire(pathToFileURL(join(resolve(b), 'x.js')))(name); } catch { /* try the next place */ } }
  console.error('Playwright was not found. Install it once in any folder:\n  npm i -D playwright && npx playwright install chromium\nthen run this again from that folder, or set PLAYWRIGHT_PATH to it.');
  process.exit(2);
}

// The flags that let a headless Chromium draw WebGL and play sound without a click.
// software = true draws without the graphics card (slow but available everywhere). Otherwise the
// graphics card is asked for, and Chromium still falls back to software drawing when there is none.
export function chromiumArgs(software = false) {
  const base = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
  if (software) return base;
  const angle = process.platform === 'win32' ? ['--use-angle=d3d11'] : process.platform === 'darwin' ? ['--use-angle=metal'] : [];
  return [...base, '--enable-gpu', ...angle];
}
export const CHROMIUM_ARGS = chromiumArgs(true);

// The deck's script, read from index.html with the same rules as the engine: a header, then pairs of
// blocks (settings, body) separated by lines of "---". Returns { header, steps, text }.
export function readScript(indexHtml) {
  const m = /<script[^>]*id=["']talk["'][^>]*>([\s\S]*?)<\/script>/i.exec(indexHtml);
  if (!m) return null;
  const text = m[1].replace(/\r/g, '').replace(/^\n+/, '');
  const chunks = [[]];
  for (const ln of text.split('\n')) { if (ln.trim() === '---') chunks.push([]); else chunks[chunks.length - 1].push(ln); }
  const settings = (arr) => { const o = {}; for (const ln of arr || []) { const k = /^([A-Za-z_]+):\s*(.*)$/.exec(ln); if (k) o[k[1]] = k[2].trim().replace(/^"(.*)"$/, '$1'); } return o; };
  const header = settings(chunks[1]), steps = [];
  let sceneIndex = -1, prev = null, stepInScene = 0;
  for (let i = 2; i < chunks.length; i += 2) {
    const f = settings(chunks[i]);
    if (!f.layout) continue;
    if (f.layout !== prev) { sceneIndex++; stepInScene = 0; prev = f.layout; } else stepInScene++;
    const body = (chunks[i + 1] || []).join('\n');
    steps.push({
      index: steps.length, scene: f.layout, sceneIndex, step: stepInScene,
      title: stepInScene === 0 ? f.title || null : null,
      transition: stepInScene === 0 ? f.transition || header.transition || 'zoom-in' : null,
      headlines: body.split('\n').filter((l) => /^#\s+/.test(l)).map((l) => l.replace(/^#\s+/, '').trim()),
      voiceover: f.voiceover || '', narration: f.narration || '',
      seconds: parseFloat(f.duration) || 5,
    });
  }
  return { header, steps, text };
}
// the file name of a step's spoken line: 03-stairs-0.wav
export const lineFile = (s, ext = 'wav') => `${String(s.index + 1).padStart(2, '0')}-${s.scene}-${s.step}.${ext}`;

// Cut a spoken line into subtitle cues. A cue never runs across the end of a sentence; short sentences
// that fit together share one; a long sentence is cut into parts of even length, at a comma where there
// is one near the middle, so no single word is left standing alone.
export function cueText(text, maxChars = 42) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  const sentences = [];
  let cur = [];
  for (const w of words) { cur.push(w); if (/[.!?؟]["')\]]?$/.test(w)) { sentences.push(cur); cur = []; } }
  if (cur.length) sentences.push(cur);
  const len = (a) => a.join(' ').length, cues = [];
  let block = [];
  const flush = () => { if (block.length) { cues.push(block.join(' ')); block = []; } };
  for (const s of sentences) {
    if (len(s) <= maxChars) {
      // a whole sentence: it joins the sentences before it while they fit on one cue
      if (block.length && len([...block, ...s]) > maxChars) flush();
      block.push(...s);
      continue;
    }
    flush();
    const total = len(s), n = Math.ceil(total / maxChars);
    let start = 0;
    for (let k = 1; k < n; k++) {
      // the best place for cut k: nearest to its share of the length, a comma preferred
      const want = (total * k) / n;
      let best = -1, bestCost = Infinity;
      for (let j = start; j < s.length - 1; j++) {
        const upTo = len(s.slice(0, j + 1)), part = len(s.slice(start, j + 1));
        if (part > maxChars && best >= 0) break;
        const cost = Math.abs(upTo - want) - (/[,;:،؛]$/.test(s[j]) ? maxChars * 0.2 : 0);
        if (cost < bestCost) { bestCost = cost; best = j; }
      }
      if (best < 0) break;
      cues.push(s.slice(start, best + 1).join(' '));
      start = best + 1;
    }
    cues.push(s.slice(start).join(' '));
  }
  flush();
  return cues;
}

// ffmpeg / ffprobe: FFMPEG and FFPROBE name another binary; otherwise they are taken from the PATH.
export const FFMPEG = process.env.FFMPEG || 'ffmpeg';
export const FFPROBE = process.env.FFPROBE || 'ffprobe';
export function needFfmpeg() {
  for (const bin of [FFMPEG, FFPROBE]) {
    const r = spawnSync(bin, ['-version'], { encoding: 'utf8' });
    if (r.error || r.status !== 0) {
      console.error(`${bin} was not found. A film needs ffmpeg and ffprobe: install ffmpeg (Windows: winget install Gyan.FFmpeg; macOS: brew install ffmpeg; Linux: your package manager), or set FFMPEG and FFPROBE to the binaries.`);
      process.exit(2);
    }
  }
}
export function run(bin, args, opts = {}) {
  const r = spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opts });
  if (r.error) throw r.error;
  return r;
}

// small argument helpers: flag('fps', 30) reads "--fps 30" and removes it; has('draft') reads "--draft"
export function argv(list = process.argv.slice(2)) {
  const args = [...list];
  return {
    args,
    flag(name, def) { const i = args.indexOf('--' + name); if (i < 0) return def; const v = args[i + 1]; args.splice(i, 2); return v; },
    has(name) { const i = args.indexOf('--' + name); if (i < 0) return false; args.splice(i, 1); return true; },
  };
}
