// Pours uneven balls, ten unless told otherwise, into the bin, hundreds of times, without a browser.
import { Heap, WALL } from '../src/heap.js';
import { random } from '../src/maths.js';

export function pour(times, count = 10, small = 24, large = small + 20) {
  const results = [];
  for (let run = 0; run < times; run++) {
    const heap = new Heap(), rand = random(run + 1), list = [];
    let frames = 0, quiet = 0;
    while (quiet < 21 && frames < 900) {
      if (list.length < count && frames % 8 === 0) {
        const r = small + rand() * (large - small), long = .55 + rand() * .4, way = rand() * 3, bumps = [rand() * 6, rand() * 6];
        const body = { x: 84 + (rand() - .5) * 57, y: 18, vx: (rand() - .3) * 300, vy: 300 + rand() * 300, r, angle: 0, spin: (rand() - .5) * 16 };
        body.outline = Array.from({ length: 18 }, (_, i) => { const a = i / 18 * Math.PI * 2 - way; return r * .92 / Math.hypot(Math.cos(a), Math.sin(a) / long) * (1 - .12 * (1 + Math.sin(a * 3 + bumps[0])) / 2 - .08 * (1 + Math.sin(a * 5 + bumps[1])) / 2); });
        heap.add(body); list.push(body);
      }
      for (let i = 0; i < 4; i++) heap.step(1 / 240);
      frames++;
      quiet = list.length < count || heap.restless() ? 0 : quiet + 1;
    }
    /** Whether a point lies in a body. */
    const holds = (b, x, y) => { const s = ((Math.atan2(y - b.y, x - b.x) - b.angle) / (Math.PI * 2) % 1 + 1) % 1 * 18, i = Math.floor(s) % 18; return Math.hypot(x - b.x, y - b.y) < b.outline[i] + (b.outline[(i + 1) % 18] - b.outline[i]) * (s - Math.floor(s)); };
    let sunk = 0, escaped = false;
    for (const b of list) {
      let own = 0, under = 0;
      for (let x = b.x - 44; x < b.x + 44; x += 3) for (let y = b.y - 44; y < b.y + 44; y += 3) if (holds(b, x, y)) { own++; if (list.some(c => c !== b && holds(c, x, y))) under++; }
      sunk = Math.max(sunk, under / own);
      if (!(b.y < WALL.bottom && b.x > 0 && b.x < 168 && b.y > -80)) escaped = true;
    }
    results.push({ rest: (frames - count * 8) / 60, sunk, escaped, moving: frames >= 900 });
  }
  const sorted = key => results.map(r => r[key]).sort((a, b) => a - b), rest = sorted('rest'), sunk = sorted('sunk'), at = (list, share) => list[Math.floor((list.length - 1) * share)];
  return { rest: at(rest, .5), restMost: at(rest, .98), restLast: rest.at(-1), sunk: at(sunk, .5), sunkMost: sunk.at(-1), swallowed: sunk.filter(v => v > .5).length, escaped: results.filter(r => r.escaped).length, moving: results.filter(r => r.moving).length };
}
if (process.argv[1]?.endsWith('heap.mjs')) { const t = Date.now(); console.log(JSON.stringify(pour(+process.argv[2] || 200, +process.argv[3] || undefined, +process.argv[4] || undefined, +process.argv[5] || undefined), (k, v) => typeof v === 'number' ? +v.toFixed(2) : v), Date.now() - t, 'ms'); }
