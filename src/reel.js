import { Sheet, outline } from './sheet.js';
import { character, crumpling, smoothing } from './sound.js';

// The shapes a sheet goes through, one after the other like the pictures on a reel of film. Each takes half a millisecond of
// sums, and a desk that is cleared needs two thousand of them within two seconds: far more than fit between the frames of a
// busy computer. So other threads work them out a little ahead, and the page only shows them. Where it does not allow
// that, the same sums are done between the frames, as many as there is time for. Either way a sheet whose next shape is
// not there yet waits for it, and the page never waits for a sheet.

const LOT = 10;     // shapes that are sent at a time
const AHEAD = 3;    // lots that may be on their way or waiting to be shown: a quarter of a second
const HELPERS = 3;  // threads at most
const POINT = 7, HEAD = 3; // numbers to a point of the sheet, and in front of each shape

/** All there is to do for the way into the ball, or with a `plan` for the way out of it: the sheet itself, and then its shapes. */
function* shapes({ width, height, seed, steps, plan, from }) {
  const sheet = new Sheet(width, height, seed);
  if (plan) {
    for (let i = 0; i < sheet.count; i++) for (let k = 0; k < 3; k++) sheet.position[i * 3 + k] = from[i * POINT + k];
    sheet.settle();
    sheet.open(plan);
  }
  yield sheet;
  for (const t of steps) { if (plan) sheet.unfold(t); else sheet.squeeze(t); yield sheet; }
}

/** The noise that goes with it, bit by bit. */
function noise({ width, height, seed, plan, rate, seconds }, { grips }) {
  const paper = character(seed, width, height);
  return plan ? smoothing(rate, paper, plan.time, plan.tugs, plan.palm) : crumpling(rate, paper, grips, seconds);
}

/** What the page has to know of a sheet. */
const about = ({ count, uv, index, reach, ball, now: { vertices, span, low, radius } }) => ({ count, uv, index, reach, ball, first: { vertices: vertices.slice(), span, low, radius } });

/** The other thread. It works on what will be needed soonest, and hands over one lot at a time. */
export function serve(port) {
  const jobs = new Map(), { port1: turn, port2: next } = new MessageChannel();
  let waiting = false;
  const go = () => { if (!waiting) { waiting = true; next.postMessage(0); } };
  port.onmessage = ({ data: { id, job, lot } }) => {
    if (job) jobs.set(id, { ...job, id, work: shapes(job), done: 0, lots: Array(AHEAD).fill(null), due: performance.now() + job.wait });
    else if (lot) jobs.get(id)?.lots.push(lot); // it comes back empty, to be filled again
    else jobs.delete(id);
    go();
  };
  turn.onmessage = () => {
    waiting = false;
    const [job] = [...jobs.values()].filter(({ lots }) => lots.length).sort((a, b) => a.due - b.due);
    if (!job) return;
    const { id, work, steps, rate } = job, sheet = job.sheet ??= work.next().value, size = HEAD + sheet.count * POINT;
    const told = job.done ? undefined : about(sheet), lot = new Float32Array(job.lots.shift() ?? size * LOT), count = Math.min(LOT, steps.length - job.done);
    for (let k = 0; k < count; k++) { const { span, low, radius, vertices } = work.next().value.now; lot.set([span, low, radius], k * size); lot.set(vertices, k * size + HEAD); }
    port.postMessage({ id, told, count, lot: lot.buffer }, [lot.buffer]);
    if (!job.done && rate) { const bits = noise(job, sheet); let bit; while (!(bit = bits.next()).done); port.postMessage({ id, noise: bit.value }, [bit.value.buffer]); }
    job.done += count;
    job.due += count * 1000 / 120;
    if (job.done === steps.length) jobs.delete(id);
    go();
  };
  for (const _ of shapes({ width: 240, height: 160, seed: 1, steps: Array.from({ length: 40 }, (_, i) => i / 40) })); // a browser translates code better once it has run
  port.postMessage('here');
}

const helpers = []; // those that are there and ready
let called = null, last = 0, until = 0;

/** Sends for the other threads. Resolves to whether one came. */
export function help() {
  return called ??= new Promise(done => {
    const all = Array.from({ length: Math.min(HELPERS, Math.max((navigator.hardwareConcurrency || 2) - 1, 1)) }, () => new Promise(came => {
      let worker;
      try { worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); } catch { return came(false); } // the page forbids it
      const helper = { worker, reels: new Map() };
      worker.onmessage = ({ data }) => { if (data !== 'here') return helper.reels.get(data.id)?.take(data); helpers.push(helper); came(true); };
      worker.onerror = event => {
        event.preventDefault();
        worker.terminate();
        if (helpers.includes(helper)) helpers.splice(helpers.indexOf(helper), 1);
        for (const reel of helper.reels.values()) reel.alone();
        came(false);
      };
    }));
    for (const one of all) one.then(came => came && done(true));
    Promise.all(all).then(() => done(false));
  });
}

/** For this many milliseconds from now the page itself may do sums. */
export const allow = time => { until = performance.now() + time; };

/** A sheet as the page sees it: its mesh, and the two shapes it is between. */
export class Reel {
  #job; #helper = null; #id; #work = null; #sheet; #began; #heard;
  #lots = []; #gone = 0; #per = LOT; // what has come and is still needed, how many lots are not any more, shapes in each
  #have = 0; #shown = 0; #spare = null;

  constructor(width, height, seed) {
    Object.assign(this, { width, height, seed, count: 0, reach: Math.hypot(width, height) / 2, stamp: 0 });
    this.blend = 1; // from one to the other
    this.skins = [0, 1].map(() => ({ vertices: null, span: 0, low: 0, radius: 0, stamp: 0 }));
    [this.before, this.now] = this.skins;
  }

  /** Farthest point from the centre. */
  get span() { return this.now.span; }

  outline(turn, rays) { return outline(this, turn, rays); }

  /**
   * Begins with the shapes for the moments in `steps`, each from 0 to 1, and with the noise if there is a sampling `rate`.
   * They are needed in `wait` milliseconds. Resolves when there is something to show; `noise` is there a little later.
   */
  begin({ steps, plan, seconds, rate = 0, wait = 0 }, breathe) {
    const { width, height, seed } = this;
    this.#job = { width, height, seed, steps, plan, seconds, rate, wait, from: plan && this.now.vertices };
    this.#lots = []; this.#gone = this.#have = this.#shown = 0; this.#per = LOT; this.#work = null;
    this.noise = rate ? new Promise(done => { this.#heard = done; }) : this.#heard = null;
    const [helper] = [...helpers].sort((a, b) => a.reels.size - b.reels.size);
    if (!helper) return this.alone(breathe);
    helper.reels.set(this.#id = ++last, this);
    this.#helper = helper;
    helper.worker.postMessage({ id: this.#id, job: this.#job });
    return new Promise(done => { this.#began = done; });
  }

  /** From here on the page does the sums itself. */
  alone(breathe = () => null) {
    this.#helper = null;
    this.#work = shapes(this.#job);
    this.#sheet = this.#work.next().value;
    if (!this.#shown) this.#tell(about(this.#sheet));
    for (let i = 0; i < this.#shown; i++) this.#work.next();
    this.#lots = []; this.#gone = this.#have = this.#shown; this.#per = 1; this.#spare = null;
    this.#began?.();
    if (this.#heard) (async () => { const bits = noise(this.#job, this.#sheet); let bit; while (!(bit = bits.next()).done) await breathe(); this.#heard?.(bit.value); })();
  }

  #tell({ first, ...mesh }) {
    Object.assign(this, mesh);
    if (!this.#job.plan) for (const skin of this.skins) Object.assign(skin, first, { stamp: ++this.stamp });
  }

  /** Something has come from the other thread. */
  take({ told, count, lot, noise }) {
    if (noise) { this.#heard(noise); this.#heard = null; return; }
    if (told) this.#tell(told);
    this.#lots.push(new Float32Array(lot));
    this.#have += count;
    this.#began();
    if (this.#have === this.#job.steps.length) this.#helper.reels.delete(this.#id); // nothing else will, except perhaps the noise
  }

  /**
   * Shows what lies at `at`, counted in shapes: 2.5 is halfway between the second and the third, 0 is how it was at the
   * beginning. Returns how far it came, which is less if the next shape is not there yet.
   */
  show(at, whatever = false) {
    const { length } = this.#job.steps, size = HEAD + this.count * POINT;
    let n = Math.min(Math.floor(at), length);
    while (this.#work && this.#have < n && (whatever || performance.now() < until)) {
      const lot = this.#spare ?? new Float32Array(size), { span, low, radius, vertices } = this.#work.next().value.now;
      lot.set([span, low, radius]); lot.set(vertices, HEAD);
      this.#lots.push(lot); this.#have++; this.#spare = null;
      if (this.#have > this.#shown + 2) this.#drop(this.#have - 2);
    }
    if (n > this.#have) { n = this.#have; at = n + .999; }
    this.blend = Math.min(at - n, 1);
    if (n === this.#shown) return at;
    [this.before, this.now] = [this.now, this.before];
    if (n > this.#shown + 1) this.#set(this.before, n - 1);
    this.#set(this.now, n);
    this.#shown = n;
    this.#drop(n - 2);
    return at;
  }

  #set(skin, n) {
    const lot = this.#lots[Math.floor((n - 1) / this.#per) - this.#gone], size = HEAD + this.count * POINT, at = (n - 1) % this.#per * size;
    [skin.span, skin.low, skin.radius] = lot.subarray(at, at + HEAD);
    skin.vertices = lot.subarray(at + HEAD, at + size);
    skin.stamp = ++this.stamp;
  }

  /** Whatever comes up to shape `n` is over. */
  #drop(n) {
    for (; (this.#gone + 1) * this.#per <= n; this.#gone++) {
      const lot = this.#lots.shift();
      if (this.#work) this.#spare = lot;
      else if (this.#helper.reels.has(this.#id)) this.#helper.worker.postMessage({ id: this.#id, lot: lot.buffer }, [lot.buffer]);
    }
  }

  /** Goes to the end at once, and keeps nothing but the last shape. */
  finish() {
    const { length } = this.#job.steps;
    if (this.show(length) < length) {
      this.stop();
      this.#heard = null;
      if (!this.#work) this.alone();
      this.show(length, true);
    }
    this.now.vertices = this.now.vertices.slice();
    Object.assign(this.before, this.now);
    this.#lots = []; this.#work = this.#sheet = this.#spare = this.#helper = null;
  }

  /** What has not come yet is not wanted any more. */
  stop() { if (this.#helper?.reels.delete(this.#id)) this.#helper.worker.postMessage({ id: this.#id }); }
}
