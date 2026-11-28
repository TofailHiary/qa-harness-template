import React from 'react';
import { continueRender, delayRender, staticFile } from 'remotion';
import { BRAND } from './brand';

// The brand's fonts (brand.json "fonts.files", files under public/), loaded before any frame is captured: a
// frame in a fallback font is a defect, and it changes the width of every line.
let loaded: Promise<void> | null = null;
function loadAll(): Promise<void> {
  loaded ??= Promise.all(BRAND.fonts.files.map(async (x) => {
    const desc: FontFaceDescriptors = { weight: x.weight, style: 'normal' };
    if (x.stretch) desc.stretch = x.stretch;
    const face = new FontFace(x.family, `url(${staticFile(x.file)}) format('woff2')`, desc);
    await face.load();
    document.fonts.add(face);
  })).then(() => undefined);
  return loaded;
}

export const Fonts: React.FC = () => {
  const [handle] = React.useState(() => delayRender('fonts'));
  React.useEffect(() => {
    loadAll().then(() => continueRender(handle)).catch((e) => { console.error('font load failed', e); continueRender(handle); });
  }, [handle]);
  return null;
};
