#!/usr/bin/env node
// Render a deck to a video file, frame by frame, with its own score: the film is the deck itself.
//
//   node render-film.mjs <deck dir> [--out film.mp4] [--size 1920x1080] [--fps 30]
//        [--from sceneId] [--to sceneId] [--end-hold s] [--max-seconds N] [--draft] [--jpeg] [--no-audio] [--software]
//        [--narration dir] [--subtitles] [--music file] [--music-level dB] [--lufs -14] [--seed N] [--keep]
//
// How it works. The page is loaded in a headless browser with a virtual clock: performance.now, timers,
// requestAnimationFrame and every CSS transition and animation advance only when this script says so,
// one frame at a time, so a slow frame costs render time and never a dropped frame. The deck's sound is
// not recorded from a speaker: the page's audio graph is built on an offline audio context that is
// rendered in step with the frames, so picture and sound cannot drift. Frames go to ffmpeg as they are
// drawn; the sound is joined at the end and brought to a delivery loudness.
//
//   --size       1920x1080 (16:9), 1080x1920 (9:16: the deck reflows to portrait), 1080x1080, 1080x1350
//   --from/--to  render only these scenes (ids from the script)
//   --end-hold   seconds the last step is held before the film ends, when its scripted time is longer
//                (a deck's closing slide often waits a minute for questions; a film should not)
//   --draft      half size, crf 26: to judge rhythm, not sharpness
//   --jpeg       send frames to the encoder as JPEG instead of PNG (faster; a draft always does)
//   --software   draw without the graphics card (slower; use when no GPU is available)
//   --narration  a folder of spoken lines, one file per build step, named NN-scene-step.wav (made by
//                narrate.mjs or recorded by a person). Each step then lasts at least as long as its line,
//                the score is lowered under the voice, and --subtitles shows the line on screen
//   --music      a music file to lay under the film in place of the deck's own music (its sound effects stay).
//                It is looped or cut to the film's length, faded out at the end and lowered under the voice.
//                --music-level moves it up or down in dB (default 0)
//   --subtitles  show each spoken line on screen in phrases and write a .srt file. For each step the line
//                stands in the first of three places (low, higher, top) that keeps clear of the slide's own
//                words, and is left out of the picture when the slide already shows those words (the .srt
//                keeps every line); data-subs="bottom | high | top | none" on a slide's <section> settles it
//                by hand, and a list ("high,none") gives one value per build step
//   --seed       chance (scattered points, small variations) is drawn from a fixed seed, so the same deck gives
//                the same picture every time; another number gives another variation
//   --lufs       integrated loudness of the finished film (default -14; the true peak is kept under -1 dBTP)
//   --crf        picture quality of the master (default 18; lower is sharper and larger)
//   --keep       keep the working files (silent video, score, mix) next to the film
//
// Needs Playwright with Chromium, and ffmpeg + ffprobe.
import { mkdirSync, existsSync, readdirSync, readFileSync, writeFileSync, rmSync, statSync, createWriteStream } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { spawn } from 'node:child_process';
import { serveDeck, loadPlaywright, needFfmpeg, chromiumArgs, readScript, cueText, FFMPEG, FFPROBE, run, argv } from './lib/common.mjs';

const { args, flag, has } = argv();
const outArg = flag('out', null), size = flag('size', '1920x1080'), fps = +flag('fps', 30);
const from = flag('from', null), to = flag('to', null), maxSeconds = +flag('max-seconds', 0);
const narrDir = flag('narration', null), lufs = +flag('lufs', -14), crfArg = flag('crf', null);
const musicArg = flag('music', null), musicLevel = +flag('music-level', 0), seed = Math.floor(+flag('seed', 20261)) || 20261;
const endHold = Math.max(0, +flag('end-hold', 0) || 0);
const draft = has('draft'), noAudio = has('no-audio'), software = has('software'), subtitles = has('subtitles'), keep = has('keep'), jpeg = has('jpeg') || draft;
const [deckArg] = args;
if (!deckArg || !(fps > 0) || !/^\d+x\d+$/.test(size)) { console.error('usage: node render-film.mjs <deck dir> [--out film.mp4] [--size 1920x1080] [--fps 30] [--from id] [--to id] [--draft] [--narration dir] [--subtitles]'); process.exit(2); }
const deck = resolve(deckArg);
if (!existsSync(join(deck, 'index.html'))) { console.error('no index.html in', deck); process.exit(2); }
if (musicArg && !existsSync(resolve(musicArg))) { console.error('no music file', resolve(musicArg)); process.exit(2); }
if (musicArg && !isFinite(musicLevel)) { console.error('--music-level takes a number of dB, for example -3'); process.exit(2); }
needFfmpeg();
let [W, H] = size.split('x').map(Number);
const scale = draft ? 0.5 : 1;
const out = resolve(outArg || join(process.cwd(), 'film.mp4'));
const work = join(dirname(out), basename(out).replace(/\.[^.]+$/, '') + '-work');
mkdirSync(work, { recursive: true });
const SR = 48000;

// ---- the script run inside the page before anything else: a virtual clock and an offline audio context
const VIRTUAL = `(() => {
  const VT = (window.__vt = { t: 0, rafs: new Map(), timers: new Map(), rid: 0, tid: 0, anims: new WeakMap(), octx: null, sr: ${SR}, maxSeconds: 60, started: false, done: null });
  const realRaf = window.requestAnimationFrame.bind(window);
  // chance from a fixed seed (mulberry32): the same deck gives the same film
  let sd = (window.__filmSeed || 20261) | 0;
  Math.random = () => { sd = (sd + 0x6D2B79F5) | 0; let x = Math.imul(sd ^ (sd >>> 15), 1 | sd); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const perf0 = 5000, date0 = Date.now();
  performance.now = () => perf0 + VT.t;
  Date.now = () => date0 + Math.round(VT.t);
  window.requestAnimationFrame = (cb) => { VT.rafs.set(++VT.rid, cb); return VT.rid; };
  window.cancelAnimationFrame = (id) => { VT.rafs.delete(id); };
  window.setTimeout = (cb, ms, ...a) => { if (typeof cb !== 'function') return 0; VT.timers.set(++VT.tid, { at: VT.t + Math.max(0, +ms || 0), cb, a }); return VT.tid; };
  window.clearTimeout = (id) => { VT.timers.delete(id); };
  window.setInterval = (cb, ms, ...a) => { if (typeof cb !== 'function') return 0; const every = Math.max(1, +ms || 0); VT.timers.set(++VT.tid, { at: VT.t + every, cb, a, every }); return VT.tid; };
  window.clearInterval = window.clearTimeout;
  // CSS transitions and animations follow the virtual clock: each is paused when first seen and then placed by hand
  VT.syncAnims = () => {
    void document.documentElement.offsetHeight;
    for (const an of document.getAnimations()) {
      let start = VT.anims.get(an);
      if (start === undefined) { start = VT.t; VT.anims.set(an, start); try { an.pause(); } catch (e) {} }
      try { an.currentTime = VT.t - start; } catch (e) {}
    }
  };
  // one step of virtual time: due timers in order, then the frame callbacks, then the CSS clocks
  VT.advance = (dt) => {
    const target = VT.t + dt;
    for (let guard = 0; guard < 200000; guard++) {
      let next = null, nid = 0;
      for (const [id, tm] of VT.timers) if (tm.at <= target && (!next || tm.at < next.at)) { next = tm; nid = id; }
      if (!next) break;
      VT.t = Math.max(VT.t, next.at);
      if (next.every) next.at += next.every; else VT.timers.delete(nid);
      try { next.cb(...next.a); } catch (e) { console.error(e); }
    }
    VT.t = target;
    const cbs = [...VT.rafs.values()];
    VT.rafs.clear();
    const ts = performance.now();
    for (const cb of cbs) { try { cb(ts); } catch (e) { console.error(e); } }
    VT.syncAnims();
    // let the browser put the new picture on screen before it is captured
    return new Promise((res) => realRaf(() => realRaf(res)));
  };
  // sound: the page's audio graph is built on an offline context, rendered in step with the frames
  const RealOffline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (RealOffline && !window.__noFilmAudio) {
    const make = function () {
      if (!VT.octx) VT.octx = new RealOffline(2, Math.ceil(VT.maxSeconds * VT.sr), VT.sr);
      const real = VT.octx;
      return new Proxy(real, {
        get(t, k) {
          if (k === 'state') return 'running';
          if (k === 'resume' || k === 'suspend' || k === 'close') return () => Promise.resolve();
          const v = t[k];
          return typeof v === 'function' ? v.bind(t) : v;
        },
        set(t, k, v) { t[k] = v; return true; },
      });
    };
    window.AudioContext = make; window.webkitAudioContext = make;
  }
  // render the sound up to film time t (seconds); resolves when the context has stopped there
  VT.audioTo = (t) => new Promise((res) => {
    const c = VT.octx;
    if (!c) return res(0);
    if (t <= c.currentTime + 0.004 || t >= c.length / c.sampleRate - 0.05) return res(c.currentTime);
    c.suspend(t).then(() => res(c.currentTime), () => res(c.currentTime));
    if (!VT.started) { VT.started = true; VT.done = c.startRendering(); } else c.resume();
  });
  // after the last frame: finish rendering and return the sound as 16-bit WAV pieces (base64)
  VT.audioFinish = async (seconds) => {
    const c = VT.octx;
    if (!c) return 0;
    if (!VT.started) { VT.started = true; VT.done = c.startRendering(); } else c.resume();
    const buf = await VT.done;
    const n = Math.min(buf.length, Math.ceil(seconds * buf.sampleRate)), L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
    VT.pcm = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) { VT.pcm[2 * i] = Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))); VT.pcm[2 * i + 1] = Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))); }
    return n;
  };
  VT.audioChunk = (a, b) => { const u = new Uint8Array(VT.pcm.buffer, a * 4, (Math.min(b, VT.pcm.length / 2) - a) * 4); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  window.KEYNOTE_HQ = true;    // full quality however long a frame takes
  window.KEYNOTE_FILM = true;  // scenes read this as QX.film, to compose frame 0 for a film
})();`;

// ---- narration files, if any: NN-scene-step.wav in script order
function probeSeconds(file) {
  const r = run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]);
  return parseFloat(r.stdout) || 0;
}
let narration = null;
if (narrDir) {
  const d = resolve(narrDir);
  if (!existsSync(d)) { console.error('no narration folder', d); process.exit(2); }
  narration = {};
  for (const f of readdirSync(d)) {
    const m = /^(\d+)-(.+)-(\d+)\.(wav|mp3|m4a|ogg|flac)$/i.exec(f);
    if (m) narration[`${m[2]}:${+m[3]}`] = { file: join(d, f), seconds: probeSeconds(join(d, f)) };
  }
  if (!Object.keys(narration).length) { console.error('the narration folder has no files named NN-scene-step.wav'); process.exit(2); }
}

const { server, url } = await serveDeck(deck);
const { chromium } = loadPlaywright([deck]);
const browser = await chromium.launch({ headless: true, args: chromiumArgs(software) });
const script = readScript(readFileSync(join(deck, 'index.html'), 'utf8'));
const vw = Math.round(W * scale), vh = Math.round(H * scale);
const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push('[page] ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('[console] ' + m.text()); });
page.on('response', (r) => { if (r.status() >= 400) errors.push(`[${r.status()}] ${r.url()}`); });
if (noAudio) await page.addInitScript(() => { window.__noFilmAudio = true; });
await page.addInitScript((n) => { window.__filmSeed = n; }, seed);
await page.addInitScript(VIRTUAL);
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready.then(() => true));
const info = await page.evaluate(() => {
  if (!window.QX || !QX.scenes || !QX.scenes.length) return null;
  const gl = document.createElement('canvas').getContext('webgl2'), ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return { scenes: QX.scenes.map((s) => ({ id: s.id, steps: s.steps || 1, auto: s.auto || [], narration: s.narration || [] })), gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown', threeD: !!(QX.world && QX.world.ok) };
});
if (!info) { console.error('the deck did not start: no scenes.\n' + errors.join('\n')); await browser.close(); server.close(); process.exit(1); }
const ids = info.scenes.map((s) => s.id);
const i0 = from ? ids.indexOf(from) : 0, i1 = to ? ids.indexOf(to) : ids.length - 1;
if (i0 < 0 || i1 < 0 || i1 < i0) { console.error('--from / --to must name scenes of the script, in order:', ids.join(', ')); await browser.close(); server.close(); process.exit(2); }

// ---- timing: with narration, a step lasts at least as long as its spoken line
const PAD = 0.7; // seconds of air after a spoken line
const plan = [];
for (let i = i0; i <= i1; i++) {
  const sc = info.scenes[i];
  for (let k = 0; k < sc.steps; k++) {
    const scripted = sc.auto[Math.min(k, sc.auto.length - 1)] || 5, n = narration && narration[`${sc.id}:${k}`];
    const line = script && script.steps.find((s) => s.scene === sc.id && s.step === k);
    plan.push({ scene: sc.id, i, step: k, seconds: n ? Math.max(scripted, n.seconds + PAD) : scripted, voice: n || null, text: (line && line.narration) || '' });
  }
}
const budget = plan.reduce((a, p) => a + p.seconds, 0) + (i1 - i0 + 1) * 3 + 8;
const lastPlan = plan[plan.length - 1];
if (lastPlan && lastPlan.seconds > 15 && !(endHold > 0 && endHold < lastPlan.seconds) && !maxSeconds)
  console.log(`note: the last step (${lastPlan.scene}:${lastPlan.step}) is held for ${lastPlan.seconds} s, as the deck's script says. For a film, pass --end-hold 4 (or end earlier with --to).`);
await page.evaluate(({ plan, budget, ownMusic }) => {
  __vt.maxSeconds = budget;
  for (const p of plan) { const sc = QX.scenes[p.i]; if (!Array.isArray(sc.auto)) sc.auto = []; sc.auto[p.step] = p.seconds; }
  // with a music file, the deck's own music layers stay silent; the sound effects the scenes fire still play
  if (ownMusic) for (const sc of QX.scenes) sc.cue = { fade: 0.6 };
}, { plan, budget, ownMusic: !!musicArg });

// ---- build every set the film needs before the clock starts, so no picture is missing in frame one
await page.evaluate(async (range) => {
  const names = [...new Set(QX.scenes.slice(range[0], range[1] + 1).flatMap((s) => s.sets || []))];
  if (QX.world && QX.world.ok) for (const n of names) QX.world.get(n);
  await __vt.advance(50);
}, [i0, i1]);
await page.waitForLoadState('networkidle');

// ---- a film has no presenter chrome; and it may carry subtitles, set in the deck's own type and colours
await page.addStyleTag({ content: `
  #hud, #notes, #overview, #black, #sr, #start { display: none !important; }
  html, body { cursor: none !important; }
  #film-sub { position: fixed; left: 0; right: 0; bottom: ${H > W ? 21 : 9}vh; z-index: 9; width: fit-content; max-width: ${H > W ? 84 : 72}vw; margin: 0 auto;
    padding: 0.26em 0.7em 0.32em; background: var(--ink, #111111); color: var(--white, #FFFFFF); text-align: center; text-wrap: balance;
    font: 600 ${H > W ? 4.6 : 3.9}vmin/1.28 var(--font-display, sans-serif), 'Segoe UI', Arial, sans-serif; letter-spacing: 0; }
  #film-sub.high { bottom: ${H > W ? 33 : 22}vh; }
  #film-sub.top { bottom: auto; top: ${H > W ? 13 : 7}vh; }
  #film-sub:empty { display: none; }` });
// frame 0 is a composed picture: the first scene's headline is already standing (core.css reads this class)
await page.evaluate((subs) => document.documentElement.classList.add('film', 'film-first', ...(subs ? ['film-subs'] : [])), subtitles);
await page.evaluate(() => {
  const p = document.createElement('p'); p.id = 'film-sub'; p.setAttribute('dir', 'auto'); document.body.appendChild(p);
  // Where the subtitles of a step stand: low, higher, or at the top: the first place that keeps clear of
  // the scene's own words. A line whose words are already on the slide is not shown at all: it would only
  // cover the picture. A slide can settle it itself with data-subs="bottom | high | top | none"; a list
  // ("high,none") gives one value per build step.
  window.__subPlace = (longest, line) => {
    const sub = document.getElementById('film-sub'), sc = QX.scenes[QX.deck.i], slide = sc && sc.el, stageEl = document.getElementById('stage');
    if (!sub || !slide || !stageEl) return 'bottom';
    const stage = stageEl.getBoundingClientRect(), boxes = [], shown = [];
    // the words' places come from layout, not from the screen: a zoom in progress scales the slide, not its layout
    for (const el of slide.querySelectorAll('h1, h2, h3, p, li, span, b, blockquote, footer, pre, div')) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      if (el.closest('[data-b]:not(.on), [data-x].off, .lbl, .tag')) continue;
      let seen = 1, pending = false;
      for (let n = el; n && n !== slide; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') { seen = 0; break; } if (n.parentElement && n.parentElement.classList.contains('seq')) pending = true; if (!n.matches('[data-b].on')) seen *= +cs.opacity; } // what a step has just switched on is still fading in: it counts
      if (seen < 0.02 && !pending) continue;
      let x = 0, y = 0, n = el;
      while (n && n !== slide) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
      if (n === slide) { boxes.push([stage.left + x, stage.top + y, el.offsetWidth, el.offsetHeight]); shown.push([...el.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent).join(' ')); }
    }
    const list = String(slide.dataset.subs || '').split(',').map((x) => x.trim()).filter(Boolean);
    const forced = list.length ? list[Math.min(QX.deck.step, list.length - 1)] : '';
    if (forced === 'none') return 'none';
    if (!forced && line) {
      // the share of the spoken words that the viewer can already read on the slide
      const SKIP = new Set('a an the of and to is it in on at that this so'.split(' '));
      const words = (t) => String(t).toLowerCase().replace(/%/g, ' percent ').replace(/[^\p{L}\p{N}.\s]/gu, ' ').split(/\s+/).map((w) => w.replace(/^\.+|\.+$/g, '')).filter((w) => w && !SKIP.has(w));
      const said = words(line), pool = words(shown.join(' '));
      let hit = 0;
      for (const w of said) { const i = pool.indexOf(w); if (i >= 0) { hit += 1; pool.splice(i, 1); } }
      if (said.length && hit / said.length >= 0.7) return 'none'; // already on the slide
    }
    const order = forced === 'top' ? ['top'] : forced === 'high' ? ['high'] : forced === 'bottom' ? [''] : ['', 'high', 'top'];
    const was = sub.textContent;
    sub.textContent = longest;
    let pick = order[0], least = Infinity;
    for (const c of order) {
      sub.className = c;
      const r = sub.getBoundingClientRect(), pad = innerHeight * 0.012;
      // how much of the scene's words this place would cover (0 = clear); the first clear place wins, else the least covered
      let cover = 0;
      for (const [bx, by, bw, bh] of boxes) cover += Math.max(0, Math.min(bx + bw, r.right + pad) - Math.max(bx, r.left - pad)) * Math.max(0, Math.min(by + bh, r.bottom + pad) - Math.max(by, r.top - pad));
      if (cover < least) { least = cover; pick = c; }
      if (cover === 0) break;
    }
    sub.className = pick;
    sub.textContent = was;
    return pick || 'bottom';
  };
});

// ---- ffmpeg takes the frames as they are drawn
const silent = join(work, 'picture.mp4');
const crf = crfArg !== null ? +crfArg : draft ? 26 : 18; // lower is sharper and larger; 14 to 19 for a master
// frames travel as PNG (exact) unless --jpeg or --draft asks for JPEG (faster, slightly softer colour edges)
const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', jpeg ? 'mjpeg' : 'png', '-i', '-',
  '-vf', jpeg ? 'scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p' : 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
  '-c:v', 'libx264', '-preset', draft ? 'veryfast' : 'slow', '-crf', String(crf), '-r', String(fps),
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
const ffDone = new Promise((res) => ff.on('close', res));
const cdp = await page.context().newCDPSession(page);

// ---- start the film: autoplay from the first scene of the range
const filmStart = await page.evaluate((i) => {
  document.querySelector('#film').click();
  if (i > 0) QX.goTo(i, { type: 'cut', step: 0, force: true });
  return __vt.t;
}, i0);
const state = () => page.evaluate(() => ({ i: QX.deck.i, step: QX.deck.step, id: QX.scenes[QX.deck.i] && QX.scenes[QX.deck.i].id, left: QX.deck.autoAt - performance.now() / 1000, trans: !!QX.deck.trans }));

const stepMs = 1000 / fps, t0 = Date.now(), marks = [], cues = [];
const VOICE_IN = 0.25; // seconds between the start of a step and its spoken line
let f = 0, lastKey = '', endAt = Infinity, subNow = '';
for (; ; f++) {
  const t = f / fps;
  if (!noAudio) await page.evaluate((x) => __vt.audioTo(x), t);
  await page.evaluate((dt) => __vt.advance(dt), f === 0 ? 0.001 : stepMs);
  const s = await state();
  const key = `${s.id}:${s.step}`;
  if (key !== lastKey) {
    lastKey = key;
    if (s.i <= i1) {
      marks.push({ scene: s.id, step: s.step, at: +t.toFixed(3), frame: f });
      // --end-hold: the film ends this long after its last step began, if the script holds it longer
      if (endHold > 0 && s.i === i1 && s.step === info.scenes[i1].steps - 1) endAt = Math.min(endAt, t + endHold);
      // the subtitle cues of this step's line: each phrase gets a share of the spoken time by its length
      const p = plan.find((x) => x.scene === s.id && x.step === s.step);
      if (p && p.voice && p.text) {
        const parts = cueText(p.text, H > W ? 30 : 42), total = parts.reduce((a, c) => a + c.length, 0);
        let at = t + VOICE_IN;
        const place = subtitles ? await page.evaluate(([x, y]) => window.__subPlace(x, y), [parts.reduce((a, c) => (c.length > a.length ? c : a), ''), p.text]) : null;
        if (place) marks[marks.length - 1].subtitles = place;
        // every phrase goes to the .srt file; it is burned into the picture unless the slide already says it
        parts.forEach((c, k) => { const d = (p.voice.seconds * c.length) / total; cues.push({ from: at, to: k === parts.length - 1 ? at + d + 0.35 : at + d, text: c, burn: place !== 'none' }); at += d; });
      }
    }
  }
  if (subtitles) {
    const cue = cues.find((c) => c.burn && t >= c.from && t < c.to), txt = cue ? cue.text : '';
    if (txt !== subNow) { subNow = txt; await page.evaluate((x) => { document.getElementById('film-sub').textContent = x; }, txt); }
  }
  const shot = await cdp.send('Page.captureScreenshot', jpeg ? { format: 'jpeg', quality: draft ? 82 : 93 } : { format: 'png', optimizeForSpeed: true });
  if (!ff.stdin.write(Buffer.from(shot.data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
  if (f === 0) await page.evaluate(() => document.documentElement.classList.remove('film-first'));
  // the end: the last step of the range has had its time (plus a short tail), or the range was left
  const past = s.i > i1, last = s.i === i1 && s.step === info.scenes[i1].steps - 1;
  if (endAt === Infinity && (past || (last && s.left <= 0))) endAt = past ? t : t + 0.5;
  if (t >= endAt || (maxSeconds && t >= maxSeconds)) { f++; break; }
  if (f > 0 && f % (fps * 5) === 0) process.stdout.write(`  ${t.toFixed(0)} s rendered (${(f / ((Date.now() - t0) / 1000)).toFixed(1)} frames a second), at ${key}\n`);
  if (errors.length) { console.error('stopped: the page reported an error\n' + [...new Set(errors)].join('\n')); break; }
}
const seconds = f / fps;
ff.stdin.end();
await ffDone;

// ---- the sound of the deck, rendered offline to exactly the film's length
const score = join(work, 'score.wav');
let hasScore = false;
if (!noAudio && !errors.length) {
  const n = await page.evaluate((x) => __vt.audioFinish(x), seconds);
  if (n > 0) {
    const ws = createWriteStream(score), dataBytes = n * 4, head = Buffer.alloc(44);
    head.write('RIFF', 0); head.writeUInt32LE(36 + dataBytes, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
    head.writeUInt32LE(SR, 24); head.writeUInt32LE(SR * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(dataBytes, 40);
    ws.write(head);
    const CH = SR * 20; // twenty seconds per piece
    for (let a = 0; a < n; a += CH) ws.write(Buffer.from(await page.evaluate(([x, y]) => __vt.audioChunk(x, y), [a, Math.min(n, a + CH)]), 'base64'));
    await new Promise((r) => ws.end(r));
    hasScore = true;
  }
}
await browser.close();
server.close();
if (errors.length) { console.error('no film was written: fix the page errors first.'); process.exit(1); }

// ---- the mix: voice over a lowered score, then loudness
const voices = marks.map((m) => ({ ...m, voice: narration && narration[`${m.scene}:${m.step}`] })).filter((m) => m.voice);
writeFileSync(join(work, 'chapters.json'), JSON.stringify({ fps, seconds: +seconds.toFixed(3), frames: f, size: `${vw}x${vh}`, marks }, null, 2));
if (cues.length) {
  // the same cues as a subtitle file, for platforms that take one
  const tc = (x) => { const ms = Math.round(x * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s2 = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s2).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  writeFileSync(out.replace(/\.[^.]+$/, '') + '.srt', cues.map((c, k) => `${k + 1}\n${tc(c.from)} --> ${tc(Math.min(c.to, seconds))}\n${c.text}\n`).join('\n'));
}
// the music file, if any: brought to a known loudness (-20 LUFS, moved by --music-level) with one plain gain
let music = null;
if (musicArg) {
  const file = resolve(musicArg), m = run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128', '-f', 'null', '-']);
  const I = /I:\s*(-?[\d.]+) LUFS/.exec(m.stderr.slice(m.stderr.lastIndexOf('Summary:')));
  if (m.status !== 0 || !I) { console.error('the music file could not be read as sound: ' + file); process.exit(1); }
  music = { file, gain: -20 + musicLevel - +I[1] };
}
let audioIn = null;
if (hasScore || voices.length || music) {
  const inputs = [], filters = [];
  let n = 0, bed = null;
  if (hasScore) { inputs.push('-i', score); bed = `[${n++}:a]`; }
  if (music) {
    inputs.push('-stream_loop', '-1', '-i', music.file);
    filters.push(`[${n++}:a]aresample=${SR},aformat=channel_layouts=stereo,atrim=0:${seconds.toFixed(3)},asetpts=PTS-STARTPTS,volume=${music.gain.toFixed(2)}dB,afade=t=in:st=0:d=0.3,afade=t=out:st=${Math.max(0, seconds - 1.8).toFixed(3)}:d=1.8[mus]`);
    if (bed) { filters.push(`${bed}[mus]amix=inputs=2:normalize=0:duration=first[bed0]`); bed = '[bed0]'; } else bed = '[mus]';
  }
  const vBase = n;
  voices.forEach((v) => inputs.push('-i', v.voice.file));
  voices.forEach((v, k) => filters.push(`[${vBase + k}:a]aresample=${SR},aformat=channel_layouts=stereo,adelay=${Math.round((v.at + VOICE_IN) * 1000)}:all=1,apad[v${k}]`));
  let last = bed;
  if (voices.length) {
    filters.push(`${voices.map((_, k) => `[v${k}]`).join('')}amix=inputs=${voices.length}:normalize=0:duration=longest,atrim=0:${seconds.toFixed(3)},asplit=2[vox][key]`);
    if (bed) {
      // the bed steps down about 9 dB while the voice speaks and comes back after it
      filters.push(`${bed}[key]sidechaincompress=threshold=0.02:ratio=8:attack=40:release=450:makeup=1[duck]`);
      filters.push('[duck][vox]amix=inputs=2:normalize=0:duration=first[mix]');
    } else filters.push('[vox]anull[mix]'), filters.push('[key]anullsink');
    last = '[mix]';
  }
  const mixed = join(work, 'mix.wav');
  const r1 = run(FFMPEG, ['-y', '-loglevel', 'error', ...inputs, ...(filters.length ? ['-filter_complex', filters.join(';'), '-map', last] : ['-map', '0:a']), '-t', seconds.toFixed(3), '-ar', String(SR), '-ac', '2', mixed]);
  if (r1.status !== 0) { console.error('the sound mix failed:\n' + r1.stderr); process.exit(1); }
  audioIn = join(work, 'master.wav');
}
// Loudness: two passes of loudnorm (measure, then correct with the measured values). The AAC encode
// raises peaks, so the true peak is measured again on the finished film and, if it came out above
// -1 dBTP, the master is made once more with a lower ceiling.
function master(tp) {
  const mixed = join(work, 'mix.wav');
  // the sound never stops dead on the last frame: a short fade closes it
  const tail = `afade=t=out:st=${Math.max(0, seconds - 0.7).toFixed(3)}:d=0.7,`;
  const m = run(FFMPEG, ['-hide_banner', '-i', mixed, '-af', `${tail}loudnorm=I=${lufs}:TP=${tp}:LRA=11:print_format=json`, '-f', 'null', '-']);
  const j = /\{[\s\S]*"input_i"[\s\S]*?\}/.exec(m.stderr);
  let af = `${tail}loudnorm=I=${lufs}:TP=${tp}:LRA=11`;
  if (j) { const q = JSON.parse(j[0]); if (isFinite(+q.input_i)) af = `${tail}loudnorm=I=${lufs}:TP=${tp}:LRA=11:measured_I=${q.input_i}:measured_TP=${q.input_tp}:measured_LRA=${q.input_lra}:measured_thresh=${q.input_thresh}:offset=${q.target_offset}:linear=true`; }
  const r2 = run(FFMPEG, ['-y', '-loglevel', 'error', '-i', mixed, '-af', af, '-ar', String(SR), audioIn]);
  if (r2.status !== 0) { console.error('loudness correction failed:\n' + r2.stderr); process.exit(1); }
}
function join2() {
  const mux = audioIn
    ? ['-y', '-loglevel', 'error', '-i', silent, '-i', audioIn, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', seconds.toFixed(3), '-movflags', '+faststart', out]
    : ['-y', '-loglevel', 'error', '-i', silent, '-c', 'copy', '-movflags', '+faststart', out];
  const r3 = run(FFMPEG, mux);
  if (r3.status !== 0) { console.error('joining picture and sound failed:\n' + r3.stderr); process.exit(1); }
}
const peakOf = () => { const r = run(FFMPEG, ['-hide_banner', '-nostats', '-i', out, '-af', 'ebur128=peak=true', '-f', 'null', '-']); const s = r.stderr.slice(r.stderr.lastIndexOf('Summary:')); const p = /Peak:\s*(-?[\d.]+) dBFS/.exec(s), i = /I:\s*(-?[\d.]+) LUFS/.exec(s); return { peak: p ? +p[1] : null, I: i ? +i[1] : null }; };
let measured = null;
if (audioIn) {
  let tp = -2.5;
  master(tp); join2();
  measured = peakOf();
  if (measured.peak !== null && measured.peak > -1.2) { tp = +(tp - (measured.peak + 1.5)).toFixed(1); master(tp); join2(); measured = peakOf(); }
} else join2();
const took = (Date.now() - t0) / 1000;
console.log(`film: ${out}`);
console.log(`  ${seconds.toFixed(2)} s, ${f} frames at ${fps} fps, ${vw}x${vh}, ${(statSync(out).size / 1048576).toFixed(1)} MB; rendered in ${took.toFixed(0)} s (${(f / took).toFixed(1)} frames a second) on ${info.gpu.replace(/^ANGLE \(|\)$/g, '').slice(0, 70)}`);
console.log(`  sound: ${[hasScore && (music ? 'the deck\'s sound effects' : 'the deck\'s score'), music && 'the music file', voices.length && `${voices.length} spoken lines`].filter(Boolean).join(' + ') || 'none'}${measured ? `; measured on the film: ${measured.I} LUFS, true peak ${measured.peak} dBTP` : ''}`);
console.log(`  chapters: ${join(work, 'chapters.json')}`);
if (!keep) for (const x of ['picture.mp4', 'score.wav', 'mix.wav', 'master.wav']) { try { rmSync(join(work, x)); } catch { /* not made */ } }
