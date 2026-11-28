# Pitfalls, each one met for real

Read this when something looks or sounds wrong, and before the final check.

## Words

| What happened | Why | Cure |
|---|---|---|
| A transcript of the finished film reads "Ten two minutes" for "And two minutes" | a clock tick fell on a weak first word; a transcriber (and some listeners) hears the click as a consonant | leave that one tick out: `skip: [[vb('T3', -0.1), vb('T3', 0.7)]]` on the pulse. The clock is not missed under a word |
| "Not guessed AI code" is heard as "Not guest AI code" | a near-homophone; no mix change helps | rephrase the line ("Not AI guesswork"), and tell the user you did |
| "mockup" is heard as "muck-up" in the mix, though the clip alone is right | this take's vowel sits on the edge; any background tips it | voice the line again and check the new take in the mix, not alone |
| After a short line the voice goes on with lines nobody wrote | a short line in a strong style invites a continuation | the brief ends with "say only these words, once" (the kit's does); the transcript check rejects the take |
| A whole-film take came back with one line and minutes of silence | long takes drift | voice line by line (the kit does) |
| A product name is said wrong | a voice reads an unusual name its own way | `brand.json` `voice.say`, and confirm the sound with the user |
| Two halves of one sentence sound like two sentences | they were voiced apart | `join: true` on the first half |
| A number is read digit by digit, or an address letter by letter | the written form was sent to the voice | the beat's `say` |

## Picture

| What happened | Cure |
|---|---|
| A headline touches the frame edge or is cut | break it with a bar in the text (one bar: the vertical frames only; two bars: every frame; see script.md, Text marks); with a new display font, measure `fonts.display.em` in `brand.json` |
| A word of a real screen is cut at a crop's edge after a second | the push-in; give the crop a margin, or a closer `boxV` for vertical frames |
| A crop cuts through a picture or a floating button | end crops in gaps; hide floating things in the capture |
| A label covers the thing it names, or leaves the frame | give the callout another `side`; the engine keeps it inside the frame |
| Text overlaps in the 4:5 or 9:16 frame only | you looked at the wide frame only. Look at all three |
| The first frame is black or empty in a feed | a promo puts its first line on frame 0 (`at: -2`); a trailer gets a cover picture (`finish.js --cover`) |
| A frame is in a fallback font | a font file is missing or misnamed in `brand.json`; `doctor.js` says so |
| The upload looks washed-out | the raw render was uploaded; deliver the `finish.js` master |

## Sound

| What happened | Cure |
|---|---|
| A hit covers the first word of the line that follows | more `lead` on the beat (0.45), a lower hit, and `sfxDuckDb` |
| The music has its own rhythm fighting the clock | compose the bed with "no rhythm", or use the dark bed |
| The title does not land | there was no silence before it. Mute the music, end the rise, stop the clock about a second early |
| The film is quieter or louder than others in the feed | deliver the rendered file, which is levelled; do not level it again |

## Process

- **Looking beats reasoning.** A layout bug costs seconds to see on a still and minutes to guess from
  code. Stills first, always, in every frame.
- **Draft silent, voice last.** Stand-ins cost nothing; a voiced film with a wrong line costs the line
  again.
- **Check the mix, not only the clips.** A clip can pass and the mix still lose a word.
- **A refused key is not a retry.** HTTP 402 is an empty prepaid credit: stop and tell the user. It may
  also be feeding something of theirs that just stopped working.
- **One source per film where you can.** A second voice source in the middle of a pair of lines is
  audible; at a scene break it is not.
- **Durable copies.** A working folder under a temporary path disappears. Copy the project (not
  `node_modules`, not `out/` except the delivery) somewhere that stays, and say where.
- **Shells eat backslashes.** A script that holds a regex or a Windows path, written through a shell
  here-document, may arrive with its backslashes gone. Write such files with the file-writing tool.
