import { breathe, capture, lay, measure, study, tilt } from './capture.js';
import { BULGE, flat, sunk } from './dent.js';
import { collide, plan } from './flight.js';
import { hide, show, wake } from './hide.js';
import { clamp, random, range, smooth } from './maths.js';
import { Reel, help } from './reel.js';
import { Sheet, STEP, opening } from './sheet.js';
import { ready, assemble, busy, load, play, portrait, silhouette, rehearse } from './stage.js';
import { rate, tune, Voice } from './sound.js';

const CRUMPLE = 0.7;   // seconds
const LIFT = 60;       // how far the sheet rises off the page while it is being crumpled, in CSS pixels
const SHADOW = 0.36;
const FINE = 2;        // pixels of the print per CSS pixel, on every screen: moving text has to be resampled, and that takes spare detail
const LARGEST = 4096;  // pixels along one side of the print, which every graphics card can take
const NOWHERE = 1e9;
const FAINT = 100;     // the hardest knock against another ball that nobody hears: two that fly side by side touch again and again

let turn = 0; // counts sheets, so that neighbours do their sums in different frames

const latest = { flights: [], opening: '' }; // how the last balls flew and opened, so that the next one does it another way

const live = new WeakMap(); // element -> its ball, for as long as the element is not flat

// 3x3 matrices are column-major, as WebGL wants them.
const times = (a, b) => [0, 3, 6].flatMap(c => [0, 1, 2].map(r => a[r] * b[c] + a[r + 3] * b[c + 1] + a[r + 6] * b[c + 2]));

function turnAbout([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle), k = 1 - c;
  return [c + x * x * k, y * x * k + z * s, z * x * k - y * s, x * y * k - z * s, c + y * y * k, z * y * k + x * s, x * z * k + y * s, y * z * k - x * s, c + z * z * k];
}

/** So that the sheet starts exactly on top of the element. */
function slant(element) {
  const { a, b, c, d } = tilt(element);
  return [a, b, 0, c, d, 0, 0, 0, 1];
}

class Ball {
  #options; #sheet; #gpu; #print; #back; #slant;
  #voice; // its noises, if it makes any
  #rand; #axis; #twist; #haste; #drift; // chance: how this one is turned, how fast, and where it goes in
  #phase = 'loading'; #time = 0; #shift = (turn++ % 2) / 2 + 0.25; #start; #flight; #rim = NOWHERE; #bounced = 0; #opening; #resolve; #lift;

  constructor(element, options) {
    this.element = element;
    this.#options = options;
    /** Resolves when the ball leaves the page: the moment to close the gap it left. */
    this.lifted = new Promise(resolve => { this.#lift = resolve; });
    /** Resolves when the ball has landed, or after undo() when the element is flat again. */
    this.finished = this.#begin();
  }

  /** loading, crumpling, flying, landed, returning, unfolding or flat; faded where motion is unwelcome or impossible. */
  get state() { return this.#phase; }

  /** Width of the ball where it landed, loose corners included, in CSS pixels. */
  get diameter() { return this.#sheet ? this.#sheet.span * 2 * (this.#flight?.size ?? 1) : 0; }

  /** Speed at which the ball arrived, in CSS pixels per second, for handing it over to physics of your own. */
  get velocity() { return { x: 0, y: 0, ...this.#flight?.velocity }; }
  /** How fast it still turned by then, clockwise in radians per second. In the air it may turn about any axis: this is what is left when it goes on in the plane of the screen. */
  get spin() { return (this.#flight?.spin ?? 0) * (this.#axis?.[2] < 0 ? -1 : 1); }

  /** Where its flight ends, in the window: not always where it was meant to, for on the way it may be hit by another ball. Undefined before that. */
  get spot() { const end = this.#flight?.where(this.#flight.time); return end && { x: end.x, y: end.y }; }

  /** How fast it would fall in the end, in CSS pixels per second: the looser it is, the more the air holds it back. */
  get most() { return this.#flight?.most(this.#flight.time); }

  /** How it flew last, there or back. Undefined before that. */
  get flight() { return this.#flight?.style; }

  /** How it was opened last. Undefined before that. */
  get opening() { return this.#opening?.name; }

  async #begin() {
    const { element } = this;
    const calm = !this.#options.motion && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.hidden || calm || !element.offsetWidth || !element.offsetHeight || !ready()) return this.#fade(0);

    if (this.#options.sound) tune();
    help();
    const hurry = () => !busy(), size = measure(element), seed = this.#options.seed ?? Math.floor(Math.random() * 2 ** 31), rand = this.#rand = random(seed + 1);
    const between = range(rand);
    const axis = [rand() - 0.5, rand() - 0.5, rand() - 0.5], long = Math.hypot(...axis) || 1;
    this.#axis = axis.map(n => n / long);
    this.#twist = (rand() < 0.5 ? -1 : 1) * between(0.3, 1.3); // in the hand, in radians
    this.#haste = between(0.86, 1.2);
    this.#drift = between(-1, 1);
    if (this.#options.sound) this.#voice = new Voice(seed, ...size);
    // While others work out how it crumples, this thread takes its picture.
    const length = CRUMPLE * this.#haste, sheet = this.#sheet = new Reel(...size, seed), begun = sheet.begin({ steps: this.#moments(length), seconds: length, rate: this.#voice && rate() }, () => breathe(hurry)), heard = this.#voice?.expect(sheet.noise);
    this.#print = await capture(element, Math.min(FINE, LARGEST / Math.max(...size)), hurry);
    this.#back = (await lay(this.#print, element, hurry)).map(n => n * 0.86 + 0.12); // a little paler than the front
    await breathe(hurry);
    await begun;
    this.#gpu = load(sheet, this.#print);
    this.#slant = slant(element);
    await heard;
    this.#start = this.#home();
    this.#next('crumpling');
    this.#voice?.start(this.#start[0]);
    return this.#perform();
  }

  /** When, from 0 to 1, something that takes `length` seconds gets its next shape. */
  #moments(length) { return Array.from({ length: Math.floor(length / STEP + 1 + this.#shift) }, (_, i) => Math.min((i + 1 - this.#shift) * STEP / length, 1)); }

  #perform() {
    return new Promise(resolve => { this.#resolve = resolve; play(this); });
  }

  #home() {
    const box = this.element.getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2];
  }

  /** Plans the flight from the page to the target, or off the bottom of the window, or the way back from there. */
  #aim(back = false) {
    const [x0, y0] = this.#start, lift = Math.min(LIFT, this.#sheet.reach * 0.5), radius = this.#sheet.span, width = document.documentElement.clientWidth || innerWidth, rand = this.#rand;
    const { to, flight, pace, seed } = this.#options;
    let x1, y1, mouth = null, size = 0.9;
    this.#rim = NOWHERE;
    if (typeof to === 'function') {
      const spot = to(this);
      x1 = spot.x;
      y1 = spot.y;
      mouth = spot.mouth ?? null;
      size = Math.min(1, spot.diameter / (radius * 2));
    } else if (to) {
      const box = to.getBoundingClientRect();
      this.#rim = box.top;
      size = Math.min(1, (box.width * 0.3) / radius);
      x1 = box.left + box.width / 2 + this.#drift * Math.max(box.width / 2 - radius * size, 0) * 0.6;
      y1 = box.top + radius * size * 1.1;
      mouth = { left: box.left, right: box.right, y: box.top };
    } else {
      const reach = Math.min(width * 0.35, 420);
      x1 = clamp(x0 + (x0 < width / 2 ? 1 : -1) * reach * (rand() * 1.25 - 0.25), Math.min(x0, radius), Math.max(x0, width - radius));
      y1 = innerHeight + radius * 1.4;
    }
    // It leaves the bin turned the way it lay when it came in, or its picture there would jump.
    const rest = back ? this.#flight.at(this.#flight.time).angle : undefined;
    // With a seed the same thing has to happen every time, whatever flew before.
    this.#flight = plan({ from: [x0, y0], to: [x1, y1], radius, size, window: [width, innerHeight], rand, style: back ? undefined : flight, pace: pace > 0 ? pace : 1, avoid: seed === undefined ? latest.flights : undefined, drop: !to, back, rest, lift, mouth });
    latest.flights = [...latest.flights, this.#flight.style].slice(-3);
    this.#bounced = 0;
  }

  /** How far it reaches on average, in CSS pixels at size 1. Single corners stand out farther, and give way. */
  get #round() { return this.#sheet.ball * 0.72; }

  /** Which way and how far its middle has gone on by now, after everything it has hit. The side that touches stays where it is. */
  #sunk(now) {
    let x = 0, y = 0;
    for (const { time, nx, ny, hard } of this.#flight?.bounces ?? []) { const far = sunk(hard * 1.3, now - time); x -= nx * far; y -= ny * far; }
    return [x, y];
  }

  /** The same on landing, and how fast that changes: [x, y, u, v], where sink() goes on from. Often it has been hit just before. */
  get sunk() { const { time } = this.#flight ?? {}, now = this.#sunk(time), was = this.#sunk(time - 1e-4); return [...now, ...now.map((n, i) => (n - was[i]) / 1e-4)]; }

  /** What it is to a ball that flies into it. Nothing on the page, and nothing with a seed, which promises the same flight every time. */
  get #body() {
    if (this.#options.seed !== undefined || this.#phase !== 'flying' && this.#phase !== 'returning') return null;
    return { flight: this.#flight, now: this.#time, radius: this.#round, mass: this.#sheet.width * this.#sheet.height, sense: this.#axis[2] < 0 ? -1 : 1 }; // paper weighs what its area says
  }

  /** Called once per frame for every two that are in motion: in the air they may knock against each other. */
  meet(other, seconds) {
    const one = this.#body, two = one && #body in other && other.#body, flights = two && collide(one, two, seconds, this.#rand);
    if (flights) [this, other].forEach((ball, i) => {
      ball.#flight = flights[i];
      ball.#bounced = flights[i].bounces.length - 1; // it has not been heard yet
    });
  }

  /** Everything it has hit since the last frame. */
  #hits() {
    const { bounces, where, scene } = this.#flight;
    for (let hit; (hit = bounces[this.#bounced]) && this.#time >= hit.time; this.#bounced++) {
      const { time, on, nx, ny, hard } = hit, { x, y, size } = where(time), other = on === 'ball';
      if (on === 'rim' && scene.mouth.struck) scene.mouth.struck(this, { x, y, nx, ny, hard, radius: this.#sheet.span * size });
      else if (!other || hard > FAINT) this.knock(hard / 3600, x, null, !other);
      if (other && hard > FAINT) { this.#voice?.stop(); this.#whistle(); } // it goes another way now, and gets there at another time
    }
  }

  /** The noise of hitting something, for the bin: how fast from 0 to 1, where on the page, its wires if it was those. */
  knock(speed, x, wires, floor) { this.#voice?.hit(speed, x, wires, floor); }

  /** Called once per frame. False means there is nothing left to draw. */
  advance(seconds) {
    this.#time += seconds;
    if (this.#phase === 'crumpling' || this.#phase === 'unfolding') {
      const crumpling = this.#phase === 'crumpling', length = crumpling ? CRUMPLE * this.#haste : this.#opening.time;
      hide(this.element);
      this.#start = this.#home(); // the page may scroll meanwhile
      const at = this.#time / STEP + this.#shift;
      this.#time -= (at - this.#sheet.show(at)) * STEP; // it waits for a shape that is not there yet
      if (!crumpling && this.#time > length * 0.9) wake(this.element);
      if (this.#time >= length + STEP) { // what is on the screen lags one step behind
        if (!crumpling) return this.#end('flat');
        this.#sheet.finish();
        this.#aim();
        this.#next('flying');
        this.#whistle();
        this.#lift(this);
      }
    } else if (this.#phase === 'flying') {
      const { time, velocity, at } = this.#flight;
      this.#hits();
      if (this.#time < time) return true;
      if (this.#options.to && !this.#options.soft) this.knock(Math.hypot(velocity.x, velocity.y) / 3600, at(time).x, null, true);
      return this.#end('landed');
    } else if (this.#phase === 'returning') {
      this.#start = this.#home(); // the page may scroll, or a list make room
      this.#hits();
      if (this.#time < this.#flight.time) return true;
      this.#voice?.start(this.#start[0]);
      this.#next('unfolding');
    }
    return true;
  }

  /** Jumps to the end when the tab or the graphics card goes away in the middle. */
  abort() {
    hide(this.element);
    this.#voice?.stop();
    if (this.#phase === 'crumpling') this.#sheet.finish();
    else this.#sheet.stop();
    if (!this.#flight) this.#aim();
    this.#end(this.#phase === 'crumpling' || this.#phase === 'flying' ? 'landed' : 'flat');
    this.#lift(this);
  }

  /** The noise it makes in the air from here on. */
  #whistle() {
    const { where, time } = this.#flight, from = where(this.#time), to = where(time), left = time - this.#time;
    this.#voice?.fly(from.x, to.x, left, (to.angle - from.angle) / left);
  }

  #next(phase) { this.#phase = phase; this.#time = 0; }

  #end(phase) {
    this.#phase = phase;
    this.#gpu.free(); // a ball at rest is only a drawing and some numbers, which the garbage collector takes care of
    this.#gpu = null;
    if (phase === 'flat') this.#restore();
    this.#resolve(this);
    return false;
  }

  #restore() {
    show(this.element);
    live.delete(this.element);
  }

  pose() {
    const pose = { sheet: this.#sheet, gpu: this.#gpu, back: this.#back, turn: this.#slant, size: 1, rim: NOWHERE, crumpled: 1, relief: 1, blend: 1, shadow: SHADOW };
    if (this.#phase === 'crumpling' || this.#phase === 'unfolding') {
      const t = this.#phase === 'crumpling' ? this.#time / (CRUMPLE * this.#haste) : 1 - this.#time / this.#opening.time;
      pose.center = [...this.#start, Math.min(LIFT, this.#sheet.reach * 0.5) * smooth(t / 0.5)];
      pose.blend = this.#sheet.blend;
      const { before, now, reach, ball } = this.#sheet, radius = before.radius + (now.radius - before.radius) * pose.blend;
      pose.crumpled = smooth((reach - radius) / (reach - ball));
      if (this.#phase === 'unfolding') pose.crumpled *= smooth(t / 0.45);
      pose.relief = smooth(t / (this.#phase === 'crumpling' ? 0.16 : 0.42));
      pose.turn = times(turnAbout(this.#axis, this.#twist * smooth(this.#phase === 'crumpling' ? (t - 0.3) / 0.7 : 1 - (1 - t) / this.#opening.level)), this.#slant);
      pose.shadow = SHADOW * smooth(t / 0.12);
    } else {
      const { at, falling, time } = this.#flight, landed = this.#phase === 'landed';
      const t = this.#phase === 'returning' ? Math.max(time - this.#time, 0) : landed ? time : Math.min(this.#time, time);
      const now = at(t), near = 1 - smooth(now.share), begun = at(0), [x, y] = this.#start; // where the flight began or is to end by now
      pose.center = [now.x + (x - begun.x) * near, now.y + (y - begun.y) * near, now.z];
      pose.size = now.size;
      pose.turn = times(turnAbout(this.#axis, this.#twist + now.angle), this.#slant);
      if (this.#rim < NOWHERE && falling(t)) pose.rim = this.#rim;
      pose.shadow = SHADOW * (1 - smooth((now.share - 0.35) / 0.45));
      // What it has just hit presses it together, and it springs back.
      const [sx, sy] = landed ? [0, 0] : this.#sunk(this.#time), far = Math.hypot(sx, sy);
      if (far) {
        const radius = this.#round * now.size, less = flat(far, radius), nx = sx / far, ny = sy / far, wide = 1 + BULGE * less, m = less + BULGE * less;
        pose.turn = times([wide - m * nx * nx, -m * nx * ny, 0, -m * nx * ny, wide - m * ny * ny, 0, 0, 0, wide], pose.turn);
        pose.center[0] += nx * less * radius;
        pose.center[1] += ny * less * radius;
      }
    }
    return pose;
  }

  /** The landed ball as a square canvas with two pixels to each of `diameter`, to show it lying somewhere. Null when there is no ball. */
  picture() {
    if (this.#phase !== 'landed' || !ready()) return null;
    const gpu = load(this.#sheet, this.#print);
    const still = portrait({ ...this.pose(), gpu }, Math.ceil(this.diameter * FINE));
    gpu.free();
    return still;
  }

  /** How far the ball in `picture()` reaches in evenly spaced directions, clockwise from the right, in CSS pixels. Null without a ball. */
  outline(rays = 24) {
    if (this.#phase !== 'landed') return null;
    return silhouette(this.pose(), rays).map(share => (share * this.diameter) / 2);
  }

  /**
   * Brings the ball back and smooths it out. The element has to be in its place on the page again. When a framework has
   * made a new element for the same thing, pass that one: the paper unfolds onto it. `opening` forces one of OPENINGS.
   */
  async undo(element = this.element, { opening: name } = {}) {
    if (element !== this.element) {
      hide(element); // until the paper arrives
      live.delete(this.element);
      live.set(element, this);
    }
    await this.finished;
    this.element = element;
    if (this.#phase === 'faded') return (this.finished = this.#fade(1));
    if (this.#phase !== 'landed') return this;
    if (!ready() || !this.element.offsetWidth) {
      this.#phase = 'flat';
      this.#restore();
      return this;
    }
    this.#gpu = load(this.#sheet, this.#print);
    this.#start = this.#home();
    this.#slant = slant(this.element);
    this.#aim(true);
    this.#opening = opening({ rand: this.#rand, name, avoid: this.#options.seed === undefined ? latest.opening : undefined });
    latest.opening = this.#opening.name;
    this.#sheet.begin({ steps: this.#moments(this.#opening.time), plan: this.#opening, wait: this.#flight.time * 1000, rate: this.#voice && rate() }, () => breathe(() => false)); // that has the time of the flight
    this.#voice?.expect(this.#sheet.noise);
    this.#next('returning');
    this.#whistle();
    return (this.finished = this.#perform());
  }

  async #fade(to) {
    const { element } = this;
    show(element);
    if (element.isConnected && !document.hidden) await element.animate({ opacity: [1 - to, to] }, { duration: 160, easing: 'ease-out' }).finished;
    this.#phase = to ? 'flat' : 'faded';
    if (to) this.#restore();
    else hide(element);
    this.#lift(this);
    return this;
  }
}

/**
 * Crumples an element into a paper ball and throws it away. The element stays in the document, hidden.
 *
 * @param {HTMLElement} element
 * @param {object} [options]
 * @param {Element | ((ball: Ball) => { x: number, y: number, diameter: number })} [options.to]
 *   Where to throw it. It drops in behind the top edge of an element, or stops exactly at the point a function returns.
 *   Without a target it falls off the bottom of the window.
 * @param {boolean} [options.sound]
 * @param {number} [options.seed] The same seed always gives the same creases, and the same flight from the same place.
 * @param {string} [options.flight] How to throw it, see STYLES in flight.js. Chance decides otherwise.
 * @param {number} [options.pace] 2 flies twice as fast.
 * @param {boolean} [options.motion] Plays even where the visitor's system asks for less motion, which otherwise means a
 *   plain fade. Only for visitors who have asked for it on your page.
 */
export function crumple(element, options = {}) {
  if (!live.has(element)) live.set(element, new Ball(element, options));
  return live.get(element);
}

/**
 * Does the one-off work ahead of time, in small pieces while the page is idle. Without it the very first sheet hesitates
 * for a moment.
 *
 * @param {object} [options]
 * @param {boolean} [options.sound] You are going to use the sound as well.
 */
export async function prepare({ sound = false } = {}) {
  // A page may only open the loudspeaker once it has been touched. The press comes a good moment before the click.
  if (sound) for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, tune, { once: true, capture: true });
  const idle = () => new Promise(done => (globalThis.requestIdleCallback ?? setTimeout)(done));
  if (!await assemble(idle)) return;
  await study(idle);
  const helped = await Promise.race([help(), new Promise(done => setTimeout(done, 2000))]);
  await idle();
  const sheet = new Sheet(240, 160, 1), print = document.createElement('canvas');
  sheet.open(opening({ rand: () => 0.5, name: 'middle' }));
  for (let step = 0; step < (helped ? 2 : 90); step++) { // code that this thread has to run itself is better run a little beforehand
    if (step % 10 === 0) await idle();
    if (step < 60) sheet.squeeze(step / 60);
    else sheet.unfold(step / 90);
  }
  print.width = print.height = 8;
  print.getContext('2d').fillRect(0, 0, 8, 8);
  if (!ready()) return;
  const gpu = load(sheet, print);
  rehearse({ sheet, gpu, back: [1, 1, 1], turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], crumpled: 1, relief: 1, blend: 1 });
  gpu.free();
}
