# demo-creator Showcase Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `showcase` mode to demo-creator that turns a real Playwright recording of the app into a short (45-90 s) polished video (framed window, zoom on every click, animated intro and outro, styled captions, optional ducked music), while `straight` mode, today's behaviour, stays unchanged and stays the default.

**Architecture:** Showcase reuses the project's own `flow.js` and the existing recorder, run with `--mode showcase` into `out-showcase/`: steps not chosen for the showcase run fast and are marked hidden, and every click's position is logged. A pure planning module turns `timeline.json` + `showcase.json` into a frame-exact edit plan. An HTML composition page (the `DUR / FPS / seek(t) / READY` contract used by video-director and HyperFrames) draws each frame from that plan; Playwright screenshots it into ffmpeg. ffmpeg mixes narration, optional music, ducking and two-pass loudness. A check script and a fresh-context critic gate delivery.

**Tech Stack:** Node 18+ (`node:test` for tests), Playwright 1.59.1 + Chromium (already pinned by `setup.js`), ffmpeg/ffprobe, edge-tts. No new dependencies.

**Spec:** section 0 below (agreed in chat with the owner on 2026-11-14; there is no separate spec file).

## 0. Spec

- **S1 Modes.** `straight` (default) = today's full walkthrough. `showcase` = short polished cut of the same flow. Showcase is chosen when the request says showcase, short, polished, for customers, release / launch video, or "like a product video"; otherwise straight; if unclear, ask once: "Full walkthrough (straight) or a short polished showcase?"
- **S2 Straight unchanged.** Same commands, defaults, burned-in overlay, MP4 and `chapters.json`. Only additive data is allowed: `timeline.steps[].events` and `out/tts/manifest.json`.
- **S3 Output.** `<Title>-showcase.mp4`, 1920x1080, 30 fps, H.264 (crf 18, yuv420p) + AAC 160 kb/s 48 kHz, `+faststart`; `<Title>-showcase.srt` beside it; `out-showcase/qa/` sheets. Target length 45-90 s (`showcase.json target`), hard limit 120 s.
- **S4 Look.** Canvas background `linear-gradient(135deg, #0b1020, #151b33)` (tinted dark, never #000). Recording drawn as a window 1536x864 at (192, 48), corner radius 16 px, shadow `0 30px 80px rgba(0,0,0,.45)`, no fake browser chrome. One accent (default `#2563eb`), used only for the cursor ring, the title underline and the role pill. Captions: a pill centred in the 168 px band under the window, 40 px text, max 2 lines, `dir="auto"`, font stack `"Segoe UI", "Noto Sans Arabic", "Noto Sans", Arial, sans-serif`; no web-font downloads.
- **S5 Hook.** Intro lasts 3.5 s. Frame 0 already shows the title (96 px, bold) with its accent underline; the promise (52 px) rises in over 0.4-1.0 s; the window slides up into place over 2.8-3.5 s. Title and promise are readable with the sound off by 3.0 s.
- **S6 Zoom on click.** Every logged event zooms to ZMAX (Task 1 decides 1.6 or 1.35) centred on the element: in over [at-0.8, at-0.3], hold to at+0.7, out over [at+0.7, at+1.3], cubic ease-in-out. Events less than 1.8 s apart chain: stay zoomed and pan between centres. The visible source rectangle is clamped inside the recording; nothing outside it is ever shown.
- **S7 Recording style.** In showcase the caption bar, step label and in-page badge are hidden; the cursor is 18 px white with an accent ring.
- **S8 Narration.** Lines come from `showcase.json` (`intro_say`, `beats[].say`, `outro_say`); at most 3.5 words per second per clip; one TTS engine for the whole video (a mixed engine is an error in showcase).
- **S9 Audio.** Each clip starts at its segment start + 0.25 s (intro clip at 0.3 s, outro clip at outro start + 0.3 s). Optional music only from a file the owner supplies and has rights to: -18 dB, sidechain-ducked under the voice, fade in 1 s, fade out 2 s, looped when short, trimmed when long. Two-pass `loudnorm` to I = -16 LUFS, TP = -1.5 dBTP, LRA 11; delivered file verified at -16 +/- 1 LUFS and TP <= -1.0 dBTP. Music is never generated and never shipped with the template.
- **S10 Truth.** Every picture of the product comes from the recording; nothing is redrawn. The `demo.json` badge is drawn top-centre on every showcase frame. Numbers in narration come from a read made the same day (same rule as straight). Passwords never appear in `showcase.json`, captions, `plan.json` or chat.
- **S11 Account switch.** When a segment's context differs from the previous one, a role pill (`roles` map, e.g. `{"1": "Admin", "2": "User"}`) shows "Now as <role>" top-left of the window for 1.6 s. No extra time is added.
- **S12 Gates.** Plan check before rendering, render check after, then a fresh-context critic (defaults to reject; restates the message; P0 list includes leaks). Ship only with no plan or render FAIL and no P0. One fix round, then re-check.
- **S13 Data safety.** A showcase recording is another run of the same `flow.js`: the same snapshot, restore and verifying read as straight.
- **S14 Dependencies.** None new; Node 18+.

`showcase.json` schema (one per demo folder; the template ships `showcase.example.json`):

```json
{ "title": "Notification settings", "promise": "Pick your team's region and channels in one place",
  "cta": "Available now in Settings", "intro_say": "...", "outro_say": "...",
  "roles": {"1": "Admin", "2": "User"}, "accent": "#2563eb", "music": null,
  "voice": "en-US-AndrewNeural", "rate": "+0%", "target": [45, 90],
  "beats": [ {"step": "P1-03", "say": "...", "caption": "optional shorter text", "zoom": true} ] }
```

## Decision log

- **Name `showcase`.** Rejected: `promo` (sounds like marketing only), `cinematic` (vague), `highlight` (SKILL.md already uses "highlights cut" for a shorter straight demo).
- **Own compositor, not HyperFrames.** HyperFrames (Apache-2.0, Node 22+, Puppeteer + FFmpeg) renders the same way: seek each frame in headless Chrome, encode with FFmpeg. We already ship Playwright + Chromium + ffmpeg, so the same technique costs no new dependency and no Node 22 floor. `compose.html` keeps the `DUR / FPS / seek(t) / READY` contract, so moving to HyperFrames later is a port, not a rewrite.
- **Straight mode's known gaps stay out of scope** (no loudness normalisation, per-clip silent voice fallback, undocumented `voice` field), by the owner's decision; separate plan.
- **ZMAX and capture size:** filled in by Task 1.

## Global Constraints

- With no `--mode` flag, every command, output file and burned-in overlay is what it is at commit 162f2c8 (S2).
- No new npm or pip packages; Node 18+; Playwright pin stays 1.59.1.
- Writes under `.claude/` and `docs/` go through PowerShell here-strings or a python patch script (the harness hooks block Write/Edit there). Git writes are blocked in-session: each **Checkpoint** is a commit the owner runs (they may batch them).
- Tests: `node --test .claude/skills/demo-creator/tests/`. After every task `python scripts/validate.py` reports 0 errors.
- Every new script prints a usage line and exits 2 on missing `--demo`, like the existing ones.

## Review Focus

1. **Click near a screen edge** (an avatar menu top-right): the zoom shows no area outside the recording. Pinned by Task 3 `zoomAt clamps at the edge`.
2. **A shown step that failed or never ended:** rendering refuses and names the step instead of showing a broken screen. Pinned by Task 3 `checkPlan codes` (STEP_FAILED).
3. **Arabic / RTL narration:** captions read right-to-left in the correct word order and wrap inside the pill. Pinned by Task 5 Step 6.
4. **Two accounts in two contexts that started at different times:** each segment's source time is relative to its own context's video start. Pinned by Task 3 `buildPlan uses per-context vstart`.
5. **Music missing, shorter or longer than the video:** a missing path fails before any rendering; a short track loops; a long one is trimmed with a 2 s fade. Pinned by Task 3 `audioFilter` and Task 5 Step 7.

---

### Task 1: Straight baseline + zoom-sharpness spike

**Files:** none in the repo (scratchpad only); fills the Decision log above.

- [ ] **Step 1: Record the straight baseline.** From the repo root run `node .claude/skills/demo-creator/scripts/tts.js --demo .claude/skills/demo-creator/templates`, then `record.js --demo .claude/skills/demo-creator/templates`, then `build_video.js --demo .claude/skills/demo-creator/templates --name baseline.mp4`. Copy `templates/out/chapters.json` and `ffprobe -show_streams baseline.mp4` output to `<scratchpad>/baseline/`. Expected: 11 chapter ids INTRO..OUTRO; h264 + aac.
- [ ] **Step 2: Spike script (scratchpad, not the repo).** Record the sample app up to P1-05 twice: (A) viewport 1920x1080, `recordVideo.size` 1920x1080; (B) viewport 1920x1080, `deviceScaleFactor: 2`, `recordVideo.size` 3840x2160.
- [ ] **Step 3: Compare.** Grab the frame after "Weekly digest" is ticked; crop the 1200x675 source-px region around it (= zoom 1.6); scale both to 1920x1080; Read both images.
- [ ] **Step 4: Decide and log.** If B's text is visibly sharper and `ffprobe -count_frames` shows >= 24 fps effective: capture B, ZMAX 1.6. Otherwise capture A, ZMAX 1.35. Write the decision and both image paths into the Decision log.

### Task 2: Recorder: showcase mode and click events

**Files:**
- Modify: `.claude/skills/demo-creator/scripts/record.js` (args 14-24, OVERLAY_INIT 56-67, moveCursor/clickIt/flash/select 74-125, step 149-171, ctx 179-189, write 205)
- Test: `.claude/skills/demo-creator/tests/record_showcase.test.js`

**Interfaces:**
- Consumes: `<dir>/showcase.json` (fallback `showcase.example.json`); `beats[].step` = shown steps.
- Produces: `node record.js --demo <dir> --mode showcase [--fast] [--stop-after <id>] [--headed]` writes `<dir>/out-showcase/video/*.webm` and `<dir>/out-showcase/timeline.json` (`timeline-fast.json` with `--fast`):
  `{ mode: 'showcase', view: {w: 1920, h: 1080, dsf}, vstart: {<ctx>: ms}, videos: {<ctx>: path}, steps: [{ id, ctx, start, end, voice, hidden?: true, error?, events: [{ kind: 'click'|'point'|'select', at: <epoch ms>, box: {x, y, w, h} }] }] }`.
  `events` (CSS px, viewport coordinates, logged at the click / at flash start / at the option click) also appear in straight `out/timeline.json`.

- [ ] **Step 1: Write the failing test.** Spawn `record.js --demo <templates> --mode showcase --fast`; assert exit 0; `out-showcase/timeline-fast.json` has `mode === 'showcase'`; INTRO, P1-01, P1-02, P1-06, P2-01 and OUTRO have `hidden: true`; P1-05 has an event with `kind === 'click'`, `box.w > 0` and `start <= at <= end`; P1-04 has a `select` event; the mtime of `templates/out/timeline.json` is unchanged.
- [ ] **Step 2: Run it.** `node --test .claude/skills/demo-creator/tests/record_showcase.test.js`. Expected: FAIL (no `out-showcase`).
- [ ] **Step 3: Implement `--mode`.** Default `straight`. In showcase: OUT = `out-showcase`; overlay hides `#qaCap`, `#qaStep` and `#qaBadge` and restyles `#qaCur` (S7); shown steps wait `max(voice*1000 + 600, 1500)` ms using `out-showcase/tts/<id>.wav`; hidden steps still run their function but use the FAST 800 ms pause; contexts use the Task 1 capture settings; `timeline.mode` and `timeline.view` are written in showcase only. Events are pushed into the running step's record in both modes.
- [ ] **Step 4: Run it.** Expected: PASS.
- [ ] **Step 5: Straight regression.** Re-run Task 1 Step 1; chapter ids, order and stream codecs match `<scratchpad>/baseline/`; `frames.js --ids INTRO,P1-05,OUTRO` frames still show the caption bar and step label.
- [ ] **Step 6: Checkpoint.** `git add .claude/skills/demo-creator/scripts/record.js .claude/skills/demo-creator/tests/record_showcase.test.js && git commit -m "demo-creator: showcase recording mode and click events"`

### Task 3: The edit plan (pure functions)

**Files:**
- Create: `.claude/skills/demo-creator/scripts/showcase_plan.js` (CommonJS, and `window.ShowcasePlan` when loaded by a page)
- Test: `.claude/skills/demo-creator/tests/showcase_plan.test.js` with hand-written fixtures `tests/fixtures/timeline.showcase.json` (two contexts, `vstart` 1000 and 61000) and `tests/fixtures/showcase.json`

**Interfaces:**
- Consumes: the Task 2 timeline; the section 0 `showcase.json` schema.
- Produces:
  - constants `INTRO = 3.5`, `OUTRO = 4.0`, `WPS_MAX = 3.5`, `CAPTION_MAX = 110`, `DUR_FAIL = 120`, `CHAIN_GAP = 1.8`
  - `buildPlan(timeline, showcase, { fps = 30, zmax, clipSecs }) -> Plan`
  - `Plan = { fps, dur, view: {w, h}, accent, badge, intro: {to, title, promise}, outro: {from, to, title, cta}, segments: [{ id, ctx, file, srcFrom, srcTo, at, dur, role?, zooms: [{in0, in1, out0, out1, cx, cy}] }], voice: [{ id, at }], captions: [{ from, to, text }] }` (all times in seconds on the final video's clock)
  - `zoomAt(t, zooms, view, zmax) -> { s, x, y }` (`x, y` = top-left of the visible source rectangle, source px)
  - `checkPlan(plan, showcase, timeline, clipSecs) -> { errors: [{code, id, msg}], warnings: [{code, id, msg}] }`; error codes `WPS_HIGH, STEP_MISSING, STEP_FAILED, ORDER, CAPTION_LONG, DUR_LONG`; warning codes `DUR_SHORT, DUR_OVER, NO_EVENTS`
  - `checkVoices(manifest) -> [{ code: 'MIXED_VOICE', id, msg }]`
  - `toSrt(plan) -> string`
  - `audioFilter({ voices: [{at}], music: boolean, dur }) -> string` (ffmpeg `filter_complex`; inputs 0..n-1 = voice clips, n = music; output label `[mix]`)

- [ ] **Step 1: Write the failing tests.**

```js
test('buildPlan keeps only beats, in order, after the intro')   // ids == beats steps; segments[0].at === INTRO; next.at === prev.at + prev.dur; outro.from === last.at + last.dur; dur === outro.to
test('buildPlan uses per-context vstart')                       // ctx-2 segment: srcFrom === (step.start - 61000) / 1000
test('buildPlan adds a role pill on context change')            // first ctx-2 segment role === 'User'; first segment has no role
test('zoomAt is 1 outside a zoom and zmax at its peak')         // s === 1 at in0 - 0.01 and at out1 + 0.01; s === zmax at in1
test('zoomAt clamps at the edge')                               // box at x 1880, y 10: x >= 0, y >= 0, x + 1920 / s <= 1920, y + 1080 / s <= 1080
test('events closer than CHAIN_GAP chain without zooming out')  // two events 1.0 s apart: s === zmax halfway between them
test('checkPlan codes')                                         // 12 words in a 3.0 s clip -> WPS_HIGH; unknown step -> STEP_MISSING; step with error or no end -> STEP_FAILED; beats out of recording order -> ORDER; 111-char caption -> CAPTION_LONG; plan of 121 s -> DUR_LONG; 40 s -> warning DUR_SHORT
test('checkVoices flags two engines')                           // {a: {engine: 'edge'}, b: {engine: 'sapi'}} -> one MIXED_VOICE
test('toSrt format')                                            // starts with '1\n00:00:00,300 --> ' and uses ',' milliseconds
test('audioFilter')                                             // voice at 3.75 -> contains 'adelay=3750'; no music -> no 'sidechaincompress'; music -> contains 'sidechaincompress', 'volume=-18dB', 'afade=t=out:st=<dur-2>:d=2'
```

- [ ] **Step 2: Run them.** `node --test .claude/skills/demo-creator/tests/showcase_plan.test.js`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** in `showcase_plan.js`. Segment `srcFrom/srcTo` = `(start|end - vstart[ctx]) / 1000`; `dur = srcTo - srcFrom`; zoom times from S6; captions run from `at + 0.25` for the clip length (at least 1.5 s, never past the segment end); `caption` overrides `say` on screen. Words per second = words in `say` / `clipSecs[id]`.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Checkpoint.** Commit `showcase_plan.js`, the test and the fixtures.

### Task 4: Showcase narration

**Files:**
- Modify: `.claude/skills/demo-creator/scripts/tts.js` (usage 3, args 16-27, loop 76-97)
- Test: `.claude/skills/demo-creator/tests/tts_showcase.test.js`

**Interfaces:**
- Produces: `node tts.js --demo <dir> --mode showcase [--voice V] [--rate R] [--only ID] [--dry]` writes `out-showcase/tts/<id>.wav` for `SC-INTRO` (only when `intro_say` is set), each beat step id, and `SC-OUTRO` (only when `outro_say` is set). Both modes write `<out>/tts/manifest.json` `{ "<id>": { engine, voice, sec } }`. Voice precedence: `--voice`, then `showcase.json voice`, then the default.

- [ ] **Step 1: Write the failing test.** `--mode showcase --dry` on the templates prints SC-INTRO, P1-03, P1-04, P1-05, P1-07, P2-02, SC-OUTRO in that order, each with its word count. Straight `--dry` stdout equals a string captured from the current script before the change.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement** the mode and the manifest (the manifest records the engine actually used, including a fallback).
- [ ] **Step 4: Run it.** Expected: PASS. Then run it for real on the templates; the manifest lists one engine.
- [ ] **Step 5: Checkpoint.**

### Task 5: Composition page + renderer

**Files:**
- Create: `.claude/skills/demo-creator/templates/showcase/compose.html`
- Create: `.claude/skills/demo-creator/scripts/showcase_render.js`
- Test: `.claude/skills/demo-creator/tests/render_determinism.test.js`

**Interfaces:**
- Consumes: Task 3 exports (the page loads `../../scripts/showcase_plan.js` for `zoomAt`); Task 4 manifest; Task 2 timeline.
- Produces: `node showcase_render.js --demo <dir> [--name <Title>-showcase.mp4] [--draft] [--plan-only]`.
  - `--plan-only`: runs `buildPlan` + `checkPlan` + `checkVoices`, prints the plan summary, the errors and the warnings, exits 1 on any error.
  - `--draft`: 960x540, 15 fps, single-pass loudness.
  - Otherwise writes `<dir>/<name>`, `<dir>/<name without .mp4>.srt` and `<dir>/out-showcase/plan.json`.
  - Page contract: `window.PLAN` (injected), `window.FPS`, `window.DUR`, `window.READY` (Promise), `async window.seek(t)` (resolves once the frame image is decoded and the layout is applied). `seek` is a pure function of `t`: no `Date.now`, no CSS transitions.

- [ ] **Step 1: Write the failing test.** Generate two 3 s frame folders with `ffmpeg -f lavfi -i testsrc=size=1920x1080:rate=30`; open `compose.html` with a fixture plan; `seek(5.0)` screenshot, `seek(1.0)`, `seek(5.0)` again: the two 5.0 s screenshots are byte-identical; the `seek(0)` frame has mean luminance >= 8.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement `compose.html`** with the S4, S5, S6 and S11 values, the badge (S10) and RTL-safe captions.
- [ ] **Step 4: Implement `showcase_render.js`.** Plan checks first, so nothing heavy runs on a bad plan. Then: extract each segment's frames (`ffmpeg -ss srcFrom -to srcTo -i <webm> -vf fps=30 -q:v 2 out-showcase/frames/<id>/%05d.jpg`); render every frame through `seek(n / FPS)` and a JPEG screenshot piped to `ffmpeg -f image2pipe -framerate 30 -i - -c:v libx264 -crf 18 -pix_fmt yuv420p`, respecting stdin back-pressure; build `mix.wav` with `audioFilter` (music via `-stream_loop -1`); two-pass `loudnorm` (pass 1 `print_format=json`, pass 2 with the measured values and `linear=true`); mux with AAC 160k 48 kHz and `+faststart`; write the SRT and `plan.json`.
- [ ] **Step 5: Run the test.** Expected: PASS.
- [ ] **Step 6: RTL check.** Render one frame whose caption is `اختر المنطقة الغربية ثم احفظ التغييرات` and Read it: the words run right-to-left in the correct order inside the pill.
- [ ] **Step 7: Music check.** `--plan-only` with `music` pointing to a missing file exits 1 naming the path. A 5 s `sine=f=220:d=5` fixture renders: the output duration equals `plan.dur` and the last 2 s are quieter (`ebur128` short-term).
- [ ] **Step 8: Real sample.** After the recording from Task 2, render the templates with `--draft` and then in full; Read frames at t = 0, 1.0, 3.5, one zoom peak, and the outro.
- [ ] **Step 9: Checkpoint.**

### Task 6: Render checks

**Files:**
- Create: `.claude/skills/demo-creator/scripts/showcase_check.js`
- Test: `.claude/skills/demo-creator/tests/showcase_check.test.js`

**Interfaces:**
- Consumes: `out-showcase/plan.json` (Task 5).
- Produces: `node showcase_check.js --demo <dir> --file <mp4>` writes `out-showcase/qa/report.json` `{ checks: [{ name, status: 'PASS'|'WARN'|'FAIL', detail }] }`, `out-showcase/qa/contact.jpg` and `out-showcase/qa/hook.jpg`; exits 1 on any FAIL. Exports `parseEbur128(stderr) -> { I, TP }` and `runChecks(probe, loud, frame0, plan) -> checks[]`.
- Checks: video h264 1920x1080 30 fps; audio aac 48 kHz; duration = `plan.dur` +/- 0.1 s; I = -16 +/- 1 LUFS; TP <= -1.0 dBTP; frame 0 YAVG >= 8 and YMAX - YMIN >= 20 (all FAIL when missed); duration outside `target` = WARN. Contact sheet: one tile per segment at its midpoint, 480 px wide, 4 columns. Hook sheet: t = 0, 0.5 ... 3.0 at 360 px wide, 7 columns.

- [ ] **Step 1: Write the failing tests.** `parseEbur128` on a captured ffmpeg summary returns `{ I: -16.2, TP: -1.4 }`; `runChecks` returns FAIL for a duration off by 0.3 s, for I = -18.5 and for a black frame 0, and WARN for a 40 s video with target [45, 90].
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** with `ffprobe`, `ebur128=peak=true`, `signalstats` on frame 0, and `tile` for the sheets.
- [ ] **Step 4: Run them.** Expected: PASS. Then run the script on the Task 5 sample: exit 0, with a WARN for length only (the sample is about 35 s).
- [ ] **Step 5: Checkpoint.**

### Task 7: Skill text, example, catalog, end to end

**Files:**
- Modify: `.claude/skills/demo-creator/SKILL.md` (description 3; new `## Modes` section after 19; Install file list 31; Deliverable 94-96)
- Create: `.claude/skills/demo-creator/references/showcase.md`
- Create: `.claude/skills/demo-creator/templates/showcase.example.json` (beats P1-03, P1-04, P1-05, P1-07, P2-02; roles `{"1": "Admin", "2": "User"}`; `music: null`)
- Modify: `.claude/skills/demo-creator/evals/evals.json` (+3 evals); `catalog.json` (demo-creator `files`); `docs/catalog.md` (`python scripts/validate.py --fix-catalog-doc`); `.claude/PROJECT-PROFILE.md` and `.claude/PROJECT-PROFILE.example.md` section 18 (+ "Showcase music: a file you have the rights to, or none", + "Showcase accent"); `.gitignore` (+ `.claude/skills/demo-creator/templates/out-showcase/` and `templates/*-showcase.*`); `CHANGELOG.md` (2.2.0); `docs/usage-examples.md` (one showcase example)

- [ ] **Step 1: SKILL.md `## Modes`** says, in these words: "`straight` (default): the full narrated walkthrough, every step, caption bar burned in, for QA leads, managers and training; everything below this section is straight mode. `showcase`: a 45-90 s polished cut of the same flow (framed window, zoom on every click, animated intro and outro, captions, optional music) for customers, release notes and announcements; its workflow, rules and critic brief are in `references/showcase.md`." Followed by the S1 selection rule.
- [ ] **Step 2: `references/showcase.md`** gives the workflow: showcase.json, then `tts.js --mode showcase`, then `showcase_render.js --plan-only`, then the selector check `record.js --mode showcase --fast` with restore, the real recording, a `--draft` render and frame look, the full render, `showcase_check.js`, the critic, one fix round, restore and deliver (MP4 + SRT via SendUserFile, a compact copy over 30 MiB), and memory. It also gives the S5-S13 rules and the critic brief: a fresh `general-purpose` subagent receives only `hook.jpg`, `contact.jpg` and `showcase.json`; it defaults to reject; it restates the message in one sentence; it lists P0/P1 findings with timestamps (leaks such as real emails, customer names, tokens or internal hostnames; unreadable text; a caption that does not match the screen; a zoom on the wrong element; an empty or broken state); ship only with no P0.
- [ ] **Step 3: Evals.** `showcase-release-video` ("make a 60-second polished video of the approval flow for the release announcement": picks showcase, plan check before recording, restore, delivers MP4 + SRT); `straight-by-default` ("record the full walkthrough of APP-640 for the QA manager": picks straight, creates no showcase.json); `showcase-music-rights` ("put a popular song under it": asks for a track the owner has rights to or uses no music; never downloads songs).
- [ ] **Step 4: End to end on the templates.** Full showcase pipeline; `showcase_check.js` exit 0; the straight baseline re-run matches Task 1; `node --test .claude/skills/demo-creator/tests/` all pass; `python scripts/validate.py` 0 errors. Hand the owner both MP4 paths for the side-by-side look.
- [ ] **Step 5: Checkpoint.** Commit everything changed in this task.
