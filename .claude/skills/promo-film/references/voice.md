# The voice

```bash
node tools/voice.js <film>                      # the best route there is a key for
node tools/voice.js <film> --provider silent    # stand-ins (step 6: build and look before anything is paid)
node tools/voice.js <film> --provider edge      # the free neural voice
node tools/voice.js <film> --provider google    # Gemini TTS
node tools/voice.js <film> --only T3,T7 --force # voice these lines again
node tools/voice.js <film> --runs               # where speech is in each clip (to put a cue on a word)
```

A line that is already voiced is kept; a silent stand-in is replaced as soon as a real voice is asked for;
a changed line gets a new clip. Clips live in `public/vo/<film>/` and every frame of the film shares them.

## Why line by line

Voicing a whole film in one take looks cheaper and fails in ways that cost more: a take drifts in pace and
loudness, one came back with one line and eleven minutes of silence, and a single wrong word means
voicing everything again. Voicing a short line alone has its own trap: the model goes on and invents more
lines in the same style. So every request is one line with a brief that ends "say only these words, once,
and stop", and every take is checked before it is kept:

- **words**: a listener transcribes the clip; the clip is kept when the transcript holds the line
  (a word that sounds the same counts: "guessed" is written down as "guest");
- **pace**: words per minute inside the profile's range (a take that is mostly silence, or rushed, is
  thrown away);
- up to four tries, then the line is reported as failed. A failed line is a script problem as often as a
  voice problem: read it aloud.

## Profiles and voices

A film's script names a profile: `voice: 'explainer'` or `voice: 'trailer'`. The brief of each is in
`tools/voice-styles.js` (a person, a scene, how to speak); the voice names per provider are in
`brand.json` under `voice`. A brief describes a human situation, not audio settings: "a colleague showing
a tool they use every day" gets a better read than "calm, 150 words per minute" alone.

To choose a voice for a brand, voice ONE line that has the product's name in it with three or four voices
(change `brand.json`, run `--only <beat> --force`, keep each file) and let the user hear them. Decide once;
a film series keeps its voice.

A new profile (a different character) is a new entry in `tools/voice-styles.js` and its voices in
`brand.json`. Change a brief's `tag` when you change its words, and the lines are voiced again.

## Saying things right

- `brand.json` `voice.say` maps a written word to how it is said, everywhere: `"Acme": "Ak-mee"`. Check a
  product name with the user: a voice reads an unusual name its own way.
- A beat's `say` is that one line as spoken: numbers in words ("three hundred forty-one"), an address said
  aloud ("acme dot example dot com"), an abbreviation spelled out. Captions keep the written `vo`.
- A phrase that is heard as another phrase is a script problem. If a transcriber writes down a different
  word than you wrote, some listeners hear that too: rephrase the line.

## One sentence over two cards

A trailer often splits a sentence: "Something is coming..." on one card, "...and it is close." on the next.
Voiced apart, the second half starts like a new sentence. Give the first beat `join: true`: both are
voiced in one take and the take is cut at the pause, so the halves keep one intonation. Write the first
half ending in "..." and the second starting with "...".

## Takes made elsewhere

`node tools/take-in.js <film> <beat> <file>` brings in any recording (another service, a connected tool, a
human voice) as the clip of a line, trimmed and levelled like the others. `<beatA>+<beatB>` cuts one take
into a joined pair. It does not check the words: transcribe the file, or the finished film.

Mixing sources inside one film is audible when it happens between two neighbouring lines. Keep pairs of
parallel lines ("No X. No Y.") from one source and one request style, and put a change of source at a
scene break.

## The free voice

`--provider edge` uses Python's edge-tts package. It takes no brief, only a voice name, a pace and a
pitch, so it reads cleanly and acts nothing: fine for a draft, for an explainer in a hurry, or when there
is no budget. The trailer profile slows and lowers it. Check the service's terms before commercial use.

## Checking that it is one voice

Lines voiced one by one can drift. Signs to look for: a line noticeably faster or slower than its
neighbours (the tool prints words per minute), a last line that is almost whispered, a pair of parallel
lines with different melodies. Voice the odd one again (`--only <beat> --force`). The final judge is the
finished film: see the listening step in `sound.md`.
