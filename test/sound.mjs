// How different the noises are, in numbers: node test/sound.mjs [folder for .wav files to listen to]
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { character, crumpling, hitting, smoothing, wires } from '../src/sound.js';
import { random } from '../src/maths.js';
import { OPENINGS, Sheet, opening } from '../src/sheet.js';

export const RATE = 48000;
const BANDS = [150, 300, 600, 1200, 2400, 4800, 9600, 19200], PARTS = 12;

/** Colour (share of each octave, in decibels) and course (loudness of each twelfth, in decibels) of a noise. */
export function describe(sound) {
  const size = 1024, power = new Float64Array(size / 2), window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / size));
  for (let at = 0; at + size <= sound.length; at += size) {
    const re = new Float64Array(size), im = new Float64Array(size);
    for (let i = 0, j = 0; i < size; i++) { re[j] = sound[at + i] * window[i]; let bit = size >> 1; for (; j & bit; bit >>= 1) j ^= bit; j |= bit; }
    for (let n = 2; n <= size; n *= 2) for (let k = 0; k < n / 2; k++) {
      const c = Math.cos(-2 * Math.PI * k / n), s = Math.sin(-2 * Math.PI * k / n);
      for (let i = k; i < size; i += n) { const j = i + n / 2, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; }
    }
    for (let i = 0; i < size / 2; i++) power[i] += re[i] ** 2 + im[i] ** 2;
  }
  let all = 0, middle = 0; const bands = BANDS.map(() => 1e-12);
  power.forEach((p, i) => { const f = i * RATE / size, b = BANDS.findIndex(top => f < top); all += p; middle += p * f; if (b >= 0) bands[b] += p; });
  const parts = Array.from({ length: PARTS }, (_, k) => { let sum = 1e-12; for (const n of sound.subarray(k * sound.length / PARTS, (k + 1) * sound.length / PARTS)) sum += n * n; return sum; });
  const decibel = list => { const total = list.reduce((a, b) => a + b); return list.map(n => Math.max(10 * Math.log10(n / total), -40)); };
  let peak = 0, sum = 0; for (const n of sound) { peak = Math.max(peak, Math.abs(n)); sum += n * n; }
  return { colour: decibel(bands), course: decibel(parts), bright: middle / all, peak, rms: Math.sqrt(sum / sound.length) };
}

/** How far apart two of them are on average, in decibels, and how far the two most alike. */
export function apart(noises, what) {
  const all = [];
  for (let i = 0; i < noises.length; i++) for (let j = 0; j < i; j++) all.push(Math.sqrt(noises[i][what].reduce((sum, n, k) => sum + (n - noises[j][what][k]) ** 2, 0) / noises[i][what].length));
  return { mean: all.reduce((a, b) => a + b) / all.length, least: Math.min(...all) };
}

/** All of the work at once, and how long its longest slice took. */
function finish(work, slices) {
  for (;;) { const start = performance.now(), { done, value } = work.next(); slices.push(performance.now() - start); if (done) return value; }
}

export function noises(count = 16) {
  const out = { crumpling: [], smoothing: [], landing: [] }, bin = wires(5), slices = [];
  for (let i = 0; i < count; i++) {
    const seed = 1000 + i * 7919, [w, h] = [[290, 200], [270, 180], [480, 320], [160, 190]][i % 4], paper = character(seed, w, h), { grips } = new Sheet(w, h, seed), { time, tugs, palm } = opening({ name: OPENINGS[i % OPENINGS.length], rand: random(seed) });
    out.crumpling.push(finish(crumpling(RATE, paper, grips, 0.7), slices));
    out.smoothing.push(finish(smoothing(RATE, paper, time, tugs, palm), slices));
    out.landing.push(hitting(RATE, paper, 0.15 + (i * 0.37) % 0.8, i % 3 ? bin : null, i % 2 > 0));
  }
  slices.sort((a, b) => a - b);
  return { ...out, work: slices.reduce((a, b) => a + b) / count, slice: slices[Math.floor(slices.length * 0.95)] };
}

function wav(sound) {
  const data = Buffer.alloc(44 + sound.length * 2);
  data.write('RIFF', 0); data.writeUInt32LE(36 + sound.length * 2, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((n, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, n)) * 32767), 44 + i * 2));
  return data;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = noises();
  for (const kind of ['crumpling', 'smoothing', 'landing']) {
    const told = all[kind].map(describe), range = name => { const list = told.map(t => t[name]); return `${Math.min(...list).toPrecision(3)} to ${Math.max(...list).toPrecision(3)}`; };
    console.log(kind, `colour ${JSON.stringify(apart(told, 'colour'))} course ${JSON.stringify(apart(told, 'course'))} centre ${range('bright')} Hz, peak ${range('peak')}, rms ${range('rms')}`);
    if (process.argv[2]) { mkdirSync(process.argv[2], { recursive: true }); all[kind].forEach((n, i) => writeFileSync(`${process.argv[2]}/${kind}-${i + 1}.wav`, wav(n))); }
  }
  console.log(`${all.work.toFixed(1)} ms of work for each ball, 95 % of the slices under ${all.slice.toFixed(2)} ms`);
}
