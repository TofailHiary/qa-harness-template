// The product on screen: real captured states of it, a camera that frames what the voice names, a cursor that
// glides and clicks, typing that writes on and time-lapses made of several states. Two views:
//   window: the app in a browser window (laid out for the frame: wide / portrait / tall), 3D rise on entrance;
//   panel:  a dialog or side panel (shot.panel = its box) floating on the stage by itself, without the page's
//           dimmed backdrop (the wizard, the assistant).
// Both views are one camera model (total scale S and view origin vx, vy in CSS px of the 1600x900 viewport), so
// shots in the same view glide into each other and a change of view crossfades.
import React from 'react';
import { Img, staticFile, useCurrentFrame } from 'remotion';
import { BRAND, DAY, E, F, clamp, prog } from './kit';
import { useFmt, type Fmt } from './fmt';
import type { Action, Box, Callout, Timeline, Scene, Shot } from './types';

const VW = 1600; const VH = 900; const CAM = 0.9; const XFADE = 0.3;

type View = { x: number; y: number; w: number; h: number; S: number; vx: number; vy: number; chrome: boolean };

// Window geometry for the frame. viewW/viewH: the part of the 1600x900 viewport the window shows.
export function windowGeom(fmt: Fmt) {
  const viewW = fmt.key === 'wide' ? VW : 1000;
  const viewH = fmt.key === 'wide' ? VH : fmt.key === 'portrait' ? 640 : 860;
  const scale = fmt.winW / viewW;
  return { viewW, viewH, scale, bar: 38, x: fmt.winX, y: fmt.winY, w: fmt.winW, h: viewH * scale };
}

function panelArea(fmt: Fmt) {
  if (fmt.key === 'wide') return { x: 180, y: 70, w: 1560, h: 930 };
  if (fmt.key === 'portrait') return { x: 40, y: 90, w: 1000, h: 1060 };
  return { x: 40, y: 300, w: 1000, h: 1120 };
}

function viewOf(tl: Timeline, fmt: Fmt, s: Shot, t: number): View {
  const drift = clamp((t - s.from) / Math.max(0.5, s.to - s.from), 0, 1);
  const box: Box | null | undefined = s.focus ? tl.states[s.state]?.boxes[s.focus] : null;
  if (s.panel) {
    // Pushing in on a panel makes the panel itself bigger (its edges leave the frame, like a camera moving closer);
    // it never crops the panel inside its own frame, which reads as a cut-off window.
    const P = s.panel; const A = panelArea(fmt); const G = { x: 0, y: 0, w: fmt.W, h: fmt.H };
    const base = Math.min(A.w / P.w, A.h / P.h);
    const pad = 60;
    const z0 = box ? clamp(Math.min(G.w / ((box.w + pad * 2) * base), G.h / ((box.h + pad * 2) * base)), 1, s.zoom ?? 1.35) : 1;
    const z = z0 * (1 + 0.03 * drift);
    const S = base * z; const W = P.w * S; const H = P.h * S;
    const cx = box ? box.x + box.w / 2 : P.x + P.w / 2; const cy = box ? box.y + box.h / 2 : P.y + P.h / 2;
    // Per axis: while the panel fits the frame it stays centred in its area (a panel pushed to one side left half
    // the frame empty); once bigger than the frame, the focus comes toward the centre the further the push goes,
    // and the panel covers the frame edge to edge.
    const k = clamp((z - 1) / 0.4, 0, 1);
    const edge = (c: number, p0: number, pSize: number, size: number, a0: number, aSize: number, g0: number, gw: number) => {
      const ac = a0 + aSize / 2;
      if (size <= gw) return clamp(ac - size / 2, g0, g0 + gw - size);
      const rest = ac + (c - (p0 + pSize / 2)) * base;
      const f = rest + (ac - rest) * k;
      return clamp(f - (c - p0) * S, g0 + gw - size, g0);
    };
    const left = edge(cx, P.x, P.w, W, A.x, A.w, G.x, G.w); const top = edge(cy, P.y, P.h, H, A.y, A.h, G.y, G.h);
    const x = Math.max(left, G.x); const y = Math.max(top, G.y);
    const w = Math.min(left + W, G.x + G.w) - x; const h = Math.min(top + H, G.y + G.h) - y;
    return { x, y, w, h, S, vx: P.x + (x - left) / S, vy: P.y + (y - top) / S, chrome: false };
  }
  const g = windowGeom(fmt);
  const pad = 110;
  const z0 = box ? clamp(Math.min(g.viewW / (box.w + pad * 2), g.viewH / (box.h + pad * 2)), 1, s.zoom ?? 1.6) : 1;
  const z = z0 * (1 + 0.035 * drift);
  const cx = (box ? box.x + box.w / 2 : VW / 2) + (s.pan ? s.pan[0] * drift : 0);
  const cy = (box ? box.y + box.h / 2 : VH / 2) + (s.pan ? s.pan[1] * drift : 0);
  const vw = g.viewW / z; const vh = g.viewH / z;
  return { x: g.x, y: g.y, w: g.w, h: g.h, S: g.scale * z, vx: clamp(cx - vw / 2, 0, VW - vw), vy: clamp(cy - vh / 2, 0, VH - vh), chrome: true };
}

const lerpView = (a: View, b: View, p: number): View => ({
  x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, w: a.w + (b.w - a.w) * p, h: a.h + (b.h - a.h) * p,
  S: a.S + (b.S - a.S) * p, vx: a.vx + (b.vx - a.vx) * p, vy: a.vy + (b.vy - a.vy) * p, chrome: b.chrome,
});

function targetPoint(tl: Timeline, a: Action) {
  const b = tl.states[a.state]?.boxes[a.target];
  if (!b) return null;
  return { x: b.x + Math.min(b.w * 0.5, 60) + (a.dx || 0), y: b.y + b.h * 0.55 + (a.dy || 0) };
}

function cursorAt(tl: Timeline, acts: Action[], t: number) {
  let pos = { x: 1180, y: 760 }; let press = 0;
  for (const a of acts) {
    const to = targetPoint(tl, a);
    if (!to) continue;
    const dist = Math.hypot(to.x - pos.x, to.y - pos.y);
    const travel = clamp(dist / 1500, 0.45, 0.9);
    if (t < a.t - travel) break;
    if (t < a.t) {
      const p = E.inOut((t - (a.t - travel)) / travel);
      const lift = Math.sin(p * Math.PI) * Math.min(40, dist * 0.06);
      pos = { x: pos.x + (to.x - pos.x) * p, y: pos.y + (to.y - pos.y) * p - lift };
      break;
    }
    pos = to;
    if (a.kind === 'click' && t >= a.t && t < a.t + 0.22) press = Math.sin(((t - a.t) / 0.22) * Math.PI);
  }
  let prevT = -Infinity; let nextT = Infinity;
  for (const a of acts) { if (a.t <= t) prevT = a.t; else { nextT = a.t; break; } }
  const visible = Math.max(clamp(1 - (t - prevT - 1.1) / 0.35, 0, 1), clamp(1 - (nextT - t - 1.4) / 0.35, 0, 1));
  return { ...pos, press, visible };
}

// masks: privacy blur over regions of a capture (the film's `masks`), drawn as a blurred copy of that region.
const StateImg: React.FC<{ file: string; opacity?: number; clip?: string; masks?: Box[] }> = ({ file, opacity = 1, clip, masks }) => (
  <>
    <Img src={staticFile(file)} style={{ position: 'absolute', left: 0, top: 0, width: VW, height: VH, opacity, clipPath: clip }} />
    {(masks || []).map((m, i) => (
      <div key={i} style={{ position: 'absolute', left: m.x, top: m.y, width: m.w, height: m.h, overflow: 'hidden', borderRadius: 5, opacity }}>
        <Img src={staticFile(file)} style={{ position: 'absolute', left: -m.x, top: -m.y, width: VW, height: VH, filter: 'blur(7px)' }} />
      </div>
    ))}
  </>
);

const ShotLayer: React.FC<{ tl: Timeline; s: Shot; t: number }> = ({ tl, s, t }) => {
  const st = tl.states[s.state];
  if (!st) return null;
  if (s.type === 'type' && s.base && st.writeOn) {
    const base = tl.states[s.base];
    const w = st.writeOn;
    const p = clamp((t - (s.typeFrom ?? s.from)) / Math.max(0.1, (s.typeTo ?? s.to) - (s.typeFrom ?? s.from)), 0, 1);
    if (p >= 1 || !base) return <StateImg file={st.file} masks={st.masks} />;
    const lines = Math.max(1, w.lines);
    const total = p * lines;
    const full = Math.min(lines, Math.floor(total));
    const lineW = lines === 1 ? Math.min(w.w, w.lastW || w.textW || w.w) : (full === lines - 1 && w.lastW ? w.lastW : w.w);
    const edge = w.x + lineW * (total - full);
    const rect = (x0: number, y0: number, x1: number, y1: number) => `inset(${y0}px ${VW - x1}px ${VH - y1}px ${x0}px)`;
    const caretOn = Math.floor(t * 2.4) % 2 === 0;
    return (
      <>
        <StateImg file={base.file} masks={base.masks} />
        {full > 0 && <StateImg file={st.file} clip={rect(w.x - 6, w.y - 4, w.x + w.w + 4, w.y + w.lineHeight * full)} />}
        {total > 0 && <StateImg file={st.file} clip={rect(w.x - 6, w.y + w.lineHeight * full - 2, edge, w.y + w.lineHeight * (full + 1) + 2)} />}
        <div style={{ position: 'absolute', left: edge + 1, top: w.y + w.lineHeight * full + w.lineHeight * 0.12, width: 2, height: w.lineHeight * 0.76, background: DAY.ink, opacity: caretOn ? 0.9 : 0.15 }} />
      </>
    );
  }
  if (s.type === 'cycle' && s.cycle && s.cycle.length) {
    const n = s.cycle.length;
    const span = (s.to - s.from) / n;
    const k = clamp(Math.floor((t - s.from) / span), 0, n - 1);
    const fade = clamp(((t - s.from) - k * span) / Math.min(0.2, span * 0.5), 0, 1);
    const prevS = tl.states[s.cycle[Math.max(0, k - 1)]];
    const curS = tl.states[s.cycle[k]];
    return (
      <>
        {k > 0 && prevS && <StateImg file={prevS.file} masks={prevS.masks} />}
        {curS && <StateImg file={curS.file} opacity={k > 0 ? fade : 1} masks={curS.masks} />}
      </>
    );
  }
  return <StateImg file={st.file} masks={st.masks} />;
};

const Cursor: React.FC<{ x: number; y: number; press: number; scale: number; opacity: number }> = ({ x, y, press, scale, opacity }) => (
  <svg width={30} height={36} viewBox="0 0 30 36" style={{ position: 'absolute', left: x, top: y, transform: `scale(${scale * (1 - 0.14 * press)})`, transformOrigin: '2px 2px', opacity, filter: 'drop-shadow(0 3px 6px rgba(15,23,42,0.28))' }}>
    <path d="M2 2 L2 28 L9 21.5 L13.6 32 L18.4 30 L13.8 19.8 L23.5 19.8 Z" fill={DAY.ink} stroke="#fff" strokeWidth={2.2} strokeLinejoin="round" />
  </svg>
);

const BAR = 38;

// One framed view (window or panel) showing a shot (and, while it crossfades in, the previous one of the same view).
const Frame: React.FC<{ tl: Timeline; sc: Scene; v: View; cur: Shot; prev: Shot | null; t: number; opacity: number; extra: string; glint: number }> = ({ tl, sc, v, cur, prev, t, opacity, extra, glint }) => {
  const fade = prev ? clamp((t - cur.from) / XFADE, 0, 1) : 1;
  const acts = sc.actions || [];
  const cursor = cursorAt(tl, acts, t);
  const bar = v.chrome ? BAR : 0;
  const url = tl.states[cur.state]?.url || BRAND.url;
  const fmt = useFmt();
  // A panel pushed past the frame edge keeps square corners on that side (a rounded corner there would show the
  // stage through it); its own corners scale with it so the dialog's rounded corners never show the backdrop.
  // Square corners: change this one value for a brand with rounded windows.
  const radius = '0px';
  return (
    <div style={{
      position: 'absolute', left: v.x, top: v.y, width: v.w, height: v.h + bar, borderRadius: radius, overflow: 'hidden', background: '#fff',
      transformOrigin: '50% 80%', transform: extra, opacity,
      boxShadow: v.chrome ? '0 50px 100px -50px rgba(17,17,17,0.5), 0 0 0 1px rgba(17,17,17,0.14)' : '0 60px 120px -60px rgba(17,17,17,0.55), 0 0 0 1px rgba(17,17,17,0.14)',
    }}>
      {v.chrome && (
        <div style={{ height: bar, display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', background: '#F7F7F5', borderBottom: `1px solid ${DAY.line}` }}>
          {[0, 1, 2].map((k) => <span key={k} style={{ width: 11, height: 11, borderRadius: '50%', background: '#D6D6CF' }} />)}
          <div style={{ marginLeft: 16, flex: 1, maxWidth: 520, height: 24, borderRadius: 0, background: '#fff', border: `1px solid ${DAY.line}`, display: 'flex', alignItems: 'center', paddingLeft: 12, fontFamily: F.sans, fontSize: 15, color: DAY.ink3, overflow: 'hidden', whiteSpace: 'nowrap' }}>{url}</div>
        </div>
      )}
      <div style={{ position: 'absolute', left: 0, top: bar, width: v.w, height: v.h, overflow: 'hidden' }}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: VW, height: VH, transformOrigin: '0 0', transform: `scale(${v.S}) translate(${-v.vx}px, ${-v.vy}px)` }}>
          {prev && fade < 1 && <ShotLayer tl={tl} s={prev} t={t} />}
          <div style={{ position: 'absolute', inset: 0, opacity: fade }}><ShotLayer tl={tl} s={cur} t={t} /></div>
          {acts.filter((a) => a.kind === 'click' && t >= a.t && t < a.t + 0.6 && a.state === cur.state).map((a, i) => {
            const p = targetPoint(tl, a); if (!p) return null;
            const k = (t - a.t) / 0.6; const r = 8 + E.out(k) * 34;
            return <div key={i} style={{ position: 'absolute', left: p.x - r, top: p.y - r, width: r * 2, height: r * 2, borderRadius: '50%', border: `3px solid ${DAY.ink}`, opacity: (1 - k) * 0.7 }} />;
          })}
          {cursor.visible > 0 && <Cursor x={cursor.x} y={cursor.y} press={cursor.press} scale={0.95 / Math.sqrt(v.S)} opacity={cursor.visible} />}
        </div>
      </div>
    </div>
  );
};

export const AppStage: React.FC<{ tl: Timeline; sc: Scene }> = ({ tl, sc }) => {
  const fmt = useFmt();
  const t = useCurrentFrame() / tl.meta.fps;
  const shots = sc.shots || [];
  if (!shots.length) return null;
  let i = 0;
  while (i + 1 < shots.length && shots[i + 1].from <= t) i += 1;
  const cur = shots[i];
  const prev = i > 0 ? shots[i - 1] : null;
  const sameMode = prev ? !!prev.panel === !!cur.panel : true;
  // Entrance: a 3D rise for the first app scene after the reveal; otherwise a short push.
  const enterDur = sc.tilt ? 1.35 : 0.55;
  const pin = E.out(prog(t, sc.from, enterDur));
  const pout = E.in(prog(t, sc.to - 0.35, 0.35));
  const rx = sc.tilt ? (1 - pin) * 24 : 0;
  const rz = sc.tilt ? (1 - pin) * -3 : 0;
  const ty = sc.tilt ? (1 - pin) * 220 : (1 - pin) * 60;
  const sc0 = sc.tilt ? 0.84 + 0.16 * pin : 0.97 + 0.03 * pin;
  const lean = Math.sin(((t - sc.from) / Math.max(1, sc.to - sc.from)) * Math.PI) * 1.6;
  const extraFor = (k = 1) => `translateY(${ty}px) rotateX(${rx}deg) rotateY(${lean}deg) rotateZ(${rz}deg) scale(${sc0 * k})`;
  const sceneOpacity = (sc.enter === 'fade' || sc.tilt ? pin : 1) * (1 - pout);
  const glint = sc.tilt ? prog(t, sc.from + 0.6, 1.1) : -1;

  // Camera: glide from the previous shot's framing when both are the same view; crossfade frames otherwise.
  const vCur = viewOf(tl, fmt, cur, t);
  let frames: React.ReactNode;
  let place: (b: Box) => Box;
  if (!prev || sameMode) {
    const p = prev ? E.inOut(clamp((t - cur.from) / CAM, 0, 1)) : 1;
    const v = prev ? lerpView(viewOf(tl, fmt, prev, t), vCur, p) : vCur;
    frames = <Frame tl={tl} sc={sc} v={v} cur={cur} prev={prev} t={t} opacity={1} extra={extraFor()} glint={glint} />;
    place = (b) => ({ x: v.x + (b.x - v.vx) * v.S, y: v.y + (v.chrome ? BAR : 0) + (b.y - v.vy) * v.S, w: b.w * v.S, h: b.h * v.S });
  } else {
    const f = E.inOut(clamp((t - cur.from) / 0.5, 0, 1));
    const vPrev = viewOf(tl, fmt, prev, t);
    frames = (
      <>
        {f < 1 && <Frame tl={tl} sc={sc} v={vPrev} cur={prev} prev={null} t={t} opacity={1 - f} extra={extraFor(1 + 0.03 * f)} glint={-1} />}
        <Frame tl={tl} sc={sc} v={vCur} cur={cur} prev={null} t={t} opacity={f} extra={extraFor(0.96 + 0.04 * f)} glint={glint} />
      </>
    );
    place = (b) => ({ x: vCur.x + (b.x - vCur.vx) * vCur.S, y: vCur.y + (vCur.chrome ? BAR : 0) + (b.y - vCur.vy) * vCur.S, w: b.w * vCur.S, h: b.h * vCur.S });
  }
  const callouts = (sc.callouts || []).filter((c) => t >= c.from && t <= c.to);
  return (
    <div style={{ position: 'absolute', inset: 0, perspective: 2200, opacity: sceneOpacity }}>
      {frames}
      {callouts.map((c, k) => <CalloutTag key={k} c={c} t={t} tl={tl} place={place} />)}
      {sc.chapter && <ChapterTag t={t} at={sc.chapter.at} to={sc.to} num={sc.chapter.num} title={sc.chapter.title} />}
    </div>
  );
};

const CalloutTag: React.FC<{ c: Callout; t: number; tl: Timeline; place: (b: Box) => Box }> = ({ c, t, tl, place }) => {
  const fmt = useFmt();
  const b = tl.states[c.state]?.boxes[c.target];
  if (!b) return null;
  const r = place(b);
  const inP = E.out(prog(t, c.from, 0.45));
  const o = inP * (1 - E.in(prog(t, c.to - 0.25, 0.25)));
  if (o <= 0) return null;
  const size = fmt.key === 'wide' ? 30 : 32;
  const estW = c.text.length * size * 0.56 + 70;
  const fits = { right: r.x + r.w + 18 + estW < fmt.W - 16, left: r.x - 18 - estW > 16, below: r.y + r.h + 18 + size * 2.2 < fmt.H - 16, above: r.y - 18 - size * 2.2 > 16 };
  const wanted = c.side || 'right';
  const side = fits[wanted] ? wanted : ((['right', 'left', 'below', 'above'] as const).find((k) => fits[k]) || 'below');
  const style: React.CSSProperties = {
    position: 'absolute', display: 'flex', alignItems: 'center', gap: 14, padding: '12px 22px 12px 16px', borderRadius: 0, background: '#fff', color: DAY.ink,
    fontFamily: F.sans, fontWeight: 700, fontSize: size, letterSpacing: '-0.01em', whiteSpace: 'nowrap', opacity: o,
    boxShadow: '0 16px 34px -18px rgba(17,17,17,0.45)', border: `2px solid ${DAY.ink}`,
  };
  const slide = (1 - inP) * 14;
  if (side === 'right') Object.assign(style, { left: r.x + r.w + 18 + slide, top: r.y + r.h / 2, transform: 'translateY(-50%)' });
  if (side === 'left') Object.assign(style, { right: fmt.W - r.x + 18 + slide, top: r.y + r.h / 2, transform: 'translateY(-50%)' });
  if (side === 'below') Object.assign(style, { left: clamp(r.x + r.w / 2, 260, fmt.W - 260), top: r.y + r.h + 18 + slide, transform: 'translateX(-50%)' });
  if (side === 'above') Object.assign(style, { left: clamp(r.x + r.w / 2, 260, fmt.W - 260), bottom: fmt.H - r.y + 18 + slide, transform: 'translateX(-50%)' });
  return <div style={style}><span style={{ width: 16, height: 16, background: DAY.hl, outline: `2px solid ${DAY.ink}`, flex: 'none' }} /><span>{c.text}</span></div>;
};

// "01 · Describe it": a chapter label, pinned above the stage.
const ChapterTag: React.FC<{ t: number; at: number; to: number; num: string; title: string }> = ({ t, at, to, num, title }) => {
  const fmt = useFmt();
  const p = E.out(prog(t, at, 0.6));
  const out = E.in(prog(t, to - 0.3, 0.3));
  if (p <= 0) return null;
  const g = windowGeom(fmt);
  const top = fmt.key === 'wide' ? 16 : g.y - 70;
  return (
    <div style={{ position: 'absolute', left: fmt.key === 'wide' ? 64 : fmt.pad, top, display: 'flex', alignItems: 'center', gap: 14, opacity: p * (1 - out), transform: `translateY(${(1 - p) * 12}px)` }}>
      <span style={{ fontFamily: F.mono, fontWeight: 600, fontSize: 22, color: DAY.onHl, background: DAY.hl, padding: '5px 10px 4px', letterSpacing: '0.04em' }}>{num}</span>
      <span style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 26, color: DAY.ink, letterSpacing: '-0.01em' }}>{title}</span>
    </div>
  );
};
