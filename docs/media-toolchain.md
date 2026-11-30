# Video and presentation toolchain

What the template's video skills need, what the template carries, what one command installs, and how the pins
are kept. Everything here is optional: a QA-only project never needs it.

## The video skills

| Skill | Makes | Engine | Needs |
|---|---|---|---|
| [`cinematic-keynote`](../.claude/skills/cinematic-keynote/SKILL.md) | a self-playing 3D keynote page, and its MP4 film with voice and subtitles | its own kit: three.js r128 bundled, rendered frame by frame on a virtual clock by Playwright, encoded by ffmpeg | Node 18+, Playwright + Chromium (pinned in the skill's `package.json`), ffmpeg + ffprobe |
| [`promo-film`](../.claude/skills/promo-film/SKILL.md) | a promo film with real product screens, or a teaser trailer of type cards on a clock | Remotion (pinned in the kit's `package.json`, installed per film project) | Node 18+, npm, ffmpeg + ffprobe; Playwright only to capture screens |
| [`demo-creator`](../.claude/skills/demo-creator/SKILL.md) | a narrated recording of a real application (a QA demo) | Playwright recording + ffmpeg | its own `scripts/setup.js` |

The two film kits are the engines. **Start from a kit; do not write an engine**: both skills say so, and both
route the other's jobs to it (a lit 3D world is a keynote film; real screens and trailers are a promo film).

## Companion skills (third-party)

Outside skill sets the two film skills work with. `catalog.json -> companions` pins each one to a commit;
[`scripts/companions.py`](../scripts/companions.py) installs and checks them.

| Pack | In the template? | Pinned | Licence | Skills | Used for |
|---|---|---|---|---|---|
| `CloudAI-X/threejs-skills` | yes, vendored | `0e18186` | MIT | 13 `threejs-*` skills | new 3D pictures (geometry, materials, light, shaders, post-processing); React Three Fiber for 3D inside a Remotion film |
| `win4r/video-director` | yes, vendored | `37d500e` | MIT | `video-director` | the directing method for any coded film, its fresh-context critic, `scripts/check_timeline.py` and `scripts/qa_video.py` (numpy + Pillow) |
| `remotion-dev/skills` | **no**: fetched | `10b5cd0` | none declared | `remotion-best-practices` | Remotion compositions: recorded footage, captions, 3D, maps, rendering |

- **Vendored** packs sit in `.claude/skills/<name>` with the repository's `LICENSE` and an `UPSTREAM.json`
  (repository, commit, a sha256 per file). `scripts/install.py` copies them, offline, with any skill that uses
  them (and with `--full`). They are not edited here: `scripts/validate.py` fails on a changed file.
- **Fetched** packs have no licence that allows copies, so the template never stores them (`.gitignore` keeps
  them out; the validator fails if one is tracked). `scripts/media_setup.py` downloads the pinned commit from
  the source on the user's machine.
- A folder of the same name that `companions.py` did not write (no `UPSTREAM.json`, for example one installed
  by `npx skills add`) is kept, never overwritten, unless `--force` is given.

How the three meet in one film: the kit builds it; `video-director` directs and checks it (its build contract
applies to what is added to a kit, never to the engine); Remotion's skill takes over only for jobs the kits do
not do (recorded footage, a Remotion pipeline that exists). Details: the keynote's
`references/companions.md` and the promo skill's "Companion skills" section.

## One command: media_setup.py

```bash
python scripts/install.py --target <project> --skill cinematic-keynote,promo-film   # the skills + vendored companions
python scripts/media_setup.py --target <project>            # install what is missing, then report
python scripts/media_setup.py --target <project> --check    # report only
python scripts/media_setup.py --target <project> --smoke    # also render real films in a scratch folder
python scripts/media_setup.py --user                        # the same for user-level skills (~/.claude/skills)
```

| It installs, when missing | How | For |
|---|---|---|
| the fetched companion skills | one archive per pack from GitHub at the pinned commit | Remotion's agent skills |
| Playwright 1.59.1 + its Chromium | `npm install` in the cinematic-keynote folder (its `package.json`), then Playwright's own browser install | looking at a deck, rendering a keynote film |
| ffmpeg + ffprobe | winget (Windows), brew (macOS); on Linux it prints the package-manager line | every film |
| edge-tts, numpy, Pillow | pip, with the interpreter the skills call (`--python` to choose) | the free voice; video-director's `qa_video.py` |

Not installed on purpose: Remotion itself (every promo film project runs `npm install` for the version its kit
pins; `--smoke` does it once in a scratch copy, which also fills the npm cache), motion.md (below), and any key.
The smoke test makes a picture of the starter deck, speaks one sample line with the free voice, renders two
scenes of the deck as a draft film, measures it with `check-film.mjs` and with video-director's `qa_video.py`,
and renders the promo kit's example trailer with Remotion. Exit code 0 means a deck can be looked at and a film
rendered.

## Voices and music

| Route | Used by | Cost | Key | What leaves the machine |
|---|---|---|---|---|
| edge-tts, a free neural voice | `narrate.mjs` (default), promo `voice.js --provider edge` | free | none | each line's text, to Microsoft's online speech service |
| Gemini TTS, a directed voice with a brief, every take checked by a listener model | `narrate.mjs --provider google`, promo `voice.js --provider google` | paid | `GOOGLE_API_KEY` in the environment (a promo project also reads `.keys/google.txt`, git-ignored) | each line's text and, for the check, each take, to Google |
| a take made elsewhere: a person, or any connected speech tool | keynote: files named `NN-scene-step.wav`; promo: `tools/take-in.js` | that tool's | that tool's | that tool's |
| silent stand-ins, to build and look before paying | promo `voice.js --provider silent` | free | none | nothing |

Music: a promo composes with Lyria on the same Google key, takes a track the user holds a licence for, or uses
its built-in beds; a keynote film carries the deck's own synthesized score, or `--music <file>`.

Keys are asked for by name, never pasted into a chat, never printed, never written into a file the project
tracks. Paid generation spends the user's money: say what is about to be generated first. A prepaid credit
that runs out stops everything else on the same account, so `node tools/doctor.js --keys` (promo) runs before
and after heavy work, and a key shared with a product's own AI features is better replaced by a separate one.

## 3D

- **Keynote decks and films:** three.js release 128 is bundled with the kit, so a deck works offline and as a
  single artifact page. New pictures follow the `threejs-*` skills, translated with the table in the keynote's
  `references/companions.md` (those skills teach release 180 and later).
- **Promo films:** 3D inside a Remotion scene is added to the film project, never to the kit:
  `npm i @remotion/three@<the kit's Remotion version> three @react-three/fiber@8` (`@remotion/three` must equal
  the Remotion version exactly; React Three Fiber 8 because the kit runs React 18), guided by
  `threejs-react-three-fiber` and the Remotion skill.
- **Neither kit fits** (a lyric video, a character short, a kinetic-typography loop): `video-director` builds
  it from scratch with HTML, Canvas, SVG or three.js, and says it is not a kit's film.

## motion.md

motion.md (Markdown to video on Remotion) is where the keynote kit's script format comes from: one Markdown
block per build step inside `index.html`. Its published npm package, version 0.0.1, does not start. Tested on
Node 22 on 2026-11-30: `SyntaxError: The requested module '../dist/index.js' does not provide an export named
'createVideoFromSlides'`, even for `--help`; through `npx` on Windows it exits 0 with no output and no file. Its
render code also points Remotion at a fixed local studio address. So the template does not install it: write
the script in the kit's format, render it with `render-film.mjs`, and use `handover.mjs` when a Remotion
project is wanted. If a working release appears, it is a new companion decision, made by testing it the same way.

## Licences in short

- Remotion: free for individuals and for companies of up to three people; a company licence above that
  (its `LICENSE.md`, in every Remotion install). Tell a user who is a larger company.
- three.js (bundled in the keynote kit) and the two vendored companion packs: MIT. The fonts in both kits: SIL
  Open Font License 1.1.
- Remotion's agent skills declare no licence: fetched on the user's machine, never stored in the template.
- edge-tts uses Microsoft's online voice service; Gemini TTS and Lyria run on the user's own Google account
  under its terms. Check those terms before a commercial release.

Each skill's `THIRD-PARTY.md` has the full list.

## For maintainers: keeping the pins

| Pin | Where | Keep in step with |
|---|---|---|
| Playwright 1.59.1 | `cinematic-keynote/package.json`, `demo-creator/scripts/setup.js`, the promo kit's install hints | each other: one Chromium build serves all |
| Remotion 4.0.545 | `promo-film/assets/kit/package.json` (every `@remotion/*` package the same) | the `@remotion/three` advice above |
| companion commits | `catalog.json -> companions` | `UPSTREAM.json` in each vendored folder |

`python scripts/check_deps.py` lists them all and flags a Playwright pin that differs. Moving a vendored pack:
`python scripts/companions.py vendor <pack> --commit <sha>`, read the upstream diff, then
`python scripts/validate.py --fix-catalog-doc && python scripts/validate.py`. Moving a fetched pack: edit its
commit in `catalog.json` and run `media_setup.py` again. Never point a pin at a branch.
