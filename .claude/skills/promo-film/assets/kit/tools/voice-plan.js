// Where each narration line of a film lives, shared by tools/voice.js and tools/build.js. A clip is named by its
// beat and a hash of the voice profile, the brief's tag and the spoken text, so a changed line or a changed brief
// gets a new clip and an unchanged line keeps its take. Every frame of a film (wide, portrait, tall) uses the
// same clips.
const crypto = require('crypto');
const path = require('path');
const { PUB, brand } = require('./lib');
const { styleOf } = require('./voice-styles');

/** The spoken form of a line: brand.json "voice.say" maps a written word to how it is said ("ACME" -> "Ak-mee"). */
function spoken(text) {
  const say = (brand().voice && brand().voice.say) || {};
  let s = String(text);
  for (const [written, said] of Object.entries(say)) {
    const esc = written.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`\\b${esc}\\b`, 'g'), said);
  }
  return s;
}

function voPlan(spec) {
  const profile = spec.voice || 'explainer';
  const st = styleOf(profile);
  return spec.beats.map((bt) => {
    const text = spoken(bt.say || bt.vo);
    const hash = crypto.createHash('sha1').update(`${profile}|${st.tag}|${text}`).digest('hex').slice(0, 10);
    const file = `vo/${spec.id}/${bt.id}-${hash}.wav`;
    return { beat: bt, id: bt.id, text, file, abs: path.join(PUB, file) };
  });
}

module.exports = { voPlan, spoken };
