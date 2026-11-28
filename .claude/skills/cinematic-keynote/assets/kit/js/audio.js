/* Cinematic keynote kit: the score and the sound design.
   Nothing here plays a file. Pads are PADsynth wavetables made with an inverse FFT, plucks are
   Karplus-Strong strings, bells and marimba are additive, drums are shaped sines and noise, and the
   reverb is a seeded noise impulse. Buffers are built in small slices after the first click, so the
   page never stalls. Every scene sends a "cue"; build steps send hits that land on the beat grid. */
(() => {
  'use strict';
  const QX = (window.QX = window.QX || {});
  const A = (QX.audio = { ok: false, muted: false });

  let ctx = null;
  let master, bus, sfxBus, revIn, dlyIn, dlyL, dlyR, ana;
  const INST = {}; // one-shot instruments: name -> [{ midi, buf, f0 }]
  const BUF = {}; // other buffers
  const PAD = {}; // wavetables: name -> { buf, f0 }
  const L = {}; // layers: name -> GainNode (level)
  let pendingCue = null;
  let lastHit = -10;
  let muted = false;

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const rng = (seed) => {
    let s = (seed >>> 0) % 2147483647 || 1;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  };
  const SR = () => ctx.sampleRate;
  const mk = (len, ch = 1) => ctx.createBuffer(ch, Math.max(1, Math.floor(len)), SR());
  const toBuf = (arrs) => {
    const b = mk(arrs[0].length, arrs.length);
    arrs.forEach((a, i) => b.copyToChannel(a, i));
    return b;
  };
  function norm(a, peak = 0.9) {
    let m = 0;
    for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]));
    if (m > 0) for (let i = 0, k = peak / m; i < a.length; i++) a[i] *= k;
    return a;
  }
  function fades(a, inS = 0.002, outS = 0.02) {
    const fi = Math.floor(inS * SR()), fo = Math.floor(outS * SR());
    for (let i = 0; i < fi && i < a.length; i++) a[i] *= i / fi;
    for (let i = 0; i < fo && i < a.length; i++) a[a.length - 1 - i] *= i / fo;
    return a;
  }
  // RBJ biquad, offline
  function bq(type, f, Q) {
    const w = (2 * Math.PI * Math.min(f, SR() * 0.45)) / SR(), c = Math.cos(w), s = Math.sin(w), al = s / (2 * Q);
    let b0, b1, b2;
    const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
    else { b0 = al; b1 = 0; b2 = -al; }
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  }
  function filt(x, k, st) {
    const [b0, b1, b2, a1, a2] = k;
    let [x1, x2, y1, y2] = st || [0, 0, 0, 0];
    for (let i = 0; i < x.length; i++) {
      const xi = x[i], y = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = xi; y2 = y1; y1 = y; x[i] = y;
    }
    if (st) { st[0] = x1; st[1] = x2; st[2] = y1; st[3] = y2; }
    return x;
  }
  const noise = (n, seed) => {
    const r = rng(seed), o = new Float32Array(n);
    for (let i = 0; i < n; i++) o[i] = r() * 2 - 1;
    return o;
  };

  // ---------- FFT (in place, radix 2) for PADsynth ----------
  function fft(re, im, inv) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = ((inv ? 2 : -2) * Math.PI) / len, wr0 = Math.cos(ang), wi0 = Math.sin(ang), h = len >> 1;
      for (let i = 0; i < n; i += len) {
        let wr = 1, wi = 0;
        for (let j = 0; j < h; j++) {
          const a = i + j, b = a + h;
          const vr = re[b] * wr - im[b] * wi, vi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - vr; im[b] = im[a] - vi; re[a] += vr; im[a] += vi;
          const t = wr * wr0 - wi * wi0; wi = wr * wi0 + wi * wr0; wr = t;
        }
      }
    }
  }

  // PADsynth: harmonics spread into gaussian bands with random phases -> a seamless stereo loop
  function padsynth(f0, prof, nh, bwc, seed, N = 1 << 17) {
    const sr = SR(), half = N >> 1, amp = new Float64Array(half);
    for (let n = 1; n <= nh; n++) {
      const fn = f0 * n;
      if (fn > sr * 0.45) break;
      const a = prof(n, fn);
      if (a < 1e-5) continue;
      const bwHz = (Math.pow(2, bwc / 1200) - 1) * f0 * Math.pow(n, 0.85);
      const fi = (fn * N) / sr, sg = Math.max(0.6, ((bwHz * N) / sr) * 0.5);
      const lo = Math.max(1, Math.floor(fi - 4 * sg)), hi = Math.min(half - 1, Math.ceil(fi + 4 * sg)), g = a / Math.sqrt(sg);
      for (let i = lo; i <= hi; i++) { const x = (i - fi) / sg; amp[i] += g * Math.exp(-x * x); }
    }
    const out = [];
    for (let ch = 0; ch < 2; ch++) {
      const r = rng(seed * 31 + ch * 977 + 7), re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 1; i < half; i++) {
        const ph = r() * 6.283185307;
        re[i] = amp[i] * Math.cos(ph); im[i] = amp[i] * Math.sin(ph);
        re[N - i] = re[i]; im[N - i] = -im[i];
      }
      fft(re, im, true);
      const o = new Float32Array(N);
      for (let i = 0; i < N; i++) o[i] = re[i];
      out.push(norm(o, 0.7));
    }
    return { buf: toBuf(out), f0 };
  }

  const PAD_RECIPES = {
    strings: () => padsynth(mtof(48), (n, f) => Math.pow(n, -1.1) * (1 + 0.8 * Math.exp(-(((f - 520) / 300) ** 2))) / (1 + (f / 3200) ** 2), 48, 22, 11),
    choir: () => padsynth(mtof(48), (n, f) => Math.pow(n, -0.8) * (Math.exp(-(((f - 700) / 130) ** 2)) + 0.6 * Math.exp(-(((f - 1150) / 150) ** 2)) + 0.22 * Math.exp(-(((f - 2600) / 260) ** 2)) + 0.02), 40, 40, 14),
    warm: () => padsynth(mtof(48), (n, f) => Math.pow(n, -1.8) / (1 + (f / 1800) ** 2), 20, 10, 13),
    low: () => padsynth(mtof(36), (n, f) => Math.pow(n, -1.3) / (1 + (f / 600) ** 2), 30, 14, 12),
    glass: () => padsynth(mtof(72), (n) => [0, 1, 0.35, 0.12, 0.06, 0, 0.03][n] || 0, 6, 7, 16),
    air: () => padsynth(mtof(57), (n, f) => Math.pow(n, -0.5) / (1 + (f / 2500) ** 2), 40, 120, 19),
  };

  // ---------- one-shot instruments ----------
  function ks(midi, dur, bright, seed) {
    const sr = SR(), f = mtof(midi), P = Math.max(2, Math.round(sr / f)), n = Math.floor(sr * dur);
    const o = new Float32Array(n), d = new Float32Array(P), r = rng(seed);
    let lp = 0;
    for (let i = 0; i < P; i++) { lp += (r() * 2 - 1 - lp) * bright; d[i] = lp; }
    const g = Math.pow(0.001, 1 / ((sr / P) * dur));
    for (let i = 0, idx = 0; i < n; i++) {
      const a = d[idx], b = d[(idx + 1) % P];
      d[idx] = (a + b) * 0.5 * g; o[i] = a; idx = (idx + 1) % P;
    }
    return { midi, buf: toBuf([norm(fades(o, 0.001, 0.05), 0.8)]), f0: sr / P };
  }
  function additive(midi, dur, parts, click = 0, seed = 3) {
    const sr = SR(), f = mtof(midi), n = Math.floor(sr * dur), o = new Float32Array(n);
    for (const [ratio, amp, dec] of parts) {
      const w = (2 * Math.PI * f * ratio) / sr;
      if (f * ratio > sr * 0.45) continue;
      for (let i = 0; i < n; i++) o[i] += amp * Math.sin(w * i) * Math.exp(-i / sr / dec);
    }
    if (click) {
      const c = noise(Math.floor(sr * 0.006), seed);
      filt(c, bq('lp', 3200, 0.7));
      for (let i = 0; i < c.length; i++) o[i] += click * c[i] * (1 - i / c.length);
    }
    return { midi, buf: toBuf([norm(fades(o, 0.0008, 0.05), 0.8)]), f0: f };
  }
  const BELL = [[1, 1, 3.2], [1.0016, 0.3, 3.0], [2, 0.45, 2.0], [3, 0.22, 1.2], [4.2, 0.12, 0.8], [5.4, 0.08, 0.6], [6.8, 0.04, 0.4]];
  const MARIMBA = [[1, 1, 0.9], [3.99, 0.32, 0.3], [10.1, 0.08, 0.09]];

  function oneShot(dur, fn) {
    const sr = SR(), n = Math.floor(sr * dur), o = new Float32Array(n);
    fn(o, sr, n);
    return o;
  }
  function buildDrums() {
    BUF.kick = toBuf([norm(oneShot(0.7, (o, sr, n) => {
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, f = 46 + 105 * Math.exp(-t * 30);
        ph += (2 * Math.PI * f) / sr;
        o[i] = Math.tanh(1.6 * Math.sin(ph) * Math.min(1, t * 600) * Math.exp(-t * 6.5));
      }
      const r = rng(5), cn = Math.floor(sr * 0.004);
      for (let i = 0; i < cn; i++) o[i] += (r() * 2 - 1) * 0.3 * (1 - i / cn);
    }), 0.95)]);
    BUF.heart = toBuf([norm(oneShot(1.0, (o, sr, n) => {
      for (const [at, amp] of [[0, 1], [0.27, 0.62]]) {
        let ph = 0;
        for (let i = Math.floor(at * sr); i < n; i++) {
          const t = i / sr - at, f = 36 + 44 * Math.exp(-t * 22);
          ph += (2 * Math.PI * f) / sr;
          o[i] += amp * Math.sin(ph) * Math.min(1, t * 400) * Math.exp(-t * 10);
        }
      }
    }), 0.9)]);
    const hat = (open) => {
      const o = oneShot(open ? 0.35 : 0.09, (o, sr, n) => {
        const r = rng(open ? 9 : 8);
        for (let i = 0; i < n; i++) o[i] = (r() * 2 - 1) * Math.exp((-i / sr) * (open ? 14 : 80));
      });
      filt(o, bq('hp', 7200, 0.7));
      return toBuf([norm(o, 0.7)]);
    };
    BUF.hat = hat(false);
    BUF.hatO = hat(true);
    const tick = (hi) => toBuf([norm(oneShot(0.06, (o, sr, n) => {
      const f = hi ? 2600 : 2050, r = rng(hi ? 3 : 4);
      for (let i = 0; i < n; i++) {
        const t = i / sr, e = Math.exp(-t * 160);
        o[i] = e * (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 2.31 * t)) + (i < sr * 0.001 ? (r() * 2 - 1) * 0.5 : 0);
      }
    }), 0.6)]);
    BUF.tick = tick(true);
    BUF.tock = tick(false);
    {
      const o = oneShot(0.35, (o, sr, n) => {
        const r = rng(21);
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          let e = 0.6 * Math.exp(-t * 14);
          for (const b of [0, 0.011, 0.022]) if (t >= b) e += Math.exp(-(t - b) * 300);
          o[i] = (r() * 2 - 1) * e;
        }
      });
      filt(o, bq('bp', 1400, 0.8));
      BUF.clap = toBuf([norm(o, 0.8)]);
    }
    BUF.snap = toBuf([norm(oneShot(0.08, (o, sr, n) => {
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        o[i] = Math.sin(2 * Math.PI * 3300 * t) * Math.exp(-t * 400) + (t > 0.018 ? 0.8 * Math.sin(2 * Math.PI * 4700 * (t - 0.018)) * Math.exp(-(t - 0.018) * 450) : 0);
      }
    }), 0.7)]);
    {
      const o = oneShot(0.2, (o, sr, n) => {
        const r = rng(31);
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          o[i] = (r() * 2 - 1) * (Math.exp(-t * 120) + (t > 0.055 ? 0.7 * Math.exp(-(t - 0.055) * 160) : 0)) + 0.3 * Math.sin(2 * Math.PI * 120 * t) * Math.exp(-t * 40);
        }
      });
      filt(o, bq('hp', 1200, 0.7));
      BUF.shutter = toBuf([norm(o, 0.7)]);
    }
    BUF.boom = toBuf([norm(oneShot(3.0, (o, sr, n) => {
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, f = 30 + 26 * Math.exp(-t * 1.4);
        ph += (2 * Math.PI * f) / sr;
        const e = Math.min(1, t * 200) * Math.exp(-t * 1.3);
        o[i] = Math.tanh(1.8 * Math.sin(ph)) * e + 0.15 * Math.sin(2 * ph) * e;
      }
    }), 0.95)]);
    {
      const o = oneShot(1.8, (o, sr, n) => {
        const r = rng(41);
        for (let i = 0; i < n; i++) o[i] = (r() * 2 - 1) * Math.exp((-i / sr) * 3.5);
      });
      filt(o, bq('lp', 5200, 0.6));
      BUF.crash = toBuf([norm(o, 0.6)]);
    }
    BUF.glitch = toBuf([norm(oneShot(0.5, (o, sr, n) => {
      const r = rng(51);
      let v = 0, hold = 0, gate = 1;
      for (let i = 0; i < n; i++) {
        if (hold-- <= 0) { v = r() * 2 - 1; hold = 20 + Math.floor(r() * 380); if (r() < 0.25) gate = 1 - gate; }
        o[i] = Math.round(v * gate * 8) / 8 * (1 - i / n);
      }
    }), 0.6)]);
    BUF.types = [0, 1, 2, 3, 4, 5].map((k) => {
      const o = oneShot(0.03, (o, sr, n) => {
        const r = rng(60 + k);
        for (let i = 0; i < n; i++) o[i] = (r() * 2 - 1) * Math.exp((-i / sr) * 900);
      });
      filt(o, bq('bp', 2600 + k * 380, 2));
      return toBuf([norm(o, 0.5)]);
    });
    {
      // a felt marker across paper: pink-ish noise through a band that slides up
      const sr = SR(), n = Math.floor(sr * 0.5), o = noise(n, 71);
      const st = [0, 0, 0, 0];
      for (let b = 0; b < n; b += 64) {
        const t = b / n, seg = o.subarray(b, Math.min(n, b + 64));
        filt(seg, bq('bp', 1800 + 1400 * t, 1.4), st);
        const env = Math.min(1, t / 0.06) * (t > 0.46 ? Math.max(0, 1 - (t - 0.46) / 0.54) : 1);
        for (let i = 0; i < seg.length; i++) seg[i] *= env;
      }
      BUF.marker = toBuf([norm(o, 0.6)]);
    }
    BUF.noise = toBuf([noise(SR() * 2, 81), noise(SR() * 2, 82)]);
    {
      // brown noise room tone
      const n = SR() * 4, r = rng(91), o = new Float32Array(n);
      let b = 0;
      for (let i = 0; i < n; i++) { b = (b + 0.02 * (r() * 2 - 1)) * 0.996; o[i] = b; }
      BUF.room = toBuf([norm(fades(o, 0.05, 0.05), 0.6)]);
    }
    {
      // fluorescent hum: 100 Hz and its harmonics, a whole number of cycles so it loops clean
      const sr = SR(), n = sr, o = new Float32Array(n);
      for (let h = 1; h <= 18; h++) {
        const a = (h % 2 ? 1 : 0.55) * Math.pow(h, -1.05);
        for (let i = 0; i < n; i++) o[i] += a * Math.sin((2 * Math.PI * 100 * h * i) / sr);
      }
      BUF.hum = toBuf([norm(o, 0.6)]);
    }
    // instruments
    INST.pluck = [ks(50, 2.4, 0.55, 1), ks(62, 2.2, 0.6, 2), ks(74, 1.8, 0.65, 3)];
    INST.marimba = [additive(60, 1.6, MARIMBA, 0.15, 4), additive(72, 1.4, MARIMBA, 0.15, 5)];
    INST.bell = [additive(72, 4.2, BELL, 0, 6), additive(84, 3.6, BELL, 0, 7)];
    INST.bass = [ks(38, 2.6, 0.35, 8), ks(45, 2.4, 0.35, 9)];
    {
      const b = INST.bell[0].buf, d = b.getChannelData(0).slice().reverse();
      BUF.rbell = toBuf([d]);
    }
  }

  function makeIR(sec, decay, seed) {
    const sr = SR(), n = Math.floor(sr * sec), pre = Math.floor(sr * 0.02), out = [];
    for (let ch = 0; ch < 2; ch++) {
      const r = rng(seed + ch * 7), o = new Float32Array(n);
      let lp = 0;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / (n - pre), k = 0.62 * Math.exp(-3 * t) + 0.04;
        lp += (r() * 2 - 1 - lp) * k;
        o[i] = lp * Math.exp(-decay * t) * Math.min(1, (i - pre) / (0.01 * sr));
      }
      out.push(norm(o, 0.5));
    }
    return toBuf(out);
  }

  // ---------- graph ----------
  const BASE = { pad: 0.2, padB: 0.13, arp: 0.3, bass: 0.34, kick: 0.62, hat: 0.13, clap: 0.2, shep: 0.16, drone: 0.3, tense: 0.16, hum: 0.05, clock: 0.22, room: 0.06, heart: 0.42, air: 0.12, lead: 0.3 };
  const SEND = { pad: [0.55, 0.05], padB: [0.6, 0], arp: [0.35, 0.22], bass: [0.08, 0], kick: [0.06, 0], hat: [0.1, 0.1], clap: [0.25, 0.05], shep: [0.5, 0.1], drone: [0.4, 0], tense: [0.6, 0.1], hum: [0.05, 0], clock: [0.2, 0], room: [0, 0], heart: [0.15, 0], air: [0.5, 0], lead: [0.55, 0.3] };

  function buildGraph() {
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.005; comp.release.value = 0.22;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -2.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    master.connect(comp); comp.connect(lim); lim.connect(ctx.destination);
    ana = ctx.createAnalyser(); ana.fftSize = 2048; lim.connect(ana);
    bus = ctx.createGain(); bus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
    const rev = ctx.createConvolver();
    rev.buffer = makeIR(3.8, 3.2, 71);
    revIn = ctx.createGain(); revIn.gain.value = 1;
    const revOut = ctx.createGain(); revOut.gain.value = 0.85;
    revIn.connect(rev); rev.connect(revOut); revOut.connect(master);
    // ping-pong delay, dotted eighth, darkened in the loop
    dlyIn = ctx.createGain();
    dlyL = ctx.createDelay(2); dlyR = ctx.createDelay(2);
    const fb = ctx.createGain(); fb.gain.value = 0.34;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
    const pl = ctx.createStereoPanner(); pl.pan.value = -0.7;
    const pr = ctx.createStereoPanner(); pr.pan.value = 0.7;
    const dOut = ctx.createGain(); dOut.gain.value = 0.5;
    dlyIn.connect(dlyL); dlyL.connect(pl); pl.connect(dOut);
    dlyL.connect(dlyR); dlyR.connect(pr); pr.connect(dOut);
    dlyR.connect(lp); lp.connect(fb); fb.connect(dlyL);
    dOut.connect(master); dOut.connect(revIn);
    setDelayTime(90);
    for (const k of Object.keys(BASE)) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(bus);
      const [r, d] = SEND[k];
      if (r) { const s = ctx.createGain(); s.gain.value = r; g.connect(s); s.connect(revIn); }
      if (d) { const s = ctx.createGain(); s.gain.value = d; g.connect(s); s.connect(dlyIn); }
      L[k] = g;
    }
  }
  function setDelayTime(bpm) {
    if (!dlyL) return;
    const t = (60 / bpm) * 0.75;
    dlyL.delayTime.setTargetAtTime(t, ctx.currentTime, 0.05);
    dlyR.delayTime.setTargetAtTime(t, ctx.currentTime, 0.05);
  }

  // ---------- playing ----------
  function play(name, midi, when, gain = 1, pan = 0, dest) {
    const set = INST[name];
    if (!set || !ctx) return;
    let best = set[0];
    for (const s of set) if (Math.abs(s.midi - midi) < Math.abs(best.midi - midi)) best = s;
    const src = ctx.createBufferSource();
    src.buffer = best.buf;
    src.playbackRate.value = mtof(midi) / best.f0;
    const g = ctx.createGain(); g.gain.value = gain;
    const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    src.connect(g); g.connect(p); p.connect(dest || L.arp);
    src.start(Math.max(when, ctx.currentTime));
    src.onended = () => { src.disconnect(); g.disconnect(); p.disconnect(); };
  }
  function shot(buf, when, gain = 1, pan = 0, dest, rate = 1, rev = 0) {
    if (!buf || !ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = gain;
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    src.connect(g); g.connect(p); p.connect(dest || sfxBus);
    let s;
    if (rev) { s = ctx.createGain(); s.gain.value = rev; p.connect(s); s.connect(revIn); }
    src.start(Math.max(when, ctx.currentTime));
    src.onended = () => { src.disconnect(); g.disconnect(); p.disconnect(); if (s) s.disconnect(); };
  }
  // a looping wavetable voice; returns a handle with release()
  function padVoice(name, midi, dest, { gain = 0.3, atk = 1.2, pan = 0, cut = 2600, detune = 0 } = {}) {
    const P = PAD[name];
    if (!P || !ctx) return null;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = P.buf; src.loop = true;
    src.playbackRate.value = (mtof(midi) / P.f0) * Math.pow(2, detune / 1200);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 0.5;
    const g = ctx.createGain(); g.gain.value = 0;
    g.gain.setTargetAtTime(gain, t, atk / 3);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    src.connect(f); f.connect(g); g.connect(p); p.connect(dest);
    src.start(t, Math.random() * P.buf.duration);
    return {
      release(rel = 2.2) {
        const n = ctx.currentTime;
        g.gain.cancelScheduledValues(n);
        g.gain.setValueAtTime(g.gain.value, n);
        g.gain.setTargetAtTime(0, n, rel / 4);
        src.stop(n + rel + 0.2);
        src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); p.disconnect(); };
      },
      cut(v) { f.frequency.setTargetAtTime(v, ctx.currentTime, 0.4); },
    };
  }

  // ---------- harmony ----------
  // each chord: bass, pad voicing, arp tones (low to high)
  const C = (bass, pad, arp) => ({ bass, pad, arp });
  const PROG = {
    minor: [
      C(38, [50, 57, 64, 65, 69], [62, 64, 65, 69, 72, 74, 76, 77]),
      C(34, [46, 53, 57, 62, 65], [58, 62, 65, 69, 70, 74, 77, 81]),
      C(41, [53, 60, 67, 69, 72], [60, 65, 67, 69, 72, 77, 79, 81]),
      C(36, [52, 60, 62, 67, 72], [60, 62, 64, 67, 72, 74, 76, 79]),
    ],
    major: [
      C(38, [50, 57, 61, 64, 66], [62, 64, 66, 69, 73, 74, 76, 78]),
      C(35, [47, 54, 57, 62, 64], [59, 62, 64, 66, 69, 71, 74, 76]),
      C(31, [43, 50, 54, 59, 61], [59, 62, 66, 67, 71, 73, 74, 78]),
      C(33, [45, 52, 57, 62, 64], [57, 62, 64, 69, 71, 74, 76, 81]),
    ],
    still: [C(38, [50, 57, 62, 64, 69], [62, 64, 69, 74, 76, 81, 86, 88])],
    tension: [C(38, [50, 57, 63, 64], [62, 63, 69, 75, 74, 81])],
  };
  A.MOTIF = [69, 74, 76, 81];

  const cue = {};
  const seq = { bpm: 90, step: 0, next: 0, prog: null, chordIdx: -1, voices: [], voicesB: [], arpI: 0, pulseT: [] };
  const DEF = { bpm: 90, prog: null, bars: 1, pad: 0, padB: 0, padT: 'strings', padBT: 'choir', cut: 2400, arp: 0, rate: 0, inst: 'pluck', oct: 0, pat: 'up', bass: 0, bassPat: 'x.......x.......', kick: 0, kickPat: 'x...x...x...x...', hat: 0, hatPat: '..x...x...x...x.', clap: 0, clapPat: '....x.......x...', shep: 0, drone: 0, tense: 0, hum: 0, clock: 0, room: 0, heart: 0, air: 0, lead: 1, fade: 0.8 };

  A.cue = (c) => {
    Object.assign(cue, DEF, c);
    if (!ctx || !A.ok) { pendingCue = { ...cue }; return; }
    const now = ctx.currentTime, tau = cue.fade / 3;
    for (const k of Object.keys(BASE)) {
      const lvl = typeof cue[k] === 'number' ? cue[k] : 0;
      L[k].gain.cancelScheduledValues(now);
      L[k].gain.setTargetAtTime(BASE[k] * lvl, now, Math.max(0.01, tau));
    }
    if (cue.bpm !== seq.bpm) { seq.bpm = cue.bpm; setDelayTime(seq.bpm); }
    if (cue.prog !== seq.prog) { seq.prog = cue.prog; seq.forceChord = true; }
    for (const v of seq.voices.concat(seq.voicesB)) v && v.cut(cue.cut);
  };

  function changeChord(ch) {
    const old = seq.voices.concat(seq.voicesB);
    seq.voices = []; seq.voicesB = [];
    for (const v of old) v && v.release(2.6);
    if (!ch) return;
    ch.pad.forEach((m, i) => {
      const pan = (i / (ch.pad.length - 1) - 0.5) * 0.9;
      seq.voices.push(padVoice(cue.padT, m, L.pad, { gain: 0.32, atk: 1.4, pan, cut: cue.cut, detune: (Math.random() - 0.5) * 8 }));
      if (i % 2 === 0) seq.voicesB.push(padVoice(cue.padBT, m + 12, L.padB, { gain: 0.26, atk: 2, pan: -pan, cut: cue.cut }));
    });
  }

  function scheduleStep(st, t) {
    const s16 = st % 16, bar = Math.floor(st / 16), sd = 60 / seq.bpm / 4;
    const prog = seq.prog ? PROG[seq.prog] : null;
    if (s16 === 0 || seq.forceChord) {
      const idx = prog ? Math.floor(bar / (cue.bars || 1)) % prog.length : -1;
      if (seq.forceChord || idx !== seq.chordIdx) {
        seq.forceChord = false; seq.chordIdx = idx;
        const ch = prog ? prog[idx] : null;
        seq.chord = ch;
        // pads change on time
        const delay = Math.max(0, (t - ctx.currentTime) * 1000);
        setTimeout(() => changeChord(ch), delay);
      }
    }
    const ch = seq.chord;
    const hit = (pat, i) => pat && pat[i] && pat[i] !== '.';
    if (cue.kick > 0 && hit(cue.kickPat, s16)) { shot(BUF.kick, t, 1, 0, L.kick); seq.pulseT.push(t); }
    if (cue.hat > 0 && hit(cue.hatPat, s16)) shot(cue.hatPat[s16] === 'o' ? BUF.hatO : BUF.hat, t, 0.8 + Math.random() * 0.3, 0.2, L.hat);
    if (cue.clap > 0 && hit(cue.clapPat, s16)) shot(BUF.clap, t, 1, -0.1, L.clap);
    if (ch && cue.bass > 0 && hit(cue.bassPat, s16)) play('bass', ch.bass + 12 * (ch.bass < 36 ? 1 : 0), t, 1, 0, L.bass);
    if (ch && cue.arp > 0 && cue.rate > 0) {
      const per = Math.max(1, 4 / cue.rate); // 16th steps per note (rate = notes per beat)
      const sub = cue.rate > 4 ? cue.rate / 4 : 1;
      if (st % per === 0) {
        for (let k = 0; k < sub; k++) {
          const tones = ch.arp, n = tones.length;
          let i = seq.arpI++;
          let idx;
          if (cue.pat === 'updown') { const p = i % (2 * n - 2); idx = p < n ? p : 2 * n - 2 - p; }
          else if (cue.pat === 'random') idx = Math.floor(Math.random() * n);
          else idx = i % n;
          const m = tones[idx] + 12 * cue.oct;
          const vel = (st % 4 === 0 && k === 0 ? 1 : 0.72) * (0.85 + Math.random() * 0.15);
          play(cue.inst, m, t + (k * sd) / sub, vel, ((idx / n) - 0.5) * 0.8);
        }
      }
    }
  }

  // Shepard-Risset: octave-spaced voices that rise forever, faded by a bell over their life
  const SHEP = { f0: mtof(38), K: 6, T: 2.4, next: 0, curve: null, wave: null };
  function shepVoice(t0) {
    const life = SHEP.K * SHEP.T, o = ctx.createOscillator(), g = ctx.createGain();
    o.setPeriodicWave(SHEP.wave);
    o.frequency.setValueAtTime(SHEP.f0, t0);
    o.frequency.exponentialRampToValueAtTime(SHEP.f0 * Math.pow(2, SHEP.K), t0 + life);
    g.gain.value = 0;
    g.gain.setValueCurveAtTime(SHEP.curve, t0, life);
    o.connect(g); g.connect(L.shep);
    o.start(t0); o.stop(t0 + life + 0.05);
    o.onended = () => { o.disconnect(); g.disconnect(); };
  }

  const ind = { clock: 0, heart: 0, tickHi: true };
  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime, ahead = now + 0.16;
    if (seq.next < now - 0.2) seq.next = now + 0.05;
    while (seq.next < ahead) {
      scheduleStep(seq.step, seq.next);
      seq.next += 60 / seq.bpm / 4;
      seq.step++;
    }
    if (cue.clock > 0) {
      if (ind.clock < now - 0.2) ind.clock = Math.ceil(now);
      while (ind.clock < ahead) { shot(ind.tickHi ? BUF.tick : BUF.tock, ind.clock, 1, 0.3, L.clock); ind.tickHi = !ind.tickHi; ind.clock += 1; }
    }
    if (cue.heart > 0) {
      if (ind.heart < now - 0.2) ind.heart = now + 0.1;
      while (ind.heart < ahead) { shot(BUF.heart, ind.heart, 1, 0, L.heart); seq.pulseT.push(ind.heart); ind.heart += 1.05; }
    }
    if (cue.shep > 0) {
      if (SHEP.next < now - 0.2) SHEP.next = now + 0.05;
      while (SHEP.next < ahead) { shepVoice(SHEP.next); SHEP.next += SHEP.T; }
    }
    if (seq.pulseT.length > 16) seq.pulseT.splice(0, seq.pulseT.length - 16);
  }

  // always-on beds: started once, heard only when their layer is up
  function startBeds() {
    const loop = (buf, dest, rate = 1, gain = 1) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
      const g = ctx.createGain(); g.gain.value = gain;
      s.connect(g); g.connect(dest); s.start();
    };
    loop(BUF.hum, L.hum);
    loop(BUF.room, L.room);
  }
  let bedsPad = false;
  function startPadBeds() {
    if (bedsPad) return;
    if (!PAD.low || !PAD.warm || !PAD.air || !PAD.strings) return;
    bedsPad = true;
    padVoice('low', 38, L.drone, { gain: 0.5, atk: 0.1, pan: -0.2, cut: 900 });
    padVoice('low', 45, L.drone, { gain: 0.32, atk: 0.1, pan: 0.2, cut: 900 });
    padVoice('warm', 50, L.drone, { gain: 0.22, atk: 0.1, cut: 1400 });
    padVoice('air', 57, L.air, { gain: 0.4, atk: 0.1, pan: -0.4, cut: 5000 });
    padVoice('air', 64, L.air, { gain: 0.3, atk: 0.1, pan: 0.4, cut: 5000 });
    padVoice('strings', 62, L.tense, { gain: 0.3, atk: 0.1, pan: -0.3, cut: 2200, detune: -6 });
    padVoice('strings', 63, L.tense, { gain: 0.24, atk: 0.1, pan: 0.3, cut: 2200, detune: 6 });
    padVoice('low', 38, L.tense, { gain: 0.4, atk: 0.1, cut: 600 });
  }

  // ---------- public ----------
  A.start = () => {
    if (ctx) { if (ctx.state !== 'running') ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
      buildGraph();
      buildDrums();
      SHEP.curve = new Float32Array(256).map((_, i) => 0.22 * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 255)));
      SHEP.wave = ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0]), new Float32Array([0, 1, 0.28, 0.08]));
      startBeds();
      A.ok = true;
      A.ctx = ctx;
      setInterval(tick, 25);
      document.addEventListener('visibilitychange', () => {
        if (!ctx) return;
        if (document.hidden) ctx.suspend().catch(() => {});
        else ctx.resume().catch(() => {});
      });
      if (pendingCue) { const c = pendingCue; pendingCue = null; A.cue(c); }
      // wavetables, one per slice, so the first slides stay smooth
      const order = ['low', 'air', 'warm', 'strings', 'choir', 'glass'];
      const next = () => {
        const k = order.shift();
        if (!k) return;
        try { PAD[k] = PAD_RECIPES[k](); } catch (e) { /* that pad stays silent */ }
        startPadBeds();
        if (seq.chord && (k === cue.padT || k === cue.padBT)) seq.forceChord = true;
        setTimeout(next, 40);
      };
      setTimeout(next, 120);
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch (e) {
      // a half-built graph must not take the deck down: go silent instead
      console.warn('audio off:', e && e.message);
      A.ok = false;
      try { ctx && ctx.close(); } catch (e2) { /* already closed */ }
      ctx = null;
      A.ctx = null;
    }
  };
  A.setMuted = (m) => {
    muted = m; A.muted = m;
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.08);
  };
  A.now = () => (ctx ? ctx.currentTime : 0);
  // next point on the 16th grid (or now, when nothing plays)
  A.q = (div = 4) => {
    if (!ctx) return 0;
    const sd = 60 / seq.bpm / div, now = ctx.currentTime + 0.02;
    if (!cue.rate && !cue.kick && !cue.bass) return now;
    const base = seq.next - Math.ceil((seq.next - now) / sd) * sd;
    let t = base;
    while (t < now) t += sd;
    return t;
  };
  A.chordTone = (i) => {
    const ch = seq.chord || PROG.major[0];
    return ch.arp[((i % ch.arp.length) + ch.arp.length) % ch.arp.length];
  };
  A.pulse = () => {
    if (!ctx) return 0;
    const now = ctx.currentTime;
    let p = 0;
    for (const t of seq.pulseT) if (t <= now) p = Math.max(p, Math.exp(-(now - t) * 7));
    // a hit scheduled for later (a landing boom) must not count until it sounds
    const dh = now - lastHit;
    return Math.max(p, dh >= 0 ? Math.exp(-dh * 5) * 0.8 : 0);
  };
  A.note = (inst, midi, { when, gain = 0.8, pan = 0, layer = 'lead' } = {}) => {
    if (!A.ok || !ctx) return;
    play(inst, midi, when ?? A.q(4), gain, pan, L[layer]);
  };
  A.motif = (when, inst = 'bell') => {
    if (!A.ok || !ctx) return;
    const t = when ?? ctx.currentTime + 0.05;
    A.MOTIF.forEach((m, i) => {
      play(inst, m, t + [0, 0.2, 0.4, 0.72][i], 0.9, (i - 1.5) * 0.25, L.lead);
      play('pluck', m - 12, t + [0, 0.2, 0.4, 0.72][i], 0.35, 0, L.lead);
    });
  };
  // one call per sound effect
  A.sfx = (name, o = {}) => {
    if (!A.ok || !ctx || ctx.state !== 'running') return;
    const t = o.when ?? ctx.currentTime + 0.01, g = o.gain ?? 1, pan = o.pan ?? 0;
    switch (name) {
      case 'snap': shot(BUF.snap, t, 0.55 * g, pan, sfxBus, o.rate ?? 1, 0.2); break;
      case 'lock': {
        shot(BUF.snap, t, 0.45 * g, pan, sfxBus, 1, 0.2);
        play('marimba', A.chordTone(o.i ?? 0) + 12, t, 0.7 * g, pan, L.lead);
        break;
      }
      case 'ping': play('bell', o.midi ?? 86, t, 0.7 * g, pan, L.lead); break;
      case 'shutter': shot(BUF.shutter, t, 0.45 * g, pan, sfxBus, 1, 0.1); break;
      case 'tick': shot(BUF.tick, t, 0.5 * g, pan, sfxBus); break;
      case 'type': shot(BUF.types[(Math.random() * 6) | 0], t, 0.35 * g, (Math.random() - 0.5) * 0.3, sfxBus, 0.9 + Math.random() * 0.2); break;
      case 'marker': shot(BUF.marker, t, 0.7 * g, pan, sfxBus, 1, 0.15); break;
      case 'glitch': shot(BUF.glitch, t, 0.55 * g, pan, sfxBus, 1, 0.1); break;
      case 'boom': shot(BUF.boom, t, 0.9 * g, 0, sfxBus, 1, 0.3); lastHit = t; break;
      case 'kick': shot(BUF.kick, t, 0.9 * g, 0, sfxBus); lastHit = t; break;
      case 'reverse': shot(BUF.rbell, t, 0.6 * g, 0, sfxBus, o.rate ?? 1, 0.5); break;
      case 'ticks': {
        const n = o.n ?? 14, d = o.dur ?? 0.6;
        for (let i = 0; i < n; i++) shot(BUF.types[i % 6], t + (d * i) / n + Math.random() * 0.01, 0.3 * g, (Math.random() - 0.5) * 1.2, sfxBus, 1.1 + Math.random() * 0.5);
        break;
      }
      case 'slam': {
        shot(BUF.kick, t, 1 * g, 0, sfxBus); shot(BUF.boom, t, 0.8 * g, 0, sfxBus, 1, 0.2); shot(BUF.crash, t, 0.35 * g, 0, sfxBus, 1, 0.4);
        A.duck(0.35, 0.6); lastHit = t; break;
      }
      case 'whoosh': whoosh(t, o); break;
      case 'drop': {
        whoosh(t, { dur: 1.5, from: 3400, to: 1800, back: 160, gain: 0.7 });
        shot(BUF.boom, t + 1.05, 1 * g, 0, sfxBus, 1, 0.45); lastHit = t + 1.05; break;
      }
      case 'riser': riser(t, o.dur ?? 3, g); break;
      default: break;
    }
  };
  function whoosh(t, { dur = 0.9, from = 300, to = 2600, back = 500, gain = 0.5, pan = [-0.6, 0.6] } = {}) {
    if (!Array.isArray(pan)) pan = [Math.max(-1, pan - 0.4), Math.min(1, pan + 0.4)];
    const src = ctx.createBufferSource(); src.buffer = BUF.noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
    const g = ctx.createGain(); g.gain.value = 0;
    const p = ctx.createStereoPanner();
    const peak = t + dur * 0.45;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, peak); f.frequency.exponentialRampToValueAtTime(back, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, peak); g.gain.linearRampToValueAtTime(0, t + dur);
    p.pan.setValueAtTime(pan[0], t); p.pan.linearRampToValueAtTime(pan[1], t + dur);
    src.connect(f); f.connect(g); g.connect(p); p.connect(sfxBus);
    const s = ctx.createGain(); s.gain.value = 0.3; p.connect(s); s.connect(revIn);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
    src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); p.disconnect(); s.disconnect(); };
  }
  function riser(t, dur, gain) {
    const src = ctx.createBufferSource(); src.buffer = BUF.noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.Q.value = 2;
    const g = ctx.createGain(); g.gain.value = 0;
    f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32 * gain, t + dur * 0.95); g.gain.linearRampToValueAtTime(0, t + dur + 0.04);
    src.connect(f); f.connect(g); g.connect(sfxBus);
    const s = ctx.createGain(); s.gain.value = 0.4; g.connect(s); s.connect(revIn);
    src.start(t); src.stop(t + dur + 0.1);
    const o = ctx.createOscillator(); o.type = 'triangle';
    const og = ctx.createGain(); og.gain.value = 0;
    o.frequency.setValueAtTime(mtof(50), t); o.frequency.exponentialRampToValueAtTime(mtof(74), t + dur);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.07 * gain, t + dur * 0.95); og.gain.linearRampToValueAtTime(0, t + dur + 0.04);
    o.connect(og); og.connect(sfxBus); og.connect(s);
    o.start(t); o.stop(t + dur + 0.1);
    src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); s.disconnect(); o.disconnect(); og.disconnect(); };
  }
  A.duck = (amount = 0.4, dur = 0.5) => {
    if (!ctx) return;
    const n = ctx.currentTime;
    bus.gain.cancelScheduledValues(n);
    bus.gain.setValueAtTime(bus.gain.value, n);
    bus.gain.linearRampToValueAtTime(amount, n + 0.02);
    bus.gain.setTargetAtTime(1, n + 0.05, dur / 3);
  };
  // render check for tests: the peak and RMS of what the master is about to play is not observable here,
  // so expose the live state instead
  A.state = () => ({ ctx: ctx ? ctx.state : 'none', pads: Object.keys(PAD), bpm: seq.bpm, prog: seq.prog, step: seq.step });
  // what the speakers get right now: RMS and peak of the limiter's output (used by the tests)
  A.level = () => {
    if (!ana) return { rms: 0, peak: 0 };
    const d = new Float32Array(ana.fftSize);
    ana.getFloatTimeDomainData(d);
    let s = 0, p = 0;
    for (let i = 0; i < d.length; i++) { s += d[i] * d[i]; p = Math.max(p, Math.abs(d[i])); }
    return { rms: Math.sqrt(s / d.length), peak: p };
  };
})();
