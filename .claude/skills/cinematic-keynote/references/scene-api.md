# Scene API

Contents: the slide markup, the scene object, helpers (`QX.h`), engine functions, the camera, labels,
the point field, sound, a set of your own, the stage and its units.

Everything hangs off one global, `QX`. In `scenes.js`:

```js
const { $, $$, clamp, lerp, E, now } = QX.util;
const S = QX.S, W = QX.world, F = QX.field, A = QX.audio;
const { add, on, narrow, set, land, at, slotOf, dust, lattice, orbit, arrive, cameFrom, MINOR, MAJOR, GROOVE } = QX.h;
```

## The slide markup

```html
<section class="slide" data-scene="stairs" aria-label="A number as a staircase">
  <div class="tl"><h2 class="h1 sw" data-h></h2></div>          <!-- headline from the script -->
  <p class="fact" data-b="1">Appears at build step 1.</p>
  <p class="lead" data-x="2">Leaves at build step 2.</p>
  <span class="tag" data-m="16">Now</span>                        <!-- pinned to the 3D world by the scene -->
  <p class="src">Source of the number, on the same slide.</p>
</section>
```

- `data-h`: filled with the next headline of this scene from the script. Add `sw` for the masked
  word-rise entrance.
- `data-b="N"` / `data-x="N"`: appear at / leave at build step N (0 is the first).
- Entrances: a headline with `sw` rises as its scene lands (the engine delays it to the end of the
  zoom), and what is on at the arriving step fades up with it. To time something *inside* a step, use
  the timed reveals of `cards.css` (`.seq`, a meter's `--d`) or `QX.later` in the scene.
- Type scale: `.mega` (the one sentence), `.big`, `.h1`, `.h2`, `.lead`; `.mono` for data.
- Layout helpers: `.tl` (top left block), `.center` (centred), `.low` (bottom left over a dark
  foreground), `.split` + `.split-text` + `.split-fig` (text left, 3D picture right), `.src` (source
  line at the bottom), `.plate` (ink plate under words on a busy picture), `.tag` (a small label).
- Information cards (`cards.css`): `.cards` + `.card` for a number, a list (`.rows`), bars (`.meter`),
  a process (`.cards.flow`), a quotation (`.quote`), a command (`.term`). See `set-pieces.md`.
- `.p3d` on a parent and `.d3` on a panel make a DOM panel enter through real perspective.
- All sizes are stage units: `calc(var(--u) * 40)`. `html.st-narrow` is set on tall or narrow
  screens; `html.has3d` when the 3D world is running.

## The scene object

```js
add({
  id: 'stairs',                 // matches layout: in the script and data-scene on the slide
  sets: ['bars', 'ground'],     // 3D sets shown while this scene is on
  cue: { ...MINOR, pad: 0.7 },  // sound: one object, or an array with one per build step, or (step) => object
  ownCam: true,                 // the scene drives the camera (otherwise it flies home on arrival)
  keepCam: false,               // keep the previous scene's camera function running
  cine: true,                   // letterbox bars
  span: 2000,                   // shadow reach around the camera target (default 1700)
  drift: 1,                     // how much the camera sways with the pointer and time (0 = locked)
  fieldAlpha: 1,                // opacity of the point field in this scene (0 hides it)
  fieldLock: false,             // the field is part of this scene's picture (scales with it in a zoom)
  glowPoints: 0.3,              // let the field's points glow in this scene (rain, lit windows); 0 by default
  shift(step) { return [x, y]; },      // move the 3D picture's centre on screen, in stage units (y down)
  init() {},                    // once, after the DOM is ready: find elements, register labels
  enter(dir, step) {},          // arriving (dir 1 forward, -1 back), at this step. Place sets, start the camera
  step(n, prev) {},             // a build step. prev is -1 on arrival, so "if (prev < 0) return" skips entry
  update(lt, dt, t) {},         // every frame while on screen: lt seconds since entry, dt frame time
  leave() {},                   // leaving: stop what you started
  layout() {},                  // the window changed size: re-place things (check on(this))
  focus() { return at(el); },   // zoom-in leaves through this point: stage [x, y], or { w: [x, y, z] } in the world
  anchor() { return at(el); },  // zoom-out arrives by shrinking the old scene into this point
});
```

The engine fills in from the script: `steps`, `auto` (durations), `notes`, `narration` (the spoken
lines), `transIn`, `title`, `heads`, `bg`, and sets `el` (the slide element).

Rules that prevent the usual bugs:

- `enter` must be able to start the scene **at any step** (going back, the overview, a link): set the
  3D state for `step` instantly there, and animate only in `step(n, prev)` when `prev >= 0`.
- Timers: use `QX.later(ms, fn)`, never `setTimeout`. They belong to the scene and are cleared when it
  leaves. A callback scheduled in `enter` for "when the intro finishes" must check the step is still
  the one it was written for (`if (!on(this) || QX.deck.step !== 0) return;`): presenters press early.
- A transition takes time to land. `land()` is the milliseconds left; start intro motion at
  `QX.later(land() + 100, ...)` and sounds on the audio clock (`{ when: A.now() + land() / 1000 }`).
- 3D can be off (old device, no WebGL2). `set(name)` returns null and `W.ok` is false: guard every use,
  and make sure the slide still says what it has to say in plain type.
- A film is rendered on a virtual clock. Everything the kit gives you follows it: `now()`, `QX.later`,
  `QX.tw`, springs, `update(lt, dt, t)`, CSS transitions and animations, the audio clock. Do not read
  `Date.now()` or `performance.now()` for motion, do not animate with a `<video>` element or a GIF,
  and do not load anything mid-scene. `QX.film` is true while a film is rendered: use it to compose
  frame 0 (a title that flies in for a live audience already stands in a film).

## Helpers: `QX.h`

| Helper | Does |
|---|---|
| `add(scene)` | register a scene |
| `on(scene)` | true while that scene is on screen |
| `narrow()` | a tall or narrow stage: lay out differently |
| `set(name)` | the 3D set, or null when 3D is off |
| `land()` | ms until the running transition lands |
| `at(el, fx, fy)` | a point inside an element as a stage point, for `focus` / `anchor` |
| `slotOf(el)` | `[cx, cy, w, h]` of an element in world units (y up), to put a 3D picture on it |
| `dust(count)`, `lattice()` | two quiet point-field backgrounds |
| `orbit(a0, amp, R, h, c, speed)` | a camera function swaying on a circle of radius R at height h around c |
| `arrive(start, hero, dur, ease)` | fly to `start` while the transition lands, then on to `hero`. A pose is `[eye, target]` |
| `cameFrom()` | id of the scene we are arriving from |
| `MINOR`, `MAJOR`, `GROOVE` | starting points for cues |

## Engine functions

| Call | Does |
|---|---|
| `QX.tw(obj, { key: to }, { dur, ease, delay, onDone })` | tween numeric fields of any object (the camera, your own state). Eases: `lin in out inOut outQuart inOutQuart inOutSine outBack outExpo inExpo inOutExpo` or a function |
| `QX.twKill(obj)` | stop its tweens |
| `QX.later(ms, fn)` | a timer that dies with the scene |
| `QX.count(el, to, { from, dur, fmt })` | count a number up in an element |
| `QX.type(el, text, { cps, sound, onDone })` | type text into an element |
| `QX.fx.flash(alpha, colour)`, `QX.fx.glitch(ms)`, `QX.fx.punch(el)` | a full-screen flash, a glitch, a quick scale punch on an element |
| `QX.cap(host)`, `QX.capTo(cap, target, pad)` | a capture frame (four brackets) inside a slide, moved onto an element |
| `QX.box(el)` | an element's box in stage units from the stage centre: `{ x, y, w, h, cx, cy, r, b }` (y down) |
| `QX.ndcBox(el, pad)`, `QX.ndcUnion(els, pad)` | boxes in clip space for `F.mask` |
| `QX.deck` | `{ i, step, auto, trans }`: where the talk is |
| `QX.next()`, `QX.prev()`, `QX.goTo(i, { type, step, force })` | navigation (the checker uses these) |
| `QX.pal` | the theme: `ink white paper accent accentPress g[0..5] bad good floor floorLine fontDisplay` |
| `QX.RM` | the viewer asked for reduced motion |
| `QX.film` | a film is being rendered (set by `render-film.mjs`) |

## The camera: `W`

A pose is an eye and a target, each `[x, y, z]`.

| Call | Does |
|---|---|
| `W.camSet(eye, target)` | jump |
| `W.fly(eye, target, dur, ease, delay)` | fly there |
| `W.home(dur)` | back to `[0, 0, 1500]` looking at the origin (the pose DOM-aligned 3D needs) |
| `W.camFn(fn, blend)` | drive the camera every frame: `fn(t) => ({ e, c })`. `blend` seconds to ease in. `W.camFn(null)` stops it |
| `W.route([[seconds, eye, target], ...], blend)` | one smooth flight through several poses, at rest at both ends |
| `W.shiftTo(x, y, dur)` | move the picture's centre on screen (stage units, y down) without changing the view |
| `W.shake(amount)`, `W.kick(k)` | an impact shake; a short lens punch |
| `QX.tw(W.cam, { vertigo: 0.58 }, { dur: 3 })` | dolly zoom: below 1 narrows the lens while the camera pulls back so the subject keeps its size and depth flattens. The engine eases it back to 1 on every scene change |
| `QX.tw(W.cam, { roll: 0.045 }, { dur: 3 })` | bank the camera (radians) |
| `W.project(x, y, z)` | world point to screen pixels `{ x, y, behind }` |
| `W.place(name, x, y, z)` | put a set somewhere |
| `W.lightSpan(R)` | shadow reach (the scene's `span` sets it) |
| `W.glow(k, seconds)` | the amount of glow: 1 is the deck's normal glow, 0 none, above 1 for an impact. Only with `W.opts.glow` set (see `companions.md`, "What glows") |
| `W.quality` | `{ level }`: 0 full, 1 one device pixel and a smaller shadow map, 2 no glow, 3 no shadows. The world lowers it by itself when frames run slow |

To line 3D up with DOM (a 3D frame around DOM text, a picture in a DOM slot), use the home pose: there
a world point `(x, y, 0)` is the stage point `x` right and `y` up from the centre.

## Labels: DOM text pinned to the world

```js
init() {
  W.label(this.el, $('.cn1', this.el), () => { const s = set('canyon'); return s ? [x, y, z] : null; }, { ax: '-100%', ay: '-100%' });
}
```

The engine moves the element to that world point every frame while the scene is on. `ax` / `ay` say
which part of the label sits on the point (`-50%` centre, `0%` left or top edge, `-100%` right or
bottom edge). Give labels the `.tag` class (an ink plate) so they read over anything.

## The point field: `F`

32,768 square points behind and around the sets. One call changes its formation, and the points travel
there:

```js
F.go('dust', { count: 7000, speed: 0.05, amp: 12 }, { dur: 2, stagger: 0.7 });
```

| Formation | Parameters | Use |
|---|---|---|
| `none` | | no points |
| `dust` | `count, speed, amp, bright` | a quiet starfield; the default background of a 3D scene |
| `lattice` | `gap, tone, size` | a calm grid of dots for flat scenes |
| `rain` | `speed, max` | columns falling: code, data, a storm |
| `implode` | `cx, cy, size` | everything rushes to one point: before a reveal |
| `ring` | `r0, r1` | a ring opening outwards: after a reveal |
| `windows` | | the lit windows of the city set |

Options: `dur` seconds, `stagger` (0 all together, 1 one after another), `arc` (how far points swing
out on the way). `F.mask = QX.ndcBox(el, 50)` keeps points out from behind a block of text;
`F.travel += speed * dt` in `update` flies through the field.

## Sound: `A`

A cue describes the music of a scene or step; the engine cross-fades to it. Levels are 0..1.

```js
cue: { bpm: 90, prog: 'minor', pad: 0.7, padB: 0.3, drone: 0.4,
       arp: 0.6, rate: 4, inst: 'pluck', bass: 0.5, bassPat: 'x.......x.......',
       kick: 0.5, kickPat: 'x...x...x...x...', hat: 0.3, clap: 0.3, shep: 0.5, fade: 0.8 }
```

| Field | Meaning |
|---|---|
| `bpm`, `prog` | tempo; chord progression `'minor'`, `'major'` or `'still'` (one held chord) |
| `pad`, `padB` | two sustained layers (`padT` / `padBT` choose the timbre: `strings choir warm low glass air`) |
| `arp`, `rate`, `inst`, `oct`, `pat` | an arpeggio: level, notes per beat (1, 2, 4, 8), instrument `pluck marimba bell`, octave shift, pattern `up updown random` |
| `bass`, `bassPat` | bass level and a 16-step pattern (`x` hit, `.` rest) |
| `kick`, `hat`, `clap` + `kickPat`, `hatPat`, `clapPat` | drums |
| `shep` | an endlessly rising tone: tension, acceleration |
| `drone`, `tense`, `air` | a low drone, a dissonant layer, breath |
| `heart` | a heartbeat: the quiet before a question |
| `hum`, `clock`, `room` | a dull office: strip lights, a clock, room tone |
| `fade` | seconds to cross-fade into this cue |

One-shots: `A.sfx(name, { gain, when, pan, ... })` with `snap lock ping shutter tick type marker glitch
boom kick reverse ticks slam whoosh drop riser`. `whoosh` takes `{ dur, from, to, back }` (filter sweep
in Hz), `riser` `{ dur }`, `ticks` `{ n, dur }`, `ping` `{ midi }`, `lock` `{ i }` (a chord tone).
`A.note(inst, midi, { when, gain, pan })` plays one note; `A.chordTone(i)` is a note that fits the
current chord; `A.motif(when)` plays the deck's four-note signature (`A.MOTIF`, change it per brand);
`A.now()` is the audio clock.

Schedule anything that must land with a transition on the audio clock (`when: A.now() + seconds`),
not with a scene timer: scene timers are cleared when the old scene leaves.

## A set of your own

A set is `{ group, update?(dt, t), fade?(v) }`. Most are a `W.BoxSet`: up to a few thousand boxes drawn
in one call, each with springs on position and size.

```js
W.define('queue', () => {
  const n = 40, s = new W.BoxSet(n, { fog: [2800, 8000, 5], k: 90, zeta: 0.6 });
  for (let i = 0; i < n; i++) s.put(i, (i - n / 2) * 30, 0, 0, 22, 22, 22, W.BT.mid);   // x, y (base), z, w, h, d, tone
  s.serve = (count) => { for (let i = 0; i < n; i++) s.to(i, { h: i < count ? 120 : 22, tone: i < count ? W.BT.white : W.BT.mid }, i * 0.02); };
  return s;
});
```

- `put(i, x, y, z, w, h, d, tone)` sets a box at once; `to(i, { x, y, z, w, h, d, tone }, delay)` sends it
  there on a spring (`k` stiffness, `zeta` damping: 0.5 bouncy, 0.8 calm); `snap()` jumps to the targets.
- Tones (`W.BT`): `dark mid light white accent bad paper ink g600`. Colours come from the theme. Use
  `accent` for exactly one thing. With the glow on, `accent` and `bad` boxes are the ones that shine.
- Before writing a shader, an effect or anything beyond boxes, load the matching `threejs-*` companion
  skill and read `companions.md`: those skills teach a newer three.js than the kit runs, and that page
  has the translation.
- `fog: [near, far, steps]` fades boxes to the ground colour with distance.
- For per-frame motion of thousands of boxes (a sea, a swarm) write the instance matrices yourself in
  `update(dt, t)`, as the `wave` set does, instead of springs.
- Anything else three.js can draw is allowed: build it, put it in a `group`, give it lit materials
  with `W.litMaterial(uFade, fog, colour)` so it takes the same light and fog, and return
  `{ group, fade(v) { uFade.value = v; } }`. `W.THREE` is the library.
- Keep sets to a few thousand boxes. The world lowers its own quality on slow machines, but a set
  that needs 20,000 shadow-casting boxes will not be smooth anywhere.

## The stage and its units

The stage is 1920 x 1080 units on a wide screen and reflows down to 1080 units wide on a tall one
(`QX.S.sw`, `QX.S.sh`); `--u` is one unit in pixels. DOM positions from `QX.box` are measured from the
stage centre with y down; world coordinates have y up. `at()` and `slotOf()` convert for you.
