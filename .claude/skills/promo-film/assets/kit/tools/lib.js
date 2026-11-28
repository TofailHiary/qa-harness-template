// Small things every tool of the kit shares: where the project is, the brand, a film's script, argument reading.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const FORMATS = ['wide', 'portrait', 'tall'];

const r2 = (x) => Math.round(x * 100) / 100;
/** Length of a media file in seconds. */
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
const brand = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'brand.json'), 'utf8'));
const models = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'models.json'), 'utf8'));

/** The value after a flag ("--format tall"), or the fallback. */
const arg = (name, fallback = null) => { const i = process.argv.indexOf(name); return i > 1 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback; };
const flag = (name) => process.argv.includes(name);
/** The arguments that are not flags or flag values (flags that take a value are listed in `valued`). */
function positional(valued = []) {
  const out = [];
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i += 1) {
    if (valued.includes(a[i])) { i += 1; continue; }
    if (a[i].startsWith('--')) continue;
    out.push(a[i]);
  }
  return out;
}

/** A film's script: films/<id>.js. */
function loadSpec(id) {
  const f = path.join(ROOT, 'films', `${id}.js`);
  if (!fs.existsSync(f)) throw new Error(`no film script films/${id}.js`);
  return require(f);
}
/** The name of a film in a frame: "launch" (wide), "launch-portrait", "launch-tall". */
const filmId = (baseId, format) => (format === 'wide' ? baseId : `${baseId}-${format}`);

module.exports = { ROOT, PUB, FORMATS, r2, dur, brand, models, arg, flag, positional, loadSpec, filmId };
