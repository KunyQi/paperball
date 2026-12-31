// Whether what flies, knocks and falls keeps to the laws, in numbers: node test/physics.mjs
// Speeds and forces are taken from where things are at a given time, not from what the code says about itself.
import { pathToFileURL } from 'node:url';
import { ACTS, BACKS, back as fetch, stage } from '../clear.js';
import { sink, sunk } from '../src/dent.js';
import { GRAVITY, SOLID, STYLES, TWIRL, plan, seen } from '../src/flight.js';
import { Heap, RAYS } from '../src/heap.js';
import { TAU, random, range } from '../src/maths.js';
import { Traffic } from '../src/traffic.js';
import { dice } from '../widgets.js';
import { DESKS } from './variety.mjs';

const E = 1 / 1000; // seconds between two looks at a flight
const FRAME = 1 / 240;
export const HELD = { windup: .43, flick: .2, swirl: 1.06 }; // how long a hand, or the rim it runs round, may have hold of a ball on its way into the bin
export const BENT = ['curve', 'flick', 'flutter']; // the air turns these off their way, by their spin or because they are so loose
const mouth = bin => ({ left: bin.x - 72, right: bin.x + 72, y: bin.y + 6 });

/** Speeds a moment before (`way` -1) or after a time. Its way is smooth on either side of a hit, so three places close together tell, if they all lie before the next one. */
const speeds = (flight, t, way, keys = ['x', 'y']) => {
  const e = Math.min(1e-5, ...flight.bounces.map(hit => (hit.time - t) * way / 3).filter(gap => gap > 1e-9)), [a, b, c] = [0, 1, 2].map(k => flight.where(t + k * e * way));
  return keys.map(k => (4 * b[k] - 3 * a[k] - c[k]) / (2 * e * way));
};

/** Speed, acceleration, turn and spin, clockwise, at every moment in the air but those in which it hits something. The page has the end of a way back. */
function moments({ where, lands: time, bounces, scene: { sense } }) {
  const all = [];
  for (let t = 2 * E, i = 0, p = where(E), q = where(t); t < time - 2 * E; t = ++i * E + 2 * E) {
    const r = where(t + E), vx = (r.x - p.x) / (2 * E), vy = (r.y - p.y) / (2 * E);
    if (!bounces.some(hit => Math.abs(hit.time - t) < 1.01 * E)) all.push({ t, vx, vy, v: Math.hypot(vx, vy), ax: (r.x - 2 * q.x + p.x) / E ** 2, ay: (r.y - 2 * q.y + p.y) / E ** 2, turned: q.angle * sense, spin: (r.angle - p.angle) / (2 * E) * sense });
    p = q; q = r;
  }
  return all;
}

/**
 * What moves a ball, with all the knocks it has had: a force straight down, one against its way, and what is left. The first
 * two are worked out from where nobody holds it, as g and as c times the square of the speed, and have to do for the whole
 * flight. `left` is the most that is left, in weights, and `odd` for how many seconds that is more than a fiftieth of one: from
 * the start until the hand has let go for good, and with the rim from the first such moment to the last.
 * For the bent ones only what is left along the way counts. `across` it the air may push, and `strange` is how far that is from
 * what the spin, or how a loose one is turned just then, makes of it: one law for the whole flight, as a share of a weight. `power`
 * is the one of the speed that the drag really grows with, if the flight has both fast and slow parts, and `most` how long a
 * hand or the rim may hold it: until the flight says that it lets go, and never longer than HELD.
 */
export function forces(flight) {
  const { style, scene: { back, pace = 1 } } = flight, bent = BENT.includes(style), all = moments(flight), held = !back && HELD[style] && Math.min(hand(flight)?.long + 2 * E || Infinity, HELD[style]), late = Math.max(held, all.at(-1).t - .15), free = held ? all.filter(m => (style === 'swirl' ? m.t < .15 : m.t > late)) : all;
  let dy = 0, dd = 0, ay = 0, ad = 0, left = 0, from = held && style !== 'swirl' ? 0 : Infinity, until = -Infinity;
  for (const m of free) { const x = -m.v * m.vx, y = -m.v * m.vy; dy += y; dd += x * x + y * y; ay += m.ay; ad += m.ax * x + m.ay * y; }
  const g = bent ? GRAVITY * pace ** 2 : (ay * dd - ad * dy) / (free.length * dd - dy * dy), c = (ad - g * dy) / dd;
  for (const m of all) {
    const x = m.ax + c * m.v * m.vx, y = m.ay - g + c * m.v * m.vy, more = (bent ? Math.abs(x * m.vx + y * m.vy) / m.v : Math.hypot(x, y)) / g;
    m.aside = (y * m.vx - x * m.vy) / m.v / g;
    if (more > .02) { from = Math.min(from, m.t); until = m.t; }
    if (!held || more <= .02) left = Math.max(left, more);
  }
  const own = held ? all.filter(m => m.t > until) : all, across = bent ? Math.max(...own.map(m => Math.abs(m.aside))) : 0; // from here on nobody holds it any more
  const dots = free.map(m => [Math.log(m.v), Math.log(-(m.ax * m.vx + (m.ay - g) * m.vy) / m.v)]).filter(([, drag]) => drag > Math.log(300)), mean = i => dots.reduce((sum, dot) => sum + dot[i], 0) / dots.length, [u, w] = [mean(0), mean(1)];
  const wide = Math.max(...dots.map(dot => dot[0])) - Math.min(...dots.map(dot => dot[0])), power = wide > .4 ? dots.reduce((sum, [a, b]) => sum + (a - u) * (b - w), 0) / dots.reduce((sum, [a]) => sum + (a - u) ** 2, 0) : null;
  return { style, g, c, odd: Math.max(until - from + E, 0), left, most: held || 0, across, strange: style === 'curve' || style === 'flick' ? spun(own, g) : style === 'flutter' ? swayed(all, c / g) : 0, power };
}

/** How far the push across its way is from one that grows with spin and speed, and is never more than its weight. How well the air takes hold is up to the ball, but it does not change on the way. */
function spun(all, g) {
  const push = (hold, m) => { const n = hold * m.spin * m.v / g; return n / (1 + n ** 4) ** .25; };
  const told = all.filter(m => Math.abs(m.spin) > .5 && Math.abs(m.aside) > .1 && Math.abs(m.aside) < .9).map(m => m.aside / (1 - m.aside ** 4) ** .25 * g / m.v / m.spin).sort((a, b) => a - b);
  return told.length ? Math.max(...all.map(m => Math.abs(push(told[told.length >> 1], m) - m.aside))) : 0;
}

/** The same for a loose one: it is pushed towards one side of itself, wherever that points just then, as well as that lies across its way. */
function swayed(all, slow) {
  let ss = 0, sc = 0, cc = 0, sy = 0, cy = 0;
  const parts = all.map(m => { const reach = Math.min(m.v * m.v * slow, 1), beside = m.turned - Math.atan2(m.vy, m.vx); return [reach * Math.sin(beside), reach * Math.cos(beside), m.aside]; });
  for (const [s, k, aside] of parts) { ss += s * s; sc += s * k; cc += k * k; sy += s * aside; cy += k * aside; }
  const d = ss * cc - sc * sc, a = (sy * cc - cy * sc) / d, b = (cy * ss - sy * sc) / d;
  return Math.max(...parts.map(([s, k, aside]) => Math.abs(aside - a * s - b * k)));
}

/**
 * How the page stops one that comes home: `far` and `long` it skids, in pixels and seconds, with a `brake` of [least, most]
 * times its weight, which works `bent` by so many degrees beside its way, at most. `jump` is how much its speed and `turn` how
 * much its spin changes as it touches down, `faster` whether it ever gets faster again, `rest` how fast it still is in the
 * end, all in pixels or radians per second, `off` how far from its place that is, and `tilt` how far from upright.
 */
export function skid({ where, lands, time, bounces, scene: { p, pace } }) {
  const flight = { where, bounces }, before = speeds(flight, lands, -1, ['x', 'y', 'angle']), after = speeds(flight, lands, 1, ['x', 'y', 'angle']), from = where(lands), to = where(time), e = Math.min(E, (time - lands) / 8);
  let bent = 0, faster = 0, least = Infinity, most = 0, last = Math.hypot(...after.slice(0, 2));
  for (let t = lands + e; t < time - e; t += e) {
    const [a, b, c] = [t - e, t, t + e].map(where), u = (c.x - a.x) / (2 * e), v = (c.y - a.y) / (2 * e), x = (c.x - 2 * b.x + a.x) / e ** 2, y = (c.y - 2 * b.y + a.y) / e ** 2, fast = Math.hypot(u, v), brake = Math.hypot(x, y) / GRAVITY / pace ** 2;
    least = Math.min(least, brake); most = Math.max(most, brake); faster = Math.max(faster, fast - last); last = fast;
    bent = Math.max(bent, Math.acos(Math.min(-(x * u + y * v) / fast / Math.hypot(x, y), 1)) * 57.3);
  }
  return { far: Math.hypot(to.x - from.x, to.y - from.y), long: time - lands, brake: [least, most], bent, faster, jump: Math.hypot(after[0] - before[0], after[1] - before[1]), turn: Math.abs(after[2] - before[2]), rest: Math.hypot(...speeds(flight, time, -1)), off: Math.hypot(to.x - p[0], to.y - p[1]), tilt: Math.abs(to.angle - Math.round(to.angle / TAU) * TAU), fast: Math.hypot(before[0], before[1]) };
}

/** What a hand does before it lets go: for how long, how far it moves on the screen, and how fast it is then. Null if there is none. */
export function hand(flight) {
  const { style, where } = flight, first = !flight.scene.back && style !== 'swirl' && HELD[style] && flight.legs.findIndex(leg => !leg.path.held);
  if (!first) return null;
  const long = flight.legs[first].from;
  let way = 0;
  for (let t = 0; t < long; t += E) { const a = where(t), b = where(Math.min(t + E, long)); way += Math.hypot(b.x - a.x, b.y - a.y); }
  return { long, way, fast: Math.hypot(...speeds(flight, long, 1)) };
}

/** Throws of every style from every place of both desks, there or back. */
export function throws(back, each = 6) {
  const all = [], pick = random(7);
  for (const { window, bin, from } of DESKS) for (const p of from) for (const style of STYLES) for (let i = 0; i < each; i++) {
    const radius = 38 + pick() * 30;
    all.push(plan({ from: p, to: [bin.x + (pick() - .5) * 54, bin.y], radius, size: (30 + pick() * 14) / radius, window, mouth: mouth(bin), rand: random(all.length + 1), style, back }));
  }
  return all;
}

/**
 * What each hit against the window or the rim does: how much of the speed is left straight `away` from what is hit, and in
 * `all`. `touch` is how far the middle is from there, as a share of its radius, and `off` by how much its spin afterwards is not
 * the one that the push along the edge gives it, in radians per second. One that runs round the rim does not bounce.
 */
export const rebounds = flight => flight.bounces.filter(({ on }) => flight.style !== 'swirl' && on !== 'ball').map(({ time, on }) => {
  const { round, sense, mouth, width: w, height: h, pace } = flight.scene, { x, y, size } = flight.where(time), r = round * size, [a, b, c] = speeds(flight, time, -1, ['x', 'y', 'angle']), [u, v, turn] = speeds(flight, time, 1, ['x', 'y', 'angle']);
  const edge = on === 'wall' ? [x < w / 2 ? 0 : w, y] : on === 'rim' ? [x < (mouth.left + mouth.right) / 2 ? mouth.left : mouth.right, mouth.y] : [x, y < h / 2 ? 0 : h], far = Math.hypot(x - edge[0], y - edge[1]), nx = (x - edge[0]) / far, ny = (y - edge[1]) / far;
  const spin = c * sense + SOLID * (ny * (u - a) - nx * (v - b)) / r, most = TWIRL * pace;
  return { style: flight.style, away: -(u * nx + v * ny) / (a * nx + b * ny), all: Math.hypot(u, v) / Math.hypot(a, b), touch: far / r, off: Math.abs(turn * sense - Math.min(Math.max(spin, -most), most)) };
});

const SCREENS = [[2560, 1300, 23], [1600, 900, 15], [390, 844, 11]];
const CRUMPLING = .6, FINISHED = .12, SOON = .05, OPEN = .4; // seconds before it is thrown from which on the others know of a ball, from which on it looks like one, for which it hangs there after that, and after which it lies flat again
const LOOK = .07; // milliseconds that pass at every look at the clock, about what one throw takes on an ordinary machine
/** Does something with a clock that goes on by the same steps on every machine, so that it comes out the same everywhere. */
function evenly(what) { const { now } = performance; let time = 0; performance.now = () => (time += LOOK); try { return what(); } finally { performance.now = now; } }

/**
 * A whole desk that is cleared into the bin, comes back out of it, falls off the page, or goes to places of its own, planned
 * as in the page: every frame those who have to wait share so many milliseconds. Tells about every ball its flight and start,
 * how long it has waited, how often it got a flight `anew` because somebody is going to hit it, and `changed`: the most by
 * which such a new one was off the old one before the knock that it is about. It is the same on every machine, unless it is
 * to be `timed`: then `frames` says how many milliseconds went by in each frame in which somebody waited.
 */
export const crowd = (kind, seed, options = {}) => (options.timed ? plot(kind, seed, options) : evenly(() => plot(kind, seed, options)));
function plot(kind, seed, { spend = 1.04, pace, stills = true, fixed = () => false, screen = SCREENS[seed % 3] } = {}) {
  const [w, h, count] = screen, rand = random(seed), between = range(rand), roll = dice(seed), wide = w < 500 ? 124 : w < 2000 ? 168 : 220, u = wide / 168, bin = { x: w - 32 - wide / 2, y: h - 18 - 164 * u }, back = kind === 'back';
  const rim = kind === 'bin' || back ? { left: bin.x - 76 * u, right: bin.x + 76 * u, y: bin.y } : undefined, traffic = new Traffic(), latest = [];
  const pieces = Array.from({ length: count }, () => { const long = Math.min(between(130, 480), w * .9), high = between(60, 250); return { x: between(0, w - long), y: between(0, h - high), w: long, h: high }; });
  const { act, cues } = back ? fetch({ act: BACKS[seed % BACKS.length], pieces, bin, roll }) : stage({ act: ACTS[seed % ACTS.length], pieces, bin, roll });
  const queue = cues.map(({ piece, at, flight }, i) => {
    const { x, y, w: long, h: high } = pieces[piece], round = Math.sqrt(long * high) * between(.1, .15), radius = round / between(.4, .85), size = Math.min(1, between(14, 20) * u ** .5 / round), from = [x + long / 2, y + high / 2];
    const to = kind === 'drop' ? [Math.min(Math.max(from[0] + between(-200, 200), radius), w - radius), h + radius * 1.4] : kind === 'place' ? [between(.1, .9) * w, h * between(.6, .9)] : [bin.x + between(-26, 26) * u, bin.y + 2];
    const own = random(seed * 1000 + i), still = fixed(i);
    const scene = () => ({ from, to, radius, round, size, window: [w, h], rand: still ? random(seed * 1000 + i) : own, style: flight, pace: pace?.(i), avoid: still ? undefined : latest.slice(-3), drop: kind === 'drop', back, rest: back ? between(-3, 3) : undefined, lift: Math.min(60, Math.hypot(long, high) / 4), mouth: rim });
    const given = scene();
    return { at: at / 1000 + (back ? 0 : .7 * between(.86, 1.2)), body: { radius: round, mass: long * high, sense: rand() < .5 ? 1 : -1, fixed: still }, scene: () => Object.assign(scene(), { rest: given.rest }), from, to, rim, kind, window: [w, h], anew: 0, changed: 0, asked: 0 };
  }).sort((a, b) => a.at - b.at);
  const balls = [], frames = [];
  let soon = back || !stills ? queue.length : 0;
  for (let now = queue[0].at - (back ? 0 : CRUMPLING), waiting = [], next = 0; next < queue.length || waiting.length; now += FRAME) {
    for (; queue[soon]?.at - CRUMPLING <= now; soon++) { const { body, from, at, scene } = queue[soon]; traffic.still(body, queue[soon].hand = seen({ x: from[0], y: from[1], z: scene().lift }, [w, h]), at - FINISHED, at + SOON); }
    while (next < queue.length && queue[next].at <= now) waiting.push(queue[next++]);
    for (const { body } of balls) if (body.flight && !body.gone && now >= body.start + body.flight.time + (back ? OPEN : 0)) { body.gone = true; traffic.leave(body, now); }
    const begun = performance.now(), end = begun + spend, line = waiting;
    for (const [i, ball] of line.entries()) {
      const left = end - performance.now(), were = balls.map(({ body }) => body.flight);
      if (i && left <= 0) break;
      ball.asked++;
      if (!traffic.admit(ball.body, ball.scene(), now, Math.max(left, 0) / (line.length - i))) continue;
      waiting = waiting.filter(one => one !== ball);
      ball.wait = now - ball.at;
      latest.push(ball.body.flight.style);
      balls.forEach((other, k) => { const was = were[k], { flight, start } = other.body; if (flight !== was) { other.anew++; other.changed = Math.max(other.changed, differ(was, flight, now - start)); } });
      balls.push(ball);
    }
    if (line.length) frames.push(performance.now() - begun);
  }
  return { kind, act, seed, window: [w, h], balls, frames, long: Math.max(...balls.map(({ body }) => body.start + body.flight.time)) - Math.min(...balls.map(({ body }) => body.start)) };
}

/** By how many pixels a flight differs from the one it replaces, up to the first knock in which they differ. That must not have happened yet. */
function differ(was, flight, now) {
  const from = i => [was.bounces[i]?.time, flight.bounces[i]?.time], i = [...was.bounces, ...flight.bounces, 0].findIndex((_, i) => from(i)[0] !== from(i)[1]), until = Math.min(...from(i).filter(t => t !== undefined));
  if (until < now) return Infinity;
  let most = 0;
  for (let t = 0; t < until; t += FRAME) { const a = was.where(t), b = flight.where(t); most = Math.max(most, Math.hypot(a.x - b.x, a.y - b.y, a.size - b.size, a.angle - b.angle)); }
  return most;
}

/** Every knock in a crowd: what it did to momentum, to all that turns, and to energy, and how the two pushed each other. */
export function knocks({ kind, balls }) {
  const found = [];
  for (const [i, a] of balls.entries()) for (const hit of a.body.flight.bounces) if (hit.on === 'ball') {
    const at = a.body.start + hit.time, b = balls.find((b, j) => j !== i && b.body.flight.bounces.some(other => other.on === 'ball' && Math.abs(b.body.start + other.time - at) < 1e-9));
    if (b && balls.indexOf(b) < i) continue;
    if (!b) { found.push({ kind, alone: true }); continue; }
    const pair = [a, b].map(({ body }) => {
      const t = at - body.start, { x, y, size } = body.flight.where(t), r = body.radius * size, [before, after] = [-1, 1].map(way => { const [u, v, turn] = speeds(body.flight, t, way, ['x', 'y', 'angle']); return { u, v, turn: turn * body.sense }; });
      return { x, y, r, mass: body.mass, inertia: .4 * body.mass * r * r, before, after, pace: body.flight.scene.pace };
    }), [p, q] = pair, far = Math.hypot(q.x - p.x, q.y - p.y), nx = (q.x - p.x) / far, ny = (q.y - p.y) / far;
    const sum = what => what(p) + what(q), change = what => sum(ball => what(ball.after, ball)) - sum(ball => what(ball.before, ball)), px = p.mass * (p.before.u - p.after.u), py = p.mass * (p.before.v - p.after.v), push = Math.hypot(px, py);
    const along = when => ((p[when].u - q[when].u) * px + (p[when].v - q[when].v) * py) / push, skin = when => along(when) + (p[when].turn * p.r + q[when].turn * q.r) * (py * nx - px * ny) / push, energy = when => sum(({ mass, inertia, [when]: { u, v, turn } }) => mass * (u * u + v * v) + inertia * turn * turn);
    found.push({
      kind, at, x: p.x, y: p.y, hard: push / Math.min(p.mass, q.mass), lost: Math.hypot(change((v, ball) => ball.mass * v.u), change((v, ball) => ball.mass * v.v)) / push,
      twist: Math.abs(change((v, ball) => ball.mass * ((ball.x - p.x) * v.v - (ball.y - p.y) * v.u) + ball.inertia * v.turn)) / push / (p.r + q.r), // about the middle of one of them, and so about any place, for the momentum is the same
      energy: energy('after') / energy('before'), give: -along('after') / along('before'), skin: -skin('after') / skin('before'), slant: Math.abs((py * nx - px * ny) / (px * nx + py * ny)), touch: far / (p.r + q.r),
      fast: Math.max(...pair.map(({ after, pace }) => Math.hypot(after.u, after.v) / pace)), spin: Math.max(...pair.map(({ after, pace }) => Math.abs(after.turn) / pace)),
    });
  }
  return found;
}

/** How near the middles of two in the air ever come to each other in any frame, as a share of their two radii. */
export function nearest({ balls }) {
  let least = Infinity;
  balls.forEach(({ body: a }, i) => balls.slice(0, i).forEach(({ body: b }) => {
    for (let t = Math.max(a.start, b.start), end = Math.min(a.start + a.flight.time, b.start + b.flight.time); t < end; t += FRAME) {
      const p = a.flight.where(t - a.start), q = b.flight.where(t - b.start);
      least = Math.min(least, Math.hypot(p.x - q.x, p.y - q.y) / (a.radius * p.size + b.radius * q.size));
    }
  }));
  return least;
}

/** Who flies through a ball that is not in the air: one that is finished in a hand, or has just come down on the page and does not lie flat yet. With how long the one that did had waited, and how near their middles came, as a share of their two radii. */
export function through({ balls }) {
  const found = [];
  for (const { body: a, wait } of balls) for (const { body: b, hand, at } of balls) if (a !== b) for (const [from, to, still] of [hand && [at - FINISHED, b.start, hand], b.flight.lands < b.flight.time && [b.start + b.flight.time, b.start + b.flight.time + .1, b.flight.where(b.flight.time)]].filter(Boolean)) {
    let near = Infinity, apart = false;
    for (let t = Math.max(from, a.start); t < Math.min(to, a.start + a.flight.lands); t += FRAME) {
      const { x, y, size } = a.flight.where(t - a.start), share = Math.hypot(x - still.x, y - still.y) / (a.radius * size + b.radius * still.size);
      apart ||= share >= .98;
      if (apart) near = Math.min(near, share);
    }
    if (near < .98) found.push({ near, wait, on: still === hand ? 'hand' : 'page' });
  }
  return found;
}

/** By how many pixels a ball misses its home: the opening of the bin from above, the bottom of the window, or a place of its own. */
export function missed({ body: { flight }, kind, from, to, rim, window }) {
  const { x, y } = flight.where(flight.time), [, v] = speeds(flight, flight.time, -1), hit = flight.bounces.some(({ on }) => on === 'ball');
  if (kind === 'back') { const home = seen({ x: from[0], y: from[1], z: flight.scene.lift }, window); return Math.hypot(x - home.x, y - home.y); }
  if (kind === 'place' || !hit) return Math.hypot(x - to[0], y - to[1]);
  return Math.abs(y - to[1]) + (v > 0 ? 0 : Infinity) + (rim ? Math.max(rim.left - x, x - rim.right, 0) : Math.max(-x, x - window[0], 0));
}

const TICK = 1 / 120; // seconds between two pictures of a film
const LET = { windup: .43, flick: .2 }; // seconds after which the hand is sure to have let go of a ball that is thrown like that
/**
 * What a film of a real page shows, which is only where every ball was in each picture, and how large. What moves a ball is
 * taken from three pictures at a time: gravity and an air that holds it back with the square of its speed have to do for that,
 * unless it touches something just then. Tells about all of them `free`: the most that was left between two hits, in weights,
 * `led`: the pictures in which it was more than a twentieth and nothing there to touch, `pushes`: for each time some of them
 * hit each other, how hard and how much of that went to one side only, `nearest`: as above, `twice`: pictures in which one is
 * seen in two places, or in none, `steady`: the step over the rim on its way out as a share of the ones before and after it,
 * `waits` in seconds, `short`: how many pixels before its place one touches the page, and `beside`: how many it is off that once it lies still.
 */
export function judge({ frames, view: [w, h], rim: [left, right, top], papers }) {
  const found = { free: 0, led: [], pushes: [], nearest: Infinity, twice: [], steady: [], waits: [], short: [], beside: [], knocks: { flying: 0, returning: 0 } }, kicks = new Map(), air = ball => !!ball?.drawn && (ball.state === 'flying' || ball.state === 'returning'), at = (k, i) => frames[k]?.balls[i];
  const far = ([a, b], [c, d]) => Math.hypot(a - c, b - d), seen = ball => ball?.drawn ?? ball?.lies, middle = (left + right) / 2;
  papers.forEach((paper, i) => {
    const mine = frames.map(({ balls }) => balls[i]), first = mine.findIndex(air), last = mine.findLastIndex(air);
    for (const [k, ball] of mine.entries()) if (k >= first && k <= last && !ball.drawn === !ball.lies) found.twice.push(`${i} in picture ${k}`);
    for (const phase of ['crumpling', 'landed']) found.waits.push(mine.filter(ball => ball?.waits && ball.state === phase).length * TICK);
    const out = mine.findIndex(ball => ball?.state === 'returning'), step = k => { const [a, b] = [mine[k], mine[k - 1]].map(seen); return a && b ? far(a, b) : 0; }, down = mine.filter(ball => ball?.state === 'unfolding').map(({ down: { x, y } }) => Math.hypot(x - paper.x, y - paper.y));
    found.steady.push(step(out) / (Math.max(step(out - 1), step(out + 1)) || 1));
    found.short.push(down[0]);
    found.beside.push(down.at(-1));
    for (const phase of ['flying', 'returning']) {
      const all = [], hold = m => phase === 'flying' && (m.style === 'swirl' ? Math.abs(m.at[0] - middle) < right - middle + m.at[2] && m.at[1] > top - 3 * m.at[2] : m.t < (LET[m.style] ?? 0)), from = mine.findIndex(ball => ball?.state === phase);
      for (let k = from + 1; mine[k + 1]?.state === phase; k++) {
        const three = [k - 1, k, k + 1].map(k => mine[k].drawn), [a, b, c] = three;
        if (!three.every(Boolean)) continue;
        const u = (c[0] - a[0]) / 2 / TICK, v = (c[1] - a[1]) / 2 / TICK, x = (c[0] - 2 * b[0] + a[0]) / TICK ** 2, y = (c[1] - 2 * b[1] + a[1]) / TICK ** 2 - GRAVITY, fast = Math.hypot(u, v);
        all.push({ i, k, t: (k - from) * TICK, at: b, style: mine[k].style, u, v, x, y, fast, step: Math.max(far(a, b), far(b, c)) });
      }
      const free = all.filter(m => !hold(m)), drags = free.filter(m => m.fast > 500).map(m => -(m.x * m.u + m.y * m.v) / m.fast ** 3).sort((a, b) => a - b), drag = drags[drags.length >> 1] ?? 0;
      for (const m of free) {
        m.x += drag * m.fast * m.u; m.y += drag * m.fast * m.v;
        // Where the air stops it at once, three pictures are a little too few to tell.
        const along = (m.x * m.u + m.y * m.v) / m.fast, across = Math.abs(m.y * m.u - m.x * m.v) / m.fast, left = Math.hypot(along, BENT.includes(m.style) ? Math.max(across - GRAVITY, 0) : across) / GRAVITY;
        if (left > .05 + .004 * drag * m.fast ** 2 / GRAVITY) kicks.set(`${m.k} ${i}`, m); else m.left = left;
      }
      for (const { k, left = 0 } of free) if (![k - 1, k + 1].some(k => kicks.has(`${k} ${i}`))) found.free = Math.max(found.free, left);
    }
  });
  frames.forEach(({ balls }) => balls.forEach((a, i) => balls.slice(0, i).forEach(b => { if (air(a) && air(b)) found.nearest = Math.min(found.nearest, far(a.drawn, b.drawn) / (a.drawn[2] + b.drawn[2])); })));
  // Whatever is left over has to be a hit. That is over in no time, so it shows in two times three pictures, and it takes something to hit:
  // a wall with its farthest corner, or another ball, which may have come and gone between two pictures.
  const near = 3, wall = ({ at: [x, y, , corner], step }) => Math.min(x, w - x, y, h - y, far([x, y], [left, top]), far([x, y], [right, top])) < corner + step + near;
  const touches = ({ i, k }) => papers.map((_, j) => j).filter(j => {
    const both = j !== i ? [k - 1, k, k + 1].map(k => [at(k, i), at(k, j)]).filter(pair => pair.every(air)).map(pair => pair.map(ball => ball.drawn)) : [], off = both.map(([a, b]) => [a[0] - b[0], a[1] - b[1]]), step = Math.max(0, ...off.slice(1).map((o, n) => far(o, off[n])));
    return both.some(([a, b]) => far(a, b) < a[2] + b[2] + near + step * .6);
  });
  const done = new Set();
  for (const [key, first] of kicks) {
    if (done.has(key)) continue;
    const all = [], next = [first]; let hard = false; // everything that belongs to the same hit: one after the other, or one against the other
    done.add(key);
    while (next.length) {
      const m = next.pop(), by = touches(m);
      all.push(m); hard ||= wall(m);
      if (!by.length && !wall(m)) found.led.push(`${m.i} in picture ${m.k}, ${m.style}, by ${(Math.hypot(m.x, m.y) / GRAVITY).toFixed(2)}`);
      for (const k of [m.k - 1, m.k, m.k + 1]) for (const j of [m.i, ...by]) { const other = `${k} ${j}`; if (kicks.has(other) && !done.has(other)) { done.add(other); next.push(kicks.get(other)); } }
    }
    const given = new Map(), many = new Set(all.map(m => m.i));
    for (const { i, x, y } of all) { const [a, b] = given.get(i) ?? [0, 0], mass = papers[i].w * papers[i].h * TICK; given.set(i, [a + x * mass, b + y * mass]); }
    if (hard || many.size < 2) continue;
    const list = [...given.values()], sum = list.reduce((sum, push) => sum + Math.hypot(...push), 0);
    found.knocks[at(first.k, first.i).state] += many.size - 1;
    found.pushes.push({ hard: sum / 2 / Math.min(...[...many].map(i => papers[i].w * papers[i].h)), lost: Math.hypot(list.reduce((sum, [x]) => sum + x, 0), list.reduce((sum, [, y]) => sum + y, 0)) / sum, many: many.size, long: all.length / many.size });
  }
  return found;
}

/** The outline of a ball that is not round. `mirror` turns it over. */
const uneven = (r, rand, mirror) => { const bumps = [rand() * 6, rand() * 6], out = i => r * (.75 + .15 * Math.sin(i / RAYS * 4 * Math.PI + bumps[0]) + .1 * Math.sin(i / RAYS * 6 * Math.PI + bumps[1])); return Array.from({ length: RAYS }, (_, i) => out(mirror ? RAYS * 1.5 - i : i)); };

/** Two balls of the heap that meet high above the bin, where nothing pulls them: how much momentum, spin included, and energy is there afterwards, and how much one has given to the other. Null if they did not meet in the open. */
export function bump(seed) {
  const heap = Object.assign(new Heap(), { pull: 0 }), rand = random(seed), between = range(rand);
  const pair = [[-4000, 1], [-3920, -1]].map(([y, way]) => { const r = between(18, 34); return { x: 84 + between(-10, 10), y, vx: between(-60, 60), vy: way * between(200, 1500), r, angle: between(0, 6), spin: between(-12, 12), outline: uneven(r, rand) }; });
  pair.forEach(b => heap.add(b));
  const sum = what => what(pair[0]) + what(pair[1]), tell = () => [sum(b => b.mass * b.vx), sum(b => b.mass * b.vy), sum(b => b.mass * ((b.x - 84) * b.vy - (b.y + 3960) * b.vx) + b.inertia * b.spin), sum(b => b.mass * (b.vx ** 2 + b.vy ** 2) + b.inertia * b.spin ** 2)];
  const [x, y, turn, energy] = tell(), whole = sum(b => b.mass * Math.hypot(b.vx, b.vy)), was = pair[0].vy * pair[0].mass;
  for (let i = 0, met = false; i < 60 && !(met && !pair[0].felt.size); i++) { // until they have parted
    heap.tick();
    met ||= pair[0].felt.size > 0;
    if (pair.some(b => [...b.felt.keys()].some(by => !pair.includes(by)))) return null; // a wall was in the way
  }
  const [x1, y1, turn1, energy1] = tell();
  const given = Math.abs(pair[0].vy * pair[0].mass - was) / whole;
  return given && { lost: Math.hypot(x1 - x, y1 - y) / whole, twist: Math.abs(turn1 - turn) / whole / 25, energy: energy1 / energy, given };
}

/** How far the bin leans at its first swing, in degrees, when a ball flies against its left (-1) or right (1) side from within, or hits the rim there from without. */
export function tip(side, seed, without) {
  const heap = new Heap(), rand = random(seed), between = range(rand), r = between(18, 34), speed = between(700, 2200);
  if (without) heap.strike(84 + side * 76, 24, -side * speed * 2, 0);
  else heap.add({ x: 84 + side * 20, y: 70, vx: side * speed, vy: 0, r, angle: 0, spin: 0, outline: uneven(r, rand, side > 0) });
  let far = 0;
  for (let i = 0; i < 48 && !(Math.abs(far) > .01 && Math.sign(heap.lean) !== Math.sign(far)); i++) { heap.pass(1 / 240 + 1e-9); if (Math.abs(heap.lean) > Math.abs(far)) far = heap.lean; }
  return far;
}

/** How fast a ball falls inside the bin, in the open, after a tenth of a second, as a share of what gravity alone would give it. In this air it could fall no faster than `most`. */
export function drop(most, vy = 0) {
  const heap = new Heap(), ball = { x: 84, y: -300, vx: 0, vy, most, r: 30, angle: 0, spin: 0, outline: uneven(30, random(1)) };
  heap.add(ball);
  for (let i = 0; i < 24; i++) heap.tick();
  return ball.vy / (vy + 460);
}

/** The dent that a blow makes: how deep and when it is deepest, when it has sprung back, how much is left just before 0.3 s and after, and how far sink(), which goes from step to step, is off. */
export function dent(blow) {
  const at = Array.from({ length: 3001 }, (_, i) => sunk(blow, i / 1e4)), deep = Math.max(...at), when = at.indexOf(deep), body = { sx: 0, sy: 0, su: 0, sv: 0 };
  let off = 0;
  for (let i = 0; i < 72; i++) { sink(body, i ? 0 : -blow, 0, 1 / 960); for (let k = 1; k < 4; k++) sink(body, 0, 0, 1 / 960); off = Math.max(off, Math.abs(body.sx - sunk(blow, (i + 1) / 240))); }
  return { first: at[0], deep, when: when / 1e4, back: at.findIndex((v, i) => i > when && v <= 0) / 1e4, left: Math.abs(at[2990]) / deep, after: Math.max(...[.3, .31, .5, 9].map(t => Math.abs(sunk(blow, t)))), off: off / deep };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = (list, share) => list.slice().sort((a, b) => a - b)[Math.floor((list.length - 1) * share)] ?? NaN, slides = list => `skids ${show(list.map(s => s.far), 0)} px in ${show(list.map(s => s.long), 3)} s, braked with ${Math.min(...list.map(s => s.brake[0])).toFixed(1)} to ${most(list.map(s => s.brake[1])).toFixed(1)} weights, up to ${most(list.map(s => s.bent)).toFixed(1)} degrees beside its way | jumps by ${most(list.map(s => s.jump)).toExponential(1)} px/s and ${most(list.map(s => s.turn)).toExponential(1)} rad/s | faster by ${most(list.map(s => s.faster)).toExponential(1)} | in the end ${most(list.map(s => s.rest)).toExponential(1)} px/s, ${most(list.map(s => s.off)).toExponential(1)} px off, turned by up to ${most(list.map(s => s.tilt)).toFixed(2)}`, show = (list, digits = 2) => `${at(list, 0).toFixed(digits)} to ${at(list, 1).toFixed(digits)}, half below ${at(list, .5).toFixed(digits)}`, most = list => Math.max(...list), line = (name, text) => console.log(name.padEnd(16), text);
  for (const back of [false, true]) for (const style of STYLES) {
    const all = throws(back).filter(f => f.style === style), told = all.map(forces), hits = all.flatMap(rebounds), powers = told.map(f => f.power).filter(Boolean), hands = all.map(hand).filter(Boolean), skids = back ? all.map(skid) : [];
    if (all.length) line(`${style}${back ? ', back' : ''}`, `gravity ${show(told.map(f => f.g), 0)} | drag grows with the power ${powers.length ? show(powers) : '-'} | held for ${show(told.map(f => f.odd))} s | left ${most(told.map(f => f.left)).toFixed(4)} weights${BENT.includes(style) ? ` | bent by ${show(told.map(f => f.across))} weights, ${most(told.map(f => f.strange)).toFixed(3)} off its law` : ''}${hits.length ? ` | keeps ${show(hits.map(h => h.away))} away, ${show(hits.map(h => h.all))} in all, touches at ${show(hits.map(h => h.touch), 4)} of its radius, spin off by ${most(hits.map(h => h.off)).toExponential(1)}` : ''}`);
    if (hands.length) line('', `in the hand for ${show(hands.map(h => h.long))} s and ${show(hands.map(h => h.way), 0)} px, leaves it with ${show(hands.map(h => h.fast), 0)} px/s`);
    if (skids.length) line('', slides(skids));
  }
  crowd('bin', 1, { timed: true }); crowd('back', 2, { timed: true }); // so that the code is warm, as it is in a page after a few throws
  for (const [kind, count] of [['bin', 42], ['back', 42], ['drop', 9], ['place', 9]]) {
    const crowds = Array.from({ length: count }, (_, i) => crowd(kind, i + 1, { timed: true })), balls = crowds.flatMap(c => c.balls), told = balls.map(({ body }) => forces(body.flight)), all = crowds.map(knocks), hits = all.flat(), waits = balls.map(b => b.wait), frames = crowds.flatMap(c => c.frames), big = all.filter((_, i) => crowds[i].balls.length >= 12).map(list => list.length), styles = {};
    for (const { body } of balls) styles[body.flight.style] = (styles[body.flight.style] ?? 0) + 1 / balls.length;
    const free = told.filter(f => !f.most), held = told.filter(f => f.most), shares = [.5, .95, .99, 1];
    line(`crowds, ${kind}`, `${count} with ${balls.length} balls | left ${most(free.map(f => f.left)).toFixed(4)} weights${held.length ? `, held by a hand or the rim for at most ${most(held.map(f => f.odd - f.most)) <= 0 ? 'as long as they may' : 'too long'}` : ''}, bent by at most ${most(told.map(f => f.across)).toFixed(3)}, ${most(told.map(f => f.strange)).toFixed(3)} off the law of that`);
    line('', `knocks per crowd of 12 and more ${show(big, 0)} | momentum lost ${most(hits.map(k => k.lost)).toExponential(1)}, turning ${most(hits.map(k => k.twist)).toExponential(1)} of the push | energy left ${show(hits.map(k => k.energy))} | given back ${show(hits.map(k => k.give))}, at the skin ${show(hits.map(k => k.skin))} | slanted ${show(hits.map(k => k.slant))} | hard ${show(hits.map(k => k.hard), 0)} | alone ${hits.filter(k => k.alone).length}`);
    line('', `at most ${most(hits.map(k => k.fast)).toFixed(0)} px/s and ${most(hits.map(k => k.spin)).toFixed(1)} rad/s after a knock, in which their distance is ${show(hits.map(k => k.touch), 6)} | nearest ${Math.min(...crowds.map(nearest)).toFixed(4)} of the two radii | miss home by ${most(balls.map(missed)).toExponential(1)} px | ${balls.reduce((sum, b) => sum + b.anew, 0)} times a new flight, off the old one before the knock by ${most(balls.map(b => b.changed)).toExponential(1)} px`);
    if (kind === 'back') line('', slides(balls.map(({ body }) => skid(body.flight))));
    const passed = crowds.flatMap(through);
    line('', `${passed.length} fly through one in a hand (${passed.filter(p => p.on === 'hand').length}) or just down on the page${passed.length ? `, as near as ${Math.min(...passed.map(p => p.near)).toFixed(2)}, after they had waited for ${show(passed.map(p => p.wait))} s` : ''}`);
    line('', `wait ${shares.map(s => at(waits, s).toFixed(3)).join(' / ')} s (half, 95 %, 99 %, all) | ${shares.map(s => at(frames, s).toFixed(2)).join(' / ')} ms per frame | ${Object.entries(styles).sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name} ${(n * 100).toFixed(1)}`).join(', ')} %`);
  }
  const bumps = Array.from({ length: 1000 }, (_, i) => bump(i + 1)).filter(Boolean);
  line('in the heap', `${bumps.length} | momentum lost ${show(bumps.map(b => b.lost), 5)}, of spin ${show(bumps.map(b => b.twist), 5)} | energy left ${show(bumps.map(b => b.energy))} | given ${show(bumps.map(b => b.given))} | falls with ${(drop(3000) * 100).toFixed(1)} % of gravity`);
  for (const without of [false, true]) line(`tips, ${without ? 'rim' : 'within'}`, Array.from({ length: 8 }, (_, i) => `${tip(-1, i + 1, without).toFixed(2)}/${tip(1, i + 1, without).toFixed(2)}`).join(' '));
  line('dent', JSON.stringify(dent(1500)));
}
