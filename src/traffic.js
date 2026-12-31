// Everything that is in the air, and who is going to hit whom. A flight is known from its beginning to its end before it
// starts, so a throw can be planned together with all that is flying already: whom it will meet, when, how the two go apart,
// where gravity and the air alone take them after that, and whom they meet there. It is only thrown if everybody gets home.
// If nothing like that is found in a moment, the ball stays where it is and asks again in the next frame. Nobody is ever
// helped on the way: what looks like luck is that all the other throws were not made. Balls that are not in the air, because
// they wait in the hand or have just come down on the page, are known here too, and nobody flies through them.
// Times are seconds on the clock of the stage, places and sizes those one sees on the screen.

import { BRAKE, GRAVITY, HARDEST, SOLID, TWIRL, divert, plan, seen, shoot, sketch, soar, touchdown, unlike } from './flight.js';
import { clamp, range } from './maths.js';

const TICK = 1 / 120;          // seconds between two places on the chart of a flight
const LOOSE = 1.5;             // pixels a way may bend off the straight line from one of them to the next
const DEEP = 6;                // knocks that one throw may lead to
const SOFT = 90;               // slower than this they only brush past each other, in pixels per second
const GIVE = [0.04, 0.54];     // share of the speed along a push that comes back: paper is no rubber
const SLANT = 0.88;            // sideways share of a push at most: some of it is the facet that is hit, some is friction
const FIRST = 0.012, REST = 0.04; // seconds a ball flies before it is hit, and after
const LATE = 1.3;              // and after a knock it is home by then
const KEEN = [0.7, 0.95], EAGER = 0.018; // share of the balls that look for somebody to hit first, there and back, and how many seconds they wait for that,
const TRIES = 20, PRESSED = 0.1; // or until they have tried so often on a slow machine, but no longer than this
const GOOD = 300;              // such a hit has to be worth seeing: this much of a change of speed for the lighter one
const WISH = 0.1;              // seconds that it waits to be thrown in the way that it was asked for
const MANY = 400;              // throws in one frame at most, should the clock stand still
const GLANCE = 1 / 45;         // seconds in one step of a rough look ahead
const STAY = 0.1;              // seconds after it has come to rest on the page in which a ball still looks like one
const HANGS = 0.05;            // seconds for which one that finds no way is thought to stay where it is
const SHY = 0.2;               // seconds that a ball waits rather than fly through one in the hand
const CLOSE = [6, 30];         // so many more throws are aimed close to one that was in somebody's way before it had hit, or after that: those are quick to find
const PATIENCE = 0.5;          // seconds that one with a promised flight waits for its way to be free
const FUSSY = 0.03;            // seconds in which it takes no way that looks like the one before it or the one after: less and less so in the second half
const OTHER = [[0.18, 0], [0.25, 0.06]]; // this much of the height of the window has to be between the two on average, there and back, each without and with a hit worth seeing
const DULL = [[0.6, 0], [0.9, 0.6]]; // and this is the share of the ways that are turned down because they are hardly more than a line
const DIRECT = 0.06;           // share of the balls that think of going back in a straight line at all
const CHOOSY = 0.05;           // seconds after which all of them do, and only the way that the last one has flown is ruled out
const NEVER = Infinity;

const p = new Float64Array(5), q = new Float64Array(5);

/** Where a ball is at every tick: x, y and how far it reaches there. A chart that is the same up to `since` lends its beginning. */
function chart({ spot, legs, time }, start, end, radius, old, since) {
  const first = Math.floor(start / TICK), count = Math.ceil(end / TICK) - first + 1, places = new Float32Array(3 * count);
  let begin = 0;
  if (old) { begin = clamp(Math.floor(since / TICK) - first, 0, count); places.set(old.places.subarray(0, 3 * begin)); }
  for (let i = begin; i < count; i++) {
    const [x, y, , , size] = spot(clamp((first + i) * TICK - start, 0, time), p);
    places[3 * i] = x; places[3 * i + 1] = y; places[3 * i + 2] = size * radius;
  }
  // Where it hits something, its way has a corner, and that is farther off the line from one tick to the next. There it reaches farther by so much.
  for (const { from } of legs) {
    const at = (start + from) / TICK - first, k = Math.floor(at), i = 3 * k, s = at - k;
    if (!from || k < begin - 1 || k > count - 2) continue;
    const [x, y] = spot(from, p), off = Math.hypot(x - places[i] - (places[i + 3] - places[i]) * s, y - places[i + 1] - (places[i + 4] - places[i + 1]) * s);
    if (k >= begin) places[i + 2] += off;
    places[i + 5] += off;
  }
  return { first, places };
}

/** A ball in the air: its flight, the knocks it has had or is going to have, with what its flight was before each, and from when on its way is news to the others. On the page it is still in the way for a moment. */
function flying(body, flight, start, past, touched, map, since) {
  const end = start + flight.time + (flight.lands < flight.time ? STAY : 0);
  return { body, flight, start, end, past, touched, map: chart(flight, start, end, body.radius, map, since) };
}

/** One that was only thrown to hit another gets nowhere if it does not. */
const lost = ({ flight, past }) => flight.style === 'carom' && !past.length;

/** How much is missing until two of them touch. */
function gap(a, b, t) {
  a.flight.spot(t - a.start, p);
  b.flight.spot(t - b.start, q);
  const x = q[0] - p[0], y = q[1] - p[1];
  return Math.sqrt(x * x + y * y) - a.body.radius * p[4] - b.body.radius * q[4];
}

/** When two of them touch between these times. They may come and go in between, so it looks where they are closest as well. */
function touch(a, b, low, high) {
  const marks = [low, high]; // and between two of these both ways are smooth
  for (const { flight, start } of [a, b]) for (const { from } of flight.legs) if (start + from > low && start + from < high) marks.push(start + from);
  marks.sort((a, b) => a - b);
  let from = low, was = gap(a, b, from);
  if (was <= 0) return from;
  for (let i = 0, parts = marks.length > 2 ? 2 : 4; i < parts * (marks.length - 1); i++) {
    const k = Math.floor(i / parts);
    let to = marks[k] + (marks[k + 1] - marks[k]) * (i % parts + 1) / parts;
    a.flight.spot(from - a.start, p); b.flight.spot(from - b.start, q);
    const x = q[0] - p[0], y = q[1] - p[1];
    a.flight.spot(to - a.start, p); b.flight.spot(to - b.start, q);
    const u = q[0] - p[0] - x, v = q[1] - p[1] - y, closest = -(x * u + y * v) / (u * u + v * v);
    let now = gap(a, b, to);
    if (now > 0 && closest > 0 && closest < 1) { const middle = from + (to - from) * closest, there = gap(a, b, middle); if (there <= 0) { to = middle; now = there; } }
    if (now <= 0) {
      for (let k = 0, side = 0; k < 40 && was > 1e-9 && to - from > 1e-13; k++) { // where it is just about to happen
        const t = (from * now - to * was) / (now - was), g = gap(a, b, t);
        if (g > 0) { from = t; was = g; if (side === 1) now /= 2; side = 1; } else { to = t; now = g; if (side === -1) was /= 2; side = -1; if (g > -1e-9) { from = t; break; } }
      }
      return from;
    }
    from = to; was = now;
  }
  return NEVER;
}

/** When two of them touch for the first time from a moment on, but before another. */
function meet(a, b, from, before) {
  const last = a.past.at(-1), parted = last?.by === b.body && Math.abs(last.at - from) < 1e-9; // they are just going apart
  const begin = Math.max(from, a.start, b.start) + (parted ? 1e-4 : 0), end = Math.min(a.end, b.end, before);
  if (begin >= end) return NEVER;
  if (gap(a, b, begin) <= 0) return begin;
  const m = a.map.places, n = b.map.places, k = Math.floor(begin / TICK), left = Math.ceil(end / TICK) - k;
  for (let i = 3 * (k - a.map.first), j = 3 * (k - b.map.first), e = 0; e < left; e++, i += 3, j += 3) {
    const x = n[j] - m[i], y = n[j + 1] - m[i + 1], u = n[j + 3] - m[i + 3] - x, v = n[j + 4] - m[i + 4] - y, long = u * u + v * v;
    const s = long ? clamp(-(x * u + y * v) / long, 0, 1) : 0, dx = x + u * s, dy = y + v * s, near = Math.max(m[i + 2] + n[j + 2], m[i + 5] + n[j + 5]) + LOOSE;
    if (dx * dx + dy * dy > near * near) continue;
    const at = touch(a, b, Math.max(begin, (k + e) * TICK), Math.min(end, (k + e + 1) * TICK));
    if (at < NEVER) return at;
  }
  return NEVER;
}

/** What a ball has to hit to be home: the opening of the bin from above, the edge of the window, or an exact place, on which the page stops it on its way back. */
function home({ p, q, back, drop, mouth, width, radius, ball }) {
  if (back) return { x: p[0], y: p[1], wide: 0, back };
  if (!mouth && !drop) return { x: q[0], y: q[1], wide: 0 };
  const inset = mouth ? Math.min(ball * 0.7, (mouth.right - mouth.left) / 2) : radius / 2, low = (mouth?.left ?? 0) + inset, high = (mouth?.right ?? width) - inset;
  return { x: (low + high) / 2, y: q[1], wide: (high - low) / 2 };
}

const LAST = 1 / (2 * BRAKE[1] * GRAVITY); // the square of a speed times this is how far something goes on if the page stops it as hard as it can
/**
 * Where a ball gets that goes on from here with this speed, and by how much it misses its goal, to one side or the other. On
 * its way back it is home if the page can stop it just there, when it comes past while it still goes up or once it comes `down`.
 */
function reach({ x, y, most, goal: { x: gx, y: gy, wide, back } }, u, v, bend, down) {
  if (!back) {
    const path = soar([x, y], [u, v], most, (x, y, t) => (t > LATE ? NaN : y - gy), bend);
    if (!path || path.time < REST) return null;
    const off = path.x(path.time) - gx;
    return { path, miss: Math.sign(off) * Math.max(Math.abs(off) - wide, 0) };
  }
  const path = soar([x, y], [u, v], most, (x, y, t, u, v) => {
    if (t > LATE || (v > 0 && (!down || y > gy + 50))) return NaN;
    const fast = u * u + v * v;
    return down && v < 0 ? -1 : fast * LAST - ((gx - x) * u + (gy - y) * v) / Math.sqrt(fast);
  }, bend);
  if (!path || path.time < REST) return null;
  const skid = touchdown(path, [gx, gy], BRAKE[0] * 1.03, REST);
  return { path, skid, miss: skid.miss };
}

/** About the same on the way into the bin, without a flight to show for it, in a few large steps: this is quick enough to look at many ways to knock each other before one is worked out. */
function glance({ x, y, most, pace, goal: { x: gx, y: gy, wide } }, u, v) {
  const thick = GRAVITY / most ** 2, h = GLANCE;
  u /= pace; v /= pace;
  for (let t = 0; t < LATE; t += h) {
    let k = thick * Math.sqrt(u * u + v * v) * h / 2;
    const mu = u - k * u, mv = v + GRAVITY * h / 2 - k * v, fromX = x, fromY = y;
    k = thick * Math.sqrt(mu * mu + mv * mv) * h;
    x += mu * h; y += mv * h; u -= k * mu; v += GRAVITY * h - k * mv;
    if (mv > 0 && y >= gy) return fromY < gy ? Math.max(Math.abs(fromX + (x - fromX) * (gy - fromY) / (y - fromY) - gx) - wide, 0) : NEVER;
  }
  return NEVER;
}

const rough = new Float64Array(4);
/** What the air takes of a speed on the way to something h away: that depends on how far it is, and not on how fast it goes. With this a flight is one sum instead of many steps, and is only wrong by as much as its way is bent. */
function toll(hx, hy, most) {
  const x = GRAVITY / most ** 2 * Math.sqrt(hx * hx + hy * hy) * 1.05 + 1e-3, grown = Math.exp(x), much = grown - 1;
  return { left: 1 / grown, more: much / x, fall: GRAVITY * ((grown * grown - 1) / 2 - x) / (2 * much * much), pull: GRAVITY * (1 + 1 / grown) / 2 };
}
/** The speed that takes something there in this time, and the one it arrives with. */
function leap(hx, hy, time, { left, more, fall, pull }) {
  const share = more / time, u = hx * share, v = (hy - fall * time * time) * share;
  rough[0] = u; rough[1] = v; rough[2] = u * left; rough[3] = v * left + pull * time;
  return rough;
}
/** How far above or below that place it passes with this speed, across its way. NaN if it never gets there. */
function passes(hx, hy, u, v, { left, more, fall, pull }) {
  const share = hx / u, time = share * more, on = u * left, down = rough[3] = v * left + pull * time;
  return share > 0 && time < 1.1 ? (v * share + fall * time * time - hy) * on / Math.sqrt(on * on + down * down) : NaN;
}
/**
 * How two would have to push each other to go on to one exact place each, in rough sums. For every time that b may take there
 * is one such push, and with a few of these a comes by its own place as well. `come` tells a where it is and how fast if this is
 * what the push does to the speed of b. `found` gets that, and whether the two are on their way down by the time they are there.
 */
function pushes(a, b, come, found) {
  const { goal: { x: gx, y: gy }, mass, pace } = a, hx = b.goal.x - b.x, hy = b.goal.y - b.y, own = toll(hx, hy, b.most), other = toll(gx - a.x, gy - a.y, a.most), heavy = b.mass / mass;
  let du, dv, down;
  const miss = time => {
    const [u, v, , falls] = leap(hx, hy, time, own);
    down = falls > 0; du = u * b.pace - b.vx; dv = v * b.pace - b.vy;
    return come && !come(du, dv) ? NaN : passes(gx - a.x, gy - a.y, (a.vx - du * heavy) / pace, (a.vy - dv * heavy) / pace, other);
  };
  for (let time = 0.06, before = NaN; time < 1.1; time *= 1.3) {
    const now = miss(time);
    if (before * now < 0) {
      let low = time / 1.3, high = time, c = before, d = now;
      for (let k = 0; k < 4; k++) { const middle = (low * d - high * c) / (d - c), off = miss(middle); if (off * c > 0) { low = middle; c = off; } else { high = middle; d = off; } }
      found(du, dv, [rough[3] > 0, down]);
    }
    before = now;
  }
}

/** How two that touch stand to each other: the way from one middle to the other, how fast they come together along it, and what kinds of push the paper allows. */
function stand(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, far = Math.sqrt(dx * dx + dy * dy), nx = dx / far, ny = dy / far, vx = a.vx - b.vx, vy = a.vy - b.vy, light = 1 / a.mass + 1 / b.mass;
  const closing = vx * nx + vy * ny, slip = vy * nx - vx * ny, turning = a.spin * a.reach + b.spin * b.reach, apart = closing + Math.max(a.grow + b.grow, 0) + 8; // less than that, and they would still press on
  /** What share of the speed along the push may come back if this much of it goes sideways: [least, most]. Paper is no rubber, and energy, that of spinning included, does not come out of nothing. */
  const bounds = slant => {
    const straight = 1 / Math.sqrt(1 + slant * slant), speed = (closing + slant * slip) * straight, hit = speed + slant * turning * straight; // along the push: of the middles, and of the paper that touches
    if (Math.abs(slant) > SLANT || speed < SOFT || hit <= 0) return [1, 0];
    const skin = hit / (speed * (1 + SOLID * (slant * straight) ** 2));
    return [Math.max(GIVE[0], apart / (speed * straight) - 1, (1 + GIVE[0]) * skin - 1), Math.min(GIVE[1], (1 + GIVE[1]) * skin - 1)];
  };
  /** Which push changes the speed of b by this: [give, slant, how far that is out of bounds]. */
  const asks = (du, dv) => {
    const along = du * nx + dv * ny, slant = (dv * nx - du * ny) / along, [least, most] = bounds(slant), give = Math.sqrt(du * du + dv * dv) * b.mass * light * Math.sqrt(1 + slant * slant) / (closing + slant * slip) - 1;
    return [give, slant, along <= 0 || least > most ? NEVER : Math.max(least - give, give - most, 0)];
  };
  /** What becomes of the two after a push. Null if one of them would be faster than anything here ever is. */
  const push = (give, slant) => {
    const straight = 1 / Math.sqrt(1 + slant * slant), hard = (1 + give) * (closing + slant * slip) * straight / light, along = hard * straight, aside = along * slant, x = along * nx - aside * ny, y = along * ny + aside * nx;
    const ways = [[a, -1], [b, 1]].map(([ball, sign]) => ({ ball, u: ball.vx + sign * x / ball.mass, v: ball.vy + sign * y / ball.mass, spin: ball.spin - SOLID * aside / (ball.mass * ball.reach) }));
    return ways.some(({ ball: { pace }, u, v, spin }) => Math.abs(spin) > TWIRL * pace || u * u + v * v > (HARDEST * pace) ** 2) ? null : { give, slant, x, y, hard, ways };
  };
  return { closing, bounds, asks, push };
}

/**
 * How two that touch may push each other so that both get home from there, all by themselves. Which facets of the paper meet
 * and how hard it is there is up to chance, within the bounds above, and this looks for such a chance. `accept` gets the push
 * and the two new ways, and says whether they will do.
 */
function part(a, b, rand, accept) {
  const { closing, bounds, asks, push } = stand(a, b);
  if (closing < SOFT) return null;
  /** The same, and where it takes them. */
  const go = (give, slant, downs) => {
    const found = push(give, slant);
    if (!found) return null;
    found.cost = 0; found.downs = downs;
    for (const [i, way] of found.ways.entries()) {
      const { ball, u, v, spin } = way, { pace, law, angle } = ball, turn = spin / pace, end = reach(ball, u / pace, v / pace, law && ((t, fast, u, v) => law(turn, angle + turn * t, fast, u, v)), downs[i]);
      if (!end) return null;
      Object.assign(way, end);
      if (Math.abs(end.miss) < 0.02) way.miss = 0;
      found.cost += Math.abs(way.miss);
    }
    return found;
  };
  /** From there step by step to where nobody misses any more. On the way it may leave the bounds, but it has to be back by then. */
  const mend = (give, slant, downs) => {
    let best = go(give, slant, downs);
    for (let i = 0; best?.cost && i < 5; i++) {
      const { give, slant, ways: [one, two] } = best, e = 0.002, f = slant < 0 ? e : -e, more = go(give + e, slant, downs), side = go(give, slant + f, downs);
      if (!more || !side) return null;
      const [[a, b], [c, d]] = [0, 1].map(k => [(more.ways[k].miss - best.ways[k].miss) / e, (side.ways[k].miss - best.ways[k].miss) / f]);
      let de, ds;
      if (one.miss && two.miss) { const det = a * d - b * c; if (!det) return null; de = (two.miss * b - one.miss * d) / det; ds = (one.miss * c - two.miss * a) / det; }
      else { const [g, h, miss] = one.miss ? [a, b, one.miss] : [c, d, two.miss], much = g * g * 0.15 + h * h; if (!much) return null; de = -miss * g * 0.15 / much; ds = -miss * h / much; }
      let next = null;
      for (let k = 0; k < 3 && !next; k++, de /= 2, ds /= 2) next = go(give + clamp(de, -0.3, 0.3), slant + clamp(ds, -0.6, 0.6), downs);
      if (!next || next.cost > best.cost * 1.5) return null;
      best = next;
    }
    if (!best || best.cost) return null;
    const [least, most] = bounds(best.slant);
    return best.give >= least && best.give <= most ? best : null;
  };
  // Many are looked at, and the most promising ones worked out. The straighter a push, the more it looks like one.
  const likely = [];
  if (a.goal.wide && b.goal.wide) for (let i = 0, looks = 0; i < 80 && looks < 24; i++) {
    const slant = (rand() * 2 - 1) * SLANT, [least, most] = bounds(slant);
    if (least > most) continue;
    const give = least + (most - least) * rand(), found = push(give, slant);
    looks++;
    if (!found) continue;
    const cost = found.ways.reduce((sum, { ball, u, v }) => sum + glance(ball, u, v), 20 * Math.abs(slant));
    if (cost < 160) likely.push({ give, slant, downs: [true, true], cost });
  } else pushes(a, b, null, (du, dv, downs) => {
    const [give, slant, off] = asks(du, dv);
    if (off < 0.1) likely.push({ give: clamp(give, ...bounds(slant)), slant, downs, cost: Math.abs(slant) });
  });
  for (const { give, slant, downs } of likely.sort((a, b) => a.cost - b.cost).slice(0, 3)) { const found = mend(give, slant, downs), done = found && accept(found); if (done) return done; }
  return null;
}

/** The way of something that is let go here and is there after so many seconds, or very nearly there, and goes on for a moment. */
function send([x, y], [gx, gy], time, most, on) {
  let [u, v] = leap(gx - x, gy - y, time, toll(gx - x, gy - y, most));
  for (let i = 0; i < 4; i++) {
    const path = soar([x, y], [u, v], most, (x, y, t) => t - time - on), fast = Math.hypot(u, v);
    if (!path || fast > HARDEST) return null;
    const [ex, ey] = path.tell(time, p), dx = gx - ex, dy = gy - ey;
    if (Math.abs(dx) + Math.abs(dy) < 2) return path;
    // The air eats up more of what is added along its way than of what is added across.
    const c = u / fast, s = v / fast, thick = GRAVITY / most ** 2 * fast * time, along = (dx * c + dy * s) * (1 + thick) / time / 1.15, aside = (dy * c - dx * s) * thick / Math.log(1 + thick) / time;
    u += along * c - aside * s; v += along * s + aside * c;
  }
  return null;
}

/**
 * On purpose, as in billiards: where a ball that is in the air could be hit, and how hard, so that it goes on to its place
 * another way, sooner or later than it was going to, and the one that hits it goes on to its own. Only few moments are right
 * for that. They are looked for in rough sums, more and more closely around what nearly does, and then a throw is aimed at
 * one of them. This is only for the way back. With the way it gives what to look `near` to if that was almost right.
 */
function cue(marks, set, mass, own, at, near) {
  const { from, rand, grown, air, pace } = set, between = range(rand), size = grown(0), a = { mass, pace, spin: between(4, 14) * (rand() < 0.5 ? -1 : 1), goal: home(set) };
  let one, last, heavy, when, most, side, long, whole, there, m, best = NEVER, wide = 1, middle = null, more = 0, extra = 0;
  /** Whom to hit, and how long there is time for that. */
  const mark = one => { last = Math.min(one.start + one.flight.lands - at - 0.07, 0.8); heavy = one.body.mass / mass; return one; };
  if (near && (one = marks.find(({ body }) => body === near.body))) { ({ middle, more, extra } = near); mark(one); }
  /** How far it is from a push that does it, and where the thrown one has to be by then, and how fast. */
  const look = () => {
    let bad = NEVER, place = null;
    const mine = a.reach = own * size(1 - long / whole), theirs = m.reach, spun = 25 / SOLID / Math.max(1 / theirs, heavy / mine);
    a.x = m.x; a.y = m.y; a.most = most; a.grow = (own * size(1 - (long + 1e-3) / whole) - mine) * 1e3 * pace;
    pushes(a, m, (du, dv) => {
      // The push goes about through the middles, but only so far beside them that nobody spins too much of it. So it is known from which side it has to come, and how fast it does.
      const much = Math.sqrt(du * du + dv * dv), s = side * Math.min(0.3, spun / much), c = Math.sqrt(1 - s * s), reach = (mine + theirs) / much;
      a.x = m.x - (du * c - dv * s) * reach; a.y = m.y - (du * s + dv * c) * reach;
      const [u, v, vx, vy] = leap(a.x - from[0], a.y - from[1], long, there);
      a.vx = vx * pace + more; a.vy = vy * pace + extra;
      return u * u + v * v < HARDEST * HARDEST;
    }, (du, dv) => {
      const { closing, asks, push } = stand(a, m), [give, slant, out] = asks(du, dv), off = closing < 2 * SOFT ? 9 - closing / 1000 : out < 5 ? (push(give, slant) ? out : 1 + out) : 8;
      if (off < bad) { bad = off; place = [a.x, a.y, a.vx, a.vy]; }
    });
    return [bad, place];
  };
  for (let i = 0; i < 60; i++) {
    if (middle) { [when, most, side] = middle; when += between(-0.06, 0.06) * wide; most *= 1 + between(-0.15, 0.15) * wide; side = clamp(side + between(-1, 1) * wide, -1, 1); if (when < at + 0.06 || when > at + last) continue; }
    else {
      one = mark(marks[Math.floor(rand() * marks.length)]);
      when = at + between(0.06, last); most = air(); side = between(-1, 1);
    }
    long = (when - at) * pace; whole = Math.max(long * 1.8, 0.7);
    const { flight, start, body } = one, [x, y] = flight.spot(when - start, p), far = Math.sqrt((x - from[0]) ** 2 + (y - from[1]) ** 2);
    if (when - start < FIRST || far > long * HARDEST * 0.7) continue;
    m = flight.motion(when - start);
    if (m.held) continue;
    m.mass = body.mass; m.reach = m.size * body.radius; m.grow *= body.radius; m.pace = flight.scene.pace; m.goal = home(flight.scene);
    there = toll(m.x - from[0], m.y - from[1], most);
    const [bad, place] = look();
    if (bad < best) { best = bad; middle = [when, most, side]; } else if (middle) wide *= 0.9;
    if (bad) continue;
    const shot = send(from, place, long, most, REST * 1.5 * pace);
    if (!shot) return null;
    const [, , u, v] = shot.tell(long, p), dx = u * pace - place[2], dy = v * pace - place[3];
    if (Math.abs(dx) + Math.abs(dy) < 20) return { way: { parts: [shot], rate: a.spin / pace * set.sense, near: 0, whole }, near: { body, middle: [when, most, side], more, extra } };
    more += dx; extra += dy; best = NEVER; // by so much it is faster there than the sums say
  }
  return null;
}

export class Traffic {
  #air = new Map();       // body -> what flying() makes of it
  #still = new Map();     // body -> { x, y, reach, from, to } if it is not in the air, but looks like a ball there and then
  #seen = [[], []];       // the last few that have left, there and back, whose ways the next one does not repeat
  #sketches = new WeakMap(); // flight -> what the eye keeps of it
  #asked = new WeakMap(); // body -> { since, keen, direct, tries, notes, near } as long as it waits, notes being what plan() has learnt, near an aimed throw that was almost right, and for a promise { way, mine }: what goes where and when

  /** This one is about to be a ball, or is one, and waits at this place on the screen between two times. Nobody flies through it. Until it is thrown, or leave() takes it away. */
  still(body, { x, y, size }, from, to) { this.#still.set(body, { x, y, reach: body.radius * size, from, to }); }

  /**
   * Looks for a throw that leaves at the time `start` and gets everybody home, for at most `spend` milliseconds. True: the ball is
   * on its way with `body.flight` and `body.start`, and others that it is going to hit have got new flights, the same as before up
   * to that knock. False: ask again a moment later.
   *
   * @param {object} body { radius: how far it reaches at size 1, on average, for paper is not round, mass, sense: 1 if a growing angle is clockwise, or -1, fixed: its flight is a promise, and nobody may change it }
   * @param {object} scene What plan() takes. For one with a promise it has to be the same every time, with the same chances.
   * @param {number} start
   * @param {number} spend
   */
  admit(body, scene, start, spend) {
    const begun = performance.now(), { rand, back, from, to, size, window, style, lift = 0, avoid = [] } = scene, { fixed, radius, mass } = body, way = back ? 1 : 0, given = { ...scene, sense: body.sense, round: radius };
    for (const [other, { end }] of this.#air) if (end <= start - 0.1) this.#air.delete(other);
    if (this.#still.has(body)) this.#still.get(body).to = Math.max(this.#still.get(body).to, start + HANGS); // it does not leave as soon as was thought
    if (!this.#asked.has(body)) this.#asked.set(body, { since: start, keen: !fixed && rand() < KEEN[way], direct: !fixed && rand() < DIRECT, tries: 0, notes: { found: 0, fails: {} } });
    const asked = this.#asked.get(body), waits = start - asked.since, others = [...this.#air.values()].filter(one => one.end > start);
    if (fixed) return this.#keep(body, given, start, others);
    given.notes = asked.notes;
    if (waits > WISH) given.style = undefined;
    // For a moment it only takes what does not look like its neighbours, unless it has been told how to fly, or goes where nobody sees it.
    const row = this.#seen[way], free = !style && !(back && from[1] > window[1]), choosy = free && waits < CHOOSY, fussy = free && waits < FUSSY && row.length > 0;
    const beside = fussy && this.#nearby(row, start), apart = Math.min(2 - 2 * waits / FUSSY, 1) * window[1];
    const stale = (flight, hit = 0) => (choosy && rand() < DULL[way][hit] && this.#sketch(flight).dull) || (fussy && this.#stale(flight, beside, apart * OTHER[way][hit]));
    if (fussy && back) given.last = beside[0] ?? beside[2];
    given.avoid = !choosy ? avoid.slice(-1) : back && !asked.direct ? ['drive', ...avoid] : avoid;
    // As long as somebody is right in front of it, it need not even try.
    const hand = back ? { x: to[0], y: to[1], size } : seen({ x: from[0], y: from[1], z: lift }, window);
    if (others.some(one => one.start <= start && (one.flight.spot(start - one.start, p), Math.hypot(p[0] - hand.x, p[1] - hand.y) <= one.body.radius * p[4] + radius * hand.size))) return false;
    // On the way there enough of them meet by chance. Coming back everybody has a place of his own to go to, and it takes aim.
    const marks = back && avoid.at(-1) !== 'carom' ? others.filter(one => !one.body.fixed && one.start + one.flight.lands > start + 0.2) : [], eager = asked.keen && (back ? marks : others).length && (waits < EAGER || (waits < PRESSED && asked.tries < TRIES));
    // Once it does not wait for that any more, one try in four still takes aim, and the rest just look for a free way.
    for (let i = 0, took = 0; i < MANY && (!i || took + 2 * took / i < spend); i++, took = performance.now() - begun, asked.tries++) {
      let aimed = null;
      const flight = marks.length && (eager || i % 4 === 1) ? shoot(given, set => (aimed = cue(marks, set, mass, radius, start, asked.near))?.way) : plan(given);
      const news = flight && (aimed || (eager && !back) || !stale(flight)) && new Map([[body, flying(body, flight, start, [], start)]]), done = news && this.#settle(news, rand, begun + Math.max(spend, 0.6) + 0.3, waits < SHY);
      if (done && (news.best > GOOD || !eager) && !((aimed || eager || news.size > 1) && stale(news.get(body).flight, news.best > GOOD ? 1 : 0))) {
        row.push(body);
        if (row.length > 4) row.shift();
        return this.#commit(news);
      }
      // Close to a throw that was almost right there is often one that is. If it leads to nothing for a while, any other may do.
      const { near } = asked;
      if (!near) asked.near = aimed && { ...aimed.near, left: CLOSE[news?.best ? 1 : 0] };
      else if (!near.left--) asked.near = null;
      else if (aimed && news?.best) Object.assign(near, aimed.near);
    }
    return false;
  }

  #sketch(flight) { if (!this.#sketches.has(flight)) this.#sketches.set(flight, sketch(flight)); return this.#sketches.get(flight); }

  /** What there is to see of those in a row that leave last before a moment, and first after it: [last, the one before that, next, the one after that]. */
  #nearby(row, start) {
    const line = row.slice().sort((a, b) => a.start - b.start), k = line.filter(one => one.start <= start).length;
    return [k - 1, k - 2, k, k + 1].map(i => line[i] && this.#sketch(line[i].flight));
  }

  /** Whether a way looks too much like the last one or the next one, with fewer pixels than that `apart`, or is the third plain arch in a row. */
  #stale(flight, [last, before, next, after], apart) {
    const mine = this.#sketch(flight);
    return (mine.plain && (last?.plain ? before?.plain || next?.plain : next?.plain && after?.plain)) || [last, next].some(one => one && unlike(mine, one) < apart);
  }

  /** One with a promised flight. It gets the first moment at which its way is free, and from now on the others keep out of it. */
  #keep(body, scene, start, others) {
    const asked = this.#asked.get(body), way = [...scene.from, ...scene.to].join();
    if (asked.way !== way) { // the first time, or the page has moved
      const flight = plan(scene), left = Math.max(asked.since + PATIENCE - start, 0);
      let mine = null;
      for (let late = 0; ; late += TICK) {
        mine = flying(body, flight, start + Math.min(late, left), [], NEVER);
        if (late >= left || (!this.#through(mine, mine.start, mine.end) && others.every(one => one.body === body || meet(mine, one, mine.start, NEVER) === NEVER))) break;
      }
      this.#air.set(body, mine);
      Object.assign(asked, { way, mine });
    }
    return start >= asked.mine.start && this.#commit(new Map([[body, asked.mine]]));
  }

  /** It is none of the balls any more: it lies flat, or in the bin, or everybody has been taken off the page. */
  leave(body) { this.#air.delete(body); this.#still.delete(body); }

  /** Whether one of them flies through a ball that is not in the air, between two times. Those that lie on each other at first may part. */
  #through({ body, start, map: { first, places } }, from, to) {
    for (const [who, still] of this.#still) {
      const begin = Math.max(from, still.from), end = Math.min(to, still.to);
      if (who === body || begin >= end) continue;
      /** Whether it touches that one anywhere on the line from one place on its chart to another. */
      const close = (i, j) => {
        const x = still.x - places[i], y = still.y - places[i + 1], u = places[j] - places[i], v = places[j + 1] - places[i + 1], s = clamp((x * u + y * v) / (u * u + v * v || 1), 0, 1);
        return Math.hypot(x - u * s, y - v * s) < Math.min(places[i + 2], places[j + 2]) + still.reach;
      };
      let inside = begin <= start && close(0, 0);
      for (let i = 3 * Math.max(Math.floor(begin / TICK) - first, 0); i + 3 < places.length && (first + i / 3) * TICK < end; i += 3) {
        const near = close(i, i + 3);
        if (near && !inside) return true;
        inside &&= near;
      }
    }
    return false;
  }

  #commit(news) {
    for (const state of news.values()) {
      state.touched = NEVER;
      this.#still.delete(state.body);
      this.#air.set(state.body, state);
      state.body.flight = state.flight;
      state.body.start = state.start;
    }
    return true;
  }

  /** Takes back every knock of one ball after a time, and so for the other one in it, and for whoever that one would have met later. */
  #undo(news, who, after) {
    const old = news.get(who) ?? this.#air.get(who), others = [];
    if (!old) return;
    let { flight, past } = old, at = NEVER;
    while (past.length && past.at(-1).at > after) { const gone = past.at(-1); past = past.slice(0, -1); flight = gone.was; at = gone.at; others.push(gone); }
    if (at === NEVER) return;
    news.set(who, flying(who, flight, old.start, past, Math.min(old.touched, at), old.map, at));
    for (const { by, at } of others) this.#undo(news, by, at - 1e-9);
  }

  /** Whether everybody gets home with these new flights among the others. Gives all that changes, or null, also if there is no answer by `until`. */
  #settle(news, rand, until, shy) {
    news.best = 0; // the hardest knock that anybody sees
    for (let knocks = 0; ; knocks++) {
      let at = NEVER, pair = null;
      const all = new Map([...this.#air, ...news]), fresh = [...news.values()].filter(one => one.touched < NEVER);
      for (const one of fresh) {
        all.delete(one.body); // every two of them once
        for (const other of all.values()) {
          const t = meet(one, other, Math.min(one.touched, other.touched), at);
          if (t < at) { at = t; pair = [one, other]; }
        }
      }
      if (shy && fresh.some(one => this.#through(one, one.touched, Math.min(at, one.end)))) return null;
      if (!pair) return fresh.some(lost) ? null : news;
      if (knocks === DEEP || (knocks && performance.now() > until) || !this.#knock(pair, at, news, rand)) return null;
      for (const one of news.values()) if (one.touched < at) one.touched = at; // up to here nobody meets anybody any more
    }
  }

  /** Lets two of them hit each other. False if there is no way to do that after which both get home. */
  #knock(pair, at, news, rand) {
    const told = pair.map(({ body, flight, start }) => {
      const since = at - start;
      if (body.fixed || since < FIRST || flight.lands - since < REST) return null;
      const m = flight.motion(since), { scene, law } = flight;
      return m.held ? null : { ...m, angle: m.angle * scene.sense, reach: m.size * body.radius, grow: m.grow * body.radius, mass: body.mass, pace: scene.pace, law, goal: home(scene) };
    });
    if (!told[0] || !told[1]) return false;
    return !!part(...told, rand, ({ ways, x, y, hard }) => {
      const next = pair.map(({ flight, past, body, start }, i) => {
        const sign = i ? 1 : -1, { path, skid } = ways[i], was = past.find(gone => gone.at > at)?.was ?? flight; // what it was going to do after this moment is off
        const other = skid && touchdown(path, skid.goal, flight.scene.brake(), REST), end = other?.fair ? other : skid; // the page stops one sooner than the next, too
        if (skid) path.time = end.from;
        return divert(was, at - start, { path, skid: end }, ways[i].spin, { time: at - start, x: told[i].x, on: 'ball', nx: sign * x / hard, ny: sign * y / hard, hard: hard / body.mass / 1.3 });
      });
      if (!next[0] || !next[1]) return false;
      if (told[0].y > 0) news.best = Math.max(news.best, hard / Math.min(told[0].mass, told[1].mass));
      for (const { body } of pair) this.#undo(news, body, at);
      for (const [i, { body }] of pair.entries()) {
        const { flight, past, start, map } = news.get(body) ?? this.#air.get(body);
        news.set(body, flying(body, next[i], start, [...past, { at, was: flight, by: pair[1 - i].body }], at, map, at));
      }
      return true;
    });
  }
}
