# Making a film

The kit renders any deck to a video file, frame by frame: `scripts/render-film.mjs`. The film is the
deck itself: the same scenes, 3D, glow, zooms and score, in exact sync, at any size. So a film is
built the way a deck is built (storyboard, script, scenes), with the differences on this page. Use it
for a film of an existing deck, and for a video made from a brief that explains an idea or facts in
this 3D world: an explainer, a launch film, a social reel. (A promo built around captured screens of
the real product, or a trailer of type cards, belongs to the `promo-film` skill when the project has
it: see section 13.)

Contents: 1 the stance, 2 intake and the three decisions, 3 the treatment, 4 the film script,
5 timing and reading, 6 voice and subtitles, 7 sound and music, 8 formats, 9 rendering, 10 the QA
gate, 11 the delivery report, 12 other alphabets, 13 recorded footage and other tools.

Much of the method here is distilled from the `video-director` skill (MIT) and from a film-editing
brief the owner supplied; `THIRD-PARTY.md` has the credits.

## 1. The stance

A deck has a presenter to carry it. A film is alone: it plays once, at full speed, often with the
sound off, to someone who did not ask for it. Six rules follow from that.

1. **Direct, do not decorate.** Judge it by rhythm, sound, camera and meaning, in that order. A
   good-looking frame is the minimum. An effect stays only if it explains what is being said.
2. **One idea.** One subject, one claim, one turn. If the film cannot be said in a sentence, the
   viewer cannot repeat it.
3. **Hook in the first 3 seconds, readable with the sound off.** By 3.0 s the screen says what this
   is: the subject in the audience's own words, in large high-contrast type. A slow logo reveal loses
   the feed before it lands. Frame 0 must already be a composed picture, not an empty stage.
4. **Plan in numbers.** Every beat has a time in the script before any scene is touched. Picture,
   voice, subtitles and checks all read the same script, so they stay in sync by construction.
5. **You cannot watch or listen, so measure and look at stills.** `check-film.mjs` gives the numbers and
   the pictures. Never report something you did not measure or see.
6. **Never invent.** Every number, name and claim on screen or in the voice comes from the brief or a
   named source. A counter may animate; it must stop on the true value.

## 2. Intake and the three decisions

Run `node scripts/check-env.mjs` first: it says whether this machine can render (Playwright, ffmpeg),
on what (graphics card or software) and whether it has a voice.

Ask only for what cannot be inferred, in one round at most; fill the rest with these defaults and say
which you chose.

| Field | Default |
|---|---|
| Where it plays, and for whom | a social feed, muted autoplay |
| The one thing it must say | draft it and read it back in one sentence before building |
| Length | 30 to 45 s for a promo or teaser; 60 to 90 s for an explainer; a film of a deck is as long as its script |
| Format | 16:9 for web, YouTube and X; 9:16 for Reels, Shorts and TikTok; 4:5 or 1:1 for Instagram and LinkedIn feeds (section 8) |
| Language | the language of the brief |
| Voice | none for a short loop or teaser; narrated for an explainer |
| Subtitles | on whenever there is a voice |
| Music | the deck's own score; the user's track if they give one |
| Facts and their source | no number on screen without one |
| Brand | the project's tokens in `theme.css`; one accent |

Then make three decisions before the treatment. They are what keeps a film from sliding into a house
style, and each has a consequence in the kit.

**The clock: what every reveal is cued to.**

| Clock | For | In the kit |
|---|---|---|
| Voice | explainers, narrated launches | Reveals land on the meaning of spoken words: write the narration first, speak it (`narrate.mjs` prints each line's length), then time the reveals inside the step to those lengths. A hit under speech is swallowed: put the payoff hit in the pause before the line that names it |
| Music grid | promos, reels, teasers without a voice | Step lengths are whole bars of the scene's cue: one bar is `240 / bpm` seconds (2.67 s at 90, 2.4 s at 100). Scene changes fall on bar lines; the fullest cue sits on the payoff |
| Reads | silent, text-led pieces | The reading time of what is on screen sets each step (section 5) |

A voice always takes the clock when there is one. Whatever the clock, a reveal cued to nothing is a
defect, and reading time is the floor.

**Continuity: how one picture becomes the next.**

| Mode | For | In the kit |
|---|---|---|
| Journey | an argument, a process, anything with a path | The default here: `zoom-in`, `zoom-out`, `glide`. One camera move through one world |
| Cut on the beat | lists, montages | `cut`, `flash`, `slam`. Every shot complete on its first frame |
| Chaptered | long explainers | Zooms inside a chapter, one hard change (`drop`, `bands`, `highlighter`) between chapters |

**Text: who carries the message.**

| Policy | In the kit |
|---|---|
| Type is the hero | the `words` set, `.mega` and `.big` headlines, one line per beat |
| Text in the world | labels pinned to the 3D picture (`W.label`), numbers on cards |
| Voice carries it | headlines shrink to key terms; subtitles on |

A film that will autoplay muted must work under the first two.

## 3. The treatment

One page, before any scene is touched. If the user is present and the film matters, show it to them
and wait; if they said "just make it", decide, and list each decision in the report so they can
overturn it in one reply.

```
What it says: <the one sentence>
Plays on <where>, <W x H>, about <N> s. Clock <voice | music grid | reads>, continuity <...>, text <...>.
Hook (0 to 3 s): <the line on screen, and the picture in frame 0>
Turn at <t>: <where the story changes>      Payoff at <t>: <the one visual peak, the fullest sound>
Ending: <the last line, held 2 s or more>   Facts and sources: <each number, where it comes from>

| # | from - to | scene:step | On screen (what is read) | Voice | Picture and move | Cued to | Sound |
|---|---|---|---|---|---|---|---|
| 1 | 0.0 - 4.5 | title:0 | One idea per scene. | Every good talk says one thing. | words stand, slow arc | frame 0 | heartbeat, drone |
| 2 | 4.5 - 8.0 | title:1 | (same) | One colour marks what matters. | the accent cube lands | "colour" | ping |
```

The payoff sits at 60 to 90% of the runtime, with a short quiet before it. Each row becomes one step
of the script. The words in the "Cued to" column are what the reveals inside a step are timed against.

## 4. The film script

The script is the same `<script type="text/markdown" id="talk">` block (see `script-format.md`), with two
things that matter more than in a deck:

- **`duration`** is the real length of the step in the film. The first step of a scene also carries
  its arrival transition (about 1.75 s for a zoom).
- **`narration`** is the line the voice speaks during that step. `voiceover` stays the presenter's
  note for the live deck and is never spoken.

```
layout: stairs
transition: zoom-in
duration: 9
voiceover: Wait for the marker to reach the top before you say the number.
narration: A number is easier to feel when you can climb it, one step at a time.
---
# A number is a staircase you can climb.
```

Write narration for the ear: short sentences, one idea each, the term people will search for said
plainly once. Count 2.5 to 2.8 words a second. The on-screen line must not repeat the spoken line
word for word: the screen shows the claim or the number, the voice explains it.

**A film of a deck is a cut, not a copy.** A deck is paced for a presenter: a product screen stands
still for eight seconds while someone talks. Alone, that is dead time (a full render of one
seven-minute keynote stood still for a quarter of its length). Copy the deck folder, delete the steps
the film does not need, shorten the rest, add narration, and render the copy. `--from` and `--to`
render a run of scenes as they are; `--end-hold 4` ends a deck whose closing slide waits a minute for
questions.

**Reveals inside a step.** Facts go on information cards (`cards.css`: a number, a list, bars, a
process; see `set-pieces.md`). Spread a step's reveals over its first seconds so the picture keeps
answering the voice: `.seq` brings a list in row by row from `--d`, a meter fills at its `--d`, the
scene starts a count with `QX.later`. Read the spoken length of the line from `narrate.mjs` and place
each reveal where its word falls. The starter's `cards` scene shows all three.

**The first frame.** Scenes can read `QX.film` (true while a film is rendered) to compose frame 0:
the starter's title lets its words fly in for a live audience and has them standing for a film. The
renderer already holds back the headline's entrance on the first frame, so it is never empty.

## 5. Timing and reading

The viewer sees it once. Every source of pacing feedback says the same thing: slower.

| What | Rule |
|---|---|
| On-screen text | hold at least `max(1.5 s, 1.0 s + 0.3 s x words)` after it has finished arriving |
| A title or chapter card | 2.5 to 4 s |
| The final line or the logo | at least 2 s, the logo completely still for 1 s |
| New information | something new every 2 to 4 s; nothing fully dead for more than about 1 s outside a designed hold |
| Pace | one clear acceleration and at least one breath (a held pause) per film |
| The payoff | the hero moment sits at 60 to 90% of the runtime; a short silence before it |
| Reveals | each one is cued to something: a spoken word, a beat, an action. A reveal cued to nothing is a defect |
| A step in a short vertical film | first motion within 1.2 s, the promise within 3 s, a visual event at least every 2 s |

Two named failures to avoid. **Slideshow:** everything arrives at once, then freezes. **Screensaver:**
everything drifts for ever and nothing resolves. The target is several cued events, each of which
completes, then a still moment to read.

Legibility, measured on the rendered frame at 1080 on the short side: the hook line at least 84 px,
key terms and any call to action at least 48 px, body text at least 32 px, nothing meant to be read
under 24 px. The kit's `.mega`, `.big` and `.h1` are hook sizes; `.lead`, `.fact` and the type on the
cards are body sizes; `.src`, `.legend` and `.tag` are under 24: fine as a source line under a number,
never for something the film needs read. Keep the subject at least a third of the frame height at key
moments.

## 6. Voice and subtitles

```bash
node scripts/narrate.mjs <deck> --dry                       # list the lines with estimated lengths
node scripts/narrate.mjs <deck> --out <film>/narration --voice en-US-AndrewNeural --rate -4%
node scripts/narrate.mjs <deck> --out <film>/narration --only 07   # one line again after editing it
node scripts/narrate.mjs <deck> --out <film>/narration --provider google --voice Kore --style-file brief.txt
```

- One file per step with a `narration:` line: `NN-scene-step.wav`. Any voice works: put a person's
  recordings, or files from another speech tool, in the folder under the same names. A project with
  its own approved voice uses that voice; ask before using another.
- The renderer gives each step at least the length of its line plus 0.7 s, so the picture never
  moves on while the voice is still speaking. The line starts 0.25 s after the step. Check the log:
  a line much longer than its step stretches the step, which may leave the picture dead; shorten the
  line or add a build step.
- The score is lowered under the voice automatically and comes back in the pauses.
- `--subtitles` shows each line on screen in phrases, in the deck's type on an ink plate, and writes
  a `.srt` file next to the film. Narrated films for a feed should have them: feeds autoplay muted.
  The plate keeps clear of the slide's own words by itself: for each step the renderer takes the
  first of three places (low, higher, top) that covers none of them, and notes its choice in
  `chapters.json`. A line whose words the slide already shows (the voice reads the headline, or a
  number that stands on a card) is not burned into the picture at all: it would only cover it. The
  `.srt` file keeps every line. The renderer cannot see words pinned in the 3D world, built from
  cubes or drawn in a picture: for those, put `data-subs` on the slide's `<section>`: `high`, `top`
  or `bottom` to place the plate, `none` to leave it out, or a list with one value per build step
  (`data-subs="bottom,none"`). Look at the stills.
- **A directed voice** (`--provider google`): Gemini TTS on the user's own Google AI key, read from
  `GOOGLE_API_KEY` in the environment and never printed. The brief (`--style` or `--style-file`) says
  who speaks, to whom and how fast; only the line itself is spoken, and every brief ends with a rule
  that forbids added words (a short line otherwise invites the model to go on). Each take is then
  checked: a listener model writes down what it hears, a take whose words differ is made once more, and
  `lines.json` keeps what was heard. One or two paid requests per line: run `--dry`, say what will be
  spent, and stop when the key is refused (the script stops by itself) instead of trying again. A
  project with an approved voice passes its voice name and brief; a film series keeps its voice.
- Voices: `python -m edge_tts --list-voices` lists them all (English, Arabic, German, Spanish and
  many more); Gemini voices go by name (Kore, Charon, Puck, Aoede, Erinome ...). Both send each line's
  text to an online service (Microsoft's, Google's), so do not narrate text that must stay private;
  use recorded files instead.
- Adding or removing a step renumbers the files after it. Files are matched by scene and step, so old
  ones still fit; speak the script again into an empty folder when in doubt.

## 7. Sound and music

The film carries the deck's own score: the page's audio is rendered offline in step with the frames,
not recorded from a speaker, so every hit lands on its frame. Design it with the story (see
`storyboard.md`, section 7): sparse at the problem, near silence before the turn, the fullest sound on
the payoff. The loudest moment belongs to the payoff, not to the busiest moment.

- **The user's own music:** `--music track.mp3` lays it under the whole film in place of the deck's
  music layers; the sound effects the scenes fire (hits, whooshes, ticks) stay. The track is looped
  or cut to the film's length, faded out at the end and lowered under the voice. `--music-level -3`
  moves it in dB. With a music clock, set the step lengths to the track's bars, not the kit's.
- **Loudness:** the mix is brought to -14 LUFS integrated with the true peak under -1 dBTP (`--lufs`
  changes the target). The master is made with a lower ceiling than that, because the AAC encode
  raises peaks; the renderer measures the finished file and corrects once if needed.
- A sparse score cannot reach -14 without being crushed: give it a sustained bed (a `pad` or `drone`
  level in the cue) or accept a lower target and say so. A film with no cues and no music is silent.
- The last 0.7 s always fades, so a film cut from the middle of a deck does not stop dead.

## 8. Formats

| Where | Size | Flag |
|---|---|---|
| Web, YouTube, X, a screen at a stand | 1920x1080 | `--size 1920x1080` (default) |
| Reels, Shorts, TikTok, stories | 1080x1920 | `--size 1080x1920` |
| Instagram and LinkedIn feeds | 1080x1350 or 1080x1080 | `--size 1080x1350` |

The deck reflows to a tall stage by itself (the same `narrow()` layouts a phone gets). On vertical
platforms the top eighth and the bottom fifth of the frame are covered by the platform's own buttons:
keep hook text and subtitles out of them, and look at the frames. Render each format from the same
deck; do not crop one from the other. `--fps 60` doubles the frames for fast interface motion; 30 is
right for almost everything.

## 9. Rendering

```bash
node scripts/render-film.mjs <deck> --out <film>/film.mp4 --draft            # half size, fast: judge rhythm
node scripts/render-film.mjs <deck> --out <film>/film.mp4 --narration <film>/narration --subtitles
node scripts/render-film.mjs <deck> --out <film>/reel.mp4 --size 1080x1920 --from stairs --to sea
node scripts/render-film.mjs <deck> --out <film>/film.mp4 --music track.mp3 --end-hold 4
```

- It uses the graphics card when there is one (about a third of real time at 1080p on a recent card:
  a seven-minute film took nineteen minutes) and falls back to software drawing (`--software`, many
  times slower). Run a long render in the background.
- The page runs on a virtual clock, so a slow frame costs time and never a dropped frame. For that to
  hold, scenes must keep to the kit's ways: time from `now()`, delays through `QX.later`, motion
  through springs, tweens and CSS transitions. A scene that reads the wall clock directly, plays a
  `<video>` element, or waits on the network in the middle of the film will not be captured
  faithfully (see `pitfalls.md`).
- The same deck gives the same picture every time: chance is drawn from a fixed seed (`--seed N` for
  another variation). Two renders of one scene matched on every frame. The sound is the same to the
  ear but not bit for bit (see `pitfalls.md`).
- A page error stops the render: no film is written from a broken page.
- Output: H.264, yuv420p, BT.709, constant frame rate, AAC. Next to it: `<name>-work/chapters.json`
  (the time of every step) and, with subtitles, `<name>.srt`. `--keep` keeps the silent picture, the
  score and the mix as separate files.
- Draft first. A full-quality render of a long film takes minutes; a draft shows the rhythm in a
  fraction of that. `--jpeg` is a middle way: full size, faster, slightly softer colour edges.

## 10. The QA gate

```bash
node scripts/check-film.mjs <film>/film.mp4 --size 1920x1080 --fps 30
```

It measures streams, length, loudness and true peak, black and frozen stretches and silences, and
writes three kinds of stills. Then **look at them**; the numbers do not see a wrong picture.

| Still | What to check |
|---|---|
| `hook.jpg` (seven frames of the first 3 s) | With no sound, can you say what the film is about? Is frame 0 a composed picture? |
| `sheet.jpg` (24 frames over the film) | Variety: no two neighbours the same. One accent thing per frame. Words readable at this size. Nothing cut off |
| `strip-<scene>.jpg` (five frames across a scene change) | The transition reads as a move, not a glitch; the new scene's words arrive, they are not half there |

A film is done when: the checker's verdict is PASS (or each note is explained as designed), you have
looked at the hook, the sheet and at least the strips of the scenes you changed, every number on
screen traces to the brief, and the narration says what the script says. Each `note` about a frozen
stretch or a silence is either a designed hold or a defect: decide which, do not skip it. Add up the
frozen stretches: more than about a tenth of the runtime means the script was paced for a presenter.

One fix round, then measure again. Fix structure and timing before surface.

## 11. The delivery report

Say plainly, and only what was measured or seen:

```
Film: <full path> (<seconds> s, <size>, <MB>)
What it says: <the one sentence>
Measured: loudness <x> LUFS, true peak <y> dBTP; black 0; frozen <n> (designed holds at ...)
Looked at: hook sheet, contact sheet, strips for <scenes>
Narration: <voice>, <n> lines, subtitles on/off      Music: the deck's score | <track>
Decisions I made for you: <each, with its reason>
Not checked: I cannot hear the mix or watch motion; the timing is exact by construction, the feel is yours to judge
```

Save the film and its work folder somewhere durable (scratch folders are wiped) and give the full
path. For sending, a compact copy is often needed (chat attachments have size limits):
`ffmpeg -i film.mp4 -c:v libx264 -crf 23 -c:a aac -b:a 128k -movflags +faststart compact.mp4`. Keep the
master.

## 12. Other alphabets

For Arabic, Hebrew and other right-to-left scripts:

- Set `dir="rtl"` and `lang` on the slide (or on `<main id="stage">` for a whole deck); the layout
  classes follow the direction.
- Words rise one word at a time, never letter by letter (the kit already animates per word).
- No letter-spacing on Arabic: add `letter-spacing: 0` for those headlines and for `.card .k` (the
  display tracking and the kicker's spacing are set for Latin type).
- Keep Latin terms, commands and product names left-to-right inside the line: `<span dir="ltr">`.
- The bundled Archivo has no Arabic glyphs: add an Arabic display face to `theme.css` (for example
  Cairo or IBM Plex Sans Arabic, both under the Open Font License) and name it first in
  `--font-display`. Line-height at least 1.3.
- The `words` set draws its letters from a canvas, so Arabic lines work there too once the font is
  loaded. Subtitles pick their direction from the text.
- Speak it with a voice of that language (`--voice ar-SA-HamedNeural`, `ar-EG-SalmaNeural`), and look
  at the stills: right-to-left layouts are the least tested part of the kit.

## 13. Recorded footage and other tools

| The job | Use |
|---|---|
| A film of a deck, or a film that explains an idea or facts in the 3D world | this kit and `render-film.mjs` |
| A promo that shows the real product (captured screens, a camera that follows the voice), or a movie-style trailer of type cards and a countdown | the `promo-film` skill, when the project has it. This kit shows real screenshots only as pictures on its `screens` set |
| Cutting and captioning recorded footage (a talking head, a screen recording, a voice memo) | the `remotion-best-practices` companion, directed by the rules below |
| A narrated walkthrough of a real application, clicked through in a browser | the `demo-creator` skill, when the project has it |
| The team already works in Remotion and wants the film as a Remotion project | `scripts/handover.mjs`, then the Remotion companion (see `companions.md`) |

This kit draws pictures; it does not edit video, and it cannot play a clip inside a scene while
rendering. When the job is footage, sections 1, 3, 5, 6, 7 and 10 of this page still direct it, and
these rules are added (from the owner's editing brief):

- **Probe first**: length, size, frame rate, loudness, and a transcript with word times. Write the
  brief from what the person actually says; never add a claim they did not make.
- **Editorial cut**: trim pauses longer than 0.4 s to about 0.15 s; cut only at word boundaries, with
  15 to 20 ms crossfades; hide a jump cut under a graphic or a change of framing.
- **Theme from the footage**: take the ground and the accent from the brand, or from the footage's
  own colours when there is no brand, and keep every graphic to those tokens.
- **Graphics explain**: a card, a number, a list or a label appears when the speaker says the thing
  it shows, holds for its reading time, and leaves. Vary the module from one to the next, and keep
  the speaker on screen for at least a fifth of the runtime.
- **Captions**: on by default, timed to the words, clear of the platform's buttons; right-to-left
  languages follow section 12.
- **Sound**: voice first; -14 LUFS, true peak under -1.5 dBTP; effects only on real events.
- Full-frame inserts (a chart, a counted number, a 3D beat) can be rendered here with
  `render-film.mjs --from x --to x` and laid into the edit as clips.
