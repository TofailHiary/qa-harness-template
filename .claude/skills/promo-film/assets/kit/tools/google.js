// The Google AI API as the kit uses it: a voice (Gemini TTS), a listener (a transcript or a judgement of a sound
// file) and music (Lyria).
// Keys: the environment (GOOGLE_API_KEY, optional GOOGLE_API_KEY_2 or GEMINI_API_KEY), or a private file in the
// project, .keys/google.txt, one key per line (the .keys folder is git-ignored; FILM_KEYS_DIR moves it).
// A key is never printed, logged or written anywhere by these tools: messages name a key by its position only.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ROOT, models } = require('./lib');

const API = 'https://generativelanguage.googleapis.com/v1beta';

function keys() {
  let list = [process.env.GOOGLE_API_KEY, process.env.GOOGLE_API_KEY_2, process.env.GEMINI_API_KEY].map((k) => String(k || '').trim()).filter(Boolean);
  if (!list.length) {
    const f = path.join(process.env.FILM_KEYS_DIR || path.join(ROOT, '.keys'), 'google.txt');
    if (fs.existsSync(f)) list = fs.readFileSync(f, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  }
  return [...new Set(list)].map((key, i) => ({ i: i + 1, key }));
}
const hasKey = () => keys().length > 0;

// `${key position}|${model}` refused in this run for credit, quota or permission: not asked again.
const spent = new Set();

/**
 * POST generateContent with the first model and key that still answer.
 * kind: 'tts' | 'listen' | 'music' (the lists in models.json) or a model name.
 * Throws an Error with .allSpent = true when every key and model refused; its message says why, by key position.
 */
async function generate(kind, body, { tries = 2 } = {}) {
  const list = models()[kind] || [kind];
  let last = 'no Google key: set GOOGLE_API_KEY, or put the key in .keys/google.txt';
  for (const model of list) {
    for (const { i, key } of keys()) {
      if (spent.has(`${i}|${model}`)) continue;
      for (let t = 0; t < tries; t += 1) {
        const r = await fetch(`${API}/models/${model}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => ({}));
        if (r.ok) return { j, model, keyIndex: i };
        last = `key #${i}, ${model}: HTTP ${r.status} ${(j.error && `${j.error.status || ''} ${String(j.error.message || '').slice(0, 160)}`) || ''}`.trim();
        // 402: the prepaid credit is used up. 429: quota. 401 / 403: refused. 404: this key has no such model.
        if ([401, 402, 403, 404, 429].includes(r.status)) { spent.add(`${i}|${model}`); break; }
        await new Promise((res) => setTimeout(res, 2000 * (t + 1)));
      }
    }
  }
  const e = new Error(last);
  e.allSpent = true;
  throw e;
}

/** One spoken take: { pcm (16-bit mono), rate, model }. `style` is the delivery brief; only `text` is spoken. */
async function speak({ text, voice, style = '' }) {
  const prompt = style ? `${style}\n\n#### TRANSCRIPT\n${text}` : text;
  const body = { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } };
  let why = '';
  for (let k = 0; k < 3; k += 1) {
    const { j, model } = await generate('tts', body);
    const part = j.candidates && j.candidates[0] && j.candidates[0].content && (j.candidates[0].content.parts || []).find((p) => p.inlineData);
    if (part) {
      const mime = part.inlineData.mimeType || '';
      return { pcm: Buffer.from(part.inlineData.data, 'base64'), rate: Number((mime.match(/rate=(\d+)/) || [])[1] || 24000), model };
    }
    why = `no audio in the answer (${(j.candidates && j.candidates[0] && j.candidates[0].finishReason) || '?'})`;
    await new Promise((res) => setTimeout(res, 1500 * (k + 1)));
  }
  throw new Error(`voice: ${why}`);
}

/** Answers a question about a sound or video file (default: an exact transcript of what is spoken). */
async function listen(file, question = 'Write an exact verbatim transcript of every word spoken in this audio. Output only the transcript.') {
  const tmp = path.join(path.dirname(file), `.listen-${process.pid}.mp3`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '22050', '-b:a', '64k', tmp]);
  const data = fs.readFileSync(tmp).toString('base64');
  fs.unlinkSync(tmp);
  const { j } = await generate('listen', { contents: [{ parts: [{ inlineData: { mimeType: 'audio/mp3', data } }, { text: question }] }] });
  return ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map((p) => p.text || '').join('').trim();
}

/** Music from a text prompt: writes <out>.wav (48 kHz stereo) and returns { file, notes }. */
async function compose({ prompt, out }) {
  const { j } = await generate('music', { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['AUDIO'] } }, { tries: 1 });
  const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
  const audio = parts.find((p) => p.inlineData);
  if (!audio) throw new Error(`music: no audio in the answer: ${JSON.stringify(parts.map((p) => p.text || Object.keys(p))).slice(0, 300)}`);
  const mime = audio.inlineData.mimeType || '';
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const ext = /mpeg|mp3/.test(mime) ? 'mp3' : /wav/.test(mime) ? 'wav' : /L16|pcm/.test(mime) ? 'pcm' : 'bin';
  const raw = `${out}.raw.${ext}`;
  fs.writeFileSync(raw, Buffer.from(audio.inlineData.data, 'base64'));
  const input = ext === 'pcm'
    ? ['-f', 's16le', '-ar', String((mime.match(/rate=(\d+)/) || [])[1] || 48000), '-ac', String((mime.match(/channels=(\d+)/) || [])[1] || 2), '-i', raw]
    : ['-i', raw];
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...input, '-ar', '48000', '-ac', '2', `${out}.wav`]);
  fs.unlinkSync(raw);
  return { file: `${out}.wav`, notes: parts.filter((p) => p.text).map((p) => p.text).join(' ').trim() };
}

/** Per key (by position): the models whose name matches `pattern`, or the HTTP status that refused the list. */
async function listModels(pattern = 'tts|lyria|flash') {
  const re = new RegExp(pattern, 'i');
  const out = [];
  for (const { i, key } of keys()) {
    const found = [];
    let url = `${API}/models?pageSize=200`;
    let status = 'ok';
    for (let page = 0; page < 10 && url; page += 1) {
      const r = await fetch(url, { headers: { 'x-goog-api-key': key } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { status = `HTTP ${r.status} ${(j.error && j.error.status) || ''}`.trim(); break; }
      for (const m of j.models || []) if (re.test(m.name)) found.push(m.name.replace('models/', ''));
      url = j.nextPageToken ? `${API}/models?pageSize=200&pageToken=${j.nextPageToken}` : null;
    }
    out.push({ key: i, status, models: found });
  }
  return out;
}

/**
 * Does each key still answer for each model the kit uses? One tiny request per key and model (a one-word voice
 * line, a one-word question). Returns [{ key, model, status }]: run it before and after heavy voice or music
 * work, because a prepaid credit that runs out stops everything else that uses the same account.
 */
async function probe() {
  const out = [];
  const m = models();
  for (const { i, key } of keys()) {
    for (const [kind, model] of [['tts', m.tts[0]], ['listen', m.listen[0]]]) {
      const body = kind === 'tts'
        ? { contents: [{ parts: [{ text: 'Say: one.' }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } } }
        : { contents: [{ parts: [{ text: 'Answer with the single word: ok' }] }] };
      const r = await fetch(`${API}/models/${model}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      out.push({ key: i, model, status: r.ok ? 'ok' : `HTTP ${r.status} ${(j.error && `${j.error.status || ''} ${String(j.error.message || '').slice(0, 90)}`) || ''}`.trim() });
    }
  }
  return out;
}

module.exports = { keys, hasKey, generate, speak, listen, compose, listModels, probe };
