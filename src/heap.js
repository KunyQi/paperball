import { sink } from './dent.js';
import { GRAVITY } from './flight.js';
import { TAU, clamp } from './maths.js';

/**
 * What goes on inside the bin. Paper balls are no spheres, so each is a rigid body with its own outline: it knocks, tips
 * over and wedges the way its shape lets it. Lengths are those of a bin 168 wide and 184 high.
 */
export const WALL = { top: 24, bottom: 176, left: [10, 25], right: [158, 143] };
export const RAYS = 18;             // points along an outline
export const GIVE = .92;            // how far a loose edge yields when it is pressed
const NEAR = .76, PUSH = .18;       // closest two centres get, in mean radii; share of an overlap undone in one step
export const TICK = 1 / 240;        // seconds from one step to the next
const SLOW = 20, STIR = 4;          // a ball is at rest below this speed, or if it gets no further than this
const HEARD = 180;                  // speed of the softest knock that makes a noise
const HOP = 200;                    // and of the softest one that makes a ball bounce
const STRIDE = 5;                   // how far anything may get in one step, or it would be in the wall before the wall is there
const TIRE = 8, CREEP = 100;        // how soon a heap comes to rest, and how fast something may be that is as good as at rest
const BIN = 5000;                   // how hard the bin is to tip about its foot, in degrees: it is as heavy as some fifty balls
const FOOT = [84, 184];

/** What a ball weighs, from the square of its radius. */
export const weigh = square => square * Math.PI / 1500;

/** Where the points of `b` have entered `c`, and which way `c` pushes them out. */
function poke(b, c, found) {
  const reach = c.far * c.far;
  for (const [k, [px, py]] of b.points.entries()) {
    const dx = px - c.x, dy = py - c.y, square = dx * dx + dy * dy;
    if (square >= reach) continue;
    const share = ((Math.atan2(dy, dx) - c.angle) / TAU % 1 + 1) % 1 * RAYS, i = Math.floor(share) % RAYS, j = (i + 1) % RAYS;
    const edge = c.outline[i] + (c.outline[j] - c.outline[i]) * (share - Math.floor(share)), depth = edge - Math.sqrt(square);
    if (depth <= 0) continue;
    const [ax, ay] = c.points[i], [bx, by] = c.points[j], length = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / length, ny = (ax - bx) / length;
    // A point that has come through to the far side would pull the two into each other.
    if (nx * (b.x - c.x) + ny * (b.y - c.y) > 0) found.push({ b, c, k, x: px, y: py, nx, ny, depth });
  }
}

/** Speed at which the two sides of a contact move apart along a direction. */
function meet({ b, c, bx, by, cx, cy }, ux, uy) {
  const x = b.vx - b.spin * by - (c ? c.vx - c.spin * cy : 0), y = b.vy + b.spin * bx - (c ? c.vy + c.spin * cx : 0);
  return x * ux + y * uy;
}
function push({ b, c, bx, by, cx, cy }, ux, uy, much) {
  b.vx += ux * much / b.mass; b.vy += uy * much / b.mass; b.spin += (bx * uy - by * ux) * much / b.inertia;
  if (c) { c.vx -= ux * much / c.mass; c.vy -= uy * much / c.mass; c.spin -= (cx * uy - cy * ux) * much / c.inertia; }
}

/** Where a ball is, and which way and how far it is pressed together. */
const place = b => [b.x, b.y, b.angle, b.sx, b.sy];

export class Heap {
  bodies = new Set(); // { x, y, vx, vy, r, angle, spin, outline }, most: how fast it could fall in this air, sx, sy, su and sv of sink() if it has just been hit, and what add() works out from that
  lean = 0;           // how far the bin rocks, in degrees
  pull = GRAVITY;
  /** The hardest knock each ball has had since this was last emptied: body -> { speed, wall, floor }. */
  knocks = new Map();
  #leant = 0; #rocking = 0; #calm = 0; #age = 0; #owed = 0;

  /** `outline` tells how far the ball reaches in RAYS directions, clockwise from the right. */
  add(body) {
    Object.assign(body, { most: 3000, sx: 0, sy: 0, su: 0, sv: 0, ...body, felt: new Map() }); // touched by nothing yet, but it may come pressed together
    body.old = place(body);
    body.spot = [body.x, body.y, body.angle];
    const square = body.outline.reduce((sum, v) => sum + v * v, 0) / RAYS;
    body.far = Math.max(...body.outline);
    body.mean = body.outline.reduce((sum, v) => sum + v, 0) / RAYS;
    body.mass = weigh(square);
    body.inertia = body.mass * square / 2;
    this.bodies.add(body);
    this.#calm = this.#age = 0;
  }

  /** Whatever lay on top of it comes down. */
  remove(body) {
    this.bodies.delete(body);
    this.#calm = this.#age = 0;
  }

  /** A ball hits the bin at this point, from inside or outside, and is pushed off by it this hard. The bin gets the same push the other way, and rocks. */
  strike(x, y, px, py) {
    this.#rocking -= ((x - FOOT[0]) * py - (y - FOOT[1]) * px) / BIN;
    this.#calm = 0;
  }

  /** Lets some time pass, in steps of its own however fast the screen is. False once all have been at rest for a while. */
  pass(seconds) {
    for (this.#owed += seconds; this.#owed >= TICK; this.#owed -= TICK) {
      for (const b of this.bodies) b.old = place(b);
      this.#leant = this.lean;
      this.tick();
      this.#rocking += (-this.lean * 420 - this.#rocking * 9) * TICK;
      this.lean += this.#rocking * TICK;
      this.#calm = this.restless() || [...this.bodies].some(b => Math.abs(b.sx) + Math.abs(b.sy) > .1) || Math.abs(this.lean) > .02 || Math.abs(this.#rocking) > .5 ? 0 : this.#calm + TICK;
    }
    if (this.#calm < .35) return true; // a ball about to tip over is slow at first
    this.#owed = 0;
    this.#stop();
    return false;
  }

  /** Brings everything to rest at once, for those who would rather not watch. */
  rest() {
    for (let i = 0; i < 500; i++) this.tick();
    this.#stop();
  }

  #stop() {
    this.lean = this.#leant = this.#rocking = 0;
    for (const b of this.bodies) { b.vx = b.vy = b.spin = b.sx = b.sy = b.su = b.sv = 0; b.old = place(b); }
  }

  /** Where the balls and the bin are by now, which lies between the last two steps. */
  show(draw, tilt) {
    const share = this.#owed / TICK;
    for (const b of this.bodies) draw(b, ...place(b).map((now, i) => b.old[i] + (now - b.old[i]) * share));
    tilt(this.#leant + (this.lean - this.#leant) * share);
  }

  /** A step in as many parts as the fastest ball needs. */
  tick() {
    let fast = 0;
    for (const b of this.bodies) fast = Math.max(fast, Math.hypot(b.vx, b.vy));
    const parts = clamp(Math.ceil(fast * TICK / STRIDE), 1, 4);
    for (let i = 0; i < parts; i++) this.step(TICK / parts);
  }

  step(dt) {
    const all = [...this.bodies], found = [], slope = (WALL.left[1] - WALL.left[0]) / (WALL.bottom - WALL.top), tilt = Math.hypot(1, slope);
    this.#age += dt; // since something last fell in
    const tired = Math.min(TIRE * this.#age * this.#age, 30);
    for (const b of all) {
      b.vy += this.pull * dt;
      // Paper settles into itself and gives up its last small movements. But that is no honey: whatever falls again is only held back by the air.
      const fast = Math.hypot(b.vx, b.vy), rests = b.felt.size ? tired / (1 + (fast / CREEP) ** 2) : 0, keep = 1 - (rests + this.pull * fast / b.most ** 2) * dt;
      b.vx *= keep; b.vy *= keep; b.spin *= keep - (b.felt.size && 2 * dt);
      b.wx = b.vx; b.wy = b.vy;
      b.points = b.outline.map((v, i) => { const a = b.angle + i / RAYS * TAU; return [b.x + Math.cos(a) * v, b.y + Math.sin(a) * v]; });
      for (const [k, [x, y]] of b.points.entries()) {
        const down = clamp(y - WALL.top, 0, WALL.bottom - WALL.top) * slope;
        const left = WALL.left[0] + down - x, right = x - WALL.right[0] + down, below = y - WALL.bottom;
        if (left > 0) found.push({ b, c: null, k, x, y, nx: 1 / tilt, ny: -slope / tilt, depth: left, side: 1 });
        if (right > 0) found.push({ b, c: null, k, x, y, nx: -1 / tilt, ny: -slope / tilt, depth: right, side: 2 });
        if (below > 0) found.push({ b, c: null, k, x, y, nx: 0, ny: -1, depth: below, side: 0 });
      }
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const b = all[i], c = all[j];
      if (Math.hypot(c.x - b.x, c.y - b.y) < b.far + c.far) { poke(b, c, found); poke(c, b, found); }
    }

    for (const t of found) {
      const { b, c, nx, ny } = t, bx = t.x - b.x, by = t.y - b.y, cx = c ? t.x - c.x : 0, cy = c ? t.y - c.y : 0;
      const yields = (ux, uy) => 1 / b.mass + (bx * uy - by * ux) ** 2 / b.inertia + (c ? 1 / c.mass + (cx * uy - cy * ux) ** 2 / c.inertia : 0);
      Object.assign(t, { bx, by, cx, cy, hard: 1 / yields(nx, ny), slick: 1 / yields(-ny, nx) });
      const speed = meet(t, nx, ny);
      t.back = speed < -HOP ? -speed * (c ? .1 : .25) : 0; // paper hardly bounces, and on other paper not at all to speak of
      if (speed < -HEARD) for (const body of c ? [b, c] : [b]) if (!(this.knocks.get(body)?.speed > -speed)) this.knocks.set(body, { speed: -speed, wall: !c, floor: !c && !t.side });
      t.knock = t.side && speed < -60; // the weight that leans on a wall does not rock the bin
    }
    // What pressed a moment ago still does, about as hard. A heap that had to find that out anew every time would never lie still.
    for (const t of found) {
      const before = t.b.felt.get(t.c ?? t.side)?.[t.k];
      t.press = before ? before[0] * dt : 0; t.rub = before ? before[1] * dt : 0;
      if (before) { push(t, t.nx, t.ny, t.press); push(t, -t.ny, t.nx, t.rub); }
    }
    // Friction can only be as strong as the pressure, so whatever nothing holds up slides or tips.
    for (let k = 0; k < 10; k++) for (const t of found) {
      const press = Math.max(t.press + (t.back - meet(t, t.nx, t.ny)) * t.hard, 0);
      push(t, t.nx, t.ny, press - t.press); t.press = press;
      const rub = Math.max(Math.min(t.rub - meet(t, -t.ny, t.nx) * t.slick, press * .3), -press * .3);
      push(t, -t.ny, t.nx, rub - t.rub); t.rub = rub;
    }
    for (const b of all) {
      // A blow presses the paper together. Weight does not, or a ball would be flat for good, nor the quiver of one that is wedged in.
      const x = b.vx - b.wx, y = b.vy - b.wy, blow = Math.max(1 - this.pull / 40 / (Math.hypot(x, y) || 1), 0);
      sink(b, x * blow, y * blow, dt);
      b.x += b.vx * dt; b.y += b.vy * dt; b.angle += b.spin * dt; b.felt = new Map();
    }
    for (const { b, c, side, k, x, y, nx, ny, press, rub, knock } of found) {
      // Weight goes on pressing, a blow does not. If it did, the heap would get energy out of nothing.
      const by = c ?? side, lasts = Math.min(10 * this.pull * b.mass * dt / (press || 1), 1) / dt;
      if (!b.felt.has(by)) b.felt.set(by, []);
      b.felt.get(by)[k] = [press * lasts, rub * lasts];
      if (knock) this.strike(x, y, nx * press - ny * rub, ny * press + nx * rub);
    }
    // Two that have ended up in the same place, such as when both land at once, part along the line between their centres.
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const b = all[i], c = all[j], dx = b.x - c.x || .1, dy = b.y - c.y, apart = Math.hypot(dx, dy), least = (b.mean + c.mean) * NEAR;
      if (apart < least) found.push({ b, c, nx: dx / apart, ny: dy / apart, depth: (least - apart) * 2 + .5 });
    }
    for (const { b, c, nx, ny, depth } of found) {
      const out = Math.min(Math.max(depth - .5, 0) * PUSH, 2), all = c ? b.mass + c.mass : 1, own = c ? c.mass / all : 1;
      b.x += nx * out * own; b.y += ny * out * own;
      if (c) { c.x -= nx * out * (1 - own); c.y -= ny * out * (1 - own); }
    }
  }

  /** Whether any ball is on the move. Speed alone does not tell: one that is wedged in may quiver for ever without getting anywhere. */
  restless() {
    let any = false;
    for (const b of this.bodies) {
      if (Math.hypot(b.vx, b.vy) + Math.abs(b.spin) * b.r * .5 < SLOW || Math.hypot(b.x - b.spot[0], b.y - b.spot[1]) + Math.abs(b.angle - b.spot[2]) * b.r < STIR) continue;
      b.spot = [b.x, b.y, b.angle];
      any = true;
    }
    return any;
  }
}
