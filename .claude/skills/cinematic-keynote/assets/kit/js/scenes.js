/* Starter deck: nine scenes, one for each kind of picture the kit can make. Replace the words in the
   script in index.html, keep the scenes your story needs, and write new ones the same way.
   Order, timing, speaker notes, headlines and arrival transitions come from that script. Each scene here
   owns its 3D set, its camera move and its sound cues. The full API is in references/scene-api.md. */
(() => {
  'use strict';
  const QX = window.QX;
  const { $, $$, clamp, now } = QX.util;
  const S = QX.S, W = QX.world, F = QX.field, A = QX.audio;
  const { add, on, narrow, set, land, at, slotOf, dust, lattice, orbit, arrive, MINOR, MAJOR, GROOVE } = QX.h;

  // Every scene that has a floor keeps it at this height, so the ground never jumps between scenes.
  const FLOOR = -330;

  // ---- what the sets are made of. Options are read when a set is first built, so set them here.
  W.opts.words = { wide: ['ONE IDEA', 'PER SCENE'], tall: ['ONE', 'IDEA', 'PER', 'SCENE'] };
  W.opts.bars = { n: 24, now: 16, height: (i, n) => Math.pow(2, (i - (n - 1)) / 2.6) }; // sample curve: doubles every 2.6 bars
  // Glow: boxes in the accent tone and the alarm tone bloom. Leave this line out for no glow. A scene whose
  // field points should shine too (windows, rain) sets glowPoints on itself.
  W.opts.glow = { strength: 0.8, radius: 0.5 };

  // ---------------------------------------------------------------- 1. title: the words stand in the dark
  const CUBE = [0, FLOOR + 32, 600, 64]; // the accent cube: x, y of its centre, z of its front face, edge
  const stand = (m) => FLOOR + m.size[1] / 2 + 8; // y of the middle of the standing words
  // a slow arc around the words; a tall screen stands further back
  const wordsCam = (m) => {
    const cy = m ? stand(m) + 14 : -150, d = narrow() ? 1820 : 1560;
    return [[[-0.2 * d, cy + 30, d], [0, cy, 0]], [[0.18 * d, cy + 6, d * 0.93], [0, cy, 0]]];
  };
  add({
    id: 'title', sets: ['words', 'ground'], ownCam: true, cine: true, span: 1500,
    cue: [{ heart: 0.6, drone: 0.25, fade: 1 }, { ...MINOR, pad: 0.5, drone: 0.35, heart: 0.4 }],
    enter(dir, step) {
      const m = set('words'), L = land();
      F.go('dust', { count: 5000, speed: 0.04, amp: 8 }, { dur: 2.5, stagger: 0.6 });
      if (W.ok) { W.place('ground', 0, FLOOR, 0); W.sets.ground.fade(1); }
      if (m) {
        m.mode(narrow()); m.spin = true; m.yawGoal = null; m.hideCube();
        // the first time, the cubes fly in from all around; after that the words simply stand there
        // In a film the words already stand in frame 0: a feed shows the first frame before anything moves.
        if (!this.seen && !QX.film) { m.hideText(); QX.later(L + 250, () => { m.assemble(0, stand(m), false); A.sfx('ticks', { n: 44, dur: 1.3, gain: 0.5 }); }); }
        else m.assemble(0, stand(m), true);
        this.seen = true;
        if (step >= 1) m.cube(CUBE[0], CUBE[1], CUBE[3], true, CUBE[2]);
      }
      const P = wordsCam(m);
      arrive(P[0], P[1], 16, 'lin');
    },
    layout() {
      const m = set('words');
      if (!on(this) || !m) return;
      m.mode(narrow()); m.assemble(0, stand(m), true);
      const P = wordsCam(m);
      W.camSet(P[1][0], P[1][1]);
    },
    step(n, prev) {
      const m = set('words');
      if (n === 1 && prev === 0) {
        if (m) { m.put(0, CUBE[0], CUBE[1], CUBE[2], 0.01, 0.01, 0.01, 4); m.cube(CUBE[0], CUBE[1], CUBE[3], false, CUBE[2]); }
        A.sfx('ping', { midi: 81, gain: 0.6 });
        if (W.ok) W.kick(0.4);
      }
      if (n === 0 && prev === 1 && m) m.hideCube();
    },
    // zoom-in: the next scene is inside the accent cube
    focus() { return { w: [CUBE[0], CUBE[1], CUBE[2] - CUBE[3] / 2] }; },
  });

  // ---------------------------------------------------------------- 2. stairs: a number as a staircase you climb
  add({
    id: 'stairs', sets: ['bars', 'ground'], ownCam: true, cine: true, span: 2000,
    cue: [
      { ...MINOR, pad: 0.7, padB: 0.25, drone: 0.45, arp: 0.3, rate: 1, inst: 'pluck', bass: 0.45, bassPat: 'x...............' },
      { ...MINOR, pad: 0.75, padB: 0.4, drone: 0.4, arp: 0.65, rate: 4, inst: 'pluck', bass: 0.55, bassPat: 'x.......x.......', kick: 0.55, kickPat: 'x...x...x...x...', hat: 0.35, shep: 0.55 },
    ],
    geo() { return narrow() ? { x0: -S.sw / 2 + 90, x1: S.sw / 2 - 90, base: FLOOR, H: Math.round(S.sh * 0.3) } : { x0: -820, x1: 820, base: FLOOR, H: 450 }; },
    poses() {
      return narrow()
        ? { hero: [[-220, FLOOR + 260, 1560], [0, FLOOR + 150, 0]], out: [[0, 0, 1500], [0, 0, 0]] }
        : { hero: [[-250, FLOOR + 205, 1130], [150, FLOOR + 140, 0]], out: [[0, 0, 1500], [0, 0, 0]] };
    },
    init() {
      // the axis words are DOM text pinned to points in the 3D world
      const bars = () => set('bars');
      for (const s of $$('.tag', this.el)) W.label(this.el, s, () => { const b = bars(); return b ? [b.xOf(+s.dataset.m), b.g.base - 12, 34] : null; }, { ax: s.dataset.m === '0' ? '0%' : +s.dataset.m >= 23 ? '-100%' : '-50%', ay: '0%' });
    },
    enter(dir, step) {
      const b = set('bars'), P = this.poses(), L = land();
      dust(9000);
      if (!b) return;
      b.future = step >= 1; b.hopT = null; b.layout(this.geo());
      W.place('ground', 0, FLOOR, 0);
      if (step > 0) { arrive(P.out, P.out, 0.1); return; }
      // the marker climbs the steps, one note a step, and the camera runs beside it
      let last = 0;
      b.onHop = (i) => {
        const t = now();
        if (t - last < 0.075) return;
        last = t;
        A.note('marimba', A.chordTone(i % 8) + 12 * Math.floor(i / 14), { when: A.now() + 0.01, gain: 0.5, pan: (i / b.n - 0.5) * 1.2 });
      };
      b.hop(L / 1000 + 0.25, 4.6);
      W.camFn(() => { const m = b.markerAt(); return { e: [m[0] - 300, m[1] + 130, 520], c: [m[0] + 170, m[1] + 40, 0] }; }, Math.max(0.3, L / 1000));
      QX.later(L + 250 + 4600, () => { if (!on(this) || QX.deck.step !== 0) return; W.camFn(null); W.fly(P.hero[0], P.hero[1], 2.6, 'inOut'); }); // only if the presenter has not moved on
    },
    leave() { const b = set('bars'); if (b) { b.hopT = null; b.onHop = null; } },
    step(n, prev) {
      if (prev < 0) return;
      const b = set('bars'), P = this.poses();
      if (b) { b.hopT = null; b.to(b.n, { x: b.xOf(b.g.now), y: b.g.base + b.hOf(b.g.now), w: 22, h: 22, d: 22 }); b.setStep(n >= 1, false); }
      if (!W.ok) return;
      W.camFn(null);
      // a dolly zoom: the lens narrows while the camera pulls back, and the wall flattens into a chart
      QX.tw(W.cam, { vertigo: n === 1 ? 0.58 : 1 }, { dur: 3.2, ease: 'inOutQuart' });
      if (n === 0) W.fly(P.hero[0], P.hero[1], 1.8);
      else { W.fly(P.out[0], P.out[1], 3.0, 'inOutQuart'); if (prev === 0) { A.sfx('whoosh', { dur: 1.6, from: 2600, to: 420, back: 200, gain: 0.4 }); A.sfx('boom', { gain: 0.4 }); W.shake(10); } }
    },
    layout() { const b = set('bars'); if (on(this) && b) { b.hopT = null; b.layout(this.geo()); } },
    // zoom-in: the next scene is inside the marker on the "now" bar
    focus() { const b = set('bars'); return b ? { w: [b.xOf(b.g.now), b.g.base + b.hOf(b.g.now) + 11, 0] } : null; },
  });

  // ---------------------------------------------------------------- 3. share: one hundred blocks, one per percent
  add({
    id: 'share', sets: ['grid100', 'ground'], ownCam: true, span: 1400,
    cue: [
      { ...MINOR, pad: 0.6, padB: 0.3, drone: 0.3, arp: 0.6, rate: 4, inst: 'pluck', bass: 0.6, bassPat: 'x.......x.......', kick: 0.6, kickPat: 'x...x...x...x...', hat: 0.35 },
      { ...MINOR, pad: 0.6, padB: 0.35, drone: 0.3, arp: 0.65, rate: 4, inst: 'pluck', bass: 0.6, bassPat: 'x.......x.x.....', kick: 0.6, kickPat: 'x...x...x...x...', hat: 0.45, clap: 0.35 },
      { ...MINOR, pad: 0.7, padB: 0.5, drone: 0.3, arp: 0.7, rate: 4, inst: 'pluck', bass: 0.65, bassPat: 'x.x.....x.x.....', kick: 0.65, kickPat: 'x...x...x...x...', hat: 0.5, hatPat: 'x.x.x.x.x.x.x.x.', clap: 0.4 },
    ],
    vals: [25, 60, 85], whens: ['Year one', 'Year two', 'Year three'],
    // the 3D picture is centred on the empty box in the slide's right half
    shift() { const b = QX.box($('.split-fig', this.el)); return [b.cx - (narrow() ? 0 : 30), b.cy + (narrow() ? 10 : 30)]; },
    init() { this.n = $('.sh-n', this.el); this.d = $('.sh-d', this.el); },
    groups(n) { return [[this.vals[n], 3, 118], [100, 0, 8]]; }, // [count, tone, height]: tall white blocks, then low dark ones
    enter(dir, step) {
      const g = set('grid100');
      dust(8000);
      if (g) {
        W.place('grid100', 0, FLOOR, 0); W.place('ground', 0, FLOOR, 0);
        g.setGroups([[100, 0, 8]], true);
        QX.later(land() + 120, () => g.setGroups(this.groups(step)));
        // the tall blocks press themselves like keys
        g.onKey = () => { if (Math.random() < 0.45) A.sfx('type', { gain: 0.8 }); };
        QX.later(land() + 1100, () => { g.typing = this.vals[step]; });
      }
      if (W.ok) W.camFn(orbit(0.6, 0.17, narrow() ? 1560 : 1280, narrow() ? 940 : 750, [0, FLOOR + 30, 0]), Math.max(0.01, land() / 1000));
    },
    step(n, prev) {
      const from = prev >= 0 ? this.vals[prev] : this.vals[n];
      QX.count(this.n, this.vals[n], { from, dur: 1.1, fmt: (v) => Math.round(v) + '%' });
      this.d.textContent = this.whens[n];
      if (prev < 0) return;
      const g = set('grid100');
      if (g) { g.setGroups(this.groups(n)); g.typing = this.vals[n]; }
      if (n > prev) { A.sfx('lock', { i: n + 2 }); A.sfx('ticks', { n: 20, dur: 0.5, gain: 0.5 }); if (W.ok) W.kick(0.6); QX.fx.punch(this.n); }
    },
    leave() { const g = set('grid100'); if (g) { g.typing = 0; g.onKey = null; } },
    layout() { if (on(this) && W.ok) { const s = this.shift(); W.shiftTo(s[0], s[1], 0); } },
    focus() { return at($('.split-fig', this.el)); },
  });

  // ---------------------------------------------------------------- 4. sea: scale as weather
  add({
    id: 'sea', sets: ['wave'], ownCam: true, cine: true, span: 2600, glowPoints: 0.3,
    cue: { ...MINOR, pad: 0.8, padB: 0.55, arp: 0.75, rate: 8, inst: 'pluck', bass: 0.7, bassPat: 'x.x.x.x.x.x.x.x.', kick: 0.8, kickPat: 'x...x...x...x...', hat: 0.55, hatPat: 'xxxxxxxxxxxxxxxx', clap: 0.5, shep: 0.9, drone: 0.5 },
    enter() {
      const w = set('wave'), L = land();
      F.go('rain', { speed: 250 }, { dur: 1.4, stagger: 0.4, arc: 300 });
      this.t0 = now() + L / 1000;
      // the near edge of the sea has to stay below the frame
      if (w) { w.amp = 0; w.boat.x = narrow() ? 130 : 380; W.place('wave', 0, -370, 1150); }
      // low over flat water at first; the sea lifts the camera as the wave builds, and it looks up at the crest
      arrive([[0, -235, 1420], [0, -250, -300]], [[0, -105, 1180], [0, -10, -300]], 7.2, 'inOut');
      QX.later(L + 2300, () => A.sfx('riser', { dur: 4.8 }));
    },
    // update runs every frame while the scene is on screen: here the wave grows with time
    update(lt, dt) {
      const w = set('wave'), k = clamp((now() - this.t0) / 7.2, 0, 1);
      if (w) w.amp = k;
      F.travel += (80 + 520 * k) * dt;
      if (W.ok && k > 0.7) W.shake((k - 0.7) * 46);
    },
  });

  // ---------------------------------------------------------------- 5. canyon: the problem between two walls
  add({
    id: 'canyon', sets: ['canyon', 'ground'], ownCam: true, cine: true, span: 3000,
    cue: [{ tense: 0.75, drone: 0.55, heart: 0.3 }, { tense: 0.95, drone: 0.6, heart: 0.45, shep: 0.3 }],
    bugs: [110, 170],
    shift(step) { return step === 1 || narrow() ? [0, step === 1 ? 0 : 30] : [0, 110]; },
    // from the side and low: the tall wall rises against the sky, the low wall stands in front of it
    pose() {
      const k = narrow() ? 1.45 : 1.08, c = [-120, 250, -1150], e = [1350, 400, 800];
      return [[c[0] + (e[0] - c[0]) * k, c[1] + (e[1] - c[1]) * k, c[2] + (e[2] - c[2]) * k], c];
    },
    init() {
      const g = () => set('canyon'), L = (sel, fn, o) => W.label(this.el, $(sel, this.el), () => { const s = g(); return s ? fn(s, s.g) : null; }, o);
      L('.cn1', (s, q) => [-q.half - q.w / 2, s.ex(0.72) * q.H + 46, s.zOf(0.72)], { ax: '-100%', ay: '-100%' });
      L('.cn2', (s, q) => [q.half + q.w + 50, 0, s.zOf(0.3)], { ax: '-50%', ay: '0%' });
      L('.cn3', (s, q) => [0, 120, s.zOf(0.5)], {});
    },
    enter(dir, step) {
      const g = set('canyon'), P = this.pose();
      dust(7000);
      if (g) { g.bugs = this.bugs[step]; g.layout({}); W.place('canyon', 0, 0, 0); W.place('ground', 0, 0, 0); if (land() > 0) g.rise(land() / 2000); }
      if (step === 1) this.dive(true);
      else arrive([[P[0][0] + 520, P[0][1] + 300, P[0][2] + 340], P[1]], P, 3.4, 'out');
    },
    // W.route flies one smooth curve through several poses: [seconds, eye, target]
    dive(instant) {
      if (!W.ok) return;
      const c = W.cam, mouth = [[70, 190, 640], [0, 190, -800]], mid = [[40, 170, -520], [-20, 240, -1700]], far = [[30, 215, -1380], [-80, 340, -2300]];
      if (instant) W.route([[0, mouth[0], mouth[1]], [6, mid[0], mid[1]], [14, far[0], far[1]]], 0.01);
      else W.route([[0, [c.e.x, c.e.y, c.e.z], [c.c.x, c.c.y, c.c.z]], [3, mouth[0], mouth[1]], [9.5, mid[0], mid[1]], [17.5, far[0], far[1]]], 0.4);
    },
    step(n, prev) {
      if (prev < 0) return;
      const g = set('canyon'), P = this.pose();
      if (g) g.setBugs(this.bugs[n]);
      if (n > prev) A.sfx('boom', { gain: 0.4 });
      if (!W.ok) return;
      const s = this.shift(n);
      W.shiftTo(s[0], s[1], n === 1 ? 2.4 : 1.6);
      if (n === 1) {
        this.dive(false);
        QX.tw(W.cam, { roll: 0.045 }, { dur: 3 }); // a slight bank, like an aircraft
        A.sfx('whoosh', { dur: 2.4, from: 300, to: 2600, back: 900, gain: 0.45 });
      } else { W.camFn(null); QX.tw(W.cam, { roll: 0 }, { dur: 1 }); W.fly(P[0], P[1], 1.8); }
    },
    layout() { if (on(this) && W.ok) { const s = this.shift(QX.deck.step); W.shiftTo(s[0], s[1], 0); } },
  });

  // ---------------------------------------------------------------- 6. screens: the real thing, as a stack of pictures
  // Stand-in pictures, drawn here so the kit ships without images. In a real deck use real screenshots:
  // W.opts.screens = { images: ['img/one.webp', 'img/two.webp'] } and publish the files with the page.
  const mock = (i) => {
    const c = document.createElement('canvas'), x = c.getContext('2d'), P = QX.pal;
    c.width = 1600; c.height = 900;
    x.fillStyle = P.paper; x.fillRect(0, 0, 1600, 900);
    x.fillStyle = P.ink; x.fillRect(0, 0, 1600, 64);
    x.fillStyle = P.accent; x.fillRect(24, 20, 24, 24);
    x.fillStyle = P.g[4]; for (let k = 0; k < 4; k++) x.fillRect(90 + k * 150, 26, 110, 12);
    x.fillStyle = P.white; x.fillRect(40, 104, 320, 756);
    for (let k = 0; k < 9; k++) { x.fillStyle = k === i ? P.accent : P.g[5]; x.fillRect(64, 132 + k * 78, k === i ? 272 : 150 + ((k * 53) % 110), 24); }
    x.fillStyle = P.white; x.fillRect(400, 104, 1160, 756);
    x.fillStyle = P.ink; x.fillRect(440, 144, 420 + i * 40, 34);
    x.fillStyle = P.g[5]; x.fillRect(440, 200, 760, 16);
    if (i % 3 === 0) for (let k = 0; k < 12; k++) { const h = 60 + ((k * 97 + i * 131) % 360); x.fillStyle = k === 8 ? P.accent : P.g[2]; x.fillRect(440 + k * 92, 800 - h, 62, h); }
    else if (i % 3 === 1) for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? P.paper : P.white; x.fillRect(440, 260 + k * 66, 1080, 66); x.fillStyle = P.g[3]; x.fillRect(464, 284 + k * 66, 240 + ((k * 71) % 200), 16); x.fillStyle = k === 2 ? P.bad : P.good; x.fillRect(1400, 280 + k * 66, 84, 24); }
    else for (let k = 0; k < 6; k++) { const cx = 440 + (k % 3) * 372, cy = 260 + Math.floor(k / 3) * 290; x.fillStyle = P.paper; x.fillRect(cx, cy, 340, 258); x.fillStyle = k === 1 ? P.accent : P.g[5]; x.fillRect(cx + 24, cy + 24, 292, 130); x.fillStyle = P.g[3]; x.fillRect(cx + 24, cy + 180, 200, 16); x.fillRect(cx + 24, cy + 212, 130, 14); }
    return c;
  };
  W.opts.screens = { images: [0, 1, 2, 3, 4, 5].map(mock) };
  const CAPS = [
    'One real picture at a time. The front one flies past the camera and the next comes forward.',
    'Say what the audience is looking at in one plain sentence.',
    'A stack shows there is more behind this without listing it.',
    'Screenshots, charts, pages, photographs: any picture with a clear subject.',
    'Six to twelve pictures is the useful range.',
    'The caption changes with the picture. Keep each under two lines.',
  ];
  add({
    id: 'screens', sets: ['screens'], drift: 0.3,
    cue: { ...GROOVE, inst: 'pluck', rate: 2, arp: 0.4 },
    init() { this.cap = $('.sc-cap', this.el); this.slotEl = $('.sc-slot', this.el); },
    show(i, sound) {
      this.cap.textContent = CAPS[i];
      const c = set('screens');
      if (c) c.front(i, !sound);
      if (sound) { A.note('marimba', A.chordTone(i) + 12, { gain: 0.55, pan: (i / 5 - 0.5) * 0.8 }); A.sfx('whoosh', { dur: 0.7, from: 500, to: 1700, back: 800, gain: 0.16 }); }
    },
    enter() {
      lattice();
      const c = set('screens');
      if (c) { c.solo(false, true); c.slot(...slotOf(this.slotEl)); }
      this.i = 0;
      this.show(0, false);
      // QX.later timers belong to the scene: they are cleared when it leaves
      const tick = () => { this.i = (this.i + 1) % CAPS.length; this.show(this.i, true); QX.later(1700, tick); };
      QX.later(land() + 1900, tick);
    },
    layout() { const c = set('screens'); if (on(this) && c) c.slot(...slotOf(this.slotEl)); },
    // zoom-out arrives here by shrinking the last scene into the picture slot; zoom-in leaves through it
    anchor() { return at(this.slotEl); },
    focus() { return at(this.slotEl); },
  });

  // ---------------------------------------------------------------- 7. cards: facts on flat panels (cards.css)
  // No 3D set here: the cards are DOM panels that enter through the same lens as the 3D camera.
  add({
    id: 'cards', drift: 0.3,
    cue: [{ ...GROOVE, rate: 2, arp: 0.35 }, { ...GROOVE, rate: 2, arp: 0.45, clap: 0.4 }],
    init() { this.hot = $('.cd-hot', this.el); this.n = $('.cd-n', this.el); },
    enter(dir, step) {
      lattice();
      this.hot.classList.toggle('hot', step >= 1);
      // the number counts up as its card lands. A counter may move; it must stop on the true value.
      // The list and the bars follow by themselves (.seq and --d in the markup), so the step never stands dead.
      this.n.textContent = '0%';
      QX.later(land() + 900, () => { QX.count(this.n, 64, { from: 0, dur: 1.3, fmt: (v) => Math.round(v) + '%' }); A.sfx('ticks', { n: 14, dur: 1.1, gain: 0.4 }); });
    },
    step(n, prev) {
      this.hot.classList.toggle('hot', n >= 1); // the one accent card of the view
      if (prev < 0 || n <= prev) return;
      A.sfx('lock', { i: 3 }); A.sfx('ping', { midi: 76, gain: 0.5 }); QX.fx.punch(this.hot);
    },
    // zoom-in: the next scene is inside the card that matters
    focus() { return at(this.hot); },
  });

  // ---------------------------------------------------------------- 8. city: end above everything you built
  add({
    id: 'city', sets: ['city', 'ground'], fieldLock: true, ownCam: true, keepCam: true, span: 2400, glowPoints: 0.3,
    cue: [
      { ...MAJOR, pad: 0.8, padB: 0.6, arp: 0.7, rate: 8, inst: 'pluck', bass: 0.7, bassPat: 'x.x.x.x.x.x.x.x.', kick: 0.7, kickPat: 'x...x...x...x...', hat: 0.5, clap: 0.4, shep: 0.6, air: 0.3 },
      { ...MAJOR, pad: 0.9, padB: 0.7, bass: 0.5, bassPat: 'x...............', drone: 0.4, shep: 0.25, fade: 0.4 },
    ],
    enter(dir, step) {
      const G = W.ok ? W.cityPlan().ground : FLOOR, L = land();
      if (W.ok) { W.place('city', 0, 0, 0); W.place('ground', 0, G, 0); }
      // the lit windows are points of the field
      F.go('windows', {}, L > 0 ? { dur: 0 } : { dur: 2.6, stagger: 0.85, arc: 500 });
      this.t0 = now() + L / 1000; this.k = step >= 1 ? 1 : 0; this.G = G;
      if (W.ok) W.camFn((t) => this.path(t), Math.max(0.01, L / 1000));
      this.mask();
    },
    // down the street at window height, then (k = 1) up over the roofs
    path(t) {
      const s = Math.max(0, t - this.t0), G = this.G, z = 980 - 1950 * (1 - Math.exp(-s / 8));
      const st = { e: [Math.sin(s * 0.33) * 16, G + 96 + Math.sin(s * 0.5) * 8, z], c: [Math.sin(s * 0.21) * 60, G + 120, z - 900] };
      if (this.k <= 0) return st;
      const a = Math.sin(s * 0.09) * 0.22, sky = { e: [Math.sin(a) * 900, 1500, 640], c: [0, G, -1150] }, k = this.k, m = (x, y) => x + (y - x) * k;
      return { e: [m(st.e[0], sky.e[0]), m(st.e[1], sky.e[1]), m(st.e[2], sky.e[2])], c: [m(st.c[0], sky.c[0]), m(st.c[1], sky.c[1]), m(st.c[2], sky.c[2])] };
    },
    // keep the points of the field out from behind the words
    mask() { F.mask = QX.ndcBox($(QX.deck.step >= 1 && QX.scenes[QX.deck.i] === this ? '.ct2' : '.ct1', this.el), 50); },
    step(n, prev) {
      this.mask();
      if (prev < 0) return;
      QX.tw(this, { k: n >= 1 ? 1 : 0 }, { dur: 2.6, ease: 'inOutQuart' });
      if (n > prev) { A.sfx('slam'); if (W.ok) { W.shake(26); W.kick(0.8); } QX.fx.flash(0.22); A.sfx('whoosh', { dur: 2.2, from: 2800, to: 400, back: 200, gain: 0.4 }); }
    },
    layout() { if (on(this)) this.mask(); },
  });

  // ---------------------------------------------------------------- 9. close: the words become a frame around the last line
  add({
    id: 'close', sets: ['words', 'ground'], ownCam: true, drift: 0.4, span: 1500,
    cue: [
      { heart: 0.5, drone: 0.35, pad: 0.4, ...MAJOR },
      { ...MAJOR, pad: 0.85, padB: 0.6, drone: 0.45, air: 0.5, arp: 0.42, rate: 2, inst: 'bell', bass: 0.4, bassPat: 'x...............', fade: 1.2 },
    ],
    init() { this.gf = { f: 1 }; },
    // the frame, in world units around the centre of the stage: [x0, y0, x1, y1], arm length, bar thickness
    frame() { const w = narrow() ? 400 : 600, h = narrow() ? 420 : 300; return { R: [-w, -h, w, h], arm: narrow() ? 130 : 170, th: 26 }; },
    enter(dir, step) {
      const m = set('words');
      if (W.ok) { W.place('ground', 0, FLOOR, 0); }
      QX.twKill(this.gf);
      this.gf.f = step >= 1 ? 0 : 1;
      dust(5000);
      if (!m) return;
      m.mode(narrow()); m.hideCube();
      const P = wordsCam(m);
      if (step >= 1) { const G = this.frame(); m.assemble(0, stand(m), true); m.lock(G.R, G.arm, G.th); m.snap(); W.camSet([0, 0, 1500], [0, 0, 0]); return; }
      m.assemble(0, stand(m), true);
      arrive(P[1], P[0], 14, 'lin');
    },
    // the floor fades away as the words leave it
    update() { if (W.ok && W.sets.ground && on(this)) W.sets.ground.fade(this.gf.f); },
    leave() { if (W.ok && W.sets.ground) W.sets.ground.fade(1); },
    step(n, prev) {
      const m = set('words');
      if (prev < 0 || !m) return;
      if (n === 1) {
        const G = this.frame();
        W.fly([0, 0, 1500], [0, 0, 0], 1.1, 'inOut');
        QX.tw(this.gf, { f: 0 }, { dur: 0.9 });
        m.lock(G.R, G.arm, G.th);
        A.sfx('riser', { dur: 1.0, gain: 0.8 });
        A.sfx('ticks', { n: 40, dur: 0.9, gain: 0.5 });
        QX.later(1150, () => { QX.fx.flash(0.25); if (W.ok) { W.kick(1); W.shake(14); } A.sfx('kick'); A.sfx('boom', { gain: 0.6 }); A.motif(A.now() + 0.18); F.go('ring', {}, { dur: 2.6, stagger: 0.25, arc: 520 }); });
      } else {
        const P = wordsCam(m);
        m.assemble(0, stand(m), true);
        QX.tw(this.gf, { f: 1 }, { dur: 0.6 });
        W.fly(P[0][0], P[0][1], 1.2);
      }
    },
    layout() { const m = set('words'); if (on(this) && m && QX.deck.step >= 1) { const G = this.frame(); m.mode(narrow()); m.lock(G.R, G.arm, G.th); m.snap(); } },
  });
})();
