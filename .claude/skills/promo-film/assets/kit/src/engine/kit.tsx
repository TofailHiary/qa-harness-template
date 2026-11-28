// Shared pieces of every scene: the two grounds (night = ink, day = paper), the word rise (no blur), the
// highlighter (the accent as a FILL behind one phrase per headline), the logo, and crops of captured screens.
// No gradients, glows or glass anywhere: a line or a fill separates things.
import React from 'react';
import { Img, staticFile } from 'remotion';
import { BRAND, C, DISPLAY, DISPLAY_EM, E, F, NIGHT, clamp } from '../brand';
import type { Box } from './types';

export const DAY = C;
export { BRAND, NIGHT, E, F, clamp, DISPLAY, DISPLAY_EM };

export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
export const prog = (t: number, at: number, dur: number) => clamp((t - at) / dur, 0, 1);

/** The highlighter: the accent sweeps in behind the words (which stand on it in `onHl`). */
export const Marker: React.FC<{ t: number; at: number; children: React.ReactNode; dur?: number }> = ({ t, at, children, dur = 0.45 }) => {
  const p = at <= 0 ? 1 : E.inOut(clamp((t - at) / dur, 0, 1));
  return (
    <span style={{ position: 'relative', display: 'inline-block', isolation: 'isolate', padding: '0 0.12em' }}>
      <span style={{ position: 'absolute', left: 0, right: 0, top: '0.08em', bottom: '0.02em', background: C.hl, transform: `scaleX(${p})`, transformOrigin: 'left center', zIndex: -1 }} />
      {children}
    </span>
  );
};

/** A small label: mono capitals on the accent. */
export const Kicker: React.FC<{ text: string; size?: number }> = ({ text, size = 24 }) => (
  <span style={{ display: 'inline-block', background: C.hl, color: C.onHl, fontFamily: F.mono, fontWeight: 600, fontSize: size, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '0.3em 0.6em 0.26em' }}>{text}</span>
);

// Words rise from behind their own line.
export const Rise: React.FC<{ t: number; at: number; dur?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ t, at, dur = 0.7, children, style }) => {
  const p = E.out(prog(t, at, dur));
  return (
    <span style={{ display: 'inline-block', overflow: 'hidden', verticalAlign: 'bottom', padding: '0.08em 0.06em 0.18em', margin: '-0.08em -0.06em -0.18em', ...style }}>
      <span style={{ display: 'inline-block', transform: `translateY(${(1 - p) * 112}%)` }}>{children}</span>
    </span>
  );
};

/** Text without the [[highlight]] marks (for sizing). */
export const plainText = (s: string) => s.replace(/\[\[|\]\]/g, '');

// A line whose words rise one after another (stagger in seconds). One phrase may be marked [[like this]]: it
// rises as one piece and the highlighter sweeps in behind it.
export const RiseWords: React.FC<{ t: number; at: number; text: string; stagger?: number; dur?: number; color?: string }> = ({ t, at, text, stagger = 0.055, dur = 0.65, color }) => {
  const parts: { text: string; mark: boolean }[] = [];
  text.split(/(\[\[[^\]]+\]\])/).forEach((p) => {
    if (!p) return;
    if (p.startsWith('[[')) parts.push({ text: p.slice(2, -2), mark: true });
    else p.split(' ').filter(Boolean).forEach((w) => parts.push({ text: w, mark: false }));
  });
  let k = 0;
  return (
    <>
      {parts.map((w, i) => {
        const a = at + k * stagger;
        k += w.mark ? w.text.split(' ').length : 1;
        return (
          <React.Fragment key={i}>
            <Rise t={t} at={a} dur={dur}>
              {w.mark ? <span style={{ color: C.onHl }}><Marker t={t} at={a + 0.5}>{w.text}</Marker></span> : <span style={{ color }}>{w.text}</span>}
            </Rise>{' '}
          </React.Fragment>
        );
      })}
    </>
  );
};

// ---------- the logo ----------
// Two forms. With brand.json "logo.file" (a picture under public/, "fileOnDark" for the ink ground, "aspect" =
// its width divided by its height): that picture. Without one: a wordmark, the accent square followed by the
// brand's name in the display cut. The square is the same square that types the sentence in a trailer.
export const hasLogoFile = !!BRAND.logo.file;
const NAME_SIZE = 0.94; const GAP = 0.24;
/** Side of the wordmark's square for a logo of this height. */
export const logoSquare = (height: number) => Math.round(height * 0.56);
/** Width of the logo at this height (the wordmark's is an estimate from the display cut's character width). */
export const logoWidth = (height: number) => (hasLogoFile
  ? height * (BRAND.logo.aspect || 4)
  : logoSquare(height) + height * GAP + BRAND.name.length * DISPLAY_EM * height * NAME_SIZE);

/**
 * The logo. tone: 'default' (on paper) or 'reverse' (on ink). square 0..1: the wordmark's square grows in.
 * letters 0..1: the name (or the picture) rises from its baseline.
 */
export const Logo: React.FC<{ height: number; tone?: 'default' | 'reverse'; square?: number; letters?: number }> = ({ height, tone = 'default', square = 1, letters = 1 }) => {
  const p = E.out(clamp(letters, 0, 1));
  if (hasLogoFile) {
    const file = tone === 'reverse' && BRAND.logo.fileOnDark ? BRAND.logo.fileOnDark : BRAND.logo.file;
    return (
      <div style={{ height, width: logoWidth(height), overflow: 'hidden' }}>
        <Img src={staticFile(file)} style={{ display: 'block', height, width: '100%', objectFit: 'contain', transform: `translateY(${(1 - p) * 100}%)` }} />
      </div>
    );
  }
  const sq = logoSquare(height);
  return (
    <div style={{ display: 'flex', alignItems: 'center', height, gap: height * GAP, whiteSpace: 'nowrap' }}>
      <span style={{ flex: 'none', width: sq, height: sq, background: C.hl, transform: `scale(${clamp(square, 0, 1)})` }} />
      <span style={{ display: 'inline-block', overflow: 'hidden', height: height * 1.2, margin: `${-height * 0.1}px 0` }}>
        <span style={{ display: 'inline-block', ...DISPLAY, fontSize: height * NAME_SIZE, lineHeight: `${height * 1.2}px`, color: tone === 'reverse' ? '#FFFFFF' : C.ink, transform: `translateY(${(1 - p) * 105}%)` }}>{BRAND.name}</span>
      </span>
    </div>
  );
};

// Shows one box of a captured state (an image of the 1600x900 viewport, at any pixel density) scaled to fill w x h.
export const Crop: React.FC<{ file: string; box: Box; w: number; h: number; radius?: number; style?: React.CSSProperties }> = ({ file, box, w, h, radius = 0, style }) => {
  const s = Math.max(w / box.w, h / box.h);
  const ox = (w - box.w * s) / 2 - box.x * s;
  const oy = (h - box.h * s) / 2 - box.y * s;
  return (
    <div style={{ position: 'relative', width: w, height: h, overflow: 'hidden', borderRadius: radius, background: '#fff', ...style }}>
      <Img src={staticFile(file)} style={{ position: 'absolute', left: ox, top: oy, width: 1600 * s, height: 900 * s }} />
    </div>
  );
};
