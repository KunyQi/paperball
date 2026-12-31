// Whether what flies, knocks and falls keeps to the laws, in numbers: node test/physics.mjs
// Speeds and forces are taken from where things are at a given time, not from what the code says about itself.
import { pathToFileURL } from 'node:url';
import { sink, sunk } from '../src/dent.js';
import { STYLES, collide, plan } from '../src/flight.js';
import { Heap, RAYS } from '../src/heap.js';
import { random, range } from '../src/maths.js';
import { DESKS } from './variety.mjs';

const E = 1 / 480; // seconds between two looks at a flight
const HELD = { windup: .43, flick: .18, swirl: 1.06 }; // how long a hand, or the rim it runs round, may have hold of a ball
export const BENT = ['curve', 'flutter']; // the air turns these off their way, by their spin or because they are so loose
const mouth = bin => ({ left: bin.x - 72, right: bin.x + 72, y: bin.y + 6 });

/** Speeds a moment before (`way` -1) or after a time: a flight is made of parabolas, so three places on one of them tell. */
const speeds = (flight, t, way, keys = ['x', 'y'], e = 1e-3, skip = e) => { const [a, b, c] = [0, 1, 2].map(k => flight.where(t + (skip + k * e) * way)); return keys.map(k => (4 * b[k] - 3 * a[k] - c[k]) / (2 * e * way)); };

/** Speed and acceleration at every moment of a flight but those in which it hits something. */
function moments({ where, time, bounces }, from = 0) {
  const all = [];
  for (let t = from + 2 * E; t < time - 2 * E; t += E) {
    if (bounces.some(hit => Math.abs(hit.time - t) < 1.01 * E)) continue;
    const [p, q, r] = [t - E, t, t + E].map(where), vx = (r.x - p.x) / (2 * E), vy = (r.y - p.y) / (2 * E);
    all.push({ t, vx, vy, v: Math.hypot(vx, vy), ax: (r.x - 2 * q.x + p.x) / E ** 2, ay: (r.y - 2 * q.y + p.y) / E ** 2 });
  }
  return all;
}

/**
 * What moves a ball: a force straight down, one against its way, and what is left. The first two are worked out from where
 * nobody holds it, as g and as c times the square of the speed, and have to do for the whole flight: `odd` is for how many
 * seconds they do not. For the bent ones it is told how much is left along the way and, in weights, across it. `power` is
 * the one of the speed that the drag really grows with, if the flight has both fast and slow parts.
 */
export function forces(flight) {
  const { style, time, scene: { back } } = flight, bent = BENT.includes(style), all = moments(flight), free = HELD[style] ? all.filter(m => (style === 'swirl' || back ? m.t < .15 : m.t > time - .15)) : all;
  let dy = 0, dd = 0, ay = 0, ad = 0, along = 0, across = 0, odd = 0;
  for (const m of free) { const x = -m.v * m.vx, y = -m.v * m.vy; dy += y; dd += x * x + y * y; ay += m.ay; ad += m.ax * x + m.ay * y; }
  const g = bent ? 4600 : (ay * dd - ad * dy) / (free.length * dd - dy * dy), c = (ad - g * dy) / dd;
  for (const m of all) {
    const x = m.ax + c * m.v * m.vx, y = m.ay - g + c * m.v * m.vy, whole = g + c * m.v ** 2;
    if (bent) { along = Math.max(along, Math.abs(x * m.vx + y * m.vy) / m.v / whole); across = Math.max(across, Math.abs(x * m.vy - y * m.vx) / m.v / g); }
    else if (Math.hypot(x, y) > .15 * whole) odd += E;
  }
  const dots = free.map(m => [Math.log(m.v), Math.log(-(m.ax * m.vx + (m.ay - g) * m.vy) / m.v)]).filter(([, drag]) => drag > Math.log(300)), mean = i => dots.reduce((sum, dot) => sum + dot[i], 0) / dots.length, [u, w] = [mean(0), mean(1)];
  const wide = Math.max(...dots.map(dot => dot[0])) - Math.min(...dots.map(dot => dot[0])), power = wide > .4 ? dots.reduce((sum, [a, b]) => sum + (a - u) * (b - w), 0) / dots.reduce((sum, [a]) => sum + (a - u) ** 2, 0) : null;
  return { style, g, c, odd, most: HELD[style] ?? 0, along, across, power };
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

/** What is left of the speed after each hit: straight away from what was hit, and in all. One that runs round the rim does not bounce. */
export const rebounds = flight => flight.bounces.filter(() => flight.style !== 'swirl').map(({ time, on }) => { const before = speeds(flight, time, -1), after = speeds(flight, time, 1), i = on === 'wall' ? 0 : 1; return { style: flight.style, away: -after[i] / before[i], all: Math.hypot(...after) / Math.hypot(...before) }; });

/** What moves two balls after they have knocked against each other, apart from gravity and the air. */
function moved(flights, when) {
  let aside = 0, held = 0, idle = 0;
  flights.forEach((f, i) => {
    let own = 0, slow = 0;
    for (const { t, vx, vy, v, ax, ay } of moments(f, when[i])) {
      const c = 4600 / f.most(t) ** 2, x = Math.abs(ax + c * v * vx) / 4600, y = Math.abs(ay - 4600 + c * v * vy) / 4600;
      if (y > .05 || x > 1.05) own += E; else aside = Math.max(aside, x);
      slow = v < 300 ? slow + E : 0; idle = Math.max(idle, slow);
    }
    held = Math.max(held, own);
  });
  return { aside, held, idle };
}

/**
 * Balls thrown two at a time, until so many pairs have knocked against each other: into the bin, back out of it, off the page,
 * or to a place of their own. What each knock did to momentum and energy, and whether both still got where they should: `aside` is
 * the most that pushed one of them sideways, in weights, `held` for how long anything else moved it, and `idle` for how long it hung about.
 */
export function knocks(count) {
  const found = [];
  for (let seed = 1; found.length < count && seed < count * 60; seed++) {
    const rand = random(seed), between = range(rand), kind = ['bin', 'back', 'drop', 'place'][seed % 4], [w, h] = [[2560, 1300], [1600, 900], [390, 844]][seed % 3], bin = { x: w - 116, y: h - 184 }, rim = kind === 'bin' || kind === 'back' ? mouth(bin) : null;
    const pair = [0, 1].map(() => {
      const radius = between(18, 50), to = kind === 'drop' ? [between(60, w - 60), h + 90] : [bin.x + between(-25, 25), bin.y];
      return { radius, mass: between(80, 340) * between(60, 260), sense: rand() < .5 ? 1 : -1, start: between(0, .8), flight: plan({ from: [between(60, w - 60), between(70, h - 260)], to, radius, size: Math.min(1, 24 / radius), window: [w, h], rand, back: kind === 'back', drop: kind === 'drop', lift: 40, mouth: rim }) };
    });
    let two = null;
    for (let t = Math.max(...pair.map(b => b.start)), end = Math.min(...pair.map(b => b.start + b.flight.time)); !two && t < end; t += 1 / 240) two = collide(...pair.map(b => ({ ...b, now: t - b.start })), 1 / 240, rand);
    if (!two) continue;
    const when = two.map(f => f.bounces.at(-1).time), told = (flights, way) => flights.map((f, i) => speeds(f, when[i], way, ['x', 'y', 'z', 'angle'], 1e-6, 0)), before = told(pair.map(b => b.flight), -1), after = told(two, 1);
    const sum = (list, what) => what(list[0], pair[0], 0) + what(list[1], pair[1], 1), whole = sum(before, ([x, y], b) => b.mass * Math.hypot(x, y));
    const energy = list => sum(list, ([x, y, z, turn], b, i) => b.mass * (x * x + y * y + z * z + .4 * (turn * b.radius * b.flight.where(when[i]).size) ** 2)); // both are as good as solid
    found.push({
      kind, hard: Math.hypot(after[0][0] - before[0][0], after[0][1] - before[0][1]), energy: energy(after) / energy(before),
      lost: Math.hypot(...[0, 1].map(k => sum(after, (v, b) => b.mass * v[k]) - sum(before, (v, b) => b.mass * v[k]))) / whole,
      jump: Math.max(...two.map((f, i) => { const a = pair[i].flight.where(when[i]), b = f.where(when[i] + 1e-6); return Math.hypot(a.x - b.x, a.y - b.y); })),
      off: Math.max(...two.map((f, i) => { const { flight } = pair[i], is = f.where(f.time), was = flight.where(flight.time); return Math.abs(is.y - was.y) + (kind === 'bin' ? Math.max(rim.left - is.x, is.x - rim.right, 0) : kind === 'drop' ? Math.max(-is.x, is.x - w, 0) : Math.abs(is.x - was.x)); })),
      ...moved(two, when),
    });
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
  const at = (list, share) => list.slice().sort((a, b) => a - b)[Math.floor((list.length - 1) * share)], show = (list, digits = 2) => `${at(list, 0).toFixed(digits)} to ${at(list, 1).toFixed(digits)}, half below ${at(list, .5).toFixed(digits)}`;
  for (const back of [false, true]) for (const style of STYLES) {
    const all = throws(back).filter(f => f.style === style), told = all.map(forces), hits = all.flatMap(rebounds), powers = told.map(f => f.power).filter(Boolean);
    if (all.length) console.log(`${style}${back ? ', back' : ''}`.padEnd(14), `gravity ${show(told.map(f => f.g), 0)} | drag grows with the power ${powers.length ? show(powers) : '-'} | held for ${show(told.map(f => f.odd))} s${BENT.includes(style) ? ` | bent by ${show(told.map(f => f.across))} weights, along its way ${show(told.map(f => f.along))}` : ''}${hits.length ? ` | keeps ${show(hits.map(h => h.away))} away, ${show(hits.map(h => h.all))} in all` : ''}`);
  }
  const met = knocks(1000);
  for (const kind of ['bin', 'back', 'drop', 'place']) { const own = met.filter(k => k.kind === kind); console.log(`knocks, ${kind}`.padEnd(14), `${own.length} | hard ${show(own.map(k => k.hard), 0)} | momentum lost ${Math.max(...own.map(k => k.lost)).toExponential(1)} | energy left ${show(own.map(k => k.energy))} | jumps by ${Math.max(...own.map(k => k.jump)).toExponential(1)} px, ends ${Math.max(...own.map(k => k.off)).toFixed(2)} px off | pushed aside by ${show(own.map(k => k.aside))} weights, held for ${show(own.map(k => k.held))} s, slow for ${show(own.map(k => k.idle))}`); }
  const bumps = Array.from({ length: 1000 }, (_, i) => bump(i + 1)).filter(Boolean);
  console.log('in the heap'.padEnd(14), `${bumps.length} | momentum lost ${show(bumps.map(b => b.lost), 5)}, of spin ${show(bumps.map(b => b.twist), 5)} | energy left ${show(bumps.map(b => b.energy))} | given ${show(bumps.map(b => b.given))} | falls with ${(drop(3000) * 100).toFixed(1)} % of gravity`);
  for (const without of [false, true]) console.log(`tips, ${without ? 'rim' : 'within'}`.padEnd(14), Array.from({ length: 8 }, (_, i) => `${tip(-1, i + 1, without).toFixed(2)}/${tip(1, i + 1, without).toFixed(2)}`).join(' '));
  console.log('dent'.padEnd(14), JSON.stringify(dent(1500)));
}
