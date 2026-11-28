#!/usr/bin/env node
// Measure a finished film and make the pictures to look at. A film cannot be watched or heard from
// here, so this turns "does it look and sound right" into numbers and stills.
//
//   node check-film.mjs <film.mp4> [--out dir] [--lufs -14] [--size 1920x1080] [--fps 30] [--no-audio]
//
// Writes into <out> (default: <film>-check next to the film):
//   report.json   every measured value and the verdict
//   sheet.jpg     24 frames spread over the whole film: rhythm, variety, anything broken
//   hook.jpg      seven frames of the first three seconds: is it clear, sound off, what this is
//   strip-*.jpg   five frames across each scene change (when the film's chapters.json is found)
// Exit code 1 when a measured value is wrong. The stills still have to be looked at by whoever reports.
//
// Measured: container and streams (H.264, yuv420p, size, constant frame rate, AAC), length, integrated
// loudness and true peak (EBU R128), black stretches, frozen stretches, silences.
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { needFfmpeg, FFMPEG, FFPROBE, run, argv } from './lib/common.mjs';

const { args, flag, has } = argv();
const outArg = flag('out', null), lufs = +flag('lufs', -14), wantSize = flag('size', null), wantFps = flag('fps', null), noAudio = has('no-audio');
const [filmArg] = args;
if (!filmArg) { console.error('usage: node check-film.mjs <film.mp4> [--out dir] [--lufs -14] [--size WxH] [--fps N] [--no-audio]'); process.exit(2); }
const film = resolve(filmArg);
if (!existsSync(film)) { console.error('no such file', film); process.exit(2); }
needFfmpeg();
const stem = basename(film).replace(/\.[^.]+$/, '');
const out = resolve(outArg || join(dirname(film), stem + '-check'));
mkdirSync(out, { recursive: true });
const fail = [], warn = [];

// ---- container and streams
const pr = run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', film]);
let meta;
try { meta = JSON.parse(pr.stdout); } catch { console.error('ffprobe could not read the file:\n' + pr.stderr); process.exit(1); }
const v = (meta.streams || []).find((s) => s.codec_type === 'video'), a = (meta.streams || []).find((s) => s.codec_type === 'audio');
const num = (r) => { const [x, y] = String(r || '0/1').split('/').map(Number); return y ? x / y : 0; };
const duration = parseFloat(meta.format && meta.format.duration) || 0;
const video = v ? { codec: v.codec_name, pixFmt: v.pix_fmt, size: `${v.width}x${v.height}`, fps: +num(v.avg_frame_rate).toFixed(3), constantRate: Math.abs(num(v.avg_frame_rate) - num(v.r_frame_rate)) < 0.01, colour: `${v.color_space || '?'}/${v.color_range || '?'}`, frames: +v.nb_frames || null } : null;
const audio = a ? { codec: a.codec_name, sampleRate: +a.sample_rate, channels: a.channels } : null;
if (!video) fail.push('no video stream');
else {
  if (video.codec !== 'h264') warn.push(`video codec is ${video.codec}, not h264`);
  if (video.pixFmt !== 'yuv420p') fail.push(`pixel format is ${video.pixFmt}; players expect yuv420p`);
  if (!video.constantRate) fail.push('the frame rate is not constant');
  if (wantSize && video.size !== wantSize) fail.push(`size is ${video.size}, expected ${wantSize}`);
  if (wantFps && Math.abs(video.fps - +wantFps) > 0.01) fail.push(`frame rate is ${video.fps}, expected ${wantFps}`);
}
if (!audio && !noAudio) fail.push('no sound stream (pass --no-audio if the film is meant to be silent)');

// ---- loudness (EBU R128), silences
let loud = null, silences = [];
if (audio) {
  const r = run(FFMPEG, ['-hide_banner', '-nostats', '-i', film, '-af', 'ebur128=peak=true,silencedetect=noise=-50dB:d=1.5', '-f', 'null', '-']);
  const sum = r.stderr.slice(r.stderr.lastIndexOf('Summary:'));
  const I = /I:\s*(-?[\d.]+) LUFS/.exec(sum), LRA = /LRA:\s*(-?[\d.]+) LU/.exec(sum), P = /Peak:\s*(-?[\d.]+) dBFS/.exec(sum);
  loud = { integrated: I ? +I[1] : null, range: LRA ? +LRA[1] : null, truePeak: P ? +P[1] : null, target: lufs };
  if (loud.integrated === null) fail.push('loudness could not be measured');
  else if (Math.abs(loud.integrated - lufs) > 1.5) fail.push(`loudness is ${loud.integrated} LUFS, target ${lufs} (more than 1.5 LU away)`);
  else if (Math.abs(loud.integrated - lufs) > 0.7) warn.push(`loudness is ${loud.integrated} LUFS, target ${lufs}`);
  if (loud.truePeak !== null && loud.truePeak > -1.0) fail.push(`true peak is ${loud.truePeak} dBTP (above -1.0)`);
  const starts = [...r.stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => +m[1]), ends = [...r.stderr.matchAll(/silence_end: (-?[\d.]+) \| silence_duration: ([\d.]+)/g)].map((m) => [+m[1], +m[2]]);
  silences = starts.map((s, i) => ({ from: +Math.max(0, s).toFixed(2), seconds: ends[i] ? +ends[i][1].toFixed(2) : +(duration - s).toFixed(2) }));
  for (const s of silences) if (s.seconds >= 2) warn.push(`silence of ${s.seconds} s at ${s.from} s: a designed pause, or a gap?`);
}

// ---- black and frozen stretches
let black = [], frozen = [];
if (video) {
  const r = run(FFMPEG, ['-hide_banner', '-nostats', '-i', film, '-vf', 'blackdetect=d=0.5:pix_th=0.06,freezedetect=n=-55dB:d=1.5', '-an', '-f', 'null', '-']);
  black = [...r.stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+) black_duration:([\d.]+)/g)].map((m) => ({ from: +m[1], seconds: +m[3] }));
  const fs = [...r.stderr.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => +m[1]), fd = [...r.stderr.matchAll(/freeze_duration: ([\d.]+)/g)].map((m) => +m[1]);
  frozen = fs.map((s, i) => ({ from: +s.toFixed(2), seconds: fd[i] !== undefined ? +fd[i].toFixed(2) : +(duration - s).toFixed(2) }));
  for (const b of black) (b.seconds >= 1 ? fail : warn).push(`black for ${b.seconds} s at ${b.from} s`);
  for (const f of frozen) warn.push(`nothing moves for ${f.seconds} s from ${f.from} s: a designed hold, or dead time?`);
}

// ---- stills to look at
const stills = [];
if (video && duration > 0) {
  const still = (name, vf, extra = []) => { const p = join(out, name); const r = run(FFMPEG, ['-y', '-loglevel', 'error', ...extra, '-i', film, '-vf', vf, '-frames:v', '1', '-q:v', '3', p]); if (r.status === 0 && existsSync(p)) stills.push(name); else warn.push(`could not make ${name}`); };
  const portrait = v.height > v.width, tw = portrait ? 216 : 384;
  still('sheet.jpg', `fps=${(24 / duration).toFixed(6)},scale=${tw}:-2,tile=${portrait ? '8x3' : '6x4'}`);
  still('hook.jpg', `fps=2,scale=${portrait ? 200 : 320}:-2,tile=7x1`, ['-t', '3.4']);
  // five frames across each scene change, when the renderer's chapter file is there
  const ch = [join(dirname(film), stem + '-work', 'chapters.json'), join(dirname(film), 'chapters.json')].find(existsSync);
  if (ch) {
    try {
      const marks = JSON.parse(readFileSync(ch, 'utf8')).marks.filter((m, i, arr) => i > 0 && m.scene !== arr[i - 1].scene).slice(0, 14);
      for (const m of marks) still(`strip-${m.scene}.jpg`, `fps=4,scale=${portrait ? 216 : 384}:-2,tile=5x1`, ['-ss', Math.max(0, m.at - 0.5).toFixed(2), '-t', '1.3']);
    } catch { warn.push('chapters.json could not be read'); }
  }
}

const report = { film, seconds: +duration.toFixed(3), megabytes: +(parseFloat(meta.format.size) / 1048576).toFixed(1), video, audio, loudness: loud, silences, black, frozen, stills, fail, warn, verdict: fail.length ? 'FAIL' : warn.length ? 'PASS with notes' : 'PASS' };
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`${basename(film)}: ${duration.toFixed(2)} s, ${report.megabytes} MB${video ? `, ${video.size} at ${video.fps} fps, ${video.codec}/${video.pixFmt} ${video.colour}` : ''}${audio ? `, ${audio.codec} ${audio.sampleRate} Hz` : ', no sound'}`);
if (loud) console.log(`loudness ${loud.integrated} LUFS (target ${lufs}), true peak ${loud.truePeak} dBTP, range ${loud.range} LU`);
console.log(`black stretches: ${black.length}, frozen stretches: ${frozen.length}, silences of 1.5 s or more: ${silences.length}`);
for (const x of fail) console.log('FAIL  ' + x);
for (const x of warn) console.log('note  ' + x);
console.log(`verdict: ${report.verdict}. Now look at: ${stills.map((s) => join(out, s)).slice(0, 2).join(' and ')}${stills.length > 2 ? ` (+ ${stills.length - 2} transition strips)` : ''}`);
process.exit(fail.length ? 1 : 0);
