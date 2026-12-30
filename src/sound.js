import { TAU, clamp, random, range, smooth } from './maths.js';

// Every noise is worked out from what makes it: how big and how stiff this sheet is, when the hand squeezes and how hard, how
// the ball flies, and what it hits in the bin and how fast. Paper sounds in separate clicks, one for every crease that snaps,
// with many quiet ones and a few loud ones. They are summed up in plain numbers before they are needed, so that the browser
// has one thing to play for each noise and not some hundred.

/** What a sheet sounds like: from thin and crisp to stiff and dull. The same seed sounds the same. */
export function character(seed, width, height) {
  const rand = random(seed + 7), between = range(rand), stiff = rand(), large = clamp(Math.log2(Math.sqrt(width * height) / 170), -1.4, 1.4);
  return {
    stiff, large, rand, between,
    pitch: 3300 * 2 ** (-1.3 * stiff - 0.45 * large + between(-0.4, 0.4)), // of the average click, in hertz
    spread: between(0.35, 1.25),                                            // around that, in octaves
    ring: between(0.6, 1.2) + 1.2 * rand() ** 3,                             // how much of a tone a click has
    long: between(0.6, 1.3) * (0.006 + 0.012 * stiff),                      // seconds a click takes to die away
    many: 210 * 2 ** (-1.5 * stiff + 0.6 * large + between(-0.6, 0.6)),     // clicks in one crumpling
    rough: between(1, 2.4),                                                 // how far the loud ones stand out
    rub: between(0.1, 1) * (1 - 0.7 * stiff),                               // the paper sliding over itself
  };
}

/** One click: a burst of noise that dies away, heard through something that rings at `pitch`. */
function click(out, rate, rand, at, loud, pitch, ring, long) {
  const turn = TAU * Math.min(pitch / rate, 0.42), keep = Math.exp(-turn / 2 / ring), a = 2 * keep * Math.cos(turn), b = -keep * keep, fall = Math.exp(-1 / (long * rate));
  const from = Math.max(Math.round(at * rate), 0), end = Math.min(from + Math.ceil(long * rate * 5), out.length);
  let force = loud * (1 - keep) * 2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = from; i < end; i++) {
    const x = (rand() * 2 - 1) * force, y = x - x2 + a * y1 + b * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    out[i] += y;
    force *= fall;
  }
}

/** A tone that dies away: a wire of the bin, or the dull knock of something light. */
function tone(out, rate, at, loud, pitch, long) {
  const from = Math.round(at * rate), end = Math.min(from + Math.ceil(long * rate * 6), out.length), turn = TAU * pitch / rate, fall = Math.exp(-1 / (long * rate));
  for (let i = from, force = loud; i < end; i++, force *= fall) out[i] += Math.sin((i - from) * turn) * force * Math.min((i - from) / rate / 0.0008, 1);
}

/** Paper sliding along paper or a palm; `press` says how hard, for every moment from 0 to 1. */
function* rub(out, rate, rand, loud, pitch, press) {
  const k = 1 - Math.exp(-TAU * pitch / rate), slow = 64;
  let low = 0, lower = 0, force = 0, next = 0;
  for (let i = 0; i < out.length; i++) {
    if (i % 6000 === 5999) yield;
    if (i % slow === 0) { force = next; next = press(Math.min((i + slow) / out.length, 1)) * loud * (0.6 + 0.8 * rand()); }
    low += (rand() * 2 - 1 - low) * k;
    lower += (low - lower) * k * 0.35;
    out[i] += (low - lower) * (force + (next - force) * (i % slow) / slow);
  }
}

/** Some clicks in a row, like a seam that gives way. */
function zip(out, rate, paper, at, loud) {
  const { rand, between, pitch, ring, long } = paper, count = Math.floor(between(6, 24)), bend = between(-0.9, 0.9), hurry = between(0.94, 1.05);
  let gap = between(0.003, 0.011);
  for (let i = 0; i < count; i++, gap *= hurry) {
    click(out, rate, rand, at, loud * between(0.4, 1), pitch * 2 ** (bend * i / count), ring, long * 0.6);
    at += gap * between(0.75, 1.25);
  }
}

/** Takes the edge off: above `pitch` it gets quieter and quieter, as it does a few steps away from the paper. */
function soften(out, rate, pitch) {
  const k = 1 - Math.exp(-TAU * pitch / rate);
  let a = 0, b = 0;
  for (let i = 0; i < out.length; i++) { a += (out[i] - a) * k; b += (a - b) * k; out[i] = b; }
}

/** Sets the loudest moment to `peak`, and rounds off the few clicks that stand out too far. */
function level(out, peak) {
  let sum = 0;
  for (const n of out) sum += n * n;
  const usual = Math.sqrt(sum / out.length) * 7 || 1;
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] / usual) * peak;
  return out;
}

const SLICE = 16; // clicks from one pause to the next

/** The sheet in the hand, worked out bit by bit. `grips` are the squeezes of this very ball: when each begins, how long it takes, how far it goes. */
export function* crumpling(rate, paper, grips, seconds) {
  const { rand, between, pitch, spread, ring, long, many, rough, large } = paper, out = new Float32Array(Math.ceil(rate * (seconds + 0.12)));
  const most = Math.max(...grips.map(grip => grip[2]));
  for (const [k, [from, length, share]] of grips.entries()) {
    const tight = pitch * 2 ** between(-0.55, 0.35) * (1 - 0.13 * k), hard = (share / most) ** 0.7; // the tighter the ball, the duller
    for (let i = Math.round(many * share * between(0.7, 1.35)); i > 0; i--) {
      const u = rand() < 0.12 ? rand() * 1.3 : (rand() + rand() + rand()) / 3, loud = Math.min(0.05 / (rand() + 0.04), 1.1) ** rough;
      click(out, rate, rand, (from + length * u) * seconds, loud * hard, tight * 2 ** (between(-1, 1) * spread), ring * between(0.6, 1.4), long * between(0.4, 1.8));
      if (i % SLICE === 0) yield;
    }
    yield;
    if (rand() < 0.45) zip(out, rate, paper, (from + length * between(0.1, 0.7)) * seconds, between(0.25, 0.8) * hard);
  }
  for (let i = Math.floor(between(0, 4)); i > 0; i--) click(out, rate, rand, between(0.05, 0.9) * seconds, between(0.8, 1.8), pitch * between(0.22, 0.5), 1.2, long * 2.5); // a large fold turns over
  const press = t => grips.reduce((sum, [from, length, share]) => { const u = clamp((t - from) / length, 0, 1); return sum + share * u * (1 - u) * 6; }, 0);
  yield* rub(out, rate, rand, paper.rub * 0.5, pitch * 0.8, press);
  yield;
  soften(out, rate, 3800);
  yield;
  return level(out, clamp(0.2 + 0.05 * large + between(-0.05, 0.05), 0.1, 0.32));
}

/**
 * The same sheet pulled open again: some tugs, crackling less each time, and perhaps a palm that smooths it down. `pulls` are
 * the tugs that are seen, [from, length, strength] in shares of the time, and `palm` when a palm goes over it, [from, length].
 */
export function* smoothing(rate, paper, seconds, pulls, palm) {
  const { rand, between, pitch, spread, ring, long, many, large } = paper, out = new Float32Array(Math.ceil(rate * (seconds + 0.1)));
  const most = Math.max(...pulls.map(pull => pull[2])), tugs = pulls.map(([from, length, share]) => [from, length, (0.45 + 0.55 * share / most) * between(0.7, 1.1)]);
  for (const [from, length, hard] of tugs) {
    const open = pitch * 2 ** (between(-0.3, 0.6) - from * 0.4);
    for (let i = Math.round(many * (0.8 / tugs.length) * hard); i > 0; i--) {
      const u = rand() ** between(1, 2.2); // sudden, then slower
      click(out, rate, rand, (from + length * u) * seconds, Math.min(0.05 / (rand() + 0.05), 1) * hard * (1 - 0.6 * from), open * 2 ** (between(-1, 1) * spread), ring, long * between(0.7, 2.4));
      if (i % SLICE === 0) yield;
    }
    yield;
    if (rand() < 0.3) zip(out, rate, paper, from * seconds, 0.4 * hard);
  }
  if (palm) yield* rub(out, rate, rand, between(0.35, 0.7), pitch * 0.6, t => smooth((t - palm[0]) / 0.1) * (1 - smooth((t - palm[0] - palm[1]) / 0.08)));
  else if (rand() < 0.35) { const from = between(0.45, 0.65), wide = between(0.2, 0.35); yield* rub(out, rate, rand, between(0.15, 0.5), pitch * 0.6, t => smooth((t - from) / 0.12) * (1 - smooth((t - from - wide) / 0.15))); }
  yield;
  soften(out, rate, 3400);
  yield;
  return level(out, clamp(0.13 + 0.035 * large + between(-0.03, 0.03), 0.06, 0.2));
}

/** The wires of one bin. They stay the same, but where it is hit decides which of them are heard. */
export function wires(seed) {
  const between = range(random(seed)), base = between(300, 460);
  return [1, 1.83, 2.71, 3.94, 5.37, 7.1].map(n => base * n * between(0.95, 1.05));
}

/** A ball hits something. `speed` runs from 0 to 1; with `bin` it is the wire, without it other paper or a plain surface. */
export function hitting(rate, paper, speed, bin, floor) {
  const { rand, between, pitch, stiff, large, long } = paper, out = new Float32Array(Math.ceil(rate * (bin ? 0.34 : 0.16)));
  const over = between(0.015, 0.07);
  for (let i = Math.round(between(3, 9) + 8 * speed); i > 0; i--) click(out, rate, rand, rand() ** 1.8 * over, between(0.1, 0.55), pitch * between(0.35, 0.9), 1.1, long * between(0.7, 1.8));
  if (bin) for (const wire of bin) tone(out, rate, 0, rand() ** 2.5 * 0.3 * (0.35 + 0.65 * speed) * (floor ? 0.6 : 1) * (900 / wire) ** 0.4, wire * between(0.985, 1.015), between(0.012, 0.06));
  if (floor || !bin) tone(out, rate, 0, (floor ? 0.5 : 0.25) * between(0.5, 1), between(105, 190) * 2 ** (-0.35 * large), 0.014 + 0.012 * stiff);
  soften(out, rate, 3000);
  const strength = (0.05 + 0.27 * speed) * between(0.75, 1.15);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i]) * strength;
  return out;
}

// From here on it is about playing them.

let audio = null, exit = null, hiss = null;

function speaker() {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) throw new Error('nobody has touched the page yet');
  if (!audio) {
    audio = new AudioContext();
    exit = audio.createDynamicsCompressor(); // for when a whole desk is cleared at once
    exit.threshold.value = -14;
    exit.ratio.value = 6;
    exit.attack.value = 0.002;
    exit.release.value = 0.12;
    exit.connect(audio.destination);
    hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const samples = hiss.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  if (audio.state === 'suspended') audio.resume();
  return audio;
}

/** Opens the loudspeaker, which takes a moment the first time. Best done before anything moves. */
export function tune() {
  try { speaker(); } catch { /* no audio device, or not allowed yet: stay silent */ }
}

const side = x => clamp((x / innerWidth) * 2 - 1, -1, 1) * 0.65; // it is heard from where it is seen

function play(samples, x) {
  const { sampleRate } = speaker(), source = audio.createBufferSource(), place = audio.createStereoPanner();
  source.buffer = audio.createBuffer(1, samples.length, sampleRate);
  source.buffer.copyToChannel(samples, 0);
  place.pan.value = side(x);
  source.connect(place).connect(exit);
  source.start();
  return source;
}

/** The noises of one ball. All of them do nothing where there is no sound to be had. */
export class Voice {
  #paper; #noise; #playing; // the noise that comes next, and the one that is heard

  constructor(seed, width, height) { this.#paper = character(seed, width, height); }

  /** Works out the noise of being crumpled, leaving time for others with `breathe` in between. */
  prepare(grips, seconds, breathe) { return this.#compute(rate => crumpling(rate, this.#paper, grips, seconds), breathe); }

  /** And that of being pulled open, in the way that was planned. */
  ready({ time, tugs, palm }, breathe) { return this.#compute(rate => smoothing(rate, this.#paper, time, tugs, palm), breathe); }

  async #compute(make, breathe) {
    try {
      const work = make(speaker().sampleRate);
      let step;
      while (!(step = work.next()).done) await breathe();
      this.#noise = step.value;
    } catch { /* as above */ }
  }

  #try(what) { try { what(); } catch { /* as above */ } }

  /** Plays what has been worked out. */
  start(x) { this.#try(() => { this.#playing = this.#noise && play(this.#noise, x); this.#noise = null; }); }

  /** Air: the faster it goes the brighter, and a ball that tumbles flutters. */
  fly(from, to, seconds, spin) {
    this.#try(() => {
      const { currentTime: now } = speaker(), { large, between } = this.#paper, source = audio.createBufferSource(), band = audio.createBiquadFilter(), gain = audio.createGain(), place = audio.createStereoPanner();
      const fast = clamp(Math.abs(to - from) / innerWidth / seconds, 0, 2), loud = between(0.018, 0.045) * (1 + fast) * 2 ** (0.4 * large), beats = 14, turns = Math.abs(spin) * seconds / Math.PI, deep = between(0.15, 0.75), start = between(0, 1);
      source.buffer = hiss;
      source.loop = true;
      band.type = 'bandpass';
      band.Q.value = between(0.6, 1.8);
      const pitch = between(420, 900) * 2 ** (-0.4 * large);
      band.frequency.setValueAtTime(pitch, now);
      band.frequency.linearRampToValueAtTime(pitch * between(1.5, 2.6), now + seconds * between(0.35, 0.8));
      band.frequency.linearRampToValueAtTime(pitch * between(0.8, 1.6), now + seconds);
      gain.gain.setValueCurveAtTime(Float32Array.from({ length: beats * 2 }, (_, i) => { const t = i / (beats * 2 - 1); return loud * Math.sin(Math.PI * t) ** 1.5 * (1 - deep * (0.5 + 0.5 * Math.cos(TAU * (turns * t + start)))); }), now, seconds);
      place.pan.setValueAtTime(side(from), now);
      place.pan.linearRampToValueAtTime(side(to), now + seconds);
      source.connect(band).connect(gain).connect(place).connect(exit);
      source.start(now, between(0, 0.9));
      source.stop(now + seconds);
      this.#playing = source;
    });
  }

  hit(speed, x, bin, floor) { this.#try(() => { play(hitting(speaker().sampleRate, this.#paper, clamp(speed, 0, 1), bin, floor), x); }); }

  stop() { this.#try(() => { this.#playing?.stop(); }); this.#playing = null; }
}
