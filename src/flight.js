// How a ball gets from the hand to the bin. There are many ways to throw a piece of paper, and each has a style of its own
// here, with a route and a tempo that differ from throw to throw. Nothing is simulated: every part of a flight is a formula,
// so it ends exactly where it should, and a frame costs next to nothing.
// Lengths are CSS pixels, y down, z towards the viewer; times are seconds.

import { TAU, clamp, range, smooth } from './maths.js';

const TRIES = 8;       // of one style, before another one gets its chance
const LOOKS = 60;      // places along a flight that are checked before it is thrown
const FASTEST = 2500;  // on arrival, for the physics of whoever catches it
const HARDEST = 6500;  // on leaving the hand: anything faster is gone before the eye has caught it

/**
 * Free fall in air, from p to q in `time`. Air slows it down in proportion to its speed. A negative `drag` is the same flight
 * seen backwards. Either the gravity is given, or how high it goes, or how fast it starts downwards; one gives the others.
 */
function fall(p, q, time, drag, { gravity, apex, start }) {
  const reach = t => (1 - Math.exp(-drag * t)) / drag, whole = reach(time), drop = q[1] - p[1];
  const begin = g => (drop - (g / drag) * time) / whole + g / drag;
  const highest = g => {
    const v = begin(g), end = g / drag;
    if (v >= 0) return p[1];
    const t = Math.log(1 - v / end) / drag; // where it stops rising
    return t < time ? p[1] + end * t + (v - end) * reach(t) : q[1];
  };
  if (apex !== undefined) {
    let low = 0, high = 60000;
    for (let i = 0; i < 40; i++) { gravity = (low + high) / 2; if (highest(gravity) > apex) low = gravity; else high = gravity; }
  } else if (start !== undefined) gravity = (drag * (drop - start * whole)) / (time - whole);
  const end = gravity / drag, vy = begin(gravity), vx = (q[0] - p[0]) / whole;
  return { time, gravity, x: t => p[0] + vx * reach(t), y: t => p[1] + end * t + (vy - end) * reach(t) };
}

/** A path pulled towards two points on its way: leaves in the direction of the first, comes in from the second. */
function bend(p, a, b, q, time) {
  const along = i => t => { const s = t / time, r = 1 - s; return r * r * r * p[i] + 3 * r * r * s * a[i] + 3 * r * s * s * b[i] + s * s * s * q[i]; };
  return { time, x: along(0), y: along(1) };
}

/** Measured inside the part only: before its beginning and after its end a formula may mean nothing. */
function speed(part, axis, t) {
  const a = Math.max(t - 1e-4, 0), b = Math.min(t + 1e-4, part.time);
  return (part[axis](b) - part[axis](a)) / (b - a);
}
/** How much is left of the speed after it has hit something. */
const kept = (before, after, axis) => Math.abs(speed(after, axis, 0) / (speed(before, axis, before.time) || 1));

/**
 * Every style gets the same description of the scene and gives the parts of one flight, or nothing where there is no room for
 * it. `spin` is about how far the ball turns, in radians; `near` is how much larger it looks on its way, closer to the viewer.
 */
const WAYS = {
  /** An ordinary throw. */
  toss({ p, q, air, top, tempo, between }) {
    return { parts: [fall(p, q, between(0.45, 0.75) * tempo, air * between(0.2, 1.1), { apex: Math.max(top - between(40, 230), -20) })], spin: between(2, 9), near: between(0, 0.15) };
  },

  /** Very high and in no hurry. */
  lob({ p, q, air, top, sky, between }) {
    if (top - sky < 120) return null;
    return { parts: [fall(p, q, between(1.25, 1.65), air * between(0.3, 1.3), { apex: Math.max(top - between(220, 700), sky - between(0, 40)) })], spin: between(1, 7), near: between(0.1, 0.4) };
  },

  /** Hard and flat, dipping at the last moment. */
  drive({ p, q, ball, dx, side, tempo, between }) {
    const over = [q[0] - side * Math.min(Math.abs(dx) * between(0.05, 0.3), 260), q[1] - ball - between(60, 150)];
    if (p[1] > over[1] + 40) return null;
    const share = between(0.3, 0.55);
    return { parts: [bend(p, [p[0] + (over[0] - p[0]) * share, p[1] + (over[1] - p[1]) * share - between(0, 70)], over, q, between(0.33, 0.46) * tempo)], spin: between(3, 9), near: between(-0.1, 0.05) };
  },

  /** What crumpled paper really does when it is thrown with force: the air stops it, and it drops out of the sky. */
  stall({ p, q, air, top, sky, tempo, between }) {
    const time = between(0.85, 1.3) * tempo;
    return { parts: [fall(p, q, time, air * between(3.2, 6.5) / time, { apex: Math.max(top - between(50, 280), sky) })], spin: between(4, 12), near: between(0, 0.2), tire: 1.5 };
  },

  /** Swings out sideways: beyond the bin and back, or low and close past the viewer. */
  curve({ p, q, ball, dx, side, sky, tempo, between, rand }) {
    const time = between(0.7, 1.2) * tempo;
    if (rand() < 0.5) return { parts: [bend(p, [p[0] + dx * between(0.5, 1.1), Math.max(p[1] - between(60, 360), sky - 60)], [q[0] + side * between(200, 520), q[1] - ball - between(170, 420)], q, time)], spin: between(3, 10), near: between(-0.25, 0) };
    return { parts: [bend(p, [p[0] + dx * between(0.2, 0.6), p[1] + between(180, 460)], [q[0] - side * between(-140, 60), q[1] - ball - between(260, 560)], q, time)], spin: between(3, 10), near: between(0.3, 0.6) };
  },

  /** The arm goes back first, and then over. */
  windup({ p, q, ball, side, sky, tempo, width, between }) {
    const room = side > 0 ? p[0] : width - p[0];
    if (room < 90) return null;
    return { parts: [bend(p, [p[0] - side * Math.min(between(260, 800), room * 2.4), p[1] + between(-160, 220)], [q[0] - side * between(-60, 260), Math.max(q[1] - ball - between(300, 780), sky - 260)], q, between(0.8, 1.25) * tempo)], spin: between(3, 10), near: between(0, 0.3) };
  },

  /** Straight up, over at the top, and straight down. */
  flick({ p, q, top, sky, dx, tempo, between }) {
    if (top - sky < 80) return null;
    const time = between(0.8, 1.2) * tempo, apex = Math.max(top - between(80, 380), sky), pull = (apex - (p[1] + q[1]) / 8) / 0.75;
    const up = bend(p, [p[0], pull], [q[0], pull], q, time), from = between(0.12, 0.3), to = between(0.72, 0.94);
    return { parts: [{ time, x: t => p[0] + dx * smooth((t / time - from) / (to - from)), y: up.y }], spin: between(2, 12), near: between(0, 0.25) };
  },

  /** Caught in a draught that turns it over once or twice. */
  loop({ p, q, air, top, sky, dx, side, between, rand }) {
    const time = between(1.05, 1.55), twice = rand() < 0.3, across = Math.max((twice ? 0.8 : 1) * clamp(between(60, 110), Math.abs(dx) * between(0.11, 0.17), 160), 58), room = top - sky;
    if (room < across + 40) return null;
    const base = fall(p, q, time, air * between(0.2, 0.8), { apex: Math.max(top - between(20, 140), sky + across) });
    const from = between(0.08, 0.2) * time, length = between(twice ? 0.58 : 0.42, 0.66) * time, turns = twice ? 2 : 1;
    const angle = t => { const s = clamp((t - from) / length, 0, 1); return turns * TAU * s * s * s * (s * (6 * s - 15) + 10); };
    return { parts: [{ time, x: t => base.x(t) + side * across * Math.sin(angle(t)), y: t => base.y(t) - across * (1 - Math.cos(angle(t))) }], spin: between(5, 14), near: between(0, 0.3) };
  },

  /** Off the side of the window, and down into the bin. */
  bank({ p, q, ball, width, tempo, between, scale }) {
    const right = q[0] > width / 2, one = between(0.3, 0.62) * tempo, drop = between(50, 330), two = between(0.21, 0.35) * Math.sqrt(drop / 110), r = ball / scale(1) * scale(one / (one + two)), wall = right ? width - r : r;
    if (Math.abs(wall - p[0]) < 110 || Math.abs(wall - q[0]) < 14 || Math.abs(wall - q[0]) > 420) return null;
    const spot = [wall, q[1] - ball - drop];
    const first = fall(p, spot, one, between(0.2, 1), { apex: Math.min(p[1], spot[1]) - between(5, 110) });
    const second = fall(spot, q, two, 0.4, { start: speed(first, 'y', one) * between(0.2, 0.5) });
    if (kept(first, second, 'x') > 0.45 || second.gravity < 600) return null;
    return { parts: [first, second], spin: between(3, 10), near: between(-0.1, 0.1), hits: [Math.abs(speed(first, 'x', one))] };
  },

  /** Hard up against the top of the window, and then the long way down. */
  ceiling({ p, q, ball, dx, tempo, between, scale }) {
    const one = between(0.16, 0.3) * tempo, two = between(0.65, 1.1), r = ball / scale(1) * scale(one / (one + two)), rest = between(0.6, 0.95);
    if (p[1] - r < 90 || q[1] - r < 200) return null;
    const spot = [p[0] + dx / (1 + rest * two / one), r];
    const first = fall(p, spot, one, between(0.3, 1.2), { gravity: between(1200, 2600) });
    if (speed(first, 'y', one) > -250) return null;
    const second = fall(spot, q, two, between(0.3, 1.2), { start: -speed(first, 'y', one) * between(0.1, 0.35) });
    if (second.gravity < 600) return null;
    return { parts: [first, second], spin: between(3, 10), near: between(-0.1, 0.1), hits: [Math.abs(speed(first, 'y', one))] };
  },

  /** Slammed on the floor in front of the bin, and it hops in. */
  skip({ p, q, ball, side, mouth, width, height, between, scale }) {
    if (!mouth) return null;
    const one = between(0.15, 0.32), two = between(0.58, 0.85), r = ball / scale(1) * scale(one / (one + two)), floor = height - r;
    const spot = [(side > 0 ? mouth.left : mouth.right) - side * (r + between(60, 330)), floor];
    if (floor - p[1] < 130 || spot[0] < r || spot[0] > width - r || floor - q[1] < 40 || floor - q[1] > 460) return null;
    const second = fall(spot, q, two, 0.5, { apex: q[1] - ball - between(35, 210) });
    const first = fall(p, spot, one, 0.5, { gravity: second.gravity });
    if (speed(first, 'y', one) < 0 || kept(first, second, 'y') > 0.68) return null;
    return { parts: [first, second], spin: between(4, 11), near: between(-0.05, 0.1), hits: [speed(first, 'y', one)] };
  },

  /** Hits the rim, hops up, perhaps hits the other side too, and falls in after all. */
  rim({ p, q, ball, top, mouth, tempo, between, rand }) {
    if (!mouth) return null;
    const inset = Math.min(ball * 0.3, (mouth.right - mouth.left) / 6), sides = [mouth.left + inset, mouth.right - inset], y = mouth.y - ball * 0.9, first = rand() < 0.5 ? 0 : 1;
    const come = between(0.38, 0.85) * tempo, parts = [fall(p, [sides[first], y], come, rand() < 0.5 ? between(0.2, 1) : between(2, 5) / come, { apex: Math.max(Math.min(top, y) - between(15, 330), -20) })];
    let from = [sides[first], y], hop = between(35, 105);
    if (rand() < 0.4) {
      const next = [sides[1 - first], y];
      parts.push(fall(from, next, between(0.3, 0.42), 0.4, { apex: y - hop }));
      from = next;
      hop *= between(0.3, 0.55);
    }
    parts.push(fall(from, q, between(0.28, 0.46), 0.4, { apex: y - hop }));
    if (kept(parts[0], parts[1], 'y') > 0.68) return null;
    return { parts, spin: between(3, 9), near: between(-0.05, 0.15), hits: parts.slice(0, -1).map(part => speed(part, 'y', part.time)) };
  },

  /** Lands on the rim and runs round it, slower and slower, before it falls in. */
  swirl({ p, q, ball, top, side, mouth, tempo, between, rand }) {
    if (!mouth) return null;
    const wide = Math.max((mouth.right - mouth.left) / 2 - ball * 0.35, 12), deep = wide * 0.22, centre = [(mouth.left + mouth.right) / 2, mouth.y - ball];
    const time = between(0.7, 1.05), start = (side > 0 ? Math.PI : 0) + between(-0.7, 0.7), turn = (rand() < 0.5 ? -1 : 1) * between(1.1, 2) * TAU;
    const angle = s => start + turn * (1 - Math.max(1 - s, 0) ** 1.7), closer = s => 1 - s * s * s, sunk = s => s ** 5;
    const round = {
      time,
      x: t => { const s = t / time; return centre[0] + (q[0] - centre[0]) * sunk(s) + wide * closer(s) * Math.cos(angle(s)); },
      y: t => { const s = t / time; return centre[1] + (q[1] - centre[1]) * sunk(s) + deep * closer(s) * Math.sin(angle(s)); },
    };
    const spot = [round.x(0), round.y(0)], come = between(0.32, 0.6) * tempo;
    return { parts: [fall(p, spot, come, rand() < 0.5 ? between(0.2, 1) : between(2, 5) / come, { apex: Math.max(Math.min(top, spot[1]) - between(10, 240), -20) }), round], spin: between(6, 14), near: between(-0.05, 0.1), hits: [250] };
  },
};

/** The ways to throw a ball. */
export const STYLES = Object.keys(WAYS);
const ARCHES = ['toss', 'lob', 'flick', 'ceiling']; // over the top, more or less: two of these in a row would look the same
const BOUNCING = new Set(['bank', 'ceiling', 'skip', 'rim', 'swirl']); // hits something, which looks wrong backwards

/**
 * Plans one flight.
 *
 * @param {object} scene
 * @param {[number, number]} scene.from
 * @param {[number, number]} scene.to In the opening of the bin, or below the window with `drop`.
 * @param {number} scene.radius Of the ball where it starts.
 * @param {number} scene.size How large it is on arrival, as a share of that.
 * @param {[number, number]} scene.window
 * @param {() => number} scene.rand
 * @param {string} [scene.style] Another one is taken where this one has no room.
 * @param {number} [scene.pace] 2 is twice as fast.
 * @param {string[]} [scene.avoid] Anything but these styles, and nothing that looks like the last of them.
 * @param {boolean} [scene.drop] There is no bin, and it falls out of the window.
 * @param {boolean} [scene.back] It is going to be played backwards, to take a ball out of the bin.
 * @param {{ left: number, right: number, y: number } | null} [scene.mouth] The opening of the bin, if it has a rim.
 */
export function plan({ from: p, to: q, radius, size, window: [width, height], rand, style, pace = 1, avoid = [], drop, back, mouth }) {
  const ball = radius * size, dx = q[0] - p[0];
  const scene = {
    p, q, ball, dx, width, height, mouth, rand, pace,
    air: back ? -1 : 1,
    side: dx < 0 ? -1 : 1,
    top: Math.min(p[1], q[1] - ball - 20),               // it has to rise above this to come down into the bin
    sky: Math.max(Math.min(radius * 0.6, p[1] - 30), 0), // and may rise this far without leaving the window
    tempo: clamp(0.78 + Math.hypot(dx, q[1] - p[1]) / 3200, 0.85, 1.2), // a longer way takes a little longer
    between: range(rand),
    scale: share => 1 + (size - 1) * smooth(share * 1.15),
  };
  const last = avoid.at(-1), alike = ARCHES.includes(last) ? ARCHES : [];
  const names = STYLES.filter(name => !(back && BOUNCING.has(name)) && !(drop && name === 'drive'));
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  const rank = name => (name === last ? 3 : avoid.includes(name) ? 2 : alike.includes(name) ? 1 : 0); // those to avoid come last
  names.sort((a, b) => rank(a) - rank(b));
  if (WAYS[style] && !(back && BOUNCING.has(style))) names.unshift(style);

  for (const name of names) {
    for (let i = 0; i < TRIES; i++) {
      const way = WAYS[name](scene);
      if (!way) continue;
      const flight = assemble(name, way, scene, pace);
      if (fits(flight, scene, radius)) return flight;
    }
  }
  // From somewhere out of sight, or below a bin in a corner: a plain throw, high enough to clear everything.
  const parts = [fall(p, q, 0.8, 0.3, { apex: scene.top - 70 - 80 * rand() })];
  return assemble('toss', { parts, spin: 5, near: 0 }, scene, pace);
}

/** Joins the parts of a flight, and adds what does not depend on the route. */
function assemble(style, { parts, spin, near, tire = 1, hits = [] }, { p, q, rand, between, scale }, pace) {
  const whole = parts.reduce((sum, part) => sum + part.time, 0), time = whole / pace;
  const turn = spin * (rand() < 0.5 ? -1 : 1), high = between(40, 150), last = parts.at(-1), end = scale(1);
  const at = now => {
    if (now <= 0) return { x: p[0], y: p[1], z: 0, size: 1, angle: 0 };
    if (now >= time) return { x: q[0], y: q[1], z: 0, size: end, angle: turn };
    const t = now * pace, share = t / whole, arch = Math.sin(Math.PI * share);
    let i = 0, left = t;
    while (i < parts.length - 1 && left > parts[i].time) left -= parts[i++].time;
    return { x: parts[i].x(left), y: parts[i].y(left), z: high * arch, size: scale(share) * (1 + near * arch * arch), angle: turn * (1 - (1 - share) ** tire) };
  };
  let vx = speed(last, 'x', last.time) * pace, vy = speed(last, 'y', last.time) * pace;
  const much = Math.min(FASTEST / Math.hypot(vx, vy), 1);
  let fallen = null, gone = 0;
  const bounces = hits.map((hit, i) => ({ time: (gone += parts[i].time) / pace, speed: clamp(hit * Math.sqrt(pace) / 2600, 0.08, 1) }));
  for (const bounce of bounces) bounce.x = at(bounce.time).x;
  return {
    style, time, size: end, at,
    velocity: { x: vx * much, y: vy * much },
    /** When and how hard it hits something on its way: { time, speed from 0 to 1, x }. */
    bounces,
    /** Whether it has passed its last turning point and is on its way into the bin. */
    falling: t => t >= (fallen ??= descent(at, time)),
  };
}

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

/** Whether a flight stays about inside the window, and comes in through the top of the bin instead of its side. */
function fits({ at, time, velocity }, { p, q, ball, width, height, mouth, pace }, radius) {
  let clear = false, before = p[1];
  const soon = at(0.004 / pace);
  if (Math.hypot(soon.x - p[0], soon.y - p[1]) > HARDEST * 0.004) return false;
  const loose = radius * 0.25, floor = Math.max(height + loose, p[1] + 40, q[1]);
  for (let i = 1; i <= LOOKS; i++) {
    const share = i / LOOKS, { x, y, size } = at(time * share), r = radius * size;
    if (!(x > Math.min(r * 0.4, p[0] - 40, q[0]) && x < Math.max(width - r * 0.4, p[0] + 40, q[0]))) return false;
    if (y < Math.min(-60, p[1] - 160) || y > floor || (y > height - r * 0.7 && y > p[1] + 40 && mouth)) return false;
    if (share > 0.93 && y < before - 0.01) return false;
    if (mouth) {
      const beside = y > mouth.y + r * 0.1 && x > mouth.left - r * 0.8 && x < mouth.right + r * 0.8;
      if (!beside) clear = true;
      else if (clear && (y > q[1] + 1 || x < mouth.left + ball * 0.2 || x > mouth.right - ball * 0.2)) return false;
    }
    before = y;
  }
  return velocity.y > 0;
}
