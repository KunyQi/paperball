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
const HEARD = 85;                   // speed of the softest knock that makes a noise
const TIRE = 8;                     // how soon a heap comes to rest

/** Where the points of `b` have entered `c`, and which way `c` pushes them out. */
function poke(b, c, found) {
  const reach = c.far * c.far;
  for (const [px, py] of b.points) {
    const dx = px - c.x, dy = py - c.y, square = dx * dx + dy * dy;
    if (square >= reach) continue;
    const share = ((Math.atan2(dy, dx) - c.angle) / TAU % 1 + 1) % 1 * RAYS, i = Math.floor(share) % RAYS, j = (i + 1) % RAYS;
    const edge = c.outline[i] + (c.outline[j] - c.outline[i]) * (share - Math.floor(share)), depth = edge - Math.sqrt(square);
    if (depth <= 0) continue;
    const [ax, ay] = c.points[i], [bx, by] = c.points[j], length = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / length, ny = (ax - bx) / length;
    // A point that has come through to the far side would pull the two into each other.
    if (nx * (b.x - c.x) + ny * (b.y - c.y) > 0) found.push({ b, c, x: px, y: py, nx, ny, depth, press: 0, rub: 0 });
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

export class Heap {
  bodies = new Set(); // { x, y, vx, vy, r, angle, spin, outline }, and what add() works out from that
  lean = 0;           // how far the bin rocks, in degrees
  /** The hardest knock each ball has had since this was last emptied: body -> { speed, wall, floor }. */
  knocks = new Map();
  #leant = 0; #rocking = 0; #calm = 0; #age = 0; #owed = 0;

  /** `outline` tells how far the ball reaches in RAYS directions, clockwise from the right. */
  add(body) {
    body.old = body.spot = [body.x, body.y, body.angle];
    const area = body.outline.reduce((sum, v) => sum + v * v, 0) / RAYS * Math.PI;
    body.far = Math.max(...body.outline);
    body.mean = body.outline.reduce((sum, v) => sum + v, 0) / RAYS;
    body.mass = area / 1500;
    body.inertia = body.mass * area / Math.PI / 2;
    this.bodies.add(body);
    this.#calm = this.#age = 0;
  }

  /** Whatever lay on top of it comes down. */
  remove(body) {
    this.bodies.delete(body);
    this.#calm = this.#age = 0;
  }

  /** Lets some time pass, in steps of its own however fast the screen is. False once all have been at rest for a while. */
  pass(seconds) {
    for (this.#owed += seconds; this.#owed >= TICK; this.#owed -= TICK) {
      for (const b of this.bodies) b.old = [b.x, b.y, b.angle];
      this.#leant = this.lean;
      this.step(TICK);
      this.#rocking += (-this.lean * 420 - this.#rocking * 9) * TICK;
      this.lean += this.#rocking * TICK;
      this.#calm = this.restless() || Math.abs(this.lean) > .02 || Math.abs(this.#rocking) > .5 ? 0 : this.#calm + TICK;
    }
    if (this.#calm < .35) return true; // a ball about to tip over is slow at first
    this.#owed = this.lean = this.#leant = this.#rocking = 0;
    for (const b of this.bodies) { b.vx = b.vy = b.spin = 0; b.old = [b.x, b.y, b.angle]; }
    return false;
  }

  /** Brings everything to rest at once, for those who would rather not watch. */
  rest() {
    for (let i = 0; i < 500; i++) this.step(TICK);
    this.lean = this.#leant = this.#rocking = 0;
    for (const b of this.bodies) b.old = [b.x, b.y, b.angle];
  }

  /** Where the balls and the bin are by now, which lies between the last two steps. */
  show(place, tilt) {
    const share = this.#owed / TICK;
    for (const b of this.bodies) place(b, b.old[0] + (b.x - b.old[0]) * share, b.old[1] + (b.y - b.old[1]) * share, b.old[2] + (b.angle - b.old[2]) * share);
    tilt(this.#leant + (this.lean - this.#leant) * share);
  }

  step(dt) {
    const all = [...this.bodies], found = [], slope = (WALL.left[1] - WALL.left[0]) / (WALL.bottom - WALL.top), tilt = Math.hypot(1, slope);
    this.#age += dt; // since something last fell in; the paper settles into itself and gives up its last small movements
    const drag = 1 - Math.min(TIRE * this.#age * this.#age, 30) * dt;
    for (const b of all) {
      b.vy += 2100 * dt;
      b.vx *= drag; b.vy *= drag; b.spin *= drag - 2 * dt;
      b.points = b.outline.map((v, i) => { const a = b.angle + i / RAYS * TAU; return [b.x + Math.cos(a) * v, b.y + Math.sin(a) * v]; });
      for (const [x, y] of b.points) {
        const down = clamp(y - WALL.top, 0, WALL.bottom - WALL.top) * slope;
        const left = WALL.left[0] + down - x, right = x - WALL.right[0] + down, below = y - WALL.bottom;
        if (left > 0) found.push({ b, x, y, nx: 1 / tilt, ny: -slope / tilt, depth: left, press: 0, rub: 0, side: 1 });
        if (right > 0) found.push({ b, x, y, nx: -1 / tilt, ny: -slope / tilt, depth: right, press: 0, rub: 0, side: 1 });
        if (below > 0) found.push({ b, x, y, nx: 0, ny: -1, depth: below, press: 0, rub: 0 });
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
      t.back = speed < -160 ? -speed * .18 : 0; // paper hardly bounces
      if (speed < -HEARD) for (const body of c ? [b, c] : [b]) if (!(this.knocks.get(body)?.speed > -speed)) this.knocks.set(body, { speed: -speed, wall: !c, floor: !c && !t.side });
      if (t.side && speed < -60) this.#rocking += nx * speed * .035; // the wall gives, and the bin rocks
    }
    // Friction can only be as strong as the pressure, so whatever nothing holds up slides or tips.
    for (let k = 0; k < 10; k++) for (const t of found) {
      const press = Math.max(t.press + (t.back - meet(t, t.nx, t.ny)) * t.hard, 0);
      push(t, t.nx, t.ny, press - t.press); t.press = press;
      const rub = Math.max(Math.min(t.rub - meet(t, -t.ny, t.nx) * t.slick, press * .3), -press * .3);
      push(t, -t.ny, t.nx, rub - t.rub); t.rub = rub;
    }
    for (const b of all) { b.x += b.vx * dt; b.y += b.vy * dt; b.angle += b.spin * dt; }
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
