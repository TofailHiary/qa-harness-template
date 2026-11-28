import React from 'react';
import { Composition, staticFile } from 'remotion';
import { Film } from './engine/Film';
import { FORMATS } from './engine/fmt';
import { FPS } from './brand';
import type { Timeline } from './engine/types';
import ids from './films.json';

// One composition per built film: each reads public/films/<id>.json, written by tools/build.js (which also keeps
// the list in films.json). A film in another frame is its own composition: "launch", "launch-portrait",
// "launch-tall".
export const Root: React.FC = () => (
  <>
    {(ids as string[]).map((id) => (
      <Composition
        key={id}
        id={id}
        component={Film as unknown as React.FC<Record<string, unknown>>}
        width={1920}
        height={1080}
        fps={FPS}
        durationInFrames={FPS * 10}
        defaultProps={{ tl: null }}
        calculateMetadata={async () => {
          const res = await fetch(staticFile(`films/${id}.json`));
          if (!res.ok) return { durationInFrames: FPS, props: { tl: null } };
          const tl = (await res.json()) as Timeline;
          const f = FORMATS[tl.meta.format];
          return { durationInFrames: Math.ceil(tl.meta.dur * FPS), width: f.W, height: f.H, props: { tl } };
        }}
      />
    ))}
  </>
);
