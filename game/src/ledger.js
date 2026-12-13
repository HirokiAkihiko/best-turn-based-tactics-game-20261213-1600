// The Ledger: the persistent mechanic. Every wound, fall and kill is
// inscribed on the tile where it happened, and the book is never closed
// between maps — grudges, echoes and the memorial carry through the campaign.

export class Ledger {
  constructor() {
    this.entries = [];      // human-readable lines, newest last
    this.memories = new Map(); // "x,y" -> {kind, name, round} for this map
    this.echoes = [];       // fallen wardens who can strike once per map
    this.memorial = [];     // names of wardens lost in earlier maps
    this.grudges = new Set(); // foe ids marked as killer of a warden
  }

  inscribe(round, text) {
    this.entries.push({ round, text });
    if (this.entries.length > 40) this.entries.shift();
  }

  // A wound writes the tile. Standing on a written tile empowers a warden.
  rememberWound(unit, round) {
    const key = unit.x + "," + unit.y;
    if (!this.memories.has(key)) {
      this.memories.set(key, { kind: "wound", name: unit.name, round });
      this.inscribe(round, `${unit.name} was wounded at ${unit.x + 1},${unit.y + 1} — the tile remembers (+2 ATK, +10% hit).`);
    }
  }

  // A fall writes deeper: an Echo remains, and the killer earns a Grudge.
  rememberFall(unit, killer, round) {
    const key = unit.x + "," + unit.y;
    this.memories.set(key, { kind: "fall", name: unit.name, round });
    if (unit.side === "warden") {
      this.echoes.push({ name: unit.name, x: unit.x, y: unit.y, spent: false, color: unit.color });
      this.inscribe(round, `${unit.name} FELL at ${unit.x + 1},${unit.y + 1}. An Echo remains — it can strike once.`);
      if (killer) {
        this.grudges.add(killer.id);
        this.inscribe(round, `GRUDGE inscribed: wardens deal +25% to ${killer.name}, who struck ${unit.name} down.`);
      }
    } else {
      this.inscribe(round, `${unit.name} was unmade at ${unit.x + 1},${unit.y + 1} — ink returns to the page.`);
    }
  }

  memoryAt(x, y) { return this.memories.get(x + "," + y) || null; }

  // Bonuses a unit standing on a remembered tile receives.
  tileBonus(unit) {
    const m = this.memoryAt(unit.x, unit.y);
    if (!m || unit.side !== "warden") return { atk: 0, hit: 0 };
    return m.kind === "fall" ? { atk: 3, hit: 15 } : { atk: 2, hit: 10 };
  }

  grudgeMultiplier(attacker, defender) {
    return attacker.side === "warden" && this.grudges.has(defender.id) ? 1.25 : 1;
  }

  // Between maps the tiles are new, but the book keeps every name.
  carryToNextMap(fallenWardens) {
    for (const name of fallenWardens) {
      if (!this.memorial.includes(name)) this.memorial.push(name);
    }
    this.memories.clear();
    for (const echo of this.echoes) echo.spent = false;
  }

  // A fuller ledger makes the whole company braver on later maps.
  companyBonus() { return Math.min(3, Math.floor(this.entries.length / 6)); }
}
