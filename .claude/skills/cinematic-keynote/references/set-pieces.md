# Set-pieces: the built-in pictures

A scene lists the sets it needs (`sets: ['bars', 'ground']`); the world builds each once, the first
time it is used, and shows only the sets of the current scene. Get one with `set('name')` from
`QX.h` (it returns `null` when 3D is off, so always check). Options are read when the set is built:
set `W.opts.<name>` at the top of `scenes.js`, before any scene runs.

World units are stage units: from the home camera `[0, 0, 1500]` looking at `[0, 0, 0]`, one unit at
z = 0 is one stage unit on a 1920 x 1080 stage. x right, y up, z towards the camera. Positions of
boxes are the centre of their **base** (y is the bottom).

Contents: ground, words, bars, grid100, clusters, units, wave, canyon, screens, city, sheets (all
3D), then information cards (flat panels for facts), then combining and sharing sets.

## ground

A lit floor that takes shadows, ruled with thin lines. Place it at the height your scene stands on:
`W.place('ground', 0, FLOOR, 0)`. Keep one floor height for the whole deck (the starter uses -330) so
the ground does not jump between scenes that share it. `W.sets.ground.fade(0..1)` fades it.

## words: a line of type built from cubes

Options: `W.opts.words = { wide: ['TWO LINES', 'FOR A WIDE SCREEN'], tall: ['FOUR', 'SHORT', 'LINES', 'FOR A PHONE'] }`.
Capitals read best. About 14 characters per line; the longer the line, the further back the camera
must stand (the starter's `wordsCam` shows the distances).

| Call | Effect |
|---|---|
| `m.mode(narrow())` | choose the tall or wide setting (call before `assemble`) |
| `m.assemble(cx, cy, instant)` | stand the words centred at (cx, cy); cubes fly in unless `instant` |
| `m.size` | `[width, height]` of the current setting, to place it on the floor: `FLOOR + m.size[1] / 2 + 8` |
| `m.cube(x, y, edge, instant, z)` / `m.hideCube()` | the one accent cube (index 0); `m.spin = true` turns it |
| `m.fill(rects, grain, depth)` | the cubes leave the words and fill flat rectangles `[x, y, w, h]` (y up): a frame, a blocky logo, bars |
| `m.lock([x0, y0, x1, y1], arm, thickness)` | `fill` for a capture frame: four corner brackets |
| `m.hideText()` | put all the cubes away |
| `m.snap()` | jump to the targets at once (use after `fill` when entering a scene at a later step) |

Shown in the starter by `title` (assemble, the cube) and `close` (lock into a frame around the last
line). To end on a logo, call `fill` with the logo's rectangles measured from the flat DOM logo
(`QX.box(el)` gives stage units), then show the DOM logo on top once the cubes have landed.

## bars: a chart you can walk beside

Options: `W.opts.bars = { n: 24, now: 16, height: (i, n) => 0..1 }`. `n` bars, a height curve as a
fraction of the full height, and the index of the "now" bar: bars after it are the forecast.

| Call | Effect |
|---|---|
| `b.layout({ x0, x1, base, H })` | geometry: left and right ends, floor height, full height |
| `b.xOf(i)`, `b.hOf(i)`, `b.g.base`, `b.g.now`, `b.n` | positions for labels and camera poses |
| `b.setStep(future, fresh)` | raise or hide the forecast bars; `fresh` regrows the measured ones |
| `b.hop(delaySeconds, seconds)` | the accent marker climbs from the first bar to the "now" bar; `b.onHop = (i) => ...` fires per bar (play a note); `b.markerAt()` gives its position for a chase camera |

Shown by `stairs`: a chase camera during the climb, then a dolly zoom that flattens the wall into a
chart when the forecast rises. Axis words are `.tag` elements pinned with `W.label`.

## grid100: one hundred blocks, one per percent

`g.setGroups([[count, tone, height], ...], instant)` fills from the back row forward, for example
`[[75, 3, 118], [100, 0, 8]]`: 75 tall white blocks, the rest low and dark. `g.typing = N` makes the
first N blocks dip at random like keys pressing themselves; `g.onKey` fires per press. `g.span` is the
width. Shown by `share`, with an orbiting camera and a number that counts up beside the blocks.

## clusters: 1, 2, 4, 8, 16, 32

Six clusters of cubes for doubling. `c.reset()` hides them above the frame, `c.drop(k, delay, instant)`
drops cluster k (0..5), `c.hl(on)` turns the last cluster to the accent, `c.info` gives `cx[]` (centres),
`top[]` (heights) and `total` (width) for labels.

## units: one small cube per thing counted

Options: `W.opts.units = { n: 1614, cols: 54 }`. `u.reset()` flattens them, `u.rise(instant)` raises them
in a wave, `u.dim(on)` darkens them, `u.dims` is `{ w, d }`. Use it for a real count the audience should
feel (every element found, every customer); state the number on screen.

## wave: a dark sea and one great wave

`w.amp` from 0 (calm) to 1 (the wave towers); a scene raises it over time in `update`. `w.boat` is the
accent cube riding the water (`{ x, z, s }`). `w.heightAt(x, z, t)` gives the water height. Place the
set so its near edge is below the frame: the starter uses `W.place('wave', 0, -370, 1150)` with the
camera starting at z = 1420. Words stand low (`.low`) over the dark foreground. Shown by `sea`.

## canyon: two walls and what lives between them

A tall wall that rises along its length (`s.ex(u)`), a low one (`s.lin(u)`), and up to 170 small alarm
cubes hovering in the corridor. `u` runs 0..1 away from the camera; `s.zOf(u)` is the z of a point,
`s.g` holds `{ L, H, half, w }` (length, height, half the corridor width, wall thickness).
`s.setBugs(count)` shows that many; `s.rise(delay)` grows the walls. Shown by `canyon`: a side view
with three labels, then `W.route` flies in at the mouth and along the corridor.

## screens: a stack of real pictures

Options: `W.opts.screens = { images: ['img/a.webp', 'img/b.webp', ...] }` (publish the files with the
page) or canvases you draw. Six to twelve pictures.

| Call | Effect |
|---|---|
| `c.slot(cx, cy, w, h)` | where the front picture sits: use `c.slot(...slotOf(el))` with an empty DOM box |
| `c.front(i, instant)` | bring picture i to the front; the previous one flies past the camera |
| `c.solo(on, instant)` | hide the stack behind the front picture |
| `c.region(fx0, fy0, fx1, fy1)` | world rectangle of part of the front picture, to pin a capture frame or a label |

The stack shows above and to the right of the front picture, so leave room there. Shown by `screens`,
with a caption that changes with the picture.

## city: towers at night

`W.cityPlan()` gives `{ towers, ground, lot }`. The lit windows are points of the field: the scene
calls `F.go('windows')` and sets `fieldLock: true` so the windows scale with the city in a zoom.
Shown by `city`: along a street at window height, then up over the roofs.

## sheets: paper falling away

340 thin sheets tumbling down. No controls; show the set and let it fall behind a statement about
the old way of doing things.

## Information cards: facts on flat panels

Not a 3D set: DOM panels from `cards.css`, for content that is more than one headline over a picture.
An explainer needs them; a keynote uses them for the one slide of evidence. They take every colour
and font from `theme.css` and stand over the point field (`lattice()` is the calm background).

```html
<div class="cards p3d">                                       <!-- style="--cols: 2" for two columns -->
  <article class="card d3" style="--d: 260ms">                 <!-- d3: enters through the 3D lens -->
    <p class="k">A number</p>
    <p class="n">64%</p>
    <p>One number, its unit, and one line that says what it counts.</p>
    <p class="s">Source and date</p>
  </article>
  <article class="card dark d3" style="--d: 400ms">
    <p class="k">A short list</p>
    <ol class="rows seq" style="--d: 3.6s; --gap: 450ms"><li>First</li><li>Second</li><li>With a value <b>12</b></li></ol>
  </article>
  <article class="card d3" style="--d: 540ms">
    <p class="k">A comparison</p>
    <div class="meter" style="--v: 38; --d: 5.4s"><span>Before</span><b>38</b><i></i></div>
    <div class="meter hot" style="--v: 91; --d: 5.9s"><span>After</span><b>91</b><i></i></div>
  </article>
</div>
```

| Piece | For | Notes |
|---|---|---|
| `.card` | one fact | `.k` kicker, `.n` the number, `.t` a title, `p` body, `.s` source line. `.dark` is the quieter panel; `.hot` is the accent panel: one per view, and a scene may add the class at a build step |
| `.cards` | the row of cards | fills the stage under the headline; `--cols` sets the columns; a tall screen stacks them; `.fit` takes the height of its content |
| `.cards.flow` | a process | draws a joint between neighbours: number the kickers 01, 02, 03 |
| `.rows` | a short list | numbered and ruled; a `<b>` at the end of a row is its value. Five rows at most. Works outside a card too |
| `.meter` | a labelled bar | `--v` is its length in percent of the same scale for every bar in the view; `.hot` marks the one that matters. An honest chart: never a bar without its number |
| `.quote` | a quotation | `<blockquote class="quote"><p>...</p><footer>Name, role</footer></blockquote>`: the person's real words and name |
| `.term` | a command or a few lines of code | mono panel; `QX.type(el, text)` types into it |
| `.seq` | timing inside a step | on any parent: its children arrive one after another, from `--d`, every `--gap` |

Timing: cards arrive with the scene (`d3` with a staggered `--d`), or at a build step with `data-b`
(then `--i` staggers them). Inside a step, `.seq`, a meter's `--d` and a count started from the scene
(`QX.count` in `QX.later`) spread the reveals so the picture keeps answering the voice: this is what
keeps a film from standing still. A counter may move; it must stop on the true value. Shown by
`cards`: a number that counts, a list that arrives row by row, two bars, then the accent on one card.

In a film with subtitles the row of cards ends above the subtitle line by itself. Three full cards,
a headline and subtitles are the most a 9:16 frame holds: for a vertical film use two cards a step.

## Combining and sharing sets

- A set listed by two neighbouring scenes stays in place through the transition between them (only
  the sets that differ are scaled by a zoom). That is how one object can belong to two scenes: the
  words of `title` are the words of `close`.
- A scene can place the same set differently: call `W.place(name, x, y, z)` in `enter`.
- Light: one key light from the upper left front, hard shadows. `span` on the scene (default 1700)
  is how far around the camera's target shadows are drawn: raise it for wide sets (the canyon uses
  3000), lower it for crisp shadows on a small subject.
