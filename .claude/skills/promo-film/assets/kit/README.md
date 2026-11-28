# Film project

Made from the promo-film kit. One film = one script in `films/`. The brand is `brand.json`.

```
npm install                                  once
node tools/doctor.js                         what works here, what is missing
node tools/sfx.js                            once: every sound effect, synthesised
node tools/music.js bed dark                 a plain bed (or compose / bring a track)
node tools/voice.js <film> --provider silent stand-ins, to look at the film first
node tools/build.js <film>                   the timeline (add --format portrait | tall)
node tools/stills.js <film> 1 4 9 --sheet    look at frames
node tools/voice.js <film>                   the real voice
node tools/render.js <film> --draft          a quick film to listen to
node tools/finish.js <film> --cover 9.5      all three frames, mastered, with covers and captions
```

Keys are read from the environment (`GOOGLE_API_KEY`) or from `.keys/google.txt`, which git ignores. Never put
a key in a script, a commit or a chat.
