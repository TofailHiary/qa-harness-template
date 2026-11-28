// Builds public/films/<id>.json (the timeline a film is rendered from) from films/<film>.js (its script): the
// narration (tools/voice.js) measured and laid out on the voice clock, scenes and their cues resolved from the
// words, captured screens merged, music placed so its hit lands on the moment the script names, sound effects
// placed from the scenes and from the script, captions (burned into the 4:5 and 9:16 frames) and SRT/VTT files.
//
//   node tools/build.js <film> [--format wide|portrait|tall] [--preview] [--dry]
//
// --format: the same film laid out for another frame; it is built as "<film>-portrait" or "<film>-tall" and uses
//   the same voice clips. --preview: lines that are not voiced yet get an estimated length and the film has no
//   sound (for looking at frames). --dry: lengths only, nothing written.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { voPlan } = require('./voice-plan');
const { ROOT, PUB, FORMATS, r2, dur, arg, flag, positional, loadSpec, filmId } = require('./lib');

const [baseId] = positional(['--format']);
if (!baseId) { console.log('usage: node tools/build.js <film> [--format wide|portrait|tall] [--preview] [--dry]'); process.exit(1); }
const DRY = flag('--dry');
const PREVIEW = flag('--preview');
const base = loadSpec(baseId);
const FORMAT = arg('--format') || base.format || 'wide';
if (!FORMATS.includes(FORMAT)) { console.log(`unknown format "${FORMAT}" (wide, portrait or tall)`); process.exit(1); }
const id = filmId(baseId, FORMAT);
const spec = { ...base, id: baseId, format: FORMAT };
// music is optional: a film without `music` has its voice and its sound effects only
const M = spec.music || null;
if (M && !DRY && !PREVIEW && !fs.existsSync(path.join(PUB, M.file))) {
  console.log(`no music file public/${M.file}: make a plain bed (node tools/music.js bed dark|warm), compose or bring a track, or take "music" out of the script`);
  process.exit(1);
}
const OUT = path.join(ROOT, 'out', id);

// ---- captured screens: every set the script names (captures: ['app']), each state as "<set>:<state>"
function loadStates() {
  const all = {};
  for (const set of spec.captures || []) {
    const f = path.join(PUB, 'captures', set, 'states.json');
    if (!fs.existsSync(f)) throw new Error(`no public/captures/${set}/states.json: capture the screens first (tools/capture.js)`);
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    delete j._notes;
    for (const [n, st] of Object.entries(j)) all[`${set}:${n}`] = { ...st, file: `captures/${set}/${st.file}`, boxes: { ...(st.boxes || {}) } };
  }
  for (const [stName, boxes] of Object.entries(spec.extraBoxes || {})) {
    if (!all[stName]) throw new Error(`extraBoxes: no state ${stName}`);
    Object.assign(all[stName].boxes, boxes);
  }
  // Boxes are clipped to the viewport (a panel can be taller than the screen).
  for (const st of Object.values(all)) for (const [k, b] of Object.entries(st.boxes)) {
    if (!b) continue;
    const x = Math.max(0, b.x); const y = Math.max(0, b.y);
    st.boxes[k] = { x, y, w: Math.max(1, Math.min(1600, b.x + b.w) - x), h: Math.max(1, Math.min(900, b.y + b.h) - y) };
  }
  return all;
}

function wordTime(clip, word) {
  const i = clip.text.toLowerCase().indexOf(String(word).toLowerCase());
  if (i < 0) throw new Error(`cue "${word}" not in: ${clip.text}`);
  return clip.from + (clip.to - clip.from) * (i / clip.text.length);
}

function captionsFor(clip, maxWords) {
  const words = clip.text.split(/\s+/);
  const chunks = []; let cur = [];
  for (const wd of words) {
    cur.push(wd);
    if ((/[.,;:!?]$/.test(wd) && cur.length >= 2) || cur.length >= maxWords) { chunks.push(cur.join(' ')); cur = []; }
  }
  if (cur.length) chunks.push(cur.join(' '));
  const total = clip.text.length; let pos = 0;
  return chunks.map((c) => {
    const a = clip.from + (clip.to - clip.from) * (pos / total);
    pos += c.length + 1;
    const z = clip.from + (clip.to - clip.from) * Math.min(1, pos / total);
    return { from: r2(a), to: r2(z + 0.06), text: c.replace(/[,;:]$/, '') };
  });
}

const srtTime = (s) => { const ms = Math.round(s * 1000); const h = Math.floor(ms / 3600000); const m = Math.floor(ms / 60000) % 60; const x = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };

(async () => {
  const states = loadStates();
  const plan = voPlan(spec);
  const fmt = spec.format;
  const tl = {
    meta: { id, title: spec.title, fps: 30, dur: 0, format: fmt, burnCaptions: spec.burnCaptions ?? (fmt !== 'wide'), dayAt: 0 },
    states: {}, scenes: [], vo: [], captions: [], sfx: [], music: { file: M ? M.file : '', gainDb: M ? (M.gainDb ?? -9) : 0, duckDb: M ? (M.duckDb ?? 9) : 0, segments: [] },
  };
  // 1. Narration on the clock. music.fit: the beat whose pause is lengthened so the music's hit lands exactly on
  // the sync moment when the narration alone would reach it early (the track then starts on its first note).
  const durs = spec.beats.map((bt, i) => {
    const p = plan[i];
    if (fs.existsSync(p.abs)) return dur(p.abs);
    if (DRY || PREVIEW) return Math.max(1.2, p.text.split(/\s+/).length / 2.5);
    throw new Error(`${bt.id} is not voiced: run  node tools/voice.js ${baseId}  (add --provider silent for stand-ins)`);
  });
  const extra = {};
  let clips = {}; let D = 0;
  const layout = () => {
    clips = {}; tl.vo = [];
    let t = spec.startAt ?? 0.4;
    for (const [i, bt] of spec.beats.entries()) {
      let start = t + (bt.gap ?? 0.35);
      // spec.grid (seconds): every beat starts on a grid line, so its picture cut lands on the trailer's clock tick.
      const grid = bt.grid ?? spec.grid;
      if (grid) start = Math.ceil((start - 1e-6) / grid) * grid;
      const voFrom = start + (bt.lead ?? 0.15);
      const clip = { id: bt.id, file: plan[i].file, from: r2(voFrom), to: r2(voFrom + durs[i]), text: bt.vo };
      clips[bt.id] = { ...clip, start: r2(start), end: r2(clip.to + (bt.tail ?? 0.45) + (extra[bt.id] || 0)) };
      tl.vo.push(clip);
      t = clips[bt.id].end;
    }
    D = r2(t + (spec.outroHold ?? 3));
  };
  layout();
  const syncOf = (x) => { const c = clips[x.beat]; return r2((x.at === 'start' ? c.start : x.at === 'vo' ? c.from : c.to) + (x.dt || 0)); };
  if (M && M.fit) {
    const early = M.hit - syncOf(M.sync);
    if (early > 0) { extra[M.fit] = r2(early); layout(); console.log(`  music fit: +${r2(early)} s after ${M.fit} so the hit lands on the reveal`); }
  }
  tl.meta.dur = D;

  // 2. Cue resolver.
  const resolve = (x, beatId) => {
    if (x === null || x === undefined) return x;
    if (typeof x === 'number') return x;
    if (Array.isArray(x)) return x.map((y) => resolve(y, beatId));
    // A cue is { cue: 'word' } or { at: 'start' | 'vo' | 'voEnd' }; a data object with an `at` FIELD (a line, a card,
    // a counted number) is not a cue: its `at` holds a cue or a number and is resolved below.
    if (typeof x === 'object' && (typeof x.cue === 'string' || typeof x.at === 'string')) {
      const c = clips[x.beat || beatId];
      if (!c) throw new Error(`cue: no beat ${x.beat || beatId}`);
      const base = x.cue !== undefined ? wordTime(c, x.cue) : x.at === 'start' ? c.start : x.at === 'vo' ? c.from : x.at === 'voEnd' ? c.to : c.end;
      // snap: the next grid line at or after the cue (a hit that follows a line still lands on the clock's tick)
      const at = base + (x.dt || 0);
      return r2(x.snap ? Math.ceil((at - 1e-6) / x.snap) * x.snap : at);
    }
    if (typeof x === 'object') { const o = {}; for (const [k, y] of Object.entries(x)) o[k] = resolve(y, beatId); return o; }
    return x;
  };

  // 3. Scenes (a beat with `scene` starts one; `add` merges into the open scene).
  const used = new Set();
  let cur = null;
  for (const bt of spec.beats) {
    const c = clips[bt.id];
    if (bt.scene) {
      const { pre = 0, ...rest } = bt.scene;
      cur = { id: `${bt.id}-${rest.type}`, from: r2(c.start - pre), to: D, ...resolve(rest, bt.id) };
      tl.scenes.push(cur);
    }
    if (!cur) throw new Error(`${bt.id}: no scene open`);
    for (const [k, val] of Object.entries(bt.add || {})) {
      const rv = resolve(val, bt.id);
      cur[k] = Array.isArray(cur[k]) ? [...cur[k], ...rv] : rv;
    }
    // App shots of this beat, spread over its span by weight.
    if (bt.shots && bt.shots.length) {
      const from0 = c.start - (bt.shotsPre ?? 0); const to0 = c.end;
      const wsum = bt.shots.reduce((sum, x) => sum + (x.w ?? 1), 0);
      let s0 = from0;
      cur.shots = cur.shots || []; cur.actions = cur.actions || []; cur.callouts = cur.callouts || [];
      for (const sh of bt.shots) {
        const sd = (to0 - from0) * ((sh.w ?? 1) / wsum);
        const shot = { from: r2(s0), to: r2(s0 + sd), state: sh.state, focus: sh.focus ?? null, zoom: sh.zoom, type: sh.type || 'still', pan: sh.pan, panel: sh.panel };
        if (sh.type === 'type') { shot.base = sh.base; shot.typeFrom = r2(s0 + sd * sh.typeAt[0]); shot.typeTo = r2(s0 + sd * sh.typeAt[1]); used.add(sh.base); }
        if (sh.type === 'cycle') { shot.cycle = sh.cycle; sh.cycle.forEach((x) => used.add(x)); }
        cur.shots.push(shot); used.add(sh.state);
        for (const [kind, target, f, dx, dy] of sh.actions || []) cur.actions.push({ t: r2(s0 + sd * f), kind, target, state: sh.state, dx, dy });
        if (sh.callout) { const [target, text, a, z, side] = sh.callout; cur.callouts.push({ from: r2(s0 + sd * a), to: r2(s0 + sd * z), target, state: sh.state, text, side }); }
        s0 += sd;
      }
    }
  }
  tl.scenes.sort((a, b2) => a.from - b2.from);
  for (let i = 0; i < tl.scenes.length; i += 1) {
    const next = tl.scenes[i + 1];
    tl.scenes[i].to = next ? r2(next.from + (next.type === 'reveal' ? (next.hit - next.from) + 0.3 : (spec.hardCuts ? 0 : 0.35))) : D;
    if (tl.scenes[i].shots) tl.scenes[i].shots[0].from = tl.scenes[i].from;
  }
  // A crop box can name a captured element of its state ("section", "card") instead of giving coordinates.
  const boxOf = (state, box) => {
    if (typeof box !== 'string') return box;
    const b2 = states[state] && states[state].boxes[box];
    if (!b2) throw new Error(`no box "${box}" in state ${state}`);
    return b2;
  };
  for (const sc of tl.scenes) {
    for (const sh of sc.shots || []) if (sh.panel) sh.panel = boxOf(sh.state, sh.panel);
    for (const x of [...(sc.wall || []), ...(sc.tiles || []), ...(sc.glimpses || [])]) x.box = boxOf(x.state, x.box);
    for (const x of sc.glimpses || []) if (x.boxV) x.boxV = boxOf(x.state, x.boxV);
    if (sc.bgState && sc.bgBox) sc.bgBox = boxOf(sc.bgState, sc.bgBox);
  }
  // states used by the scenes only (keeps the timeline small)
  for (const sc of tl.scenes) {
    for (const k of ['bgState']) if (sc[k]) used.add(sc[k]);
    for (const x of [...(sc.wall || []), ...(sc.tiles || [])]) used.add(x.state);
    for (const g of sc.glimpses || []) { used.add(g.state); (g.cycle || []).forEach((x) => used.add(x)); }
    for (const a of sc.actions || []) used.add(a.state);
  }
  // masks: { '<set>:<state>': [box, ...] } in the script blurs those regions of a capture (a name, an address)
  const MASKS = spec.masks || {};
  for (const n of used) { if (!states[n]) throw new Error(`no captured state "${n}"`); tl.states[n] = MASKS[n] ? { ...states[n], masks: MASKS[n] } : states[n]; }
  // focus boxes and crop boxes must exist
  const missing = [];
  for (const sc of tl.scenes) {
    for (const sh of sc.shots || []) if (sh.focus && !states[sh.state].boxes[sh.focus]) missing.push(`${sh.state}.${sh.focus}`);
    for (const a of [...(sc.actions || []), ...(sc.callouts || [])]) if (!states[a.state].boxes[a.target]) missing.push(`${a.state}.${a.target}`);
  }
  if (missing.length) throw new Error(`missing boxes: ${[...new Set(missing)].join(', ')}`);
  const reveal = tl.scenes.find((x) => x.type === 'reveal');
  tl.meta.dayAt = reveal ? reveal.hit : 0;

  // 4. Music: the track's hit on the sync moment, then its own ending under the end card.
  const m = M || {};
  const sync = m.sync ? resolve(m.sync, spec.beats[0].id) : 0;
  const offset = (m.hit ?? 0) - sync; // track time at film time 0 (a track with no named hit starts with the film)
  const mainAt = Math.max(0, -offset);
  const mainSrc = Math.max(0, offset);
  // music.repeats: [[from, to], ...] track ranges played twice (a jump back from `to` to `from`, cut on bar lines),
  // to lengthen the bed of a film longer than the track without changing where its sections fall.
  const xf = m.crossfade ?? 1.6;
  const outroAt = m.outroFrom !== undefined ? r2(D - m.outroLen) : null;
  const mainEnd = outroAt !== null ? outroAt + xf : D;
  const fadeIn0 = mainSrc > 0.5 ? (m.fadeIn ?? 1.2) : 0.05;
  let at = mainAt; let src = mainSrc;
  // repeatXf: crossfade at each jump (default 0.08 s, a cut on the bar line); a bed without an exact loop point
  // (the tutorial bed, best match 0.59) takes a long, soft crossfade instead.
  const rx = m.repeatXf ?? 0.08;
  for (const [rFrom, rTo] of m.repeats || []) {
    if (rTo <= src) continue;
    const len = rTo - src;
    if (at + len >= mainEnd) break;
    tl.music.segments.push({ src: r2(src), at: r2(at), dur: r2(len + rx), fadeIn: tl.music.segments.length ? rx : fadeIn0, fadeOut: rx });
    at += len; src = rFrom;
  }
  if (m.mutes) tl.music.mutes = m.mutes.map(([a, z]) => ({ from: resolve(a, spec.beats[0].id), to: resolve(z, spec.beats[0].id) }));
  if (spec.countdownTo) tl.meta.countdownTo = resolve(spec.countdownTo, spec.beats[0].id);
  if (spec.sfxDuckDb) tl.meta.sfxDuckDb = spec.sfxDuckDb;
  tl.music.segments.push({ src: r2(src), at: r2(at), dur: r2(mainEnd - at), fadeIn: tl.music.segments.length ? Math.max(0.12, rx) : fadeIn0, fadeOut: outroAt !== null ? xf : (m.fadeOut ?? 2.5) });
  if (outroAt !== null) {
    const trackAtOutro = src + (outroAt - at);
    if (trackAtOutro > m.outroFrom - 1) console.log(`  WARNING music: the bed reaches track ${r2(trackAtOutro)} s before the outro (${m.outroFrom} s): add a repeat`);
    tl.music.segments.push({ src: m.outroFrom, at: outroAt, dur: r2(m.outroLen), fadeIn: xf, fadeOut: m.fadeOut ?? 1.0 });
  }

  if (!M) tl.music.segments = [];

  // 5. Sound effects from the scenes (all synthesised: tools/sfx.js).
  const sfxLen = {};
  const lenOf = (file) => {
    if (sfxLen[file] === undefined) {
      const f = path.join(PUB, 'sfx', `${file}.wav`);
      if (!fs.existsSync(f)) throw new Error(`no sound public/sfx/${file}.wav: run  node tools/sfx.js  once (it makes every effect)`);
      sfxLen[file] = dur(f);
    }
    return sfxLen[file];
  };
  // o.end: the cue is where the sound ENDS (its head is trimmed when it would start before the film); o.rampDb: added
  // linearly over its length; o.fadeIn: seconds.
  const sfx = (tt, file, gainDb, o = {}) => {
    const L = lenOf(file);
    let t0 = o.end ? tt - L : tt; let head = 0;
    if (o.end && t0 < 0) { head = -t0; t0 = 0; }
    if (t0 >= 0 && t0 < D) tl.sfx.push({ t: r2(t0), file: `sfx/${file}.wav`, gainDb, dur: r2(L - head + 0.05), ...(head ? { from: r2(head) } : {}), ...(o.rampDb ? { rampDb: o.rampDb } : {}), ...(o.fadeIn ? { fadeIn: o.fadeIn } : {}) });
  };
  for (const [i, sc] of tl.scenes.entries()) {
    const prevSc = tl.scenes[i - 1];
    if (sc.type === 'night') (sc.lines || []).forEach((l) => l.badge && sfx(l.at + 0.5, 'error', -15));
    if (sc.type === 'grind') (sc.cards || []).forEach((cd) => sfx(cd.at, 'whoosh-soft', -13));
    if (sc.type === 'turn' && sc.typeFrom !== undefined) { for (let x = sc.typeFrom; x < sc.typeTo - 0.3; x += 2.0) sfx(x, 'typing', -11); if (sc.glowAt !== undefined) sfx(sc.glowAt, 'shimmer', -16); }
    if (sc.type === 'reveal') { sfx(sc.hit - 3.15, 'riser', -12); sfx(sc.hit - 0.02, 'impact', -5); sfx(sc.hit + 1.3, 'shimmer', -13); }
    if (['app', 'numbers', 'wall', 'tiles', 'statement'].includes(sc.type) && prevSc && prevSc.type !== 'reveal' && !(prevSc.type === 'app' && sc.type === 'app')) sfx(sc.from - 0.1, i % 2 ? 'whoosh' : 'whoosh-rev', -15);
    if (sc.type === 'app' && prevSc && prevSc.type === 'app') sfx(sc.from - 0.05, 'whoosh-soft', -16);
    if (sc.type === 'app') {
      for (const a of sc.actions || []) if (a.kind === 'click') sfx(a.t, 'click', -10);
      for (const sh of sc.shots || []) if (sh.type === 'type') for (let x = sh.typeFrom; x < sh.typeTo - 0.3; x += 2.0) sfx(x, 'typing', -13);
    }
    if (sc.type === 'numbers') (sc.items || []).forEach((it, k) => sfx(it.at, k === 0 ? 'chime' : 'tick', k === 0 ? -14 : -12));
    if (sc.type === 'wall') (sc.wall || []).forEach((cd) => sfx(cd.at, 'tick', -13));
    if (sc.type === 'tiles') (sc.tiles || []).forEach((x) => sfx(x.at, 'whoosh-soft', -14));
    if (sc.type === 'end') sfx(sc.from + 0.05, 'impact-soft', -12);
  }
  for (const [tt, file, g, o] of resolve(spec.sfx || [], spec.beats[0].id)) sfx(tt, file, g, o || {});
  // spec.pulses: a sound repeated between two cues (the clock's tick, the ostinato): { from, to, every, files, gainDb,
  // rampDb (added linearly by the end), skip: [[from, to], ...] (cue ranges left silent) }.
  for (const p of spec.pulses || []) {
    const first = spec.beats[0].id;
    const from = resolve(p.from, first); const to = resolve(p.to, first);
    const skips = (p.skip || []).map(([a, z]) => [resolve(a, first), resolve(z, first)]);
    let k = 0;
    // align: the steps fall on this cue's grid (cue + j * every), so a clock ticks with the countdown on screen.
    const al = p.align !== undefined ? resolve(p.align, first) : from;
    const x0 = al + Math.ceil((from - al - 1e-6) / p.every) * p.every;
    for (let x = x0; x < to - 1e-6; x += p.every) {
      const quiet = skips.some(([a, z]) => x >= a - 1e-6 && x < z - 1e-6);
      if (!quiet) sfx(x, p.files[k % p.files.length], r2(p.gainDb + (p.rampDb || 0) * ((x - from) / Math.max(0.001, to - from))));
      k += 1;
    }
  }
  tl.sfx.sort((a, b2) => a.t - b2.t);

  // 6. Captions: every line, in its written form (the `vo` text, not the spoken `say` text).
  const maxW = fmt === 'wide' ? 9 : fmt === 'portrait' ? 6 : 4;
  for (const bt of spec.beats) if (bt.captions !== false) tl.captions.push(...captionsFor(clips[bt.id], maxW));
  tl.captions.sort((a, b2) => a.from - b2.from);
  for (let i = 0; i + 1 < tl.captions.length; i += 1) if (tl.captions[i].to > tl.captions[i + 1].from) tl.captions[i].to = tl.captions[i + 1].from;

  if (DRY) { console.log(`DRY ${id}: ~${D} s, ${tl.scenes.length} scenes, ${tl.vo.length} lines`); return; }
  if (PREVIEW) { tl.vo = []; tl.sfx = []; tl.music.segments = []; }
  fs.mkdirSync(path.join(PUB, 'films'), { recursive: true });
  fs.writeFileSync(path.join(PUB, 'films', `${id}.json`), JSON.stringify(tl, null, 1));
  // the list of built films that src/Root.tsx registers as compositions
  const ids = fs.readdirSync(path.join(PUB, 'films')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
  fs.writeFileSync(path.join(ROOT, 'src', 'films.json'), JSON.stringify(ids));
  // Subtitle files (sentence-level, for platforms that take a sidecar) and the narration script.
  fs.mkdirSync(OUT, { recursive: true });
  const subs = []; for (const v of tl.vo) subs.push(...captionsFor(v, 12));
  fs.writeFileSync(path.join(OUT, `${id}.srt`), subs.map((cp, i) => `${i + 1}\n${srtTime(cp.from)} --> ${srtTime(cp.to)}\n${cp.text}\n`).join('\n'));
  fs.writeFileSync(path.join(OUT, `${id}.vtt`), `WEBVTT\n\n${subs.map((cp) => `${srtTime(cp.from).replace(',', '.')} --> ${srtTime(cp.to).replace(',', '.')}\n${cp.text}\n`).join('\n')}`);
  fs.writeFileSync(path.join(OUT, `${id}-narration.txt`), `${spec.title}\n\n${tl.vo.map((v) => `[${v.from.toFixed(1)} s] ${v.text}`).join('\n')}\n`);
  console.log(`${id}: ${D} s, ${tl.scenes.length} scenes, ${tl.vo.length} lines, ${tl.sfx.length} sounds, ${tl.captions.length} captions; music ${tl.music.segments.map((x) => `${x.src}s@${x.at}s+${x.dur}s`).join(' | ')}`);
  for (const sc of tl.scenes) console.log(`  ${sc.from.toFixed(2).padStart(6)}-${sc.to.toFixed(2).padStart(6)} ${sc.type}`);
})().catch((e2) => { console.log('error:', e2.message); process.exit(1); });
