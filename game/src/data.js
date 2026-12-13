// Every name, class, foe and map in Ashledger Tactics is original to this game.

export const GRID_W = 12;
export const GRID_H = 9;

// Terrain legend used by the map strings below.
export const TERRAIN = {
  ".": { name: "Ashen flagstone", cost: 1, cover: 0, note: "Open ground." },
  "~": { name: "Floodwater", cost: 2, cover: 0, note: "Slow going. Tidecallers strike +3 here; soaked units take +3 from lightning of the ledger." },
  "^": { name: "High shelf", cost: 1, cover: 0, note: "High ground: +1 range, +15% hit, +2 damage." },
  "#": { name: "Ruined stacks", cover: 25, cost: 1, note: "Cover: attackers suffer -25% hit against a unit here." },
  "*": { name: "Ember bed", cost: 1, cover: 0, note: "Burns for 3 at the start of a turn spent standing here." },
  "=": { name: "Causeway bridge", cost: 1, cover: 0, note: "Dry footing over the flood." },
  "X": { name: "Collapsed vault", cost: 99, cover: 0, note: "Impassable rubble. Blocks movement." },
};

// The six Wardens the player commands across all three maps.
export const WARDENS = [
  { id: "bram", name: "Bram", cls: "Shieldwarden", hp: 38, atk: 10, def: 5, move: 4, range: [1, 1], speed: 5,
    color: "#3fa7d6", accent: "#d9eef7", glyph: "shield",
    ability: { id: "aegis", name: "Aegis Wall", kind: "self", cd: 3, desc: "Bram and adjacent allies gain Shield 8 until his next turn." },
    blurb: "Holds the bridge so the ledger keeps its pages dry." },
  { id: "sella", name: "Sella", cls: "Longbow", hp: 25, atk: 11, def: 2, move: 5, range: [2, 4], speed: 8,
    color: "#7bc96f", accent: "#eaf7d9", glyph: "bow",
    ability: { id: "pierce", name: "Piercing Shot", kind: "line", cd: 3, desc: "A shot through every foe in a straight line within 5, ignoring cover." },
    blurb: "Counts arrows the way clerks count debts." },
  { id: "pyra", name: "Pyra", cls: "Embermage", hp: 23, atk: 12, def: 1, move: 4, range: [2, 3], speed: 6,
    color: "#ef7d54", accent: "#ffe3c2", glyph: "flame",
    ability: { id: "fireball", name: "Ledger Fireball", kind: "aoe", cd: 3, desc: "Blast a 3x3 area within 4 for 9 damage and Burn. Friendly fire is real." },
    blurb: "Burns only what the ledger has already written off." },
  { id: "ondine", name: "Ondine", cls: "Tidecaller", hp: 27, atk: 9, def: 3, move: 5, range: [1, 3], speed: 7,
    color: "#4fd1c5", accent: "#d9fbf5", glyph: "wave",
    ability: { id: "mendwave", name: "Mending Wave", kind: "heal", cd: 2, desc: "Heal an ally within 3 for 12 and wash away Burn and Mark." },
    blurb: "The flood answers her like an old friend." },
  { id: "kit", name: "Kit", cls: "Ink Scout", hp: 24, atk: 10, def: 2, move: 7, range: [1, 1], speed: 10,
    color: "#c792ea", accent: "#f3e8ff", glyph: "dagger",
    ability: { id: "smoke", name: "Smoke Ledger", kind: "self", cd: 3, desc: "Vanish: +50% evasion and +4 damage on the next strike." },
    blurb: "Writes his name in margins nobody checks." },
  { id: "maud", name: "Maud", cls: "Stonekin", hp: 46, atk: 13, def: 6, move: 3, range: [1, 1], speed: 3,
    color: "#b8a88a", accent: "#f2ead8", glyph: "hammer",
    ability: { id: "slam", name: "Vault Slam", kind: "slam", cd: 3, desc: "Slam all adjacent foes for 8 and Stun the weakest of them." },
    blurb: "Older than the archive. Patient as its stones." },
];

// Nine Inkbound foe types; the Warlord only appears in the final vault.
export const FOES = {
  hound:   { cls: "Ink Hound", hp: 16, atk: 7, def: 1, move: 6, range: [1, 1], speed: 9, color: "#e05260", glyph: "hound" },
  brute:   { cls: "Husk Brute", hp: 32, atk: 10, def: 4, move: 3, range: [1, 1], speed: 4, color: "#b03a48", glyph: "brute" },
  sniper:  { cls: "Needle Sniper", hp: 18, atk: 9, def: 1, move: 4, range: [3, 5], speed: 7, color: "#e07a5f", glyph: "needle" },
  hexer:   { cls: "Hex Scribe", hp: 20, atk: 7, def: 2, move: 4, range: [2, 3], speed: 6, color: "#9b5de5", glyph: "hex",
             ability: { id: "mark", name: "Redaction Mark", desc: "Marks a warden: +4 damage taken until cleansed." } },
  wraith:  { cls: "Drowned Wraith", hp: 19, atk: 9, def: 0, move: 6, range: [1, 2], speed: 8, color: "#6ee7e0", glyph: "wraith" },
  imp:     { cls: "Cinder Imp", hp: 15, atk: 8, def: 0, move: 5, range: [2, 3], speed: 8, color: "#f2a65a", glyph: "imp",
             ability: { id: "spit", name: "Cinder Spit", desc: "Burning spit: sets the target alight." } },
  lancer:  { cls: "Rust Lancer", hp: 26, atk: 9, def: 3, move: 6, range: [1, 1], speed: 7, color: "#d1495b", glyph: "lance",
             ability: { id: "charge", name: "Rust Charge", desc: "+4 damage after moving 3 or more tiles." } },
  acolyte: { cls: "Bell Acolyte", hp: 20, atk: 6, def: 2, move: 4, range: [2, 3], speed: 6, color: "#f4d35e", glyph: "bell",
             ability: { id: "toll", name: "Mending Toll", desc: "Heals the most wounded Inkbound within 3 for 10." } },
  warlord: { cls: "The Redactor", hp: 50, atk: 12, def: 5, move: 4, range: [1, 2], speed: 6, color: "#ff3860", glyph: "crown",
             ability: { id: "redact", name: "Redact", desc: "Erases a memory tile and stuns the warden standing on it." } },
};

// Three campaign maps. Wardens start on the left, the Inkbound on the right.
export const MAPS = [
  {
    name: "Map 1 · The Ashen Causeway",
    objective: "Defeat all 7 Inkbound before the causeway floods.",
    rows: [
      "....#...~...",
      "..^....~~..#",
      "....XX.~~...",
      ".#..XX==....",
      ".....==..*..",
      "..*..==...#.",
      "....XX.~~...",
      ".^..XX.~~.^.",
      "....#...~...",
    ],
    wardens: [[1, 1], [0, 3], [1, 4], [0, 5], [2, 7], [1, 6]],
    foes: [["hound", 9, 1], ["imp", 10, 2], ["brute", 9, 4], ["sniper", 11, 3],
           ["hound", 10, 6], ["hexer", 11, 5], ["lancer", 9, 7]],
  },
  {
    name: "Map 2 · The Flooded Stacks",
    objective: "Defeat all 8 Inkbound among the drowned shelves.",
    rows: [
      "..#..~~..#..",
      ".^...~~...^.",
      "...XX~~XX...",
      ".#....==..#.",
      "~~..#===.*..",
      ".#....==..#.",
      "...XX~~XX...",
      ".^...~~...^.",
      "..#..~~..#..",
    ],
    wardens: [[1, 0], [0, 2], [1, 4], [0, 6], [2, 8], [1, 7]],
    foes: [["wraith", 9, 1], ["sniper", 11, 2], ["acolyte", 11, 4], ["brute", 9, 4],
           ["imp", 10, 6], ["hexer", 11, 7], ["lancer", 9, 7], ["hound", 10, 0]],
  },
  {
    name: "Map 3 · The Ledger Vault",
    objective: "Defeat The Redactor and his 8 Inkbound. The ledger remembers everything.",
    rows: [
      ".^..#....#^.",
      "....~~..~~..",
      ".#..XX..XX#.",
      ".....*......",
      "..#..^^^..#.",
      ".....*......",
      ".#..XX..XX#.",
      "....~~..~~..",
      ".^..#....#^.",
    ],
    wardens: [[1, 1], [0, 3], [1, 4], [0, 5], [2, 7], [1, 6]],
    foes: [["warlord", 10, 4], ["brute", 9, 2], ["brute", 9, 6], ["hexer", 11, 1],
           ["acolyte", 11, 7], ["sniper", 11, 4], ["wraith", 9, 0], ["wraith", 9, 8], ["lancer", 8, 4]],
  },
];

// The twelve named abilities the title counts: six warden, six Inkbound.
export const ABILITY_COUNT = 12;
