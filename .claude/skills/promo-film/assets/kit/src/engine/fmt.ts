// The three frames a film is made in. Every scene lays itself out from these numbers, so the 4:5 and the 9:16
// versions are composed for their frame, not cropped from the wide film.
import React from 'react';

export type FormatKey = 'wide' | 'portrait' | 'tall';

export type Fmt = {
  key: FormatKey;
  W: number;
  H: number;
  // The app window: width in px and where its top-left sits; the 1600x900 viewport is scaled to fit `winW`.
  winW: number;
  winX: number;
  winY: number;
  // Big type (statements, reveal, numbers).
  title: number;     // headline size
  body: number;      // supporting line size
  num: number;       // big counted number size
  pad: number;       // outer margin
  textTop: number;   // where text blocks start when the window is also on screen
  // Burned-in captions (portrait and tall only): centre line and size.
  capY: number;
  capSize: number;
  capW: number;
};

export const FORMATS: Record<FormatKey, Fmt> = {
  wide: { key: 'wide', W: 1920, H: 1080, winW: 1440, winX: 240, winY: 64, title: 112, body: 40, num: 230, pad: 120, textTop: 0, capY: 1000, capSize: 36, capW: 1500 },
  portrait: { key: 'portrait', W: 1080, H: 1350, winW: 1000, winX: 40, winY: 120, title: 96, body: 38, num: 170, pad: 70, textTop: 820, capY: 1205, capSize: 46, capW: 960 },
  tall: { key: 'tall', W: 1080, H: 1920, winW: 1000, winX: 40, winY: 430, title: 118, body: 42, num: 190, pad: 70, textTop: 1380, capY: 1470, capSize: 54, capW: 940 },
};

export const FmtContext = React.createContext<Fmt>(FORMATS.wide);
export const useFmt = () => React.useContext(FmtContext);
