# Third-party files and sources

## Bundled with the kit

The kit works without a network connection, so it carries these files. Their licences allow that.

| File | What it is | Licence |
|---|---|---|
| `assets/kit/js/vendor/three.min.js` | three.js r128, the 3D library | MIT (the notice is in the file's header) |
| `assets/kit/js/vendor/three-post.r128.js` | six post-processing files of the same release, joined: `CopyShader`, `LuminosityHighPassShader`, `EffectComposer`, `RenderPass`, `ShaderPass`, `UnrealBloomPass` (from the npm package `three@0.128.0`, folder `examples/js`). Used for the glow | MIT (three.js authors; the notice is in the file's header) |
| `assets/kit/fonts/archivo-latin.woff2` | Archivo, variable font, Latin subset (Omnibus-Type) | SIL Open Font License 1.1 |
| `assets/kit/fonts/jetbrains-mono-latin.woff2` | JetBrains Mono, variable font, Latin subset (JetBrains) | SIL Open Font License 1.1 |

A deck for a brand with its own typeface should replace the two font files and the `@font-face` lines in
`theme.css` with that typeface, if its licence allows web embedding.

## Ideas and formats, no code

- **The script format** (`<script type="text/markdown" id="talk">`) follows motion.md, a project for
  writing videos in Markdown. Only the text format is shared; no code from that project is included.
  The `narration` key is this kit's own addition.
- **The film method** in `references/film.md` (the stance, the three decisions, the treatment table,
  the reading-time rule, the type floors, the loudness targets, the idea of a QA gate with stills) is
  distilled from the `video-director` skill, repository `win4r/video-director`, MIT licence. No file of
  it is included; the scripts here were written for this kit.
- **The footage rules** in `references/film.md`, section 13 (pause trimming, cuts at word boundaries,
  graphics that explain, right-to-left rules, the control-panel defaults) come from a film-editing
  brief the owner of this skill supplied. Its author is not known; no text of it is reproduced.
- **Narrated walkthroughs** (one sound file per step, the step waits for its voice, captions, a
  chapter file, a compact copy for sending) follow the practice of the owner's `demo-creator` skill.

## Tools the scripts call, not bundled

| Tool | Used by | Note |
|---|---|---|
| Playwright with Chromium | `check-deck.mjs`, `render-film.mjs`, `check-env.mjs` | Apache 2.0. Installed by the user |
| ffmpeg and ffprobe | `render-film.mjs`, `narrate.mjs`, `check-film.mjs` | LGPL or GPL depending on the build. Installed by the user. Films are encoded with its H.264 and AAC encoders |
| edge-tts (Python) | `narrate.mjs` | Optional. It sends each line's text to Microsoft's online speech service and returns the sound: do not narrate text that must stay private, and check that service's terms before a commercial release. Recorded voice files need none of this |

## Not bundled: the companion skills

`references/companions.md` names outside skill sets this skill works with: the official Remotion agent
skills (repository `remotion-dev/skills`) and the community pack `CloudAI-X/threejs-skills` (MIT). Neither is
included here. They are installed separately by whoever wants them, under their own terms. Remotion itself
has its own licence (free for individuals and for companies of up to three people, paid above that).
