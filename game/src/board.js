// Grid, terrain queries, movement reach (Dijkstra over terrain costs)
// and attack-range shapes. Pure functions over the game state.
import { GRID_W, GRID_H, TERRAIN } from "./data.js";
import { tileKey, inBounds, manhattan } from "./rng.js";

export function terrainAt(state, x, y) {
  if (!inBounds(x, y, GRID_W, GRID_H)) return TERRAIN["X"];
  return TERRAIN[state.rows[y][x]] || TERRAIN["."];
}
export function terrainChar(state, x, y) {
  return inBounds(x, y, GRID_W, GRID_H) ? state.rows[y][x] : "X";
}
export function unitAt(state, x, y) {
  return state.units.find(u => u.alive && u.x === x && u.y === y) || null;
}

// Effective weapon range, including the high-ground bonus.
export function effectiveRange(state, unit) {
  const [lo, hi] = unit.range;
  const bonus = terrainChar(state, unit.x, unit.y) === "^" && hi > 1 ? 1 : 0;
  return [lo, hi + bonus];
}
export function inWeaponRange(state, attacker, tx, ty) {
  const [lo, hi] = effectiveRange(state, attacker);
  const d = Math.abs(attacker.x - tx) + Math.abs(attacker.y - ty);
  return d >= lo && d <= hi;
}

// All tiles a unit can reach this activation, with the cheapest path to each.
export function reachableTiles(state, unit) {
  const best = new Map();
  const start = tileKey(unit.x, unit.y);
  best.set(start, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const queue = [best.get(start)];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny, GRID_W, GRID_H)) continue;
      const terr = terrainAt(state, nx, ny);
      if (terr.cost >= 99) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // cannot pass foes
      const cost = cur.cost + terr.cost;
      if (cost > unit.move) continue;
      const key = tileKey(nx, ny);
      if (best.has(key) && best.get(key).cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(key, node);
      queue.push(node);
    }
  }
  // A unit may pass through allies but may not stop on anyone.
  for (const [key, node] of [...best]) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ !== unit) best.delete(key);
  }
  return best;
}

// Tiles a unit could strike from where it stands (for the red overlay).
export function strikeTiles(state, unit) {
  const [lo, hi] = effectiveRange(state, unit);
  const tiles = [];
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const d = Math.abs(unit.x - x) + Math.abs(unit.y - y);
    if (d >= lo && d <= hi) tiles.push({ x, y });
  }
  return tiles;
}

// Straight-line tiles for Sella's Piercing Shot, in four directions.
export function lineTiles(unit, dirX, dirY, length = 5) {
  const tiles = [];
  for (let i = 1; i <= length; i++) {
    const x = unit.x + dirX * i, y = unit.y + dirY * i;
    if (!inBounds(x, y, GRID_W, GRID_H)) break;
    tiles.push({ x, y });
  }
  return tiles;
}

export function areaTiles(cx, cy, radius = 1) {
  const tiles = [];
  for (let y = cy - radius; y <= cy + radius; y++)
    for (let x = cx - radius; x <= cx + radius; x++)
      if (inBounds(x, y, GRID_W, GRID_H)) tiles.push({ x, y });
  return tiles;
}

export function adjacentUnits(state, unit, side = null) {
  return state.units.filter(u => u.alive && u !== unit &&
    manhattan(u, unit) === 1 && (!side || u.side === side));
}
