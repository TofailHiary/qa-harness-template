// Makes every sound effect the films use, into public/sfx/. All of it is synthesised here (oscillators, noise,
// filters, envelopes): no samples, so nothing to license. Run it once after copying the kit (about ten seconds):
//
//   node tools/sfx.js
//
// Promo set (tools/sfx-promo.js):   whoosh, whoosh-soft, whoosh-rev, riser, impact, impact-soft, tick, click,
//                                   typing, chime, shimmer, error, swell
// Trailer set (tools/sfx-trailer.js): tr-tick, tr-tock (the clock), tr-braam, tr-punch, tr-boom (hits), tr-rise,
//                                   tr-rise-short, tr-suck, tr-pluck, tr-pluck-hi (the pulse), tr-drone, and
//                                   tr-shepard: the rise that never arrives (34 s; a film plays its END)
require('./sfx-promo');
require('./sfx-trailer');
