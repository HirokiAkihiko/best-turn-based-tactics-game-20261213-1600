// Inkbound AI: scores every reachable tile by the attack it enables,
// prefers kills and wounded wardens, uses each foe type's ability,
// and advances on the nearest warden when nothing is in reach.
import { reachableTiles, terrainChar, unitAt } from "./board.js";
import { forecast } from "./combat.js";
import { manhattan } from "./rng.js";

function attackScore(state, foe, tile, target, movedTiles) {
  const ghost = { ...foe, x: tile.x, y: tile.y };
  const charge = foe.cls === "Rust Lancer" && movedTiles >= 3 ? 4 : 0;
  const fc = forecast(state, ghost, target, { chargeBonus: charge });
  let score = (fc.hit / 100) * fc.dmg;
  if (fc.lethal) score += 45;
  score += (1 - target.hp / target.maxHp) * 10;
  if (fc.canCounter) score -= fc.counterDmg * 0.55;
  if (terrainChar(state, tile.x, tile.y) === "#") score += 3;
  if (terrainChar(state, tile.x, tile.y) === "^") score += 3;
  if (terrainChar(state, tile.x, tile.y) === "*") score -= 6;
  const danger = state.units.filter(u => u.alive && u.side === "warden" &&
    Math.abs(u.x - tile.x) + Math.abs(u.y - tile.y) === 1).length;
  score -= danger * 2.5;
  return { score, fc, charge };
}

export function planEnemyTurn(state, foe) {
  const wardens = state.units.filter(u => u.alive && u.side === "warden");
  if (!wardens.length) return [{ type: "wait" }];

  // The Bell Acolyte mends instead of striking when an ally is badly hurt.
  if (foe.cls === "Bell Acolyte") {
    const hurt = state.units
      .filter(u => u.alive && u.side === "foe" && u.hp < u.maxHp * 0.55 && manhattan(u, foe) <= 3)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt) return [{ type: "ability", ability: "toll", target: hurt }];
  }
  // The Redactor erases a remembered tile a warden is standing on.
  if (foe.cls === "The Redactor") {
    const onMemory = wardens.find(w => state.ledger.memoryAt(w.x, w.y) && manhattan(w, foe) <= 4);
    if (onMemory) return [{ type: "ability", ability: "redact", target: onMemory }];
  }

  const reach = reachableTiles(state, foe);
  let best = null;
  for (const node of reach.values()) {
    const moved = node.path.length - 1;
    for (const target of wardens) {
      const d = Math.abs(node.x - target.x) + Math.abs(node.y - target.y);
      const [lo, hi] = foe.range;
      if (d < lo || d > hi) continue;
      const { score, charge } = attackScore(state, foe, node, target, moved);
      if (!best || score > best.score) best = { score, node, target, charge };
    }
  }
  if (best && best.score > 0) {
    const steps = [];
    if (best.node.path.length > 1) steps.push({ type: "move", path: best.node.path });
    if (foe.cls === "Hex Scribe" && !best.target.status.marked && state.rng.chance(55)) {
      steps.push({ type: "ability", ability: "mark", target: best.target });
    } else {
      steps.push({ type: "attack", target: best.target,
        opts: { chargeBonus: best.charge, burn: foe.cls === "Cinder Imp" } });
    }
    return steps;
  }

  // Nothing in reach: advance toward the nearest warden, favouring cover.
  const nearest = wardens.sort((a, b) => manhattan(a, foe) - manhattan(b, foe))[0];
  let bestTile = null;
  for (const node of reach.values()) {
    if (unitAt(state, node.x, node.y) && !(node.x === foe.x && node.y === foe.y)) continue;
    let score = -manhattan(node, nearest) * 4;
    if (terrainChar(state, node.x, node.y) === "#") score += 3;
    if (terrainChar(state, node.x, node.y) === "^") score += 2;
    if (terrainChar(state, node.x, node.y) === "*") score -= 8;
    if (!bestTile || score > bestTile.score) bestTile = { score, node };
  }
  if (bestTile && bestTile.node.path.length > 1) {
    return [{ type: "move", path: bestTile.node.path }, { type: "wait" }];
  }
  return [{ type: "wait" }];
}
