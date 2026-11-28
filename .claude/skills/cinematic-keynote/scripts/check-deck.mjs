#!/usr/bin/env node
// Check a keynote deck in a real (headless) browser: script errors, sound, and pictures to look at.
// The page is served the way the artifact host serves it (index.html wrapped in the host skeleton).
//
//   node check-deck.mjs <deck dir> walk  [--out dir] [--size 1600x900] [--settle 2600] [--from id]
//       presses "next" through every scene and build step; one picture per stop, the sound level at
//       each stop, every error. Writes <out>/report.json. Exit code 1 when something is wrong.
//       A long deck in a slow headless browser can take many minutes: --from id starts the walk at
//       that scene, so it can be done in two or three parts.
//   node check-deck.mjs <deck dir> shots "id:step:ms[:step],..." [--out dir] [--size 760x1500]
//       pictures of chosen scenes. id:step:ms jumps straight to that step and waits ms. Add ":step" to
//       arrive one step earlier and press "next", so the step's own camera move plays.
//   node check-deck.mjs <deck dir> trans "id,id" [--out dir]
//       three pictures in the middle of each named scene's exit transition.
//   node check-deck.mjs <deck dir> serve [--port N]
//       only serve the deck, to open it by hand.
//
// The graphics card is used when the machine has one; --software draws without it (slow: a heavy
// scene then takes seconds per frame, and a long walk many minutes).
// Needs Playwright with Chromium. It is looked for in PLAYWRIGHT_PATH (a folder that contains
// node_modules/playwright), the current folder, the deck folder and this script's folder.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { serveDeck, loadPlaywright, chromiumArgs, argv } from './lib/common.mjs';

const { args, flag, has } = argv();
const out = flag('out', null), size = flag('size', '1600x900'), settle = +flag('settle', 2600), port = +flag('port', 0), from = flag('from', null), noHq = has('no-hq'), software = has('software');
const [deckArg, mode = 'walk', list = ''] = args;
if (!deckArg || !['walk', 'shots', 'trans', 'serve'].includes(mode)) { console.error('usage: node check-deck.mjs <deck dir> walk|shots|trans|serve [list] [--out dir] [--size WxH] [--software]'); process.exit(2); }
const root = resolve(deckArg);
if (!existsSync(join(root, 'index.html'))) { console.error('no index.html in', root); process.exit(2); }

// ---- a static server that wraps index.html the way the artifact host does
const { server, url } = await serveDeck(root, port);
if (mode === 'serve') { console.log('deck on', url, '(Ctrl+C to stop)'); await new Promise(() => {}); }

const { chromium } = loadPlaywright([root]);
const [w, h] = size.split('x').map(Number);
const outDir = resolve(out || join(process.cwd(), 'deck-check'));
mkdirSync(outDir, { recursive: true });

// The graphics card is used when the machine has one (--software forces drawing without it).
const browser = await chromium.launch({ headless: true, args: chromiumArgs(software) });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
// keep full quality even when frames are slow, so the pictures show the real look
if (!noHq) await page.addInitScript(() => { window.KEYNOTE_HQ = true; });
const errors = [], warnings = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('[console] ' + m.text()); else if (m.type() === 'warning') warnings.push(m.text()); });
page.on('pageerror', (e) => errors.push('[page] ' + e.message));
page.on('requestfailed', (r) => errors.push('[request failed] ' + r.url()));
page.on('response', (r) => { if (r.status() >= 400) errors.push(`[${r.status()}] ${r.url()}`); });

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const boot = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2'), ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return { threeD: !!(window.QX && QX.world && QX.world.ok), drawnBy: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown', scenes: (window.QX ? QX.scenes : []).map((s) => ({ id: s.id, steps: s.steps || 1 })), fonts: [...document.fonts].map((f) => `${f.family}: ${f.status}`), stage: window.QX ? QX.S : null };
});
if (!boot.scenes.length) { console.error('the deck did not start: no scenes. Errors:\n' + errors.join('\n')); await browser.close(); server.close(); process.exit(1); }
await page.screenshot({ path: join(outDir, `00-start-${w}x${h}.jpg`), type: 'jpeg', quality: 72 });
await page.click('#go');
await page.waitForTimeout(1200);
const ids = boot.scenes.map((s) => s.id);
const state = () => page.evaluate(() => ({ i: QX.deck.i, step: QX.deck.step, id: QX.scenes[QX.deck.i] && QX.scenes[QX.deck.i].id, trans: !!QX.deck.trans }));
const shot = (name) => page.screenshot({ path: join(outDir, `${name}-${w}x${h}.jpg`), type: 'jpeg', quality: 72 });
const pad = (n) => String(n + 1).padStart(2, '0');
let failed = false;

if (mode === 'shots') {
  for (const item of list.split(',').filter(Boolean)) {
    const [id, st = '0', ms = '2600', how = 'jump'] = item.split(':'), i = ids.indexOf(id);
    if (i < 0) { console.log('no scene called', id); failed = true; continue; }
    if (how === 'step') {
      await page.evaluate(([i, st]) => QX.goTo(i, { type: 'cut', step: Math.max(0, +st - 1), force: true }), [i, st]);
      await page.waitForTimeout(1500);
      await page.evaluate(() => QX.next());
    } else await page.evaluate(([i, st]) => QX.goTo(i, { type: 'cut', step: +st, force: true }), [i, st]);
    await page.waitForTimeout(+ms);
    await shot(`${pad(i)}-${id}-${st}-${ms}`);
  }
} else if (mode === 'trans') {
  for (const id of list.split(',').filter(Boolean)) {
    const i = ids.indexOf(id);
    if (i < 0) { console.log('no scene called', id); failed = true; continue; }
    await page.evaluate(([i, last]) => QX.goTo(i, { type: 'cut', step: last, force: true }), [i, boot.scenes[i].steps - 1]);
    await page.waitForTimeout(2200);
    const dur = await page.evaluate(() => { QX.next(); return QX.deck.trans ? QX.deck.trans.dur : 0; });
    let at = 0;
    for (const f of [0.3, 0.52, 0.75]) { await page.waitForTimeout(Math.max(10, dur * 1000 * (f - at))); at = f; await shot(`tr-${id}-${Math.round(f * 100)}`); }
    await page.waitForTimeout(1500);
  }
} else {
  // walk: every scene, every build step, like a presenter
  const level = async () => {
    let rms = 0, peak = 0;
    for (let k = 0; k < 6; k++) { const l = await page.evaluate(() => QX.audio.level()); rms = Math.max(rms, l.rms); peak = Math.max(peak, l.peak); await page.waitForTimeout(100); }
    return { rms: +rms.toFixed(4), peak: +peak.toFixed(3) };
  };
  const waitFor = async (pred, max = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < max) { const s = await state(); if (pred(s)) return s; await page.waitForTimeout(150); } return state(); };
  const stops = [], seen = new Set();
  // --from id: start the walk at that scene (a long deck can be walked in parts)
  let first = 0;
  if (from) {
    first = ids.indexOf(from);
    if (first < 0) { console.error('no scene called', from); await browser.close(); server.close(); process.exit(2); }
    await page.evaluate((i) => QX.goTo(i, { type: 'cut', step: 0, force: true }), first);
    await page.waitForTimeout(600);
  }
  const part = boot.scenes.slice(first);
  const total = part.reduce((a, s) => a + s.steps, 0);
  for (let guard = 0; guard < total + 20; guard++) {
    const s = await state();
    await page.waitForTimeout(settle);
    const lv = await level(), name = `${pad(s.i)}-${s.id}-${s.step}`;
    await shot(name);
    stops.push({ name, ...lv });
    seen.add(`${s.id}:${s.step}`);
    console.log(name, JSON.stringify(lv));
    if (s.i === ids.length - 1 && s.step === boot.scenes[s.i].steps - 1) break;
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(250);
    let s2 = await state();
    // a busy scene may take the first press to finish what it is doing
    if (s2.i === s.i && s2.step === s.step && !s2.trans) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250); s2 = await state(); }
    if (s2.i === s.i && s2.step === s.step && !s2.trans) { errors.push(`[walk] stuck at ${name}: "next" did nothing`); break; }
    await waitFor((x) => !x.trans);
  }
  const audio = await page.evaluate(() => QX.audio.state());
  const missed = part.flatMap((sc) => Array.from({ length: sc.steps }, (_, k) => `${sc.id}:${k}`)).filter((k) => !seen.has(k));
  const silent = stops.filter((x) => x.rms < 0.005).map((x) => x.name);
  const verdict = { stops: stops.length, expectedStops: total, missed, errors: errors.length, silentStops: silent, loudestPeak: Math.max(0, ...stops.map((x) => x.peak)), audio: audio && audio.ctx, threeD: boot.threeD };
  writeFileSync(join(outDir, 'report.json'), JSON.stringify({ verdict, boot, stops, errors, warnings: [...new Set(warnings)] }, null, 2));
  console.log('verdict', JSON.stringify(verdict));
  if (missed.length || silent.length === stops.length || !boot.threeD || verdict.loudestPeak >= 0.99) failed = true;
}
if (errors.length) { failed = true; console.log('errors:\n' + [...new Set(errors)].join('\n')); } else console.log('errors: none');
console.log('pictures in', outDir);
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
