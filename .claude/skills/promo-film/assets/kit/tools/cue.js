// Time cues for a film's script. A cue is resolved by tools/build.js once every line has a length:
//   w('word', dt)        the moment this beat's narration reaches `word` (+dt seconds); an estimate by letter
//                        count, good for flowing speech. For a line with pauses in it, measure the word's start
//                        (node tools/voice.js <film> --runs) and use v(seconds) instead.
//   b('L3', 'word', dt)  the same in beat L3
//   s(dt) / v(dt) / e(dt)  this beat's start / narration start / narration end (+dt)
//   sb('L3', dt), vb(..), eb(..)  the same for another beat
//   snap(cue, grid)      the next grid line at or after a cue (a trailer cuts on its clock's tick)
const w = (word, dt = 0) => ({ cue: word, dt });
const b = (beat, word, dt = 0) => ({ cue: word, beat, dt });
const s = (dt = 0) => ({ at: 'start', dt });
const v = (dt = 0) => ({ at: 'vo', dt });
const e = (dt = 0) => ({ at: 'voEnd', dt });
const sb = (beat, dt = 0) => ({ at: 'start', beat, dt });
const vb = (beat, dt = 0) => ({ at: 'vo', beat, dt });
const eb = (beat, dt = 0) => ({ at: 'voEnd', beat, dt });
const snap = (cue, grid = 0.5) => ({ ...cue, snap: grid });
module.exports = { w, b, s, v, e, sb, vb, eb, snap };
