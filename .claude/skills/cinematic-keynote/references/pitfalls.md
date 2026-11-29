# Pitfalls: what went wrong while this kit was built, and the fix

Each of these cost real time once. Read the section that matches what you see.

## Sound

**A scheduled sound that never plays.** A landing hit timed with `QX.later` inside a transition is
cleared when the old scene leaves. Schedule it on the audio clock: `A.sfx('boom', { when: A.now() + T })`.

**A sound scheduled in the future makes the picture jump.** The camera and the field react to
`A.pulse()`. A hit scheduled ahead of the clock once produced a "time since hit" below zero, the
decay `exp(-dt * 5)` exploded, and the field of view went to hundreds of degrees. The kit now ignores
hits that have not sounded yet and clamps the pulse. If you add a new reaction to sound, clamp it.

**One broken sound call freezes a scene.** An exception thrown from audio code inside the frame loop
stopped a whole scene mid-way. The kit guards each part of the frame separately and goes silent if the
audio graph fails to build. Keep that pattern: sound must never be able to stop the picture.

**Sound needs a click.** Browsers start audio only after a user gesture, so the deck always opens on
the start screen. Do not try to auto-start; do not remove the start screen.

## Camera and zoom

**A late timer overrides the presenter.** A scene's intro schedules "when the climb ends, fly to the
hero pose". If the presenter presses "next" before that, the late callback drags the camera back to
the wrong pose. Guard every delayed camera move: `if (!on(this) || QX.deck.step !== 0) return;`.

**The zoom focus wanders.** For a zoom-out the focus point belongs to the *arriving* scene, whose words
sit in the stage plane under the home camera; computing it with the outgoing camera sends it
somewhere else. The engine handles this when `anchor()` returns a stage point from `at(el)`; return a
world point `{ w: [...] }` only for something that really is in the 3D world.

**A scene removes its own picture while zooming away.** `leave()` runs when the transition starts, but
a zoom keeps showing the old scene for another second. Do not hide the scene's main object in
`leave()`; reset it in the next `enter()`.

**Labels of the arriving scene sit in the wrong place during a zoom.** The engine hides `.lbl` on the
`.arriving` slide until the zoom lands. If you build your own pinned element, give it the `lbl` class.

**Jerks where two legs of a flight meet.** Chaining `W.fly` calls with timers changes speed at the
joins. Use `W.route` with all the poses: it is one curve with an even pace.

**The camera ends up inside an object.** In a flight through a set, check the heights along the path
against the set (the sea rises 250 units; the camera has to rise with it).

## The 3D picture

**Words you cannot read.** White type over a white or light grey 3D surface. Decide where words stand
before building the set: over sky, over a dark foreground, or in an empty half. If the set must pass
behind the words, darken that part of the set. The first version of the sea was white and needed a
black box behind the headline; making the water dark and only the crest white fixed both.

**The world has an edge.** A sea or a floor that stops inside the frame reads as a slab floating in
space. Extend the set past the bottom of the frame at the camera's starting pose (check the first
frame of the scene, not the last), and let fog hide the far edge.

**Lines of sight through a grid.** Boxes laid on a square grid with gaps show a see-through seam where
the camera looks straight down a row. Offset alternate rows by half a cell (the sea does).

**Points in front of solid things.** Field points close to the camera once sat in front of blocks and
pictures. The field fades points nearer than the subject; a formation that must sit near the stage
plane (a lattice behind a picture) goes at a small negative z.

**Planes that cross.** Pictures arranged on a ring intersect each other and cover neighbours. The
screens set is a stack in depth for that reason.

**Thin lines vanish.** One-pixel lines disappear at a distance and shimmer close up. The floor's
ruling is real geometry (thin strips), not lines.

**The accent goes muddy in shade.** A toon-lit yellow turns olive on its dark faces. The lit material
keeps the accent tone bright in shade; it recognises the accent by its exact colour, so always colour
accent boxes with the tone (`W.BT.accent`), never with a hand-mixed colour.

**A screenshot caught mid-build.** Sets grow in over a second or two. If a picture shows walls half
risen, raise the wait in the `shots` list before changing code.

**The glow turns the picture to haze.** The first glow let every point of the field bloom, and a city
of ten thousand dim windows became fog that greyed the towers behind the words. Three things fixed it:
a brightness threshold in the glow picture, so dim points stay out; points that do not glow at all
unless a scene asks (`glowPoints: 0.3` on the scene); and a floor under the glow, so its faintest
outer ring is cut instead of leaving a one-step band in a compressed film. If a dense formation hazes
over, lower the scene's `glowPoints` first, then `strength`.

**A glowing thing looks flat.** Too much strength burns the faces of the accent cube into one pale
shape. 0.8 keeps its edges; go above 1 only for a moment (`W.glow(1.6, 0.3)`), on an impact.

**Code from a three.js skill or tutorial does not run.** It is almost always written for a newer
three.js with imports. The kit runs release 128 as one classic script: `references/companions.md` has
the translation table. If a class is `undefined` on `W.THREE`, it is newer than the kit.

**An effect that needs the whole picture.** Running the main picture through a post-processing chain
loses the smooth edges unless the target is multisampled, and puts every later change at risk. The kit
therefore draws the main picture straight to the screen and adds the glow on top. Keep that order.

## Entrances

**Words that should arrive are simply there.** A slide is switched on from `display: none`. A CSS
transition has no starting state then, so nothing animates: the headline's word-rise did not play on
any scene arrival until this was found by reading the transform during a zoom. The fix is a
`@starting-style` rule for every entrance that begins with the scene (`core.css` has the headline's,
`cards.css` the timed reveals'). If you add an entrance of your own that starts when the scene
arrives, give it a starting state the same way, or run it as a keyframe animation (those do start).

**A reveal waits, then everything arrives at once.** A delay on a transition counts from the moment
the slide is shown, which is when the zoom *starts*. Add the arrival time (about 1.75 s for a zoom) to
any delay meant to follow the landing, or start it from the scene with `QX.later(land() + ms, ...)`.

## Layout

**The subject is behind the text column.** The 3D picture is centred on the stage by default. When
text takes the left half, move the picture with the scene's `shift()` (the `.split` layout plus
`shift()` from the empty box is the reliable way) and check the right end of wide objects against
any column of numbers.

**Phones.** On a tall screen the stage is 1080 units wide: a line of 3D words that fits a desktop is
cut off. Give `words` a `tall` setting, pull cameras back (`narrow()`), stack columns
(`.st-narrow`). Always shoot the set-pieces at `--size 760x1500`.

**A ground that jumps.** Two neighbouring scenes that both use `ground` keep it through the
transition; if each places it at a different height it pops at the start of the zoom. Use one floor
height for the deck.

## Film

**The film stands still.** A deck is paced for a presenter; alone, its still slides are dead time. A
full render of a seven-minute keynote stood still for a quarter of its length, and its closing slide
held for sixty seconds because the script said so. `check-film.mjs` lists every frozen stretch: cut
the script for the film, spread reveals inside the steps, and end with `--end-hold`.

**Frame 0 is empty.** A feed shows the first frame before anything moves. A title whose words fly in
starts on a bare floor. Read `QX.film` in the scene and start with the words standing; the renderer
holds back the headline's own entrance on the first frame.

**Subtitles cover the scene's words.** A plate low in the frame meets a low headline, a caption or a
source line. The renderer chooses, per step, the first of three places that keeps clear of the
slide's text (low, higher, top) and writes its choice to `chapters.json`. It cannot see words pinned
in the 3D world: when a label sits low, settle it on the slide with `data-subs="high"`.

**A subtitle that repeats the headline.** In a film of a deck the voice often reads what the slide
says, and the subtitle then shows the same sentence a second time, on top of the picture. The
renderer leaves a line out of the picture when seven in ten of its words are already on the slide;
words built in 3D or drawn in an image it cannot read, so mark those slides `data-subs="none"`.

**One orphan word as a subtitle.** Cutting a line greedily leaves "comparison." alone on screen. The
splitter cuts a long sentence into even parts, at a comma where there is one; check the `.srt`.

**A band around something that glows.** A soft halo one brightness step deep turns into a visible
band once the picture is compressed. The glow has a floor for that reason, and frames go to the
encoder as PNG. `--jpeg` is faster and can bring a trace of it back.

**The loudness is right and the peak is not.** The AAC encode raises peaks by up to a decibel, so a
master limited to -1 dBTP comes out above it. The renderer masters lower, measures the finished file
and corrects once. If you mix by hand, measure the file you deliver, not the one you made it from.

**The sound of two renders is not bit for bit the same.** The picture is: with the fixed seed, two
renders of a scene matched on every frame. The sound came out in one of two versions that differ by
18 to 30 dB below the sound itself, with no overall shift in time. Chance was ruled out (the draws
are identical in number and order) and so was the reverb; the cause was not found and is probably
inside the browser's offline audio rendering. Nothing to hear, but do not promise identical files.

**Something in the scene ignores the film's clock.** The renderer steps a virtual clock: timers,
frames, tweens, CSS transitions and the audio all follow it. A `<video>` element, a GIF, a
`Date.now()` of your own or a fetch in mid-scene does not, and shows up as a jump or a frozen picture.
Draw it in code, use a still, or lay the clip in afterwards (see `film.md`, section 13).

**A step shorter than its spoken line.** The renderer holds the step until the line ends, so the film
grows and the picture may stand dead under the voice. `narrate.mjs` warns about each such line:
shorten it or give the step more to show.

**The last note is cut off.** A film made from a run of scenes ends where the range ends. The last
0.7 s fades by itself; if the cut still feels abrupt, end one scene later or raise `--end-hold`.

## Code and tooling

**`'use strict'` and a missing declaration.** One undeclared variable inside the audio graph builder
left the audio context half built; every later sound call threw. Run `node --check` on each script
after editing, then the checker.

**Editing files by shell one-liners.** Regex and backslashes get mangled between shells. Edit with the
editor tool, or write a small `.mjs` patch file that asserts each anchor exists before replacing.

**Slow frames in the headless browser are not slow frames for the user.** The checker asks for the
graphics card; on a machine without one its Chromium draws in software, where 3 to 15 frames a second
in heavy scenes is normal (`check-env.mjs` says which it is). It sets `window.KEYNOTE_HQ = true` so
the quality guard does not strip shadows from your pictures. On a real machine the guard
(`W.quality`) lowers shadow detail by itself when frames run slow; do not remove it.

**`GPU stall due to ReadPixels` warnings** in the checker's report come from taking screenshots of a
WebGL canvas. They are warnings from the capture, not errors of the deck, and do not fail the walk.

**The published page cannot be opened from the session.** An artifact is private to its owner. Confirm
the upload by listing its files; say plainly that the live page was checked locally, not at its link.
