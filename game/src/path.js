// Grid pathfinding: breadth-first search over walkable tiles. The autopilot and
// the "where do I go next" hints use it; enemies use a single greedy step instead,
// so they stay dumb and kiteable. A tile costs more to enter when it hurts
// (gale wind, poison pool), so paths route around danger when they can.

import { MAP } from './config.js';

const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/**
 * Find a path from (sx, sy) to the nearest tile where `isGoal(x, y)` is true.
 * `walkable(x, y)` says whether a tile can be stepped on; `cost(x, y)` is the
 * extra price of entering it (0 for plain floor). Returns the list of steps
 * (each {x, y}) not counting the start, or null when no path exists.
 */
export function findPath(sx, sy, isGoal, walkable, cost) {
  // Already there (or already beside it, for an "adjacent" goal): no steps.
  // Without this, a pilot standing next to its target would path to a
  // different neighbouring tile and back, forever.
  if (isGoal(sx, sy)) return [];
  const key = (x, y) => y * MAP.width + x;
  const prev = new Map();
  const seen = new Set([key(sx, sy)]);
  const queue = [[sx, sy]];
  let head = 0;
  while (head < queue.length) {
    const [x, y] = queue[head];
    head += 1;
    if (isGoal(x, y) && !(x === sx && y === sy)) {
      const path = [];
      let cx = x;
      let cy = y;
      while (!(cx === sx && cy === sy)) {
        path.push({ x: cx, y: cy });
        const p = prev.get(key(cx, cy));
        cx = p[0];
        cy = p[1];
      }
      path.reverse();
      return path;
    }
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP.width || ny >= MAP.height) continue;
      if (seen.has(key(nx, ny))) continue;
      if (!walkable(nx, ny)) continue;
      // No cutting corners through a wall on a diagonal step.
      if (dx !== 0 && dy !== 0 && (!walkable(x + dx, y) || !walkable(x, y + dy))) continue;
      const extra = cost ? cost(nx, ny) : 0;
      if (extra > 3) continue; // a hurting tile is a last resort, never a shortcut
      seen.add(key(nx, ny));
      prev.set(key(nx, ny), [x, y]);
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** The 8 neighbouring tiles, in a fixed order, that stay inside the map. */
export function neighbours(x, y) {
  const out = [];
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < MAP.width && ny < MAP.height) out.push({ x: nx, y: ny });
  }
  return out;
}
