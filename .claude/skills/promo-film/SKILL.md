---
name: promo-film
description: Use whenever the user wants a promo, product, launch or explainer film that shows the real product on screen (captured screens, camera moves, a voice-over, music), or a cinematic teaser or movie-style trailer made of type cards, a ticking countdown and a deep voice, for social media or a launch. Works from the user's own description and asks which voice and music keys they have. Not for a 3D keynote film (cinematic-keynote) or a live click-through recording (demo-creator).
compatibility: Node 18+, npm, ffmpeg and ffprobe. Remotion (installed by npm into the film project). Playwright with Chromium only to capture real screens. For the voice and the music a Google AI key, or a connected speech tool, or Python with edge-tts (free), or none (silent stand-ins and a built-in bed). tools/doctor.js reports what a machine has.
metadata:
  version: "1.0.1"
---

# Promo film

A short film made from a script, not from footage. Two languages, one kit:

| | **Promo** | **Trailer** |
|---|---|---|
| What it is | The product doing its job: the pain, the name, real screens with a camera that follows the voice, real numbers, the way in | A teaser: black screen, type cards that land on a clock's tick, one glimpse of the real thing, silence, the title |
| Says | what it is and why to try it | almost nothing, on purpose |
| Voice | a peer explaining (`voice: 'explainer'`) | a deep, quiet narrator (`voice: 'trailer'`), or no voice |
| Length | 30 to 90 seconds | 20 to 50 seconds |
| Use it | launch day and after | before the launch |

The kit in `assets/kit/` is a complete, working film project: the engine (Remotion), every scene of both
languages, the sound design, and tools for the voice, the music, the screens, the build and the render.
**Start from it. Do not write an engine.** Its timing, its sound mix and its layouts for three frame shapes
took many rounds of looking at real frames and transcripts to get right.

If a `PROJECT.md` sits next to this file, read it first: it holds this project's own studio, brand, voices
and rules, and it wins over the defaults below.

## When this is the wrong tool

- A narrated click-through of the live product, recorded as it happens: that is a screen recording
  (the `demo-creator` skill if it is installed). This skill composes stills; it never records.
- A talk, a pitch, or a film in a lit 3D world: the `cinematic-keynote` skill.
- Cutting or grading existing video footage: this kit has no footage track.

## Companion skills

Outside skills this one works with when the session has them (the QA harness template installs them next to
this skill; its `scripts/media_setup.py` fetches the Remotion one). Never stop a film because one is missing.

- `remotion-best-practices`: Remotion beyond this kit's scenes (a new composition, captions over footage, maps,
  Lottie, transparent renders). Inside the kit, the kit's own rules win.
- `threejs-react-three-fiber` and the other `threejs-*` skills: 3D inside a scene. Add it to the film project,
  never to the kit: `npm i @remotion/three@<the kit's Remotion version> three @react-three/fiber@8` (version 8
  because the kit runs React 18).
- `video-director`: directing and checking. Its gates and its fresh-context critic fit steps 4 to 9, and
  `python <skills>/video-director/scripts/qa_video.py <film.mp4> --out <film>-qa` is a second opinion after
  `finish.js`. This kit still builds the film: its build contract applies to what you add, never to the engine.

## Workflow

Paths such as `assets/kit/` and `references/` are inside this skill's folder; the film project you build
lives in a working folder of its own. Each step names the reference to read when you reach it.

### 1. Get the brief

Write down, and ask only for what you cannot find:

- **Promo or trailer.** If the user gave a few short lines and wants mystery, it is a trailer. If they
  want people to understand the product, it is a promo. One request can be both: a trailer now, a promo
  for launch day.
- **Who watches, and the one thing they should do afterwards.**
- **The words.** When the user gives their own text, keep it. You may cut it into trailer rhythm or fix a
  line that will be misheard, and you say exactly what you changed and why.
- **The facts.** Every number about the product is true and has a source the user can show. A teaser may
  promise; it may not invent. Only show what exists and works.
- **The brand**: a dark ink, a light paper, ONE accent and the text colour that sits on it, the fonts, the
  logo, how the name is said. Look for a brand folder or design tokens in the project before asking.
- **Where it will be posted**: that decides the frames (16:9, 4:5, 9:16) and whether it must work muted.

### 2. Ask which keys they have

Do this before building anything that needs them, in one question. Read `references/keys.md` first: it has
the table to show the user, what each route costs, and how a key is handed over safely.

| Needs | Best | Also works | With nothing |
|---|---|---|---|
| Voice | a Google AI key (Gemini TTS: directed, natural) | a connected speech tool (take in the file with `tools/take-in.js`); Python with edge-tts (free, no direction) | silent stand-ins; or a film with no voice |
| Music | the same Google AI key (Lyria: composed for this film) | a track the user holds a licence for | the built-in bed (`tools/music.js bed dark` or `bed warm`) |
| Ears | the same Google AI key (a listener checks the words in the mix) | a connected transcription tool | you say plainly that nobody listened |

A key comes in through the environment (`GOOGLE_API_KEY`) or the project's `.keys/google.txt` (git-ignored).
Never ask for it in the chat, never print it, never write it into a script, a commit or a log. If the user
pastes one anyway, use it through the environment for this session and tell them to replace it afterwards.
Paid generation spends the user's money: say what you are about to generate, and run
`node tools/doctor.js --keys` before and after heavy work (a prepaid credit that runs out stops everything
else on the same account).

### 3. Set up the project

```bash
cp -r <skill>/assets/kit <work>/film && cd <work>/film
npm install                # Remotion; the first render also downloads its browser, once
node tools/doctor.js       # what works here, what is missing
node tools/sfx.js          # once: every sound effect, synthesised
```

Then edit `brand.json` only: it is the single place the name, the colours, the fonts and the logo live.
One ground pair (ink, paper), one accent. The accent is always a fill with `onAccent` text on it; a second
accent makes both meaningless. A new display font needs its `em` value measured on a still (see the file).
Remotion is free for individuals and small companies and needs a company licence above that: tell a user
who is a larger company.

### 4. Write the script

One film is one file, `films/<id>.js`: a list of **beats**. A beat is one spoken line (`vo`), the scene it
opens or adds to, and cues that tie pictures to words. Copy `films/example-promo.js` or
`films/example-trailer.js` and read `references/script.md` for every scene type and field.

Write all the `vo` lines first and read them top to bottom as a text. If the argument does not work as
plain sentences, no scene will rescue it.

### 5. Real screens

A promo shows the product as it is; a trailer may show one or two glimpses. Capture them with
`tools/capture.js` (read `references/capture.md`): sharp pictures of real states plus the boxes of the
things the film frames, clicks or labels. Never draw a screen the product does not have. Capture with a
test account, sign in without showing a form, and mask anything personal.

### 6. Build it silent, and look

```bash
node tools/voice.js <id> --provider silent       # stand-ins with plausible lengths: nothing is spent yet
node tools/build.js <id>                         # and --format portrait, --format tall
node tools/stills.js <id> 0.5 4 9 14 20 --sheet  # then open the sheet and LOOK
```

You cannot judge a film from its script. Look at every scene in every frame you will deliver. What goes
wrong most: a line too long for the frame (break it with `|` or `||`); a word of a real screen on the
frame edge (give the crop a margin); a label covering its subject; text overlapping in the vertical
frames; a number that does not match its source. Fix, build, look again.

### 7. The voice

```bash
node tools/voice.js <id>             # the best route there is a key for; add --provider to choose
```

Each line is one request and each take is checked (its words by a listener, its pace). Read
`references/voice.md` for the briefs, choosing a voice, names that must be said a certain way, a sentence
split over two cards (`join`), and takes made elsewhere. If the key is refused the tool stops: do not loop;
tell the user and offer another route.

### 8. Music and sound

Read `references/sound.md`. In short: a promo's sound effects place themselves from its scenes and it needs
one track (composed, licensed, or the plain bed). A trailer's sound IS its design: a clock on the grid,
hits on the cards, a rise that never arrives, real silence before the title, one last tick. The example
has all of it; keep the skeleton.

### 9. Listen without ears, then finish

```bash
node tools/render.js <id> --draft
node tools/listen.js <id> --check        # the finished sound against the script, line by line
node tools/finish.js <id> --cover 9.5    # three frames, mastered, with covers and captions
```

A word a transcriber gets wrong in the full mix is a word some people will miss. The usual causes and
cures are in `references/pitfalls.md` (a tick on the word, a near-homophone, a hit under the line). Then
deliver, copy the project somewhere durable, and report what you verified and what you did not: for
example "every line of the 16:9 mix was heard as written by a listener model; nobody has watched it with
human eyes and ears; I did not upload anything".

## What makes these films good

- **One idea per film**, said in the first three seconds for a promo and withheld until the last three for
  a trailer.
- **Real things only.** Real screens, real numbers, the user's own claims. The moment a viewer catches one
  fake screen, every true one is doubted.
- **Words are pictures.** Every spoken line is also on screen, so the film works muted; one phrase per
  headline carries the accent.
- **Cuts land on sound.** A trailer cuts on its clock; a promo's camera moves when the voice names the thing.
- **Stillness and silence are part of it.** Hold after a hit. The second before the title is black and
  quiet, and that is why the title lands.
- **Composed per frame.** The 4:5 and the 9:16 versions have their own line breaks and crops; they are not
  the wide film with the sides cut off.

## Before you say it is done

- [ ] You looked at frames of every scene in every delivered frame shape.
- [ ] Every number and claim on screen matches its source, and the user's changed lines are listed.
- [ ] No sample text or sample screen from the kit is left (search for "Fieldnote", "sample").
- [ ] The words of the final mix were checked (a listener or a transcript), or you say they were not.
- [ ] No key is in any file of the project, in the chat, or in what you report.
- [ ] The user knows where the files are, which frame goes where, and what was not verified.

## Files

```
assets/kit/                 the film project: copy this
  brand.json                the brand: name, colours, fonts, logo, voices, how words are said
  films/                    one script per film: example-promo.js, example-trailer.js
  src/                      the Remotion engine: Film, scenes (promo), trailer (teaser), AppStage (real screens)
  public/                   fonts, the sample screens; voice, sounds, music and timelines are made here
  tools/doctor.js           what this machine and its keys can do
  tools/voice.js            the narration, line by line, checked     tools/take-in.js   a take made elsewhere
  tools/music.js            compose, measure, or a plain bed         tools/sfx.js       every sound effect
  tools/capture.js          real screens and their boxes             tools/build.js     script -> timeline
  tools/stills.js           frames to look at                        tools/render.js    the film
  tools/listen.js           a listener for a director without ears   tools/finish.js    all frames, mastered
references/                 script, keys, voice, sound, capture, pitfalls
```
