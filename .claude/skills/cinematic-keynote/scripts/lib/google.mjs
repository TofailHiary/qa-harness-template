// The Google AI API as narrate.mjs uses it: a directed voice (Gemini TTS) and a listener that writes down what a
// take says, so a take whose words differ from the script is caught before it reaches a film. The same calls as
// the promo-film kit's tools/google.js, as an ES module.
//
// Keys come from the environment only: GOOGLE_API_KEY, then GOOGLE_API_KEY_2 and GEMINI_API_KEY as spares. A key
// is never printed, logged or written anywhere: messages name a key by its position (#1, #2).
// GOOGLE_TTS_MODELS / GOOGLE_LISTEN_MODELS (comma-separated, tried in order) replace the model lists below when
// Google renames a model. GOOGLE_AI_BASE_URL sends the calls to another endpoint (a proxy, or a stand-in server in
// a test).
import { readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const API = (process.env.GOOGLE_AI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
const list = (value, fallback) => String(value || fallback).split(',').map((x) => x.trim()).filter(Boolean);
export const MODELS = {
  tts: list(process.env.GOOGLE_TTS_MODELS, 'gemini-2.5-flash-preview-tts,gemini-2.5-pro-preview-tts'),
  listen: list(process.env.GOOGLE_LISTEN_MODELS, 'gemini-3.5-flash,gemini-2.5-flash'),
};

export function keys() {
  const all = [process.env.GOOGLE_API_KEY, process.env.GOOGLE_API_KEY_2, process.env.GEMINI_API_KEY].map((k) => String(k || '').trim()).filter(Boolean);
  return [...new Set(all)].map((key, i) => ({ i: i + 1, key }));
}
export const hasKey = () => keys().length > 0;

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
// `${key position}|${model}` refused in this run for credit, quota or permission: not asked again.
const spent = new Set();

/**
 * POST generateContent with the first model and key that still answer. Throws an Error with .allSpent = true when
 * every key and model refused or could not be reached; its message says why, by key position, never the key.
 */
async function generate(kind, body, { tries = 2 } = {}) {
  let last = 'no Google AI key: set GOOGLE_API_KEY in the environment';
  for (const model of MODELS[kind]) {
    for (const { i, key } of keys()) {
      if (spent.has(`${i}|${model}`)) continue;
      for (let t = 0; t < tries; t += 1) {
        let r, j;
        try {
          r = await fetch(`${API}/models/${model}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
          j = await r.json().catch(() => ({}));
        } catch (e) {
          last = `key #${i}, ${model}: ${e.message}`;
          await sleep(2000 * (t + 1));
          continue;
        }
        if (r.ok) return { j, model };
        last = `key #${i}, ${model}: HTTP ${r.status} ${(j.error && `${j.error.status || ''} ${String(j.error.message || '').slice(0, 160)}`) || ''}`.trim();
        // 402: the prepaid credit is used up. 429: quota. 401 / 403: refused. 404: this key has no such model.
        if ([401, 402, 403, 404, 429].includes(r.status)) { spent.add(`${i}|${model}`); break; }
        await sleep(2000 * (t + 1));
      }
    }
  }
  const e = new Error(last);
  e.allSpent = true;
  throw e;
}

/** One spoken take: { pcm (16-bit mono), rate, model }. `style` is the delivery brief; only `text` is spoken. */
export async function speak({ text, voice, style = '' }) {
  const prompt = style ? `${style}\n\n#### TRANSCRIPT\n${text}` : text;
  const body = { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } };
  let why = '';
  for (let k = 0; k < 3; k += 1) {
    const { j, model } = await generate('tts', body);
    const c = j.candidates && j.candidates[0];
    const part = ((c && c.content && c.content.parts) || []).find((p) => p.inlineData);
    if (part) {
      const mime = part.inlineData.mimeType || '';
      return { pcm: Buffer.from(part.inlineData.data, 'base64'), rate: Number((mime.match(/rate=(\d+)/) || [])[1] || 24000), model };
    }
    why = `no audio in the answer (${(c && c.finishReason) || 'no reason given'})`;
    await sleep(1500 * (k + 1));
  }
  throw new Error(`voice: ${why}`);
}

/** An exact transcript of what is spoken in a sound file, written by a listener model. */
export async function listen(file, ffmpeg = 'ffmpeg') {
  const tmp = `${file}.listen-${process.pid}.mp3`;
  const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '22050', '-b:a', '64k', tmp], { encoding: 'utf8' });
  if (r.error || r.status !== 0) throw new Error(`ffmpeg could not prepare ${file} for the listener: ${(r.stderr || String(r.error)).slice(-200)}`);
  const data = readFileSync(tmp).toString('base64');
  rmSync(tmp, { force: true });
  const { j } = await generate('listen', { contents: [{ parts: [{ inlineData: { mimeType: 'audio/mp3', data } }, { text: 'Write an exact verbatim transcript of every word spoken in this audio. Output only the transcript.' }] }] });
  const c = j.candidates && j.candidates[0];
  return ((c && c.content && c.content.parts) || []).map((p) => p.text || '').join('').trim();
}

// The words of a line in any alphabet: lower case, accents and other marks dropped, punctuation out.
export const wordsOf = (s) => String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^\p{L}\p{N}\s'-]/gu, ' ').split(/[\s-]+/).filter(Boolean);

// Same first two letters and at most one letter apart once doubled letters and a final "ed" / "s" are dropped:
// a word that sounds the same is the same word to a listener ("guessed" is written down as "guest").
function soundsLike(a, b) {
  const norm = (w) => w.replace(/(.)\1+/g, '$1').replace(/(ed|s)$/, '');
  const p = norm(a), q = norm(b);
  if (p.length < 3 || q.length < 3 || p.slice(0, 2) !== q.slice(0, 2) || Math.abs(p.length - q.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < p.length && j < q.length) {
    if (p[i] === q[j]) { i += 1; j += 1; continue; }
    edits += 1;
    if (edits > 1) return false;
    if (p.length > q.length) i += 1; else if (q.length > p.length) j += 1; else { i += 1; j += 1; }
  }
  return edits + (p.length - i) + (q.length - j) <= 1;
}

/** 1 when the listener heard exactly the line; lower for words missed, and for words heard that the line does not have. */
export function similarity(line, heard) {
  const x = wordsOf(line), pool = wordsOf(heard), total = pool.length;
  if (!x.length) return 1;
  if (x.join('') === pool.join('')) return 1;   // "mockup" written down as "mock up"
  let hit = 0;
  for (const w of x) {
    let i = pool.indexOf(w);
    if (i < 0) i = pool.findIndex((p) => soundsLike(w, p));
    if (i >= 0) { hit += 1; pool.splice(i, 1); }
  }
  return Math.min(hit / x.length, total ? hit / total : 0);
}
