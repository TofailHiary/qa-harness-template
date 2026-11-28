/* Cinematic keynote kit: the engine.
   Reads the talk's script (motion.md format: one block per build step with layout, duration, voiceover,
   transition and a Markdown headline), sizes the stage, runs the frame loop, and moves between scenes.
   The signature move is the nested zoom: the outgoing scene's 3D sets and words scale up through one
   focus point while the next scene grows out of it (or the reverse, to zoom out).
   Colours are never written here: they come from the CSS variables in theme.css (QX.pal). */
(() => {
  'use strict';
  const QX = (window.QX = window.QX || {});
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const E = {
    lin: (t) => t,
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: (t) => 1 - Math.pow(1 - t, 3),
    in: (t) => t * t * t,
    outQuart: (t) => 1 - Math.pow(1 - t, 4),
    inOutQuart: (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
    inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
    outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    inExpo: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
    inOutExpo: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
  };
  const now = () => performance.now() / 1000;
  QX.util = { $, $$, clamp, lerp, smooth, E, now };
  // the brand, read once from theme.css, so the page, the 2D effects and the 3D world agree
  const cssVar = (n, d) => (getComputedStyle(document.documentElement).getPropertyValue(n) || '').trim() || d;
  const PAL = (QX.pal = {
    ink: cssVar('--ink', '#111111'), white: cssVar('--white', '#FFFFFF'), paper: cssVar('--paper', '#F3F3F1'),
    accent: cssVar('--accent', '#FFE94A'), accentPress: cssVar('--accent-press', '#F2D600'),
    g: ['#2A2A27', '#3D3D38', '#55554F', '#72726A', '#A3A39B', '#D6D6CF'].map((d, i) => cssVar('--g' + (i + 1), d)), // grey ramp, dark to light
    bad: cssVar('--bad', '#DC2626'), good: cssVar('--good', '#047857'),
    floor: cssVar('--floor', '#1D1D1B'), floorLine: cssVar('--floor-line', '#34342F'),
    fontDisplay: cssVar('--font-display', 'Archivo').replace(/['"]/g, ''),
  });
  QX.RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  QX.film = !!window.KEYNOTE_FILM; // true while render-film.mjs is rendering this page to a video
  QX.scenes = QX.scenes || [];

  // ---------- tweens on plain objects (camera, set state, field alpha)
  const tws = [];
  QX.tw = (o, to, { dur = 1, ease = 'inOut', delay = 0, onDone } = {}) => {
    const t0 = now() + delay, fn = typeof ease === 'function' ? ease : E[ease] || E.inOut, keys = Object.keys(to);
    for (let i = tws.length - 1; i >= 0; i--) if (tws[i].o === o && keys.includes(tws[i].k)) tws.splice(i, 1);
    keys.forEach((k, n) => tws.push({ o, k, a: null, b: to[k], t0, dur, fn, onDone: n === keys.length - 1 ? onDone : null }));
  };
  QX.twKill = (o) => { for (let i = tws.length - 1; i >= 0; i--) if (tws[i].o === o) tws.splice(i, 1); };
  function runTw(t) {
    for (let i = tws.length - 1; i >= 0; i--) {
      const w = tws[i];
      if (t < w.t0) continue;
      if (w.a === null) w.a = w.o[w.k];
      const p = w.dur > 0 ? clamp((t - w.t0) / w.dur, 0, 1) : 1;
      w.o[w.k] = w.a + (w.b - w.a) * w.fn(p);
      if (p >= 1) { tws.splice(tws.indexOf(w), 1); if (w.onDone) try { w.onDone(); } catch (e) { console.error(e); } }
    }
  }

  // ---------- stage
  const S = (QX.S = { W: 0, H: 0, dpr: 1, u: 1, sw: 1920, sh: 1080, ox: 0, oy: 0, VW: 1920, VH: 1080 });
  let stage, inkc, fxc, topc, ink, fx, top, bg;
  function layout() {
    const W = Math.max(1, innerWidth), H = Math.max(1, innerHeight), dpr = Math.min(devicePixelRatio || 1, 2), asp = W / H;
    let sw, sh;
    if (asp >= 1) { sh = 1080; sw = Math.min(1920, Math.max(1080, 1080 * asp)); }
    else { sw = 1080; sh = Math.min(1920, 1080 / asp); }
    const u = Math.min(W / sw, H / sh);
    Object.assign(S, { W, H, dpr, sw, sh, u, ox: (W - sw * u) / 2, oy: (H - sh * u) / 2, VW: W / u, VH: H / u });
    const r = document.documentElement;
    r.style.setProperty('--u', u + 'px');
    r.style.setProperty('--sw', sw);
    r.style.setProperty('--sh', sh);
    r.style.setProperty('--ox', S.ox + 'px');
    r.style.setProperty('--oy', S.oy + 'px');
    r.classList.toggle('st-narrow', sw < 1300);
    r.classList.toggle('st-portrait', asp < 1);
    stage.style.left = S.ox + 'px';
    stage.style.top = S.oy + 'px';
    stage.style.width = sw * u + 'px';
    stage.style.height = sh * u + 'px';
    for (const c of [inkc, fxc, topc]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    if (QX.world) QX.world.resize();
    if (QX.field) { QX.field.setEnv({ SW: sw, SH: sh, VW: S.VW, VH: S.VH }); QX.field.refit(); }
    for (const sc of QX.scenes) if (sc.layout) try { sc.layout(); } catch (e) { console.error(e); }
  }
  // a DOM element's box in centred stage units (y down)
  QX.box = (el) => {
    const b = el.getBoundingClientRect();
    const x = (b.left - S.ox) / S.u - S.sw / 2, y = (b.top - S.oy) / S.u - S.sh / 2, w = b.width / S.u, h = b.height / S.u;
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, r: x + w, b: y + h };
  };
  // a DOM element's box in clip space, padded in stage units: the field's text mask
  QX.ndcBox = (el, pad = 0) => {
    const b = el.getBoundingClientRect(), p = pad * S.u;
    return [((b.left - p) / S.W) * 2 - 1, 1 - ((b.bottom + p) / S.H) * 2, ((b.right + p) / S.W) * 2 - 1, 1 - ((b.top - p) / S.H) * 2];
  };
  QX.ndcUnion = (els, pad = 0) => {
    const bs = els.map((e) => e.getBoundingClientRect()), p = pad * S.u;
    const l = Math.min(...bs.map((b) => b.left)) - p, r = Math.max(...bs.map((b) => b.right)) + p, t = Math.min(...bs.map((b) => b.top)) - p, b = Math.max(...bs.map((x) => x.bottom)) + p;
    return [(l / S.W) * 2 - 1, 1 - (b / S.H) * 2, (r / S.W) * 2 - 1, 1 - (t / S.H) * 2];
  };
  // place an absolutely positioned element inside a slide, in centred stage units
  QX.place = (el, x, y, w, h) => {
    el.style.left = `calc(var(--u) * ${x + S.sw / 2})`;
    el.style.top = `calc(var(--u) * ${y + S.sh / 2})`;
    if (w !== undefined) el.style.width = `calc(var(--u) * ${w})`;
    if (h !== undefined) el.style.height = `calc(var(--u) * ${h})`;
  };

  // ---------- helpers for scenes
  function splitWords(el) {
    const out = [];
    let i = 0;
    const wrap = (node) => {
      const w = document.createElement('span'); w.className = 'w';
      const wi = document.createElement('span'); wi.className = 'wi';
      w.appendChild(wi); wi.appendChild(node);
      w.style.setProperty('--i', i++);
      return w;
    };
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === 3) {
        n.textContent.split(/(\s+)/).forEach((p, k) => {
          if (!p) return;
          if (/^\s+$/.test(p)) { out.push(document.createTextNode(' ')); return; }
          // punctuation right after an element (a highlighted phrase) belongs to it: keep them on one line
          const last = out[out.length - 1];
          if (k === 0 && last && last.nodeType === 1 && last.className === 'w' && /^[.,;:!?)\u2019\u201D]+$/.test(p)) { last.firstChild.appendChild(document.createTextNode(p)); return; }
          out.push(wrap(document.createTextNode(p)));
        });
      } else if (n.nodeType === 1) {
        if (n.tagName === 'BR') { out.push(n); continue; }
        out.push(wrap(n));
      }
    }
    el.textContent = '';
    for (const n of out) el.appendChild(n);
  }
  QX.cap = (host, cls = '') => {
    const c = document.createElement('i');
    c.className = 'cap ' + cls;
    c.innerHTML = '<b></b><b></b><b></b><b></b>';
    host.appendChild(c);
    return c;
  };
  QX.capTo = (cap, target, pad = 10) => {
    const host = cap.offsetParent || cap.parentElement;
    const hb = host.getBoundingClientRect(), tb = target.getBoundingClientRect(), p = pad * S.u;
    cap.style.left = tb.left - hb.left - p + 'px';
    cap.style.top = tb.top - hb.top - p + 'px';
    cap.style.width = tb.width + 2 * p + 'px';
    cap.style.height = tb.height + 2 * p + 'px';
  };
  let timers = [];
  QX.later = (ms, fn) => { const id = setTimeout(() => { timers = timers.filter((t) => t !== id); try { fn(); } catch (e) { console.error(e); } }, ms); timers.push(id); return id; };
  const clearTimers = () => { for (const t of timers) clearTimeout(t); timers = []; };
  const counts = new Set();
  QX.count = (el, to, { from = 0, dur = 1.6, fmt = (v) => Math.round(v).toLocaleString('en-US') } = {}) => {
    const tw = { el, from, to, dur, fmt, t0: now() };
    counts.add(tw);
    el.textContent = fmt(from);
    return tw;
  };
  QX.finishCounts = () => { for (const tw of counts) tw.el.textContent = tw.fmt(tw.to); counts.clear(); };
  function runCounts(t) {
    for (const tw of counts) {
      const k = clamp((t - tw.t0) / tw.dur, 0, 1), s = tw.fmt(lerp(tw.from, tw.to, E.out(k)));
      if (s !== tw.lastS) { tw.el.textContent = s; tw.lastS = s; }
      if (k >= 1) counts.delete(tw);
    }
  }
  const typers = new Set();
  QX.type = (el, text, { cps = 60, sound = true, onDone } = {}) => {
    const job = { el, text, i: 0, t0: now(), cps, done: false, onDone, sound };
    job.skip = () => { if (job.done) return; job.i = text.length; el.textContent = text; job.done = true; typers.delete(job); if (onDone) onDone(); };
    typers.add(job);
    el.textContent = '';
    return job;
  };
  function runTypers(t) {
    for (const j of typers) {
      if (j.done) { typers.delete(j); continue; }
      const n = Math.min(j.text.length, Math.floor((t - j.t0) * j.cps));
      if (n > j.i) {
        j.el.textContent = j.text.slice(0, n);
        j.i = n;
        if (j.sound && QX.audio && n % 2 === 0) try { QX.audio.sfx('type'); } catch (e) { /* the words still type */ }
      }
      if (n >= j.text.length) { j.done = true; typers.delete(j); if (j.onDone) try { j.onDone(); } catch (e) { console.error(e); } }
    }
  }
  QX.stopTypers = () => typers.clear();

  // ---------- the script: motion.md format
  // "---" separates blocks. After the global header, blocks come in pairs: a slide's settings
  // (layout, title, background, duration, transition, voiceover), then its Markdown body.
  function parseScript(text) {
    const chunks = [[]];
    for (const ln of text.replace(/\r/g, '').split('\n')) { if (ln.trim() === '---') chunks.push([]); else chunks[chunks.length - 1].push(ln); }
    const fm = (arr) => {
      const o = {};
      for (const ln of arr || []) { const m = /^([A-Za-z_]+):\s*(.*)$/.exec(ln); if (m) o[m[1]] = m[2].trim().replace(/^"(.*)"$/, '$1'); }
      return o;
    };
    const global = fm(chunks[1]), slides = [];
    for (let i = 2; i < chunks.length; i += 2) {
      const f = fm(chunks[i]);
      if (!f.layout) continue;
      const body = (chunks[i + 1] || []).join('\n');
      slides.push({ ...f, heads: body.split('\n').filter((l) => /^#\s+/.test(l)).map((l) => l.replace(/^#\s+/, '').trim()) });
    }
    return { global, slides };
  }
  const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function applyScript() {
    const src = $('#talk');
    if (!src) return;
    const { global, slides } = parseScript(src.textContent);
    QX.script = { global, slides };
    const groups = [];
    for (const s of slides) {
      const g = groups[groups.length - 1];
      if (g && g.id === s.layout) g.steps.push(s); else groups.push({ id: s.layout, steps: [s] });
    }
    const byId = Object.fromEntries(QX.scenes.map((s) => [s.id, s])), ordered = [];
    for (const g of groups) {
      const sc = byId[g.id];
      if (!sc) { console.warn('script names a scene the deck does not have:', g.id); continue; }
      sc.steps = g.steps.length;
      sc.auto = g.steps.map((s) => parseFloat(s.duration) || 5);
      sc.notes = g.steps.map((s) => s.voiceover || '');
      sc.narration = g.steps.map((s) => s.narration || ''); // the spoken line of a film; not shown in the live deck
      sc.transIn = g.steps[0].transition || global.transition || 'zoom-in';
      sc.bg = g.steps[0].background === 'white' ? PAL.white : PAL.ink;
      sc.title = g.steps[0].title || g.steps[0].heads[0] || g.id;
      sc.heads = g.steps.flatMap((s) => s.heads);
      ordered.push(sc);
    }
    if (ordered.length) QX.scenes = ordered;
  }
  function fillHeads(sc) {
    const els = $$('[data-h]', sc.el);
    (sc.heads || []).forEach((h, i) => { if (els[i]) els[i].innerHTML = escHtml(h).replace(/==(.+?)==/g, '<span class="hl">$1</span>'); });
  }

  // ---------- deck state
  const D = (QX.deck = { i: -1, step: 0, auto: false, started: false, trans: null, stepT: 0, sceneT: 0, autoAt: Infinity });
  const cur = () => QX.scenes[D.i];
  const setBg = (col) => { bg.style.background = col; };
  const cueFor = (sc, step) => { const c = sc.cue; if (!c) return null; if (typeof c === 'function') return c(step); if (Array.isArray(c)) return c[Math.min(step, c.length - 1)]; return c; };
  const autoDur = (sc, step) => (Array.isArray(sc.auto) ? sc.auto[Math.min(step, sc.auto.length - 1)] : sc.auto || 6);
  // milliseconds until the running transition lands (0 when none)
  QX.land = () => (D.trans ? Math.max(0, (D.trans.t0 + D.trans.dur - now()) * 1000) : 0);

  function setStep(n, entering) {
    const sc = cur();
    if (!sc) return;
    const prev = entering ? -1 : D.step;
    D.step = clamp(n, 0, (sc.steps || 1) - 1);
    D.stepT = now();
    for (const el of $$('[data-b]', sc.el)) el.classList.toggle('on', D.step >= +el.dataset.b);
    for (const el of $$('[data-x]', sc.el)) el.classList.toggle('off', D.step >= +el.dataset.x);
    sc.el.dataset.step = D.step;
    try { sc.step && sc.step(D.step, prev); } catch (e) { console.error(e); }
    const c = cueFor(sc, D.step);
    if (c && QX.audio) try { QX.audio.cue(c); } catch (e) { console.error('cue', e); }
    D.autoAt = now() + autoDur(sc, D.step) + QX.land() / 1000;
    updateHud();
    updateNotes();
  }
  function enter(sc, step, dir) {
    const T = D.trans, Wd = QX.world, F = QX.field;
    D.i = QX.scenes.indexOf(sc);
    D.sceneT = now();
    sc.el.classList.add('active');
    sc.el.removeAttribute('aria-hidden');
    setBg(sc.bg || PAL.ink);
    document.body.classList.toggle('cine', !!sc.cine);
    if (F) { F.mask = null; F.scan = null; QX.tw(F, { alpha: sc.fieldAlpha ?? 1 }, { dur: 0.6 }); }
    if (Wd && Wd.ok) {
      const keep = T && T.tr.keepFrom && T.from && T.from !== sc ? T.from.sets || [] : [];
      Wd.show([...(sc.sets || []), ...keep]);
      if (!sc.keepCam) Wd.camFn(null);
      QX.tw(Wd.cam, { drift: sc.drift ?? 1 }, { dur: 0.8 });
      QX.tw(Wd.cam, { vertigo: 1, roll: 0 }, { dur: 1 });
      if (Wd.lightSpan) Wd.lightSpan(sc.span || 1700);
      if (Wd.glowState) QX.tw(Wd.glowState, { points: sc.glowPoints ?? Wd.glowState.basePoints }, { dur: 0.8 });
      const arrive = T && T.from ? Math.max(0.6, T.dur * 0.9) : 0;
      const sh = sc.shift ? sc.shift(step) : [0, 0];
      Wd.shiftTo(sh[0], sh[1], arrive);
      // scenes that do not direct the camera themselves get the flat-on home view
      if (!sc.ownCam && !sc.keepCam) Wd.home(arrive);
    }
    try { sc.enter && sc.enter(dir, step); } catch (e) { console.error(e); }
    setStep(step, true);
    try { history.replaceState(null, '', '#' + sc.id); } catch (e) { /* sandboxed */ }
    const sr = $('#sr');
    if (sr) sr.textContent = `Slide ${D.i + 1} of ${QX.scenes.length}: ${sc.title}`;
  }
  function resetDom(sc) {
    for (const el of $$('[data-b],[data-x]', sc.el)) el.classList.remove('on', 'off');
    sc.el.classList.remove('active', 'leaving');
    for (const p of ['transform', 'opacity', 'transformOrigin']) sc.el.style[p] = '';
    sc.el.style.removeProperty('--d');
    sc.el.setAttribute('aria-hidden', 'true');
  }
  function leave(sc, keep) {
    clearTimers();
    QX.stopTypers();
    QX.finishCounts();
    try { sc.leave && sc.leave(); } catch (e) { console.error(e); }
    if (keep) { sc.el.classList.remove('active'); sc.el.classList.add('leaving'); }
    else resetDom(sc);
  }

  // ---------- effects (named as in motion.md: flash, glitch, zoom)
  const fxs = { flash: 0, flashCol: PAL.white, glitchUntil: 0, dirty: false };
  QX.fx = {
    flash(a = 0.7, col = PAL.white) { if (!QX.RM) { fxs.flash = a; fxs.flashCol = col; } },
    glitch(ms = 260) { if (!QX.RM) fxs.glitchUntil = now() + ms / 1000; },
    punch(el) { if (!el) return; el.classList.remove('punch'); void el.offsetWidth; el.classList.add('punch'); },
  };
  function drawFx(c, t, dt) {
    const g = t < fxs.glitchUntil;
    if (fxs.flash > 0.01) { c.globalAlpha = Math.min(1, fxs.flash); c.fillStyle = fxs.flashCol; c.fillRect(0, 0, S.W, S.H); c.globalAlpha = 1; fxs.flash *= Math.exp(-dt * 11); }
    if (g) {
      for (let i = 0; i < 9; i++) {
        const y = Math.random() * S.H, h = (4 + Math.random() * 46) * S.u, w = (0.2 + Math.random() * 0.8) * S.W;
        c.fillStyle = i % 3 === 0 ? PAL.white : PAL.ink;
        c.fillRect(Math.random() * (S.W - w), y, w, h);
      }
      stage.style.transform = `translate(${(Math.random() - 0.5) * 18 * S.u}px, ${(Math.random() - 0.5) * 5 * S.u}px)`;
      fxs.wasGlitch = true;
    } else if (fxs.wasGlitch) { stage.style.transform = ''; fxs.wasGlitch = false; }
  }

  // ---------- transitions
  const tri = (p) => (p < 0.5 ? E.inOut(p * 2) : E.inOut((1 - p) * 2));
  function cover(c, a, col = PAL.ink) {
    if (a <= 0) return;
    c.globalAlpha = Math.min(1, a);
    c.fillStyle = col;
    c.fillRect(0, 0, S.W, S.H);
    c.globalAlpha = 1;
  }
  function brackets(c, x, y, w, h, arm, th, a, col = PAL.white) {
    if (a <= 0.01) return;
    c.globalAlpha = Math.min(1, a); c.fillStyle = col;
    arm = Math.min(arm, w / 2, h / 2);
    c.fillRect(x, y, arm, th); c.fillRect(x, y, th, arm); c.fillRect(x + w - arm, y, arm, th); c.fillRect(x + w - th, y, th, arm);
    c.fillRect(x, y + h - th, arm, th); c.fillRect(x, y + h - arm, th, arm); c.fillRect(x + w - arm, y + h - th, arm, th); c.fillRect(x + w - th, y + h - arm, th, arm);
    c.globalAlpha = 1;
  }
  function speedLines(c, ox, oy, p, dir) {
    const k = Math.pow(Math.sin(Math.PI * p), 1.5);
    if (k < 0.04) return;
    const maxR = Math.hypot(S.W, S.H) * 0.6;
    c.save();
    c.translate(ox, oy);
    for (let i = 0; i < 46; i++) {
      const ph = (i * 0.137 + (dir > 0 ? p : 1 - p) * 1.9) % 1, r0 = (0.1 + ph * 0.95) * maxR;
      const len = (50 + (i % 5) * 46) * S.u * k * (0.3 + ph), th = (1.5 + (i % 3)) * S.u;
      c.rotate(2.39996);
      c.globalAlpha = k * (0.25 + 0.6 * ph);
      c.fillStyle = i % 4 === 0 ? PAL.g[5] : PAL.g[2];
      c.fillRect(r0, -th / 2, len, th);
    }
    c.restore();
    c.globalAlpha = 1;
  }
  const jag = (i, k) => Math.sin(i * 12.9898 + k * 78.233) * 0.5 + Math.sin(i * 3.7 + k) * 0.5;
  const setsOf = (sc) => (sc && sc.sets) || [];

  // zoom in (dir 1): the old scene grows past the camera, the new one grows out of the focus point.
  // zoom out (dir -1): the old scene shrinks into the anchor point of the new one.
  function zoom(dir) {
    return {
      dur: 1.75, swap: 0, keepFrom: true,
      sound(T) {
        const A = QX.audio;
        if (dir > 0) { A.sfx('whoosh', { dur: 1.5, from: 240, to: 3600, back: 1400, gain: 0.5 }); A.sfx('reverse', { gain: 0.5, rate: 2.3 }); }
        else A.sfx('whoosh', { dur: 1.5, from: 3200, to: 500, back: 180, gain: 0.5 });
        // on the audio clock, not a scene timer: scene timers are cleared when the old scene leaves
        A.sfx('boom', { gain: 0.42, when: A.now() + T.dur - 0.18 });
      },
      start(T) {
        const F = QX.field;
        T.Z = 46;
        T.to.el.style.opacity = '0';
        T.to.el.classList.add('arriving');
        T.to.el.style.setProperty('--d', Math.round(T.dur * 640) + 'ms');
        const a = setsOf(T.from), b = setsOf(T.to);
        T.setsA = a.filter((n) => !b.includes(n));
        T.setsB = b.filter((n) => !a.includes(n));
        if (T.from.fieldLock) { T.setsA.push('field'); if (F) F.hold = true; }
        else if (T.to.fieldLock) T.setsB.push('field');
      },
      focusOf(T) {
        // a scene may give a world point {w: [x, y, z]} or a stage point [x, y] (units from the stage's top left)
        const Wd = QX.world, sc = dir > 0 ? T.from : T.to, f = dir > 0 ? sc.focus && sc.focus() : sc.anchor && sc.anchor();
        if (f && f.w) return f.w;
        const sx = f ? f[0] : S.sw / 2, sy = f ? f[1] : S.sh / 2;
        // zooming out, the point belongs to the scene we are arriving in, whose words sit in the stage plane
        // under the home camera; zooming in, it is where the current camera sees that pixel
        if (dir < 0) return [sx - S.sw / 2, -(sy - S.sh / 2), 0];
        if (Wd && Wd.ok) return Wd.unprojectZ0(S.ox + sx * S.u, S.oy + sy * S.u);
        T.px = [S.ox + sx * S.u, S.oy + sy * S.u];
        return [0, 0, 0];
      },
      draw(T, p, c) {
        const Wd = QX.world, F = QX.field, tr = T.tr;
        if (!T.Fw) T.Fw = tr.focusOf(T);
        const z = E.inOutQuart(p), sA = Math.pow(T.Z, dir * z), sB = Math.pow(T.Z, dir * (z - 1));
        let o;
        if (Wd && Wd.ok) {
          Wd.xf(T.setsA, sA, T.Fw, 1 - smooth(0.28, 0.72, z));
          Wd.xf(T.setsB, sB, T.Fw, smooth(0.26, 0.72, z));
          const q = Wd.project(T.Fw[0], T.Fw[1], T.Fw[2]);
          o = [q.x, q.y];
        } else o = T.px || [S.W / 2, S.H / 2];
        if (F) { F.travel += dir * 5600 * Math.pow(Math.sin(Math.PI * p), 2) * (T.dtLast || 0.016); F.clear = 1 - Math.sin(Math.PI * p); }
        const org = `${(o[0] - S.ox).toFixed(1)}px ${(o[1] - S.oy).toFixed(1)}px`;
        const ea = T.from.el, eb = T.to.el;
        ea.style.transformOrigin = org; eb.style.transformOrigin = org;
        ea.style.transform = `scale(${clamp(sA, 0.02, 20).toFixed(4)})`;
        ea.style.opacity = String(1 - (dir > 0 ? smooth(0.2, 0.6, z) : smooth(0.12, 0.55, z)));
        eb.style.transform = `scale(${clamp(sB, 0.02, 20).toFixed(4)})`;
        eb.style.opacity = String(smooth(0.58, 0.96, z));
        speedLines(c, o[0], o[1], p, dir);
        // the capture frame closes on the focus (zoom in) or opens from it (zoom out)
        const th = Math.max(3, 7 * S.u), sm = 150 * S.u, k = dir > 0 ? E.inOut(clamp(p / 0.45, 0, 1)) : 1 - E.inOut(clamp((p - 0.3) / 0.6, 0, 1));
        const hw = lerp(S.W * 0.52, sm / 2, k), hh = lerp(S.H * 0.52, sm / 2, k), cx = lerp(S.W / 2, o[0], k), cy = lerp(S.H / 2, o[1], k);
        const al = dir > 0 ? smooth(0, 0.12, p) * (1 - smooth(0.46, 0.6, p)) : smooth(0.3, 0.4, p) * (1 - smooth(0.82, 0.95, p));
        brackets(c, cx - hw, cy - hh, hw * 2, hh * 2, Math.max(16, Math.min(hw, hh) * 0.36), th, al);
        if (p > 0.9 && !T.kicked && Wd) { T.kicked = true; Wd.kick(0.55); }
      },
      end(T) {
        const Wd = QX.world, F = QX.field;
        for (const el of [T.from.el, T.to.el]) for (const pr of ['transform', 'opacity', 'transformOrigin']) el.style[pr] = '';
        T.to.el.classList.remove('arriving');
        if (Wd && Wd.ok) { Wd.unxf(T.setsA); Wd.unxf(T.setsB); }
        if (F) F.clear = 1;
        if (F && T.from.fieldLock) {
          F.xfAlpha = 1; F.alpha = 0;
          F.release(true);
          QX.tw(F, { alpha: T.to.fieldAlpha ?? 1 }, { dur: 0.9 });
        }
      },
    };
  }

  const TR = {
    back: { dur: 0.5, swap: 0.5, draw(T, p, c) { cover(c, tri(p), T.to.bg || PAL.ink); } },
    fade: { dur: 1.1, swap: 0.5, draw(T, p, c) { cover(c, tri(p), PAL.ink); } },
    cut: { dur: 0, swap: 0 },
    flash: { dur: 0.34, swap: 0, sound() { QX.audio.sfx('snap', { gain: 0.9 }); }, draw(T, p, c) { cover(c, (1 - p) * (1 - p) * 0.9, PAL.white); } },
    'zoom-in': zoom(1),
    'zoom-out': zoom(-1),
    // one continuous shot: the sets carry over, only the words change
    glide: {
      dur: 1.0, swap: 0, keepFrom: true,
      sound() { QX.audio.sfx('whoosh', { dur: 0.8, from: 400, to: 1800, back: 700, gain: 0.25 }); },
      start(T) { T.to.el.style.opacity = '0'; T.to.el.style.setProperty('--d', '520ms'); },
      draw(T, p) {
        const a = E.in(clamp(p / 0.45, 0, 1)), b = E.out(clamp((p - 0.4) / 0.6, 0, 1));
        T.from.el.style.opacity = String(1 - a);
        T.from.el.style.transform = `translateY(${-a * 46 * S.u}px)`;
        T.to.el.style.opacity = String(b);
        T.to.el.style.transform = `translateY(${(1 - b) * 46 * S.u}px)`;
      },
      end(T) { for (const el of [T.from.el, T.to.el]) for (const pr of ['transform', 'opacity']) el.style[pr] = ''; },
    },
    slam: {
      dur: 0.75, swap: 0,
      sound() { QX.audio.sfx('slam'); },
      start() { if (QX.world) QX.world.shake(36); QX.fx.flash(0.35); },
      draw(T, p) {
        const k = E.outExpo(p), sh = (1 - p) * (1 - p) * 14 * S.u;
        stage.style.transform = `translate(${(Math.random() - 0.5) * sh}px, ${(Math.random() - 0.5) * sh}px) scale(${1.16 - 0.16 * k})`;
      },
      end() { stage.style.transform = ''; },
    },
    highlighter: {
      dur: 1.25, swap: 0.5,
      sound() { QX.audio.sfx('marker'); QX.later(560, () => QX.audio.sfx('marker', { gain: 0.6 })); },
      draw(T, p, c) {
        const W = S.W, H = S.H, k = H * 0.24;
        let lead, tail;
        if (p < 0.5) { lead = lerp(-k, W + 2 * k, E.inOut(p / 0.5)); tail = -3 * k; }
        else { lead = W + 3 * k; tail = lerp(-2 * k, W + k, E.inOut((p - 0.5) / 0.5)); }
        c.fillStyle = PAL.accent;
        c.beginPath();
        const n = 16;
        for (let i = 0; i <= n; i++) c.lineTo(tail + k * (i / n) + jag(i, 1) * 7 * S.u, H + 4 - ((H + 8) / n) * i);
        for (let i = 0; i <= n; i++) c.lineTo(lead + k * (1 - i / n) + jag(i, 2) * 12 * S.u, -4 + ((H + 8) / n) * i);
        c.closePath();
        c.fill();
      },
    },
    drop: {
      dur: 1.6, swap: 0.22, keepFrom: true,
      sound() { QX.audio.sfx('drop'); },
      draw(T, p) {
        const q = E.in(clamp(p / 0.85, 0, 1));
        const sh = T.from.el.querySelector('.sheet') || T.from.el;
        sh.style.transformOrigin = '18% 0%';
        sh.style.transform = `translateY(${q * 125}vh) rotate(${q * 11}deg)`;
      },
      end(T) { const sh = T.from.el.querySelector('.sheet'); if (sh) { sh.style.transform = ''; sh.style.transformOrigin = ''; } },
    },
    bands: {
      dur: 1.2, swap: 0.5,
      sound() { QX.audio.sfx('glitch'); },
      draw(T, p, c) {
        const n = 12, h = S.H / n;
        c.fillStyle = T.to.bg || PAL.white;
        for (let i = 0; i < n; i++) {
          const d = ((i % 2 ? i : n - i) / n) * 0.35;
          const w = (p < 0.5 ? E.inOut(clamp((p / 0.5 - d) / 0.65, 0, 1)) : 1 - E.inOut(clamp(((p - 0.5) / 0.5 - d) / 0.65, 0, 1))) * S.W;
          if (w <= 0) continue;
          c.fillRect((p < 0.5) === (i % 2 === 0) ? 0 : S.W - w, i * h - 0.5, w, h + 1);
        }
      },
    },
  };

  function runTrans(type, from, to, dir, step) {
    if (D.trans) finishTrans();
    let tr = TR[type] || TR.fade;
    if (QX.RM && type !== 'cut') tr = TR.back;
    if (!from) tr = TR.cut;
    const T = { tr, type, from, to, dir, step, t0: now(), dur: tr.dur, swapAt: tr.swap ?? 0.5, swapped: false };
    D.trans = T;
    if (tr.start) try { tr.start(T); } catch (e) { console.error(e); }
    if (tr.sound && QX.audio && QX.audio.ok) try { tr.sound(T); } catch (e) { console.error(e); }
    if (!from || T.dur === 0 || T.swapAt === 0) doSwap(T);
    if (T.dur === 0) finishTrans();
  }
  function doSwap(T) {
    if (T.swapped) return;
    T.swapped = true;
    if (T.from) leave(T.from, !!T.tr.keepFrom);
    enter(T.to, T.step, T.dir);
  }
  function finishTrans() {
    const T = D.trans;
    if (!T) return;
    doSwap(T);
    if (T.tr.end) try { T.tr.end(T); } catch (e) { console.error(e); }
    D.trans = null;
    if (T.from && T.tr.keepFrom && T.from !== cur()) resetDom(T.from);
    if (QX.world && QX.world.ok) QX.world.show(setsOf(cur()));
    fx.setTransform(1, 0, 0, 1, 0, 0);
    fx.clearRect(0, 0, fxc.width, fxc.height);
    D.autoAt = Math.max(D.autoAt, now() + 0.5);
  }

  function goTo(i, o = {}) {
    const list = QX.scenes;
    i = clamp(i, 0, list.length - 1);
    if (i === D.i && !o.force) return;
    const from = cur(), to = list[i];
    const dir = o.dir ?? (i > D.i ? 1 : -1);
    const type = o.type ?? (from && dir > 0 && i === D.i + 1 ? to.transIn || 'zoom-in' : 'back');
    runTrans(type, from, to, dir, o.step ?? (dir > 0 ? 0 : (to.steps || 1) - 1));
  }
  function next() {
    if (!D.started) return;
    if (D.trans) { if (D.trans.swapped) finishTrans(); return; }
    const sc = cur();
    if (sc.busy && sc.busy()) { sc.skip && sc.skip(); D.autoAt = now() + 1.2; return; }
    if (D.step < (sc.steps || 1) - 1) setStep(D.step + 1);
    else if (D.i < QX.scenes.length - 1) goTo(D.i + 1, { dir: 1 });
  }
  function prev() {
    if (!D.started) return;
    if (D.trans) { finishTrans(); return; }
    if (D.step > 0) setStep(D.step - 1);
    else if (D.i > 0) goTo(D.i - 1, { dir: -1 });
  }
  QX.next = next; QX.prev = prev; QX.goTo = goTo;

  // ---------- HUD, notes, overview
  function updateHud() {
    const n = QX.scenes.length, sc = cur();
    if (!sc) return;
    $('#hud-bar i').style.width = (((D.i + (D.step + 1) / (sc.steps || 1)) / n) * 100).toFixed(2) + '%';
    $('#hud-n').textContent = `${String(D.i + 1).padStart(2, '0')} / ${n}`;
    $('#hud-auto').hidden = !D.auto;
    $('#hud-mute').hidden = !(QX.audio && QX.audio.muted);
  }
  function updateNotes() {
    const sc = cur();
    if (!sc) return;
    $('#nt-title').textContent = `${D.i + 1}. ${sc.title}`;
    $('#nt-step').textContent = `Step ${D.step + 1} of ${sc.steps || 1}`;
    $('#nt-text').textContent = Array.isArray(sc.notes) ? sc.notes[Math.min(D.step, sc.notes.length - 1)] : sc.notes || '';
    const nx = QX.scenes[D.i + 1];
    $('#nt-next').textContent = nx ? `Next: ${nx.title}` : 'Last slide';
  }
  function toggle(id, on) {
    const el = $(id), v = on ?? el.hidden;
    el.hidden = !v;
    return v;
  }
  function buildOverview() {
    const ul = $('#ov-list');
    ul.innerHTML = '';
    QX.scenes.forEach((sc, i) => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<span>${String(i + 1).padStart(2, '0')}</span>`;
      b.appendChild(document.createTextNode(sc.title));
      b.addEventListener('click', (e) => { e.stopPropagation(); toggle('#overview', false); goTo(i, { type: 'fade', dir: 1, step: 0, force: true }); });
      li.appendChild(b);
      ul.appendChild(li);
    });
  }
  function toggleFS() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => {});
    } catch (e) { /* not allowed here */ }
  }
  const toggleMute = () => { if (QX.audio) QX.audio.setMuted(!QX.audio.muted); updateHud(); };
  const toggleAuto = () => { D.auto = !D.auto; D.autoAt = now() + 1.5; updateHud(); };

  // ---------- start
  function sceneFromHash() {
    const h = (location.hash || '').slice(1);
    if (!h) return 0;
    const byId = QX.scenes.findIndex((s) => s.id === h);
    if (byId >= 0) return byId;
    return /^\d+$/.test(h) ? clamp(+h - 1, 0, QX.scenes.length - 1) : 0;
  }
  function start(auto) {
    if (D.started) return;
    D.started = true;
    D.auto = !!auto;
    try { QX.audio && QX.audio.start(); } catch (e) { /* silent deck */ }
    if (QX.world) QX.world.prebuild([...new Set(QX.scenes.flatMap((s) => s.sets || []))]);
    $('#start').classList.add('gone');
    setTimeout(() => { $('#start').hidden = true; }, 900);
    runTrans('cut', null, QX.scenes[sceneFromHash()], 1, 0);
    updateHud();
  }

  // ---------- loop
  let last = now();
  const errSeen = new Set();
  // each part of a frame is guarded on its own: one failure never freezes the rest
  function guard(name, fn) {
    try { fn(); } catch (e) {
      const k = name + ':' + (e && e.message);
      if (!errSeen.has(k)) { errSeen.add(k); console.error(name, e); }
    }
  }
  function frame() {
    const t = now(), dt = Math.min(0.05, t - last);
    last = t;
    guard('pulse', () => { if (QX.audio && QX.audio.ok && QX.field) QX.field.pulse = QX.audio.pulse(); });
    guard('tweens', () => { runTw(t); runCounts(t); runTypers(t); });
    const T = D.trans;
    if (T || fxs.dirty) { fx.setTransform(1, 0, 0, 1, 0, 0); fx.clearRect(0, 0, fxc.width, fxc.height); fx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); fxs.dirty = false; }
    if (T) guard('transition', () => {
      const p = T.dur > 0 ? clamp((t - T.t0) / T.dur, 0, 1) : 1;
      if (!T.swapped && p >= T.swapAt) doSwap(T);
      T.dtLast = dt;
      if (T.tr.draw) T.tr.draw(T, p, fx);
      if (p >= 1) finishTrans();
    });
    if (fxs.flash > 0.01 || t < fxs.glitchUntil || fxs.wasGlitch) guard('fx', () => { drawFx(fx, t, dt); fxs.dirty = true; });
    const sc = cur(), live = [];
    if (sc) live.push(sc);
    if (T && T.from && T.from !== sc && !T.swapped) live.unshift(T.from);
    for (const s of live) if (s.update) guard('update ' + s.id, () => s.update(t - D.sceneT, dt, t));
    guard('world', () => { if (QX.world) QX.world.render(t, dt); });
    guard('ink', () => {
      ink.setTransform(1, 0, 0, 1, 0, 0);
      ink.clearRect(0, 0, inkc.width, inkc.height);
      ink.setTransform(S.dpr * S.u, 0, 0, S.dpr * S.u, S.dpr * (S.ox + (S.sw * S.u) / 2), S.dpr * (S.oy + (S.sh * S.u) / 2));
      for (const s of live) if (s.draw) { ink.save(); try { s.draw(ink, t - D.sceneT, t); } finally { ink.restore(); } }
    });
    guard('top', () => {
      top.setTransform(1, 0, 0, 1, 0, 0);
      top.clearRect(0, 0, topc.width, topc.height);
      top.setTransform(S.dpr * S.u, 0, 0, S.dpr * S.u, S.dpr * (S.ox + (S.sw * S.u) / 2), S.dpr * (S.oy + (S.sh * S.u) / 2));
      for (const s of live) if (s.drawTop) { top.save(); try { s.drawTop(top, t - D.sceneT, t); } finally { top.restore(); } }
    });
    guard('auto', () => {
      if (D.started && D.auto && !D.trans && sc && t >= D.autoAt) {
        if (sc.busy && sc.busy()) D.autoAt = t + 0.4;
        else next();
      }
    });
    requestAnimationFrame(frame);
  }

  // ---------- boot
  QX.boot = () => {
    stage = $('#stage'); inkc = $('#ink'); fxc = $('#fx'); topc = $('#top'); bg = $('#bg');
    ink = inkc.getContext('2d');
    fx = fxc.getContext('2d');
    top = topc.getContext('2d');
    if (QX.world) QX.world.init($('#gl'));
    document.documentElement.classList.toggle('has3d', !!(QX.world && QX.world.ok));
    guard('script', applyScript);
    for (const sc of QX.scenes) {
      sc.el = $(`section[data-scene="${sc.id}"]`);
      if (!sc.el) { console.warn('missing slide', sc.id); continue; }
      sc.el.setAttribute('aria-hidden', 'true');
      fillHeads(sc);
      for (const el of $$('.sw', sc.el)) splitWords(el);
      if (sc.init) try { sc.init(); } catch (e) { console.error(e); }
    }
    QX.scenes = QX.scenes.filter((s) => s.el);
    layout();
    buildOverview();
    let rz;
    addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(layout, 120); });

    $('#go').addEventListener('click', (e) => { e.stopPropagation(); start(false); });
    $('#film').addEventListener('click', (e) => { e.stopPropagation(); start(true); });
    $('#ov-close').addEventListener('click', (e) => { e.stopPropagation(); toggle('#overview', false); });
    $('#nt-close').addEventListener('click', (e) => { e.stopPropagation(); toggle('#notes', false); });
    for (const [id, fn] of [['#b-prev', prev], ['#b-next', next], ['#b-auto', toggleAuto], ['#b-mute', toggleMute], ['#b-notes', () => toggle('#notes')], ['#b-grid', () => toggle('#overview')], ['#b-fs', toggleFS]])
      $(id).addEventListener('click', (e) => { e.stopPropagation(); fn(); });

    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (!D.started) { if (k === 'Enter' || k === ' ') { e.preventDefault(); start(false); } return; }
      if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(k)) { e.preventDefault(); if (!e.repeat) next(); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); prev(); }
      else if (k === 'Home') goTo(0, { type: 'fade', step: 0 });
      else if (k === 'End') goTo(QX.scenes.length - 1, { type: 'fade', step: 0 });
      else if (k === 'f' || k === 'F') toggleFS();
      else if (k === 'm' || k === 'M') toggleMute();
      else if (k === 'a' || k === 'A') toggleAuto();
      else if (k === 'n' || k === 'N') toggle('#notes');
      else if (k === 'o' || k === 'O') toggle('#overview');
      else if (k === 'b' || k === 'B' || k === '.') toggle('#black');
      else if (k === 'Escape') { toggle('#overview', false); toggle('#notes', false); toggle('#black', false); }
    });
    // click or tap moves on; a swipe goes either way
    let px0 = null, py0 = null;
    const surface = $('#surface');
    surface.addEventListener('pointerdown', (e) => { px0 = e.clientX; py0 = e.clientY; });
    surface.addEventListener('pointerup', (e) => {
      if (px0 === null) return;
      const dx = e.clientX - px0, dy = e.clientY - py0;
      px0 = null;
      if (!D.started) return;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) next(); else prev(); return; }
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) next();
    });
    $('#black').addEventListener('click', () => toggle('#black', false));
    let idle;
    addEventListener('pointermove', () => {
      document.body.classList.remove('idle');
      clearTimeout(idle);
      idle = setTimeout(() => document.body.classList.add('idle'), 2200);
    });
    idle = setTimeout(() => document.body.classList.add('idle'), 2200);
    requestAnimationFrame(frame);
  };
})();
