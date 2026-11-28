# Keys: what needs one, how to ask, how to keep it safe

A film needs three kinds of generation. Each has a paid route that sounds best and a free route that
still works. Ask the user once, before building, with a table like this one:

> To make the voice and the music I can use one of these. Which do you have?
>
> | | Route | What you need | Cost |
> |---|---|---|---|
> | Voice | **A.** Gemini TTS: a directed, natural voice | a Google AI key (from Google AI Studio) | paid per use, small for a short film |
> | | **B.** a speech tool already connected to this session | nothing more | paid on that account |
> | | **C.** a free neural voice (edge-tts) | Python | free; no acting direction |
> | | **D.** no voice: words on screen, music and sound only | nothing | free |
> | Music | **A.** composed for this film (Lyria) | the same Google AI key | paid per track |
> | | **B.** a track you hold a licence for | the file | yours |
> | | **C.** a plain built-in bed | nothing | free |
>
> Put a key in an environment variable called `GOOGLE_API_KEY`, or in the file `.keys/google.txt` in the film
> folder. Please do not paste it into this chat.

Then go on with what they have. Do not wait for a key to start: step 6 of the workflow (build it silent,
look) needs none, and it is where most of the work is.

## Handing a key over

- **Environment variable**: `GOOGLE_API_KEY` (a second key, tried when the first is refused:
  `GOOGLE_API_KEY_2`). Set in the shell that runs the tools, not in a script.
- **Private file**: `.keys/google.txt` in the film project, one key per line. The kit's `.gitignore`
  excludes `.keys/`. `FILM_KEYS_DIR` points somewhere else.
- The tools read a key from one of these and never print, log or write it. Messages name a key by its
  position ("key #1").

What you must never do with a key: ask for it in the chat; echo it; put it in a command line that is
shown or logged; write it into a script, a config that is committed, a film file, a report or a memory
note. If the user pastes one into the chat anyway, set it in the environment for this session only, tell
them it is now in the conversation history, and ask them to replace it when the film is done.

## Is the account still alive?

```bash
node tools/doctor.js --keys      # per key and model: ok, or the refusal
node tools/doctor.js --models    # which voice, listener and music models a key can use
```

| Answer | Meaning | What to do |
|---|---|---|
| HTTP 402 | the prepaid credit is used up | stop; tell the user; nothing you retry will work |
| HTTP 429 | a quota for this model (often a daily count) | use the next model in `tools/models.json`, another route, or wait |
| HTTP 401 / 403 | the key is refused | ask the user to check the key and that the API is enabled |
| HTTP 404 | this key has no such model | `--models`, then fix `tools/models.json` (names change over time) |

Run `--keys` **before and after** heavy voice or music work. A real case: a day of voice takes, music and
listening checks emptied a prepaid credit that the user's own product also ran on, and the product's AI
features answered errors until credit was added. So ask whether the key is shared with anything that must
stay up. If it is, a separate key with its own budget for film work is the fix, or a route that bills
elsewhere.

When a tool stops with "the Google key was refused", do not loop. Lines already voiced are kept; offer the
user another route for the rest.

## A connected speech tool (route B)

If this session has a connector or MCP server for a media service, it can make the same takes without a
key in your hands. The names of such services' models change, so search the connector's catalogue for
"text to speech" and for "speech to text" rather than trusting a name from memory, and read the model's
input fields before the first call. The pattern that worked:

1. One request per line (or per joined pair): the text, the voice, and the delivery brief as the model's
   style instruction. Use the brief from `tools/voice-styles.js`, ending with "say only these words, once".
2. Transcribe the returned file with the service's speech-to-text model and compare with the line.
3. Download the file and bring it in: `node tools/take-in.js <film> <beat> <file>`
   (`<beatA>+<beatB>` for a joined pair; it is cut at the pause).
4. After rendering, transcribe the finished film's sound the same way: a clip can be right and the mix
   still hide a word.

Paid work on a connector spends the user's money too: say what you will generate first.
The same voice name on two model versions is close but not identical: keep one model inside one film
where you can, and put the change at a scene break where you cannot.

## Nothing at all

Without any key or tool the kit still makes a finished film: the free voice (`--provider edge`) or no
voice, the built-in bed, and every sound effect. Say what a key would add (a directed voice, a composed
track, a listener's check of the mix) and let the user decide.
