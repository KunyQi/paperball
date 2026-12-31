// How different the throws and the clearings are, in numbers: node test/variety.mjs
import { pathToFileURL } from 'node:url';
import { random } from '../src/maths.js';
import { OPENINGS, STEP, Sheet, opening } from '../src/sheet.js';

const POINTS = 32, PARTS = 24; // of a route, of the time it takes
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
const spread = list => Math.sqrt(mean(list.map(n => (n - mean(list)) ** 2)));

/** The desk of the demo, roughly: places to throw from, and the bin, for both kinds of screen. */
export const DESKS = [
  { name: 'desktop', window: [1280, 800], bin: { x: 1140, y: 610 }, from: [[220, 180], [640, 200], [1040, 160], [300, 640], [700, 520], [900, 640]] },
  { name: 'phone', window: [390, 844], bin: { x: 300, y: 700 }, from: [[110, 140], [280, 150], [195, 420], [90, 700]] },
];

/** What every throw was until there were styles: one parabola, a little higher or lower. The yardstick for all the rest. */
export function template({ from: [x0, y0], to: [x1, y1], radius, size, rand }) {
  const loft = rand(), apex = Math.min(y0 - 30 - 80 * loft, y1 - 70 - 70 * loft - radius * size);
  const up = Math.sqrt(2 * (y0 - apex)), down = Math.sqrt(2 * (y1 - apex)), time = 0.46 + 0.12 * loft + Math.min(Math.hypot(x1 - x0, y1 - y0) / 3200, 0.35);
  const gravity = ((up + down) / time) ** 2, peak = up / Math.sqrt(gravity);
  return { style: 'parabola', time, size, at: t => ({ x: x0 + (x1 - x0) * t / time, y: apex + gravity / 2 * (t - peak) ** 2 }) };
}

/** And what clearing the desk was: one sheet after another as they lie in the list, always at the same pace. */
export const queue = ({ pieces }) => ({ act: 'queue', cues: pieces.map((_, piece) => ({ piece, at: piece * 110 })) });

/** Route (points evenly spaced along it), course (speed in each part of the time, 1 is the average) and duration of a throw. */
export function trace(flight, distance) {
  const steps = 480, dots = Array.from({ length: steps + 1 }, (_, i) => flight.at(flight.time * i / steps)), far = [0], route = [], course = Array(PARTS).fill(0);
  for (let i = 1; i <= steps; i++) {
    const step = Math.hypot(dots[i].x - dots[i - 1].x, dots[i].y - dots[i - 1].y);
    far.push(far[i - 1] + step);
    course[Math.floor((i - 1) / steps * PARTS)] += step;
  }
  for (let k = 0, i = 1; k < POINTS; k++) {
    const goal = far[steps] * k / (POINTS - 1);
    while (i < steps && far[i] < goal) i++;
    const share = (goal - far[i - 1]) / (far[i] - far[i - 1] || 1), [a, b] = [dots[i - 1], dots[i]];
    route.push([(a.x + (b.x - a.x) * share) / distance, (a.y + (b.y - a.y) * share) / distance]);
  }
  return { style: flight.style, time: flight.time, long: far[steps] / distance, route, course: course.map(n => n / (far[steps] || 1) * PARTS) };
}

/** Mean gap between two routes, as a share of the distance thrown. */
export const detour = (a, b) => mean(a.route.map(([x, y], i) => Math.hypot(x - b.route[i][0], y - b.route[i][1])));
/** How much two throws differ in where they are fast and where slow, as a share of the average speed. */
export const change = (a, b) => Math.sqrt(mean(a.course.map((n, i) => (n - b.course[i]) ** 2)));

/** What the way of a ball looks like to somebody who watches it, from the places alone: is it one plain curve, does it turn sharply where one can see it, is it hardly more than a line, and how far is it off that line all along? */
export function outline({ start, flight }, back) {
  const end = flight.lands ?? flight.time, count = Math.round(end * 240), dots = Array.from({ length: count + 1 }, (_, i) => flight.where(end * i / count)), [a, b] = [dots[0], dots[count]], bin = back ? a : b, on = Math.sign(b.x - a.x) || 1;
  let long = 0, far = -Infinity, home = 0, turns = 0;
  for (const [i, { x, y }] of dots.entries()) {
    if (i) long += Math.hypot(x - dots[i - 1].x, y - dots[i - 1].y);
    far = Math.max(far, x * on); home = Math.max(home, far - x * on);
    if (i < 8 || i > count - 6 || Math.hypot(x - bin.x, y - bin.y) < 200) continue;
    const [u, v] = [[dots[i - 3], dots[i]], [dots[i], dots[i + 3]]].map(([p, q]) => [q.x - p.x, q.y - p.y]), size = Math.hypot(...u) * Math.hypot(...v);
    if (Math.min(Math.hypot(...u), Math.hypot(...v)) > 4 && u[0] * v[0] + u[1] * v[1] < Math.cos(Math.PI / 6) * size) turns++;
  }
  const off = Array.from({ length: PARTS + 1 }, (_, i) => { const s = i / PARTS, { x, y } = flight.where(end * s); return [x - a.x - (b.x - a.x) * s, y - a.y - (b.y - a.y) * s]; });
  return { start, time: end, off, sharp: turns > 0, plain: !turns && home < 40, line: long < 1.03 * Math.hypot(b.x - a.x, b.y - a.y), low: Math.min(a.y, b.y) - Math.min(...dots.map(d => d.y)) < 30 };
}

/** How rich the ways of whole desks full of balls are, each desk a list of outlines in the order in which they left, with the height of its window. */
export function rich(desks) {
  const all = desks.flatMap(d => d.ways), two = desks.flatMap(({ ways, high }) => ways.slice(1).map((b, i) => ({ a: ways[i], b, high }))), share = (list, f) => list.filter(f).length / list.length;
  const apart = two.map(({ a, b, high }) => mean(a.off.map(([x, y], i) => Math.hypot(x - b.off[i][0], y - b.off[i][1]))) / high).sort((a, b) => a - b);
  return { count: all.length, plain: share(all, w => w.plain), pairs: share(two, ({ a, b }) => a.plain && b.plain), sharp: share(all, w => w.sharp), line: share(all, w => w.line), low: share(all, w => w.low), short: share(all, w => w.time < .4), apart: apart[apart.length >> 1] };
}

/** Whether a person would call it the same throw again: about the same way, in about the same time, with the same tempo. */
export const twins = (a, b) => detour(a, b) < .04 && change(a, b) < .3 && Math.max(a.time, b.time) / Math.min(a.time, b.time) < 1.25;

/** A measure over all pairs: the mean, the least, and `like`, how far the nearest other one is on average. */
export function pairs(list, measure) {
  const all = [], near = list.map(() => Infinity);
  for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) { const d = measure(list[i], list[j]); all.push(d); near[i] = Math.min(near[i], d); near[j] = Math.min(near[j], d); }
  return { mean: mean(all), least: Math.min(...all), like: mean(near) };
}

/** Throws of a ball from one place to about the middle of the bin, as the page makes them. `plan` is template or the real one. */
export function volley(plan, desk, from, count = 40, more = () => ({}), seed = 1) {
  const pick = random(seed), list = [], mouth = { left: desk.bin.x - 72, right: desk.bin.x + 72, y: desk.bin.y + 6 };
  for (let i = 0; i < count; i++) {
    const radius = 38 + pick() * 30, size = (30 + pick() * 14) / radius, to = [desk.bin.x + (pick() - .5) * 54, desk.bin.y];
    list.push(Object.assign(plan({ from, to, radius, size, window: desk.window, mouth, rand: random(seed * 1000 + i), ...more(list) }), { from, to, radius }));
  }
  return list;
}

/** As in the page: never the style of the last one. */
export const afresh = list => ({ avoid: list.slice(-1).map(flight => flight.style) });

/** How different those throws are: route, speed along it, and time in seconds. */
export function differ(flights) {
  const told = flights.map(f => trace(f, Math.hypot(f.to[0] - f.from[0], f.to[1] - f.from[1]))), times = told.map(t => t.time);
  return { route: pairs(told, detour), course: pairs(told, change), quickest: Math.min(...times), slowest: Math.max(...times), uneven: spread(times) / mean(times), again: mean(told.slice(1).map((t, i) => +twins(t, told[i]))) };
}

/** What is wrong with a throw, in words, or nothing. All sizes in CSS pixels, all speeds in pixels per second. */
export function faults(flight, desk) {
  const { from, to, time, radius, size } = flight, [wide, high] = desk.window, wrong = [], steps = Math.ceil(time * 1000), dots = [];
  for (let i = 0; i <= steps; i++) dots.push(flight.at(time * i / steps));
  const step = time / steps, first = dots[0], last = dots.at(-1), say = (bad, text) => { if (bad) wrong.push(`${flight.style}: ${text}`); };
  if (dots.some(d => ![d.x, d.y, d.z, d.size, d.angle].every(Number.isFinite))) return [`${flight.style}: not a number`];
  say(Math.hypot(first.x - from[0], first.y - from[1]) > .5, `starts ${Math.hypot(first.x - from[0], first.y - from[1]).toFixed(1)} px off`);
  say(Math.hypot(last.x - to[0], last.y - to[1]) > .5, `ends ${Math.hypot(last.x - to[0], last.y - to[1]).toFixed(1)} px off`);
  say(Math.abs(first.size - 1) > .01 || Math.abs(last.size - size) > .01, `size ${first.size.toFixed(2)} to ${last.size.toFixed(2)} instead of 1 to ${size.toFixed(2)}`);
  let fastest = 0, turn = 0, grow = 0, away = 0, wall = 0;
  for (let i = 1; i <= steps; i++) {
    const a = dots[i - 1], b = dots[i], r = radius * b.size;
    fastest = Math.max(fastest, Math.hypot(b.x - a.x, b.y - a.y) / step);
    turn = Math.max(turn, Math.abs(b.angle - a.angle) / step);
    grow = Math.max(grow, Math.abs(b.size - a.size) / step);
    if (b.x < -r || b.x > wide + r || b.y < -r || b.y > high + r) away += step;
    // Below the rim there is only the way down through the mouth. The first moments belong to the place it comes from.
    if (b.y > to[1] + 2 && Math.abs(b.x - desk.bin.x) < 84 + r * .5 && Math.hypot(b.x - from[0], b.y - from[1]) > 60) wall += step;
  }
  const comes = dots.slice(dots.findLastIndex(d => d.y < to[1] - 12) + 1); // the last of it, at the height of the rim
  say(fastest > 9000, `${Math.round(fastest)} px/s`);
  say(turn > 45, `spins at ${turn.toFixed(0)} rad/s`);
  say(grow > 12, `changes size at ${grow.toFixed(1)}/s`);
  say(away > .25, `out of the window for ${away.toFixed(2)} s`);
  say(wall > .02, `in the wall of the bin for ${wall.toFixed(3)} s`);
  say(last.y <= dots.at(-6).y, 'does not come from above');
  say(comes.some(d => Math.abs(d.x - desk.bin.x) > 95), 'passes the rim beside the mouth');
  // The bin takes over with this speed and this spin, so they have to be the real ones. The last step is up to 0.05 px off, and it takes about a millisecond.
  const real = [(dots.at(-1).x - dots.at(-2).x) / step, (dots.at(-1).y - dots.at(-2).y) / step], turns = (last.angle - dots.at(-2).angle) / step;
  if (flight.velocity) say(!(Math.hypot(flight.velocity.x - real[0], flight.velocity.y - real[1]) < 60 + Math.hypot(...real) * .02), `velocity ${Math.round(flight.velocity.x)},${Math.round(flight.velocity.y)} is really ${real.map(Math.round)}`);
  if (flight.velocity) say(!(Math.abs(flight.spin - turns) < .5 + Math.abs(turns) * .1), `spin ${flight.spin?.toFixed(1)} is really ${turns.toFixed(1)}`);
  return wrong;
}

const MOMENTS = 20;
/**
 * Crumples a sheet and smooths it out again in this way. Tells where every point is at equal shares of the time, how far it
 * is open by then (mean distance from the middle, 1 is flat), and what a jump or an explosion would show in: the longest way
 * a point goes in one step, at the start and later, and the farthest out, both as a share of half the diagonal.
 */
export function unfolding(plan, seed = 7, [w, h] = [270, 180]) {
  const sheet = new Sheet(w, h, seed), steps = Math.round(plan.time / STEP), { position: p, flat, reach } = sheet;
  for (let i = 1; i <= 84; i++) sheet.squeeze(i / 84);
  sheet.settle();
  sheet.open(plan);
  const middle = list => { let sum = 0; for (let i = 0; i < list.length; i += 3) sum += Math.hypot(list[i], list[i + 1]); return sum; }, whole = middle(flat);
  const shapes = [p.slice()], open = [middle(p) / whole];
  let was = p.slice(), first = 0, leap = 0, far = 0;
  for (let k = 1; k <= steps; k++) {
    sheet.unfold(k / steps);
    let step = 0;
    for (let i = 0; i < p.length; i += 3) { step = Math.max(step, Math.hypot(p[i] - was[i], p[i + 1] - was[i + 1], p[i + 2] - was[i + 2])); far = Math.max(far, Math.hypot(p[i], p[i + 1], p[i + 2])); }
    if (k <= 2) first = Math.max(first, step);
    leap = Math.max(leap, step);
    was = p.slice();
    if (Math.floor(k / steps * MOMENTS) > shapes.length - 1) { shapes.push(p.slice()); open.push(middle(p) / whole); }
  }
  let off = 0; for (let i = 0; i < p.length; i++) off = Math.max(off, Math.abs(p[i] - flat[i]));
  return { name: plan.name, time: plan.time, shapes, open, reach, first: first / reach, leap: leap / reach, far: far / reach, off };
}
/** Mean distance between the same points of two sheets at the same share of the time, as a share of half the diagonal. */
export const unlike = (a, b) => mean(a.shapes.map((p, k) => { const q = b.shapes[k]; let sum = 0; for (let i = 0; i < p.length; i += 3) sum += Math.hypot(p[i] - q[i], p[i + 1] - q[i + 1], p[i + 2] - q[i + 2]); return sum / (p.length / 3); })) / a.reach;
/** How differently far two are open at the same share of the time. */
export const ajar = (a, b) => mean(a.open.map((n, i) => Math.abs(n - b.open[i])));

/** Order and rhythm of a clearing: when each piece goes, as a share of the whole, and the breaks in between. */
export function beat({ act, cues }) {
  const line = [...cues].sort((a, b) => a.at - b.at), when = line.map(c => c.at - line[0].at), length = when.at(-1) || 1;
  const breaks = when.slice(1).map((t, i) => t - when[i]), rank = [];
  line.forEach((cue, i) => { rank[cue.piece] = i; });
  return { act, rank, when: when.map(t => t / length), length: when.at(-1), breaks, uneven: mean(breaks) ? spread(breaks) / mean(breaks) : 0 };
}
/** 1 when two clearings take the pieces in the same order, -1 the other way round, 0 when one says nothing about the other. */
export const alike = (a, b) => { const n = a.rank.length; return 1 - 6 * a.rank.reduce((sum, r, i) => sum + (r - b.rank[i]) ** 2, 0) / (n * (n * n - 1)); };
/** How different the rhythm of two clearings is: the mean gap between their courses, as a share of the whole. */
export const offbeat = (a, b) => mean(a.when.map((t, i) => Math.abs(t - b.when[i])));

export function table(beats) {
  const lengths = beats.map(b => b.length), order = pairs(beats, (a, b) => Math.abs(alike(a, b)));
  return { order: order.mean, rhythm: pairs(beats, offbeat).mean, uneven: mean(beats.map(b => b.uneven)), shortest: Math.min(...lengths), longest: Math.max(...lengths) };
}

/** Things lying on a desk, some of them mails in a list. */
export function litter(desk, count = 14, seed = 5) {
  const rand = random(seed), [w, h] = desk.window;
  return Array.from({ length: count }, () => { const wide = 90 + rand() * 180, high = 60 + rand() * 120; return { x: rand() * (w - wide), y: rand() * (h - high), w: wide, h: high }; });
}

const show = (name, d) => console.log(name.padEnd(34), `route ${(d.route.mean * 100).toFixed(1)} % (nearest ${(d.route.like * 100).toFixed(1)}, least ${(d.route.least * 100).toFixed(1)}), speed ${(d.course.mean * 100).toFixed(0)} % (nearest ${(d.course.like * 100).toFixed(0)}, least ${(d.course.least * 100).toFixed(0)}), ${d.quickest.toFixed(2)} to ${d.slowest.toFixed(2)} s, spread ${(d.uneven * 100).toFixed(0)} %, same again ${(d.again * 100).toFixed(0)} %`);
const tell = (name, t) => console.log(name.padEnd(34), `order alike ${t.order.toFixed(2)}, rhythm ${(t.rhythm * 100).toFixed(1)} % apart, breaks uneven by ${(t.uneven * 100).toFixed(0)} %, ${t.shortest.toFixed(0)} to ${t.longest.toFixed(0)} ms`);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { plan, STYLES } = await import('../src/flight.js').catch(() => ({}));
  for (const desk of DESKS) for (const from of desk.from.slice(0, 3)) {
    show(`${desk.name} ${from}, before`, differ(volley(template, desk, from, 200)));
    if (plan) show(`${desk.name} ${from}, now`, differ(volley(plan, desk, from, 200, afresh)));
  }
  const pieces = litter(DESKS[0]);
  tell('clearing, before', table(Array.from({ length: 12 }, () => beat(queue({ pieces })))));
  const { stage, ACTS } = await import('../clear.js').catch(() => ({})), { dice } = await import('../widgets.js');
  if (stage) tell('clearing, now', table(ACTS.map((act, i) => beat(stage({ act, pieces, bin: DESKS[0].bin, window: DESKS[0].window, roll: dice(i + 1) })))));
  // The same sheet, opened in every way there is. It used to be the same to the last point, whatever the sheet, and to take 0.8 s.
  const ways = OPENINGS.flatMap((name, i) => [1, 2, 3].map(k => unfolding(opening({ name, rand: random(i * 10 + k) })))), apart = pairs(ways, unlike), half = pairs(ways, ajar);
  console.log('openings'.padEnd(34), `points ${(apart.mean * 100).toFixed(1)} % of half the diagonal apart (nearest ${(apart.like * 100).toFixed(1)}, least ${(apart.least * 100).toFixed(1)}), open ${(half.mean * 100).toFixed(1)} % differently far (nearest ${(half.like * 100).toFixed(1)})`);
  const couples = OPENINGS.flatMap((a, i) => OPENINGS.slice(0, i).map(b => ({ a, b, d: mean(ways.filter(w => w.name === a).flatMap(p => ways.filter(w => w.name === b).map(q => unlike(p, q)))) })));
  console.log('most alike:', couples.sort((p, q) => p.d - q.d).slice(0, 6).map(c => `${c.a}/${c.b} ${(c.d * 100).toFixed(1)} %`).join('; '));
  for (const name of OPENINGS) { const own = ways.filter(w => w.name === name); console.log(name.padEnd(12), own.map(w => w.time.toFixed(2)).join(' '), `s, open at each fifth ${[4, 8, 12, 16].map(k => own.map(w => w.open[k].toFixed(2)).join('/')).join('  ')}, first step ${Math.max(...own.map(w => w.first)).toFixed(3)}, longest ${Math.max(...own.map(w => w.leap)).toFixed(3)}, farthest ${Math.max(...own.map(w => w.far)).toFixed(2)}, off ${Math.max(...own.map(w => w.off)).toFixed(3)} px`); }
  if (plan) { // the least two of each style differ from two of another: which styles look alike
    const desk = DESKS[0], from = desk.from[0], far = Math.hypot(desk.bin.x - from[0], desk.bin.y - from[1]);
    const told = STYLES.map((style, k) => volley(plan, desk, from, 40, () => ({ style }), k + 1).filter(f => f.style === style).map(f => trace(f, far)));
    const near = STYLES.flatMap((a, i) => STYLES.slice(0, i).map((b, j) => ({ a, b, route: mean(told[i].flatMap(p => told[j].map(q => detour(p, q)))), course: mean(told[i].flatMap(p => told[j].map(q => change(p, q)))) })));
    console.log('most alike:', near.sort((p, q) => p.route + p.course / 4 - q.route - q.course / 4).slice(0, 8).map(n => `${n.a}/${n.b} ${(n.route * 100).toFixed(0)} %, ${(n.course * 100).toFixed(0)} %`).join('; '));
    STYLES.forEach((style, i) => console.log(style.padEnd(12), `${Math.min(...told[i].map(t => t.time)).toFixed(2)} to ${Math.max(...told[i].map(t => t.time)).toFixed(2)} s, ${mean(told[i].map(t => t.long)).toFixed(2)} times the distance`));
  }
}
