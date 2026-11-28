// The scenes of a promo film. Each one lays itself out for the frame (wide 16:9, portrait 4:5, tall 9:16) and
// times every element from the cues the builder resolved from the narration. Night = the ink ground with white
// type (the problem); day = the paper ground with ink type (the product); the accent only as a fill (the
// highlighter, the logo's square, a focus ring on ink). Square corners, flat surfaces, no gradient or glow.
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { Logo, DAY, DISPLAY, DISPLAY_EM, E, F, Kicker, NIGHT, Rise, RiseWords, Crop, clamp, plainText, prog } from './kit';
import { useFmt } from './fmt';
import type { Timeline, Scene } from './types';

type P = { sc: Scene; tl: Timeline };
const useT = (tl: Timeline) => useCurrentFrame() / tl.meta.fps;
const exitOf = (t: number, to: number, d = 0.4) => E.in(prog(t, to - d, d));
const fitSize = (max: number, width: number, chars: number) => Math.min(max, Math.floor(width / (Math.max(chars, 6) * DISPLAY_EM)));

// ---------- night: the question, or the pain, in big type ----------
const XIcon: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 20 20"><path d="M5 5 L15 15 M15 5 L5 15" stroke="#FFFFFF" strokeWidth={2.8} strokeLinecap="square" /></svg>
);

export const NightScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  const out = exitOf(t, sc.to);
  const lines = sc.lines || [];
  const longest = Math.max(...lines.map((l) => plainText(l.text).length));
  const size = fitSize(fmt.key === 'wide' ? 84 : fmt.key === 'portrait' ? 66 : 74, fmt.W - fmt.pad * 2, longest);
  const gap = size * 0.42;
  const blockH = lines.length * (size * 1.14 + gap);
  const top = (fmt.H - blockH) / 2 - (fmt.key === 'wide' ? 20 : 60);
  const push = 1 + 0.035 * prog(t, sc.from, sc.to - sc.from);
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - out, transform: `scale(${push})`, transformOrigin: '30% 50%' }}>
      <div style={{ position: 'absolute', left: fmt.pad, right: fmt.pad, top }}>
        {lines.map((l, i) => {
          const badgeP = l.badge ? E.out(prog(t, l.at + 0.5, 0.45)) : 0;
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 24, marginBottom: gap, ...DISPLAY, fontSize: size, lineHeight: 1.14, color: l.accent ? NIGHT.ink : NIGHT.ink2 }}>
              <span><RiseWords t={t} at={l.at} text={l.text} /></span>
              {l.badge && badgeP > 0 && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12, padding: '10px 18px 10px 14px', background: NIGHT.red, fontFamily: F.mono, fontWeight: 600, fontSize: size * 0.27, color: '#FFFFFF', letterSpacing: '0.06em', textTransform: 'uppercase', opacity: badgeP, transform: `translateY(${(1 - badgeP) * 10}px) scale(${0.9 + 0.1 * badgeP})` }}>
                  <XIcon size={size * 0.24} />{l.badge}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ---------- grind: the work behind every answer ----------
const Mono: React.FC<{ children: React.ReactNode; color?: string; size: number }> = ({ children, color = NIGHT.ink2, size }) => (
  <div style={{ fontFamily: F.mono, fontSize: size, color, lineHeight: 1.55, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{children}</div>
);

type GrindCard = { label: string; at: number; typed?: string; lines?: string[]; tag?: string };

// What stands on a card: a line typing itself, mono lines that arrive one by one, and a red tag (the thing that
// went wrong). All of it comes from the film's script.
const GrindBody: React.FC<{ card: GrindCard; t: number; s: number }> = ({ card, t, s }) => {
  const local = t - card.at;
  const typed = card.typed || '';
  const n = Math.floor(clamp((local - 0.3) / 1.8, 0, 1) * typed.length);
  const lines = card.lines || [];
  const tagAt = card.at + 0.5 + lines.length * 0.35;
  const tagP = card.tag ? E.out(prog(t, tagAt, 0.4)) : 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 * s }}>
      {typed && (
        <div style={{ fontFamily: F.sans, fontSize: 25 * s, color: NIGHT.ink, fontWeight: 500 }}>{typed.slice(0, n)}<span style={{ opacity: Math.floor(t * 2.4) % 2 ? 0.2 : 0.9 }}>|</span></div>
      )}
      {lines.map((line, i) => (
        <Mono key={i} size={20 * s} color={i ? NIGHT.ink3 : NIGHT.ink2}><span style={{ opacity: prog(t, card.at + 0.3 + i * 0.35, 0.25) }}>{line}</span></Mono>
      ))}
      {card.tag && (
        <div style={{ alignSelf: 'flex-start', marginTop: 6 * s, padding: `${6 * s}px ${14 * s}px`, background: NIGHT.red, color: '#FFFFFF', fontFamily: F.mono, fontWeight: 600, fontSize: 18 * s, letterSpacing: '0.04em', opacity: tagP }}>{card.tag}</div>
      )}
    </div>
  );
};

export const GrindScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  const out = exitOf(t, sc.to);
  const cards = sc.cards || [];
  const wide = fmt.key === 'wide';
  // Wide: a 2x2 grid (nothing overlaps, every card reads); portrait/tall: a column.
  const cw = wide ? 790 : 940; const ch = wide ? 300 : fmt.key === 'portrait' ? 236 : 270;
  const s = wide ? 1.12 : fmt.key === 'portrait' ? 0.92 : 1.02;
  const gx = 56; const gy = 52;
  const colGap = fmt.key === 'portrait' ? 22 : 30;
  const colTop = fmt.key === 'portrait' ? Math.max(70, (fmt.capY - 30 - (cards.length * ch + (cards.length - 1) * colGap)) / 2) : 150;
  const pos = (i: number) => wide
    ? { x: (fmt.W - (cw * 2 + gx)) / 2 + (i % 2) * (cw + gx), y: (fmt.H - (ch * 2 + gy)) / 2 + Math.floor(i / 2) * (ch + gy), r: [-1.2, 0.9, 0.7, -0.8][i % 4] }
    : { x: (fmt.W - cw) / 2, y: colTop + i * (ch + colGap), r: 0 };
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - out, perspective: 1800 }}>
      {cards.map((c, i) => {
        const p = E.out(prog(t, c.at, 0.7));
        if (p <= 0) return null;
        const newer = cards.filter((x, j) => j > i && t >= x.at).length;
        const q = pos(i);
        return (
          <div key={i} style={{
            position: 'absolute', left: q.x, top: q.y, width: cw, height: ch, padding: `${26 * s}px ${30 * s}px`, boxSizing: 'border-box',
            background: NIGHT.bg2, border: `1px solid ${NIGHT.line}`,
            boxShadow: '0 40px 80px -40px rgba(0,0,0,0.8)', opacity: p * (1 - 0.3 * Math.min(1, newer)),
            transform: `translateY(${(1 - p) * 90}px) rotateZ(${q.r * p}deg) rotateX(${(1 - p) * 18}deg)`,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 * s }}>
              <span style={{ width: 12, height: 12, background: NIGHT.red }} />
              <span style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 27 * s, color: NIGHT.ink, letterSpacing: '-0.01em' }}>{c.label}</span>
            </div>
            <GrindBody card={c} t={t} s={s} />
          </div>
        );
      })}
    </div>
  );
};

// ---------- turn: one line, and a field where the answer is typed ----------
export const TurnScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  const out = exitOf(t, sc.to, 0.25);
  const line = (sc.lines || [])[0];
  const size = line ? fitSize(fmt.key === 'wide' ? 78 : fmt.key === 'portrait' ? 62 : 68, fmt.W - fmt.pad * 2, plainText(line.text).length) : 70;
  const iw = fmt.key === 'wide' ? 1180 : 960;
  const typed = sc.prompt || '';
  const tp = clamp((t - (sc.typeFrom ?? sc.from)) / Math.max(0.2, (sc.typeTo ?? sc.to) - (sc.typeFrom ?? sc.from)), 0, 1);
  const n = Math.floor(tp * typed.length);
  const focus = sc.glowAt !== undefined ? E.out(prog(t, sc.glowAt, 0.5)) : 0;
  const lineTop = fmt.key === 'wide' ? 360 : fmt.key === 'portrait' ? 420 : 760;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - out }}>
      {line && (
        <div style={{ position: 'absolute', left: fmt.pad, right: fmt.pad, top: lineTop, textAlign: 'center', ...DISPLAY, fontSize: size, lineHeight: 1.14, color: NIGHT.ink }}>
          <RiseWords t={t} at={line.at} text={line.text} />
        </div>
      )}
      <div style={{
        position: 'absolute', left: (fmt.W - iw) / 2, top: lineTop + size * (fmt.key === 'wide' ? 1.95 : 2.9), width: iw, minHeight: 92, boxSizing: 'border-box', padding: '24px 30px',
        background: NIGHT.bg2, border: `2px solid ${focus > 0 ? '#FFFFFF' : NIGHT.line}`,
        // The brand's focus ring on an ink surface: yellow, 3 px away.
        outline: focus > 0 ? `${3 * focus}px solid ${DAY.hl}` : 'none', outlineOffset: 3,
        boxShadow: '0 30px 60px -30px rgba(0,0,0,0.7)',
        fontFamily: F.sans, fontWeight: 500, fontSize: fmt.key === 'wide' ? 34 : 36, lineHeight: 1.35, color: n ? NIGHT.ink : NIGHT.ink3,
        opacity: E.out(prog(t, (sc.typeFrom ?? sc.from) - 0.8, 0.6)),
      }}>
        {n ? typed.slice(0, n) : (sc.placeholder || 'Type here…')}
        <span style={{ display: 'inline-block', width: 3, height: '1.05em', verticalAlign: '-0.15em', marginLeft: 3, background: NIGHT.ink, opacity: Math.floor(t * 2.4) % 2 ? 0.15 : 0.9 }} />
      </div>
    </div>
  );
};

// ---------- reveal: the logo draws itself, the name and the promise ----------
export const RevealScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  const hit = sc.hit ?? sc.from;
  const out = exitOf(t, sc.to, 0.5);
  const draw = E.out(clamp((t - (hit + 0.1)) / 0.45, 0, 1));
  const letters = prog(t, hit + 0.5, 0.75);
  const wide = fmt.key === 'wide';
  const logoH = wide ? 168 : fmt.key === 'portrait' ? 150 : 168;
  const tag = sc.tagline || '';
  const tagSize = fitSize(wide ? 74 : fmt.key === 'portrait' ? 60 : 66, fmt.W - fmt.pad * 2, plainText(tag).length);
  const centerY = wide ? 430 : fmt.key === 'portrait' ? 560 : 820;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - out, transform: `translateY(${-30 * out}px)` }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: centerY - logoH / 2, display: 'flex', justifyContent: 'center' }}>
        <Logo height={logoH} square={draw} letters={letters} />
      </div>
      {tag && (
        <div style={{ position: 'absolute', left: fmt.pad, right: fmt.pad, top: centerY + logoH / 2 + (wide ? 90 : 110), textAlign: 'center', ...DISPLAY, fontSize: tagSize, lineHeight: 1.16, color: DAY.ink }}>
          <RiseWords t={t} at={sc.taglineAt ?? hit + 1.6} text={tag} />
        </div>
      )}
    </div>
  );
};

// ---------- statement: big words on the day stage ----------
export const StatementScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  const out = exitOf(t, sc.to);
  const lines = sc.lines || [];
  const longest = Math.max(...lines.map((l) => plainText(l.text).length), 8);
  const size = fitSize(fmt.title * (fmt.key === 'wide' ? 0.84 : 0.8), fmt.W - fmt.pad * 2, longest);
  const blockH = lines.length * size * 1.2;
  const top = (fmt.H - blockH) / 2 - (sc.kicker ? 40 : 0) - (fmt.key === 'wide' ? 0 : 80);
  const align = fmt.key === 'wide' ? 'left' : 'center';
  return (
    <div style={{ position: 'absolute', left: fmt.pad, right: fmt.pad, top, textAlign: align as 'left' | 'center', opacity: 1 - out, transform: `translateY(${-20 * out}px)` }}>
      {sc.kicker && <div style={{ marginBottom: 28 }}><Rise t={t} at={sc.from}><Kicker text={sc.kicker} size={Math.round(fmt.body * 0.62)} /></Rise></div>}
      {lines.map((l, i) => (
        <div key={i} style={{ ...DISPLAY, fontSize: size, lineHeight: 1.14, color: DAY.ink, marginBottom: size * 0.1 }}>
          <RiseWords t={t} at={l.at} text={l.accent && !l.text.includes('[[') ? `[[${l.text}]]` : l.text} />
        </div>
      ))}
    </div>
  );
};

// ---------- numbers: real numbers, counted as the voice names them ----------
export const NumbersScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  const out = exitOf(t, sc.to);
  const pin = E.out(prog(t, sc.from, 0.5));
  const items = sc.items || [];
  const wide = fmt.key === 'wide';
  const bg = sc.bgState && tl.states[sc.bgState];
  const colW = wide ? (items.length > 3 ? 400 : 470) : fmt.W - fmt.pad * 2;
  const longest = Math.max(...items.map((it) => `${it.value.toLocaleString('en-US')}${it.suffix || ''}`.length));
  const numSize = Math.min(wide ? (items.length > 3 ? 180 : 210) : fmt.num, Math.floor((colW * 0.94) / (longest * DISPLAY_EM)));
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: pin * (1 - out) }}>
      {bg && sc.bgBox && (
        <div style={{ position: 'absolute', inset: 0, opacity: 0.08, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Crop file={bg.file} box={sc.bgBox} w={fmt.W} h={fmt.H} />
        </div>
      )}
      <div style={{
        position: 'absolute', left: 0, right: 0, top: wide ? 250 : fmt.key === 'portrait' ? 110 : 260,
        display: 'flex', flexDirection: wide ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: wide ? (items.length > 3 ? 40 : 70) : (fmt.key === 'portrait' ? 18 : 40),
      }}>
        {items.map((it, i) => {
          const p = E.out(prog(t, it.at, 0.6));
          const v = Math.round(it.value * E.out(prog(t, it.at, 0.8)));
          return (
            <div key={i} style={{ width: colW, textAlign: 'center', opacity: p, transform: `translateY(${(1 - p) * 40}px)` }}>
              <div style={{ ...DISPLAY, fontSize: numSize, lineHeight: 1, color: DAY.ink, fontVariantNumeric: 'tabular-nums' }}>{v.toLocaleString('en-US')}{it.suffix || ''}</div>
              <div style={{ margin: `${wide ? 26 : 14}px auto 0`, height: 6, width: 84 * p, background: DAY.ink }} />
              <div style={{ marginTop: wide ? 22 : 12, fontFamily: F.sans, fontWeight: 700, fontSize: wide ? 40 : 38, color: DAY.ink2, letterSpacing: '-0.01em' }}>{it.label}</div>
            </div>
          );
        })}
      </div>
      {sc.foot && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: wide ? 780 : fmt.key === 'portrait' ? 1090 : 1340, textAlign: 'center', fontFamily: F.mono, fontWeight: 500, fontSize: wide ? 28 : 28, letterSpacing: '0.02em', color: DAY.ink3, opacity: E.out(prog(t, (items.at(-1)?.at ?? sc.from) + 0.9, 0.6)) }}>{sc.foot}</div>
      )}
    </div>
  );
};

// ---------- wall: a grid of real screens, card by card as the voice names them ----------
export const WallScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  const out = exitOf(t, sc.to);
  const cards = sc.wall || [];
  const wide = fmt.key === 'wide';
  const cols = wide ? 3 : 2;
  const cw = wide ? 500 : 470;
  const ch = wide ? 290 : fmt.key === 'portrait' ? 236 : 300;
  const gx = wide ? 36 : 30; const gy = wide ? 34 : fmt.key === 'portrait' ? 22 : 34;
  const labelH = 58;
  const rows = Math.ceil(cards.length / cols);
  const gridW = cols * cw + (cols - 1) * gx;
  const gridH = rows * (ch + labelH) + (rows - 1) * gy;
  const titleSize = sc.title ? fitSize(fmt.title * (wide ? 0.6 : 0.74), fmt.W - fmt.pad * 2, plainText(sc.title).length) : 0;
  const titleH = sc.title ? titleSize * 1.15 + (wide ? 36 : 56) : 0;
  const avail = wide || sc.title ? fmt.H : fmt.capY - 30;
  // Rows the voice has reached: a new row eases in as its first card is named, so the block stays centred.
  let rowsNow = 1;
  for (let r = 1; r < rows; r += 1) rowsNow += E.inOut(prog(t, (cards[r * cols]?.at ?? Infinity) - 0.3, 0.7));
  const gridHNow = rowsNow * (ch + labelH) + (rowsNow - 1) * gy;
  const rowOffset = (r: number) => {
    let n = 0;
    for (let j = r * cols; j < Math.min(cards.length, (r + 1) * cols); j += 1) n += E.inOut(prog(t, cards[j].at - 0.3, 0.6));
    n = Math.max(1, n);
    return (gridW - (n * cw + (n - 1) * gx)) / 2;
  };
  const blockTop = Math.max(60, (avail - (titleH + gridHNow)) / 2) + (wide ? 10 : 0);
  const top = blockTop + titleH;
  const span = Math.max(1, sc.to - sc.from);
  const drift = prog(t, sc.from, span);
  const rx = wide ? 10 - 6 * drift : 6 - 4 * drift;
  const ry = wide ? -7 + 11 * drift : 0;
  return (
    <div style={{ position: 'absolute', inset: 0, perspective: 2400, opacity: 1 - out }}>
      {sc.title && (
        <div style={{ position: 'absolute', left: fmt.pad, right: fmt.pad, top: blockTop, textAlign: 'center', ...DISPLAY, fontSize: titleSize, lineHeight: 1.12, color: DAY.ink }}>
          <RiseWords t={t} at={sc.titleAt ?? sc.from} text={sc.title} />
        </div>
      )}
      <div style={{ position: 'absolute', left: (fmt.W - gridW) / 2, top, width: gridW, height: gridH, transform: `rotateX(${rx}deg) rotateY(${ry}deg)`, transformStyle: 'preserve-3d' }}>
        {cards.map((c, i) => {
          const st = tl.states[c.state];
          const p = E.out(prog(t, c.at, 0.65));
          if (!st || p <= 0) return null;
          const col = i % cols; const row = Math.floor(i / cols);
          const next = cards[i + 1];
          const active = t >= c.at && (!next || t < next.at + 0.4);
          // The card the voice names comes forward (3 px ink outline + the yellow square); it settles back after.
          const pop = active ? E.out(prog(t, c.at, 0.5)) : (next && t >= next.at + 0.4 ? 1 - E.out(prog(t, next.at + 0.4, 0.5)) : 0);
          return (
            <div key={i} style={{ position: 'absolute', left: rowOffset(row) + col * (cw + gx), top: row * (ch + labelH + gy), width: cw, opacity: p, zIndex: active ? 2 : 1, transform: `translateY(${(1 - p) * 60}px) translateZ(${pop * 90}px) scale(${(0.94 + 0.06 * p) * (1 + 0.05 * pop)})` }}>
              <div style={{ position: 'relative', overflow: 'hidden', boxShadow: active ? `0 0 0 3px ${DAY.ink}, 0 34px 60px -34px rgba(17,17,17,0.5)` : '0 26px 50px -34px rgba(17,17,17,0.4), 0 0 0 1px rgba(17,17,17,0.14)' }}>
                <Crop file={st.file} box={c.box} w={cw} h={ch} />
              </div>
              <div style={{ height: labelH, display: 'flex', alignItems: 'center', gap: 12, fontFamily: F.sans, fontWeight: 700, fontSize: 28, color: active ? DAY.ink : DAY.ink3 }}>
                <span style={{ width: 14, height: 14, background: active ? DAY.hl : DAY.line, outline: active ? `2px solid ${DAY.ink}` : 'none' }} />{c.label}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ---------- tiles: a few more things, each with one number ----------
export const TilesScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  const out = exitOf(t, sc.to);
  const tiles = sc.tiles || [];
  const wide = fmt.key === 'wide';
  const n = tiles.length;
  const tw = wide ? Math.min(540, (fmt.W - fmt.pad * 2 - (n - 1) * 36) / n) : 960;
  const imgH = wide ? 300 : fmt.key === 'portrait' ? 210 : 270;
  const textH = wide ? 190 : 0;
  const th = wide ? imgH + textH : imgH;
  const gap = wide ? 36 : fmt.key === 'portrait' ? 26 : 40;
  const total = wide ? n * tw + (n - 1) * gap : n * th + (n - 1) * gap;
  const start = wide ? (fmt.W - total) / 2 : fmt.key === 'portrait' ? Math.max(70, (fmt.capY - 30 - total) / 2) : 170;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - out }}>
      {tiles.map((x, i) => {
        const st = tl.states[x.state];
        const p = E.out(prog(t, x.at, 0.65));
        if (!st || p <= 0) return null;
        const pos = wide ? { left: start + i * (tw + gap), top: (fmt.H - th) / 2 - 10 } : { left: (fmt.W - tw) / 2, top: start + i * (th + gap) };
        const imgW = wide ? tw : Math.round(tw * 0.5);
        return (
          <div key={i} style={{ position: 'absolute', ...pos, width: tw, height: th, display: 'flex', flexDirection: wide ? 'column' : 'row', overflow: 'hidden', background: '#fff', boxShadow: '0 34px 70px -45px rgba(17,17,17,0.5), 0 0 0 1px rgba(17,17,17,0.14)', opacity: p, transform: `translateY(${(1 - p) * 70}px)` }}>
            <div style={{ position: 'relative', flex: 'none' }}>
              <Crop file={st.file} box={x.box} w={imgW} h={imgH} />
            </div>
            <div style={{ flex: 1, padding: wide ? '26px 30px' : '0 30px', display: 'flex', flexDirection: 'column', justifyContent: 'center', borderLeft: wide ? 'none' : `1px solid ${DAY.line}`, borderTop: wide ? `1px solid ${DAY.line}` : 'none' }}>
              <div style={{ ...DISPLAY, fontSize: wide ? 44 : 42, lineHeight: 1.06, color: DAY.ink }}>{x.stat}</div>
              <div style={{ marginTop: 14, fontFamily: F.sans, fontWeight: 700, fontSize: 28, color: DAY.ink3 }}>{x.label}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ---------- end: the name, the promise, the way in ----------
export const EndScene: React.FC<P> = ({ sc, tl }) => {
  const fmt = useFmt(); const t = useT(tl);
  const pin = E.out(prog(t, sc.from, 0.7));
  const wide = fmt.key === 'wide';
  const logoH = wide ? 128 : 120;
  const centerY = wide ? 300 : fmt.key === 'portrait' ? 300 : 720;
  const ctaAt = sc.ctaAt ?? sc.from + 1.2;
  const tag = sc.tagline || '';
  const tagSize = fitSize(wide ? 76 : 62, fmt.W - fmt.pad * 2, plainText(tag).length);
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: pin }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: centerY - logoH / 2, display: 'flex', justifyContent: 'center' }}>
        <Rise t={t} at={sc.from + 0.1} dur={0.8}><Logo height={logoH} /></Rise>
      </div>
      <div style={{ position: 'absolute', left: fmt.pad, right: fmt.pad, top: centerY + logoH / 2 + (wide ? 70 : 90), textAlign: 'center' }}>
        {tag && <div style={{ ...DISPLAY, fontSize: tagSize, lineHeight: 1.14, color: DAY.ink }}><RiseWords t={t} at={sc.taglineAt ?? sc.from + 0.5} text={tag} /></div>}
        {sc.cta && (
          <div style={{ marginTop: wide ? 60 : 70 }}>
            <Rise t={t} at={ctaAt} dur={0.7}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 20, background: DAY.ink, color: '#FFFFFF', fontFamily: F.sans, fontWeight: 700, fontSize: wide ? 50 : 48, letterSpacing: '-0.01em', padding: '20px 34px 21px' }}>
                {sc.cta}<span style={{ fontWeight: 500 }}>→</span>
              </span>
            </Rise>
          </div>
        )}
        {sc.foot && <div style={{ marginTop: 30, fontFamily: F.sans, fontWeight: 500, fontSize: 32, color: DAY.ink3 }}><Rise t={t} at={ctaAt + 0.35}>{sc.foot}</Rise></div>}
      </div>
    </div>
  );
};
