import { breathe, capture, lay, measure, study, tilt } from './capture.js';
import { BULGE, flat, sunk } from './dent.js';
import { placed, plan, seen } from './flight.js';
import { hide, show, wake } from './hide.js';
import { TAU, clamp, random, range, smooth } from './maths.js';
import { Reel, help } from './reel.js';
import { Sheet, STEP, opening } from './sheet.js';
import { ready, assemble, busy, clock, load, play, portrait, silhouette, rehearse } from './stage.js';
import { rate, tune, Voice } from './sound.js';
import { Traffic } from './traffic.js';

const CRUMPLE = 0.7;   // seconds
const LIFT = 60;       // how far the sheet rises off the page while it is being crumpled, in CSS pixels
const SHADOW = 0.36;
const FINE = 2;        // pixels of the print per CSS pixel, on every screen: moving text has to be resampled, and that takes spare detail
const LARGEST = 4096;  // pixels along one side of the print, which every graphics card can take
const NOWHERE = 1e9;
const FAINT = 100;     // the hardest knock against another ball that nobody hears
const EAGER = 0.15;    // share of the first tug that a ball is ahead of its opening soon after it has touched the page: so it is seen to give way while it still skids
const ONWARD = { page: 0, roll: Math.PI }; // two ways to open a ball move all of it, along their `angle` or first against it. It goes on in the direction in which it came
const LEVEL = [0.18, 0.019]; // seconds in which a sheet that opens turns level, and how many fewer for each radian that it has to: any later and its corners would stand out
const DRAG = 1300;     // where its place has moved meanwhile the open sheet slides over, and takes a share of its opening for that: the way in so many pixels
const FINISHED = 0.12; // seconds before it is let out of the hand from which on it looks like a ball, and nobody may fly through it
const SOON = 0.05;     // and it hangs there for about so many more

let turn = 0; // counts sheets, so that neighbours do their sums in different frames

const latest = { flights: [], opening: '' }; // how the last balls flew and opened, so that the next one does it another way

const live = new WeakMap(); // element -> its ball, for as long as the element is not flat

const traffic = new Traffic(); // whatever is in the air, wherever it comes from and wherever it goes
const LOOKS = { held: 'crumpling', waiting: 'landed', lifting: 'landed' }; // what the page is told while it waits for a free way: nothing has changed yet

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
  #phase = 'loading'; #time = 0; #shift = (turn++ % 2) / 2 + 0.25; #start; #rim = NOWHERE; #opening; #resolve; #lift;
  #body; #next; #target; #scene; // what the others in the air know of it: on its last flight, and on the one it waits for; where that goes
  #bounced = 0; #hiss = 0;     // how many hits are behind it, and up to when it can be heard in the air
  #pull; #late = 0; #away = [0, 0]; // what takes it out of the bin and how long that takes, and how far the bin has moved meanwhile
  #rest; #off = [0, 0]; #askew = 0; // where on the page it comes to rest, how far that is from its place if that has moved, and how far it is turned by then

  constructor(element, options) {
    this.element = element;
    this.#options = options;
    /** Resolves when the ball leaves the page: the moment to close the gap it left. */
    this.lifted = new Promise(resolve => { this.#lift = resolve; });
    /** Resolves when the ball has landed, or after undo() when the element is flat again. */
    this.finished = this.#begin();
  }

  /** loading, crumpling, flying, landed, returning, unfolding or flat; faded where motion is unwelcome or impossible. */
  get state() { return LOOKS[this.#phase] ?? this.#phase; }

  /** As planned, with everything it is going to hit. That may change while it is in the air. */
  get #flight() { return this.#body?.flight; }

  /** Width of the ball where it landed, loose corners included, in CSS pixels. */
  get diameter() { return this.#sheet ? this.#sheet.span * 2 * (this.#flight?.size ?? 1) : 0; }

  /** Speed at which the ball arrived, in CSS pixels per second, for handing it over to physics of your own. */
  get velocity() { return { x: 0, y: 0, ...this.#flight?.velocity }; }
  /** How fast it still turned by then, clockwise in radians per second. In the air it may turn about any axis: this is what is left when it goes on in the plane of the screen. */
  get spin() { return (this.#flight?.spin ?? 0) * (this.#axis?.[2] < 0 ? -1 : 1); }

  /** Where its flight ends, in the window. In the opening of a bin that may be anywhere, for on the way it may be hit by another ball. Undefined before that. */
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
    this.#join();
    this.#enter('crumpling');
    this.#voice?.start(this.#start[0]);
    return this.#perform();
  }

  /** When, from 0 to 1, something that takes `length` seconds gets its next shape. It may soon be so many seconds `ahead`. */
  #moments(length, ahead = 0) {
    return Array.from({ length: Math.floor(length / STEP + 1 + this.#shift) }, (_, i) => { const now = (i + 1 - this.#shift) * STEP; return Math.min((now + ahead * (1 - Math.exp(-1.5 * now / (ahead || 1)))) / (length + ahead), 1); });
  }

  #perform() {
    return new Promise(resolve => { this.#resolve = resolve; play(this); });
  }

  /** The middle of its place on the page. Where that was last, if the page has taken it away. */
  #home() {
    const box = this.element.getBoundingClientRect();
    return box.width || box.height ? [box.left + box.width / 2, box.top + box.height / 2] : this.#start ?? [0, 0];
  }

  /** How high above the page it hangs in the hand. */
  get #height() { return Math.min(LIFT, this.#sheet.reach * 0.5); }

  /** From here on the others can know of it. Paper weighs what its area says. */
  #join() {
    const { width, height } = this.#sheet;
    this.#next = { radius: this.#round, mass: width * height, sense: this.#axis[2] < 0 ? -1 : 1, fixed: this.#options.seed !== undefined };
  }

  /** Tells them where it hangs, once it is a ball in so many seconds. */
  #hang(left) {
    const [x, y] = this.#start, now = clock();
    traffic.still(this.#next, seen({ x, y, z: this.#height }, [innerWidth, innerHeight]), now + left - FINISHED, now + left + SOON);
  }

  /** What plan() has to know: from the page to the target, or off the bottom of the window, or the way back from there. */
  #aim(back = false) {
    const [x, y] = this.#start = this.#home(), [u = 0, v = 0] = (back && this.#pull?.ahead()) || [], [x0, y0] = [x - u, y - v], lift = back ? 0 : this.#height, radius = this.#sheet.span, width = document.documentElement.clientWidth || innerWidth;
    const { to, flight, pace, seed } = this.#options, target = this.#target, rand = seed === undefined ? this.#rand : random(seed + (back ? 3 : 2)); // with a seed the same thing has to happen every time, however often it has to ask
    let x1, y1, mouth = null, size = 0.9;
    this.#rim = NOWHERE;
    if (target) {
      x1 = target.x;
      y1 = target.y;
      mouth = target.mouth ?? null;
      size = Math.min(1, target.diameter / (radius * 2));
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
    const rest = back ? this.#flight.where(this.#flight.time).angle : undefined;
    return { from: [x0, y0], to: [x1, y1], radius, size, window: [width, innerHeight], rand, style: back ? undefined : flight, pace: pace > 0 ? pace : 1, avoid: seed === undefined ? latest.flights : undefined, drop: !to, back, rest, lift, mouth };
  }

  /** From now on it looks for a free way, once in every frame, and stays where it is until it has found one. */
  #wait(phase) {
    const { to } = this.#options;
    this.#enter(phase);
    /** Since when it has been waiting. */
    this.waits = clock();
    this.#target = typeof to === 'function' ? to(this) : null;
    this.#scene = this.#aim(phase === 'waiting');
  }

  /** Called once per frame while it waits: it has this many milliseconds to find a throw that gets it there, whomever it meets on the way. */
  ask(milliseconds) {
    const back = this.#phase === 'waiting', late = back && this.#pull ? this.#pull.time() : 0;
    this.#scene = this.#aim(back);
    if (!traffic.admit(this.#next, this.#scene, clock() + late, milliseconds)) return;
    this.waits = undefined;
    this.#body = this.#next;
    this.#bounced = this.#hiss = 0;
    latest.flights = [...latest.flights, this.#flight.style].slice(-3);
    if (back) {
      const { lands, where } = this.#flight, [a, b] = [lands, lands + 1e-3].map(where), { name, time, ahead } = this.#opening;
      if (name in ONWARD) this.#opening.angle = Math.atan2(b.y - a.y, b.x - a.x) + ONWARD[name] + (this.#rand() - 0.5) * 0.8;
      this.#late = late;
      this.#sheet.begin({ steps: this.#moments(time, ahead), plan: this.#opening, wait: (late + lands) * 1000, rate: this.#voice && rate() }, () => breathe(() => false)); // that has the time of the flight
      this.#voice?.expect(this.#sheet.noise);
      this.#enter('lifting');
      this.#leave();
    } else {
      this.#enter('flying');
      this.#time = clock() - this.#body.start; // a promised moment may lie between two frames
      this.#whistle();
      this.#lift(this);
    }
  }

  /** On its way out of the bin. In the very frame in which it is out it flies, and the bin has seen the last of it. */
  #leave() {
    const left = Math.max(this.#body.start - clock(), 0), { where } = this.#flight, [a, b] = [0, 1e-3].map(where), out = left < 1e-6; // sums on a clock are never quite even
    this.#pull?.move(out ? 1 : Math.max(1 - left / this.#late, 0), { x: (b.x - a.x) / 1e-3, y: (b.y - a.y) / 1e-3, spin: (b.angle - a.angle) / 1e-3 * this.#axis[2] });
    if (!out) return;
    const [x1, y1] = this.#scene.to, { x, y } = this.#pull ? this.#options.to(this) : { x: x1, y: y1 };
    this.#away = [x - x1, y - y1];
    this.#pull = null;
    this.#enter('returning');
    this.#time = clock() - this.#body.start;
    this.#whistle();
  }

  /** How far it reaches on average, in CSS pixels at size 1. Single corners stand out farther, and give way. */
  get #round() { return this.#sheet.ball * 0.72; }

  /** Which way and how far its middle has gone on by now, after everything it has hit. The side that touches stays where it is. */
  #sunk(now) {
    let x = 0, y = 0;
    for (const { time, nx, ny, hard } of this.#flight?.bounces ?? []) { const far = sunk(hard * 1.3, now - time); x -= nx * far; y -= ny * far; }
    return [x, y];
  }

  /** What that does to its picture, where it looks this large: it is pressed together, and springs back. */
  #press(pose, size, now) {
    const [x, y] = this.#sunk(now), far = Math.hypot(x, y);
    if (!far) return;
    const less = flat(far, this.#round * size), on = less * this.#round * pose.size, nx = x / far, ny = y / far, wide = 1 + BULGE * less, m = less + BULGE * less;
    pose.center[0] += nx * on;
    pose.center[1] += ny * on;
    pose.pressed = [wide - m * nx * nx, -m * nx * ny, 0, -m * nx * ny, wide - m * ny * ny, 0, 0, 0, wide];
  }

  /** The same on landing, and how fast that changes: [x, y, u, v], where sink() goes on from. Often it has been hit just before. */
  get sunk() { const { time } = this.#flight ?? {}, now = this.#sunk(time), was = this.#sunk(time - 1e-4); return [...now, ...now.map((n, i) => (n - was[i]) / 1e-4)]; }

  /** Everything it has hit since the last frame. */
  #hits() {
    const { bounces, where, time: long, scene } = this.#flight;
    for (let hit; (hit = bounces[this.#bounced]) && this.#time >= hit.time; this.#bounced++) {
      const { time, on, nx, ny, hard } = hit, { x, y, size } = where(time), other = on === 'ball';
      if (on === 'rim' && scene.mouth.struck) scene.mouth.struck(this, { x, y, nx, ny, hard, radius: this.#sheet.span * size });
      else if (!other || hard > FAINT) this.knock(hard / 3600, x, null, !other);
      if (other && hard > FAINT) { this.#voice?.stop(); this.#hiss = 0; } // it goes another way now
    }
    if (this.#time >= this.#hiss && this.#time < long) this.#whistle();
  }

  /** The noise of hitting something, for the bin: how fast from 0 to 1, where on the page, its wires if it was those. */
  knock(speed, x, wires, floor) { this.#voice?.hit(speed, x, wires, floor); }

  /** Called once per frame. False means there is nothing left to draw. */
  advance(seconds) {
    const phase = this.#phase, crumpling = phase === 'crumpling';
    this.#time += seconds;
    if (crumpling || phase === 'unfolding') {
      const length = crumpling ? CRUMPLE * this.#haste : this.#opening.time;
      hide(this.element);
      this.#start = this.#home(); // the page may scroll meanwhile
      const at = this.#time / STEP + this.#shift;
      this.#time -= (at - this.#sheet.show(at)) * STEP; // it waits for a shape that is not there yet
      if (!crumpling && this.#time > length * 0.9) wake(this.element);
      if (crumpling) this.#hang(Math.max(length + STEP - this.#time, 0));
      if (this.#time >= length + STEP) { // what is on the screen lags one step behind
        if (!crumpling) return this.#since < this.#flight.time + this.#opening.time * 0.6 || this.#end('flat'); // where it flies very slowly it may still skid, or slide
        this.#sheet.finish();
        this.#wait('held');
      }
    } else if (phase === 'held') {
      hide(this.element);
      this.#start = this.#home();
      this.#hang(0);
    } else if (phase === 'waiting') {
      if (!this.element.offsetWidth) return this.#end('flat'); // its place has gone from the page
    } else if (phase === 'lifting') {
      this.#leave();
    } else {
      this.#time = this.#since;
      this.#hits();
      const { time, lands, velocity, where } = this.#flight;
      if (this.#time < (phase === 'flying' ? time : lands)) return true;
      if (phase === 'flying') {
        if (this.#options.to && !this.#options.soft) this.knock(Math.hypot(velocity.x, velocity.y) / 3600, where(time).x, null, true);
        return this.#end('landed');
      }
      this.#land();
    }
    return true;
  }

  /** How long ago it began to fly. */
  get #since() { return clock() - this.#body.start; }

  /** It touches the page, a little before its place, and begins to open. Meanwhile it skids on, as its flight says, and comes to rest there. */
  #land() {
    const { time, lands, where } = this.#flight, late = this.#time - lands, end = this.#rest = placed(where(time), this.#scene.window), [x, y] = this.#start = this.#home(); // the page may have scrolled, or a list made room
    this.#off = [end.x + this.#away[0] - x, end.y + this.#away[1] - y];
    end.angle = where(time).angle;
    const turned = this.#twist + end.angle;
    this.#askew = turned - Math.round(turned / TAU) * TAU; // the short way round
    this.#voice?.start(x);
    this.#enter('unfolding');
    this.#time = late;
  }

  /** Jumps to the end when the tab or the graphics card goes away in the middle. */
  abort() {
    const phase = this.#phase, there = phase === 'crumpling' || phase === 'held' || phase === 'flying';
    hide(this.element);
    this.#voice?.stop();
    if (phase === 'crumpling') { this.#sheet.finish(); this.#wait('held'); }
    else this.#sheet.stop();
    this.#body ??= { flight: plan(this.#scene) }; // nobody sees it, so nobody is in its way
    this.#end(there ? 'landed' : 'flat');
    this.#lift(this);
  }

  /** The noise it makes in the air from here on, up to the next knock. */
  #whistle() {
    const { where, time, bounces } = this.#flight, end = this.#hiss = bounces.find(hit => hit.time > this.#time && hit.on === 'ball' && hit.hard > FAINT)?.time ?? time;
    const from = where(this.#time), to = where(end), left = end - this.#time;
    if (left > 0.02) this.#voice?.fly(from.x, to.x, left, (to.angle - from.angle) / left);
  }

  #enter(phase) { this.#phase = phase; this.#time = 0; }

  #end(phase) {
    this.#phase = phase;
    this.waits = undefined;
    traffic.leave(this.#next, clock()); // one that waits may have been promised its way already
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
    const pose = { sheet: this.#sheet, gpu: this.#gpu, back: this.#back, size: 1, rim: NOWHERE, crumpled: 1, relief: 1, blend: 1, shadow: SHADOW }, phase = this.#phase, unfolding = phase === 'unfolding';
    let angle;
    if (unfolding || phase === 'held' || phase === 'crumpling') {
      const t = phase === 'held' ? 1 : unfolding ? 1 - this.#time / this.#opening.time : this.#time / (CRUMPLE * this.#haste), [x, y] = this.#start;
      if (unfolding) {
        // It skids over the page, and turns level while it opens. If its place has moved it slides over to that once it has come to rest: nothing leads a ball there.
        const since = this.#since, { where, time } = this.#flight, now = where(since), at = placed(now, this.#scene.window), long = this.#opening.time, off = 1 - smooth((since - time) / long / clamp(Math.hypot(...this.#off) / DRAG, 0.15, 0.6));
        pose.center = [x + at.x - this.#rest.x + this.#off[0] * off, y + at.y - this.#rest.y + this.#off[1] * off, at.z];
        pose.size = at.size;
        angle = now.angle - this.#rest.angle + this.#askew * (1 - smooth(this.#time / Math.min(this.#opening.level * long, LEVEL[0] - LEVEL[1] * Math.abs(this.#askew))));
        this.#press(pose, now.size, since);
      } else {
        pose.center = [x, y, this.#height * smooth(t / 0.5)];
        angle = this.#twist * smooth((t - 0.3) / 0.7);
      }
      pose.blend = this.#sheet.blend;
      const { before, now, reach, ball } = this.#sheet, radius = before.radius + (now.radius - before.radius) * pose.blend;
      pose.crumpled = smooth((reach - radius) / (reach - ball)) * (unfolding ? smooth(t / 0.45) : 1);
      pose.relief = smooth(t / (unfolding ? 0.42 : 0.16));
      pose.shadow = SHADOW * (1 - Math.max(1 - t / 0.12, 0) ** 2); // up to the very last frame: ending softly, it stood still for a few
    } else {
      if (phase === 'lifting' || phase === 'waiting' && this.#pull) return null; // it is still to be seen in the bin
      const { where, falling, time } = this.#flight, flies = phase === 'flying' || phase === 'returning', since = flies ? clamp(this.#time, 0, time) : time;
      const { to: [x, y], size, rest, window } = this.#scene, now = phase === 'waiting' ? { x, y, z: 0, size, angle: rest, share: 1 } : where(since), place = placed(now, window);
      pose.center = [place.x + this.#away[0], place.y + this.#away[1], place.z];
      pose.size = place.size;
      angle = this.#twist + now.angle;
      if (this.#rim < NOWHERE && (phase === 'waiting' || falling(phase === 'returning' ? time - since : since))) pose.rim = this.#rim;
      pose.shadow = SHADOW * (1 - smooth((now.share - 0.35) / 0.45));
      if (flies) this.#press(pose, now.size, this.#time);
    }
    pose.turn = times(turnAbout(this.#axis, angle), this.#slant);
    if (pose.pressed) pose.turn = times(pose.pressed, pose.turn);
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
   * `pull` is for a bin that still shows the ball and takes it out: time() says how many seconds that needs, and
   * move(share, { x, y, spin }) is called with how much of it has passed, and how the ball flies on: its speed in pixels
   * per second, and how fast it turns in the plane of the screen. With a share of 1 it flies already. ahead() is how far
   * past its final place in a list the element is, if that glides.
   */
  async undo(element = this.element, { opening: name, pull } = {}) {
    if (element !== this.element) {
      hide(element); // until the paper arrives
      live.delete(this.element);
      live.set(element, this);
    }
    await this.finished;
    this.element = element;
    if (this.#phase === 'faded') { pull?.move(1); return (this.finished = this.#fade(1)); }
    if (this.#phase !== 'landed') return this.finished; // it is on its way already
    if (!ready() || !this.element.offsetWidth) {
      this.#phase = 'flat';
      this.#restore();
      return this;
    }
    this.#gpu = load(this.#sheet, this.#print);
    this.#slant = slant(this.element);
    const way = opening({ rand: this.#rand, name, avoid: this.#options.seed === undefined ? latest.opening : undefined }), ahead = EAGER * way.tugs[0][1] * way.time;
    this.#opening = { ...way, ahead, time: way.time - ahead };
    latest.opening = way.name;
    this.#pull = pull;
    this.#join();
    this.#wait('waiting');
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
 *   Where to throw it. It drops in behind the top edge of an element, or stops exactly at the point a function returns,
 *   which is asked once per throw. Without a target it falls off the bottom of the window.
 * @param {boolean} [options.sound]
 * @param {number} [options.seed] The same seed always gives the same creases, and the same flight from the same place: the
 *   others keep out of its way.
 * @param {string} [options.flight] How to throw it, see STYLES in flight.js. Chance decides otherwise, and also if there is no
 *   room for it, or no free way within a tenth of a second.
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
  const crowd = new Traffic(), rand = random(1), between = range(rand);
  for (let i = 0; i < 60; i++) { // and so is finding a way through many others
    if (i % 3 === 0) await idle();
    crowd.admit({ radius: 40, mass: 1, sense: 1, fixed: false }, { from: [between(100, 1100), between(100, 500)], to: [1200, 700], radius: 50, size: 0.8, window: [1300, 800], rand, back: i % 2 > 0, mouth: { left: 1130, right: 1270, y: 710 } }, i / 60, 0.8);
  }
  print.width = print.height = 8;
  print.getContext('2d').fillRect(0, 0, 8, 8);
  if (!ready()) return;
  const gpu = load(sheet, print);
  rehearse({ sheet, gpu, back: [1, 1, 1], turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], crumpled: 1, relief: 1, blend: 1 });
  gpu.free();
}
