---
name: cinematic-keynote
description: Use whenever the user asks for a presentation, keynote, pitch, launch or investor deck that should impress, a cinematic, animated or 3D slide show, a video of a deck, or a 3D motion-graphics film that explains an idea or facts, on any topic. Builds a self-playing 3D keynote page with sound from a tested kit and renders it to MP4 with voice and subtitles. Not for editable slides (pptx, Google Slides), documents, dashboards, promo films or trailers of the real product, or screen-recorded demos.
compatibility: Node 18+. Playwright with Chromium to look at a deck and to render a film. ffmpeg and ffprobe for a film. Python with edge-tts for a free synthetic voice, or a Google AI key for a directed one (recorded voice files work without either). An Artifact tool or any static host to publish a deck. scripts/check-env.mjs reports what this machine has.
metadata:
  version: "1.2.0"
---

# Cinematic keynote

A talk as one continuous camera move. Big words sit on a dark stage; behind them a lit 3D world of
blocks turns each idea into a place (a staircase, a sea, a canyon, a city); scenes arrive by zooming
into or out of each other; a score made in the browser follows the story.

One source, two results:

- **A deck**: one web page with a handful of files, published as an artifact, driven by arrow keys or
  left to play itself.
- **A film**: the same page rendered frame by frame to an MP4, with its score, a spoken narration,
  subtitles and a measured loudness, at any size (16:9, 9:16, square).

The kit in `assets/kit/` is a complete, working deck. **Start from it. Do not write an engine.** The
engine, the world, the sound, the transitions and the film renderer took many rounds of looking at
real frames to get right; every hour spent rebuilding them is an hour not spent on the story.

## Which job is this

| The user wants | Do |
|---|---|
| A talk someone presents, or a page that plays itself | A deck: steps 1 to 7 |
| A video file of a deck that already exists | A film of it: step 8 (read `references/film.md` first) |
| A video from a brief that explains an idea or facts in the 3D world: an explainer, a launch film, a reel | A deck written as a film: steps 1 to 6 under the rules of `references/film.md`, then step 8. Skip publishing unless they also want the page |
| Both a deck and its film | Steps 1 to 8. Usually the film is a shorter cut of the deck's script |
| A promo that shows the real product on screen (captured screens, a camera that follows the voice), or a movie-style trailer of type cards | The `promo-film` skill when the project has it. Without it, this kit can carry real screenshots on its `screens` set inside a 3D film: say that it is a different kind of film |
| Recorded footage cut, captioned or dressed with graphics (a talking head, a screen recording) | Not this kit: the Remotion companion, directed by `references/film.md` (see `references/companions.md`) |
| The video-director companion is loaded too | It directs and checks; this kit still builds the film (`references/companions.md`, section 4) |
| A narrated walkthrough of a real application | The `demo-creator` skill when the project has it |
| Slides to edit, export or email as a file; a report to read | The wrong tool: a slides or document skill |

When the request does not say deck or film, ask once which they need, or make the deck and offer the
film: the film costs one more command.

## Workflow

Work in this order. Each step names the reference to read when you reach it; do not read them all first.
Paths such as `assets/kit/`, `scripts/check-deck.mjs` and `references/` are inside this skill's folder;
the deck you build lives in a working folder of its own.

### 1. Get the talk, not the slides

Before any code, write down (ask only for what you cannot find):

- **Who is watching** and what they should do afterwards. For a film: where it plays (a feed with the
  sound off, a stand, a meeting) decides length, format and whether it needs a voice.
- **The one sentence** they should repeat tomorrow. Every scene serves it.
- **The facts**: each number with its source and date. Look them up if you have search; never round
  a number into a better one. A number about the user's product comes from their own measured data.
- **The brand**: ground colour, one accent, fonts, logo. Look for a brand folder or design tokens in
  the project before asking. No brand given: keep the kit's ink ground and choose one accent.

Why first: the 3D can make a weak argument look strong for ten seconds. The talk still has to be true
and clear when someone reads the script alone.

### 2. Copy the kit and set the brand

Copy `assets/kit/` to a working folder (a scratch folder, or the project if the user wants the source
kept there). Then edit `theme.css` only: it is the single place colours and fonts live, and the page,
the 2D effects and the 3D world all read it. Rules that keep it looking designed:

- One ground, one grey ramp, **one accent**. The accent is a fill with `--on-accent` text on top; it
  marks the one thing that matters in each view. A second accent colour makes both meaningless.
- `--bad` and `--good` are status colours for small things (a bug, a pass), not decoration.
- Changing fonts: add the font files, declare them in `theme.css`, set `--font-display` /
  `--font-mono`. If the display font has no width axis, set `--display-stretch: 100%`.

### 3. Storyboard before code

Read `references/storyboard.md`. Produce a table: scene id, the one idea, the picture (which set-piece
or a new one), build steps, how it arrives. Eight to twenty scenes for a talk; three to eight for a
short film. Decide the zoom plan now: a zoom-in means "the next idea is inside this thing", a zoom-out
means "this was a detail of something bigger". Used with that meaning the zooms tell the story; used
at random they are only motion. For a film the table also carries a time and a spoken line for every
step (`references/film.md`, "The treatment").

### 4. Write the script

The talk lives in the `<script type="text/markdown" id="talk">` block of `index.html`, in motion.md
format: one block per build step with the scene name, the time it holds, the speaker's note, the
spoken line for a film, the arrival transition and the headline. Read `references/script-format.md`.
Write every headline here first and read them top to bottom as a text: if the argument does not work
as plain sentences, no scene will rescue it.

### 5. Build the scenes

Each scene is a `<section class="slide" data-scene="id">` in `index.html` plus one object in
`js/scenes.js`. Keep the starter's scenes that fit your storyboard, delete the rest, add new ones.

- `references/set-pieces.md`: the built-in pictures. In 3D: words, bars, percent grid, sea, canyon,
  stack of screens, city, counted cubes, doubling clusters, falling sheets. Flat: information cards
  (a number, a list, a comparison with bars, a process, a quotation, a command), with their options
  and the starter scene that shows each.
- `references/scene-api.md`: the scene object, the helpers, the camera, labels, the point field, the
  sound cues, and how to add a set of your own with `W.define`.
- `references/companions.md`: the outside skills this one works with. Before writing a custom set, a
  shader or an effect, load the matching `threejs-*` skill for the technique, then write it the kit's
  way (that page has the translation table: those skills teach a newer three.js than the kit runs).
  The same page explains the glow.

A deck made only of the starter's scenes with new words will look like the starter. When an idea has
its own natural picture, build that set (it is usually 30 to 60 lines on top of `W.BoxSet`).

**Light that means something.** `W.opts.glow` makes the accent tone and the alarm tone bloom, and
nothing else. Keep one accent thing per view and the glow lands on it by itself.

### 6. Look at it, then fix what you see

You cannot judge this kind of page from the code. Use the checker, which serves the deck the way the
artifact host does and drives a real browser:

```bash
node scripts/check-env.mjs                                                      # what this machine can do
node scripts/check-deck.mjs <deck> shots "stairs:0:3600,stairs:1:5200:step"   # look at chosen stops
node scripts/check-deck.mjs <deck> shots "sea:0:6500" --size 760x1500          # the phone layout
node scripts/check-deck.mjs <deck> trans "title,share"                          # mid-transition frames
node scripts/check-deck.mjs <deck> walk                                         # every stop: errors, sound, pictures
node scripts/check-deck.mjs <deck> walk --from city                             # a long deck, walked in parts
```

It draws on the graphics card when the machine has one. Without one it draws in software, where a
heavy scene takes seconds per frame and a deck of fifty stops needs ten minutes or more: run a long
walk in the background or in parts.

Open the pictures and look at each one as the audience would. In order of how often they go wrong:
words unreadable over a light 3D surface; a label or headline covering the subject; the subject cut
off by the frame or hidden behind a text column; an object's edge visible where the world should
continue; the phone layout. Fix, shoot again. `walk` must end with `errors: none`, every stop seen and
sound at every stop before you publish. If Playwright is missing, the checker says how to install it;
if it cannot be installed, say plainly that the deck was not looked at.

### 7. Publish and hand over the deck

Read `references/publish.md`. In short: publish `index.html` with every other file listed, confirm the
file list, give the link, and tell the user it is private until they share it. A new version of a deck
the user has already seen goes to a **new** link unless they asked to replace the old one. Copy the
source to a durable folder (scratch folders get wiped) and say where.

### 8. Make the film

Read `references/film.md` before the first film: a film is alone, plays once, often with the sound
off, and that changes the script, the timing and the first three seconds. Then:

```bash
node scripts/narrate.mjs <deck> --dry                                   # the spoken lines and their lengths
node scripts/narrate.mjs <deck> --out <film>/narration                  # speak them (or put recordings there)
node scripts/narrate.mjs <deck> --out <film>/narration --provider google --voice Kore   # directed, paid, checked
node scripts/render-film.mjs <deck> --out <film>/film.mp4 --draft       # half size, fast: judge the rhythm
node scripts/render-film.mjs <deck> --out <film>/film.mp4 --narration <film>/narration --subtitles
node scripts/render-film.mjs <deck> --out <film>/reel.mp4 --size 1080x1920 --from stairs --to sea
node scripts/check-film.mjs <film>/film.mp4 --size 1920x1080 --fps 30   # numbers, and stills to look at
```

- Each step holds for its `duration`, or for as long as its spoken line needs. `--from` and `--to`
  cut a run of scenes; `--end-hold 4` ends a deck whose last slide waits a minute for questions.
- `--music track.mp3` lays the user's own track under the film in place of the deck's music.
- The film is done when the checker passes **and you have looked at** its hook, its contact sheet and
  the strips of the scene changes. A note about a frozen stretch is a designed hold or dead time:
  decide which. A deck made for a presenter usually stands still too long for a film; cut its script.
- Save the film in a durable folder and give the full path. Report with the template in
  `references/film.md`: what was measured, what was looked at, what was decided for the user.

## What makes these good

- **One idea per scene, one picture per idea.** If a scene needs two pictures it is two scenes.
- **Headlines are sentences a person would say**, twelve words at most. Detail goes to the speaker's
  note or the narration, sources go in small type on the same slide as the number.
- **The 3D carries meaning.** A staircase because the number doubles; a canyon because there is a gap.
  Decoration that means nothing is the fastest way to look like a template.
- **Stillness is part of the motion.** After a big move, hold. Not every step needs a camera move.
  In a film a hold is designed and short; nothing stands dead by accident.
- **Sound follows tension**: sparse and low at the problem, full and major at the answer, near silence
  before the question. Give every scene a `cue`; a deck that goes silent mid-way feels broken.
- **A film says what it is in its first three seconds, with the sound off**, and its first frame is
  already a composed picture.
- **It must work without help**: on a phone, with reduced motion, with 3D off (the kit falls back to
  the words), and when a presenter presses "next" earlier than you expected.

## Before you say it is done

A deck:

- [ ] `walk` passes: no errors, every stop seen, sound present, no stop stuck.
- [ ] You looked at a picture of every scene at desktop size and the risky ones at phone size.
- [ ] Every number on screen has a source on that slide, and matches the source.
- [ ] No placeholder text from the starter is left (search for "placeholder", "Sample", "Your").
- [ ] One accent colour; nothing that is not in `theme.css`.
- [ ] The source is saved somewhere durable and the user has the link and the path.

A film, in addition:

- [ ] `check-film.mjs` passes: loudness and true peak in range, no black, the size and rate asked for.
- [ ] You looked at `hook.jpg`, `sheet.jpg` and the strips; each frozen stretch is a hold you meant.
- [ ] The spoken lines say what the script says; no number is spoken that is not on record.
- [ ] The report says what you could not judge: you cannot hear the mix or watch the motion.

Report what you verified and what you did not (for example: "walked all 31 stops in a headless
browser, no errors; I could not open the published page itself, it needs your sign-in").

Known traps and their fixes are in `references/pitfalls.md`. Read it when something looks wrong, and
before writing a custom set, a camera route, scheduled sound or a film.

## Files

```
assets/kit/                 the starter deck: copy this
  index.html                script (motion.md format) + one section per scene + presenter chrome
  theme.css                 the brand: every colour and font
  core.css                  stage, type scale, build steps, entrances, labels, chrome (rarely edited)
  cards.css                 information cards: number, list, bars, process, quotation, command
  deck.css                  this deck's scene styles (yours)
  js/engine.js              script reader, navigation, transitions, autoplay, notes
  js/world.js               the 3D world: lit boxes, camera rig, set-pieces, point field, labels, glow
  js/audio.js               the score and sound effects, all synthesized
  js/helpers.js             QX.h: small helpers for writing scenes
  js/scenes.js              the scenes (yours)
  js/vendor/three.min.js    three.js r128 (bundled so the page needs no network)
  js/vendor/three-post.r128.js   the bloom pass of the same release, for the glow
  fonts/                    Archivo and JetBrains Mono (SIL Open Font License)
scripts/check-env.mjs       what this machine can do: look, render, speak
scripts/check-deck.mjs      serve + headless browser: shots, trans, walk
scripts/narrate.mjs         one sound file per spoken line of the script
scripts/render-film.mjs     the deck as an MP4: frame by frame, with score, voice, subtitles, loudness
scripts/check-film.mjs      measure a film and cut the stills to look at
scripts/handover.mjs        the talk as data (steps, frames, theme) for a Remotion project
scripts/lib/common.mjs      shared by the scripts
references/                 storyboard, script-format, set-pieces, scene-api, film, companions, pitfalls, publish
```
