// A sheet of paper: a mesh that hardly stretches, folds easily along a random network of creases, and is squeezed into
// a ball by a shrinking sphere. Position-based dynamics; units are CSS pixels, x right, y down, z towards the viewer.

import { TAU, clamp, random, range, smooth } from './maths.js';

const VERTICES = 1500;
const PANELS = 70;        // flat facets between creases
const ITERATIONS = 9;
const LOOSE = 0.004;      // stiffness where two facets meet; so little that one pass a step does
export const STEP = 1 / 120; // the paper's own clock. Screens may be faster: what they show lies between the last two steps.

/** Where the hands pull: at any angle, from corner to corner, or from a side and perhaps a little askew. */
const anywhere = (x, y) => [x, y];
const cornerwise = (x, y, width, height) => { const l = Math.hypot(width, height); return [Math.sign(x || 1) * width / l, Math.sign(y || 1) * height / l]; };
const sideways = (x, y) => { const l = Math.hypot(x ** 3, y ** 3); return [x ** 3 / l, y ** 3 / l]; };
/** All that waits lies in one heap, which moves in the direction of the pull. */
const together = ({ nx, ny }) => [nx, ny, 1e9];

/**
 * The ways to smooth a ball out again. Each one says:
 *
 * - `plan`: `time` in seconds, `level` how soon it lies level, `wave` how gradually the paper gives way from one place to the
 *   next, `sudden` for a jerk instead of a steady pull, `soft` how hard it is held back, and `tugs` as [from, length, strength]
 *   in shares of the time.
 * - `axis`: the direction of the pull.
 * - `turn`: when a point's turn comes, from 0 to 1. `along` and `off` tell where it lies along the pull and beside it, `far`
 *   how far from the middle, `facet` is chance, the same for all of one facet.
 * - `wait`: where a point waits until then: on a line from the middle in the direction of the first two, no farther out than
 *   the third. And `place`: how far out the heap has come by now. Without these it stays in the middle.
 */
const WAYS = {
  /** Let go of, it springs open at once and trembles. */
  spring: {
    plan: between => ({ time: between(0.6, 0.95), level: between(0.3, 0.5), wave: between(0.6, 1), sudden: true, soft: 0.38, tremble: between(0.22, 0.38), beat: between(3, 5), tugs: [[between(0, 0.04), between(0.32, 0.44), 1]] }),
  },
  /** Pulled at two opposite ends: first a twisted strip, then it widens. */
  corners: {
    plan: between => ({ time: between(0.75, 1.25), level: between(0.18, 0.32), wave: between(0.3, 0.5), tugs: [[0, between(0.28, 0.4), 0.4], [between(0.42, 0.5), between(0.34, 0.38), 0.6]] }),
    axis: cornerwise,
    turn: ({ off, wide }) => Math.abs(off) / wide,
    wait: ({ along, nx, ny }) => [Math.sign(along) * nx, Math.sign(along) * ny, Math.abs(along)],
    place: ({ long, done }) => long * smooth(done / 0.45),
  },
  /** One half is drawn out, and the rest is turned over like a page. */
  page: {
    plan: between => ({ time: between(0.8, 1.35), level: between(0.18, 0.3), wave: between(0.2, 0.35), tugs: [[0, between(0.3, 0.42), 0.28], [between(0.34, 0.42), between(0.42, 0.46), 0.72]] }),
    axis: sideways,
    turn: ({ along, long }) => Math.max(along / long, 0),
    wait: together,
    place: ({ long, edge }) => long * edge,
  },
  /** Two or three tugs, with a rest after each. */
  tugs: {
    plan: (between, rand) => {
      const many = rand() < 0.5 ? 2 : 3, one = 0.88 / many;
      return { time: between(0.4, 0.5) * many, level: between(0.4, 0.8), wave: between(0.4, 0.7), sudden: true, soft: 0.55, tugs: Array.from({ length: many }, (_, i) => [i * one + between(0, 0.06), one * between(0.4, 0.65), between(0.7, 1.3)]) };
    },
    turn: ({ side, facet }) => side * 0.65 + facet * 0.35,
  },
  /** Pressed flat in the middle, and from there outwards. */
  middle: {
    plan: between => ({ time: between(0.65, 1.2), level: between(0.2, 0.4), wave: between(0.2, 0.4), tugs: [[between(0, 0.05), between(0.72, 0.82), 1]] }),
    turn: ({ far, reach }) => far / reach,
    wait: ({ x, y, far }) => [x / (far || 1), y / (far || 1), far],
    place: ({ reach, edge }) => reach * edge,
  },
  /** Rolls to one edge, and then across, leaving the flat sheet behind. */
  roll: {
    plan: between => { const start = between(0.2, 0.28); return { time: between(0.95, 1.5), level: start * 0.9, wave: between(0.16, 0.26), start, tugs: [[start, 0.86 - start, 1]] }; },
    axis: sideways,
    turn: ({ side }) => side,
    wait: together,
    place: ({ long, edge, t, start }) => long * (2 * edge - smooth(t / start)),
    rolls: true,
  },
  /** One corner comes loose, and then it relaxes facet by facet, in no hurry. */
  relax: {
    plan: between => { const wait = between(0.16, 0.34); return { time: between(1.1, 1.5), level: between(0.6, 0.85), wave: between(0.4, 0.6), tugs: [[0, wait + 0.1, 0.28], [wait, 0.86 - wait, 0.72]] }; },
    turn: ({ side, facet }) => Math.max(0.25 + facet * 0.75 - smooth((side - 0.6) / 0.4) * 0.9, 0),
  },
  /** Quickly half open, and then a palm goes over it from one side to the other. */
  palm: {
    plan: between => { const open = between(0.26, 0.36); return { time: between(0.95, 1.45), level: open, wave: between(0.5, 0.9), soft: 0.55, palm: [open + between(0.03, 0.12), between(0.42, 0.5)], tugs: [[0, open, 1]] }; },
  },
};
const outward = ({ far, reach, facet }) => (far / reach) * 0.4 + facet * 0.3; // for those that say nothing about the turn
/** Their names. */
export const OPENINGS = Object.keys(WAYS);

/** Plans how a ball is going to be opened: in the way called `name`, or in any but `avoid`. `angle` is where it starts from. */
export function opening({ rand, name, avoid }) {
  const others = OPENINGS.filter(other => other !== avoid), pick = Math.floor(rand() * others.length), angle = rand() * TAU;
  if (!WAYS[name]) name = others[pick];
  const plan = WAYS[name].plan(range(rand), rand), all = plan.tugs.reduce((sum, tug) => sum + tug[2], 0);
  for (const tug of plan.tugs) tug[2] /= all;
  return { name, angle, ...plan };
}

export class Sheet {
  #way = null; // how it is being opened, and for every point: when its turn comes, and where it waits until then

  constructor(width, height, seed) {
    const rand = random(seed);
    this.seed = seed;
    this.width = width;
    this.height = height;
    this.reach = Math.hypot(width, height) / 2;
    this.ball = clamp(0.165 * Math.sqrt(width * height), 13, this.reach * 0.8);

    const gap = Math.max(Math.sqrt((width * height) / VERTICES), 3);
    const cols = Math.max(Math.round(width / gap), 6) + 1;
    const rows = Math.max(Math.round(height / gap), 6) + 1;
    const dx = width / (cols - 1), dy = height / (rows - 1);
    const count = (this.count = cols * rows);

    this.flat = new Float32Array(count * 3);
    this.uv = new Float32Array(count * 2);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const x = (c + (c > 0 && c < cols - 1 ? (rand() - 0.5) * 0.62 : 0)) * dx;
        const y = (r + (r > 0 && r < rows - 1 ? (rand() - 0.5) * 0.62 : 0)) * dy;
        this.flat[i * 3] = x - width / 2;
        this.flat[i * 3 + 1] = y - height / 2;
        this.uv[i * 2] = x / width;
        this.uv[i * 2 + 1] = y / height;
      }
    }

    const triangles = [];
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
        if (rand() < 0.5) triangles.push(a, d, b, b, d, e);
        else triangles.push(a, d, e, a, e, b);
      }
    }
    this.index = new Uint16Array(triangles);

    // Facets: every vertex belongs to its nearest seed. Each facet tilts its own way, which is where creases come from.
    const seeds = Array.from({ length: PANELS }, () => [(rand() - 0.5) * width, (rand() - 0.5) * height, rand() - 0.5, (rand() - 0.5) * 2, (rand() - 0.5) * 2]);
    const panel = new Uint8Array(count);
    this.crease = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = this.flat[i * 3], y = this.flat[i * 3 + 1];
      let best = Infinity;
      for (let s = 0; s < PANELS; s++) {
        const d = (x - seeds[s][0]) ** 2 + (y - seeds[s][1]) ** 2;
        if (d < best) { best = d; panel[i] = s; }
      }
      const [sx, sy, up, tx, ty] = seeds[panel[i]];
      const span = Math.sqrt((width * height) / PANELS);
      this.crease[i] = up + ((x - sx) * tx + (y - sy) * ty) / span * 0.5;
    }
    // Fingers are not a smooth sphere: some facets are pressed deeper than others, which leaves ridges between them.
    this.ceiling = this.crease.map(c => 1 - 0.34 * clamp(c * 0.75 + 0.5, 0, 1));
    this.#grasp(rand);

    this.links = this.#link(panel);
    this.position = this.flat.slice();
    this.previous = this.flat.slice();
    for (let i = 0; i < count; i++) this.position[i * 3 + 2] = this.previous[i * 3 + 2] = this.crease[i] * gap * 0.12;
    this.radius = this.reach;
    this.dents = new Float32Array(count);
    /** The last two states, ready for the graphics card. `now` is the newer one. */
    this.skins = [0, 1].map(() => ({ vertices: new Float32Array(count * 7), span: 0, low: 0, radius: this.radius, stamp: 0 }));
    [this.before, this.now] = this.skins;
    this.stamp = 0;
    this.skin(); this.skin();
  }

  /** Farthest point from the centre, and deepest point below it. */
  get span() { return this.now.span; }

  /**
   * How this one is crumpled. Nobody makes a sphere, and nobody makes the same ball twice: palm and fingers press flats
   * into it, it comes out long or squat, hard or loose, and pieces of the edge slip out between the fingers.
   */
  #grasp(rand) {
    const { width, height, flat, ceiling } = this;
    const between = range(rand);
    const direction = () => { const z = between(-1, 1), a = between(0, TAU), r = Math.sqrt(1 - z * z); return [Math.cos(a) * r, Math.sin(a) * r, z]; };
    this.ball *= between(0.88, 1.3);
    this.flats = Array.from({ length: Math.floor(between(3, 7)) }, () => [...direction(), between(0.5, 0.9)]);
    this.squash = Array.from({ length: 2 }, () => [...direction(), 2 * rand() ** 2]);

    const loose = between(0.12, 0.95), pieces = Math.floor(between(2, 10));
    for (let k = 0; k < pieces; k++) {
      const corner = rand() < 0.5, side = rand() < 0.5 ? -0.5 : 0.5, along = corner ? (rand() < 0.5 ? -0.5 : 0.5) : rand() - 0.5;
      const [x, y] = corner || rand() < 0.5 ? [along * width, side * height] : [side * width, along * height];
      const out = loose * between(0.3, 1), wide = this.ball * between(0.3, 0.95);
      for (let i = 0; i < this.count; i++) ceiling[i] += out * Math.exp(-((flat[i * 3] - x) ** 2 + (flat[i * 3 + 1] - y) ** 2) / wide ** 2);
    }

    // The hand closes in three squeezes: when each begins, how long it takes, and how much of the way it goes.
    const shares = [between(0.8, 1.6), between(0.5, 1.4), between(0.6, 1.3)], all = shares[0] + shares[1] + shares[2];
    const second = between(0.32, 0.46), third = between(0.62, 0.74);
    this.grips = [[0, second * between(0.8, 1.05), shares[0] / all], [second, between(0.16, 0.26), shares[1] / all], [third, 0.95 - third, shares[2] / all]];
    this.cup = between(0.012, 0.03) * (rand() < 0.2 ? -0.6 : 1);
  }

  /** Stretch links along every mesh edge, bend links across it. Bend links are loose where two facets meet. */
  #link(panel) {
    const tri = this.index, tips = new Map(), firm = [], loose = [];
    for (let t = 0; t < tri.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const a = tri[t + k], b = tri[t + ((k + 1) % 3)], tip = tri[t + ((k + 2) % 3)];
        const edge = a < b ? a * 65536 + b : b * 65536 + a, other = tips.get(edge);
        if (other === undefined) {
          tips.set(edge, tip);
          firm.push(a, b, 0.5);
        } else if (panel[other] === panel[tip]) firm.push(other, tip, 0.2);
        else loose.push(other, tip, LOOSE);
      }
    }
    this.loose = this.#sort(loose);
    return this.#sort(firm);
  }

  /**
   * Links that share a point have to wait for each other in the processor. So they are lined up in groups that share none,
   * which halves the time a step takes.
   */
  #sort(links) {
    const { flat } = this, count = links.length / 3, group = new Uint8Array(count), taken = new Uint32Array(this.count), start = new Uint32Array(33);
    for (let l = 0; l < count; l++) {
      const a = links[l * 3], b = links[l * 3 + 1], free = ~(taken[a] | taken[b]);
      group[l] = free ? 31 - Math.clz32(free & -free) : 31;
      taken[a] |= 1 << group[l];
      taken[b] |= 1 << group[l];
      start[group[l] + 1]++;
    }
    for (let g = 0; g < 32; g++) start[g + 1] += start[g];
    const ends = new (this.count * 3 > 65535 ? Uint32Array : Uint16Array)(count * 2), [stiffness, rest, pull] = [0, 0, 0].map(() => new Float32Array(count));
    for (let l = 0; l < count; l++) {
      const at = start[group[l]]++, a = links[l * 3] * 3, b = links[l * 3 + 1] * 3;
      ends[at * 2] = a;
      ends[at * 2 + 1] = b;
      stiffness[at] = links[l * 3 + 2];
      rest[at] = Math.sqrt((flat[a] - flat[b]) ** 2 + (flat[a + 1] - flat[b + 1]) ** 2);
      pull[at] = stiffness[at] * rest[at];
    }
    return { ends, stiffness, rest, pull }; // `ends` count in numbers, three to a point
  }

  #integrate(damping) {
    const p = this.position, q = this.previous;
    for (let i = 0; i < p.length; i++) {
      const v = (p[i] - q[i]) * damping;
      q[i] = p[i];
      p[i] += v;
    }
  }

  /** Brings every link closer to its own length; `times` stands for that many passes at once. */
  #relax({ ends, stiffness, pull }, times = 1) {
    const p = this.position;
    for (let l = 0, e = 0; l < stiffness.length; l++, e += 2) {
      const a = ends[e], b = ends[e + 1];
      const ax = p[a], ay = p[a + 1], az = p[a + 2], bx = p[b], by = p[b + 1], bz = p[b + 2];
      const x = bx - ax, y = by - ay, z = bz - az;
      const k = (stiffness[l] - pull[l] / Math.sqrt(x * x + y * y + z * z + 1e-12)) * times;
      p[a] = ax + x * k; p[a + 1] = ay + y * k; p[a + 2] = az + z * k;
      p[b] = bx - x * k; p[b + 1] = by - y * k; p[b + 2] = bz - z * k;
    }
  }

  /** Keeps the sheet inside the hand: a sphere at first, and the more its own shape the further `shaped` goes to 1. */
  #confine(radius, shaped) {
    const p = this.position, [[ax, ay, az, a], [bx, by, bz, b]] = this.squash, { ceiling, flats } = this, pressed = shaped >= 0.05;
    const walls = flats.map(flat => radius * (1 + (flat[3] - 1) * shaped)), nearest = Math.min(...walls);
    for (let i = 0, n = 0; i < p.length; i += 3, n++) {
      let x = p[i], y = p[i + 1], z = p[i + 2];
      const u = x * ax + y * ay + z * az, v = x * bx + y * by + z * bz, far = x * x + y * y + z * z;
      const d = Math.sqrt(far + shaped * (a * u * u + b * v * v)), limit = radius * (1 + (ceiling[n] - 1) * shaped);
      if (d > limit) { const k = limit / d; x *= k; y *= k; z *= k; }
      const room = Math.max(ceiling[n], 1);
      if (pressed && far > (nearest * room) ** 2) {
        for (let f = 0; f < flats.length; f++) {
          const flat = flats[f], over = x * flat[0] + y * flat[1] + z * flat[2] - walls[f] * room;
          if (over > 0) { x -= flat[0] * over; y -= flat[1] * over; z -= flat[2] * over; }
        }
      }
      p[i] = x; p[i + 1] = y; p[i + 2] = z;
    }
  }

  /** One step of being crumpled; `t` runs from 0 to 1. */
  squeeze(t) {
    const grip = this.grips.reduce((sum, [from, length, share]) => sum + share * smooth((t - from) / length), 0);
    this.radius = this.reach * (this.ball / this.reach) ** grip;
    this.#integrate(0.72);
    // The rim is pulled away from the viewer, so that the printed side ends up on the outside of the ball.
    const p = this.position, cup = this.reach * this.cup * smooth(t / 0.25) * (1 - smooth((t - 0.45) / 0.3));
    for (let i = 0; i < p.length; i += 3) {
      const out = (this.flat[i] ** 2 + this.flat[i + 1] ** 2) / this.reach ** 2;
      p[i + 2] += cup * (0.3 - out * 1.5) + cup * 0.9 * this.crease[i / 3];
    }
    this.#relax(this.loose, ITERATIONS);
    for (let k = 0; k < ITERATIONS; k++) { this.#relax(this.links); this.#confine(this.radius, smooth(t / 0.4)); }
    this.skin();
  }

  /** Gets ready to be opened in the way `opening()` has planned. */
  open(plan) {
    const { flat, count, width, height, reach } = this, { axis = anywhere, turn: when = outward, wait: where } = WAYS[plan.name];
    const [nx, ny] = axis(Math.cos(plan.angle), Math.sin(plan.angle), width, height);
    const long = (Math.abs(nx) * width + Math.abs(ny) * height) / 2, wide = (Math.abs(ny) * width + Math.abs(nx) * height) / 2;
    const turn = new Float32Array(count), side = new Float32Array(count), wait = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = flat[i * 3], y = flat[i * 3 + 1], along = x * nx + y * ny;
      side[i] = (along / long + 1) / 2;
      const spot = { x, y, nx, ny, along, off: x * ny - y * nx, long, wide, far: Math.hypot(x, y), reach, side: side[i], facet: clamp(this.crease[i] * 0.6 + 0.5, 0, 1) };
      turn[i] = when(spot);
      if (where) wait.set(where(spot), i * 3);
    }
    this.#way = { ...plan, nx, ny, long, turn, side, wait, open: new Float32Array(count), place: 0 };
  }

  /** One step of being smoothed out again. The creases stay visible until the very end. */
  unfold(t) {
    const way = this.#way, { place: whereabouts, rolls } = WAYS[way.name], { tugs, sudden, soft = 1, wave, palm, start, nx, ny, long, turn, side, wait, open } = way, { ball, reach, crease } = this;
    let done = 0;
    for (const [from, length, share] of tugs) { const u = clamp((t - from) / length, 0, 1); done += share * smooth(sudden ? u ** 0.75 : u); }
    const front = done * (1 + wave), edge = clamp(front - wave / 2, 0, 1);
    // Where the part that is still crumpled lies by now.
    const place = whereabouts?.({ long, reach, done, edge, t, start }) ?? 0, rolled = rolls ? (place - way.place) / ball : 0;
    this.#integrate(0.82);
    const p = this.position, q = this.previous, f = this.flat;
    const flatten = 1 - smooth((t - 0.55) / 0.4), high = Math.min(ball * 0.22, 9), swept = palm ? smooth((t - palm[0]) / palm[1]) * 1.5 - 0.1 : 0;
    const since = t - tugs[0][0] - tugs[0][1] * 0.4, shake = way.tremble && since > 0 ? reach * way.tremble * Math.exp(-3.5 * since) * Math.sin(since * way.beat * TAU) * flatten : 0;
    for (let i = 0, n = 0; i < p.length; i += 3, n++) {
      const share = smooth((front - turn[n]) / wave), closed = 1 - share, pull = 0.004 + 0.3 * soft * share * share;
      open[n] = share;
      if (closed > 0 && place !== way.place) { // what still waits moves along
        const far = wait[i + 2], step = (Math.min(far, place) - Math.min(far, way.place)) * closed;
        let mx = wait[i] * step, my = wait[i + 1] * step, mz = 0;
        if (rolled) {
          const over = rolled * closed, u = (p[i] - nx * way.place) * nx + (p[i + 1] - ny * way.place) * ny;
          mx += nx * p[i + 2] * over; my += ny * p[i + 2] * over; mz = -u * over;
        }
        p[i] += mx; p[i + 1] += my; p[i + 2] += mz;
        q[i] += mx; q[i + 1] += my; q[i + 2] += mz;
      }
      let z = high * flatten * crease[n], x = f[i], y = f[i + 1];
      if (palm) { // rough and a little short until the palm comes by, which pushes a swelling along in front of it
        const late = side[n] - swept, rough = 1 - smooth(-late / 0.22), tight = 1 - 0.09 * rough;
        z = high * rough * (2.4 * crease[n] + 2.2 * Math.exp(-((late - 0.06) ** 2) / 0.006) * smooth((t - palm[0]) / 0.06));
        x *= tight; y *= tight;
      }
      if (shake) z += shake * ((f[i] * f[i] + f[i + 1] * f[i + 1]) / (reach * reach) - 0.35);
      p[i] += (x - p[i]) * pull;
      p[i + 1] += (y - p[i + 1]) * pull;
      p[i + 2] += (z - p[i + 2]) * pull;
    }
    way.place = place;
    this.radius = ball + (reach * 1.25 - ball) * smooth(done);
    this.#relax(this.loose, 3);
    for (let k = 0; k < 3; k++) { this.#relax(this.links); if (front < 1 + wave) this.#release(ball * (1 + 0.3 * done), 1 - smooth(done / 0.6), place); }
    if (t > 0.9) {
      const k = smooth((t - 0.9) / 0.1);
      for (let i = 0; i < p.length; i++) p[i] += (f[i] - p[i]) * k;
    }
    this.skin();
  }

  /** The hand while it opens: what still waits is held together where it lies, and the rest has room. */
  #release(radius, shaped, place) {
    const p = this.position, [[ax, ay, az, a], [bx, by, bz, b]] = this.squash, { ceiling, flats } = this, { open, wait } = this.#way, room = this.reach * 1.25 - radius, pressed = shaped >= 0.05;
    for (let i = 0, n = 0; i < p.length; i += 3, n++) {
      const share = open[n];
      if (share >= 0.98) continue;
      const at = Math.min(wait[i + 2], place), cx = wait[i] * at, cy = wait[i + 1] * at, own = radius + room * share;
      let x = p[i] - cx, y = p[i + 1] - cy, z = p[i + 2];
      const u = x * ax + y * ay + z * az, v = x * bx + y * by + z * bz, d = Math.sqrt(x * x + y * y + z * z + shaped * (a * u * u + b * v * v)), limit = own * (1 + (ceiling[n] - 1) * shaped);
      if (d > limit) { const k = limit / d; x *= k; y *= k; z *= k; }
      if (pressed && share < 0.5) {
        const wide = Math.max(ceiling[n], 1);
        for (let k = 0; k < flats.length; k++) {
          const flat = flats[k], over = x * flat[0] + y * flat[1] + z * flat[2] - own * (1 + (flat[3] - 1) * shaped) * wide;
          if (over > 0) { x -= flat[0] * over; y -= flat[1] * over; z -= flat[2] * over; }
        }
      }
      p[i] = x + cx; p[i + 1] = y + cy; p[i + 2] = z;
    }
  }

  /** Position, normal and hollowness of every vertex, interleaved for the graphics card, in place of the older state. */
  skin() {
    [this.before, this.now] = [this.now, this.before];
    const { now, position: p, index: tri, dents } = this, out = now.vertices;
    let far = 0, low = 0;
    for (let i = 0, o = 0; i < p.length; i += 3, o += 7) {
      out[o] = p[i]; out[o + 1] = p[i + 1]; out[o + 2] = p[i + 2];
      out[o + 3] = out[o + 4] = out[o + 5] = 0;
      far = Math.max(far, p[i] * p[i] + p[i + 1] * p[i + 1] + p[i + 2] * p[i + 2]);
      low = Math.min(low, p[i + 2]);
    }
    now.span = Math.sqrt(far); // farthest point from the centre
    now.low = low;             // deepest point below it
    now.radius = this.radius;
    now.stamp = ++this.stamp;
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t] * 7, b = tri[t + 1] * 7, c = tri[t + 2] * 7;
      const ux = out[b] - out[a], uy = out[b + 1] - out[a + 1], uz = out[b + 2] - out[a + 2];
      const vx = out[c] - out[a], vy = out[c + 1] - out[a + 1], vz = out[c + 2] - out[a + 2];
      const nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux; // towards the viewer when flat
      out[a + 3] += nx; out[a + 4] += ny; out[a + 5] += nz;
      out[b + 3] += nx; out[b + 4] += ny; out[b + 5] += nz;
      out[c + 3] += nx; out[c + 4] += ny; out[c + 5] += nz;
    }
    for (let o = 0; o < out.length; o += 7) {
      const l = Math.sqrt(out[o + 3] ** 2 + out[o + 4] ** 2 + out[o + 5] ** 2) || 1;
      out[o + 3] /= l; out[o + 4] /= l; out[o + 5] /= l;
    }
    // A vertex lies in a hollow when its neighbours rise above the plane it faces.
    dents.fill(0);
    for (const { ends, rest } of [this.links, this.loose]) {
      for (let l = 0; l < rest.length; l++) {
        const i = ends[l * 2] / 3, j = ends[l * 2 + 1] / 3, a = i * 7, b = j * 7;
        const x = out[b] - out[a], y = out[b + 1] - out[a + 1], z = out[b + 2] - out[a + 2];
        dents[i] += (x * out[a + 3] + y * out[a + 4] + z * out[a + 5]) / rest[l];
        dents[j] -= (x * out[b + 3] + y * out[b + 4] + z * out[b + 5]) / rest[l];
      }
    }
    for (let i = 0; i < dents.length; i++) out[i * 7 + 6] = dents[i] / 4;
  }

  outline(turn, rays) { return outline(this, turn, rays); }

  /** Forget the speed left over from the last phase. */
  settle() { this.previous.set(this.position); }
}

/** Outline of a sheet seen from the front after a turn: its reach in `rays` directions, clockwise from the right. */
export function outline({ now: { vertices }, index, count }, turn, rays) {
  const reach = new Float32Array(rays), step = TAU / rays, u = new Float32Array(count), v = new Float32Array(count), at = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = vertices[i * 7], y = vertices[i * 7 + 1], z = vertices[i * 7 + 2];
    u[i] = turn[0] * x + turn[3] * y + turn[6] * z;
    v[i] = turn[1] * x + turn[4] * y + turn[7] * z;
    at[i] = Math.atan2(v[i], u[i]) / step;
  }
  for (let t = 0; t < index.length; t++) { // the edges of the mesh, from each corner of a triangle to the next
    let a = index[t], b = index[t % 3 === 2 ? t - 2 : t + 1], from = at[a], to = at[b];
    if (from > to) [a, b, from, to] = [b, a, to, from];
    if (to - from > rays / 2) [a, b, from, to] = [b, a, to, from + rays]; // the short way round
    for (let ray = Math.ceil(from); ray <= to; ray++) {
      const c = Math.cos(ray * step), s = Math.sin(ray * step), p = u[a] * s - v[a] * c, q = u[b] * s - v[b] * c, k = p === q ? 0 : p / (p - q), far = (ray + rays) % rays;
      reach[far] = Math.max(reach[far], (u[a] + (u[b] - u[a]) * k) * c + (v[a] + (v[b] - v[a]) * k) * s);
    }
  }
  return [...reach];
}
