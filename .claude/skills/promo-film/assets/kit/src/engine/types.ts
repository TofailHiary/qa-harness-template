// The timeline a film is rendered from (written by tools/build.js from the film's script in films/, the measured
// narration and the captured screens). Times are seconds on the film's clock.
import type { FormatKey } from './fmt';

export type Box = { x: number; y: number; w: number; h: number };
export type WriteOn = Box & { lineHeight: number; lines: number; textW?: number; lastW?: number };
export type StateInfo = { file: string; boxes: Record<string, Box | null>; writeOn?: WriteOn; url?: string; masks?: Box[] };

export type Cue = number; // absolute time (the builder resolves word cues)

export type Shot = {
  from: number; to: number; state: string;
  type?: 'still' | 'type' | 'cycle';
  base?: string; typeFrom?: number; typeTo?: number;
  cycle?: string[];
  focus?: string | null; zoom?: number;
  // pan: drift the camera by this many CSS px over the shot (x, y)
  pan?: [number, number];
  // panel: show only this region (a dialog or side panel) floating on the stage, without the page behind it
  panel?: Box;
};
export type Action = { t: number; kind: 'move' | 'click'; target: string; state: string; dx?: number; dy?: number };
export type Callout = { from: number; to: number; target: string; state: string; text: string; side?: 'right' | 'left' | 'below' | 'above' };

export type Line = { text: string; at: Cue; accent?: boolean; badge?: string; strikeAt?: Cue };
export type CardSpec = { state: string; box: Box; label: string; at: Cue; sub?: string };
export type TileSpec = { state: string; box: Box; label: string; stat: string; at: Cue };
export type NumItem = { value: number; label: string; at: Cue; suffix?: string };

export type Scene = {
  id: string;
  type: 'night' | 'grind' | 'turn' | 'reveal' | 'statement' | 'app' | 'numbers' | 'wall' | 'tiles' | 'end' | 'chapter'
    // the trailer scenes (trailer.tsx)
    | 'tslam' | 'tcollapse' | 'tglimpse' | 'ttitle';
  from: number;
  to: number;
  // transition into this scene ('cut' | 'push' | 'rise' | 'fade' | 'sweep'), and its length
  enter?: 'cut' | 'push' | 'rise' | 'fade' | 'sweep';
  enterDur?: number;
  kicker?: string;
  lines?: Line[];
  // grind
  // a card of the work that hurts: a title, then a line typing itself, or mono lines one by one, and a red tag
  cards?: { label: string; at: Cue; typed?: string; lines?: string[]; tag?: string }[];
  // turn
  prompt?: string; placeholder?: string; typeFrom?: Cue; typeTo?: Cue; glowAt?: Cue;
  // reveal / end
  hit?: Cue; headline?: string; tagline?: string; taglineAt?: Cue; cta?: string; foot?: string; ctaAt?: Cue;
  // app
  shots?: Shot[]; actions?: Action[]; callouts?: Callout[]; tilt?: boolean; chapter?: { num: string; title: string; at: Cue };
  // numbers
  items?: NumItem[]; bgState?: string; bgBox?: Box | null;
  // wall / tiles
  wall?: CardSpec[]; tiles?: TileSpec[]; title?: string; titleAt?: Cue;
  // ---- trailer scenes (trailer.tsx) ----
  // tslam: lines that land on a cut ("|" = a line break in the portrait and tall frames; [[..]] = the highlighter)
  tlines?: { text: string; at: Cue; scale?: number }[];
  // tcollapse: "2 DAYS" becomes "2 MINUTES" while one sentence is typed (prompt, typeFrom, typeTo)
  num?: string; unitA?: string; unitB?: string; flipAt?: Cue;
  // tglimpse: real screens in the capture frame, cut hard; a clock that runs to `seconds`; one line under it
  /** boxV: the crop in the 4:5 and 9:16 frames, when the wide crop would be too small to read there. */
  glimpses?: { state: string; box: Box; boxV?: Box; at: Cue; label?: string; cycle?: string[]; every?: number }[];
  timer?: { from: Cue; to: Cue; seconds: number };
  caption?: { text: string; at: Cue };
  // ttitle: the cursor square, then the logo on the hit, then the lines under it
  squareAt?: Cue; kickerAt?: Cue; ctaSub?: string; footAt?: Cue; preOut?: Cue;
};

export type VoClip = { id: string; file: string; from: number; to: number; text: string };
export type Caption = { from: number; to: number; text: string };
/** from: seconds trimmed off the head; rampDb: added linearly over its length; fadeIn: seconds. */
export type Sfx = { t: number; file: string; gainDb: number; dur?: number; from?: number; rampDb?: number; fadeIn?: number };
export type MusicSeg = { src: number; at: number; dur: number; fadeIn: number; fadeOut: number };

export type Timeline = {
  meta: { id: string; title: string; fps: number; dur: number; format: FormatKey; burnCaptions: boolean; dayAt: number; countdownTo?: number; sfxDuckDb?: number };
  states: Record<string, StateInfo>;
  scenes: Scene[];
  vo: VoClip[];
  captions: Caption[];
  sfx: Sfx[];
  music: { file: string; gainDb: number; duckDb: number; segments: MusicSeg[]; mutes?: { from: number; to: number }[] };
};
