# The script format

The talk is written once, as text, inside `index.html`:

```html
<script type="text/markdown" id="talk">
...
</script>
```

The format is the one motion.md uses for video scripts (https://motion.md): a global header, then one
pair of blocks per slide, separated by lines that contain only `---`. Here a "slide" is one **build
step** of a scene. The engine reads the text when the page starts and takes from it: the order of the
scenes, how many steps each has, the time each step holds, the speaker's notes, the spoken lines, the
headline text and how each scene arrives. The same text is what `scripts/render-film.mjs` renders to
a video file (see `film.md`): write the talk once, present it live or render it. Only the script
format is shared with motion.md; none of its code is used.

## Shape

```
---
title: "The talk's title"
output: file-name.mp4
fps: 60
resolution:
  width: 1920
  height: 1080
transition: zoom-in
---
layout: stairs
title: A number as a staircase
transition: zoom-in
duration: 9
voiceover: The marker climbs one step per bar. Wait for it before you say the number.
narration: A number is easier to feel when you can climb it, one step at a time.
---
# A number is a staircase you can climb.

---
layout: stairs
duration: 7
voiceover: Now the forecast. The camera pulls back and the wall flattens into a chart.
---

---
```

- The first block is the **global header**. The engine uses `transition` from it (the default arrival
  for scenes that name none). `title`, `output`, `fps` and `resolution` are kept so the same text is
  a valid motion.md script.
- After that, blocks come in **pairs**: settings, then body. A body may be empty, but its `---` lines
  must be there, or every later pair shifts by one.
- Consecutive pairs with the same `layout` are the build steps of one scene, in order.

## Settings of a step

| Key | Meaning |
|---|---|
| `layout` | The scene: the `id` of a scene object in `js/scenes.js` and the `data-scene` of a slide. Required. |
| `duration` | Seconds this step stays on screen in autoplay, and its real length in a film. Default 5. |
| `voiceover` | The speaker's note for this step (shown with N). One or two short sentences: what to say or do. Never spoken. |
| `narration` | The line a voice speaks during this step in a film. `scripts/narrate.mjs` turns each into a sound file; the renderer holds the step until the line has ended and can show it as subtitles. Leave it out for a step with no voice. |
| `transition` | How the scene **arrives**. Read from the scene's first step only. |
| `title` | The scene's name in the overview (O). First step only. Falls back to the first headline. |
| `background` | `white` makes this scene's ground the paper colour (for a flat, non-3D scene). First step only. |

Values are plain text on one line. Quotes around a value are removed. Keys the engine does not know
are ignored, so extra motion.md keys do no harm.

## Body: headlines

Each line that starts with `# ` is a headline. All the headlines of a scene, across its steps, are
collected in order and put into the slide's `[data-h]` elements in document order: the first headline
into the first `[data-h]`, and so on. So a scene with two headlines needs two `[data-h]` elements, and
when each appears is decided by the slide's `data-b` / `data-x` attributes, not by which step's body
the line sits in. (Keep each headline in the body of the step where it appears anyway: the script
should read as the talk.)

`==text==` inside a headline is the one highlighted phrase: it gets the accent fill, swept in after the
words rise. Use it at most once per scene, and not in a scene whose 3D picture already has an accent
object, so that there is one accent thing per view.

HTML in a headline is escaped: headlines are text.

## Transitions

| Name | What happens | Use it for |
|---|---|---|
| `zoom-in` | The old scene grows past the camera; the new one grows out of the old scene's `focus()` point. | "The next idea is inside this." |
| `zoom-out` | The old scene shrinks into the new scene's `anchor()` point. | "That was a detail of something bigger." |
| `glide` | Both scenes slide sideways together. | The next item of the same kind. |
| `cut` | Instant. | The very first scene; a hard change of mood. |
| `flash` | A white flash, then the new scene. | A shock: the wave breaks, a number lands. |
| `fade` | Through the ground colour. | A quiet reset; also used by Home/End. |
| `slam` | The new scene drops in with a hit. | A blunt statement. |
| `highlighter` | A band of the accent wipes across. | The answer, the brand moment. Once per deck. |
| `drop` | The old scene falls away. | Letting go of the old way. |
| `bands` | Horizontal bands close and open. | The end, credits, questions. |
| `back` | A quick cover. | Used automatically when going backwards. |

Give most scenes a zoom and make the zooms mean something (see `storyboard.md`). A deck that uses a
different transition on every scene looks like a demo of transitions.

## Checks the engine makes

- A `layout` with no matching scene object is skipped with a console warning
  (`script names a scene the deck does not have`). The checker's `walk` then reports the scene missing.
- A scene object that the script never names is not part of the talk.
- A slide element without a scene object, or the reverse, is skipped with `missing slide`.

## Timing

`duration` is per step. It matters in autoplay ("Play it for me", or A) and it is the step's length
in a film. Set it to the time the step's own motion needs plus the time to read the words: a headline
alone 4 to 6 s, a step with a camera move 7 to 10 s, a set-piece that builds (the sea, a climb) 9 to
12 s. Add the durations up: eight to twelve minutes of autoplay is a full talk; a teaser is under
three.

A film is paced tighter than a talk, because nobody is speaking over a still picture: `film.md` has
the reading-time rule and the table of holds. In a film a step with a `narration` line lasts at least
as long as the line takes to say, whatever `duration` says. A deck's closing slide often carries a
long `duration` (a minute for questions): render its film with `--end-hold 4`.
