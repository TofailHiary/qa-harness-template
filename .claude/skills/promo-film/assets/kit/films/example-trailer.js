// A teaser in the trailer language, for the sample brand in brand.json. Copy it for a new teaser: keep the
// skeleton (a clock, cards that land on its ticks, one glimpse of the real thing, silence, the title), change the
// words. Every scene type and field is described in the skill's references/script.md.
//
// The idea of this one: the time a report takes collapses. "3 HOURS" becomes "3 MINUTES" while one note is typed.
// Facts: a teaser may promise, but a number about the product has to be true. The sample numbers here are made up
// for a made-up product; replace them with yours and say in a comment where each one comes from.
const { s, sb, vb, eb, snap } = require('../tools/cue');

const HIT = 'T6';                              // the beat the title lands on
const FLIP = snap(eb('T3', 0.25), 0.5);        // "HOURS" turns into "MINUTES" on the clock's next tick after the line

module.exports = {
  id: 'example-trailer',
  title: 'Fieldnote - Teaser',
  format: 'wide',
  voice: 'trailer',                            // the deep trailer voice (tools/voice-styles.js)
  captures: ['sample'],
  hardCuts: true,                              // nothing fades: a card is there or it is not
  grid: 0.5,                                   // every beat starts on the clock's half-second
  sfxDuckDb: 7,                                // long sounds step back under the voice
  startAt: 0,
  outroHold: 3.6,
  countdownTo: sb(HIT, 0),                     // the small clock in the corner runs to the title
  // A bed with no rhythm of its own (the clock and the hits are the film's rhythm): node tools/music.js bed dark
  music: { file: 'music/bed-dark.wav', gainDb: -12, duckDb: 5, fadeIn: 2.5, fadeOut: 0.8, mutes: [[sb(HIT, -1.15), sb(HIT, -0.04)]] },
  beats: [
    { id: 'T1', vo: 'Every inspection ends the same way.', gap: 1.0, lead: 0.4, tail: 0.5, captions: false,
      // "a||b" breaks the line in every frame (bigger type); "a|b" only in the 4:5 and 9:16 frames
      scene: { type: 'tslam', pre: 1.0, tlines: [{ text: 'Every inspection||ends the same way.', at: s(0) }] } },
    { id: 'T2', vo: 'Three hours of paperwork.', gap: 0.1, lead: 0.45, tail: 0.3, captions: false,
      scene: { type: 'tcollapse', kicker: 'The report', num: '3', unitA: 'HOURS', unitB: 'MINUTES', titleAt: s(0),
        prompt: 'Cracked tile near the chimney,|flashing lifted on the north side.', typeFrom: sb('T3', 0.05), typeTo: eb('T3', 0.1), flipAt: FLIP } },
    { id: 'T3', vo: 'What if it took three minutes?', gap: 0.15, lead: 0.2, tail: 2.0, captions: false },
    { id: 'T4', vo: 'No forms to fill.', gap: 0.1, lead: 0.3, tail: 0.2, captions: false,
      scene: { type: 'tslam', tlines: [{ text: 'No forms||to fill.', at: s(0) }] } },
    { id: 'T5', vo: 'The report writes itself.', gap: 0.1, lead: 0.3, tail: 0.65, captions: false,
      scene: { type: 'tglimpse', caption: { text: 'The report|[[writes itself.]]', at: s(0) }, glimpses: [
        // box: the crop in the wide frame; boxV: a closer crop for the 4:5 and 9:16 frames. Keep a margin around
        // the words: the picture is pushed in slowly, and a word at the frame edge looks cut.
        { state: 'sample:report', box: { x: 262, y: 96, w: 900, h: 500 }, boxV: { x: 262, y: 96, w: 640, h: 500 }, at: s(0), label: 'A real screen · the finished report' },
      ] } },
    // The title scene opens one second before its beat: the screen is black, the sound is gone, the square is alone.
    { id: 'T6', vo: 'Coming this spring.', gap: 1.0, lead: 2.3, tail: 0.45, captions: false,
      scene: { type: 'ttitle', pre: 1.0, squareAt: s(-1.0), hit: s(0), tagline: 'Coming|[[this spring.]]', taglineAt: vb(HIT, -0.05), foot: 'fieldnote.example.com', footAt: eb(HIT, 0.5) } },
  ],
  // The clock: a tick when the countdown's second changes, a quiet tock on the half, double time into the silence;
  // far away again under the title.
  pulses: [
    { from: 0, to: sb(HIT, -1.5), every: 1.0, align: sb(HIT, 0), files: ['tr-tick'], gainDb: -7 },
    { from: 0, to: sb(HIT, -1.5), every: 1.0, align: sb(HIT, -0.5), files: ['tr-tock'], gainDb: -15 },
    { from: sb(HIT, -4.6), to: sb(HIT, -1.5), every: 0.5, align: sb(HIT, -0.25), files: ['tr-tock'], gainDb: -21, rampDb: 7 },
    { from: sb(HIT, 3.0), to: eb(HIT, 3.0), every: 1.0, align: sb(HIT, 0), files: ['tr-tick'], gainDb: -17 },
  ],
  sfx: [
    // The rise that never arrives, from the first frame to the silence; then, alone in the silence, one last tick.
    [sb(HIT, -1.15), 'tr-shepard', -19, { end: true, rampDb: 9, fadeIn: 3 }],
    [sb(HIT, -1.0), 'tr-tick', -4],
    [sb('T1', 0), 'tr-punch', -9],
    [sb('T2', 0), 'tr-punch', -9],
    [sb('T3', 0.05), 'typing', -12],
    [FLIP, 'tr-braam', -5],
    [sb('T4', 0), 'tr-punch', -8],
    [sb('T5', 0), 'tr-punch', -12],
    [sb(HIT, -3.2), 'tr-rise-short', -10],
    [sb(HIT, -0.02), 'tr-braam', -2], [sb(HIT, 0), 'tr-boom', -5],
    [sb(HIT, 0.9), 'tr-drone', -13],
  ],
};
