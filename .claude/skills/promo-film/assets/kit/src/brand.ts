// The brand of the film, read from brand.json (the one place colours, fonts, the name and the logo live). Every
// scene reads these values; no hex and no font name anywhere else.
// The look is built on three things: an ink ground with white type (night: the problem, and every trailer
// scene), a paper ground with ink type (day: the product), and ONE accent that is always a fill with `onHl` text
// on top (the highlighter, the cursor's square, the logo's mark). So: ink must be dark, paper must be light, and
// the accent must carry `onAccent` text with good contrast.
import type { CSSProperties } from 'react';
import { Easing } from 'remotion';
import brand from '../brand.json';

export const BRAND = brand;
export const FPS = 30;

const hex = (h: string) => { const s = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };
/** A colour between two hex colours (p = 0: a, p = 1: b). */
export const mix = (a: string, b: string, p: number) => {
  const x = hex(a); const y = hex(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * p).toString(16).padStart(2, '0')).join('')}`;
};

const c = brand.colors;
export const C = {
  bg: c.paper,                        // the day stage
  bgDeep: mix(c.paper, c.ink, 0.06),
  ink: c.ink,
  ink2: mix(c.ink, c.paper, 0.18),
  ink3: mix(c.ink, c.paper, 0.3),     // secondary text on paper
  line: mix(c.paper, c.ink, 0.1),
  white: '#FFFFFF',
  hl: c.accent,                       // the accent: a fill, never text or a thin line
  onHl: c.onAccent,                   // text on the accent
  pass: c.good,
  fail: c.bad,
};
export const NIGHT = {
  bg: c.ink,
  bg2: mix(c.ink, '#FFFFFF', 0.05),
  ink: '#FFFFFF',
  ink2: mix('#FFFFFF', c.ink, 0.17),
  ink3: mix('#FFFFFF', c.ink, 0.38),
  red: c.bad,
  line: 'rgba(255,255,255,0.16)',
};

const f = brand.fonts;
export const F = {
  display: `"${f.display.family}", "Segoe UI", system-ui, sans-serif`,
  sans: `"${f.text.family}", "Segoe UI", system-ui, sans-serif`,
  mono: `"${f.mono.family}", Consolas, monospace`,
};
/** The display cut: headlines, big numbers, the wordmark. */
export const DISPLAY: CSSProperties = { fontFamily: F.display, fontWeight: f.display.weight, fontStretch: f.display.stretch, letterSpacing: '-0.02em' };
/** Width of one character of the display cut, in em: lines are fitted to the frame with it. Measure it on a
 *  still when you change the display font (a line that touches the frame edge means the value is too small). */
export const DISPLAY_EM = f.display.em;

// Motion law: entrances strong ease-out, exits ease-in at half the duration, moves ease-in-out.
export const E = {
  out: Easing.bezier(0.22, 1, 0.36, 1),
  in: Easing.bezier(0.55, 0, 1, 0.45),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
};
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
