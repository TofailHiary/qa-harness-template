import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { Fonts } from '../fonts';
import { FORMATS, FmtContext, useFmt } from './fmt';
import { DAY, E, F, NIGHT, clamp, prog } from './kit';
import { AppStage } from './AppStage';
import { EndScene, GrindScene, NightScene, NumbersScene, RevealScene, StatementScene, TilesScene, TurnScene, WallScene } from './scenes';
import { CollapseScene, Countdown, GlimpseScene, SlamScene, TitleScene } from './trailer';
import type { Timeline, Scene } from './types';

const db = (v: number) => Math.pow(10, v / 20);
const NIGHT_TYPES = new Set(['night', 'grind', 'turn', 'tslam', 'tcollapse', 'tglimpse', 'ttitle']);

// 0 = night, 1 = day; the reveal opens the day with a sweep of light, other changes fade.
function worldAt(scenes: Scene[], t: number): { p: number; mode: 'sweep' | 'fade' } {
  let i = -1;
  for (let k = 0; k < scenes.length; k += 1) if (scenes[k].from <= t + 0.3) i = k;
  if (i < 0) return { p: NIGHT_TYPES.has(scenes[0]?.type) ? 0 : 1, mode: 'fade' };
  const cur = scenes[i];
  const prev = i > 0 ? scenes[i - 1] : null;
  const curDay = !NIGHT_TYPES.has(cur.type);
  const prevDay = prev ? !NIGHT_TYPES.has(prev.type) : curDay;
  if (curDay && !prevDay) {
    if (cur.type === 'reveal') return { p: E.inOut(prog(t, cur.hit ?? cur.from, 0.8)), mode: 'sweep' };
    return { p: E.inOut(prog(t, cur.from - 0.3, 0.5)), mode: 'fade' };
  }
  if (!curDay && prevDay) return { p: 1 - E.inOut(prog(t, cur.from - 0.3, 0.5)), mode: 'fade' };
  return { p: curDay ? 1 : 0, mode: 'fade' };
}

// The two grounds, both flat: ink for the night scenes, paper for the day scenes.
const NightBackground: React.FC<{ t: number }> = () => <AbsoluteFill style={{ background: NIGHT.bg }} />;
const DayBackground: React.FC = () => <AbsoluteFill style={{ background: DAY.bg }} />;

const Worlds: React.FC<{ tl: Timeline; t: number }> = ({ tl, t }) => {
  const fmt = useFmt();
  const w = worldAt(tl.scenes, t);
  const showNight = w.p < 1;
  const band = w.mode === 'sweep' && w.p > 0 && w.p < 1;
  return (
    <>
      {showNight && <NightBackground t={t} />}
      {w.p > 0 && (
        <AbsoluteFill style={w.mode === 'sweep' ? { clipPath: `inset(0 ${(1 - w.p) * 100}% 0 0)` } : { opacity: w.p }}>
          <DayBackground />
        </AbsoluteFill>
      )}
      {/* The day arrives under a stroke of the highlighter: a solid yellow band crosses the frame. */}
      {band && (
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: w.p * fmt.W - 220, width: 220, background: DAY.hl }} />
      )}
    </>
  );
};

const SceneSwitch: React.FC<{ sc: Scene; tl: Timeline }> = ({ sc, tl }) => {
  switch (sc.type) {
    case 'night': return <NightScene sc={sc} tl={tl} />;
    case 'grind': return <GrindScene sc={sc} tl={tl} />;
    case 'turn': return <TurnScene sc={sc} tl={tl} />;
    case 'reveal': return <RevealScene sc={sc} tl={tl} />;
    case 'statement': return <StatementScene sc={sc} tl={tl} />;
    case 'app': return <AppStage sc={sc} tl={tl} />;
    case 'numbers': return <NumbersScene sc={sc} tl={tl} />;
    case 'wall': return <WallScene sc={sc} tl={tl} />;
    case 'tiles': return <TilesScene sc={sc} tl={tl} />;
    case 'end': return <EndScene sc={sc} tl={tl} />;
    case 'tslam': return <SlamScene sc={sc} tl={tl} />;
    case 'tcollapse': return <CollapseScene sc={sc} tl={tl} />;
    case 'tglimpse': return <GlimpseScene sc={sc} tl={tl} />;
    case 'ttitle': return <TitleScene sc={sc} tl={tl} />;
    default: return null;
  }
};

// Burned-in captions (portrait and tall): short phrases on a dark plate, inside the platform-safe area.
const Captions: React.FC<{ tl: Timeline; t: number }> = ({ tl, t }) => {
  const fmt = useFmt();
  const c = tl.captions.find((x) => t >= x.from && t < x.to);
  if (!c) return null;
  const o = clamp((t - c.from) / 0.1, 0, 1) * clamp((c.to - t) / 0.1, 0, 1);
  return (
    <div style={{ position: 'absolute', left: (fmt.W - fmt.capW) / 2, width: fmt.capW, top: fmt.capY, display: 'flex', justifyContent: 'center', opacity: o }}>
      <div style={{ padding: '12px 26px 14px', background: 'rgba(17,17,17,0.92)', color: '#fff', fontFamily: F.sans, fontWeight: 600, fontSize: fmt.capSize, lineHeight: 1.25, textAlign: 'center', letterSpacing: '-0.005em' }}>{c.text}</div>
    </div>
  );
};

export const Film: React.FC<{ tl: Timeline | null }> = ({ tl }) => {
  const frame = useCurrentFrame();
  if (!tl) return <AbsoluteFill style={{ background: NIGHT.bg }} />;
  const fps = tl.meta.fps;
  const t = frame / fps;
  const fmt = FORMATS[tl.meta.format];
  // Music: ducked while the voice speaks (0.25 s attack, 0.6 s release).
  const duckAt = (time: number) => {
    let d = 0;
    for (const v of tl.vo) d = Math.max(d, Math.min(clamp((time - (v.from - 0.25)) / 0.25, 0, 1), clamp(((v.to + 0.6) - time) / 0.6, 0, 1)));
    return d;
  };
  // Real silence where the film asks for it (the breath before a hit): the bed is muted between two times.
  const muteAt = (time: number) => {
    let g = 1;
    for (const m of tl.music.mutes || []) g = Math.min(g, 1 - Math.min(clamp((time - m.from) / 0.08, 0, 1), clamp((m.to - time) / 0.03, 0, 1)));
    return g;
  };
  // Long effects (a hit's tail, a riser, a drone) step back under the voice when the film asks for it.
  const sfxDuck = tl.meta.sfxDuckDb || 0;
  const voAt = (time: number) => {
    let d = 0;
    for (const v of tl.vo) d = Math.max(d, Math.min(clamp((time - (v.from - 0.14)) / 0.12, 0, 1), clamp(((v.to + 0.35) - time) / 0.35, 0, 1)));
    return d;
  };
  const visible = tl.scenes.filter((s) => t >= s.from - 0.9 && t <= s.to + 0.5);
  return (
    <FmtContext.Provider value={fmt}>
      <AbsoluteFill style={{ background: DAY.bg, overflow: 'hidden' }}>
        <Fonts />
        <Worlds tl={tl} t={t} />
        {visible.map((s) => <SceneSwitch key={s.id} sc={s} tl={tl} />)}
        {tl.meta.burnCaptions && <Captions tl={tl} t={t} />}
        {tl.meta.countdownTo !== undefined && <Countdown t={t} to={tl.meta.countdownTo} />}
        {(tl.music.file ? tl.music.segments : []).map((m, i) => (
          <Sequence key={`m${i}`} from={Math.round(m.at * fps)} durationInFrames={Math.max(1, Math.round(m.dur * fps))}>
            <Audio
              src={staticFile(tl.music.file)}
              startFrom={Math.round(m.src * fps)}
              volume={(f) => {
                const local = f / fps; const abs = m.at + local;
                const fade = clamp(local / Math.max(0.01, m.fadeIn), 0, 1) * clamp((m.dur - local) / Math.max(0.01, m.fadeOut), 0, 1);
                return db(tl.music.gainDb - tl.music.duckDb * duckAt(abs)) * fade * muteAt(abs);
              }}
            />
          </Sequence>
        ))}
        {tl.vo.map((v) => (
          <Sequence key={v.id} from={Math.round(v.from * fps)} durationInFrames={Math.ceil((v.to - v.from) * fps) + 8}>
            <Audio src={staticFile(v.file)} />
          </Sequence>
        ))}
        {tl.sfx.map((s, i) => (
          <Sequence key={`s${i}`} from={Math.max(0, Math.round(s.t * fps))} durationInFrames={Math.ceil((s.dur ?? 4) * fps)}>
            <Audio
              src={staticFile(s.file)}
              startFrom={s.from ? Math.round(s.from * fps) : undefined}
              volume={(sfxDuck && (s.dur ?? 0) >= 1.5) || s.rampDb || s.fadeIn ? (f) => {
                const local = f / fps; const len = Math.max(0.1, (s.dur ?? 4) - 0.05);
                const g = s.gainDb + (s.rampDb || 0) * clamp(local / len, 0, 1) - ((s.dur ?? 0) >= 1.5 ? sfxDuck * voAt(s.t + local) : 0);
                return db(g) * (s.fadeIn ? clamp(local / s.fadeIn, 0, 1) : 1);
              } : db(s.gainDb)}
            />
          </Sequence>
        ))}
      </AbsoluteFill>
    </FmtContext.Provider>
  );
};
