// The trailer scenes: a teaser in one visual language. Ink, white type, hard cuts on a clock's tick. The one
// colour is the accent: the highlighter, and the small square that is the cursor typing the sentence and then the
// mark of the logo. Nothing fades: a line is there or it is not. Every frame that holds is pushed in slowly.
// Scenes: tslam (lines that land), tcollapse ("2 DAYS" -> "2 MINUTES"), tglimpse (real screens in the capture
// frame), ttitle (the square, the logo around it, what comes next). Countdown: the small clock to the title.
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { Crop, DAY, DISPLAY, DISPLAY_EM, E, F, Logo, NIGHT, Rise, clamp, hasLogoFile, logoSquare, logoWidth, plainText, prog } from './kit';
import { useFmt } from './fmt';
import type { Fmt } from './fmt';
import type { Timeline, Scene } from './types';

type P = { sc: Scene; tl: Timeline };
const useT = (tl: Timeline) => useCurrentFrame() / tl.meta.fps;
const WHITE = '#FFFFFF';
const fit = (max: number, width: number, chars: number) => Math.min(max, Math.floor(width / (Math.max(chars, 3) * DISPLAY_EM)));
/** Hard cuts: a scene is on screen from its first frame to the next scene's first frame. */
const on = (t: number, sc: Scene) => t >= sc.from && t < sc.to;
/** A line lands: 6 % over, settled in 0.18 s. */
const land = (t: number, at: number) => 1 + 0.06 * (1 - E.out(prog(t, at, 0.18)));
/** The slow push every held frame gets. */
const push = (t: number, from: number, to: number, amount = 0.035) => 1 + amount * prog(t, from, Math.max(1.5, to - from));
/** "a|b": one line in the wide frame, two in the portrait and tall frames. "a||b": two lines in every frame. */
const rows = (text: string, fmt: Fmt) => text.split('||').flatMap((part) => (fmt.key === 'wide' ? [part.split('|').join(' ')] : part.split('|')));
const num = (x: unknown, fallback: number) => (typeof x === 'number' ? x : fallback);

/** The cursor: the logo's square. Steady while typing, else it blinks once a second. */
const Cursor: React.FC<{ t: number; size: number; busy?: boolean; style?: React.CSSProperties }> = ({ t, size, busy, style }) => (
  <span style={{ display: 'inline-block', width: size, height: size, background: DAY.hl, opacity: busy || (t % 1) < 0.55 ? 1 : 0, ...style }} />
);

/** The highlighter on ink: the yellow fill sweeps in and the words under it turn to ink. */
const Hl: React.FC<{ p: number; children: string }> = ({ p, children }) => (
  <span style={{ position: 'relative', display: 'inline-block', padding: '0 0.13em', margin: '0 -0.03em' }}>
    <span>{children}</span>
    <span aria-hidden style={{ position: 'absolute', left: 0, right: 0, top: '0.07em', bottom: '0.02em', background: DAY.hl, color: DAY.onHl, clipPath: `inset(0 ${(1 - p) * 100}% 0 0)`, overflow: 'hidden' }}>
      <span style={{ position: 'absolute', left: '0.13em', top: '-0.07em', whiteSpace: 'nowrap' }}>{children}</span>
    </span>
  </span>
);

/** Text with one [[highlighted]] phrase. */
const Words: React.FC<{ text: string; t: number; hlAt: number }> = ({ text, t, hlAt }) => (
  <>
    {text.split(/(\[\[[^\]]+\]\])/).filter(Boolean).map((p, i) => (p.startsWith('[[')
      ? <Hl key={i} p={E.inOut(prog(t, hlAt, 0.3))}>{p.slice(2, -2)}</Hl>
      : <React.Fragment key={i}>{p}</React.Fragment>))}
  </>
);

const Label: React.FC<{ children: React.ReactNode; size: number; style?: React.CSSProperties }> = ({ children, size, style }) => (
  <div style={{ fontFamily: F.mono, fontWeight: 500, fontSize: size, letterSpacing: '0.28em', textTransform: 'uppercase', color: NIGHT.ink3, whiteSpace: 'nowrap', ...style }}>{children}</div>
);

/** The sentence being typed, with the square cursor. */
const Typed: React.FC<{ t: number; text: string; from: number; to: number; size: number; maxW: number; lines: number; showFrom: number }> = ({ t, text: raw, from, to, size, maxW, lines, showFrom }) => {
  // "a|b": one line in the wide frame; in the portrait and tall frames the line breaks there (no orphan word).
  const fmt = useFmt();
  const text = fmt.key === 'wide' ? raw.split('|').join(' ') : raw.split('|').join('\n');
  const n = Math.floor(clamp((t - from) / Math.max(0.2, to - from), 0, 1) * text.length);
  const busy = t >= from && n < text.length;
  return (
    <div style={{ maxWidth: maxW, minHeight: size * 1.4 * lines, fontFamily: F.sans, fontWeight: 500, fontSize: size, lineHeight: 1.4, color: NIGHT.ink2, textAlign: 'center', whiteSpace: 'pre-line', opacity: t >= showFrom ? 1 : 0 }}>
      {text.slice(0, n)}<Cursor t={t} size={size * 0.6} busy={busy} style={{ marginLeft: n ? size * 0.16 : 0, verticalAlign: '-0.03em' }} />
    </div>
  );
};

// ---------- tslam: lines that land on the cut ----------
export const SlamScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  if (!on(t, sc)) return null;
  const wide = fmt.key === 'wide';
  const maxW = fmt.W - fmt.pad * 2;
  const items = (sc.tlines || []).flatMap((l) => rows(l.text, fmt).map((text) => ({ text, at: num(l.at, sc.from), scale: l.scale || 1 })));
  const longest = Math.max(...items.map((l) => plainText(l.text).length * l.scale), 4);
  const size = fit(wide ? 168 : fmt.key === 'portrait' ? 132 : 140, maxW, longest);
  const first = Math.min(...items.map((l) => l.at));
  const typed = sc.prompt || '';
  const pSize = wide ? 44 : 46;
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', padding: `0 ${fmt.pad}px ${wide ? 0 : Math.round(fmt.H * 0.05)}px`, transform: `scale(${push(t, sc.from, sc.to)})` }}>
      {sc.kicker && <Label size={wide ? 26 : 28} style={{ marginBottom: size * 0.34, opacity: t >= first ? 1 : 0 }}>{sc.kicker}</Label>}
      {items.map((l, i) => (
        <div key={i} style={{ ...DISPLAY, fontSize: size * l.scale, lineHeight: 1.1, color: WHITE, textAlign: 'center', whiteSpace: 'nowrap', opacity: t >= l.at ? 1 : 0, transform: `scale(${land(t, l.at)})` }}>
          <Words text={l.text} t={t} hlAt={l.at + 0.22} />
        </div>
      ))}
      {typed && (
        <div style={{ marginTop: size * 0.5 }}>
          <Typed t={t} text={typed} from={num(sc.typeFrom, sc.from)} to={num(sc.typeTo, sc.to)} size={pSize} maxW={maxW} lines={wide ? 1 : 2} showFrom={num(sc.typeFrom, sc.from) - 0.5} />
        </div>
      )}
    </div>
  );
};

// ---------- tcollapse: "2 DAYS" -> one sentence -> "2 MINUTES" ----------
export const CollapseScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  if (!on(t, sc)) return null;
  const wide = fmt.key === 'wide';
  const maxW = fmt.W - fmt.pad * 2;
  const n0 = sc.num || '2'; const a = sc.unitA || 'DAYS'; const b = sc.unitB || 'MINUTES';
  const landAt = num(sc.titleAt, sc.from);
  const flip = num(sc.flipAt, sc.to);
  const flipped = t >= flip;
  // One row in the wide frame; the number over the unit in the portrait and tall frames.
  const size = wide ? fit(216, maxW - 160, n0.length + 1.2 + b.length) : fit(fmt.key === 'portrait' ? 170 : 176, maxW - 190, b.length);
  const numSize = wide ? size : Math.round(size * 1.85);
  const hl = E.inOut(prog(t, flip + 0.05, 0.3));
  const row: React.CSSProperties = { display: 'flex', flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'baseline' : 'center', justifyContent: 'center', gap: wide ? size * 0.24 : 0, ...DISPLAY, lineHeight: wide ? 1 : 0.96, whiteSpace: 'nowrap' };
  const pad = `${Math.round(size * 0.1)}px ${Math.round(size * 0.2)}px ${Math.round(size * 0.06)}px`;
  const content = (
    <>
      <span style={{ fontSize: numSize }}>{n0}</span>
      <span style={{ fontSize: size }}>{flipped ? b : a}</span>
    </>
  );
  const typed = sc.prompt || '';
  const pSize = 46;
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', padding: `0 ${fmt.pad}px ${wide ? 0 : Math.round(fmt.H * 0.04)}px`, transform: `scale(${push(t, sc.from, sc.to, 0.03)})` }}>
      {sc.kicker && <Label size={wide ? 28 : 30} style={{ marginBottom: size * (wide ? 0.2 : 0.28), opacity: t >= landAt ? 1 : 0 }}>{sc.kicker}</Label>}
      <div style={{ position: 'relative', padding: pad, opacity: t >= landAt ? 1 : 0, transform: `scale(${land(t, flipped ? flip : landAt)})` }}>
        <div style={{ ...row, color: WHITE }}>{content}</div>
        {flipped && (
          <div style={{ position: 'absolute', inset: 0, padding: pad, boxSizing: 'border-box', background: DAY.hl, clipPath: `inset(0 ${(1 - hl) * 100}% 0 0)` }}>
            <div style={{ ...row, color: DAY.onHl }}>{content}</div>
          </div>
        )}
      </div>
      {typed && (
        <div style={{ marginTop: size * (wide ? 0.34 : 0.42) }}>
          <Typed t={t} text={typed} from={num(sc.typeFrom, sc.from)} to={num(sc.typeTo, sc.to)} size={pSize} maxW={maxW} lines={wide ? 1 : 2} showFrom={sc.from} />
        </div>
      )}
    </div>
  );
};

// ---------- tglimpse: real screens in the capture frame ----------
/** Four corner brackets `gap` px outside a w x h frame: the logo's capture frame, around a real screen. */
const Brackets: React.FC<{ w: number; h: number; arm: number; stroke: number; gap: number }> = ({ w, h, arm, stroke, gap }) => {
  const W2 = w + gap * 2; const H2 = h + gap * 2; const r = arm * 0.42;
  const d = (x: number, y: number, sx: number, sy: number) => `M${x} ${y + sy * arm}V${y + sy * r}A${r} ${r} 0 0 ${sx * sy > 0 ? 1 : 0} ${x + sx * r} ${y}H${x + sx * arm}`;
  const corners: [number, number, number, number][] = [[0, 0, 1, 1], [W2, 0, -1, 1], [0, H2, 1, -1], [W2, H2, -1, -1]];
  return (
    <svg width={W2} height={H2} style={{ position: 'absolute', left: -gap, top: -gap, overflow: 'visible' }}>
      {corners.map(([x, y, sx, sy], i) => <path key={i} d={d(x, y, sx, sy)} fill="none" stroke={WHITE} strokeWidth={stroke} strokeLinecap="round" />)}
    </svg>
  );
};

export const GlimpseScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  if (!on(t, sc)) return null;
  const wide = fmt.key === 'wide';
  const maxW = fmt.W - fmt.pad * 2;
  const gl = sc.glimpses || [];
  let k = -1;
  for (let i = 0; i < gl.length; i += 1) if (t >= num(gl[i].at, sc.from)) k = i;
  const g = k >= 0 ? gl[k] : null;

  // Before the first screen: the clock that runs to "two minutes".
  if (!g && sc.timer) {
    const from = num(sc.timer.from, sc.from); const to = num(sc.timer.to, sc.to);
    const p = E.inOut(prog(t, from, Math.max(0.2, to - from)));
    const secs = Math.round(p * sc.timer.seconds);
    const txt = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
    const size = wide ? 330 : 260;
    const done = t >= to;
    return (
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingBottom: wide ? 0 : Math.round(fmt.H * 0.05), transform: `scale(${push(t, sc.from, sc.to)})` }}>
        {sc.kicker && <Label size={wide ? 28 : 30} style={{ marginBottom: 26 }}>{sc.kicker}</Label>}
        <div style={{ fontFamily: F.mono, fontWeight: 600, fontSize: size, lineHeight: 1, letterSpacing: '-0.04em', color: WHITE, fontVariantNumeric: 'tabular-nums', transform: `scale(${done ? land(t, to) : 1})` }}>{txt}</div>
      </div>
    );
  }
  if (!g) return null;

  const at = num(g.at, sc.from);
  const cap = sc.caption;
  const capRows = cap ? rows(cap.text, fmt) : [];
  const capSize = cap ? fit(wide ? 92 : 88, maxW, Math.max(...capRows.map((r) => plainText(r).length))) : 0;
  const capH = cap ? capRows.length * capSize * 1.12 + (wide ? 64 : 74) : 0;
  const labelH = 62;
  // The frame: as wide as the layout allows; its height from the crop, within what the frame leaves free.
  const box = (!wide && g.boxV) || g.box;
  const ratio = box.h / box.w;
  const maxFw = wide ? 1500 : fmt.W - 150;
  const maxFh = wide ? (cap ? 660 : 740) : fmt.key === 'portrait' ? 640 : 900;
  let fw = maxFw; let fh = Math.round(fw * ratio);
  if (fh > maxFh) { fh = maxFh; fw = Math.round(fh / ratio); }
  const blockH = fh + labelH + capH;
  const top = Math.round((fmt.H - blockH) / 2 - (wide ? 4 : fmt.H * 0.02));
  const left = Math.round((fmt.W - fw) / 2);
  const every = g.every || 0.5;
  const state = g.cycle ? g.cycle[Math.min(g.cycle.length - 1, Math.floor((t - at) / every))] : g.state;
  const st = tl.states[state] || tl.states[g.state];
  const next = k + 1 < gl.length ? num(gl[k + 1].at, sc.to) : sc.to;
  // A real screen is pushed in less than type: nothing on it may reach the frame edge.
  const zoom = (1 + 0.04 * (1 - E.out(prog(t, at, 0.18)))) * push(t, at, next, 0.03);
  const capAt = cap ? num(cap.at, sc.from) : 0;
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div style={{ position: 'absolute', left, top, width: fw, height: fh }}>
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: WHITE }}>
          <div style={{ width: fw, height: fh, transform: `scale(${zoom})`, transformOrigin: '50% 45%' }}>
            {st && <Crop file={st.file} box={box} w={fw} h={fh} />}
          </div>
        </div>
        <Brackets w={fw} h={fh} arm={wide ? 46 : 42} stroke={wide ? 7 : 6} gap={wide ? 22 : 18} />
        {g.label && (
          <div style={{ position: 'absolute', left: 0, top: fh + 30, display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ width: 16, height: 16, background: DAY.hl }} />
            <Label size={wide ? 24 : 26} style={{ color: NIGHT.ink2 }}>{g.label}</Label>
          </div>
        )}
      </div>
      {cap && (
        <div style={{ position: 'absolute', left: fmt.pad, right: fmt.pad, top: top + fh + labelH + (wide ? 50 : 60), textAlign: 'center', opacity: t >= capAt ? 1 : 0, transform: `scale(${land(t, capAt)})` }}>
          {capRows.map((r, i) => (
            <div key={i} style={{ ...DISPLAY, fontSize: capSize, lineHeight: 1.12, color: WHITE, whiteSpace: 'nowrap' }}><Words text={r} t={t} hlAt={capAt + 0.22} /></div>
          ))}
        </div>
      )}
    </div>
  );
};

// ---------- ttitle: the square, the logo around it, what comes next ----------
export const TitleScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  if (!on(t, sc)) return null;
  const wide = fmt.key === 'wide';
  const maxW = fmt.W - fmt.pad * 2;
  const hit = num(sc.hit, sc.from);
  const after = t >= hit;
  // The logo as large as the frame allows: a long name gets a smaller one.
  const want = wide ? 170 : fmt.key === 'portrait' ? 128 : 138;
  const logoH = Math.floor(Math.min(want, (want * maxW * 0.9) / logoWidth(want)));
  const logoW = logoWidth(logoH);
  const sq = logoSquare(logoH);
  // The square's centre line. Higher in the wide frame when an offer stands under the tagline (it needs the room).
  const cy = Math.round(fmt.H * (wide ? (sc.cta ? 0.31 : 0.39) : fmt.key === 'portrait' ? (sc.cta ? 0.35 : 0.4) : (sc.cta ? 0.37 : 0.42)));
  // Before the hit the square stands alone in the middle of the frame, blinking with the clock, steady through
  // the last second. On the hit it becomes the mark: the lockup slides to its own centre while the name comes up.
  // A logo picture (brand.json "logo.file") simply lands on the hit, and the square gives way to it.
  const nameAt = hit + (hasLogoFile ? 0 : 0.45);
  const slide = E.inOut(prog(t, nameAt, 0.7));
  const blink = (((t - hit) % 1) + 1) % 1 < 0.55;
  const preOut = num(sc.preOut, hit);
  const squareOn = t >= num(sc.squareAt, sc.from) && (t >= hit - 1.0 || blink);
  const letters = prog(t, nameAt, 0.75);
  const logoTop = cy - logoH / 2;
  const below = logoTop + logoH + (wide ? 64 : 70);
  // Before the hit: the lines the voice says, under the lone square.
  const pre = (sc.lines || []).flatMap((l) => rows(l.text, fmt).map((text) => ({ text, at: num(l.at, sc.from) })));
  const preSize = pre.length ? fit(wide ? 84 : 80, maxW, Math.max(...pre.map((l) => plainText(l.text).length))) : 0;
  const tagRows = sc.tagline ? rows(sc.tagline, fmt) : [];
  const tagSize = sc.tagline ? fit(wide ? 96 : 92, maxW, Math.max(...tagRows.map((r) => plainText(r).length))) : 0;
  const kickAt = num(sc.kickerAt, hit + 1.9);
  const tagAt = num(sc.taglineAt, hit + 2.2);
  const ctaAt = num(sc.ctaAt, hit + 2.6);
  const footAt = num(sc.footAt, hit + 2.4);
  const ctaSize = sc.cta ? fit(wide ? 64 : 62, maxW - 80, plainText(sc.cta).length) : 0;
  return (
    <div style={{ position: 'absolute', inset: 0, transform: `scale(${after ? push(t, hit, sc.to, 0.03) : 1})` }}>
      {!after && squareOn && <div style={{ position: 'absolute', left: (fmt.W - sq) / 2, top: cy - sq / 2, width: sq, height: sq, background: DAY.hl }} />}
      {after && (hasLogoFile ? (
        <div style={{ position: 'absolute', left: (fmt.W - logoW) / 2, top: logoTop, transform: `scale(${land(t, hit)})` }}>
          <Logo height={logoH} tone="reverse" />
        </div>
      ) : (
        <div style={{ position: 'absolute', left: (fmt.W - logoW) / 2 + (1 - slide) * (logoW / 2 - sq / 2), top: logoTop }}>
          <Logo height={logoH} tone="reverse" letters={letters} />
        </div>
      ))}
      {t < preOut && pre.length > 0 && (
        <div style={{ position: 'absolute', left: fmt.pad, right: fmt.pad, top: cy + logoH * 0.62, textAlign: 'center' }}>
          {pre.map((l, i) => (
            <div key={i} style={{ ...DISPLAY, fontSize: preSize, lineHeight: 1.14, color: WHITE, whiteSpace: 'nowrap', opacity: t >= l.at ? 1 : 0, transform: `scale(${land(t, l.at)})` }}>
              <Words text={l.text} t={t} hlAt={l.at + 0.22} />
            </div>
          ))}
        </div>
      )}
      {after && (
        <div style={{ position: 'absolute', left: fmt.pad, right: fmt.pad, top: below, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          {sc.kicker && <Rise t={t} at={kickAt}><Label size={wide ? 28 : 28} style={{ color: NIGHT.ink2 }}>{sc.kicker}</Label></Rise>}
          {tagRows.length > 0 && (
            <div style={{ marginTop: sc.kicker ? (wide ? 30 : 34) : 0 }}>
              {tagRows.map((r, i) => (
                <div key={i} style={{ ...DISPLAY, fontSize: tagSize, lineHeight: 1.12, color: WHITE, whiteSpace: 'nowrap' }}>
                  <Rise t={t} at={tagAt + i * 0.12}><Words text={r} t={t} hlAt={tagAt + 0.55 + i * 0.12} /></Rise>
                </div>
              ))}
            </div>
          )}
          {sc.cta && (
            <div style={{ marginTop: wide ? 44 : 50, opacity: t >= ctaAt ? 1 : 0, transform: `scale(${land(t, ctaAt)})` }}>
              <div style={{ display: 'inline-block', background: DAY.hl, color: DAY.onHl, ...DISPLAY, fontSize: ctaSize, lineHeight: 1, padding: `${Math.round(ctaSize * 0.34)}px ${Math.round(ctaSize * 0.5)}px ${Math.round(ctaSize * 0.3)}px`, whiteSpace: 'nowrap' }}>{sc.cta}</div>
              {sc.ctaSub && rows(sc.ctaSub, fmt).map((r, i) => (
                <div key={i} style={{ marginTop: i ? 4 : (wide ? 26 : 30), fontFamily: F.sans, fontWeight: 600, fontSize: wide ? 38 : 40, lineHeight: 1.3, color: WHITE }}>{r}</div>
              ))}
            </div>
          )}
        </div>
      )}
      {after && sc.foot && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: fmt.H - (wide ? 110 : fmt.key === 'portrait' ? 130 : 330), display: 'flex', justifyContent: 'center', opacity: t >= footAt ? 1 : 0 }}>
          <Label size={wide ? 26 : 28}>{sc.foot}</Label>
        </div>
      )}
    </div>
  );
};

// ---------- the small clock to the title ----------
export const Countdown: React.FC<{ t: number; to: number }> = ({ t, to }) => {
  const fmt = useFmt();
  const left = to - t;
  if (left <= 0) return null;
  const txt = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(Math.floor(left % 60)).padStart(2, '0')}.${String(Math.floor((left * 100) % 100)).padStart(2, '0')}`;
  const wide = fmt.key === 'wide';
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: wide ? 58 : fmt.key === 'portrait' ? 64 : 210, display: 'flex', justifyContent: wide ? 'flex-start' : 'center', paddingLeft: wide ? 72 : 0 }}>
      <div style={{ fontFamily: F.mono, fontWeight: 500, fontSize: wide ? 24 : 26, letterSpacing: '0.14em', color: NIGHT.ink3, fontVariantNumeric: 'tabular-nums' }}>−{txt}</div>
    </div>
  );
};
