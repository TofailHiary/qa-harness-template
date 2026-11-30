# Companion skills: three.js for new pictures, Remotion for footage, video-director for directing

Outside skill sets widen what this skill can do. All are optional. Look at the session's skill list
first: if a companion is there, load it with the Skill tool at the moment described below; if it is not,
carry on without it and tell the user in one line what it would have added and how to install it. Never
stop a deck or a film because a companion is missing.

| Companion | From | Load it when |
|---|---|---|
| `threejs-shaders`, `threejs-postprocessing`, `threejs-materials`, `threejs-lighting`, `threejs-geometry`, `threejs-animation`, `threejs-textures`, `threejs-performance`, `threejs-fundamentals`, `threejs-loaders` | community pack `threejs-skills` (MIT) | a scene needs a **picture the kit does not have** and you are about to write a custom set, a shader or an effect |
| `remotion-best-practices` | the Remotion team (official) | **recorded footage** has to be cut, captioned or composed (a talking head, a screen recording, clips), or the team wants the film as a **Remotion project** |
| `threejs-react-three-fiber` | the three.js pack | you are building 3D inside a Remotion film (its `ThreeCanvas` is React Three Fiber) |
| `video-director` | `win4r/video-director` (MIT) | you **direct** a film: its gates, its fresh-context critic and its two checks (`scripts/qa_video.py` on a rendered film, `scripts/check_timeline.py` on a timeline in its schema). The kit stays the engine (section 4) |
| `demo-creator` | the QA harness, when the project has it | the video is a narrated walkthrough of a **real application**, clicked through in a browser |
| `promo-film` | the project, when it has it | the film is a **promo that shows the real product** (captured screens, a camera that follows the voice) or a movie-style **trailer** of type cards. It names this skill for talks, pitches and films in the lit 3D world: the line runs both ways |

Getting them: in a project with the QA harness template, installing this skill brings the three.js pack and
`video-director` (the template carries both at a pinned commit, with their MIT licences), and
`python scripts/media_setup.py --target <project>`, run from the template, downloads Remotion's skill at its
pinned commit along with Playwright, ffmpeg and the voices. Without the template: the 3D pack with
`npx skills add CloudAI-X/threejs-skills`; Remotion inside a Remotion project with `npx remotion skills add`,
anywhere else with `npx skills add remotion-dev/skills --skill remotion-best-practices`; video-director by
copying the `video-director` folder of `win4r/video-director` into the skills folder.

Contents: which tool makes the film, Remotion, new 3D pictures (three.js skills), what glows, video-director.

## 1. Which tool makes the film

**A film of a deck, or a motion-graphics film from a brief, is made by this kit: `scripts/render-film.mjs`
(see `film.md`).** It renders the deck itself frame by frame, with its score, so nothing is rebuilt and
the film matches the deck exactly. (An earlier version of this page said the live page could not be
rendered frame by frame because it runs on the real clock. That was wrong in its conclusion: the
renderer gives the page a virtual clock, and the same page then draws one exact frame at a time.)

**motion.md** (Markdown to video on Remotion) is where this kit's script format comes from. Its published
npm package, version 0.0.1, does not start: tested on Node 22 on 2026-11-30, it stops with `SyntaxError: The
requested module '../dist/index.js' does not provide an export named 'createVideoFromSlides'`, and through
`npx` on Windows it exits with code 0, no output and no file, which looks like success. Do not install it for
a film: write the script in the kit's `index.html`, render it with `render-film.mjs`, and use `handover.mjs`
when the film has to become a Remotion project.

Remotion is the right tool for three other jobs:

1. **Recorded footage.** Cutting a talking head, captioning a screen recording, laying graphics over
   clips. This kit draws pictures; it does not edit video. Load `remotion-best-practices` and bring the
   direction rules of `film.md` with you (hook, reading time, pacing, loudness, the QA gate).
2. **A Remotion pipeline that already exists.** The team has compositions, a brand kit and a render
   setup in Remotion and wants this film inside it.
3. **Things Remotion has ready** and this kit does not: video inside the picture, word-timed captions
   over footage, maps, Lottie.

### Handing a deck over to Remotion (job 2)

1. **Load `remotion-best-practices` first** and follow it. It routes to its own references for creating
   a composition, markup rules, 3D, audio, captions and rendering. Its rules win inside the film.
2. **Export the talk.** `node scripts/handover.mjs <deck> --out <film>/handover --fps 30` writes the talk
   as data and changes nothing in the deck: `steps.json` (one entry per build step with its headline,
   narration, seconds, start frame and length in frames), `theme.json` (the colours and fonts) and
   `talk.md` (the script as written). These carry over directly:
   - *The script.* Each build step becomes one sequence of `durationInFrames`; the headline is the
     on-screen line, `narration` the spoken line.
   - *The theme.* The values of `theme.json` become a `theme.ts` object; load the same font files the
     way the Remotion skill describes for local fonts.
   - *The storyboard.* Same scenes, same pictures, same zoom plan. A zoom between scenes becomes a
     scale and opacity interpolation on two overlapping sequences.
   - *Stills, or whole shots.* `check-deck.mjs <deck> walk` writes one picture per stop. A set-piece
     that is not worth rebuilding can be rendered once with `render-film.mjs --from x --to x` and used
     in the Remotion film as a clip.
3. **Rebuild only the strongest set-pieces** in 3D, with `@remotion/three`. Load
   `threejs-react-three-fiber` for the React side. In Remotion every motion is computed from the frame
   number, so translate the kit's idioms:

   | In the kit | In Remotion |
   |---|---|
   | `set.to(i, {...}, delay)` (a spring) | `spring({ frame: frame - delayFrames, fps, config })` driving the same value |
   | `QX.tw(obj, { x }, { dur, ease })` | `interpolate(frame, [a, b], [x0, x1], { easing, extrapolateRight: 'clamp' })` |
   | `QX.later(ms, fn)` | a `<Sequence from={frames}>`, or a condition on the frame |
   | `W.fly(eye, target, dur)`, `W.route(keys)` | camera position and `lookAt` computed from the frame |
   | per-frame `update(dt, t)` | a pure function of `frame / fps`. No accumulated state, no `Math.random()` without a seed |
   | `F.go('dust' ...)` point formations | positions computed from the frame; a seeded generator for the scatter |
   | headline word rise (CSS transition) | `interpolate` on `transform` per word. No CSS transitions or animations |
   | `cue` and `A.sfx` (live synthesis) | audio files. Render the deck's score once with `render-film.mjs --keep` and use its `score.wav`, or supply a track |

4. **Render only when asked.** The Remotion skill says the same: preview first, render when the user
   says "render", "export" or "give me the MP4".

Remotion has its own licence: free for individuals and for companies of up to three people, paid above
that. Mention it once; the Remotion skill has a licence reference for the details.

## 2. New 3D pictures: the three.js skills

Load the matching skill **before** writing a custom set, a shader or an effect, read how the technique
works there, then write it the kit's way. The pack teaches the newest three.js (release 180 and later):
ES modules, `three/addons`, WebGPU and TSL. The kit runs **release 128 as one classic script** on WebGL2,
with no imports and no build step, because that is what an artifact page loads. Most code in those
skills will therefore not run as written. Translate:

| In the skill | In the kit |
|---|---|
| `import * as THREE from 'three'` | `const T = W.THREE` (it is also `window.THREE`) |
| `import { X } from 'three/addons/...'` | Not available. Bundled as classic scripts: `EffectComposer`, `RenderPass`, `ShaderPass`, `UnrealBloomPass`, `FullScreenQuad`, `CopyShader`, `LuminosityHighPassShader`, all on `T`. Anything else has to be added as a release-128 classic script (`three@0.128.0/examples/js/...`) in `js/vendor/`, loaded by a script tag before `engine.js`, published with the page, and listed in `THIRD-PARTY.md` |
| `WebGPURenderer`, `three/tsl`, node materials | Not available. Write GLSL: `material.onBeforeCompile` to extend a built-in material, or `ShaderMaterial` |
| a class that is `undefined` on `W.THREE` (`CapsuleGeometry`, `BatchedMesh`, `Timer`, `ColorManagement` ...) | It is newer than release 128. Build the shape another way, use `InstancedMesh`, use the engine's clock |
| `renderer.outputColorSpace`, `texture.colorSpace = SRGBColorSpace` | Do not touch colour handling. The kit renders with the release-128 defaults and takes every colour from `theme.css`; a tone shows exactly as authored |
| `new THREE.Scene()`, your own camera, renderer or `setAnimationLoop` | Never. The engine owns them. A set returns `{ group, update?(dt, t), fade?(v) }` from `W.define`; per-frame work goes in `update`; the camera is `W.fly`, `W.camFn`, `W.route` |
| `OrbitControls`, picking, drag (`threejs-interaction`) | Not for a deck: the presenter drives it |
| `MeshStandardMaterial`, environment maps, tone mapping | Possible, but off-style and outside the theme. The look is flat tones lit in steps: give new meshes `W.litMaterial(uFade, fog, colour)` so they take the same light, fog, fade and glow, and set `castShadow` / `receiveShadow` on them |
| instancing (`InstancedMesh`, `setColorAt`) | Same in release 128. `W.BoxSet` already wraps it with springs: start there |
| lights and shadow settings | One key light with hard shadows is set up. Change the shadow reach with the scene's `span`; do not add lights per set |
| `GLTFLoader` and model files | Not bundled. It can be added as a release-128 classic script, but whether the artifact host serves `.glb` files is unverified: test before promising a model. Boxes, canvases drawn in code and pictures on planes are safe. (A film has no such limit: it is rendered locally) |
| a post-processing chain on the whole picture | The kit draws the main picture straight to the screen on purpose (it keeps the smooth edges). Its one built-in effect is the glow below. A full-screen effect of your own means your own composer and a multisampled target: only when the piece really needs it, and check the frame rate |

What transfers without change: the mathematics (vectors, matrices, curves), buffer geometry and
attributes, GLSL itself, instancing, render targets, and the reasoning about performance (draw calls,
fill rate, shadow cost).

For a film, also keep to the virtual clock: animate from the `t` and `dt` the set's `update` receives,
never from `Date.now()` or a `THREE.Clock` of your own.

## 3. What glows

The kit has one post-processing effect, built from the bloom pass those skills describe and switched on
by one line in `scenes.js`:

```js
W.opts.glow = { strength: 0.8, radius: 0.5 };   // leave the line out for no glow
```

- **What blooms:** boxes in the accent tone (`W.BT.accent`) and boxes in the alarm tone (`W.BT.bad`).
  Nothing else. So the rule "one accent thing per view" also decides what shines. The points of the
  field stay out unless a scene asks for them: `glowPoints: 0.3` on the scene object lets its rain or
  its lit windows shine for as long as that scene is on.
- **How:** those things are drawn alone into a half-size picture (everything else black, so it still
  hides what is behind it), blurred, and added as light on top of the normal picture. The normal picture
  is untouched, which is why the edges stay smooth and the words stay as readable as before.
- **From a scene:** `W.glow(1.6, 0.3)` raises it for an impact, `W.glow(1, 1.5)` brings it back, `W.glow(0)`
  turns it off for a scene. `W.glowState` holds the composer and the bloom pass if you need them.
- **Options:** `strength` (how much light), `radius` (how wide), `points` (how much the field's points
  contribute in every scene; 0 by default, and a scene's own `glowPoints` is the better place),
  `threshold` (how bright something in the glow picture must be to bloom; the default keeps dim points
  out).
- **Your own set:** boxes glow by tone, nothing to do. A mesh with `W.litMaterial` glows only if its colour is
  exactly the accent or alarm colour. A set that must never glow (pictures, video) sets `noGlow: true`.
- **Cost:** one extra half-size draw and the blur. On a slow machine the world switches the glow off by
  itself before it touches the shadows.

## 4. video-director: a director next to the kit

`video-director` is a method for any film written as code: the stance, the decisions before the treatment,
gates between phases, a critic in a fresh context that defaults to reject, and two scripts. Much of
`film.md` was distilled from it, so the two agree; where they differ for this kit, `film.md` wins, because
it was measured on this engine. When both skills are loaded:

- **The kit builds the film.** Its "build contract (any engine)" applies to what you add to the kit (a new
  set, a new card), not to the engine: never rebuild the world, the score or the renderer in a page of
  your own.
- **Its gates and its critic fit this workflow.** Treatment before code, stills before the render, one fix
  round after a fresh-context critique: they map onto steps 3 to 8.
- **Its checks are a second opinion.** After `check-film.mjs`, run
  `python <skills>/video-director/scripts/qa_video.py <film.mp4> --out <film>-qa` (needs numpy and Pillow):
  it adds single-frame flashes, pops, cut detection, and contact sheets at phone size and of the first three
  seconds. `check_timeline.py` reads a `timeline.json` in its own schema (its `references/briefs.md`): write
  one only when a film is planned its way.
- **It builds what no kit draws.** A lyric video, a character short, a kinetic-typography loop or another
  look outside the lit 3D world: let video-director lead, and say that it is not this kit's film.
