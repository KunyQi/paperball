// How a ball gets from the hand to the bin. There are many ways to throw a piece of paper, and each has a style of its own
// here, with a route that differs from throw to throw. What they share is the world they fly through: Newton's second law,
// with one gravity for all of them and air that holds them back. A throw is worked out from beginning to end before it
// leaves the hand, and aimed again and again until it drops into the bin. So how long it takes is not chosen, it follows
// from how it is thrown, and a frame costs next to nothing. Only where two balls hit each other is the rest worked out anew.
// Lengths are CSS pixels, y down, z towards the viewer; times are seconds.

import { TAU, clamp, range, smooth } from './maths.js';

export const GRAVITY = 4600; // as on earth, if the bin of 168 pixels is 36 cm wide
const STEP = 1 / 120;  // seconds
const LONGEST = 360;   // steps of one flight
const AIMS = 14;       // attempts to hit the bin with one throw
const TRIES = 8;       // of one style, before another one gets its chance
const LOOKS = 60;      // places along a flight that are checked before it is thrown
const HARDEST = 6500;  // on leaving the hand: anything faster is gone before the eye has caught it
const CALM = [0, 0];

/**
 * Where something goes that is let go at p with the speed v, up to the moment when `over(x, y, time)` rises through nought.
 * Gravity pulls it, and the air holds it back with the square of its speed: `most` is how fast it would fall in the end,
 * when the two are equal. `push` is any other force there is, as an acceleration.
 */
function soar([x, y], [vx, vy], most, over, push) {
  const thick = GRAVITY / most ** 2, track = new Float64Array(4 * LONGEST + 4), low = Math.max(y, 0) + 4000;
  let time = 0, top = y, before = over(x, y, 0);
  track.set([x, y, vx, vy]);
  for (let i = 0; i < LONGEST && !time && y < low; i++) {
    const t = i * STEP, held = thick * Math.hypot(vx, vy), [px, py] = push ? push(t, vx, vy) : CALM, a = px - held * vx, b = GRAVITY + py - held * vy;
    const u = vx + a * STEP, v = vy + b * STEP, after = thick * Math.hypot(u, v), [qx, qy] = push ? push(t + STEP, u, v) : CALM;
    const wx = vx + (a + qx - after * u) / 2 * STEP, wy = vy + (b + GRAVITY + qy - after * v) / 2 * STEP;
    x += (vx + wx) / 2 * STEP; y += (vy + wy) / 2 * STEP; vx = wx; vy = wy;
    const k = 4 * i + 4, now = over(x, y, (i + 1) * STEP);
    track[k] = x; track[k + 1] = y; track[k + 2] = vx; track[k + 3] = vy;
    if (y < top) top = y;
    if (before < 0 && now >= 0) time = (i + before / (before - now)) * STEP;
    before = now;
  }
  if (!time) return null; // it never gets there
  const last = Math.ceil(time / STEP) - 1, look = (t, tell) => { const i = clamp(Math.floor(t / STEP), 0, last); return tell(4 * i, t / STEP - i); };
  const along = k => t => look(t, (i, s) => track[i + k] + (track[i + k + 2] + (track[i + k + 6] - track[i + k + 2]) * s / 2) * s * STEP);
  return { time, top, most, x: along(0), y: along(1), v: t => look(t, (i, s) => [2, 3].map(k => track[i + k] + (track[i + k + 4] - track[i + k]) * s)) };
}

/** Tries one speed after another until `shoot` misses by next to nothing. `give` is how much farther a faster one gets. */
function aim(shoot, speed, give) {
  for (let i = 0, last = null; i < AIMS && Math.abs(speed) < HARDEST; i++) {
    const shot = shoot(speed);
    if (!shot || !Number.isFinite(shot.miss)) return null;
    if (Math.abs(shot.miss) < 0.05 && !shot.rough) return shot;
    const found = last && (last.miss - shot.miss) / (speed - last.speed);
    if (found > 0.01 && found < 4) give = found;
    last = shot.rough ? null : { speed, miss: shot.miss };
    speed += shot.miss / give;
  }
  return null;
}

/** How fast something has to go up to get this high, against gravity and air. */
const launch = (height, most) => (height > 0 ? most * Math.sqrt(Math.exp(2 * GRAVITY * height / most ** 2) - 1) : 0);
/** A first guess at the speed that takes it `far` in this time, and how much farther a little more would take it. */
function across(far, time, most) {
  const thick = GRAVITY / most ** 2, speed = Math.sign(far) * (Math.exp(Math.min(thick * Math.abs(far), 6)) - 1) / (thick * time);
  return [speed, time / (1 + thick * Math.abs(speed) * time)];
}
/** About how long it takes to come down through `drop` below the start. */
const lasts = (vy, drop) => (Math.sqrt(Math.max(vy * vy + 2 * GRAVITY * drop, 0)) - vy) / GRAVITY;

/** From p to q, over a highest point or with a given speed up or down at the start. With `rise` it gets there while it still goes up. */
function fall(p, q, most, { apex, start, push, rise }) {
  const high = p[1] - apex;
  let vy = start ?? -launch(high, most);
  if (vy < -HARDEST) return null;
  return aim(vx => {
    const path = soar(p, [vx, vy], most, (x, y) => (rise ? q[1] - y : y - q[1]), push);
    if (!path) return null;
    const short = start === undefined && high > 1 ? high / Math.max(p[1] - path.top, 1) : 1;
    const rough = Math.abs(short - 1) > 0.1; // air and spin act on both directions at once
    if (rough) vy *= Math.sqrt(clamp(short, 0.5, 2));
    return { ...path, miss: q[0] - path.x(path.time), rough };
  }, ...across(q[0] - p[0], lasts(vy, q[1] - p[1]), most));
}
/** The same, seen backwards. */
const mirror = path => path && { time: path.time, most: path.most, x: t => path.x(path.time - t), y: t => path.y(path.time - t), v: t => path.v(path.time - t).map(n => -n) };

/** What a hand does: a path that leaves p at one speed and gets to q at another. `most` counts as soon as the ball is knocked out of it. */
function carry(p, from, q, to, time, most) {
  const along = i => t => { const s = t / time, r = 1 - s; return r * r * (r + 3 * s) * p[i] + r * r * s * time * from[i] + s * s * (3 * r + s) * q[i] - r * s * s * time * to[i]; };
  const path = { time, most, x: along(0), y: along(1), held: true };
  return { ...path, v: t => speed(path, t) };
}
/** Speed along x and y of anything that has a place at any time. */
function speed(part, t) {
  const a = Math.max(t - 1e-4, 0), b = Math.min(t + 1e-4, part.time);
  return [(part.x(b) - part.x(a)) / (b - a), (part.y(b) - part.y(a)) / (b - a)];
}

/**
 * Every style gets the same description of the scene and gives the parts of one flight, or nothing where there is no room for
 * it. `air()` is how fast an ordinary ball of paper falls in the end, `loose()` one which hardly holds together. `spin` is
 * about how far the ball turns, in radians; `near` is how much larger it looks on its way, closer to the viewer.
 */
const WAYS = {
  /** An ordinary throw. */
  toss({ p, q, air, top, fly, between }) {
    return { parts: [fly(p, q, air(), { apex: top - between(40, 230) })], spin: between(2, 9), near: between(0, 0.15) };
  },

  /** As high as the window lets it. */
  lob({ p, q, air, top, sky, fly, between }) {
    if (top - sky < 120) return null;
    return { parts: [fly(p, q, air(), { apex: Math.max(top - between(260, 760), sky - between(0, 40)) })], spin: between(1, 7), near: between(0.1, 0.4) };
  },

  /** Hard and flat. The air takes its speed away, and it dips. Out of the bin it goes straight up to its place. */
  drive({ p, q, ball, back, loose, fly, between }) {
    if (p[1] > q[1] - ball - 60) return null;
    const most = loose(1500, 2600), how = back ? { start: -launch(q[1] - p[1], most) * between(1.01, 1.15), rise: true } : { apex: p[1] - between(2, 24) };
    return { parts: [fly(p, q, most, how)], spin: between(3, 9), near: between(-0.1, 0.05) };
  },

  /** What loosely crumpled paper really does when it is thrown with force: the air stops it, and it drops out of the sky. */
  stall({ p, q, loose, top, sky, fly, between }) {
    return { parts: [fly(p, q, loose(850, 1300), { apex: Math.max(top - between(50, 280), sky) })], spin: between(4, 12), near: between(0, 0.2), tire: 1.5 };
  },

  /** With so much spin that the air turns it off its way: beyond the bin and back, or it floats and comes down late. */
  curve({ p, q, air, top, sky, side, fly, between, rand }) {
    const over = rand() < 0.55, turn = (over ? 1 : -1) * side * between(over ? 1.1 : 0.7, over ? 2.4 : 1.4);
    return { parts: [fly(p, q, air(), { apex: Math.max(top - between(60, 330), sky), push: (t, vx, vy) => { const k = turn / Math.max(Math.abs(turn) * Math.hypot(vx, vy) / GRAVITY, 1); return [-k * vy, k * vx]; } })], spin: between(8, 16), near: over ? between(-0.25, 0) : between(0.2, 0.6) };
  },

  /** The arm goes back first, and then over. */
  windup({ p, q, air, side, top, width, fly, between }) {
    const room = side > 0 ? p[0] : width - p[0];
    if (room < 90) return null;
    const spot = [p[0] - side * Math.min(between(20, 120), room * 0.4), p[1] + between(-110, 50)];
    const thrown = fly(spot, q, air(), { apex: Math.min(top, spot[1]) - between(30, 260) }), out = thrown?.v(0);
    return out && { parts: [carry(p, [-side * between(0, 500), between(-200, 500)], spot, out, Math.min(between(0.26, 0.42), room * 2.5 / Math.hypot(...out)), thrown.most), thrown], spin: between(3, 10), near: between(0, 0.3) };
  },

  /** Tossed up on the spot, caught again, and then thrown. */
  flick({ p, q, air, top, sky, fly, between }) {
    if (p[1] - sky < 60) return null;
    const most = air(), hand = [p[0] + between(-16, 16), p[1] + between(0, 24)], spot = [hand[0] + between(-24, 24), hand[1] + between(10, 50)];
    const up = fly(p, hand, most, { apex: Math.max(p[1] - between(60, 210), sky) }), thrown = fly(spot, q, most, { apex: Math.min(top, spot[1]) - between(30, 240) });
    return up && thrown && { parts: [up, carry(hand, up.v(up.time), spot, thrown.v(0), between(0.1, 0.17), most), thrown], spin: between(3, 11), near: between(0, 0.25) };
  },

  /** So loose that the air it leaves behind pushes it to and fro while it falls. */
  flutter({ p, q, loose, top, sky, fly, between, rand }) {
    const most = loose(900, 1400), beats = between(1.7, 2.6) * TAU, start = rand() * TAU, force = between(0.4, 0.9) * GRAVITY;
    const push = (t, vx, vy) => { const much = force * Math.min((vx * vx + vy * vy) / most ** 2, 1) * Math.sin(beats * t + start), fast = Math.hypot(vx, vy) || 1; return [-vy / fast * much, vx / fast * much]; };
    return { parts: [fly(p, q, most, { apex: Math.max(top - between(90, 460), sky), push })], spin: between(3, 9), near: between(0, 0.3), tire: 1.3 };
  },

  /** Off the side of the window, and down into the bin. */
  bank({ p, q, ball, width, height, back, air, between, sized }) {
    const most = air(), one = between(0.26, 0.6), kept = between(0.2, 0.42), grip = between(0.7, 0.95), hard = between(0.55, 0.9) * HARDEST, right = q[0] > width / 2 ? 1 : -1;
    const way = sized(r => {
      const wall = right > 0 ? width - r : r, vx = right * Math.min(Math.abs(across(wall - p[0], one, most)[0]), hard);
      if ((wall - p[0]) * right < 110 || (wall - q[0]) * right < 14) return null;
      return aim(vy => {
        const first = soar(p, [vx, vy], most, x => (x - wall) * right);
        if (!first) return null;
        const spot = [wall, first.y(first.time)], [hx, hy] = first.v(first.time), second = soar(spot, [-hx * kept, hy * grip], most, x => (q[0] - x) * right);
        return second && { miss: q[1] - second.y(second.time), parts: [first, second], spin: between(3, 10), near: between(-0.1, 0.1), hits: [{ on: 'wall', hard: Math.abs(hx), nx: -right, ny: 0 }] };
      }, -300, one);
    }), hit = way?.parts[1].y(0);
    return hit > ball && hit < (back ? height : q[1]) - ball - 30 ? way : null;
  },

  /** Hard up against the top of the window, and then the long way down. */
  ceiling({ p, q, back, air, between, sized }) {
    const most = air(), more = between(1.15, 1.8), kept = between(0.2, 0.4), grip = between(0.6, 0.95);
    return sized(r => {
      if (p[1] - r < 90 || q[1] - r < (back ? 90 : 200)) return null;
      return hop(p, -launch(p[1] - r, most) * more, r, -1, q, most, kept, grip, { spin: between(3, 10), near: between(-0.1, 0.1) });
    });
  },

  /** Slammed on the floor in front of the bin, and it hops in. */
  skip({ p, q, ball, side, mouth, height, air, between, sized }) {
    if (!mouth) return null;
    const most = air(), kept = between(0.32, 0.5), grip = between(0.55, 0.85), over = between(50, 190);
    return sized(r => {
      const floor = height - r, hit = launch(floor - q[1] + ball + over, most) / kept;
      if (floor - p[1] < 130 || floor - q[1] < 40) return null;
      const way = hop(p, Math.sqrt(Math.max(most ** 2 - (most ** 2 - hit ** 2) * Math.exp(2 * GRAVITY * (floor - p[1]) / most ** 2), 0)), floor, 1, q, most, kept, grip, { spin: between(4, 11), near: between(-0.05, 0.1) });
      return way && (way.parts[1].x(0) - (side > 0 ? mouth.left : mouth.right)) * side < -r ? way : null;
    });
  },

  /** Hits the rim, hops up, perhaps hits the other side too, and falls in after all. */
  rim({ p, q, ball, top, mouth, air, loose, between, rand }) {
    if (!mouth) return null;
    const inset = Math.min(ball * 0.3, (mouth.right - mouth.left) / 6), sides = [mouth.left + inset, mouth.right - inset], y = mouth.y - ball * 0.9, first = rand() < 0.5 ? 0 : 1, most = rand() < 0.6 ? air() : loose(1100, 1700);
    const parts = [fall(p, [sides[first], y], most, { apex: Math.min(top, y) - between(60, 420) })];
    const bounce = to => { const last = parts.at(-1); parts.push(last && fall([last.x(last.time), y], to, most, { start: -last.v(last.time)[1] * between(0.3, 0.5) })); };
    if (rand() < 0.4) bounce([sides[1 - first], y]);
    bounce(q);
    if (!(parts[1]?.time > 0.16)) return null; // it hardly left the rim
    return { parts, spin: between(3, 9), near: between(-0.05, 0.15), hits: parts.slice(0, -1).map((part, i) => ({ on: 'rim', hard: part?.v(part.time)[1], nx: (first ^ i ? -1 : 1) * 0.35, ny: -0.94 })) };
  },

  /** Lands on the rim and runs round it, slower and slower, before it falls in. */
  swirl({ p, q, ball, top, side, mouth, air, loose, between, rand }) {
    if (!mouth) return null;
    const wide = Math.max((mouth.right - mouth.left) / 2 - ball * 0.35, 12), deep = wide * 0.22, centre = [(mouth.left + mouth.right) / 2, mouth.y - ball];
    const time = between(0.7, 1.05), start = (side > 0 ? Math.PI : 0) + between(-0.7, 0.7), turn = (rand() < 0.5 ? -1 : 1) * between(1.1, 2) * TAU;
    const angle = s => start + turn * (1 - Math.max(1 - s, 0) ** 1.7), closer = s => 1 - s * s * s, sunk = s => s ** 5;
    const round = {
      time,
      x: t => { const s = t / time; return centre[0] + (q[0] - centre[0]) * sunk(s) + wide * closer(s) * Math.cos(angle(s)); },
      y: t => { const s = t / time; return centre[1] + (q[1] - centre[1]) * sunk(s) + deep * closer(s) * Math.sin(angle(s)); },
      v: t => speed(round, t),
    };
    const spot = [round.x(0), round.y(0)], come = fall(p, spot, rand() < 0.5 ? air() : loose(1100, 1700), { apex: Math.min(top, spot[1]) - between(10, 240) });
    return come && { parts: [come, { ...round, most: come.most }], spin: between(6, 14), near: between(-0.05, 0.1), hits: [{ on: 'rim', hard: come.v(come.time)[1] * 0.6, nx: side * -0.35, ny: -0.94 }] };
  },
};

/** Down to something level (`way` 1) or up against it (-1), and off again: with a share of its speed away from it, and one along it. */
function hop(p, vy, level, way, q, most, kept, grip, more) {
  const time = lasts(-vy * kept, q[1] - level) + Math.abs(level - p[1]) / Math.abs(vy), [vx, give] = across(q[0] - p[0], time, most);
  return aim(vx => {
    const first = soar(p, [vx, vy], most, (x, y) => (y - level) * way);
    if (!first) return null;
    const [hx, hy] = first.v(first.time), spot = [first.x(first.time), level], second = soar(spot, [hx * grip, -hy * kept], most, (x, y) => y - q[1]);
    return second && { miss: q[0] - second.x(second.time), parts: [first, second], hits: [{ on: 'floor', hard: Math.abs(hy), nx: 0, ny: -way }], ...more };
  }, vx, give);
}

/** The ways to throw a ball. */
export const STYLES = Object.keys(WAYS);
const ARCHES = ['toss', 'lob', 'curve', 'ceiling']; // over the top, more or less: two of these in a row would look the same
const RISING = ['toss', 'lob', 'curve', 'stall', 'flutter']; // and so would two of these on the way back, where all of them end high up
const BOUNCING = ['bank', 'ceiling']; // hits something, which would look wrong backwards: a way back like that is planned from the bin to the page
const INWARD = ['skip', 'rim', 'swirl']; // makes no sense on the way out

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
 * @param {number} [scene.rest] How far it is turned where it lies: played backwards it starts like that and ends at nought.
 * @param {number} [scene.lift] How far off the page it is where it starts.
 * @param {{ left: number, right: number, y: number } | null} [scene.mouth] The opening of the bin, if it has a rim.
 */
export function plan({ from: p, to: q, radius, size, window: [width, height], rand, style, pace = 1, avoid = [], drop, back, rest, lift = 0, mouth }) {
  const ball = radius * size, dx = q[0] - p[0], between = range(rand), fly = back ? (p, q, ...how) => mirror(fall(q, p, ...how)) : fall;
  // The looser a ball, the harder it has to be thrown to get there at all. This is as loose as an arm can manage.
  const effort = most => { const up = launch(Math.max(back ? q[1] - p[1] : 0, 0) + 150, most); return Math.hypot(up, across(dx, lasts(-up, (back ? -1 : 1) * (q[1] - p[1])), most)[0]); };
  let least = 700;
  while (effort(least) > HARDEST * 0.72 && least < 9000) least *= 1.07;
  const loose = (low, high) => between(Math.max(low, least), Math.max(high, least * 1.3));
  const scene = {
    p, q, radius, ball, width, height, mouth, rand, pace, between, fly, drop, back, rest, lift,
    air: () => loose(2300, 4200), // a loose ball and a tight one: 5 to 9 metres per second
    loose,
    side: dx < 0 ? -1 : 1,
    top: Math.min(p[1], q[1] - ball - 20),               // it has to rise above this to come down into the bin
    sky: Math.max(Math.min(radius * 0.6, p[1] - 30), 0), // and may rise this far without leaving the window
    scale: share => 1 + (size - 1) * smooth(share * 1.15),
    /** How large it looks where it hits something depends on when that is, and that on how large it is there. */
    sized: make => { let made = null; for (let i = 0, r = ball; i < 3; i++) { made = make(r); if (!made) return null; const [one, two] = made.parts; r = radius * scene.scale((back ? two : one).time / (one.time + two.time)); } return made; },
  };
  const last = avoid.at(-1), arches = back ? RISING : ARCHES, alike = arches.includes(last) ? arches : [];
  const names = STYLES.filter(name => !(back && INWARD.includes(name)) && !(drop && name === 'drive'));
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  const rank = name => (name === last ? 3 : avoid.includes(name) ? 2 : alike.includes(name) ? 1 : 0); // those to avoid come last
  names.sort((a, b) => rank(a) - rank(b));
  if (WAYS[style] && !(back && INWARD.includes(style))) names.unshift(style);

  for (const name of names) {
    for (let i = 0; i < TRIES; i++) {
      const turned = back && BOUNCING.includes(name), way = WAYS[name](turned ? { ...scene, p: q, q: p } : scene);
      if (turned && way) way.parts = way.parts.map(mirror).reverse();
      if (!way?.parts.every(part => part?.time > 0)) continue;
      const flight = assemble(name, way, scene);
      if (fits(flight)) return flight;
    }
  }
  // From somewhere out of sight, or below a bin in a corner: a plain throw, high enough to clear everything.
  const parts = [fly(p, q, 9000, { apex: scene.top - 70 - 80 * rand() }) ?? { ...carry(p, [dx, -600], q, [dx, 900], 0.8, 9000), held: false }];
  return assemble('toss', { parts, spin: 5, near: 0 }, scene);
}

/** Joins the parts of a flight, and adds what does not depend on the route. */
function assemble(style, { parts, spin, near, tire = 1, hits = [] }, scene) {
  const { p, q, rand, between, scale, pace, back, rest, lift } = scene;
  const whole = parts.reduce((sum, part) => sum + part.time, 0), time = whole / pace;
  const high = between(60, 90), last = parts.at(-1), end = scale(1);
  // It turns evenly in the air and not at all in the hand. Every hit changes how fast, and at times which way.
  const rates = [], turned = [0];
  for (const { held, time: long } of parts) { rates.push(held ? 0 : rates.length ? between(0.5, 1.5) * (hits.length && rand() < 0.3 ? -1 : 1) : 1); turned.push(turned.at(-1) + rates.at(-1) * long / whole); }
  let turn = Math.min(spin, TWIRL / 2 * whole) * (rand() < 0.5 ? -1 : 1);
  if (rest !== undefined) { const all = turn * (tire === 1 ? turned.at(-1) : 1); turn *= (rest + Math.round((all - rest) / TAU) * TAU) / all; } // or its picture in the bin would jump
  /** The share of its turning that is behind it. A loose one turns more and more slowly, whichever way this is played. */
  const spent = (i, left, share) => (tire === 1 ? turned[i] + rates[i] * left / whole : back ? share ** tire : 1 - (1 - share) ** tire);
  const at = now => {
    if (now <= 0) return { x: p[0], y: p[1], z: lift, size: 1, angle: 0, share: 0 };
    const t = Math.min(now * pace, whole), share = t / whole, arch = Math.sin(Math.PI * share);
    let i = 0, left = t;
    while (i < parts.length - 1 && left > parts[i].time) left -= parts[i++].time;
    const angle = turn * spent(i, left, share);
    if (now >= time) return { x: q[0], y: q[1], z: 0, size: end, angle, share };
    return { x: parts[i].x(left), y: parts[i].y(left), z: high * arch + lift * (1 - smooth(share)), size: scale(share) * (1 + near * arch * arch), angle, share };
  };
  const [vx, vy] = last.v(last.time);
  let gone = 0;
  const bounces = hits.map(({ on, hard, nx, ny }, i) => ({ time: ((gone += parts[i].time) && back ? whole - gone : gone) / pace, x: parts[i].x(parts[i].time), on, nx, ny, hard: hard * pace }));
  return complete({
    scene, style, time, size: end, at,
    velocity: { x: vx * pace, y: vy * pace },
    /** How fast it still turns when it arrives, in radians per second. */
    spin: (at(time).angle - at(time - 1e-3).angle) / 1e-3,
    /** What it hits, some seconds after it has started: { time, x, on what, how hard in pixels per second, and which way that throws it back }. */
    bounces,
    /** How fast it would fall in the end, if nothing held it any more some seconds after it has started. */
    most: since => { let left = (back ? time - since : since) * pace, i = 0; while (i < parts.length - 1 && left > parts[i].time) left -= parts[i++].time; return parts[i].most; },
  });
}

/** Adds what follows from the rest of a flight. */
function complete(flight) {
  const { at, time, scene: { back } } = flight;
  let fallen = null;
  return {
    ...flight,
    /** Where it is some seconds after it has started. That is not the same as at() for one that is played backwards. */
    where: back ? since => at(time - since) : at,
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
function fits({ at, time, velocity, scene: { p, q, radius, ball, width, height, mouth, back, pace } }) {
  let clear = false, before = p[1];
  const hand = back ? time : 0, soon = 0.004 / pace, [here, there] = [hand, Math.abs(hand - soon)].map(at);
  if (Math.hypot(there.x - here.x, there.y - here.y) > HARDEST * 0.004) return false;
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

const SOFT = 120;              // slower than this they only brush past each other, in pixels per second
const GRIP = 0.3;              // paper on paper: the share of a hit that it can pass on sideways
const TWIRL = 40;              // radians per second, and no hit makes them turn faster
const FACETS = [0, 1, -1, 2, -2]; // how far from the line between them the paper faces where they touch, in steps of about 17 degrees
const SAVES = 3;               // attempts to catch a ball that was knocked off its way

/**
 * Two balls in the air. If they have met during the last `seconds`, each gets an impulse, one the opposite of the other,
 * and goes on from there with its new speed under the same gravity and in the same air. Returns the two new flights, or
 * null: they have not met, or, which is rare, one of them could not get to its place any more.
 *
 * @param {object} a { flight, now: seconds since it started, radius: at size 1, on average, for paper is not round, mass, sense: 1 if a growing angle is clockwise, or -1 }
 * @param {object} b
 * @param {number} seconds
 * @param {() => number} rand
 */
export function collide(a, b, seconds, rand) {
  /** The way from one to the other some seconds ago, and how much is missing until they touch. */
  const between = ago => {
    const p = a.flight.where(a.now - ago), q = b.flight.where(b.now - ago), x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, far = Math.hypot(x, y, z);
    return { p, q, x, y, z, far, gap: far - a.radius * p.size - b.radius * q.size };
  };
  const now = between(0);
  if (now.gap > 2 * HARDEST * seconds) return null;
  const was = between(seconds);
  let apart = seconds, ago = 0; // two that come out of the bin together may touch from the start
  if (was.gap > 0) {
    // Fast ones may be through each other within a frame, so what counts is where they were closest in it.
    const dx = now.x - was.x, dy = now.y - was.y, dz = now.z - was.z, closest = -(was.x * dx + was.y * dy + was.z * dz) / (dx * dx + dy * dy + dz * dz);
    ago = seconds * (1 - Math.min(closest, 1));
    if (!(closest > 0) || between(ago).gap > 0) return null;
    for (let i = 0; i < 24; i++) { const half = (apart + ago) / 2; if (between(half).gap > 0) apart = half; else ago = half; }
  }

  const { p, q, x, y, z, far } = between(ago), one = motion(a, a.now - ago), other = motion(b, b.now - ago), flat = Math.hypot(x, y);
  if (!one || !other || !flat) return null;
  const vx = one.vx - other.vx, vy = one.vy - other.vy, vz = one.vz - other.vz, nz = z / far, ra = a.radius * p.size, rb = b.radius * q.size;
  const light = 1 / a.mass + 1 / b.mass, chance = range(rand), side = rand() < 0.5 ? -1 : 1;
  // Which facets of the paper meet is up to chance. It is the first pair that lets both of them find their way.
  for (const facet of FACETS) {
    const turn = facet * side * chance(0.24, 0.36), c = Math.cos(turn), s = Math.sin(turn), nx = (x * c - y * s) / far, ny = (x * s + y * c) / far, speed = vx * nx + vy * ny + vz * nz;
    if (speed < SOFT) continue;
    const push = (1 + chance(0.15, 0.4)) * speed / light, tx = -ny * far / flat, ty = nx * far / flat, slip = vx * tx + vy * ty + one.spin * ra + other.spin * rb;
    const rub = clamp(-slip / (3.5 * light), -GRIP * push, GRIP * push), jx = rub * tx - push * nx, jy = rub * ty - push * ny, jz = -push * nz;
    if ((vx + jx * light) * x + (vy + jy * light) * y + (vz + jz * light) * z > 0) continue; // they would still press on
    const first = knocked(a, one, [jx, jy, jz], rub / ra, chance), second = first && knocked(b, other, [-jx, -jy, -jz], rub / rb, chance);
    if (second) return [first, second];
  }
  return null;
}

/** How a ball moves some seconds after it has started: its speed in pixels per second, and its spin, clockwise. Nothing before its last hit, for that cannot be changed any more. */
function motion({ flight: { where, most, time }, sense }, since) {
  const e = 1e-6;
  if (!most(since) || since < e || since > time - e) return null;
  const p = where(since - e), q = where(since + e), rate = key => (q[key] - p[key]) / (2 * e);
  return { since, vx: rate('x'), vy: rate('y'), vz: rate('z'), spin: rate('angle') * sense };
}

/** The flight of a ball after an impulse and a twist, or null if it does not get to its place. */
function knocked({ flight, mass, sense }, { since, vx, vy, vz, spin }, [jx, jy, jz], twist, between) {
  const { scene, time: planned, where: before, bounces } = flight, { p, q, radius, ball, width, mouth, drop, back, pace } = scene;
  const from = before(since), most = flight.most(since), goal = back ? p : q, rate = sense * clamp(spin + 2.5 * twist / mass, -TWIRL, TWIRL); // it is solid: 0.4 m r2
  const inset = mouth ? Math.min(ball * 0.7, (mouth.right - mouth.left) / 2) : radius / 2, [low, high] = back || !(mouth || drop) ? [goal[0], goal[0]] : [(mouth?.left ?? 0) + inset, (mouth?.right ?? width) - inset];
  const here = [from.x, from.y], off = [(vx + jx / mass) / pace, (vy + jy / mass) / pace], much = Math.hypot(jx, jy);
  const fly = aside => soar(here, off, most, (x, y) => y - goal[1], aside && (() => [aside, 0]));

  /** The way it goes from here, if that takes it to its place: all by itself, or bent by its new spin, with no more force than its weight. */
  const alone = () => {
    const free = fly(), end = free?.x(free.time), place = free && clamp(end, low, high), unit = 2 / free?.time ** 2;
    return !free || place === end ? free : aim(far => { const bent = Math.abs(far * unit) < GRAVITY && fly(far * unit); return bent && { ...bent, miss: place - bent.x(bent.time) }; }, place - end, 1);
  };
  /** Otherwise it flies off, somebody catches it a moment later, and throws it where it belongs. */
  const saved = () => {
    const late = between(0.06, 0.16), time = between(0.1, 0.18), above = between(15, 110), lost = soar(here, off, most, (x, y, t) => t - late);
    if (!lost) return null;
    const caught = [lost.x(lost.time), lost.y(lost.time)], fast = lost.v(lost.time), place = [clamp(caught[0], low, high), goal[1]];
    let hand = caught, thrown = null;
    for (let i = 0; i < 3; i++) { // it leaves the hand where an even push takes it, which depends on how fast it has to leave
      if (thrown) hand = caught.map((n, k) => n + (fast[k] + thrown.v(0)[k]) / 2 * time);
      thrown = fall(hand, place, most, { apex: Math.min(hand[1], goal[1]) - above });
      if (!thrown) return null;
    }
    return join([lost, carry(caught, fast, hand, thrown.v(0), time, most), thrown]);
  };

  for (let i = 0; i <= SAVES; i++) {
    const path = i ? saved() : alone();
    if (!path) continue;
    const left = path.time / pace, time = since + left, slower = (planned - since) / left, [ex, ey] = path.v(path.time);
    const all = from.angle + rate * left, bend = back ? (Math.round(all / TAU) * TAU - all) / left ** 2 : 0; // the paper has to arrive the way it is going to lie
    const where = now => {
      if (now < since) return before(now);
      // How large it is follows the old curve, only slower or faster, and so does how near it is, once it has got over the hit.
      const t = Math.min(now - since, left), old = before(since + t * slower);
      return { ...old, x: path.x(t * pace), y: path.y(t * pace), z: old.z + (vz * (1 - slower) + jz / mass) * t * (1 - t / left) ** 2, angle: from.angle + (rate + bend * t) * t };
    };
    const next = complete({
      ...flight, time, at: back ? t => where(time - t) : where, most: now => (now >= since ? most : undefined),
      ...(!back && { velocity: { x: ex * pace, y: ey * pace }, spin: rate }),
      bounces: [...bounces.filter(hit => hit.time <= since), { time: since, x: from.x, on: 'ball', nx: jx / much, ny: jy / much, hard: much / mass / 1.3 }],
    });
    if (fits(next)) return next;
  }
  return null;
}

/** Several parts one after the other, as one. */
function join(parts) {
  const ask = key => t => { let i = 0; while (i < parts.length - 1 && t > parts[i].time) t -= parts[i++].time; return parts[i][key](t); };
  return { time: parts.reduce((sum, part) => sum + part.time, 0), x: ask('x'), y: ask('y'), v: ask('v') };
}
