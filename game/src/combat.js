// Damage forecasting (with the reasons a shot might miss, shown to the
// player before they commit) and attack resolution.
import { terrainAt, terrainChar, inWeaponRange, adjacentUnits } from "./board.js";
import { clamp } from "./rng.js";

// Full preview of one attack: hit chance, damage, crit and counter,
// each with the modifiers that produced it.
export function forecast(state, attacker, defender, opts = {}) {
  const reasons = [];
  let hit = 88;
  const defTerr = terrainAt(state, defender.x, defender.y);
  if (defTerr.cover && !opts.ignoreCover) {
    hit -= defTerr.cover;
    reasons.push(`ruined stacks cover -${defTerr.cover}%`);
  }
  if (terrainChar(state, attacker.x, attacker.y) === "^") {
    hit += 15; reasons.push("high ground +15%");
  }
  if (terrainChar(state, defender.x, defender.y) === "~") {
    hit += 10; reasons.push("target wading in floodwater +10%");
  }
  const mem = state.ledger.tileBonus(attacker);
  if (mem.hit) { hit += mem.hit; reasons.push(`remembered tile +${mem.hit}%`); }
  if (defender.status.smoke) { hit -= 50; reasons.push("smoke ledger -50%"); }
  hit = clamp(hit, 5, 100);

  let atk = attacker.atk + mem.atk + state.ledger.companyBonus() * (attacker.side === "warden" ? 1 : 0);
  if (attacker.cls === "Tidecaller" && terrainChar(state, attacker.x, attacker.y) === "~") {
    atk += 3; reasons.push("tidecaller in floodwater +3 ATK");
  }
  if (attacker.status.ambush) { atk += 4; reasons.push("smoke ambush +4 ATK"); }
  if (opts.chargeBonus) { atk += opts.chargeBonus; reasons.push(`rust charge +${opts.chargeBonus} ATK`); }
  const flank = adjacentUnits(state, defender, attacker.side).filter(u => u !== attacker).length;
  if (flank) { atk += 2; reasons.push("flanked by an ally +2 ATK"); }
  let dmg = Math.max(1, atk - defender.def);
  const grudge = state.ledger.grudgeMultiplier(attacker, defender);
  if (grudge > 1) { dmg = Math.round(dmg * grudge); reasons.push("GRUDGE +25% damage"); }
  if (defender.status.marked) { dmg += 4; reasons.push("redaction mark +4 damage"); }
  if (defender.status.soaked && opts.lightning) { dmg += 3; reasons.push("soaked +3 ledger lightning"); }

  const critChance = attacker.cls === "Ink Scout" ? 25 : 10;
  const canCounter = defender.alive && !opts.noCounter &&
    inWeaponRange(state, defender, attacker.x, attacker.y);
  const counterDmg = canCounter
    ? Math.max(1, Math.round((defender.atk - attacker.def) / 2)) : 0;
  return { hit, dmg, critChance, critDmg: Math.round(dmg * 1.5),
           canCounter, counterDmg, reasons, lethal: dmg >= defender.hp + (defender.shield || 0) };
}

// Apply raw damage through shield; inscribe wounds and falls in the ledger.
export function applyDamage(state, target, amount, source) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed; left -= absorbed;
  }
  target.hp -= left;
  if (target.hp > 0 && amount > 0) state.ledger.rememberWound(target, state.round);
  let fell = false;
  if (target.hp <= 0 && target.alive) {
    target.hp = 0; target.alive = false; fell = true;
    state.ledger.rememberFall(target, source, state.round);
  }
  return { dealt: amount, fell };
}

// Resolve one attack plus a possible counter. Returns animation events.
export function resolveAttack(state, attacker, defender, opts = {}) {
  const events = [];
  const fc = forecast(state, attacker, defender, opts);
  const roll = state.rng.int(1, 100);
  if (roll > fc.hit) {
    events.push({ type: "miss", attacker, defender, roll, fc,
      why: fc.reasons.length ? fc.reasons.join("; ") : "a clean dodge" });
    return events;
  }
  const crit = state.rng.chance(fc.critChance);
  const dmg = (crit ? fc.critDmg : fc.dmg) + state.rng.int(0, 2);
  const res = applyDamage(state, defender, dmg, attacker);
  events.push({ type: crit ? "crit" : "hit", attacker, defender, dmg, fell: res.fell, fc });
  if (attacker.status.ambush) attacker.status.ambush = false;
  if (defender.alive && fc.canCounter && !defender.status.stunned) {
    const cRoll = state.rng.int(1, 100);
    if (cRoll <= 75) {
      const cRes = applyDamage(state, attacker, fc.counterDmg, defender);
      events.push({ type: "counter", attacker: defender, defender: attacker,
                    dmg: fc.counterDmg, fell: cRes.fell });
    } else {
      events.push({ type: "counterMiss", attacker: defender, defender: attacker });
    }
  }
  return events;
}

// Start-of-activation upkeep: burn, ember beds, cooldowns, shield expiry.
export function upkeep(state, unit) {
  const notes = [];
  if (unit.status.burn > 0) {
    unit.status.burn--;
    const r = applyDamage(state, unit, 3, null);
    notes.push(`${unit.name} burns for 3${r.fell ? " and falls" : ""}.`);
    if (!unit.alive) return notes;
  }
  if (terrainChar(state, unit.x, unit.y) === "*") {
    const r = applyDamage(state, unit, 3, null);
    notes.push(`${unit.name} stands in embers and takes 3${r.fell ? " and falls" : ""}.`);
    if (!unit.alive) return notes;
  }
  if (unit.cd > 0) unit.cd--;
  if (unit.shieldTurns > 0 && --unit.shieldTurns === 0) unit.shield = 0;
  return notes;
}
