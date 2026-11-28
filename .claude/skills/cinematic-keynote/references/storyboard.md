# Storyboard: designing the talk before building it

The engine can make anything move. The storyboard decides whether the movement means something.
Write it as a table before touching `scenes.js`; show it to the user if the talk matters to them.

## 1. The spine

Most talks that persuade follow one of these. Pick one and write one line per beat.

| Spine | Beats |
|---|---|
| **Problem to proof** (products, pitches) | the dull present, the force changing it, what breaks, the question, the answer, how it works, proof, what it means, the ask |
| **Finding** (research, results) | the question, what was believed, what we measured, the surprise, why, what it changes, what to do |
| **Plan** (strategy, roadmap) | where we are, where we must be, the gap, the three moves, the first step, the ask |
| **Story** (launch, vision) | a person with a problem, the old way, the turning point, the new way, the future it opens |

Then write **the one sentence** the audience should repeat tomorrow. Put it on screen once, at the
turning point, in the biggest type of the deck (`.mega`). Everything before it builds the need for it;
everything after it earns it.

## 2. One scene, one idea, one picture

For each beat choose a picture that is **the idea itself, made physical**. The kit's set-pieces cover
the common ones:

| The idea | The picture | Set |
|---|---|---|
| A number that keeps growing | a staircase a marker climbs, then a wall of forecast | `bars` |
| A share, a percentage | one hundred blocks, some of them tall | `grid100` |
| Doubling, compounding | 1, 2, 4 ... 32 as clusters of cubes dropping in | `clusters` |
| Too much, too fast | a dark sea with one great wave | `wave` |
| A gap between two things | a canyon between a tall wall and a low one, things living in it | `canyon` |
| "This many" (a real count) | that many small cubes rising | `units` |
| The real product, evidence | a stack of real screenshots coming forward one by one | `screens` |
| Scale, the future, the market | a city at night, flown through then seen from above | `city` |
| The old way | paper sheets falling away | `sheets` |
| The name, the question, the claim | words built from cubes, which can re-form into a frame or a shape | `words` |

When a beat has a picture of its own, build it (see `scene-api.md`, "A set of your own"). Signs that it
deserves one: you can say "it is like a ..." in three words; it has a state that changes with the
build steps; the camera has somewhere to go inside it. A flat chart is rarely the best picture: ask
what the chart is *of*.

Scenes without 3D are fine and needed: a single sentence on the ground colour, a quote, a list of
three. After two heavy set-pieces, a plain scene lets the room breathe.

## 3. Build steps

A step is one press of "next". Each step adds one thing: a number, the forecast, the second wall.
Two to four steps per scene; a scene with one step is a statement. In the slide, `data-b="N"` makes an
element appear at step N and `data-x="N"` makes it leave. In the scene object, `step(n, prev)` moves
the 3D and plays the sound. The last step of a scene is where the camera should end up at its best
angle, because that is the frame people photograph.

## 4. The zoom plan

Write, for every scene, what it is *inside* or what is *inside it*:

- `zoom-in` from A to B: B is found inside a specific thing in A. A's `focus()` returns that thing's
  position (the accent cube, the "now" bar, a window, the picture slot).
- `zoom-out` from A to B: A turns out to be a small part of B. B's `anchor()` returns where A sits in B.

A good deck reads like nested boxes: the problem is inside the trend, the product is inside the
question, the proof is inside the product, the city contains all of it. Three or four zooms in a row
in the same direction build momentum; reverse the direction at the turning point of the talk.

Use `flash` or `cut` for a shock, `glide` between two items of the same kind, and one `highlighter` for
the moment the answer arrives.

## 5. The camera

Every 3D scene needs an arrival pose and a hero pose (the angle of its best still frame), and each
build step may have its own. Vocabulary the kit gives you:

- **fly** between poses; **orbit** slowly around a subject while the speaker talks;
- **chase** a moving object (the marker on the staircase) with `W.camFn`;
- **route**: one smooth flight through several poses (into the canyon and along it);
- **dolly zoom** (`W.cam.vertigo`): the lens narrows as the camera pulls back, so a 3D wall flattens
  into a readable chart, or the reverse to make a flat thing loom;
- **roll** a few hundredths of a radian in flight; **shake** and **kick** on impacts;
- **letterbox** (`cine: true`) for the big set-pieces, so they read as cinema and the plain scenes as slides.

Low cameras make things tower; high cameras explain layout. Start a set-piece low and close, end high
and wide, or the reverse, but change something.

## 6. Words on a picture

Words are DOM text over the 3D canvas, always sharp. Where they stand is part of the storyboard:

- Over the sky (top left), over the dark foreground (bottom left, class `.low`), or in an empty half
  (the `.split` layout puts text left and the picture right).
- Never over a light 3D surface. If the picture will move behind the words, make that part of the
  picture dark or move the words. A flat plate (`.plate`) is the last resort and suits small labels.
- Labels inside the 3D world (`.tag` + `W.label`) name the parts: three at most.

## 7. Sound

Give each scene a `cue` (see `scene-api.md`). Plan the arc with the story: a room tone or a single
drone at the start; a slow minor pulse as the problem grows; near silence (a heartbeat) at the
question; major harmony and a bell arpeggio at the answer; a full groove for the proof; the widest,
calmest sound at the end. Mark the two or three hits of the talk (a number landing, the reveal) with
`boom`, `slam` or the motif.

## 8. The table

| # | id | Idea (one sentence) | Picture / set | Steps | Arrives by | Words stand |
|---|---|---|---|---|---|---|
| 1 | title | ... | words | 2 | cut | 3D words; small line below |
| 2 | stairs | ... | bars | 2 | zoom-in (into the cube) | top left |

Fill it for the whole talk, then check: is the one sentence there, at the turn? Does each zoom have a
meaning? Are there two plain scenes for every three heavy ones? Is any number without a source?
