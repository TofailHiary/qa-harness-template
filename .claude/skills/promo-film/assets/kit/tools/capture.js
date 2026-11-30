// Real screens for a film: sharp pictures of the product as it is (1600x900 CSS px at device scale 2 = 3200x1800
// images) plus the boxes of the things the film points at. A film never draws the product: it shows captures.
// Each capture script writes
//   public/captures/<set>/states/<name>.png   and   public/captures/<set>/states.json   ({ name: { file, boxes, url } })
// and a film's script names the set (captures: ['<set>']) and uses the states as "<set>:<name>".
//
//   const { Capture } = require('./capture');
//   const cap = new Capture('app');
//   const page = await cap.open('https://app.example.com/login', { before: async (ctx) => { /* sign in: see below */ } });
//   await cap.shot('list', { table: page.locator('table'), add: page.getByRole('button', { name: 'Add' }) });
//   await cap.close();
//
// Needs Playwright in this project:  npm i -D playwright@1.59.1  and  npx playwright install chromium
//
// Privacy, before anything else: capture with an account made for it, never a real customer's. Sign in WITHOUT
// showing a form (a session cookie or a token set in `before`), so no e-mail or password is ever on a frame, and
// keep those values in the environment, never in the script. Anything personal that is still on screen gets a
// mask in the film's script (masks: { 'app:list': [{ x, y, w, h }] }).
const fs = require('fs');
const path = require('path');
const { PUB } = require('./lib');

const VIEW = { width: 1600, height: 900 };

class Capture {
  constructor(set) {
    this.set = set;
    this.dir = path.join(PUB, 'captures', set);
    fs.mkdirSync(path.join(this.dir, 'states'), { recursive: true });
    const idx = path.join(this.dir, 'states.json');
    this.index = fs.existsSync(idx) ? JSON.parse(fs.readFileSync(idx, 'utf8')) : {};
  }

  /** Opens the page. before(context): set cookies or storage before the product loads (a silent sign-in). */
  async open(url, { before, reducedMotion = 'reduce' } = {}) {
    let chromium;
    try { ({ chromium } = require('playwright')); } catch (e) { throw new Error('Playwright is not installed in this project: npm i -D playwright@1.59.1 && npx playwright install chromium'); }
    this.browser = await chromium.launch();
    this.ctx = await this.browser.newContext({ viewport: VIEW, deviceScaleFactor: 2, reducedMotion });
    // no scrollbars on a frame
    await this.ctx.addInitScript(() => {
      if (window.top !== window) return;
      const css = '::-webkit-scrollbar{width:0!important;height:0!important} *{scrollbar-width:none!important}';
      const add = () => { const s = document.createElement('style'); s.textContent = css; document.documentElement.appendChild(s); };
      if (document.documentElement) add(); else document.addEventListener('DOMContentLoaded', add);
    });
    if (before) await before(this.ctx);
    this.page = await this.ctx.newPage();
    this.page.setDefaultTimeout(30000);
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
    await this.settle();
    return this.page;
  }

  /** Waits until the page is quiet and its fonts are in. */
  async settle(ms = 900) {
    await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await this.page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {});
    await this.page.waitForTimeout(ms);
  }

  /** Box of a locator in CSS px of the 1600x900 viewport, or null. */
  async box(loc) {
    try {
      const b = await loc.first().boundingBox({ timeout: 4000 });
      return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : null;
    } catch (e) { return null; }
  }

  /**
   * The text area of an input or textarea, for the write-on effect (a shot of type 'type' shows the text being
   * typed between two states): pass it as `writeOn` in shot()'s `extra`.
   */
  async textBox(loc) {
    return loc.first().evaluate((el) => {
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      const pl = parseFloat(cs.paddingLeft); const pt = parseFloat(cs.paddingTop); const pr = parseFloat(cs.paddingRight); const pb = parseFloat(cs.paddingBottom);
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
      const inner = { x: Math.round(r.x + pl), y: Math.round(r.y + pt), w: Math.round(r.width - pl - pr), h: Math.round(r.height - pt - pb) };
      // wrapped TEXT lines (not the box's rows): a hidden copy of the field with the same font and width
      let lines = 1; let lastW;
      if (el.tagName === 'TEXTAREA') {
        const m = document.createElement('div');
        for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight', 'tabSize', 'wordSpacing', 'textTransform']) m.style[p] = cs[p];
        Object.assign(m.style, { position: 'absolute', left: '-9999px', top: '0', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', wordBreak: cs.wordBreak, width: `${el.clientWidth - pl - pr}px`, padding: '0' });
        m.textContent = el.value || ' ';
        document.body.appendChild(m);
        lines = Math.max(1, Math.round(m.scrollHeight / lh));
        const range = document.createRange(); range.selectNodeContents(m);
        const rects = [...range.getClientRects()];
        const mx = m.getBoundingClientRect().left;
        if (rects.length) lastW = Math.ceil(rects[rects.length - 1].right - mx);
        m.remove();
      }
      const c = document.createElement('canvas').getContext('2d');
      c.font = cs.font;
      const textW = Math.ceil(c.measureText(el.value || '').width);
      return { ...inner, lineHeight: Math.round(lh), lines, textW, lastW };
    });
  }

  /**
   * Captures the viewport as state `name`. targets: { boxName: locator } (each becomes a box the film can frame,
   * click or label). extra: more fields for the state, e.g. { writeOn: await cap.textBox(field), url: 'shown in the bar' }.
   */
  async shot(name, targets = {}, extra = {}) {
    const boxes = {};
    for (const [k, v] of Object.entries(targets)) boxes[k] = v && typeof v.first === 'function' ? await this.box(v) : await v;
    const file = `states/${name}.png`;
    await this.page.screenshot({ path: path.join(this.dir, file) });
    const url = this.page.url().replace(/^https?:\/\//, '').replace(/[?#].*$/, '');
    this.index[name] = { file, boxes, url, ...extra };
    fs.writeFileSync(path.join(this.dir, 'states.json'), JSON.stringify(this.index, null, 1));
    console.log(`  ${this.set}:${name}  ${Object.entries(boxes).map(([k, b]) => `${k}:${b ? `${b.x},${b.y},${b.w}x${b.h}` : 'MISSING'}`).join('  ')}`);
    return this.index[name];
  }

  async close() { if (this.browser) await this.browser.close(); }
}

module.exports = { Capture, VIEW };
