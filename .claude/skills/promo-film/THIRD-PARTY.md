# Third-party files and services

## Bundled with the kit

| File | What it is | Licence |
|---|---|---|
| `assets/kit/public/fonts/archivo-latin.woff2` | Archivo, variable font, Latin subset (Omnibus-Type) | SIL Open Font License 1.1 |
| `assets/kit/public/fonts/jetbrains-mono-latin.woff2` | JetBrains Mono, variable font, Latin subset (JetBrains) | SIL Open Font License 1.1 |

A film for a brand with its own typeface should replace the two files and the `fonts` entries in
`brand.json` with that typeface, if its licence allows embedding in video.

Everything else in the kit was written for it: the engine, the tools, the sound effects and the beds
(computed from oscillators, noise and filters; no samples), and the three sample screens (drawings of a
made-up product).

## Not bundled: installed or used by whoever makes a film

- **Remotion** (npm packages `remotion`, `@remotion/bundler`, `@remotion/renderer`, `@remotion/cli`), the
  renderer. It has its own licence: free for individuals and for companies of up to three people, a paid
  company licence above that. `npm install` in the film project fetches it; the licence text is in the
  package.
- **Playwright** (npm package `playwright`), only to capture real screens. Apache 2.0.
- **ffmpeg** and **ffprobe**, on the PATH. LGPL or GPL depending on the build.
- **Google AI (Gemini TTS, Lyria, a Gemini model as listener)**, through the user's own key and account,
  under Google's terms for that account. Voices and music generated there are the user's to check for the
  use they intend.
- **edge-tts** (a Python package), the free voice route. It speaks through an online voice service of
  Microsoft: check that service's terms before commercial use.
- Any other speech, music or transcription service reached through a connector: under that service's
  terms, on the user's account.

## Companion skills, not in this folder

The QA harness template carries two outside skill sets next to this skill as pinned copies with their
licences, the three.js pack `CloudAI-X/threejs-skills` (MIT) and `win4r/video-director` (MIT), and downloads
a third, the official Remotion agent skills (`remotion-dev/skills`, no licence declared), from its source at
a pinned commit on the user's machine. None of them is part of this skill's folder.
