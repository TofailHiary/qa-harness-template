# The film script

One film is one file, `films/<id>.js`, exporting an object. `tools/build.js` turns it into a timeline
(`public/films/<id>.json`); nothing is rendered from the script directly.

Contents: [The file](#the-file) · [Beats](#beats) · [Cues](#cues) · [Text marks](#text-marks) ·
[Promo scenes](#promo-scenes) · [Trailer scenes](#trailer-scenes) · [Music](#music) ·
[Sound](#sound-pulses-and-sfx) · [Frames](#frames)

## The file

```js
const { w, s, e, sb, vb, eb, snap } = require('../tools/cue');

module.exports = {
  id: 'launch',                 // the file's name; also the name of the built film
  title: 'Acme - Launch',       // names the delivered files
  format: 'wide',               // the frame it is written for: wide | portrait | tall
  voice: 'explainer',           // the voice profile: explainer | trailer (tools/voice-styles.js)
  captures: ['app'],            // sets of real screens it uses (public/captures/<set>/)
  startAt: 0.1,                 // seconds before the first beat
  outroHold: 3.0,               // seconds the last scene holds after the last word
  music: { ... },               // optional, see Music
  beats: [ ... ],
  // trailer only:
  hardCuts: true,               // scenes cut; nothing crossfades
  grid: 0.5,                    // every beat starts on this grid (the clock's tick)
  sfxDuckDb: 7,                 // long sounds step back this much under the voice
  countdownTo: sb('T6', 0),     // a small clock in the corner runs down to this moment
  pulses: [ ... ], sfx: [ ... ],// see Sound
  // optional: masks: { 'app:list': [{ x, y, w, h }] }   blur regions of a capture
  //           burnCaptions: true | false                (default: on in portrait and tall, off in wide)
};
```

## Beats

A beat is one spoken line and what happens on screen while it is said.

```js
{ id: 'P4',                         // unique; cues name beats by it
  vo: 'Open an inspection, tick the checklist, add a photo.',   // the line, as written (captions use it)
  say: '...',                       // optional: the line as it should be SPOKEN (numbers in words, a URL said aloud)
  gap: 0.35, lead: 0.15, tail: 0.45,// silence before the beat, between its start and the voice, after the voice
  join: true,                       // voice this line and the next in one take (one sentence over two cards)
  captions: false,                  // do not caption this line (its words are already the picture)
  scene: { type: 'app', ... },      // opens a new scene; a beat without `scene` continues the open one
  add: { lines: [ ... ] },          // merges fields into the open scene (arrays are appended)
  shots: [ ... ],                   // app scenes: what the camera shows during this beat
}
```

`scene.pre: 1.0` starts a scene that many seconds before its beat (give the beat a `gap` at least as
long). A trailer uses it for the black second before the title.

## Cues

A cue is a moment tied to the narration, resolved after the lines are voiced, so pictures stay on their
words when a take gets longer or shorter.

| Cue | Moment |
|---|---|
| `s(dt)` / `v(dt)` / `e(dt)` | this beat's start / the first word / the last word, plus `dt` seconds |
| `sb('P3', dt)`, `vb(..)`, `eb(..)` | the same for another beat |
| `w('word', dt)` | when this beat's line reaches `word`: an estimate by letter count |
| `b('P3', 'word', dt)` | the same in another beat |
| `snap(cue, 0.5)` | the next grid line at or after a cue |
| a number | seconds on the film's clock (a negative `at` means "already there at the first frame") |

`w()` is good for flowing speech. A line with pauses in it ("Just... real browser... proof.") needs the
measured start of the word: `node tools/voice.js <id> --runs` prints where speech is in each clip; use
`v(seconds)` with the start of the run that holds the word.

## Text marks

- `[[words]]` in a headline: the highlighter (the accent as a fill behind them). One phrase per headline.
- `a|b` in a trailer line, a caption or a typed sentence: one line in the wide frame, a line break in the
  4:5 and 9:16 frames.
- `a||b`: a line break in every frame (bigger type).

## Promo scenes

The day/night idea: `night`, `grind` and `turn` stand on the ink ground with white type (the problem);
everything after `reveal` stands on the paper ground (the product). The change of ground is the turn of
the story.

| `type` | What it shows | Fields |
|---|---|---|
| `night` | one to three big lines, the question or the pain | `lines: [{ text, at, accent, badge }]` (`badge`: a red tag after the line) |
| `grind` | up to four cards of the work that hurts | `cards: [{ label, at, typed, lines: [..], tag }]`: a line typing itself, mono lines one by one, a red tag |
| `turn` | one line and a field where a sentence is typed | `lines: [{ text, at }]`, `prompt`, `placeholder`, `typeFrom`, `typeTo`, `glowAt` |
| `reveal` | the ground turns to paper under a sweep of the accent; the logo; the promise | `hit`, `tagline`, `taglineAt` |
| `app` | the product: real screens in a window, a camera, a cursor, labels | `tilt: true` (a 3D rise, for the first one), `chapter: { num, title, at }`; the beat's `shots` |
| `statement` | big words on the paper ground | `kicker`, `lines: [{ text, at, accent }]` |
| `numbers` | two to four numbers that count up as they are said | `items: [{ value, label, at, suffix }]`, `foot` (the source), `bgState`, `bgBox` |
| `wall` | a grid of real screens, each coming forward as it is named | `title`, `titleAt`, `wall: [{ state, box, label, at }]` |
| `tiles` | two or three things, each a real screen and one number | `tiles: [{ state, box, stat, label, at }]` |
| `end` | the logo, the promise, the way in | `tagline`, `taglineAt`, `cta`, `ctaAt`, `foot` |

### Shots (app scenes)

A beat of an `app` scene lists what the camera shows; the shots share the beat's length by weight.

```js
shots: [
  { state: 'app:list', focus: 'row', zoom: 1.25, w: 0.9,
    actions: [['click', 'row', 0.8]] },                         // [kind, box, when 0..1 of the shot, dx, dy]
  { state: 'app:form', focus: 'checklist', zoom: 1.3, w: 1.3,
    callout: ['checklist', 'Three of four checked', 0.3, 0.95, 'right'] },   // [box, text, from, to, side]
],
```

- `state`: `'<set>:<name>'` from the captures. `focus`: a box of that state the camera frames;
  `zoom`: how far it may push in (it never pushes past the box plus a margin).
- `type: 'type', base: '<state before>', typeAt: [0.05, 0.9]`: the text of a field writes itself between two
  captures (the state needs `writeOn`, see capture.md).
- `type: 'cycle', cycle: [states...]`: a time-lapse through several states (a run in progress).
- `panel: { x, y, w, h }` or a box name: show only a dialog or side panel, floating, without the page.
- `pan: [dx, dy]`: drift the camera during the shot.
- `actions` kinds: `'move'`, `'click'` (the cursor glides there; a click draws a ring and a click sound).
- A callout stays inside the frame: the side you ask for is used when it fits.

## Trailer scenes

Every trailer scene stands on the ink ground and cuts hard. The accent square is the film's thread: it is
the cursor that types, then it stands alone before the title, then it is the logo's mark.

| `type` | What it shows | Fields |
|---|---|---|
| `tslam` | lines that land on the cut | `tlines: [{ text, at, scale }]`, optional `kicker`, optional typed sentence: `prompt`, `typeFrom`, `typeTo` |
| `tcollapse` | a number whose unit flips ("3 HOURS" to "3 MINUTES") while a sentence is typed | `kicker`, `num`, `unitA`, `unitB`, `titleAt`, `flipAt`, `prompt`, `typeFrom`, `typeTo` |
| `tglimpse` | a real screen inside capture brackets, cut hard; or a clock running to a time | `glimpses: [{ state, box, boxV, at, label, cycle, every }]`, `caption: { text, at }`, `timer: { from, to, seconds }`, `kicker` |
| `ttitle` | the square, then the logo on the hit, then what comes next | `squareAt`, `hit`, `lines` (said before the hit, under the square), `preOut`, `kicker`, `kickerAt`, `tagline`, `taglineAt`, `cta`, `ctaSub`, `ctaAt`, `foot`, `footAt` |

- A glimpse's `box` is the crop in the wide frame, `boxV` a closer crop for the 4:5 and 9:16 frames. Leave
  a margin around the words: the picture is pushed in slowly and a word on the frame edge looks cut.
  `cycle` flashes through several states (`every` seconds each).
- `ttitle` with `lines` shows them under the lone square before the hit; `preOut: sb(HIT, -1.0)` cuts them
  away one second early, so the last second is black and silent.
- The skeleton that works: 2 to 4 `tslam` / `tcollapse` cards, one `tglimpse`, then `ttitle`. More cards
  do not make more tension.

## Music

```js
music: {
  file: 'music/theme.wav',          // under public/
  hit: 17.5,                        // the moment of the TRACK the film syncs to (from `node tools/music.js map`)
  sync: { at: 'start', beat: 'P3', dt: 0 },   // ... lands on this moment of the film
  gainDb: -9, duckDb: 9,            // level, and how far it steps back under the voice
  fadeIn: 0.8, fadeOut: 2.5,
  fit: 'P2',                        // optional: lengthen this beat's pause so the hit is not reached early
  mutes: [[sb('T6', -1.15), sb('T6', -0.04)]],   // real silence between two moments
  outroFrom: 137.6, outroLen: 8.5,  // optional: end on the track's own ending under the end card
  repeats: [[32, 64]],              // optional: play a range twice (a film longer than the track)
}
```

Without `hit` and `sync` the track starts with the film. Without `music` the film has its voice and its
sound effects only.

## Sound: pulses and sfx

Promo scenes place their own effects (a whoosh into an app scene, a click on a click, a tick on a number).
A script adds sounds of its own, and a trailer is built from them:

```js
pulses: [   // a sound repeated between two moments
  { from: 0, to: sb(HIT, -1.5), every: 1.0, align: sb(HIT, 0), files: ['tr-tick'], gainDb: -7,
    skip: [[vb('T3', -0.1), vb('T3', 0.7)]] },     // align: ticks fall on this moment's grid; skip: leave these out
  { from: sb('T4', 0), to: sb(HIT, -1.5), every: 0.25, files: ['tr-pluck', 'tr-pluck', 'tr-pluck', 'tr-pluck-hi'], gainDb: -19, rampDb: 9 },
],
sfx: [      // [moment, sound, level in dB, options]
  [sb(HIT, -1.15), 'tr-shepard', -19, { end: true, rampDb: 9, fadeIn: 3 }],   // end: the moment is where it ENDS
  [sb(HIT, -0.02), 'tr-braam', -2], [sb(HIT, 0), 'tr-boom', -5],
],
```

The sounds are listed in `tools/sfx.js`. `references/sound.md` explains how a trailer's sound is built.

## Frames

`node tools/build.js <id> --format portrait` (or `tall`) builds the same film for another frame as
`<id>-portrait` / `<id>-tall`, with the same voice clips. Every scene lays itself out per frame; what you
check per frame is line breaks (`|`), crops (`boxV`) and that nothing overlaps. Captions are burned into
the 4:5 and 9:16 frames (feeds play muted); the 16:9 film gets an `.srt` beside it.
