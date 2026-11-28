// Ears for a director who cannot hear: asks a listening model about a sound or video file (needs a Google AI key).
//
//   node tools/listen.js <file>                 an exact transcript of what is spoken
//   node tools/listen.js <file> "<question>"    any question: is a word masked, how does the music feel, ...
//   node tools/listen.js <film> --check         the finished film's sound against its script, line by line
//
// --check transcribes out/<film>/<film>.mp4 (or the draft) and prints, per line of the script, whether its words
// were heard. Read the misses: a word a transcriber gets wrong in the full mix is a word some people will not
// catch (a tick or a hit on the word, or a near-homophone).
const fs = require('fs');
const path = require('path');
const { ROOT, flag, positional, loadSpec } = require('./lib');
const { listen } = require('./google');
const { wordsOf, similarity } = require('./audio');

(async () => {
  const [target, question] = positional();
  if (!target) { console.log('usage: node tools/listen.js <file> ["question"]  |  node tools/listen.js <film> --check'); process.exit(1); }
  if (!flag('--check')) { console.log(await listen(target, question)); return; }
  const spec = loadSpec(target.replace(/-(portrait|tall)$/, ''));
  const file = [path.join(ROOT, 'out', target, `${target}.mp4`), path.join(ROOT, 'out', target, `${target}-draft.mp4`)].find((f) => fs.existsSync(f));
  if (!file) throw new Error(`render the film first: no out/${target}/${target}.mp4`);
  const heard = await listen(file);
  console.log(`heard: ${heard}\n`);
  const pool = wordsOf(heard).join(' ');
  let missed = 0;
  for (const bt of spec.beats) {
    const line = wordsOf(bt.vo).join(' ');
    const ok = pool.includes(line) || similarity(bt.vo, heard) >= 0.99;
    // a line is "in" the transcript when every one of its words appears there in order
    let i = 0; const hw = wordsOf(heard);
    const inOrder = wordsOf(bt.vo).every((w) => { const k = hw.indexOf(w, i); if (k < 0) return false; i = k + 1; return true; });
    const good = ok || inOrder;
    if (!good) missed += 1;
    console.log(`${good ? 'ok  ' : 'MISS'} ${bt.id.padEnd(5)} ${bt.vo}`);
  }
  console.log(missed ? `\n${missed} line(s) not heard as written: listen for a sound on those words, or re-voice them.` : '\nevery line was heard as written');
  if (missed) process.exitCode = 2;
})().catch((e) => { console.log('error:', e.message); process.exit(1); });
