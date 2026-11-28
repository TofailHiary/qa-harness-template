// A product film in the promo language, for the sample brand in brand.json. Copy it for a new film: keep the arc
// (the pain on the ink ground, the name, the product doing the thing on real screens, real numbers, the way in),
// change the words and the screens. Every scene type and field is described in the skill's references/script.md.
//
// Who it is for: people who write inspection reports by hand. What they should do after it: open the address.
// Facts: every number a film shows about the product has to be true and has a source. The sample numbers here are
// made up for a made-up product; replace them with yours and say in a comment where each one comes from.
const { w, s } = require('../tools/cue');

module.exports = {
  id: 'example-promo',
  title: 'Fieldnote - Promo',
  format: 'wide',
  voice: 'explainer',                          // a peer showing a colleague a tool (tools/voice-styles.js)
  captures: ['sample'],
  startAt: 0.1,
  outroHold: 3.0,
  // A plain bed so a draft is not silent: node tools/music.js bed warm. A real film deserves a composed track;
  // then name the moment it should hit:  hit: <seconds in the track>, sync: { at: 'start', beat: 'P3', dt: 0 }
  music: { file: 'music/bed-warm.wav', gainDb: -15, duckDb: 6, fadeIn: 1.0, fadeOut: 2.5 },
  beats: [
    // On screen from the first frame (a feed shows frame 0 as the thumbnail), then said.
    { id: 'P1', vo: 'Still writing inspection reports by hand?', gap: 0.1, lead: 0.35, tail: 0.3, captions: false,
      scene: { type: 'night', lines: [{ text: 'Still writing reports', at: -2, accent: true }, { text: 'by hand?', at: -2, accent: true }] } },
    { id: 'P2', vo: 'Photos in one app, notes in another, and the report at midnight.', tail: 0.25,
      scene: { type: 'grind', cards: [
        { label: 'Photos in one app', lines: ['IMG_4471.jpg', 'IMG_4472.jpg', 'IMG_4473.jpg'], at: w('Photos') },
        { label: 'Notes in another', typed: 'cracked tile nr chimney??', at: w('notes') },
        { label: 'The report at midnight', lines: ['report-final-v3.docx', 'saved 23:58'], tag: 'Due yesterday', at: w('and the report') },
      ] } },
    { id: 'P3', vo: 'Meet Fieldnote. The report writes itself.', gap: 0.1, lead: 1.4, tail: 0.6, captions: false,
      scene: { type: 'reveal', hit: s(0), tagline: 'The report [[writes itself.]]', taglineAt: w('The report') } },
    { id: 'P4', vo: 'Open an inspection, tick the checklist, add a photo.', tail: 0.3,
      scene: { type: 'app', tilt: true },
      shots: [
        // a shot: the state, what the camera frames (a box of that state), how far it may push in, its share of the beat
        { state: 'sample:list', focus: 'row', zoom: 1.25, w: 0.9, actions: [['click', 'row', 0.8]] },
        { state: 'sample:form', focus: 'checklist', zoom: 1.3, w: 1.3, callout: ['checklist', 'Three of four checked', 0.3, 0.95, 'right'] },
      ] },
    { id: 'P5', vo: 'One tap, and the report is ready to share.', tail: 0.4,
      scene: { type: 'app' },
      shots: [
        { state: 'sample:form', focus: 'create', zoom: 1.5, w: 0.8, actions: [['click', 'create', 0.65]] },
        { state: 'sample:report', focus: 'report', zoom: 1.12, w: 1.4, callout: ['share', 'Ready to share', 0.3, 0.95, 'left'] },
      ] },
    { id: 'P6', vo: 'Twelve inspections, twelve reports, zero late nights.', tail: 0.3,
      scene: { type: 'numbers', foot: 'A sample week · made-up numbers',
        items: [{ value: 12, label: 'inspections', at: w('Twelve inspections') }, { value: 12, label: 'reports', at: w('twelve reports') }, { value: 0, label: 'late nights', at: w('zero') }] } },
    { id: 'P7', vo: 'Fieldnote. Try it free at fieldnote.example.com.', say: 'Fieldnote. Try it free at fieldnote dot example dot com.', tail: 0.4, captions: false,
      scene: { type: 'end', tagline: 'The report [[writes itself.]]', taglineAt: s(0.4), cta: 'Try it free', ctaAt: w('Try'), foot: 'fieldnote.example.com' } },
  ],
};
