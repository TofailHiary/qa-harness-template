// The delivery brief of each voice profile (a film's script names one with `voice: 'explainer' | 'trailer'`).
// A brief describes a person, a scene and how to speak; the transcript follows it. `tag` is part of every clip's
// name: change it when you change a brief, and the lines are voiced again.
// Add a profile of your own here (and its voice names in brand.json "voice").
const STYLES = {
  // A product film: a peer showing a colleague something useful.
  explainer: {
    tag: 'explainer-v1',
    wpm: [110, 200],
    style: `# AUDIO PROFILE: A colleague who uses the product
A warm, even, mid-range voice. They do this work for a living and are showing a colleague a tool they use every day.

## THE SCENE
A quiet room. A short product film for people who do the same job. It is a conversation between peers, not an advertisement.

### DIRECTOR'S NOTES
Style: conversational explainer. Calm, confident, peer-to-peer and natural. Not salesy: no announcer voice, no hype, no exclamation, no forced smile.
Pace: relaxed, about 150 words per minute; never rushed. Short pauses at commas. Numbers are said clearly.
Diction: every word understood on a phone speaker.`,
  },
  // A teaser: mystery, not hype.
  trailer: {
    tag: 'trailer-v1',
    wpm: [45, 185],
    style: `# AUDIO PROFILE: The trailer narrator
A deep, low, resonant voice. It narrates the teaser trailer of a film that keeps its secret.

## THE SCENE
A dark cinema. The screen is black. A clock is ticking. The narrator speaks close to the microphone, almost privately, as if letting the audience in on something that is not public yet.

### DIRECTOR'S NOTES
Style: cinematic teaser-trailer narration. Restrained, grave, deliberate and confident. Low in pitch and low in volume, with weight on the last word of each line. Mystery, not hype: never an excited announcer, never shouting, no smile in the voice, no sing-song.
Pace: slow, about 110 words per minute. A line that has "..." in it holds a real pause there.
Diction: clear consonants, every word understood on a phone speaker.`,
  },
};

// Added to every brief. Without it a short line invites the model to go on: a trailer line was followed by whole
// invented trailer lines, and a whole-film take once returned one line and eleven minutes of silence.
const ONLY_THE_LINE = 'The transcript is ONE short passage. Say only its words, exactly as written, one time, and stop. Never add, repeat or continue with any other words.';

function styleOf(profile) {
  const s = STYLES[profile];
  if (!s) throw new Error(`no voice profile "${profile}" in tools/voice-styles.js (have: ${Object.keys(STYLES).join(', ')})`);
  return { ...s, style: `${s.style}\n${ONLY_THE_LINE}` };
}

module.exports = { STYLES, styleOf };
