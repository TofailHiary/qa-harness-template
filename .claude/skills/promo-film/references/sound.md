# Music and sound

You cannot hear. So sound is designed from rules that are known to work, placed by the builder to the
hundredth of a second, and then checked with a listener (the last section). Nothing here is tuned by ear.

## Sound effects

`node tools/sfx.js` makes every effect once, into `public/sfx/`. They are computed from oscillators,
noise and filters: no samples, nothing to license.

A **promo** places its own effects from its scenes: a whoosh into a product scene, a click under a click,
typing under typing, a tick as each number lands, a riser and an impact on the reveal. You add nothing
unless a moment needs one (`sfx: [[cue, 'chime', -12]]`).

A **trailer** is built from them. The set: `tr-tick` and `tr-tock` (the clock), `tr-punch` (a card lands),
`tr-braam` and `tr-boom` (the big hits), `tr-rise` and `tr-rise-short` (tension that stops dead),
`tr-pluck` and `tr-pluck-hi` (a low string pulse), `tr-drone` (the air after the title), and `tr-shepard`:
octave-spaced tones that climb for ever and never arrive.

## How a trailer's sound is built

The example (`films/example-trailer.js`) has every part. Keep the skeleton and move the cues.

1. **A clock on the grid.** `grid: 0.5` makes every beat start on a half second. A tick falls when the
   on-screen countdown's second changes (`align: sb(HIT, 0)`), a quiet tock on the half. Every cut then
   lands on a tick or a tock by construction.
2. **A hit on each card**, at the card's first frame: `tr-punch` for a line, `tr-braam` for the turn.
   Give the voice a `lead` of 0.3 to 0.5 s so the word comes after the hit, not under it.
3. **A rise that never arrives** from the first frame: `tr-shepard` placed by its END
   (`{ end: true, rampDb: 9, fadeIn: 3 }`), so a film of any length plays the last seconds of it, growing.
4. **Faster into the end**: tocks on the quarter for the last three seconds, or the pulse
   (`tr-pluck` four to the second, with `rampDb`).
5. **Real silence.** About 1.15 s before the title everything stops: the music is muted (`music.mutes`),
   the rise ends there, the clock stopped earlier. Alone in the silence, one last tick, one second before
   the hit. The picture goes black with it (`preOut`, or the title scene's `pre`).
6. **The hit**: `tr-braam` and `tr-boom` together on the title's first frame; the voice two seconds later,
   over the tail; `tr-drone` under the end card; the clock again, far away.
7. **Long sounds step back under the voice** (`sfxDuckDb: 7`): a hit's tail, the rise and the drone drop
   while a line is spoken. Short sounds (ticks) do not.

Levels in the example are a tested balance (voice clips are set to one loudness; ticks about 7 dB under
their own peak, the bed lower, the title hit loudest). Change them in small steps.

## Music

Three routes; ask the user which (keys.md).

**Composed** (a Google AI key): `node tools/music.js compose <name> "<description>"` writes
`public/music/<name>.wav` and prints its shape. Describe a structure with times, and what must NOT be in
it. A description that worked for a trailer bed:

> Instrumental score for a mystery teaser trailer. No vocals, no choir, no lyrics, no spoken words. There
> is NO rhythm in this piece: no percussion, no ticking, no pulses, no melody. 0:00-0:30 one continuous,
> slowly evolving low drone in D minor: sub-bass, bowed double basses holding long notes, a dark pad. From
> 0:12 a thin high string harmonic bends slowly upward; the tension rises and never releases. 0:30 one
> second of silence. 0:31 a single enormous low hit with a long dark tail. Leave the middle frequencies
> sparse for a voice-over.

Say "no rhythm" for a trailer bed: the film has its own clock, and a second pulse from the music fights
it. For a promo ask for a theme with a clear lift at one moment, and sync the reveal to it. A composed
track can ignore part of the brief (vocals appear, a rhythm sneaks in, the end is odd): look at its map,
ask a listener what is in it, and use the part that is right. Composing again costs again: tell the user
before a second try.

**A licensed track** the user gives you: put it in `public/music/`. The licence is theirs to hold; you do
not fetch music from the web.

**A plain bed** made here: `node tools/music.js bed dark` (a low drone that tightens; fits a trailer) or
`bed warm` (a soft major pad; keeps a promo draft from being silent). Honest about what they are.

### Syncing

`node tools/music.js map <file>` prints loudness every two seconds and the biggest rises. Pick the rise
that should carry the film's big moment and write its time as `music.hit`; name the film's moment in
`music.sync`. The builder shifts the track so they meet. Under the voice the track steps back by `duckDb`.

## Loudness and delivery

`tools/render.js` sets the whole film to -14 LUFS with a true peak of at most -1 dBTP (measured, two
passes). `tools/finish.js` then writes the delivery master: BT.709 colour with the tags platforms expect.
Without that step uploads come out washed-out or too dark.

## Listening without ears

```bash
node tools/render.js <film> --draft
node tools/listen.js <film> --check                       # every line of the script against the finished sound
node tools/listen.js out/<film>/<film>-draft.mp4 "<question>"   # anything else
```

`--check` needs a Google AI key. Without one, transcribe the film's sound with any connected
speech-to-text tool and compare by hand, or say that nobody listened.

Questions that find real problems: "Is any word hard to hear or masked? Name the word and the time."
"Is there real silence before the biggest hit, and when?" "Is the ticking too loud, too quiet or right,
against the voice?" "Does anything sound harsh, distorted or cheap?" "Is it one voice throughout?"

A transcript of the **finished mix** finds what a check of the clips cannot: a word that is clean alone
and lost under a sound. What to do with a miss is in `pitfalls.md`.
