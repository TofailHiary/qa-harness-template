/* Cinematic keynote kit: the world.
   One three.js scene behind the words. Solid boxes are lit by one key light through a stepped (toon)
   ramp and cast hard shadows; fog falls off in steps towards the ground colour; one accent colour marks
   the answer and stays bright in shade. The camera rig drifts, shakes, kicks, rolls and can dolly-zoom;
   sets are built once and reused; the field is 32,768 square points that morph between formations and
   can be flown through. World units are stage units: at z = 0, from the home camera (0, 0, 1500), one
   unit is one stage unit on screen. Colours come from theme.css through QX.pal. */
(() => {
  'use strict';
  const QX = (window.QX = window.QX || {});
  const T = window.THREE;
  const D = 1500, N = 32768, TW = 256, TH = N / TW;
  const W = (QX.world = { ok: false, sets: {}, labels: [], D });
  const F = (QX.field = { ok: false, alpha: 1, xfAlpha: 1, clear: 1, mask: null, scan: null, pulse: 0, travel: 0, hold: false, pending: null, N });
  const P = QX.pal;
  const PAL = [P.ink, P.g[0], P.g[1], P.g[2], P.g[3], P.g[4], P.g[5], P.white, P.accent, P.bad, P.good, P.paper];
  F.T = { ink: 0, g800: 1, g700: 2, g600: 3, g500: 4, g400: 5, g300: 6, white: 7, accent: 8, yellow: 8, bad: 9, red: 9, good: 10, green: 10, paper: 11 };
  // box tones: 0 dark, 1 mid, 2 light, 3 white, 4 accent, 5 bad (alarm), 6 paper, 7 ink body, 8 grey between mid and light
  W.BT = { dark: 0, mid: 1, light: 2, white: 3, accent: 4, bad: 5, paper: 6, ink: 7, g600: 8 };

  let renderer, scene, cam3, fieldGroup, fmat, baseFov = 39.6, key = null;
  const v3 = T ? new T.Vector3() : null;
  const S = () => QX.S;
  const rnd = (seed) => {
    let s = (seed >>> 0) % 2147483647 || 1;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  };
  const cols3 = (arr) => arr.map((h) => new T.Color(h));
  // per-set options, set by the deck before the set is first used, e.g. W.opts.bars = { n: 24, now: 23 }
  W.opts = {};
  const opt = (name, def) => Object.assign({}, def, W.opts[name]);
  // 1 while the picture of "what glows" is being drawn: every material then shows only its glowing tones
  const uGlowOnly = { value: 0 };

  // ------------------------------------------------------------------ camera rig
  // shift is a lens shift in stage units: the point the camera looks at lands that far from the screen centre,
  // so a 3D set can sit beside the words instead of under them
  const cam = (W.cam = { e: { x: 0, y: 0, z: D }, c: { x: 0, y: 0, z: 0 }, shift: { x: 0, y: 0 }, vertigo: 1, roll: 0, look: [0, 0, 0], fn: null, fnW: 0, drift: 1, sh: 0, kick: 0, px: 0, py: 0, tx: 0, ty: 0, _k: '' });
  W.shiftTo = (x, y, dur = 1.2, ease = 'inOut') => { if (dur <= 0) { QX.twKill(cam.shift); cam.shift.x = x; cam.shift.y = y; } else QX.tw(cam.shift, { x, y }, { dur, ease }); };
  W.camSet = (e, c) => {
    QX.twKill(cam.e); QX.twKill(cam.c);
    cam.e.x = e[0]; cam.e.y = e[1]; cam.e.z = e[2];
    cam.c.x = c[0]; cam.c.y = c[1]; cam.c.z = c[2];
  };
  W.fly = (e, c, dur = 1.6, ease = 'inOut', delay = 0) => {
    if (QX.RM) { dur = 0; delay = 0; }
    QX.tw(cam.e, { x: e[0], y: e[1], z: e[2] }, { dur, ease, delay });
    QX.tw(cam.c, { x: c[0], y: c[1], z: c[2] }, { dur, ease, delay });
  };
  W.home = (dur = 1.4, ease = 'inOut') => W.fly([0, 0, D], [0, 0, 0], dur, ease);
  // a camera path (a function of time). Before it is replaced or dropped, the pose on screen is baked into
  // e and c, so whatever comes next starts from where the camera really is: no jump.
  W.camFn = (fn, blend = 1.2) => {
    if (cam.fn && cam.fnW > 0) {
      const p = cam.fn(performance.now() / 1000), w = cam.fnW, e = cam.e, c = cam.c;
      QX.twKill(e); QX.twKill(c);
      e.x += (p.e[0] - e.x) * w; e.y += (p.e[1] - e.y) * w; e.z += (p.e[2] - e.z) * w;
      c.x += (p.c[0] - c.x) * w; c.y += (p.c[1] - c.y) * w; c.z += (p.c[2] - c.z) * w;
    }
    cam.fn = fn || null;
    cam.fnW = 0;
    QX.tw(cam, { fnW: fn ? 1 : 0 }, { dur: fn ? blend : 0, ease: 'inOut' });
  };
  // a camera move through several poses. keys: [seconds, eye, target]. One smooth curve through all of
  // them, at rest at both ends, with no change of pace where two legs meet.
  W.route = (keys, blend = 0.6) => {
    const t0 = performance.now() / 1000, n = keys.length, TT = keys.map((k) => k[0]), U = keys.map((k, i) => i / (n - 1)), last = TT[n - 1];
    const ce = new T.CatmullRomCurve3(keys.map((k) => new T.Vector3(k[1][0], k[1][1], k[1][2])), false, 'centripetal');
    const cc = new T.CatmullRomCurve3(keys.map((k) => new T.Vector3(k[2][0], k[2][1], k[2][2])), false, 'centripetal');
    const sl = [];
    for (let i = 0; i < n - 1; i++) sl.push((U[i + 1] - U[i]) / Math.max(1e-6, TT[i + 1] - TT[i]));
    const d = U.map((_, i) => (i === 0 || i === n - 1 ? 0 : (2 * sl[i - 1] * sl[i]) / (sl[i - 1] + sl[i])));
    const pe = new T.Vector3(), pc = new T.Vector3();
    W.camFn((t) => {
      const s = Math.min(last, Math.max(0, t - t0));
      let i = 0;
      while (i < n - 2 && s > TT[i + 1]) i++;
      const h = Math.max(1e-6, TT[i + 1] - TT[i]), x = (s - TT[i]) / h, x2 = x * x, x3 = x2 * x;
      const u = Math.min(1, Math.max(0, (2 * x3 - 3 * x2 + 1) * U[i] + (x3 - 2 * x2 + x) * h * d[i] + (-2 * x3 + 3 * x2) * U[i + 1] + (x3 - x2) * h * d[i + 1]));
      ce.getPoint(u, pe); cc.getPoint(u, pc);
      return { e: [pe.x, pe.y, pe.z], c: [pc.x, pc.y, pc.z] };
    }, blend);
  };
  // how wide an area the key light throws shadows over (world units from the point the camera looks at)
  W.lightSpan = (R) => {
    if (!key) return;
    const c = key.shadow.camera;
    if (c.right === R) return;
    c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 50; c.far = 12000;
    c.updateProjectionMatrix();
  };
  W.shake = (amount = 24) => { cam.sh = Math.max(cam.sh, amount); };
  W.kick = (k = 1) => { cam.kick = Math.max(cam.kick, k); };
  function applyCam(t, dt) {
    let ex = cam.e.x, ey = cam.e.y, ez = cam.e.z, cx = cam.c.x, cy = cam.c.y, cz = cam.c.z;
    if (cam.fn && cam.fnW > 0) {
      const p = cam.fn(t), w = cam.fnW;
      ex += (p.e[0] - ex) * w; ey += (p.e[1] - ey) * w; ez += (p.e[2] - ez) * w;
      cx += (p.c[0] - cx) * w; cy += (p.c[1] - cy) * w; cz += (p.c[2] - cz) * w;
    }
    const k = 1 - Math.exp(-dt * 3);
    cam.px += (cam.tx - cam.px) * k; cam.py += (cam.ty - cam.py) * k;
    const d = QX.RM ? 0 : cam.drift * 9;
    ex += Math.sin(t * 0.23) * d + Math.sin(t * 0.61 + 1.3) * d * 0.4 + cam.px * 46 * (QX.RM ? 0 : cam.drift);
    ey += Math.cos(t * 0.19 + 0.7) * d * 0.8 - cam.py * 30 * (QX.RM ? 0 : cam.drift);
    if (cam.sh > 0.05) {
      ex += (Math.random() - 0.5) * cam.sh; ey += (Math.random() - 0.5) * cam.sh;
      cam.sh *= Math.exp(-dt * 7);
    }
    // dolly zoom: as the lens narrows (vertigo < 1) the camera pulls back so the subject keeps its size
    const vk = cam.vertigo;
    if (vk !== 1) { const sc = Math.tan((baseFov * Math.PI) / 360) / Math.tan((baseFov * vk * Math.PI) / 360); ex = cx + (ex - cx) * sc; ey = cy + (ey - cy) * sc; ez = cz + (ez - cz) * sc; }
    cam3.position.set(ex, ey, ez);
    cam3.up.set(Math.sin(cam.roll), Math.cos(cam.roll), 0);
    cam3.lookAt(cx, cy, cz);
    cam.look[0] = cx; cam.look[1] = cy; cam.look[2] = cz;
    const fov = baseFov * vk * (1 - 0.05 * Math.min(1.5, cam.kick) - 0.012 * Math.min(1, Math.max(0, F.pulse)));
    cam.kick *= Math.exp(-dt * 5);
    const s = S(), sx = Math.round(cam.shift.x * s.u), sy = Math.round(cam.shift.y * s.u), key = `${s.W}x${s.H}:${sx},${sy}`;
    cam3.fov = fov;
    if (key !== cam._k) { cam._k = key; cam3.setViewOffset(s.W, s.H, -sx, -sy, s.W, s.H); }
    else cam3.updateProjectionMatrix();
    cam3.updateMatrixWorld(true);
  }
  W.project = (x, y, z) => {
    v3.set(x, y, z).project(cam3);
    return { x: (v3.x * 0.5 + 0.5) * S().W, y: (1 - (v3.y * 0.5 + 0.5)) * S().H, behind: v3.z > 1 };
  };
  // where the camera ray through a viewport pixel meets the plane z = 0
  W.unprojectZ0 = (px, py) => {
    v3.set((px / S().W) * 2 - 1, 1 - (py / S().H) * 2, 0.5).unproject(cam3);
    const o = cam3.position, dx = v3.x - o.x, dy = v3.y - o.y, dz = v3.z - o.z;
    if (Math.abs(dz) < 1e-6) return [0, 0, 0];
    const k = -o.z / dz;
    return [o.x + dx * k, o.y + dy * k, 0];
  };

  // ------------------------------------------------------------------ boxes: lit in steps, casting hard shadows
  // Base colours per tone (what the fully lit top face shows). The key light and a toon ramp give each
  // face one of three flat values; anything in shadow drops to the ambient value. Black-and-white film
  // with one yellow: no hue is added by the light.
  const LIT = [P.g[3], P.g[4], P.g[5], P.white, P.accent, P.bad, P.white, P.g[1], '#' + new T.Color(P.g[3]).lerp(new T.Color(P.g[4]), 0.5).getHexString()];
  let litCols = null, gradMap = null;
  function litMaterial(uFade, fog, color) {
    if (!gradMap) {
      gradMap = new T.DataTexture(new Uint8Array([56, 56, 150, 255]), 4, 1, T.LuminanceFormat);
      gradMap.minFilter = gradMap.magFilter = T.NearestFilter;
      gradMap.needsUpdate = true;
    }
    const mat = new T.MeshToonMaterial({ color: color || 0xffffff, gradientMap: gradMap });
    const uFog = { value: new T.Vector3(fog[0], fog[1], fog[2]) };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uFade = uFade; sh.uniforms.uFogS = uFog; sh.uniforms.uInk = { value: new T.Color(P.ink) }; sh.uniforms.uAccent = { value: new T.Color(P.accent) }; sh.uniforms.uBad = { value: new T.Color(P.bad) }; sh.uniforms.uGlowOnly = uGlowOnly;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uFade; uniform vec3 uFogS; uniform vec3 uInk; uniform vec3 uAccent; uniform vec3 uBad; uniform float uGlowOnly;')
        .replace('#include <dithering_fragment>', [
          '#include <dithering_fragment>',
          '  float isY = 0.0; float isG = 0.0;',
          '#ifdef USE_COLOR',
          '  isY = 1.0 - step(0.03, distance(vColor, uAccent));',
          '  isG = max(isY, 1.0 - step(0.03, distance(vColor, uBad)));', // the accent and the alarm tone are the ones that glow
          '  gl_FragColor.rgb = mix(gl_FragColor.rgb, max(gl_FragColor.rgb, vColor * 0.9), isY);', // the accent stays bright in shade
          '#else',
          '  isG = max(1.0 - step(0.03, distance(diffuse, uAccent)), 1.0 - step(0.03, distance(diffuse, uBad)));', // a plain mesh glows when its whole colour is the accent or the alarm tone
          '#endif',
          '  vec3 lit = gl_FragColor.rgb;',
          '  float fd = length(vViewPosition);',
          '  float ff = clamp((fd - uFogS.x) / (uFogS.y - uFogS.x), 0.0, 1.0);',
          '  ff = floor(ff * uFogS.z + 0.5) / uFogS.z;',
          '  gl_FragColor.rgb = mix(gl_FragColor.rgb, uInk, max(ff, 1.0 - uFade));',
          '  if (uGlowOnly > 0.5) gl_FragColor.rgb = lit * (1.0 - max(ff, 1.0 - uFade)) * isG;', // the glow picture: black except what glows
        ].join('\n'));
    };
    return mat;
  }
  class BoxSet {
    constructor(n, { fog = [2600, 7000, 5], k = 90, zeta = 0.6, lit = true, shadow = true } = {}) {
      this.n = n;
      const g = new T.BoxGeometry(1, 1, 1);
      g.translate(0, 0.5, 0);
      this.uFade = { value: 1 };
      if (lit) this.mat = litMaterial(this.uFade, fog);
      else {
        // unlit: for objects that must match flat DOM art exactly
        const uF = this.uFade;
        this.mat = new T.MeshBasicMaterial({ color: 0xffffff });
        this.mat.onBeforeCompile = (sh) => {
          sh.uniforms.uFade = uF; sh.uniforms.uInk = { value: new T.Color(P.ink) }; sh.uniforms.uGlowOnly = uGlowOnly;
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFade; uniform vec3 uInk; uniform float uGlowOnly;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb = mix(uInk, gl_FragColor.rgb, uFade) * (1.0 - uGlowOnly);');
        };
      }
      this.mesh = new T.InstancedMesh(g, this.mat, n);
      this.mesh.frustumCulled = false;
      this.mesh.castShadow = lit && shadow;
      this.mesh.receiveShadow = lit;
      if (!litCols) litCols = LIT.map((c) => new T.Color(c));
      this.tone = new Float32Array(n).fill(3);
      for (let i = 0; i < n; i++) this.mesh.setColorAt(i, litCols[3]);
      const self = this;
      this.toneAttr = { set needsUpdate(v) { if (v) self.recolor(); } };
      this.v = new Float32Array(n * 6); this.t = new Float32Array(n * 6); this.s = new Float32Array(n * 6);
      this.delay = new Float32Array(n); this.toneT = new Float32Array(n).fill(-1);
      this.yaw = null;
      this.k = k; this.c = 2 * Math.sqrt(k) * zeta;
      this.live = 1;
      this.group = new T.Group();
      this.group.add(this.mesh);
    }
    recolor() { for (let i = 0; i < this.n; i++) this.mesh.setColorAt(i, litCols[this.tone[i] | 0]); this.mesh.instanceColor.needsUpdate = true; }
    setTone(i, tone) { this.tone[i] = tone; this.mesh.setColorAt(i, litCols[tone | 0]); this.mesh.instanceColor.needsUpdate = true; }
    put(i, x, y, z, w, h, d, tone) {
      const o = i * 6, a = [x, y, z, w, h, d];
      for (let j = 0; j < 6; j++) { this.v[o + j] = a[j]; this.t[o + j] = a[j]; this.s[o + j] = 0; }
      if (tone !== undefined) this.setTone(i, tone);
      this.delay[i] = 0; this.toneT[i] = -1; this.live = 1;
    }
    to(i, p, delay = 0) {
      const o = i * 6, t = this.t;
      if (p.x !== undefined) t[o] = p.x; if (p.y !== undefined) t[o + 1] = p.y; if (p.z !== undefined) t[o + 2] = p.z;
      if (p.w !== undefined) t[o + 3] = p.w; if (p.h !== undefined) t[o + 4] = p.h; if (p.d !== undefined) t[o + 5] = p.d;
      this.delay[i] = delay;
      if (p.tone !== undefined) { if (delay > 0) this.toneT[i] = p.tone; else { this.toneT[i] = -1; this.setTone(i, p.tone); } }
      this.live = Math.max(this.live, delay + 6);
    }
    snap() { this.v.set(this.t); this.s.fill(0); this.delay.fill(0); for (let i = 0; i < this.n; i++) if (this.toneT[i] >= 0) { this.tone[i] = this.toneT[i]; this.toneT[i] = -1; } this.recolor(); this.live = 1; }
    update(dt) {
      if (this.live <= 0) return;
      this.live -= dt;
      const { v, t, s, delay, n, k, c } = this, d = Math.min(dt, 1 / 30), m = this.mesh.instanceMatrix.array, yaw = this.yaw;
      for (let i = 0; i < n; i++) {
        const o = i * 6;
        if (delay[i] > 0) {
          delay[i] -= d;
          if (delay[i] <= 0 && this.toneT[i] >= 0) { const tn = this.toneT[i]; this.toneT[i] = -1; this.setTone(i, tn); }
        } else {
          for (let j = 0; j < 6; j++) { const a = (t[o + j] - v[o + j]) * k - s[o + j] * c; s[o + j] += a * d; v[o + j] += s[o + j] * d; }
        }
        const q = i * 16, w = Math.max(0.001, v[o + 3]), h = Math.max(0.001, v[o + 4]), dd = Math.max(0.001, v[o + 5]);
        if (yaw) {
          const ca = Math.cos(yaw[i]), sa = Math.sin(yaw[i]);
          m[q] = ca * w; m[q + 1] = 0; m[q + 2] = -sa * w; m[q + 3] = 0;
          m[q + 8] = sa * dd; m[q + 9] = 0; m[q + 10] = ca * dd; m[q + 11] = 0;
        } else {
          m[q] = w; m[q + 1] = 0; m[q + 2] = 0; m[q + 3] = 0;
          m[q + 8] = 0; m[q + 9] = 0; m[q + 10] = dd; m[q + 11] = 0;
        }
        m[q + 4] = 0; m[q + 5] = h; m[q + 6] = 0; m[q + 7] = 0;
        m[q + 12] = v[o]; m[q + 13] = v[o + 1]; m[q + 14] = v[o + 2]; m[q + 15] = 1;
      }
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    fade(f) { this.uFade.value = f; }
  }

  // ------------------------------------------------------------------ sets
  // the floor: a lit plane that takes every shadow, ruled with thin strips
  function buildGround() {
    const group = new T.Group(), uFade = { value: 1 }, fog = [1700, 5600, 6];
    const plane = new T.Mesh(new T.PlaneGeometry(16000, 16000), litMaterial(uFade, fog, P.floor));
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    group.add(plane);
    const size = 5200, step = 130, hw = 1.5, pts = [], nor = [], idx = [];
    const quad = (x0, z0, x1, z1) => {
      const b = pts.length / 3;
      pts.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1);
      nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    };
    for (let v = -size; v <= size; v += step) { quad(-size, v - hw, size, v + hw); quad(v - hw, -size, v + hw, size); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    const sm = litMaterial(uFade, fog, P.floorLine);
    sm.side = T.DoubleSide;
    const strips = new T.Mesh(g, sm);
    strips.position.y = 0.8;
    strips.receiveShadow = true;
    strips.frustumCulled = false;
    group.add(strips);
    return { group, fade(v) { uFade.value = v; } };
  }

  // the dull test cases, falling away: thin white sheets that tumble
  function buildSheets() {
    const n = 340, set = new BoxSet(n, { fog: [1700, 5200, 6] });
    const r = rnd(77), q = new T.Quaternion(), eu = new T.Euler(), m = new T.Matrix4(), p = new T.Vector3(), sc = new T.Vector3(), it = [];
    for (let i = 0; i < n; i++) {
      it.push({ x: (r() - 0.5) * 4400, y: (r() - 0.5) * 3200, z: -2700 + r() * 3500, w: 150 + r() * 70, h: 200 + r() * 90, rx: r() * 6.28, ry: r() * 6.28, vx: 0.25 + r() * 0.6, vy: 0.15 + r() * 0.45, vf: 50 + r() * 90 });
      set.tone[i] = r() < 0.72 ? 6 : 2;
    }
    set.toneAttr.needsUpdate = true;
    set.update = (dt) => {
      for (let i = 0; i < n; i++) {
        const o = it[i];
        o.y -= o.vf * dt; if (o.y < -1700) o.y += 3400;
        o.rx += o.vx * dt; o.ry += o.vy * dt;
        eu.set(o.rx, o.ry, 0); q.setFromEuler(eu); p.set(o.x, o.y, o.z); sc.set(o.w, 2, o.h);
        m.compose(p, q, sc);
        set.mesh.setMatrixAt(i, m);
      }
      set.mesh.instanceMatrix.needsUpdate = true;
    };
    return set;
  }

  // a bar chart you can walk beside: n bars, a height curve (0..1 of the full height), a "now" bar, and a
  // marker cube that can climb the steps. Options: W.opts.bars = { n, now, height(i, n) }
  function buildBars() {
    const op = opt('bars', { n: 43, now: 34, height: (i, n) => Math.pow(2, (i - (n - 1)) / 3.61) }), n = op.n;
    const set = new BoxSet(n + 1, { fog: [2800, 8000, 5], k: 60, zeta: 0.72 });
    set.n = n;
    const g = (set.g = { x0: -820, x1: 820, base: -375, H: 470, now: op.now, depth: 46 });
    set.hOf = (i) => Math.max(3, g.H * op.height(i, n));
    set.xOf = (i) => g.x0 + (i * (g.x1 - g.x0)) / (n - 1);
    set.future = false;
    set.layout = (geo) => {
      Object.assign(g, geo);
      const w = ((g.x1 - g.x0) / (n - 1)) * 0.74;
      for (let i = 0; i < n; i++) set.put(i, set.xOf(i), g.base, 0, w, i <= g.now || set.future ? set.hOf(i) : 0.01, g.depth, i <= g.now ? 3 : 1);
      set.put(n, set.xOf(g.now), g.base + set.hOf(g.now), 0, 22, 22, 22, 4);
    };
    set.setStep = (future, fresh) => {
      set.future = future;
      for (let i = 0; i < n; i++) {
        const on = i <= g.now || future;
        if (fresh && i <= g.now) { const o = i * 6; set.v[o + 4] = 0.01; set.s[o + 4] = 0; }
        set.to(i, { h: on ? set.hOf(i) : 0.01 }, i <= g.now ? (fresh ? 0.3 + i * 0.04 : 0) : (i - g.now) * 0.09);
      }
      if (fresh) { const o = n * 6; set.v[o + 3] = set.v[o + 4] = set.v[o + 5] = 0.01; set.to(n, { w: 22, h: 22, d: 22 }, 1.9); }
    };
    // the yellow marker climbs the steps, one hop per month, faster as they get taller
    set.hopT = null; set.onHop = null;
    set.hop = (delay, dur) => { set.hopT = { t0: performance.now() / 1000 + delay, dur, last: -1 }; };
    set.markerAt = () => { const o = n * 6; return [set.v[o], set.v[o + 1], set.v[o + 2]]; };
    const baseU = set.update.bind(set);
    set.update = (dt) => {
      const hp = set.hopT;
      if (hp) {
        const p = Math.min(1, Math.max(0, (performance.now() / 1000 - hp.t0) / hp.dur)), f = Math.pow(p, 1.7) * g.now, i0 = Math.min(g.now - 1, Math.floor(f)), frc = p >= 1 ? 1 : f - i0;
        const ya = g.base + set.hOf(i0), yb = g.base + set.hOf(i0 + 1), o = n * 6;
        set.v[o] = set.t[o] = set.xOf(i0) + (set.xOf(i0 + 1) - set.xOf(i0)) * frc;
        set.v[o + 1] = set.t[o + 1] = ya + (yb - ya) * frc + Math.sin(Math.PI * frc) * (30 + (yb - ya) * 0.6);
        set.s[o] = set.s[o + 1] = 0;
        for (const j of [3, 4, 5]) set.v[o + j] = set.t[o + j] = 22;
        if (i0 !== hp.last) { hp.last = i0; if (set.onHop) set.onHop(i0); }
        if (p >= 1) set.hopT = null;
        set.live = 1;
      }
      baseU(dt);
    };
    set.layout({});
    return set;
  }

  // one hundred blocks, one per percent
  function buildGrid100() {
    const set = new BoxSet(100, { fog: [2800, 8000, 5], k: 120, zeta: 0.5 });
    const cell = 56, size = 46;
    set.span = cell * 10;
    for (let i = 0; i < 100; i++) set.put(i, ((i % 10) - 4.5) * cell, 0, (Math.floor(i / 10) - 4.5) * cell, size, 8, size, 0);
    // groups: [[count, tone, height], ...] filled from the back row forward
    set.setGroups = (groups, instant) => {
      let acc = 0, gi = 0;
      for (let i = 0; i < 100; i++) {
        while (gi < groups.length - 1 && i >= acc + groups[gi][0]) { acc += groups[gi][0]; gi++; }
        set.to(i, { h: groups[gi][2], tone: groups[gi][1] }, instant ? 0 : 0.15 + i * 0.011);
      }
      if (instant) set.snap();
    };
    // keys that press themselves: the first `typing` blocks dip at random, a keyboard with no hands on it
    set.typing = 0; set.onKey = null;
    let acc = 0;
    const baseU = set.update.bind(set);
    set.update = (dt) => {
      if (set.typing > 0) {
        acc += dt * 16;
        while (acc > 1) {
          acc -= 1;
          const i = Math.floor(Math.random() * set.typing), o = i * 6;
          if (set.delay[i] <= 0 && set.t[o + 4] > 60) { set.v[o + 4] = set.t[o + 4] * 0.8; set.s[o + 4] = 0; if (set.onKey) set.onKey(i); }
        }
        set.live = 1;
      }
      baseU(dt);
    };
    return set;
  }

  // 1, 2, 4, 8, 16, 32 as clusters of cubes
  function buildClusters() {
    const dims = [[1, 1, 1], [2, 1, 1], [2, 2, 1], [2, 2, 2], [4, 2, 2], [4, 4, 2]], U = 44, G = 4, BG = 74;
    const widths = dims.map((d) => d[0] * U + (d[0] - 1) * G), total = widths.reduce((a, b) => a + b, 0) + BG * 5;
    const set = new BoxSet(63, { k: 170, zeta: 0.42 });
    const home = [], ranges = [], cx = [];
    let x = -total / 2;
    dims.forEach(([w, h, d], k) => {
      const start = home.length;
      for (let zz = 0; zz < d; zz++) for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) home.push([x + xx * (U + G) + U / 2, yy * (U + G), (zz - (d - 1) / 2) * (U + G)]);
      ranges.push([start, home.length]); cx.push(x + widths[k] / 2);
      x += widths[k] + BG;
    });
    set.info = { cx, total, U, top: dims.map((d) => d[1] * (U + G)) };
    set.reset = () => { home.forEach((h, i) => set.put(i, h[0], h[1] + 900, h[2], 0.01, 0.01, 0.01, 3)); };
    set.drop = (k, delay = 0, instant = false) => {
      const [a, b] = ranges[k];
      for (let i = a; i < b; i++) {
        if (instant) set.put(i, home[i][0], home[i][1], home[i][2], U, U, U, set.tone[i]);
        else set.to(i, { y: home[i][1], w: U, h: U, d: U }, delay + (i - a) * (0.3 / (b - a)));
      }
    };
    set.hl = (on) => { const [a, b] = ranges[5]; for (let i = a; i < b; i++) set.to(i, { tone: on ? 4 : 3 }, on ? (i - a) * 0.012 : 0); };
    set.reset();
    return set;
  }

  // the gap as a place. On the left, what gets built: a wall that keeps rising. On the right, what gets
  // checked: a low one. Between them a corridor, and that is where the bugs live. u runs away from the
  // camera (z = -u * L).
  function buildGap() {
    const n = 48, NB = 170, set = new BoxSet(n * 2 + NB, { fog: [3800, 9500, 6], k: 70, zeta: 0.75 });
    const g = (set.g = { L: 2300, H: 760, half: 250, w: 210 });
    const ex = (set.ex = (u) => 0.05 + 0.95 * Math.pow(u, 2.6)), lin = (set.lin = (u) => 0.07 + 0.13 * u);
    const zOf = (set.zOf = (u) => -u * g.L);
    const r = rnd(23), bugs = [];
    for (let b = 0; b < NB; b++) bugs.push({ u: 0.1 + Math.pow(r(), 0.75) * 0.9, f: r(), x: (r() - 0.5) * 2, s: 13 + r() * 12, ph: r() * 6.28, sp: 0.8 + r() * 1.6, y: 0 });
    set.bugs = 0;
    set.layout = (geo) => {
      Object.assign(g, geo);
      const sz = g.L / (n - 1);
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        set.put(i, -g.half - g.w / 2, 0, zOf(u), g.w, ex(u) * g.H, sz * 0.92, 1);
        set.put(n + i, g.half + g.w / 2, 0, zOf(u), g.w, lin(u) * g.H, sz * 0.92, 3);
      }
      bugs.forEach((b, k) => {
        b.y = 16 + b.f * Math.max(12, ex(b.u) * g.H * 0.85);
        const s = k < set.bugs ? b.s : 0.01;
        set.put(2 * n + k, b.x * (g.half - 44), b.y, zOf(b.u), s, s, s, 5);
      });
    };
    set.rise = (delay = 0) => {
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        for (const [idx, hh] of [[i, ex(u) * g.H], [n + i, lin(u) * g.H]]) { const o = idx * 6; set.v[o + 4] = 0.01; set.s[o + 4] = 0; set.to(idx, { h: hh }, delay + 0.15 + i * 0.018); }
      }
    };
    set.setBugs = (count, instant) => {
      bugs.forEach((b, k) => {
        const s = k < count ? b.s : 0.01;
        if (instant) { const o = (2 * n + k) * 6; for (const j of [3, 4, 5]) { set.v[o + j] = s; set.t[o + j] = s; } }
        else set.to(2 * n + k, { w: s, h: s, d: s }, k < count ? Math.max(0, k - set.bugs) * 0.02 : 0);
      });
      set.bugs = count;
      set.live = 8;
    };
    const base = set.update.bind(set);
    set.update = (dt, t) => {
      // the bugs hover and drift
      for (let k = 0; k < set.bugs; k++) {
        const b = bugs[k], o = (2 * n + k) * 6;
        set.t[o + 1] = b.y + Math.sin(t * b.sp + b.ph) * 18;
        set.t[o] = b.x * (g.half - 44) + Math.cos(t * b.sp * 0.7 + b.ph) * 16;
      }
      if (set.bugs) set.live = 1;
      base(dt);
    };
    set.layout({});
    return set;
  }

  // letters made of cubes: set lines of type on a small canvas and keep one cell per inked pixel
  function voxelCells(lines, { px = 30, cell = 5, lineGap = 1.14 } = {}) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = 700; c.height = Math.ceil(lines.length * px * lineGap + 10);
    x.font = `800 ${px}px ${P.fontDisplay}, Arial, sans-serif`;
    try { x.fontStretch = 'expanded'; } catch (e) { /* normal width is fine */ }
    x.textBaseline = 'top'; x.textAlign = 'center'; x.fillStyle = '#fff';
    lines.forEach((ln, i) => x.fillText(ln, c.width / 2, 5 + i * px * lineGap));
    const d = x.getImageData(0, 0, c.width, c.height).data, raw = [];
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let py = 0; py < c.height; py++)
      for (let pxx = 0; pxx < c.width; pxx++)
        if (d[(py * c.width + pxx) * 4 + 3] > 110) { raw.push([pxx, py]); x0 = Math.min(x0, pxx); x1 = Math.max(x1, pxx); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const cells = raw.map(([a, b]) => [(a - cx) * cell, -(b - cy) * cell]);
    cells.size = [(x1 - x0 + 1) * cell, (y1 - y0 + 1) * cell];
    return cells;
  }
  W.voxelCells = voxelCells;

  // the question as a monument of cubes, the yellow cube, and the moment the words become the mark's frame.
  // Two settings of the same words: two lines for a wide screen, four for a tall one.
  function buildMark() {
    const op = opt('words', { wide: ['YOUR TITLE', 'GOES HERE'], tall: ['YOUR', 'TITLE', 'GOES', 'HERE'] }), wide = voxelCells(op.wide), tall = voxelCells(op.tall);
    const N = Math.max(wide.length, tall.length), S = 4.6, DP = S * 5;
    let cells = wide;
    const set = new BoxSet(N + 1, { k: 80, zeta: 0.82, fog: [7000, 22000, 4] });
    set.N = N; set.size = cells.size;
    set.mode = (isTall) => { cells = isTall ? tall : wide; set.size = cells.size; };
    set.yaw = new Float32Array(N + 1);
    set.spin = false; set.yawGoal = null;
    const r = rnd(5), away = (i) => set.put(i, 0, -6000, 0, 0.01, 0.01, 0.01, 3);
    set.put(0, 0, -6000, 0, 0.01, 0.01, 0.01, 4);
    set.hideText = () => { for (let i = 1; i <= N; i++) away(i); };
    // the words, centred at (cx, cy) in the stage plane; cubes fly in from all around unless instant
    set.assemble = (cx, cy, instant) => {
      for (let i = 1; i <= N; i++) {
        const h = cells[i - 1];
        if (!h) { away(i); continue; }
        const x = cx + h[0], y = cy + h[1] - S / 2;
        if (instant) { set.put(i, x, y, -DP / 2, S, S, DP, 3); continue; }
        const a = r() * 6.28, d = 1300 + r() * 1700;
        set.put(i, x + Math.cos(a) * d, y + (r() - 0.2) * 1300, -400 - r() * 1700, S, S, DP, 3);
        set.to(i, { x, y, z: -DP / 2 }, 0.05 + ((h[0] + cells.size[0] / 2) / cells.size[0]) * 0.9 + r() * 0.3);
      }
    };
    // cube centred at (x, y), edge s; its front face sits in the stage plane (z = 0) so it matches the flat logo
    set.cube = (x, y, s, instant, z = 0) => { if (instant) set.put(0, x, y - s / 2, z - s / 2, s, s, s, 4); else set.to(0, { x, y: y - s / 2, z: z - s / 2, w: s, h: s, d: s }); };
    set.hideCube = () => set.put(0, 0, -6000, 0, 0.01, 0.01, 0.01, 4);
    // the cubes leave the words and fill flat rectangles [x, y, w, h] (y up, in the stage plane): a frame,
    // a blocky logo, a chart. grain is the cube size to aim for, depth how thick the shape is.
    set.fill = (rects, grain, depth) => {
      let slots = [], gr = grain;
      for (let tries = 0; tries < 5; tries++) {
        slots = [];
        for (const [bx, by, w, h] of rects) {
          const nx = Math.max(1, Math.round(w / gr)), ny = Math.max(1, Math.round(h / gr)), cw = w / nx, ch = h / ny;
          for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) slots.push([bx + (ix + 0.5) * cw, by + iy * ch, cw * 1.04, ch * 1.04]);
        }
        if (slots.length <= N) break;
        gr *= Math.sqrt(slots.length / N) * 1.03; // more places than cubes: use bigger pieces
      }
      const cx = rects.reduce((a, q) => a + q[0] + q[2] / 2, 0) / rects.length, cy = rects.reduce((a, q) => a + q[1] + q[3] / 2, 0) / rects.length;
      for (let i = 1; i <= N; i++) {
        const sl = slots[i - 1];
        // a cube that was not part of the words starts near the shape, not far below the floor
        if (!cells[i - 1]) set.put(i, cx + (r() - 0.5) * 500, cy + (r() - 0.5) * 500, -260, 0.01, 0.01, 0.01, 3);
        if (sl) set.to(i, { x: sl[0], y: sl[1], z: -depth / 2, w: sl[2], h: sl[3], d: depth }, r() * 0.22);
        else set.to(i, { x: cx + (r() - 0.5) * 30, y: cy + (r() - 0.5) * 30, z: -20, w: 0.01, h: 0.01, d: 0.01 }, r() * 0.3);
      }
    };
    // a capture frame: rect [x0, y0, x1, y1] (y up), arm length a, bar thickness th: eight bars, two per corner
    set.lock = (R, a, th) => {
      const [x0, y0, x1, y1] = R;
      set.fill([[x0, y1 - th, a, th], [x0, y1 - a, th, a], [x1 - a, y1 - th, a, th], [x1 - th, y1 - a, th, a], [x0, y0, a, th], [x0, y0, th, a], [x1 - a, y0, a, th], [x1 - th, y0, th, a]], th / 6, th);
    };
    set.hideBars = set.hideText;
    const base = set.update.bind(set);
    set.update = (dt) => {
      if (set.spin) { set.yaw[0] += dt * 0.9; set.live = 1; }
      else if (set.yawGoal !== null) { set.yaw[0] += (set.yawGoal - set.yaw[0]) * (1 - Math.exp(-dt * 9)); set.live = Math.max(set.live, 0.5); }
      base(dt);
    };
    set.face = () => { set.spin = false; set.yawGoal = Math.round(set.yaw[0] / (Math.PI / 2)) * (Math.PI / 2); };
    return set;
  }

  // twelve real result screens on a ring
  function buildCarousel() {
    // a deck of screens going back into depth; to show the next one, the front screen flies past the camera
    const SHOTS = opt('screens', { images: [] }).images, group = new T.Group(), loader = new T.TextureLoader(), planes = [], n = SHOTS.length;
    const st = { pos: 0, front: 0, slot: { w: 1000, h: 520 }, solo: 0, fadeK: 1 };
    const maxAn = renderer.capabilities.getMaxAnisotropy();
    SHOTS.forEach((f) => {
      const mat = new T.MeshBasicMaterial({ color: 0x000000 });
      const m = new T.Mesh(new T.PlaneGeometry(1, 1), mat);
      m.userData = { aspect: 1.9, oy: 0 };
      group.add(m); planes.push(m);
      const ready = (tx) => {
        tx.anisotropy = maxAn; tx.minFilter = T.LinearMipmapLinearFilter; tx.generateMipmaps = true;
        m.userData.aspect = tx.image.width / tx.image.height;
        mat.map = tx; mat.needsUpdate = true;
        fit();
      };
      // a picture is a URL, or a canvas the deck has drawn
      if (typeof f === 'string') loader.load(f, ready); else ready(new T.CanvasTexture(f));
    });
    function fit() {
      planes.forEach((m) => {
        const { w, h } = st.slot, natural = w / m.userData.aspect, ph = Math.min(h, natural);
        m.scale.set(w, ph, 1);
        m.userData.oy = (h - ph) / 2; // top-aligned in the slot
        const tx = m.material.map;
        if (tx) { const ry = ph / natural; tx.repeat.set(1, ry); tx.offset.set(0, 1 - ry); }
      });
    }
    const set = { group, planes, st, noGlow: true }; // pictures do not glow
    set.slot = (cx, cy, w, h) => { set.base = [cx, cy, 0]; group.position.set(cx, cy, 0); st.slot = { w, h }; fit(); };
    set.front = (i, instant) => {
      st.front = i;
      // always forward: the stack only ever comes towards the camera
      let goal = i;
      while (goal < st.pos - 0.001) goal += n;
      if (instant) { QX.twKill(st); st.pos = i; } else QX.tw(st, { pos: goal }, { dur: 1.0, ease: 'inOutQuart', onDone: () => { st.pos = ((st.pos % n) + n) % n; } });
    };
    set.solo = (on, instant) => { if (instant) { st.solo = on ? 1 : 0; } else QX.tw(st, { solo: on ? 1 : 0 }, { dur: 0.9, ease: 'inOut' }); };
    set.update = () => {
      const { w, h } = st.slot;
      planes.forEach((m, i) => {
        let rel = (((i - st.pos) % n) + n) % n; // 0 at the front, 1 behind it ...
        if (rel > n - 1) rel -= n; // the one that is leaving: -1..0
        let lum;
        if (rel < 0) {
          // past the front: towards the camera, growing by perspective, fading out
          const t = -rel;
          m.position.set(-t * w * 0.1, m.userData.oy - t * h * 0.06, t * 1050);
          lum = 1 - Math.min(1, t * 1.5);
        } else {
          m.position.set(rel * w * 0.062, m.userData.oy + rel * h * 0.105, -rel * 300);
          lum = rel < 1 ? 1 - 0.55 * rel : Math.max(0, 0.45 - 0.11 * (rel - 1));
          if (rel > 0.5) lum *= 1 - st.solo;
          if (rel > 5.2) lum = 0;
        }
        m.visible = lum > 0.02;
        const k = (m.material.map ? lum : 0) * st.fadeK;
        m.material.color.setRGB(k, k, k);
        m.renderOrder = 20 - Math.round(rel);
      });
    };
    set.fade = (v) => { st.fadeK = v; };
    // world rect of a region of the front picture, in fractions of the whole picture's width and height from its top left
    set.region = (fx0, fy0, fx1, fy1) => {
      const m = planes[st.front], w = m.scale.x, full = w / m.userData.aspect, cx = group.position.x, top = group.position.y + m.userData.oy + m.scale.y / 2, left = cx - w / 2;
      return [left + fx0 * w, top - fy1 * full, left + fx1 * w, top - fy0 * full];
    };
    return set;
  }

  // many small cubes, one per thing counted. Options: W.opts.units = { n, cols }
  function buildUnits() {
    const op = opt('units', { n: 1614, cols: 54 }), n = op.n, cols = op.cols, cell = 15.5, size = 11.5, rows = Math.ceil(n / cols);
    const set = new BoxSet(n, { k: 150, zeta: 0.48, fog: [3200, 9500, 6] });
    set.dims = { w: cols * cell, d: rows * cell };
    const pos = [];
    for (let i = 0; i < n; i++) pos.push([((i % cols) - (cols - 1) / 2) * cell, (Math.floor(i / cols) - (rows - 1) / 2) * cell]);
    set.reset = () => pos.forEach((p, i) => set.put(i, p[0], 0, p[1], size, 0.01, size, 3));
    set.rise = (instant) => pos.forEach((p, i) => { if (instant) set.put(i, p[0], 0, p[1], size, size, size, set.tone[i]); else set.to(i, { h: size }, 0.2 + (i / n) * 2.6 + Math.random() * 0.12); });
    set.dim = (on) => { for (let i = 0; i < n; i++) set.to(i, { tone: on ? 0 : 3, h: on ? 4 : size }, (i / n) * 0.5); };
    set.reset();
    return set;
  }

  // a city of apps: solid towers; the lit windows are field points (formation "windows")
  let plan = null;
  W.cityPlan = () => {
    if (plan) return plan;
    const r = rnd(43), towers = [], ground = -330, lot = 130, nx = 24, nz = 15;
    for (let iz = 0; iz < nz; iz++)
      for (let ix = 0; ix < nx; ix++) {
        if (r() < 0.1) continue;
        const x = (ix - (nx - 1) / 2) * lot + (r() - 0.5) * 16, z = -iz * lot - 260;
        const w = 52 + r() * 36, d = 52 + r() * 36;
        const h = 70 + Math.pow(r(), 2.1) * 760 * (1 - (Math.abs(ix - (nx - 1) / 2) / nx) * 0.7);
        towers.push({ x, z, w, d, h, row: iz / nz });
      }
    return (plan = { towers, ground, lot });
  };
  function buildCity() {
    const P = W.cityPlan(), set = new BoxSet(P.towers.length, { fog: [1300, 4800, 7] });
    P.towers.forEach((t, i) => set.put(i, t.x, P.ground, t.z, t.w, t.h, t.d, 7));
    return set;
  }

  // the flood as a dark sea of cubes at night: swells run towards the camera, one great wave builds
  // behind them and its crest turns white, and one yellow cube rides it all
  function buildWave() {
    const nx = 104, nz = 66, cell = 27, n = nx * nz, set = new BoxSet(n + 1, { fog: [1500, 2350, 6] });
    set.amp = 0;
    const xs = new Float32Array(n), zs = new Float32Array(n), base = new Float32Array(n * 3), w = cell * 0.88;
    const tones = [P.g[1], P.g[1], P.g[1], P.g[2], P.g[1], P.g[0], P.g[1], P.g[3]].map((c) => new T.Color(c));
    for (let iz = 0; iz < nz; iz++)
      for (let ix = 0; ix < nx; ix++) {
        const i = iz * nx + ix, c = tones[(ix * 7 + iz * 13 + ((ix * iz) % 5)) % tones.length];
        xs[i] = (ix - (nx - 1) / 2 + (iz % 2) * 0.5) * cell; zs[i] = -iz * cell; // rows laid like bricks: no line of sight between columns
        base[i * 3] = c.r; base[i * 3 + 1] = c.g; base[i * 3 + 2] = c.b;
      }
    set.depth = nz * cell;
    const boat = (set.boat = { x: 380, z: -840, s: 60 });
    set.setTone(n, 4);
    // the great wave walks forward as it grows
    const big = (z) => { const a = set.amp, zc = -set.depth * 0.95 + a * a * set.depth * 0.33; return Math.exp(-Math.pow((z - zc) / (150 + 90 * a), 2)); };
    set.heightAt = (x, z, t) => {
      const a = set.amp;
      const swell = Math.pow(Math.sin(z * 0.0105 + t * 1.5 + 0.5 * Math.sin(x * 0.0042 + t * 0.35)) * 0.5 + 0.5, 2);
      const chop = Math.sin(x * 0.031 + t * 2.1) * Math.sin(z * 0.047 + t * 1.4);
      return 10 + a * (40 + 150 * swell) + 9 * chop * (0.4 + a) + a * a * 440 * big(z);
    };
    set.update = (dt, t) => {
      const m = set.mesh.instanceMatrix.array, col = set.mesh.instanceColor.array, a = set.amp;
      for (let i = 0; i < n; i++) {
        const q = i * 16, h = Math.max(2, set.heightAt(xs[i], zs[i], t));
        m[q] = w; m[q + 1] = 0; m[q + 2] = 0; m[q + 3] = 0;
        m[q + 4] = 0; m[q + 5] = h; m[q + 6] = 0; m[q + 7] = 0;
        m[q + 8] = 0; m[q + 9] = 0; m[q + 10] = w; m[q + 11] = 0;
        m[q + 12] = xs[i]; m[q + 13] = 0; m[q + 14] = zs[i]; m[q + 15] = 1;
        // the crest of the great wave turns white
        let f = a * big(zs[i]);
        f = f < 0.5 ? 0 : Math.min(1, (f - 0.5) / 0.4);
        const p = i * 3;
        col[p] = base[p] + (1 - base[p]) * f; col[p + 1] = base[p + 1] + (1 - base[p + 1]) * f; col[p + 2] = base[p + 2] + (1 - base[p + 2]) * f;
      }
      // the yellow cube rides the water and leans with the slope under it
      const q = n * 16, s = boat.s, y = set.heightAt(boat.x, boat.z, t);
      const sl = (set.heightAt(boat.x, boat.z + 24, t) - set.heightAt(boat.x, boat.z - 24, t)) / 48, al = -Math.atan(sl) * 0.45, ca = Math.cos(al), sa = Math.sin(al);
      m[q] = s; m[q + 1] = 0; m[q + 2] = 0; m[q + 3] = 0;
      m[q + 4] = 0; m[q + 5] = ca * s; m[q + 6] = sa * s; m[q + 7] = 0;
      m[q + 8] = 0; m[q + 9] = -sa * s; m[q + 10] = ca * s; m[q + 11] = 0;
      m[q + 12] = boat.x; m[q + 13] = y + 2; m[q + 14] = boat.z; m[q + 15] = 1;
      set.mesh.instanceMatrix.needsUpdate = true;
      set.mesh.instanceColor.needsUpdate = true;
    };
    return set;
  }

  const BUILD = { ground: buildGround, sheets: buildSheets, bars: buildBars, grid100: buildGrid100, clusters: buildClusters, canyon: buildGap, words: buildMark, screens: buildCarousel, units: buildUnits, city: buildCity, wave: buildWave };
  // a deck can add its own set: W.define("name", () => set). A set is { group, update?(dt, t), fade?(v) };
  // most are a W.BoxSet. See references/scene-api.md.
  W.define = (name, build) => { BUILD[name] = build; };
  W.BoxSet = BoxSet; W.rnd = rnd; W.litMaterial = litMaterial; W.THREE = T;
  W.get = (name) => {
    if (!W.ok) return null;
    let s = W.sets[name];
    if (!s && BUILD[name]) {
      try { s = W.sets[name] = BUILD[name](); } catch (e) { console.error('set', name, e); return null; }
      s.name = name; s.base = s.base || [0, 0, 0];
      s.group.visible = false;
      scene.add(s.group);
    }
    return s;
  };
  W.place = (name, x, y, z) => { const s = W.get(name); if (s) { s.base = [x, y, z]; s.group.position.set(x, y, z); } return s; };
  W.show = (names) => {
    if (!W.ok) return;
    const on = new Set(names || []);
    for (const n of on) W.get(n);
    for (const k in W.sets) if (k !== 'field') W.sets[k].group.visible = on.has(k);
  };
  // nested zoom: scale sets about a world point, fading towards ink
  W.xf = (names, s, Fw, fade) => {
    for (const n of names) {
      const st = W.sets[n];
      if (!st) continue;
      const g = st.group, b = st.base;
      g.scale.setScalar(s);
      g.position.set(Fw[0] + (b[0] - Fw[0]) * s, Fw[1] + (b[1] - Fw[1]) * s, Fw[2] + (b[2] - Fw[2]) * s);
      if (st.fade) st.fade(fade);
    }
  };
  W.unxf = (names) => {
    for (const n of names) {
      const st = W.sets[n];
      if (!st) continue;
      st.group.scale.setScalar(1);
      st.group.position.set(st.base[0], st.base[1], st.base[2]);
      if (st.fade) st.fade(1);
    }
  };
  W.prebuild = (names) => {
    const order = (names || Object.keys(BUILD)).filter((k) => BUILD[k]);
    const next = () => { const k = order.shift(); if (!k) return; W.get(k); setTimeout(next, 70); };
    setTimeout(next, 300);
  };

  // ------------------------------------------------------------------ labels: DOM pinned to world points
  W.label = (sceneEl, el, pos, { ax = '-50%', ay = '-50%' } = {}) => { W.labels.push({ sceneEl, el, pos, ax, ay }); el.classList.add('lbl'); };
  function updateLabels() {
    const s = S();
    for (const L of W.labels) {
      if (!L.sceneEl.classList.contains('active')) continue;
      const p = typeof L.pos === 'function' ? L.pos() : L.pos;
      if (!p) { L.el.style.visibility = 'hidden'; continue; }
      const q = W.project(p[0], p[1], p[2]);
      L.el.style.visibility = q.behind ? 'hidden' : '';
      L.el.style.transform = `translate3d(${(q.x - s.ox).toFixed(1)}px, ${(q.y - s.oy).toFixed(1)}px, 0) translate(${L.ax}, ${L.ay})`;
    }
  }

  // ------------------------------------------------------------------ the field (points)
  const FVS = `
precision highp sampler2D;
uniform sampler2D uPA; uniform sampler2D uAA; uniform sampler2D uPB; uniform sampler2D uAB;
uniform float uMix; uniform float uStagger; uniform float uArc; uniform float uTime; uniform float uPx;
uniform float uAlpha; uniform float uMaskOn; uniform float uPulse; uniform float uTravel; uniform float uSubj; uniform float uClear;
uniform int uModeA; uniform int uModeB;
uniform vec4 uParA; uniform vec4 uParB; uniform vec4 uMask; uniform vec4 uScan;
uniform vec3 uPal[12];
attribute float aId;
varying vec4 vCol;
float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
vec3 motion(vec3 p, int mode, vec4 par, float r, float fid, inout float tone){
  float t = uTime;
  if (mode == 1) {
    p += vec3(sin(t * par.x * (0.6 + r) + fid * 1.7), cos(t * par.x * (0.5 + 0.7 * r) + fid * 2.3), sin(t * par.x * 0.4 + fid)) * par.y;
    p.z = mod(p.z + uTravel + 2600.0, 4000.0) - 2600.0;
  } else if (mode == 2) {
    float hh = par.z, rc = fract(sin(p.x * 12.9898 + p.z * 78.233) * 43758.5453);
    p.y = mod(p.y - t * par.x * (0.45 + 1.1 * rc) + hh * 0.5, hh) - hh * 0.5;
    p.z = mod(p.z + uTravel + 2600.0, 4000.0) - 2600.0;
  } else if (mode == 4) {
    float a = t * par.x / (1.0 + length(p.xy) * par.y); float c = cos(a), s = sin(a);
    p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
    p.z += sin(t * 0.3 + fid) * par.w;
  } else if (mode == 6) {
    if (tone > 6.5 && tone < 7.5) {
      float k = floor(t * par.x + r * 17.0);
      tone = mix(2.0, 7.0, step(par.y, h1(fid * 0.731 + k * 1.37)));
    }
  }
  return p;
}
void main(){
  ivec2 tc = ivec2(int(mod(aId, ${TW}.0)), int(floor(aId / ${TW}.0)));
  vec4 pa = texelFetch(uPA, tc, 0), aa = texelFetch(uAA, tc, 0);
  vec4 pb = texelFetch(uPB, tc, 0), ab = texelFetch(uAB, tc, 0);
  float r = h1(aId * 0.1031 + 0.7);
  float tA = aa.x, tB = ab.x;
  vec3 A = motion(pa.xyz, uModeA, uParA, r, aId, tA);
  vec3 B = motion(pb.xyz, uModeB, uParB, r, aId, tB);
  float m = clamp((uMix - ab.z * uStagger) / max(0.001, 1.0 - uStagger), 0.0, 1.0);
  m = m < 0.5 ? 4.0 * m * m * m : 1.0 - pow(-2.0 * m + 2.0, 3.0) * 0.5;
  vec3 P = mix(A, B, m);
  P += (vec3(h1(aId * 1.3), h1(aId * 2.1), h1(aId * 3.7)) - 0.5) * (sin(3.14159 * m) * uArc);
  float size = mix(pa.w, pb.w, m);
  float tone = m < 0.5 ? tA : tB;
  float alpha = mix(aa.y, ab.y, m);
  float dimW = mix(uParA.w * float(uModeA == 1 || uModeA == 2), uParB.w * float(uModeB == 1 || uModeB == 2), m);
  if (uScan.z > 0.5 && abs(P.x - uScan.x) < uScan.y && tone > 1.5) tone = uScan.w;
  vec4 mv = modelViewMatrix * vec4(P, 1.0);
  float depth = -mv.z;
  if (depth < 30.0 || alpha < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vCol = vec4(0.0); return; }
  vec4 clip = projectionMatrix * mv;
  vec2 ndc = clip.xy / clip.w;
  if (uMaskOn > 0.5 && ndc.x > uMask.x && ndc.x < uMask.z && ndc.y > uMask.y && ndc.y < uMask.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vCol = vec4(0.0); return; }
  if (dimW > 0.0 && tone > 2.5 && tone < 7.5) tone = max(2.0, tone - floor(max(0.0, depth - 1500.0) * dimW));
  // dust stays behind the subject (so it never specks a white block); in a zoom it is let through
  float isDust = mix(float(uModeA == 1), float(uModeB == 1), m);
  alpha *= mix(smoothstep(30.0, 300.0, depth), smoothstep(uSubj * 0.8, uSubj * 1.04, depth), uClear * isDust);
  alpha *= 1.0 - smoothstep(3500.0, 4100.0, depth) * float(dimW > 0.0);
  gl_Position = clip;
  float ps = size * uPx / depth * (1.0 + uPulse * 0.16 * mix(aa.w, ab.w, m));
  gl_PointSize = clamp(ps, 1.0, 110.0);
  int ti = int(clamp(floor(tone + 0.5), 0.0, 11.0));
  vCol = vec4(uPal[ti], alpha * uAlpha * clamp(ps, 0.0, 1.0));
}`;
  const FFS = 'varying vec4 vCol; uniform float uGlowK; void main(){ if (vCol.a < 0.004) discard; gl_FragColor = vec4(vCol.rgb * vCol.a, vCol.a) * uGlowK; }';

  const cpu = { pA: new Float32Array(N * 4), aA: new Float32Array(N * 4), pB: new Float32Array(N * 4), aB: new Float32Array(N * 4) };
  const tex = {};
  const st = { mix: 1, t0: 0, dur: 1.6, stagger: 0.5, arc: 0, modeA: 0, parA: [0, 0, 0, 0], modeB: 0, parB: [0, 0, 0, 0], last: null };
  let ENV = { SW: 1920, SH: 1080, VW: 1920, VH: 1080 };
  F.setEnv = (e) => { ENV = e; };
  class Former {
    constructor(seed = 1) { this.pos = new Float32Array(N * 4); this.att = new Float32Array(N * 4); this.k = 0; this.r = rnd(seed); }
    add(x, y, z, s, tone, a = 1, delay, pulse = 0) {
      if (this.k >= N) return false;
      const i = this.k * 4, p = this.pos, t = this.att;
      p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = s;
      t[i] = tone; t[i + 1] = a; t[i + 2] = delay === undefined ? this.r() : delay; t[i + 3] = pulse;
      this.k++;
      return true;
    }
    rest(e) {
      const r = this.r;
      while (this.k < N) this.add((r() - 0.5) * e.VW * 2.2, (r() - 0.5) * e.VH * 2.2, -2400 + r() * 2600, 2 + r() * 2, 3, 0, r(), 0);
      return this;
    }
    out(mode = 0, par = [0, 0, 0, 0]) { return { pos: this.pos, att: this.att, mode, par }; }
  }
  const MAKERS = {
    none: (e) => new Former(3).rest(e).out(),
    // dust fills a deep box so the camera can travel through it for ever
    dust(e, { count = 20000, speed = 0.12, amp = 22, bright = 0 } = {}) {
      const f = new Former(5), r = f.r;
      for (let i = 0; i < count; i++) f.add((r() - 0.5) * e.VW * 2.8, (r() - 0.5) * e.VH * 2.8, -2600 + r() * 4000, 2.6 + r() * 4.2, r() < 0.1 + bright ? 5 : r() < 0.5 ? 4 : 3, 0.95, r(), 0.4);
      return f.rest(e).out(1, [speed, amp, 0, 0.0011]);
    },
    // two planes of dots: the near one in the stage plane, the far one for parallax
    lattice(e, { gap = 72, tone = 1, size = 3 } = {}) {
      const f = new Former(7);
      for (const [z, sc] of [[-70, 1.14], [-1100, 1.9]]) {
        const cols = Math.ceil((e.VW * sc) / gap) + 2, rows = Math.ceil((e.VH * sc) / gap) + 2;
        for (let j = 0; j < rows; j++)
          for (let i = 0; i < cols; i++) {
            const x = (i - (cols - 1) / 2) * gap, y = (j - (rows - 1) / 2) * gap;
            f.add(x, y, z, z < -500 ? size * 1.5 : size, tone, 1, (Math.hypot(x, y) / (e.VW * sc * 0.7)) % 1, 0.2);
          }
      }
      return f.rest(e).out(0);
    },
    // code falling in streams at every depth
    rain(e, { speed = 230, max = 26000 } = {}) {
      const f = new Former(19), r = f.r, H = e.VH * 2.8, step = 13;
      while (f.k < max) {
        const x = Math.round(((r() - 0.5) * e.VW * 2.8) / 18) * 18, z = -2600 + r() * 4000, y = H / 2 - r() * H;
        const len = 3 + Math.floor(r() * 13), head = r() < 0.3 ? 7 : 6;
        for (let k = 0; k < len && f.k < max; k++) {
          const fromHead = len - 1 - k;
          f.add(x, y - k * step, z, 7.5, fromHead === 0 ? head : fromHead < 3 ? 5 : fromHead < 7 ? 4 : 3, 1, r(), 0.5);
        }
      }
      return f.rest(e).out(2, [speed, 0, H, 0.0016]);
    },
    implode(e, { cx = 0, cy = 0, size = 90 } = {}) {
      const f = new Former(29), r = f.r;
      for (let i = 0; i < 14000; i++) f.add(cx + (r() - 0.5) * size, cy + (r() - 0.5) * size, (r() - 0.5) * size, 3 + r() * 3, r() < 0.5 ? 8 : 7, 1, r() * 0.6, 0);
      return f.rest(e).out(0);
    },
    ring(e, { r0 = 700, r1 = 2400 } = {}) {
      const f = new Former(31), r = f.r;
      for (let i = 0; i < 22000; i++) {
        const a = r() * Math.PI * 2, rad = r0 + Math.pow(r(), 1.6) * (r1 - r0);
        f.add(Math.cos(a) * rad, Math.sin(a) * rad * 0.62, (r() - 0.6) * 1400, 2 + r() * 3, r() < 0.08 ? 5 : r() < 0.5 ? 3 : 2, 0.95, Math.min(1, (rad - r0) / (r1 - r0)) * 0.9, 0.4);
      }
      return f.rest(e).out(4, [0.05, 0.0006, 0, 30]);
    },
    // lit windows on the faces of the city's towers
    windows(e) {
      const f = new Former(43), r = f.r, P = W.cityPlan(), win = 17;
      for (const t of P.towers) {
        const fl = Math.floor(t.h / win), cw = Math.max(2, Math.floor(t.w / win)), cd = Math.max(2, Math.floor(t.d / win));
        for (let y = 0; y < fl && f.k < N - 400; y++) {
          for (let c = 0; c < cw; c++) f.add(t.x - t.w / 2 + (c + 0.5) * (t.w / cw), P.ground + (y + 0.5) * win, t.z + t.d / 2 + 2.5, 6.4, r() < 0.33 ? 7 : 2, 1, t.row, 0.3);
          const sx = t.x < 0 ? t.x + t.w / 2 + 2.5 : t.x - t.w / 2 - 2.5;
          for (let c = 0; c < cd; c++) f.add(sx, P.ground + (y + 0.5) * win, t.z + t.d / 2 - (c + 0.5) * (t.d / cd), 5.8, r() < 0.25 ? 7 : 1, 1, t.row, 0.3);
        }
      }
      return f.rest(e).out(6, [0.7, 0.62, 0, 0]);
    },
  };
  const ease3 = (m) => (m < 0.5 ? 4 * m * m * m : 1 - Math.pow(-2 * m + 2, 3) / 2);
  function snapshot() {
    const m0 = st.mix;
    if (m0 >= 1) {
      cpu.pA.set(cpu.pB); cpu.aA.set(cpu.aB);
      st.modeA = st.modeB; st.parA = st.parB.slice();
    } else if (m0 > 0) {
      const sg = st.stagger, pA = cpu.pA, aA = cpu.aA, pB = cpu.pB, aB = cpu.aB;
      for (let i = 0; i < N; i++) {
        const o = i * 4, m = ease3(Math.min(1, Math.max(0, (m0 - aB[o + 2] * sg) / Math.max(0.001, 1 - sg))));
        pA[o] += (pB[o] - pA[o]) * m; pA[o + 1] += (pB[o + 1] - pA[o + 1]) * m; pA[o + 2] += (pB[o + 2] - pA[o + 2]) * m; pA[o + 3] += (pB[o + 3] - pA[o + 3]) * m;
        aA[o] = m < 0.5 ? aA[o] : aB[o]; aA[o + 1] += (aB[o + 1] - aA[o + 1]) * m; aA[o + 3] += (aB[o + 3] - aA[o + 3]) * m;
      }
      if (m0 > 0.5) { st.modeA = st.modeB; st.parA = st.parB.slice(); }
    }
    tex.pA.needsUpdate = true; tex.aA.needsUpdate = true;
  }
  const keyOf = (name, params) => name + JSON.stringify(params) + ENV.VW.toFixed(0) + 'x' + ENV.VH.toFixed(0);
  F.go = (name, params = {}, o = {}) => {
    if (!F.ok) return;
    if (F.hold) { F.pending = [name, params, o]; return; }
    const key = keyOf(name, params);
    if (st.last === key && st.mix >= 1) return;
    let f;
    try { f = MAKERS[name](ENV, params); } catch (e) { console.warn('formation', name, e); return; }
    snapshot();
    cpu.pB.set(f.pos); cpu.aB.set(f.att);
    tex.pB.needsUpdate = true; tex.aB.needsUpdate = true;
    st.modeB = f.mode; st.parB = f.par.slice();
    st.mix = 0; st.t0 = performance.now() / 1000; st.dur = o.dur ?? 1.8; st.stagger = o.stagger ?? 0.5; st.arc = o.arc ?? 0;
    st.last = key; st.lastName = name; st.lastParams = params;
    if (st.dur <= 0) st.mix = 1;
  };
  F.release = (instant) => {
    F.hold = false;
    if (F.pending) { const [n, p, o] = F.pending; F.pending = null; F.go(n, p, instant ? { ...o, dur: 0 } : o); }
  };
  F.refit = () => {
    if (!F.ok || !st.lastName) return;
    const f = MAKERS[st.lastName](ENV, st.lastParams);
    cpu.pA.set(f.pos); cpu.aA.set(f.att); cpu.pB.set(f.pos); cpu.aB.set(f.att);
    for (const k of ['pA', 'aA', 'pB', 'aB']) tex[k].needsUpdate = true;
    st.modeA = st.modeB = f.mode; st.parA = f.par.slice(); st.parB = f.par.slice(); st.mix = 1;
    st.last = keyOf(st.lastName, st.lastParams);
  };

  // ------------------------------------------------------------------ init, resize, frame
  W.init = (canvas) => {
    if (!T) { console.warn('3D off: three.js did not load'); return false; }
    try {
      renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
      if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2 is needed');
      renderer.setClearColor(0x000000, 0);
      scene = new T.Scene();
      // one key light from the upper left, hard shadows, a little sky light: black-and-white film
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFShadowMap;
      key = new T.DirectionalLight(0xffffff, 1.0);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.bias = -0.0006; key.shadow.normalBias = 1.4;
      scene.add(key); scene.add(key.target);
      scene.add(new T.HemisphereLight(0xffffff, 0x1c1c1c, 0.24));
      W.lightSpan(1700);
      cam3 = new T.PerspectiveCamera(baseFov, 1, 8, 40000);
      // the field
      const mk = (data) => { const t = new T.DataTexture(data, TW, TH, T.RGBAFormat, T.FloatType); t.minFilter = t.magFilter = T.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
      const f0 = MAKERS.none(ENV);
      for (const k of ['pA', 'pB']) cpu[k].set(f0.pos);
      for (const k of ['aA', 'aB']) cpu[k].set(f0.att);
      tex.pA = mk(cpu.pA); tex.aA = mk(cpu.aA); tex.pB = mk(cpu.pB); tex.aB = mk(cpu.aB);
      const geo = new T.BufferGeometry(), ids = new Float32Array(N);
      for (let i = 0; i < N; i++) ids[i] = i;
      geo.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3));
      geo.setAttribute('aId', new T.BufferAttribute(ids, 1));
      fmat = new T.ShaderMaterial({
        uniforms: {
          uPA: { value: tex.pA }, uAA: { value: tex.aA }, uPB: { value: tex.pB }, uAB: { value: tex.aB },
          uMix: { value: 1 }, uStagger: { value: 0.5 }, uArc: { value: 0 }, uTime: { value: 0 }, uPx: { value: 1000 }, uAlpha: { value: 1 }, uMaskOn: { value: 0 }, uPulse: { value: 0 }, uTravel: { value: 0 }, uSubj: { value: 1500 }, uClear: { value: 1 },
          uModeA: { value: 0 }, uModeB: { value: 0 }, uParA: { value: new T.Vector4() }, uParB: { value: new T.Vector4() }, uMask: { value: new T.Vector4() }, uScan: { value: new T.Vector4() },
          uPal: { value: cols3(PAL) }, uGlowK: { value: 1 },
        },
        vertexShader: FVS, fragmentShader: FFS, transparent: true, depthTest: true, depthWrite: false,
        blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
      });
      const pts = new T.Points(geo, fmat);
      pts.frustumCulled = false; pts.renderOrder = 10;
      fieldGroup = new T.Group();
      fieldGroup.add(pts);
      scene.add(fieldGroup);
      W.sets.field = { name: 'field', group: fieldGroup, base: [0, 0, 0], fade(v) { F.xfAlpha = v; } };
      W.ok = true; F.ok = true;
      W.three = { renderer, scene, cam3 };
      try { setupGlow(); } catch (e) { console.warn('glow off:', e && e.message); glow.on = false; }
      addEventListener('pointermove', (e) => { cam.tx = e.clientX / innerWidth - 0.5; cam.ty = e.clientY / innerHeight - 0.5; }, { passive: true });
      return true;
    } catch (e) {
      console.warn('3D off:', e && e.message);
      W.ok = false; F.ok = false;
      return false;
    }
  };
  // ---- glow. Only the accent tone, the alarm tone and the points of the field bloom. They are drawn alone
  // into a half-size picture (everything else black, so it still hides what is behind it), blurred by a
  // bloom pass, and added as light on top of the normal picture, which is drawn exactly as before.
  // Turn it on before the deck starts: W.opts.glow = { strength, radius, threshold, points }. A scene whose points
  // should shine (city windows, rain) sets glowPoints: 0.3 on itself. A scene can change the
  // amount with W.glow(k, seconds): 1 is the deck's normal glow, 0 none.
  const glow = (W.glowState = { on: false, k: 1, points: 0, basePoints: 0, composer: null, bloom: null, quad: null });
  function setupGlow() {
    const o = W.opts.glow;
    if (!o || !T.EffectComposer || !T.RenderPass || !T.UnrealBloomPass || !T.FullScreenQuad) return;
    const s = S(), w = Math.max(2, s.W >> 1), h = Math.max(2, s.H >> 1);
    glow.composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(w, h, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat }));
    glow.composer.renderToScreen = false;
    glow.composer.addPass(new T.RenderPass(scene, cam3));
    // threshold: how bright something in the glow picture must be to bloom. It keeps the many dim points of the field out
    glow.bloom = new T.UnrealBloomPass(new T.Vector2(w, h), o.strength ?? 0.8, o.radius ?? 0.5, o.threshold ?? 0.12);
    glow.composer.addPass(glow.bloom);
    // the points of the field glow only where a scene asks (glowPoints): a sky full of faintly glowing stars
    // leaves a dark halo around anything that stands in front of it
    glow.basePoints = glow.points = o.points ?? 0;
    // the blurred picture is added to the screen as light: colour is added, the canvas stays as transparent as it was
    glow.quad = new T.FullScreenQuad(new T.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uK: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      // the faintest outer part of the halo is cut off: a glow of one brightness level over a large dark area
      // is invisible on the page but turns into a visible band once the picture is encoded as video
      fragmentShader: 'uniform sampler2D tDiffuse; uniform float uK; varying vec2 vUv; void main(){ vec3 g = max(texture2D(tDiffuse, vUv).rgb * uK - 0.012, 0.0); gl_FragColor = vec4(g, 0.0); }',
      blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      depthTest: false, depthWrite: false, transparent: true,
    }));
    glow.on = true;
  }
  W.glow = (k, dur = 1) => QX.tw(glow, { k }, { dur });
  function drawGlow(dt) {
    if (!glow.on || glow.k <= 0.01) return;
    // 1. the picture of what glows: half size, no new shadow map, pictures hidden
    const hidden = [];
    for (const k in W.sets) { const s = W.sets[k]; if (s.noGlow && s.group.visible) { s.group.visible = false; hidden.push(s); } }
    uGlowOnly.value = 1; fmat.uniforms.uGlowK.value = glow.points;
    const au = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    glow.composer.render(dt);
    renderer.shadowMap.autoUpdate = au;
    uGlowOnly.value = 0; fmat.uniforms.uGlowK.value = 1;
    for (const s of hidden) s.group.visible = true;
    // 2. add its blurred copy to the screen
    renderer.setRenderTarget(null);
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    glow.quad.material.uniforms.tDiffuse.value = glow.bloom.renderTargetsHorizontal[0].texture;
    glow.quad.material.uniforms.uK.value = glow.k;
    glow.quad.render(renderer);
    renderer.autoClear = ac;
  }

  // keep the motion smooth: when frames run slow for a while, first draw at one device pixel with a
  // smaller shadow map, then drop the glow, then drop the shadows. window.KEYNOTE_HQ = true (set before the scripts) turns this off.
  const qual = (W.quality = { level: 0, slow: 0, lock: !!window.KEYNOTE_HQ });
  function watchSpeed(dt) {
    if (qual.lock || qual.level >= 3 || dt > 0.25) return; // a long gap is a hidden tab, not a slow machine
    qual.slow = dt > (qual.level === 0 ? 1 / 34 : 1 / 24) ? qual.slow + dt : Math.max(0, qual.slow - dt * 2);
    if (qual.slow < 2.4) return;
    qual.slow = 0; qual.level++;
    if (qual.level === 1) {
      key.shadow.mapSize.set(1024, 1024);
      if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
      W.resize();
    } else if (qual.level === 2) glow.on = false;
    else key.castShadow = false;
  }
  W.resize = () => {
    if (!W.ok) return;
    const s = S();
    renderer.setPixelRatio(qual.level >= 1 ? 1 : s.dpr);
    renderer.setSize(s.W, s.H, false);
    if (glow.composer) glow.composer.setSize(Math.max(2, s.W >> 1), Math.max(2, s.H >> 1));
    cam3.aspect = s.W / s.H;
    baseFov = (2 * Math.atan(s.H / s.u / 2 / D) * 180) / Math.PI;
    cam3.fov = baseFov;
    cam3.updateProjectionMatrix();
  };
  W.render = (t, dt) => {
    if (!W.ok) return;
    watchSpeed(dt);
    applyCam(t, dt);
    for (const k in W.sets) { const s = W.sets[k]; if (s.update && s.group.visible) s.update(dt, t); }
    if (st.mix < 1) st.mix = st.dur > 0 ? Math.min(1, (t - st.t0) / st.dur) : 1;
    const u = fmat.uniforms, s = S();
    u.uMix.value = st.mix; u.uStagger.value = st.stagger; u.uArc.value = st.arc; u.uTime.value = t;
    u.uPx.value = (s.H * renderer.getPixelRatio()) / 2 / Math.tan((cam3.fov * Math.PI) / 360);
    u.uAlpha.value = F.alpha * F.xfAlpha; u.uPulse.value = Math.min(1, Math.max(0, F.pulse));
    u.uTravel.value = ((F.travel % 4000) + 4000) % 4000;
    u.uSubj.value = cam3.position.distanceTo(v3.set(cam.c.x, cam.c.y, cam.c.z));
    u.uClear.value = F.clear;
    u.uModeA.value = st.modeA; u.uModeB.value = st.modeB;
    u.uParA.value.fromArray(st.parA); u.uParB.value.fromArray(st.parB);
    u.uMaskOn.value = F.mask ? 1 : 0;
    if (F.mask) u.uMask.value.fromArray(F.mask);
    if (F.scan) u.uScan.value.set(F.scan[0], F.scan[1], 1, F.scan[2]); else u.uScan.value.set(0, 0, 0, 0);
    if (key) { const l = cam.look; key.target.position.set(l[0], l[1], l[2]); key.position.set(l[0] - 2300, l[1] + 3700, l[2] + 2100); }
    renderer.render(scene, cam3);
    drawGlow(dt);
    updateLabels();
  };
})();
