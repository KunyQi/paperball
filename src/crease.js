// The fine creases that the mesh is too coarse to show: flat facets of three sizes that meet in sharp folds, stored as a
// tileable texture of slopes. Made once, in a few milliseconds.

import { random } from './maths.js';

export const TILE = 340; // CSS pixels of paper covered by one repeat

/** @param {number} size Pixels along one side; a power of two. */
export function creases(size) {
  const wrap = size - 1;
  const slope = new Float32Array(size * size * 2);
  const rand = random(20260);
  for (const [cells, steep] of [[6, 0.62], [15, 0.4], [36, 0.24]]) {
    const step = size / cells;
    const nodes = Array.from({ length: cells * cells }, (_, i) => [
      (i % cells + 0.5 + (rand() - 0.5) * 0.85) * step,
      (Math.floor(i / cells) + 0.5 + (rand() - 0.5) * 0.85) * step,
      (rand() - 0.5) * 2 * steep * step,
    ]);
    const node = (c, r) => {
      const [x, y, z] = nodes[((r + cells) % cells) * cells + ((c + cells) % cells)];
      return [x + Math.floor(c / cells) * size, y + Math.floor(r / cells) * size, z];
    };
    for (let r = -1; r < cells; r++) {
      for (let c = -1; c < cells; c++) {
        const a = node(c, r), b = node(c + 1, r), d = node(c, r + 1), e = node(c + 1, r + 1);
        for (const facet of rand() < 0.5 ? [[a, b, d], [b, e, d]] : [[a, b, e], [a, e, d]]) fill(facet);
      }
    }
  }

  function fill([p, q, s]) {
    const ax = q[0] - p[0], ay = q[1] - p[1], bx = s[0] - p[0], by = s[1] - p[1];
    const area = ax * by - ay * bx;
    if (Math.abs(area) < 1e-6) return;
    const gx = ((q[2] - p[2]) * by - (s[2] - p[2]) * ay) / area;
    const gy = ((s[2] - p[2]) * ax - (q[2] - p[2]) * bx) / area;
    const [low, middle, high] = [p, q, s].sort((m, n) => m[1] - n[1]);
    const cross = (m, n, y) => m[0] + (n[0] - m[0]) * (y - m[1]) / (n[1] - m[1]);
    for (let y = Math.ceil(low[1] - 0.5); y + 0.5 < high[1]; y++) {
      const one = cross(low, high, y + 0.5), two = y + 0.5 < middle[1] ? cross(low, middle, y + 0.5) : cross(middle, high, y + 0.5);
      const row = (y & wrap) * size, end = Math.max(one, two);
      for (let x = Math.ceil(Math.min(one, two) - 0.5); x + 0.5 < end; x++) {
        const i = (row + (x & wrap)) * 2;
        slope[i] += gx;
        slope[i + 1] += gy;
      }
    }
  }

  // Red and green: slope. Blue: how sharply the paper is folded here, for the worn line along a crease.
  const pixels = new Uint8Array(size * size * 4);
  const byte = v => v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x, right = y * size + ((x + 1) & wrap), below = ((y + 1) & wrap) * size + x;
      const across = slope[right * 2] - slope[i * 2], down = slope[below * 2 + 1] - slope[i * 2 + 1];
      pixels[i * 4] = byte(slope[i * 2] / 4 + 0.5);
      pixels[i * 4 + 1] = byte(slope[i * 2 + 1] / 4 + 0.5);
      pixels[i * 4 + 2] = byte(Math.sqrt(across * across + down * down) / 1.6);
      pixels[i * 4 + 3] = 255;
    }
  }
  return pixels;
}
