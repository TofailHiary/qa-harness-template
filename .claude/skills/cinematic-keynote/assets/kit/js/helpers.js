/* Cinematic keynote kit: helpers for writing scenes (QX.h). Loaded after world.js and audio.js, before
   scenes.js. Nothing here knows about any one deck. */
(() => {
  'use strict';
  const QX = window.QX;
  const { now } = QX.util;
  const S = QX.S, W = QX.world, F = QX.field;
  const H = (QX.h = {});

  // register a scene
  H.add = (sc) => QX.scenes.push(sc);
  // is this scene the one on screen
  H.on = (sc) => !!sc.el && sc.el.classList.contains('active');
  // a tall or narrow stage (phones, portrait): scenes lay themselves out differently
  H.narrow = () => S.sw < 1300;
  // a 3D set by name, or null when 3D is off (always check before using it)
  H.set = (n) => (W && W.ok ? W.get(n) : null);
  // the id of the scene we are arriving from, during a transition
  H.cameFrom = () => (QX.deck.trans && QX.deck.trans.from ? QX.deck.trans.from.id : null);
  // milliseconds until the running transition lands (0 when there is none)
  H.land = () => QX.land();
  // a point inside an element, in stage units from the stage's top left: the form focus() and anchor() return
  H.at = (el, fx = 0.5, fy = 0.5) => { const b = QX.box(el); return [b.x + b.w * fx + S.sw / 2, b.y + b.h * fy + S.sh / 2]; };
  // [centre x, centre y (y up), width, height] of an element in world units: where a 3D picture should sit
  H.slotOf = (el) => { const b = QX.box(el); return [b.cx, -b.cy, b.w, b.h]; };

  // two quiet backgrounds for the point field
  H.lattice = (dur = 2) => F.go('lattice', { gap: 72, tone: 1, size: 3 }, { dur, stagger: 0.8 });
  H.dust = (count = 7000) => F.go('dust', { count, speed: 0.05, amp: 12 }, { dur: 2, stagger: 0.7 });

  // a camera that sways on a circle around c: pass it to W.camFn
  H.orbit = (a0, amp, R, h, c, speed = 0.22) => {
    const t0 = now();
    return (t) => { const a = a0 + Math.sin((t - t0) * speed) * amp; return { e: [c[0] + Math.sin(a) * R, c[1] + h, c[2] + Math.cos(a) * R], c }; };
  };
  // fly to a start pose while the transition lands, then on to the hero pose. A pose is [eye, target].
  H.arrive = (start, hero, dur = 3.2, ease = 'inOut') => {
    if (!W.ok) return;
    const L = QX.land();
    if (L > 0) W.fly(start[0], start[1], L / 1000, 'inOut'); else W.camSet(start[0], start[1]);
    QX.later(L + 30, () => W.fly(hero[0], hero[1], dur, ease));
  };

  // three starting points for a scene's sound cue: spread one and override what you need
  H.MINOR = { bpm: 90, prog: 'minor' };
  H.MAJOR = { bpm: 100, prog: 'major' };
  H.GROOVE = { ...H.MAJOR, pad: 0.55, padB: 0.25, arp: 0.5, rate: 4, inst: 'marimba', bass: 0.55, bassPat: 'x.....x...x.....', kick: 0.55, kickPat: 'x.......x.......', hat: 0.35, hatPat: '..x...x...x...x.', clap: 0.3, clapPat: '....x.......x...', air: 0.2 };
})();
