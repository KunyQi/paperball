// How a ball gets from the hand to the bin. There are many ways to throw a piece of paper, and each has a style of its own
// here, with a route that differs from throw to throw. What they share is the world they fly through: Newton's second law,
// with one gravity for all of them and air that holds them back. A throw is worked out from beginning to end before it
// leaves the hand, and aimed again and again until it drops into the bin. So how long it takes is not chosen, it follows
// from how it is thrown, and a frame costs next to nothing. Whom it meets on the way is for traffic.js to find out.
// On its way back it comes down on the page a little before its place and skids into that, slowed down by the paper it lands on.
// Lengths are CSS pixels, y down, z towards the viewer; times are seconds. All balls fly in one plane, the screen: places
// and sizes on the way are those one sees. How high a ball is above the page is only for its shadow and its light.

import { TAU, clamp, range, smooth } from './maths.js';

export const GRAVITY = 4600; // as on earth, if the bin of 168 pixels is 36 cm wide
export const HARDEST = 6500; // on leaving the hand: anything faster is gone before the eye has caught it
export const TWIRL = 40;     // radians per second, and nothing turns faster
export const SOLID = 2.5;    // a ball turns as easily as something solid: 1 / 0.4
export const BRAKE = [3, 12]; // times its weight: how the page may slow down what comes down on it
export const SKID = 160;     // pixels at most until it lies still
export const SWERVE = 0.15;  // and so far to one side, as a share of that: then friction never works more than 25 degrees beside its way
const RUB = 12;              // the more an edge holds back what flies along it, the more that spins: this much of a change of speed per pixel of the radius, at most
const EYE = 1500;      // distance of the viewer from the page, the same as in stage.js
const STEPS = [1 / 240, 1 / 30]; // seconds at a time in which a flight is worked out: a loose ball that is thrown hard needs the short ones
const LONGEST = 3;     // seconds
const TAKES = 0.25;    // share of its speed that the air may take in one step
const HEAVY = 5;       // times as fast as it could ever fall, and no arm throws paper faster: the air is like a wall by then
const AIMS = 14;       // attempts to hit the bin with one throw
const TRIES = 8;       // of one style, before another one gets its chance
const ENOUGH = 12;     // that lead to nothing, and one that may ask again does the rest of them later
const LOOKS = 60;      // places along a flight that are checked before it is thrown
const PARTS = 14;      // and that are compared with those of another one
const APART = 0.35, GAP = 0.6; // so much higher or lower than the one before it rises the next one on its way back: this share of the window, but no more than that of the room above it

/** Where something above the page is on the screen, and how large it looks there. The viewer is in front of the middle of the window. */
export function seen({ x, y, z, size = 1 }, [width, height]) {
  const near = EYE / (EYE - z);
  return { x: width / 2 + (x - width / 2) * near, y: height / 2 + (y - height / 2) * near, z, size: size * near };
}
/** And back: the place at this height, and the size there, that look like this on the screen. */
export function placed({ x, y, z, size = 1 }, [width, height]) {
  const far = (EYE - z) / EYE;
  return { x: width / 2 + (x - width / 2) * far, y: height / 2 + (y - height / 2) * far, z, size: size * far };
}

const look = new Float64Array(5), draft = new Float64Array(6 * (LONGEST / STEPS[0] + 2));

/** Anything that is at a place with a speed at any time: tell() writes x, y and the speed along both into `out`. */
class Way {
  x(t) { return this.tell(t, look)[0]; }
  y(t) { return this.tell(t, look)[1]; }
  v(t) { const [, , u, v] = this.tell(t, look); return [u, v]; }
}

/** A way through the air. At every step it is known where the ball is, how fast, and what pulls at it. The curve in between fits all three. */
class Arc extends Way {
  constructor(track, step, time, top, most) { super(); this.track = track; this.step = step; this.time = time; this.top = top; this.most = most; }
  tell(t, out) {
    const { track, step } = this, i = clamp(Math.floor(t / step), 0, track.length / 6 - 2), s = t / step - i, k = 6 * i;
    for (let j = 0; j < 2; j++) {
      const p = track[k + j], u = track[k + j + 2] * step, a = track[k + j + 4] * step * step, far = track[k + j + 6] - p - u - a / 2, more = track[k + j + 8] * step - u - a, pull = track[k + j + 10] * step * step - a;
      const c = 10 * far - 4 * more + pull / 2, d = 7 * more - 15 * far - pull, e = 6 * far - 3 * more + pull / 2;
      out[j] = p + s * (u + s * (a / 2 + s * (c + s * (d + s * e))));
      out[j + 2] = (u + s * (a + s * (3 * c + s * (4 * d + s * 5 * e)))) / step;
    }
    return out;
  }
}

/**
 * Where something goes that is let go at p with the speed v, up to the moment when `over(x, y, time, u, v)` rises through nought.
 * Gravity pulls it, and the air holds it back with the square of its speed: `most` is how fast it would fall in the end,
 * when the two are equal. With `bend(time, speed, u, v)` the air also pushes it aside, always across its way: by that times its speed.
 * Null if it never gets there; `over` may say so itself with NaN.
 */
export function soar([x, y], [vx, vy], most, over, bend) {
  const thick = GRAVITY / most ** 2, step = clamp(TAKES / Math.max(thick * Math.sqrt(vx * vx + vy * vy), GRAVITY / most), ...STEPS), low = Math.max(y, 0) + 4000;
  let i = 0, top = y, before = over(x, y, 0, vx, vy), now = before, ax = 0, ay = 0;
  const pull = (t, u, v) => { const fast = Math.sqrt(u * u + v * v), held = thick * fast, k = bend ? bend(t, fast, u, v) : 0; ax = -held * u - k * v; ay = GRAVITY - held * v + k * u; };
  const note = k => { draft[k] = x; draft[k + 1] = y; draft[k + 2] = vx; draft[k + 3] = vy; draft[k + 4] = ax; draft[k + 5] = ay; };
  pull(0, vx, vy);
  note(0);
  for (;; before = now) {
    if (i * step > LONGEST || y > low || Number.isNaN(now)) return null;
    // While the air takes much of its speed at once, a step is made in several parts.
    const parts = Math.ceil(thick * Math.sqrt(vx * vx + vy * vy) * step / TAKES * 4) || 1, h = step / parts;
    for (let j = 0, t = i * step; j < parts; j++, t += h) {
      const a = ax, b = ay; pull(t + h / 2, vx + a * h / 2, vy + b * h / 2);
      const c = ax, d = ay; pull(t + h / 2, vx + c * h / 2, vy + d * h / 2);
      const e = ax, f = ay; pull(t + h, vx + e * h, vy + f * h);
      x += h * (vx + h * (a + c + e) / 6); y += h * (vy + h * (b + d + f) / 6);
      vx += h * (a + 2 * (c + e) + ax) / 6; vy += h * (b + 2 * (d + f) + ay) / 6;
      pull(t + h, vx, vy);
    }
    note(6 * ++i);
    if (y < top) top = y;
    now = over(x, y, i * step, vx, vy);
    if (before < 0 && now >= 0) break;
  }
  const arc = new Arc(draft.slice(0, 6 * i + 6), step, i * step, top, most);
  for (let k = 0, a = arc.time - step, b = arc.time; k < 6 && now - before > 1e-9; k++) { // the very moment, for a thousandth of a second is a few pixels
    arc.time = b - now * (b - a) / (now - before);
    const miss = (arc.tell(arc.time, look), over(look[0], look[1], arc.time, look[2], look[3]));
    if (Math.abs(miss) < 1e-6) break;
    if (miss < 0) { a = arc.time; before = miss; } else { b = arc.time; now = miss; }
  }
  return arc;
}

/** Tries one speed after another until `shoot` misses by next to nothing. `give` is how much farther a faster one gets. */
function aim(shoot, speed, give) {
  for (let i = 0, last = null; i < AIMS && Math.abs(speed) < HARDEST; i++) {
    const shot = shoot(speed);
    if (!shot || !Number.isFinite(shot.miss)) return null;
    if (Math.abs(shot.miss) < 0.01 && !shot.rough && !shot.again) return { ...shot, speed };
    const found = last && (last.miss - shot.miss) / (speed - last.speed);
    if (found > 0.01 && found < 4) give = found;
    last = shot.rough ? null : { speed, miss: shot.miss };
    speed += shot.miss / give;
  }
  return null;
}

/** How fast something has to go up to get this high, against gravity and air. */
const launch = (height, most) => (height > 0 ? most * Math.sqrt(Math.exp(2 * GRAVITY * height / most ** 2) - 1) : 0);
/** And from how high it has to fall to be so fast in the end. More than anything if the air does not let it. */
const drops = (speed, most) => (speed < most ? -Math.log(1 - (speed / most) ** 2) * most ** 2 / 2 / GRAVITY : Infinity);
/** A first guess at the speed that takes it `far` in this time, and how much farther a little more would take it. */
function across(far, time, most) {
  const thick = GRAVITY / most ** 2, speed = Math.sign(far) * (Math.exp(Math.min(thick * Math.abs(far), 6)) - 1) / (thick * time);
  return [speed, time / (1 + thick * Math.abs(speed) * time)];
}
/** About how long it takes to come down through `drop` below the start. */
const lasts = (vy, drop) => (Math.sqrt(Math.max(vy * vy + 2 * GRAVITY * drop, 0)) - vy) / GRAVITY;

/** From p to q, over a highest point or with a given speed up or down at the start. With `rise` it gets there while it still goes up. `tune` may adapt `bend` to each attempt, and says how far off that was. */
function fall(p, q, most, { apex, start, bend, rise, tune }) {
  if (Number.isNaN(apex)) return null;
  const high = p[1] - apex;
  let vy = start ?? -launch(high, most);
  if (vy < -HARDEST) return null;
  return aim(vx => {
    const path = soar(p, [vx, vy], most, (x, y) => (rise ? q[1] - y : y - q[1]), bend);
    if (!path) return null;
    const short = start === undefined && high > 1 ? high / Math.max(p[1] - path.top, 1) : 1, low = Math.abs(short - 1) > 0.1; // air and spin act on both directions at once
    if (low) vy *= Math.sqrt(clamp(short, 0.5, 2));
    const off = tune?.(path) ?? 0;
    return { path, miss: q[0] - path.x(path.time), rough: low || off > 0.1, again: off > 4e-3 };
  }, ...across(q[0] - p[0], lasts(vy, q[1] - p[1]), most))?.path;
}

/** Straight from p to q with so much speed, so that it only has to be aimed a little higher or lower. */
function dart(p, q, most, speed, bend) {
  const dx = q[0] - p[0], dy = q[1] - p[1], way = Math.sign(dx), far = Math.hypot(dx, dy), vx = dx / far * speed, slow = GRAVITY / most ** 2 * far;
  if (dy > Math.abs(dx)) return fall(p, q, most, { start: dy / far * speed, bend });
  const time = far / speed * (Math.exp(slow) - 1) / slow;
  return aim(vy => { const path = soar(p, [vx, vy], most, x => (x - q[0]) * way, bend); return path && { path, miss: q[1] - path.y(path.time) }; }, dy / far * speed - GRAVITY * time / 3, time / (1 + slow))?.path;
}

/** What is held on its way, by a hand (which also keeps it from turning, unless it `twists` it) or by the rim. Its place is known, and its speed follows from that. */
class Hold extends Way {
  constructor(time, most, x, y, by, twists) { super(); this.time = time; this.most = most; this.place = [x, y]; this.held = by; this.twists = twists; }
  tell(t, out) {
    const a = Math.max(t - 1e-4, 0), b = Math.min(t + 1e-4, this.time);
    this.place.forEach((at, j) => { out[j] = at(t); out[j + 2] = (at(b) - at(a)) / (b - a); });
    return out;
  }
}
/** What becomes of the speed along an edge that is hit: a share of it, and not much less than a ball of this radius can take up by turning. */
const rubbed = (along, grip, r) => along * Math.max(grip, 1 - RUB * r / (Math.abs(along) || 1));
/** What a hand does: a path that leaves p at one speed and gets to q at another. */
function carry(p, from, q, to, time, most) {
  const along = i => t => { const s = t / time, r = 1 - s; return r * r * (r + 3 * s) * p[i] + r * r * s * time * from[i] + s * s * (3 * r + s) * q[i] - r * s * s * time * to[i]; };
  return new Hold(time, most, along(0), along(1), 'hand');
}

/**
 * The last leg of every way home: the page has it. It goes on as fast as it came and the same way, but is slowed down evenly
 * until it lies in its place. Paper is uneven, so on the way it swerves a little if that is not quite straight ahead.
 */
class Skid extends Way {
  constructor(path, from, goal) {
    super();
    const [x, y] = this.goal = goal, [px, py, u, v] = path.tell(from, look), fast = Math.hypot(u, v) || 1;
    this.from = from; this.most = path.most; this.held = 'page';
    this.place = [px, py]; this.course = [u / fast, v / fast];
    this.far = ((x - px) * u + (y - py) * v) / fast; this.aside = ((y - py) * u - (x - px) * v) / fast;
    this.time = 2 * this.far / fast; this.brake = fast * fast / 2 / this.far;
  }
  /** By how much it would have to swerve too far, to one side or the other. */
  get miss() { return Math.sign(this.aside) * Math.max(Math.abs(this.aside) - SWERVE * this.far, 0); }
  /** Whether friction can do that. */
  get fair() { return this.far > 0 && this.far < SKID * 1.001 && this.brake > BRAKE[0] * GRAVITY && this.brake < BRAKE[1] * GRAVITY && !this.miss; }
  tell(t, out) {
    const { place: [x, y], course: [c, s], far, aside, time } = this, on = clamp(t / time, 0, 1), fast = 2 * far / time * (1 - on), turn = 6 * aside / time * on * (1 - on), along = far * on * (2 - on), across = aside * on * on * (3 - 2 * on);
    out[0] = x + c * along - s * across; out[1] = y + s * along + c * across; out[2] = c * fast - s * turn; out[3] = s * fast + c * turn;
    return out;
  }
}
/** Where a way home touches the page, not before `first`: from there it has just as far to go as it takes to stop it, if it brakes with so many times its weight. */
export function touchdown(path, goal, brake, first = 0) {
  const [x, y] = goal;
  let t = path.time;
  for (let i = 0; i < 8; i++) {
    const [px, py, u, v] = path.tell(t, look), fast = Math.hypot(u, v) || 1, late = Math.min(fast * fast / 2 / brake / GRAVITY, SKID) - ((x - px) * u + (y - py) * v) / fast;
    if (Math.abs(late) < 0.05) break;
    t = clamp(t - late / fast, first, path.time);
  }
  return new Skid(path, t, goal);
}
/** Ends a way through the air on the page, where that can stop it: as gently as asked for, or harder. Null if it cannot. */
function land(parts, { to }, brake) {
  const air = parts.at(-1);
  if (air.held) return parts;
  for (;; brake = Math.min(brake * 1.4, BRAKE[1] * 0.99)) {
    const skid = touchdown(air, to, brake);
    if (skid.fair && skid.from > 0.02) { air.time = skid.from; return [...parts, skid]; }
    if (brake > BRAKE[1] * 0.98) return null;
  }
}

/** The push of the air across the way of something that spins: more with its spin and its speed, but always less than its weight. */
const lift = (turn, fast) => { const much = (turn * fast / GRAVITY) ** 2; return turn / Math.sqrt(Math.sqrt(1 + much * much)); };
/** And that of something loose, which has one side that sticks out: it is pushed to where that side is just now, across its way, so to and fro as it turns. */
const sway = (force, side, most) => (spin, turned, fast, u, v) => force * Math.min(fast / most ** 2, 1 / (fast || 1)) * (Math.sin(side + turned) * u - Math.cos(side + turned) * v) / (fast || 1);

/**
 * Every style gets the same description of the scene and gives the parts of one flight, or nothing where there is no room for
 * it. p is the place on the page and q the one in the bin, and `fly` finds the way from one to the other, there or back.
 * `air()` is how fast an ordinary ball of paper falls in the end, `loose()` one which hardly holds together. `spin` is
 * about how far the ball turns, in radians, or `rate` how fast at first; `near` is how much larger it looks on its way, closer
 * to the viewer. Where it hits something it is as large as it looks there, so `sized` makes such ways: `hits` says what is hit
 * between one part and the next, and straight away from it.
 */
const WAYS = {
  /** An ordinary throw. */
  toss({ air, peak, fly, between }) {
    return { parts: [fly(air(), { apex: peak(40, 230) })], spin: between(2, 9), near: between(0, 0.15) };
  },

  /** As high as the window lets it, and on its way back a little higher: for a moment it is gone. */
  lob({ back, air, top, sky, brim, other, fly, between }) {
    if (top - sky < 120 || (back && !other(top - brim / 2))) return null;
    return { parts: [fly(air(), { apex: back ? brim * between(0, 1) : Math.max(top - between(260, 760), sky - between(0, 40)) })], spin: between(1, 7), near: between(0.1, 0.4) };
  },

  /** Hard and flat. The air takes its speed away, and it dips. Out of the bin it goes straight up to its place, or low over the desk. */
  drive({ p, q, ball, top, back, air, loose, fly, between }) {
    const low = p[1] > q[1] - ball - 60;
    if (low && !back) return null;
    const most = back && !low ? air() : loose(1500, 2600), far = GRAVITY / most ** 2 * Math.abs(p[0] - q[0]); // what it has to go across costs it height as well
    const how = !back ? { apex: p[1] - between(2, 24) } : low ? { apex: top - between(2, 30) } : { start: -launch(q[1] - p[1], most) * (1 + far * between(0.2, 0.4)) * between(1.01, 1.15), rise: true };
    return { parts: [fly(most, how)], spin: between(3, 9), near: between(-0.1, 0.05) };
  },

  /** What loosely crumpled paper really does when it is thrown with force: the air stops it, and it drops out of the sky. */
  stall({ loose, peak, fly, between }) {
    return { parts: [fly(loose(850, 1300), { apex: peak(50, 280, 0.8) })], spin: between(4, 12), near: between(0, 0.2), tire: 1.5 };
  },

  /** With so much spin that the air turns it off its way: it dives, beyond its goal and back, or it floats and comes down late. */
  curve({ from, to, air, peak, back, ahead, fly, between, rand }) {
    const over = rand() < 0.55, up = back && to[1] < from[1], turn = (over ? 1 : -1) * ahead * (over ? between(1.2, 2.8) : between(0.8, 1.6)) * (up ? 1.8 : 1), apex = up && over ? peak(60, 330, 1, 0.4) : peak(60, 330, 0.8);
    return { parts: [fly(air(), { apex, bend: (t, fast) => lift(turn, fast) })], spin: between(8, 16), near: over ? between(-0.25, 0) : between(0.2, 0.6), turn };
  },

  /** The arm goes back first, and then over. */
  windup({ p, q, air, side, top, width, between }) {
    const room = side > 0 ? p[0] : width - p[0];
    if (room < 90) return null;
    const spot = [p[0] - side * Math.min(between(20, 120), room * 0.4), p[1] + between(-110, 50)];
    const thrown = fall(spot, q, air(), { apex: Math.min(top, spot[1]) - between(30, 260) }), out = thrown?.v(0);
    return out && { parts: [carry(p, [-side * between(0, 500), between(-200, 500)], spot, out, Math.min(between(0.26, 0.42), room * 2.5 / Math.hypot(...out)), thrown.most), thrown], spin: between(3, 10), near: between(0, 0.3) };
  },

  /** Out of the wrist: drawn back by a finger's breadth, snapped, and off it goes, fast and straight at the bin, with so much spin that the air carries it until it has lost its speed. */
  flick({ p, q, top, ahead, sense, between, loose }) {
    const deep = q[1] - p[1], straight = deep > 120, most = straight ? between(0.8, 1.2) * Math.sqrt(GRAVITY * Math.hypot(q[0] - p[0], deep)) + 300 : loose(1200, 2000);
    const turn = -ahead * between(1.8, 3.2), rise = between(2, 40), speed = between(2100, 3900) * clamp(Math.hypot(q[0] - p[0], deep) / 900, 0.5, 1), far = between(15, 35), on = far * between(0.35, 0.65), bend = (t, fast) => lift(turn, fast);
    const go = spot => { const out = (straight ? dart(spot, q, most, speed, bend) : fall(spot, q, most, { apex: Math.min(top, spot[1]) - rise, bend })), v = out?.v(0), fast = v && Math.hypot(...v); return fast > 1400 && { out, fast, way: v.map(n => n / fast) }; };
    const first = go(p), spot = first && p.map((n, i) => n + first.way[i] * on), thrown = spot && go(spot);
    if (!thrown) return null;
    const { out, fast, way } = thrown, time = between(0.08, 0.13), snap = 2 * far / fast, begin = spot.map((n, i) => n - way[i] * far);
    const back = new Hold(time, most, ...p.map((n, i) => t => n + (begin[i] - n) * smooth(t / time)), 'hand'), forth = new Hold(snap, most, ...begin.map((n, i) => t => n + way[i] * far * (t / snap) ** 2), 'hand', true);
    return { parts: [back, forth, out], rate: Math.sign(turn) * sense * between(22, 36), near: between(0, 0.2), turn };
  },

  /** So loose that it has a side that sticks out, by which the air pushes it to and fro as it turns. */
  flutter({ loose, peak, fly, between, rand, back, rest = 0, sense }) {
    const most = loose(900, 1400), law = sway(between(back ? 0.6 : 0.4, 0.9) * GRAVITY, rand() * TAU, most), begin = back ? rest : 0;
    let rate = (rand() < 0.5 ? -1 : 1) * between(4.5, back ? 9 : 13), turns;
    // On its way back it has to be upright by the time it gets there, so how fast it turns depends on how long that takes, and the other way round.
    const tune = ({ time }) => { turns ??= Math.round((begin + rate * time) / TAU); const was = rate; rate = (turns * TAU - begin) / time; return Math.abs(rate - was) * time; };
    const path = fly(most, { apex: peak(90, 460, 0.8), bend: (t, fast, u, v) => law(0, sense * (begin + rate * t), fast, u, v), tune: back ? tune : undefined });
    return { parts: [path], rate, near: between(0, 0.3), law };
  },

  /** Off the side of the window, and down into the bin. Out of it also off the side that the bin stands next to, which is a detour. */
  bank({ from, to, ball, width, height, back, air, between, sized, rand }) {
    const most = air(), beside = back && rand() < 0.5, one = beside ? between(0.4, 1) : between(0.26, 0.6) * (back ? Math.max(1, Math.abs(from[0] - to[0]) / 1100) : 1), kept = beside ? between(0.3, 0.44) : between(0.2, 0.42), grip = between(0.7, 0.95), hard = between(0.55, 0.9) * HARDEST;
    const right = (beside ? from : to)[0] > width / 2 ? 1 : -1, near = between(-0.1, 0.1);
    const way = sized(near, (guess, r) => {
      const wall = right > 0 ? width - r : r, speed = beside ? across(to[0] - wall, one, most)[0] / kept : across(wall - from[0], one, most)[0], vx = right * Math.min(Math.abs(speed), hard);
      if ((wall - from[0]) * right < (beside ? 30 : 110) || (wall - to[0]) * right < 14) return null;
      return aim(vy => {
        const first = soar(from, [vx, vy], most, x => (x - wall) * right);
        if (!first) return null;
        const spot = [wall, first.y(first.time)], [hx, hy] = first.v(first.time), second = soar(spot, [-hx * kept, rubbed(hy, grip, r)], most, x => (to[0] - x) * right);
        return second && { miss: to[1] - second.y(second.time), parts: [first, second], spin: between(3, 10), near, hits: [{ on: 'wall', nx: -right, ny: 0 }] };
      }, guess ?? -300, one);
    }), hit = way?.parts[1].y(0);
    return hit > ball && hit < (back ? height : to[1]) - ball - 30 ? way : null;
  },

  /** Hard up against the top of the window, and then the long way down. */
  ceiling({ from, to, back, other, air, between, sized }) {
    const most = air(), need = launch(from[1], most), more = between(1.15, back ? Math.min(1.8, HARDEST * 0.95 / need) : 1.8), kept = between(0.2, 0.4), grip = between(0.6, 0.95), near = between(-0.1, 0.1);
    return sized(near, (guess, r) => {
      if (from[1] - r < 90 || to[1] - r < (back ? 90 : 200) || (back && !other(Math.min(from[1], to[1]) - r))) return null;
      return hop(guess, from, -launch(from[1] - r, most) * more, r, -1, to, most, kept, grip, r, { spin: between(3, 10), near });
    });
  },

  /** Off two of them, one after the other: the top and one side. */
  corner({ from, to, ball, width, height, back, air, between, sized, rand }) {
    const most = air(), more = between(1.1, 1.6), right = rand() < 0.75 === to[0] > width / 2 ? 1 : -1, high = rand() < 0.7, off = [0, 0].map(() => [between(0.28, 0.46), between(0.7, 0.95)]), near = between(-0.1, 0.1); // the top first?
    const way = sized(near, (guess, ...radii) => {
      const tops = radii[high ? 0 : 1], r = radii[high ? 1 : 0], wall = right > 0 ? width - r : r, vy = -launch(from[1] - tops, most) * more, long = lasts(-vy * off[0][0], to[1] - tops) + (from[1] - tops) / Math.abs(vy);
      if (from[1] - tops < 90 || to[1] - tops < (back ? 90 : 200) || (wall - from[0]) * right < 60 || (wall - to[0]) * right < 14) return null;
      const far = (wall - from[0]) * right, kept = off[high ? 1 : 0][0], first = across((far + (wall - to[0]) * right / kept) * right, long, most)[0];
      return aim(vx => {
        const parts = [], hits = [];
        let spot = from, speed = [vx, vy];
        for (const top of high ? [true, false] : [false, true]) {
          const part = soar(spot, speed, most, top ? (x, y) => tops - y : x => (x - wall) * right);
          if (!part) return null;
          const [hx, hy] = part.v(part.time), [kept, grip] = off[hits.length];
          parts.push(part);
          hits.push(top ? { on: 'floor', nx: 0, ny: 1 } : { on: 'wall', nx: -right, ny: 0 });
          spot = [top ? part.x(part.time) : wall, top ? tops : part.y(part.time)];
          speed = top ? [rubbed(hx, grip, tops), -hy * kept] : [-hx * kept, rubbed(hy, grip, r)];
        }
        const last = soar(spot, speed, most, (x, y) => y - to[1]);
        return last && { miss: last.x(last.time) - to[0], parts: [...parts, last], hits, spin: between(3, 10), near }; // the harder it is thrown, the farther it comes back
      }, guess ?? first, long * kept);
    }), side = way?.parts[high ? 2 : 1].y(0);
    return side > ball && side < (back ? height : to[1]) - ball - 30 ? way : null;
  },

  /** Slammed on the floor in front of the bin, and it hops in. Out of it up and down on the floor, and from there to a place that is not far above that. */
  skip({ from, to, ball, side, mouth, height, back, brim, air, loose, between, sized }) {
    if (!mouth) return null;
    const most = back ? loose(3200, 5000) : air(), kept = back ? between(0.38, 0.53) : between(0.32, 0.5), grip = between(0.55, 0.85), over = back ? between(10, 70) : ball + between(50, 190), near = between(-0.05, 0.1);
    return sized(near, (guess, r) => {
      const floor = height - r, hit = launch(floor - to[1] + over, most) / kept, apex = floor - drops(hit, most); // it has to come from there to hit the floor as hard as that
      if (back ? floor - to[1] < 20 || !(apex > brim && apex < from[1] - ball - 20) : floor - from[1] < 130 || floor - to[1] < 40) return null;
      const way = hop(guess, from, back ? -launch(from[1] - apex, most) : Math.sqrt(Math.max(most ** 2 - (most ** 2 - hit ** 2) * Math.exp(2 * GRAVITY * (floor - from[1]) / most ** 2), 0)), floor, 1, to, most, kept, grip, r, { spin: between(4, 11), near });
      return way && (way.parts[1].x(0) - (side > 0 ? mouth.left : mouth.right)) * side < -r ? way : null;
    });
  },

  /** Hits the rim, hops up, perhaps hits the other side too, and falls in after all. Out of the bin it goes up, comes down on the rim, and off that to its place. */
  rim({ from, to, top, brim, back, ahead, mouth, air, loose, between, sized, rand }) {
    if (!mouth || (back && (from[1] - to[1] > 200 || Math.abs(from[0] - to[0]) > 900))) return null; // it is no spring
    const first = (back ? ahead > 0 : rand() < 0.5) ? 0 : 1, lean = between(0.1, 0.55), high = back ? between(120, from[1] - brim) : between(60, 420), most = rand() < 0.6 ? air() : loose(1100, 1700), kept = Array.from({ length: !back && rand() < 0.4 ? 2 : 1 }, () => between(0.3, 0.5)), near = between(-0.05, 0.15);
    const hits = kept.map((_, i) => ({ on: 'rim', nx: first ^ i ? -lean : lean, ny: -Math.sqrt(1 - lean * lean) })); // its middle is a little farther in than the wire, or farther out
    return sized(near, (_, ...radii) => {
      const spots = [...hits.map(({ nx, ny }, i) => [(back === nx < 0 ? mouth.left : mouth.right) + nx * radii[i], mouth.y + ny * radii[i]]), to], parts = [fall(from, spots[0], most, { apex: (back ? from[1] : Math.min(top, spots[0][1])) - high })];
      for (const [i, { nx, ny }] of hits.entries()) {
        const [u, v] = parts[i]?.v(parts[i].time) ?? [], next = v > 0 && fall([parts[i].x(parts[i].time), spots[i][1]], spots[i + 1], most, { start: -v * kept[i] });
        if (!next) return null;
        const [a, b] = next.v(0), away = (a - u) * nx + (b - v) * ny, give = -(a * nx + b * ny) / (u * nx + v * ny);
        if (!(give > 0.1 && give < 0.54) || Math.abs((b - v) * nx - (a - u) * ny) > 0.9 * away || a * a + b * b > u * u + v * v) return null; // no wire can do that
        parts.push(next);
      }
      return parts[1].time > 0.16 ? { parts, spin: between(3, 9), near, hits } : null; // or it hardly left the rim
    });
  },

  /** Lands on the rim and runs round it, slower and slower, before it falls in. */
  swirl({ p, q, ball, reach, top, side, mouth, air, loose, between, rand }) {
    if (!mouth) return null;
    const wide = Math.max((mouth.right - mouth.left) / 2 - ball * 0.35, 12), deep = wide * 0.22, centre = [(mouth.left + mouth.right) / 2, mouth.y - reach];
    const time = between(0.7, 1.05), start = (side > 0 ? Math.PI : 0) + between(-0.7, 0.7), turn = (rand() < 0.5 ? -1 : 1) * between(1.1, 2) * TAU;
    const angle = s => start + turn * (1 - Math.max(1 - s, 0) ** 1.7), closer = s => 1 - s * s * s, sunk = s => s ** 5;
    const x = t => { const s = t / time; return centre[0] + (q[0] - centre[0]) * sunk(s) + wide * closer(s) * Math.cos(angle(s)); };
    const y = t => { const s = t / time; return centre[1] + (q[1] - centre[1]) * sunk(s) + deep * closer(s) * Math.sin(angle(s)); };
    const spot = [x(0), y(0)], come = fall(p, spot, rand() < 0.5 ? air() : loose(1100, 1700), { apex: Math.min(top, spot[1]) - between(10, 240) });
    return come && { parts: [come, new Hold(time, come.most, x, y, 'rim')], spin: between(6, 14), near: between(-0.05, 0.1), hits: [{ on: 'rim' }] };
  },
};

/** Down to something level (`way` 1) or up against it (-1), and off again: with a share of its speed away from it, and one along it. */
function hop(guess, p, vy, level, way, q, most, kept, grip, r, more) {
  const time = lasts(-vy * kept, q[1] - level) + (way > 0 ? lasts(vy, level - p[1]) : (level - p[1]) / vy), [vx, give] = across(q[0] - p[0], time, most);
  return aim(vx => {
    const first = soar(p, [vx, vy], most, (x, y) => (y - level) * way);
    if (!first) return null;
    const [hx, hy] = first.v(first.time), spot = [first.x(first.time), level], second = soar(spot, [rubbed(hx, grip, r), -hy * kept], most, (x, y) => y - q[1]);
    return second && { miss: q[0] - second.x(second.time), parts: [first, second], hits: [{ on: 'floor', nx: 0, ny: -way }], ...more };
  }, guess ?? vx, give);
}

/** The ways to throw a ball. */
export const STYLES = Object.keys(WAYS);
const ARCHES = ['toss', 'lob', 'curve', 'ceiling', 'corner']; // over the top, more or less: two of these in a row would look the same
const PLAIN = ['toss', 'lob', 'stall', 'flutter', 'curve']; // and so would two of these on the way back, where all of them are one arch
const INWARD = ['swirl', 'windup', 'flick']; // makes no sense on the way out, where there is also no hand to begin with

/**
 * Plans one flight.
 *
 * @param {object} scene
 * @param {[number, number]} scene.from The place on the page.
 * @param {[number, number]} scene.to In the opening of the bin, or below the window with `drop`.
 * @param {number} scene.radius Of the ball on the page, loose corners included.
 * @param {number} [scene.round] How far it reaches there on average: with that it touches what it hits.
 * @param {number} scene.size How large it is in the bin, as a share of that.
 * @param {[number, number]} scene.window
 * @param {() => number} scene.rand
 * @param {string} [scene.style] Another one is taken where this one has no room.
 * @param {number} [scene.pace] 2 is twice as fast.
 * @param {string[]} [scene.avoid] Anything but these styles, and nothing that looks like the last of them.
 * @param {{ rise: number, plain: boolean }} [scene.last] How high the one before it rose on its way back, and whether that was one plain arch: this one does it another way, if it has room for that.
 * @param {{ found: number, fails: object }} [scene.notes] For one that asks again and again, at first { found: 0, fails: {} }: here is noted which styles have no room. It gets nothing at all when it had better go on in the next frame.
 * @param {boolean} [scene.drop] There is no bin, and it falls out of the window.
 * @param {boolean} [scene.back] It comes out of the bin and goes to its place on the page.
 * @param {number} [scene.rest] How far it is turned where it lies: on its way back it starts like that and ends upright.
 * @param {number} [scene.lift] How far off the page it is where it starts, or ends on its way back.
 * @param {number} [scene.sense] 1 if a growing angle is clockwise to the viewer, or -1.
 * @param {{ left: number, right: number, y: number } | null} [scene.mouth] The opening of the bin, if it has a rim.
 */
export function plan(given) {
  const scene = survey(given), { p, q, from, to, rand, drop, back } = scene, { style, avoid = [] } = given;
  const { last: like, notes } = given, last = avoid.at(-1), arches = back ? PLAIN : ARCHES, alike = arches.includes(last) || like?.plain ? arches : [];
  const names = STYLES.filter(name => !(back && INWARD.includes(name)) && !(drop && name === 'drive'));
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  const rank = name => (name === last ? 3 : avoid.includes(name) ? 2 : alike.includes(name) ? 1 : 0); // those to avoid come last
  names.sort((a, b) => rank(a) - rank(b));
  if (WAYS[style] && !(back && INWARD.includes(style))) names.unshift(style);

  let vain = 0;
  for (const last of like ? [like, null] : [null]) for (const name of names) {
    scene.last = last;
    for (let i = 0; i < TRIES; i++) {
      if (notes && !last) {
        if (notes.fails[name] >= TRIES) break;
        if (vain++ === ENOUGH) return null;
        notes.fails[name] = (notes.fails[name] ?? 0) + 1;
      }
      const way = WAYS[name](scene);
      if (!way?.parts.every(part => part?.time > 0) || (back && !scene.other(Math.min(p[1], q[1]) - Math.min(...way.parts.map(({ top }) => top ?? Infinity))))) continue;
      if (back) way.parts = land(way.parts, scene, scene.brake());
      const flight = way.parts && assemble(name, way, scene);
      if (!flight || !fits(flight)) continue;
      if (notes) { notes.fails[name] = 0; if (++notes.found % TRIES === 0) notes.fails = {}; } // nobody had room for those either: what did not work at first may do now
      return flight;
    }
  }
  if (notes?.found) { notes.fails = {}; return null; }
  // To or from somewhere out of sight, or below a bin in a corner: whatever takes it there in good time, without air.
  const time = clamp(Math.sqrt(2 * Math.hypot(p[0] - q[0], p[1] - q[1]) / GRAVITY), 0.7, 1.6), path = soar(from, [(to[0] - from[0]) / time, (to[1] - from[1]) / time - GRAVITY * time / 2], 1e9, (x, y, t) => t - time);
  const skid = back && touchdown(path, to, scene.brake());
  if (skid) path.time = skid.from;
  return assemble('toss', { parts: skid ? [path, skid] : [path], spin: 5, near: 0 }, scene);
}

/** What a thrower takes in at a glance: how far it is, how high, how loose a ball may be to get there. */
function survey({ from: [x, y], to: q, radius, round = radius * 0.6, size, window, rand, pace = 1, drop, back, rest, lift = 0, sense = 1, mouth }) {
  const { x: px, y: py, size: large } = seen({ x, y, z: lift }, window), p = [px, py], [width, height] = window;
  const ball = radius * size, dx = q[0] - p[0], between = range(rand), from = back ? q : p, to = back ? p : q, fly = (most, how) => fall(from, to, most, how);
  // The looser a ball, the harder it has to be thrown to get there at all. This is as loose as an arm can manage.
  const effort = most => { const up = launch(Math.max(from[1] - to[1], 0) + 150, most); return Math.hypot(up, across(dx, lasts(-up, to[1] - from[1]), most)[0]); };
  let least = 700;
  while (effort(least) > HARDEST * 0.72 && least < 9000) least *= 1.07;
  const loose = (low, high) => between(Math.max(low, least), Math.max(high, least * 1.3)), side = dx < 0 ? -1 : 1;
  // From the bin down to a place that is lower than its opening it has to get past its side first, and there is only time for that if it rises high enough.
  const deep = to[1] - from[1], beside = back && mouth && deep > 0 ? Math.min(((side > 0 ? from[0] - mouth.left : mouth.right - from[0]) + ball + 10) / Math.abs(dx), 0.97) : 0, past = beside * beside * deep / (4 - 4 * beside);
  const scene = {
    p, q, from, to, radius, round, ball, reach: round * size, width, height, mouth, rand, pace, between, fly, drop, back, rest, lift, sense, side,
    ahead: back ? -side : side,
    air: () => loose(2300, 4200), // a loose ball and a tight one: 5 to 9 metres per second
    loose,
    top: Math.min(p[1], q[1] - ball - 20),               // it has to rise above this to come down into the bin
    sky: p[1] < 30 ? p[1] - 125 : Math.max(Math.min(radius * 0.6, p[1] - 30), 0), // and may rise this far without leaving the window, or from a place above that
    brim: -radius * 0.9 - 24, // and at the very most this far: out of sight, but for no more than a quarter of a second
    /** The highest point: so many pixels up, but not out of the window. Coming back it may use up to such a `share` of the room above it, or `from` one share to another, and does not rise about as high as the `last` one. NaN if there is no room for anything else. */
    peak(least, most, share = 0, from = 0) {
      const { top, brim, last, apart } = scene;
      if (!back) return Math.max(top - between(least, most), scene.sky);
      const room = top - brim * rand(), low = Math.min(Math.max(least, room * from, past), room), high = Math.min(Math.max(most, room * share, past * 1.3), room);
      if (!last) return top - between(low, high);
      const under = Math.max(Math.min(high, last.rise - apart) - low, 0), over = Math.max(high - Math.max(low, last.rise + apart), 0), at = rand() * (under + over);
      return under + over ? top - (at < under ? low + at : high - (at - under)) : NaN;
    },
    get apart() { return Math.min(height * APART, (scene.top - scene.brim) * GAP); },
    other: rise => !scene.last || Math.abs(rise - scene.last.rise) > scene.apart,
    /** How large it looks by how far it has got from the page to the bin, a share from 0 to 1. */
    grown: near => share => { const arch = Math.sin(Math.PI * share); return (large + (size - large) * smooth(share * 1.15)) * (1 + near * arch * arch); },
    /** How hard the page brakes: now and then with all it has, and at times hardly. */
    brake: () => BRAKE[0] * 1.05 * (BRAKE[1] / BRAKE[0] * 0.92) ** rand(),
    /** How large it looks where it hits something depends on when that is, and that on how large it is there. `make` gets the speed that was right last time, and the radii. */
    sized(near, make) {
      const brake = scene.brake(), grown = scene.grown(near);
      let made = null;
      for (let i = 0, radii = [round * size, round * size]; i < 5; i++) {
        made = make(made?.speed, ...radii);
        if (made && back) made.parts = land(made.parts, scene, brake);
        if (!made?.parts) return null;
        const last = made.hits.length, whole = made.parts.reduce((sum, part, i) => sum + (i > last ? 0 : part.time), 0), were = radii;
        let gone = 0;
        radii = made.hits.map((_, i) => { gone += made.parts[i].time / whole; return round * grown(back ? 1 - gone : gone); });
        if (radii.every((r, i) => Math.abs(r - were[i]) < 0.01)) break;
      }
      return made;
    },
  };
  return scene;
}

/**
 * A throw at somebody who is in the air. It is no use by itself: `make` gets the same description of the scene as the styles,
 * and gives a way that ends a moment after the two have met, and with `whole` how long the flight might take.
 */
export function shoot(given, make) {
  const scene = survey(given), way = make(scene), flight = way && assemble('carom', way, scene);
  return flight && fits(flight) ? flight : null;
}

/** Joins the parts of a flight, and adds what does not depend on the route. Null if there is no way for it to end upright. */
function assemble(style, { parts, spin, rate, near, tire = 1, hits = [], turn, law, whole }, scene) {
  const { to, rand, between, pace, back, rest, sense, round } = scene, skid = parts.at(-1).held === 'page' ? parts.at(-1) : null, long = parts.reduce((sum, part) => sum + part.time, 0), air = long - (skid?.time ?? 0);
  whole ??= air;
  const got = gone => (back ? 1 - gone / whole : gone / whole), shape = { near, high: between(60, 90) }, size = scene.grown(near), tired = tire !== 1;
  // It turns evenly in the air and not at all in the hand. What it hits holds back the side that touches, so from there on it turns another way.
  let from = 0, gained = 0;
  const bounces = [], legs = parts.map((path, i) => {
    let kick = 0;
    if (hits[i - 1]) {
      const { on, nx, ny } = hits[i - 1], [a, b] = parts[i - 1].v(parts[i - 1].time), [u, v] = path.v(0), x = u - a, y = v - b, push = Math.hypot(x, y);
      if (nx !== undefined) gained += kick = SOLID * (ny * x - nx * y) / round / size(got(from)) * sense;
      bounces.push({ time: from / pace, x: path.x(0), on, nx: x / push, ny: y / push, hard: push * pace / 1.3 });
    }
    const leg = { from: from / pace, path, share: path === skid ? 0 : got(from), quick: path === skid ? 0 : (back ? -pace : pace) / whole, kick, gained, counts: path.time * (path.held === 'hand' ? (path.twists ? 0.5 : 0) : path === skid ? 0.5 : 1) };
    from += path.time;
    return leg;
  });
  rate ??= Math.min(spin / whole, TWIRL / 2) * (turn ? Math.sign(turn) * sense : rand() < 0.5 ? -1 : 1);
  const much = tired || whole > air ? whole : legs.reduce((sum, { counts }) => sum + counts, 0), added = legs.reduce((sum, { counts, gained }) => sum + counts * gained, 0);
  if (back && rest !== undefined && whole === air) { // it begins the way it lies, or its picture in the bin would jump, and turns so fast that it is upright once it lies in its place
    const best = -(rate * much + added + rest) / TAU, next = Math.round(best), way = best < next ? -1 : 1;
    const turns = [0, 1, -1, 2, -2].map(k => -((next + k * way) * TAU + rest + added) / much).find(rate => legs.every(({ gained }) => Math.abs(rate + gained) * tire < TWIRL * 0.98) && !(rate * turn * sense < 0));
    if (turns === undefined) return null;
    rate = turns;
  }
  let angle = !back ? 0 : whole > air ? rest ?? 0 : -rate * much - added, now = rate;
  for (const leg of legs) {
    const { path } = leg, time = path.time / pace, hand = path.held === 'hand', on = path === skid;
    now = clamp(now + leg.kick, -TWIRL, TWIRL);
    Object.assign(leg, { angle, rate: hand || (on && tired) ? 0 : now * pace, more: path.twists ? now * pace / time : on && !tired ? -now * pace / time : 0 });
    angle += (leg.rate + leg.more * time / 2) * time;
  }
  if (tired) legs[0].tired = { much: rate * whole, tire };
  const hold = turn && turn / (rate * sense); // how well the air takes hold of what spins, and how the push follows from that
  law ??= turn && ((spin, turned, fast) => lift(hold * spin, fast));
  return compose({ scene, style, time: long / pace, legs, end: whole > air ? [parts.at(-1).x(long), parts.at(-1).y(long)] : to, shape, law, bounces });
}

/** Makes a flight out of its legs, each of which begins some seconds after the start: { from, path, share, quick, angle, rate, more }. What is quick or more says how fast the one before it changes. */
function compose({ scene, style, time, legs, end, shape, law, bounces }) {
  const { back, pace, lift, grown } = scene, { near, high } = shape, out = new Float64Array(5), size = grown(near), last = legs.at(-1);
  const leg = since => { let i = legs.length - 1; while (i && since < legs[i].from) i--; return legs[i]; };
  /** How far it has got from the page to the bin: a share that decides how large it is and how high. */
  const share = ({ from, share, quick }, since) => clamp(share + quick * (since - from), 0, 1);
  /** One that hardly holds together turns more and more slowly. */
  const turned = ({ from, angle, rate, more, tired }, since, s) => (tired ? tired.much * (back ? -(s ** tired.tire) : 1 - (1 - s) ** tired.tire) : angle + (rate + more * (since - from) / 2) * (since - from));
  const turning = ({ from, rate, more, tired }, since, s) => (tired ? rate * tired.tire * (back ? s : 1 - s) ** (tired.tire - 1) : rate + more * (since - from));
  /** Place, speed and size, without the rest. */
  const spot = (since, out) => { const on = leg(since); on.path.tell((since - on.from) * pace, out); out[4] = size(share(on, since)); return out; };
  /** Where it is some seconds after it has started, on the screen, and how large it looks there. */
  const where = since => {
    since = clamp(since, 0, time);
    const on = leg(since), s = share(on, since), [x, y, , , large] = spot(since, out), over = since === time;
    return { x: over ? end[0] : x, y: over ? end[1] : y, z: high * Math.sin(Math.PI * s) + lift * (1 - smooth(s)), size: large, angle: turned(on, since, s), share: s };
  };
  const at = back ? t => where(time - t) : where, { path } = back ? legs[0] : last, [vx, vy] = path.v(back ? 0 : path.time).map(v => v * (back ? -pace : pace));
  let fallen = null;
  return {
    scene, style, time, legs, shape, law, bounces, spot, where,
    /** When it touches the page on its way back, and begins to skid into its place. On its way there that is the end. */
    lands: last.path.held === 'page' ? last.from : time,
    /** The same as where() by the time since the page: a way back is told from its end. */
    at,
    /** How large it is in the bin, as a share of its radius on the page, and how fast it gets there and still turns by then, in radians per second. */
    size: size(1),
    velocity: { x: vx, y: vy },
    spin: (at(time).angle - at(time - 1e-3).angle) / 1e-3,
    /** Everything there is to know when somebody hits it: how it moves, how its size changes, how it is turned and spins, clockwise, and what holds it, if anything does. */
    motion(since) {
      const on = leg(since), s = share(on, since), e = 1e-5, [x, y, u, v, large] = spot(since, out);
      return { x, y, vx: u * pace, vy: v * pace, size: large, grow: (size(clamp(s + on.quick * e, 0, 1)) - size(clamp(s - on.quick * e, 0, 1))) / (2 * e), spin: turning(on, since, s) * scene.sense, angle: turned(on, since, s), share: s, most: on.path.most, held: on.path.held };
    },
    /** How fast it would fall in the end, if nothing held it any more some seconds after it has started. */
    most: since => leg(since).path.most,
    /** Whether it has passed its last turning point and is on its way into the bin, by the time that at() takes. */
    falling: t => t >= (fallen ??= descent(at, time)),
  };
}

/**
 * The same flight up to a knock, some seconds after the start. From there on it takes another path, with a `skid` at its end if
 * it is on its way back, and turns at another rate, in radians per second. How large it is and how high goes on from what it
 * was by then, only slower or faster. Null if that takes it out of the window or against the bin.
 */
export function divert(flight, since, { path, skid }, spin, hit) {
  const { scene, style, legs, shape, law, bounces } = flight, { back, pace, sense } = scene, { angle, share } = flight.motion(since), left = path.time / pace, lands = since + left, long = skid ? skid.time / pace : 0, rate = spin * sense;
  const next = compose({
    scene, style, time: lands + long, end: skid ? scene.to : [path.x(path.time), path.y(path.time)], shape, law,
    legs: [...legs.filter(leg => leg.from < since), { from: since, path, share, quick: ((back ? 0 : 1) - share) / left, angle, rate, more: 0 }, ...(skid ? [{ from: lands, path: skid, share: 0, quick: 0, angle: angle + rate * left, rate, more: -rate / long }] : [])],
    bounces: [...bounces.filter(hit => hit.time < since), hit],
  });
  return fits(next, since) ? next : null;
}

/** What the eye keeps of a flight: how far off the straight line it is at equal shares of its time, whether it is one plain arch, and whether it is hardly more than that line. */
export function sketch({ spot, legs, lands, scene: { from: [x, y] } }) {
  const dots = Array.from({ length: PARTS + 1 }, (_, i) => spot(lands * i / PARTS, look).slice(0, 2)), [a, b] = [dots[0], dots[PARTS]], chord = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, on = Math.sign(b[0] - a[0]) || 1;
  let long = 0, top = a[1], far = -Infinity, back = 0;
  for (const [i, [x, y]] of dots.entries()) { if (i) long += Math.hypot(x - dots[i - 1][0], y - dots[i - 1][1]); top = Math.min(top, y); far = Math.max(far, x * on); back = Math.max(back, far - x * on); }
  const turns = legs.some(({ path, from }, i) => {
    if (!i || from > lands - 0.02) return false;
    const { path: was } = legs[i - 1], [u, v] = was.v(was.time), [s, t] = path.v(0), [px, py] = [path.x(0), path.y(0)];
    return Math.hypot(px - x, py - y) > 200 && u * s + v * t < 0.86 * Math.hypot(u, v) * Math.hypot(s, t);
  });
  return { rise: Math.min(a[1], b[1]) - top, off: dots.map(([x, y], i) => [x - a[0] - (b[0] - a[0]) * i / PARTS, y - a[1] - (b[1] - a[1]) * i / PARTS]), plain: !turns && back < 40, dull: long < 1.035 * chord || lands < 0.4 || Math.min(a[1], b[1]) - top < 30 };
}
/** How differently two of them move, whatever their ends: pixels between them on average. */
export const unlike = (a, b) => a.off.reduce((sum, [x, y], i) => sum + Math.hypot(x - b.off[i][0], y - b.off[i][1]), 0) / PARTS;

/** The moment from which it only goes down. */
function descent(at, time) {
  let t = time, y = at(t).y;
  for (const step = time / 240; t > 0; t -= step) {
    const above = at(t - step).y;
    if (above > y) break;
    y = above;
  }
  return Math.max(t, 0);
}

/** Whether a flight stays about inside the window, and goes through the opening of the bin instead of its side. After a knock only the rest of it counts. */
function fits({ spot, time, legs, scene: { p, q, radius, round, ball, width, height, mouth, back } }, since = 0) {
  const out = new Float64Array(5), long = time - since, limit = Math.min(HARDEST, legs.at(-1).path.most * HEAVY);
  if ([since, ...legs.map(leg => leg.from), time].some(t => { const [, , u, v] = spot(t, out); return t >= since && Math.hypot(u, v) > limit; })) return false;
  const loose = radius * 0.25, floor = Math.max(height + loose, p[1] + 40, q[1]), looks = Math.ceil(LOOKS * long / time);
  let clear = since > 0 && !back, before = p[1];
  for (let i = 1; i <= looks; i++) { // from the page to the bin, whichever way it flies
    const share = i / looks, [x, y, , , size] = spot(back ? time - long * share : since + long * share, out), r = radius * size;
    if (!(x > Math.min(r * 0.4, p[0] - 40, q[0]) && x < Math.max(width - r * 0.4, p[0] + 40, q[0]))) return false;
    if (y < Math.min(-r - 28, p[1] - 160) || y > floor || (y > height - round * size + 1 && y > p[1] + 40 && mouth)) return false;
    if (share > 0.93 && y < before - 0.01 && !(back && since)) return false;
    if (mouth) {
      const beside = y > mouth.y + r * 0.1 && x > mouth.left - r * 0.8 && x < mouth.right + r * 0.8;
      if (!beside) clear = true;
      else if (clear && (y > q[1] + 1 || x < mouth.left + ball * 0.2 || x > mouth.right - ball * 0.2)) return false;
    }
    before = y;
  }
  const last = legs.at(-1).path;
  return back || last.v(last.time)[1] > 0;
}
