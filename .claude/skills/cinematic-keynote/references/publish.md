# Publishing and handing over

## As a Claude artifact

The deck is a custom page with supporting files. (The Slides artifact type does not fit: it takes
slide data, not a scripted 3D page.)

1. Load the artifact design guidance your session asks for before publishing a page, then publish
   `index.html` with **every other file listed** and the deck folder as the root:

   ```
   Artifact publish
     file_path: <deck>/index.html
     root:      <deck>
     files:     theme.css, core.css, cards.css, deck.css, js/engine.js, js/world.js, js/audio.js, js/helpers.js,
                js/scenes.js, js/vendor/three.min.js, js/vendor/three-post.r128.js,
                fonts/archivo-latin.woff2, fonts/jetbrains-mono-latin.woff2,
                and every image the deck loads (img/...)
     icon:      presentation
     description: one sentence on what the talk is
   ```

   The page keeps its own contract: no doctype or `<html>` wrapper in `index.html` (the host adds
   them), a two-to-four-word `<title>`, scripts and fonts loaded from the deck's own files so nothing
   depends on the network. A file missing from the list is a 404 on the live page and usually a black
   screen: build the list from the folder (`find . -type f`), not from memory.
2. List the artifact's files and compare the count with the folder.
3. Give the user the link. It is private until they share it from the page's Share menu; say so if
   the deck is for other people.

**Versions.** Publishing the same file path again updates the same link. A rebuilt or restyled deck
that the user should compare with the old one goes to a new folder and so a **new link**; a small fix
goes to the same link. When in doubt, new link, and keep the old one working.

**Deep links.** `#sceneid` at the end of the link opens the deck on that scene.

**Size.** The kit is about 0.8 MB, most of it three.js. Pictures are the only thing that grows it:
use WebP, 1600 to 2200 pixels wide, a few hundred kB each at most.

## Without an Artifact tool

The folder is a static site. Any static host works, and so does opening it locally:

```bash
node scripts/check-deck.mjs <deck> serve     # prints the local address to open
```

Opening `index.html` straight from disk does not work: the file is a page fragment and needs the
wrapper the server (or the artifact host) adds.

## A film

A film is a file on the user's machine, not a page. Save it and its work folder (`chapters.json`, the
`.srt`, the narration) in a durable folder and give the **full path**. Say its length, size and what
was measured (`film.md` has the report template).

- Chat and mail have size limits, and a full-quality film is roughly 20 to 30 MB a minute. For
  sending, make the compact copy described in `film.md` and keep the master.
- An artifact page can carry a film only as a supporting file, and hosts limit the size of one binary
  file (15 MB on Claude artifacts): enough for a short compact reel, not for a master. Check the size
  before promising a link; otherwise the deck is the link and the film is the file.
- The narration folder holds a voice: if it was made with an online speech service, say which.

## Keep the source

Scratch folders are wiped. Copy the finished deck folder to a place the user will find again (the
project, or a folder they name) and tell them the path. Keep the version they liked separate from the
version in progress.

## What to tell the user

Three things, in plain words: the link (and that it is private until shared); how to drive it
(arrows or Space, F full screen, A autoplay, N notes, O overview, M mute, B black; "Play it for me"
runs it alone); and what you verified. For example:

> Walked all 31 stops in a headless browser at desktop and phone size: no errors, sound at every
> stop. The published page has all 15 files. I could not open the link itself, it needs your sign-in.

Never say it works on their screen; you saw a headless render. If something could not be checked
(no Playwright, no sound device), say which thing and how they can check it in a minute.
