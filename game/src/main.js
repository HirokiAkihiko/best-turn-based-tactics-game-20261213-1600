// Ashledger Tactics — campaign flow, turn order, input and animation.
// Six wardens, nine Inkbound foe types, three maps, twelve abilities,
// and one ledger that remembers every wound, fall and grudge.
import { GRID_W, GRID_H, WARDENS, FOES, MAPS } from "./data.js";
import { Ledger } from "./ledger.js";
import { reachableTiles, strikeTiles, lineTiles, areaTiles, unitAt, terrainAt, adjacentUnits } from "./board.js";
import { forecast, resolveAttack, applyDamage, upkeep } from "./combat.js";
import { planEnemyTurn } from "./ai.js";
import { render, actionButtons, tileCenter, TILE, OX, OY } from "./render.js";
import { makeRng, manhattan, clamp } from "./rng.js";
import { sfx, startMusic, setMuted, isMuted } from "./audio.js";

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const sleep = ms => new Promise(r => setTimeout(r, ms));

const state = {
  rows: [], units: [], ledger: new Ledger(), rng: makeRng(20261213),
  round: 1, mapIndex: 0, mapName: "", objective: "",
  queue: [], activeId: null, mode: "move", reach: null, strike: null,
  aimTiles: null, showStrike: false, hoverPath: null, hoverUnit: null,
  previewTarget: null, forecast: null, cursor: { x: 1, y: 1 },
  moved: false, acted: false, busy: false, phase: "play",
  log: [], floats: [], particles: [], projectiles: [], tweens: [],
  banner: null, modeHint: "", wardenHp: {},
};
window.__ashledger = state;

function logLine(text) {
  state.log.push(text);
  if (state.log.length > 30) state.log.shift();
}
function activeUnit() { return state.units.find(u => u.id === state.activeId) || null; }
function banner(text, ms = 1600) { state.banner = { text, until: performance.now() + ms }; }

function makeUnit(spec, side, x, y, name) {
  const { px, py } = tileCenter(x, y);
  return {
    id: side + "-" + (spec.id || spec.cls) + "-" + x + "-" + y + "-" + state.mapIndex,
    name: name || spec.name || spec.cls, cls: spec.cls, side, x, y, px, py,
    hp: spec.hp, maxHp: spec.hp, atk: spec.atk, def: spec.def, move: spec.move,
    range: spec.range, speed: spec.speed, color: spec.color, accent: spec.accent,
    glyph: spec.glyph, ability: spec.ability || null, cd: 0,
    shield: 0, shieldTurns: 0, alive: true, actedThisRound: false,
    status: { burn: 0, marked: false, smoke: false, ambush: false, stunned: false, soaked: false },
  };
}

function loadMap(index, freshCampaign = false) {
  const map = MAPS[index];
  state.mapIndex = index;
  state.rows = map.rows;
  state.mapName = map.name;
  state.objective = map.objective;
  state.round = 1;
  state.phase = "play";
  state.units = [];
  const fallenBefore = [];
  WARDENS.forEach((spec, i) => {
    const [x, y] = map.wardens[i];
    const u = makeUnit(spec, "warden", x, y);
    if (!freshCampaign && state.wardenHp[spec.id] !== undefined) {
      const prev = state.wardenHp[spec.id];
      if (prev <= 0) { u.hp = Math.ceil(u.maxHp / 2); fallenBefore.push(spec.name); }
      else u.hp = clamp(prev + Math.ceil(u.maxHp * 0.4), 1, u.maxHp);
    }
    state.units.push(u);
  });
  const foeNames = {};
  for (const [kind, x, y] of map.foes) {
    const spec = FOES[kind];
    foeNames[kind] = (foeNames[kind] || 0) + 1;
    const short = { hound: "Hound", brute: "Brute", sniper: "Sniper", hexer: "Hexer",
      wraith: "Wraith", imp: "Imp", lancer: "Lancer", acolyte: "Acolyte" }[kind];
    const name = kind === "warlord" ? "The Redactor" : short + " " + foeNames[kind];
    state.units.push(makeUnit({ ...spec, id: kind }, "foe", x, y, name));
  }
  if (!freshCampaign) {
    state.ledger.carryToNextMap(fallenBefore);
    // Echoes of the fallen re-form beside the deployment line.
    state.ledger.echoes.forEach((echo, i) => {
      const spot = map.wardens[i % map.wardens.length];
      echo.x = clamp(spot[0] + 1, 0, GRID_W - 1); echo.y = spot[1];
      if (unitAt(state, echo.x, echo.y)) echo.x = clamp(echo.x + 1, 0, GRID_W - 1);
    });
    if (fallenBefore.length) {
      state.ledger.inscribe(1, `The ledger writes ${fallenBefore.join(", ")} back — scarred, at half strength, remembered.`);
    }
  }
  buildQueue();
  logLine(`${map.name}. ${map.objective}`);
  banner(map.name.split("·")[1]?.trim() || map.name, 1800);
}

function buildQueue() {
  state.queue = state.units.filter(u => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.side === "warden" ? -1 : 1))
    .map(u => u.id);
}

function startCampaign() {
  state.ledger = new Ledger();
  state.wardenHp = {};
  state.log = [];
  loadMap(0, true);
  beginActivation();
}

function checkEnd() {
  const wardensAlive = state.units.some(u => u.alive && u.side === "warden");
  const foesAlive = state.units.some(u => u.alive && u.side === "foe");
  if (!foesAlive && wardensAlive) {
    for (const u of state.units) if (u.side === "warden") {
      state.wardenHp[WARDENS.find(w => w.name === u.name)?.id] = u.alive ? u.hp : 0;
    }
    state.phase = state.mapIndex >= MAPS.length - 1 ? "victory" : "mapclear";
    sfx.win();
    return true;
  }
  if (!wardensAlive) { state.phase = "defeat"; sfx.lose(); return true; }
  return false;
}

async function beginActivation() {
  if (checkEnd()) return;
  let unit = state.units.find(u => u.alive && !u.actedThisRound &&
    state.queue.indexOf(u.id) >= 0 &&
    state.queue.findIndex(id => {
      const v = state.units.find(w => w.id === id);
      return v && v.alive && !v.actedThisRound;
    }) === state.queue.indexOf(u.id));
  if (!unit) {
    state.round++;
    for (const u of state.units) u.actedThisRound = false;
    buildQueue();
    banner("Round " + state.round, 1300);
    logLine(`— Round ${state.round}. The ledger turns a page. —`);
    unit = state.units.find(u => u.id === state.queue[0]);
  }
  if (!unit) return;
  state.activeId = unit.id;
  state.moved = false; state.acted = false;
  state.previewTarget = null; state.forecast = null;
  state.cursor = { x: unit.x, y: unit.y };
  for (const note of upkeep(state, unit)) logLine(note);
  if (!unit.alive) { unit.actedThisRound = true; return beginActivation(); }
  if (unit.status.stunned) {
    unit.status.stunned = false;
    logLine(`${unit.name} is stunned and loses the turn.`);
    unit.actedThisRound = true;
    await sleep(650);
    return beginActivation();
  }
  if (unit.side === "warden") {
    state.busy = false;
    setMode("move");
    sfx.turn();
  } else {
    state.busy = true;
    state.mode = "idle"; state.reach = null; state.strike = null; state.aimTiles = null;
    state.modeHint = `${unit.name} is moving…`;
    await sleep(420);
    await runEnemy(unit);
    unit.actedThisRound = true;
    state.busy = false;
    if (!checkEnd()) beginActivation();
  }
}

async function endTurn() {
  const unit = activeUnit();
  if (!unit || state.busy) return;
  unit.actedThisRound = true;
  state.previewTarget = null; state.forecast = null;
  beginActivation();
}

function setMode(mode) {
  const unit = activeUnit();
  if (!unit || unit.side !== "warden") return;
  state.mode = mode;
  state.reach = null; state.strike = null; state.aimTiles = null;
  state.showStrike = false; state.hoverPath = null;
  if (mode === "move") {
    state.reach = reachableTiles(state, unit);
    state.strike = strikeTiles(state, unit);
    state.showStrike = true;
    state.modeHint = "Blue: move · Red: strike range · click a foe to preview";
  } else if (mode === "attack") {
    state.strike = strikeTiles(state, unit);
    state.modeHint = "Click a foe in the red range to preview, again to strike";
  } else if (mode === "ability") {
    const kind = unit.ability?.kind;
    if (kind === "self" || kind === "slam") { useAbility(unit, null); return; }
    if (kind === "line") {
      state.aimTiles = [[1, 0], [-1, 0], [0, 1], [0, -1]].flatMap(([dx, dy]) => lineTiles(unit, dx, dy));
      state.modeHint = "Piercing Shot: click a direction — the shot passes through every foe in line";
    } else if (kind === "aoe") {
      state.aimTiles = areaTiles(unit.x, unit.y, 0);
      state.modeHint = "Ledger Fireball: aim the 3×3 blast within 4 tiles, click to loose it";
    } else if (kind === "heal") {
      state.aimTiles = state.units.filter(u => u.alive && u.side === "warden" && manhattan(u, unit) <= 3)
        .map(u => ({ x: u.x, y: u.y }));
      state.modeHint = "Mending Wave: click an ally within 3 to heal 12";
    }
  } else if (mode === "echo") {
    const echoes = state.ledger.echoes.filter(e => !e.spent);
    state.aimTiles = state.units.filter(u => u.alive && u.side === "foe" &&
      echoes.some(e => Math.abs(e.x - u.x) + Math.abs(e.y - u.y) <= 3))
      .map(u => ({ x: u.x, y: u.y }));
    state.modeHint = state.aimTiles.length
      ? "Echo Strike: click a foe within 3 of a fallen warden's Echo"
      : "No foe is within reach of an Echo";
  }
  sfx.select();
}

function tween(dur, update) {
  return new Promise(resolve => {
    state.tweens.push({ start: performance.now(), dur, update, resolve });
  });
}
async function animateMove(unit, path) {
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1].x, path[i - 1].y);
    const to = tileCenter(path[i].x, path[i].y);
    await tween(150, k => {
      unit.px = from.px + (to.px - from.px) * k;
      unit.py = from.py + (to.py - from.py) * k - Math.sin(k * Math.PI) * 7;
    });
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  const c = tileCenter(unit.x, unit.y);
  unit.px = c.px; unit.py = c.py;
  if (terrainAt(state, unit.x, unit.y).name === "Floodwater") unit.status.soaked = true;
}
function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = state.rng.next() * Math.PI * 2;
    const v = speed * (0.35 + state.rng.next());
    state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      r: 2 + state.rng.next() * 3.5, life: 1, color });
  }
}
function floatText(x, y, text, color = "#ffffff", size = 21) {
  state.floats.push({ x, y, text, color, size, life: 1.25 });
}
async function animateStrike(attacker, defender) {
  const ranged = manhattan(attacker, defender) > 1;
  if (ranged) {
    const a = tileCenter(attacker.x, attacker.y), b = tileCenter(defender.x, defender.y);
    const p = { x: a.px, y: a.py - 14, vx: 0, vy: 0,
      color: attacker.side === "warden" ? "#ffe9a8" : "#ff9db0" };
    state.projectiles.push(p);
    await tween(260, k => {
      p.x = a.px + (b.px - a.px) * k;
      p.y = (a.py - 14) + (b.py - 14 - (a.py - 14)) * k - Math.sin(k * Math.PI) * 26;
      p.vx = (b.px - a.px) / 90; p.vy = (b.py - a.py) / 90;
    });
    state.projectiles = state.projectiles.filter(v => v !== p);
  } else {
    const home = { px: attacker.px, py: attacker.py };
    const toward = tileCenter(defender.x, defender.y);
    await tween(130, k => {
      attacker.px = home.px + (toward.px - home.px) * 0.38 * Math.sin(k * Math.PI);
      attacker.py = home.py + (toward.py - home.py) * 0.38 * Math.sin(k * Math.PI);
    });
    attacker.px = home.px; attacker.py = home.py;
  }
}

async function showEvents(events) {
  for (const ev of events) {
    const c = tileCenter(ev.defender.x, ev.defender.y);
    if (ev.type === "miss") {
      floatText(c.px, c.py - 46, "MISS", "#cfd6e8", 20);
      logLine(`${ev.attacker.name} misses ${ev.defender.name} (${ev.roll} vs ${ev.fc.hit}% — ${ev.why}).`);
      sfx.miss();
    } else if (ev.type === "counterMiss") {
      floatText(c.px, c.py - 46, "counter missed", "#cfd6e8", 16);
      logLine(`${ev.attacker.name}'s counter misses.`);
    } else {
      const label = ev.type === "crit" ? `CRIT ${ev.dmg}` : ev.type === "counter" ? `counter ${ev.dmg}` : `${ev.dmg}`;
      floatText(c.px, c.py - 48, label, ev.type === "crit" ? "#ffd166" : "#ffffff", ev.type === "crit" ? 27 : 22);
      burst(c.px, c.py - 12, ev.defender.side === "warden" ? "#7dd3fc" : "#ff8fa3", ev.type === "crit" ? 26 : 15);
      logLine(ev.type === "counter"
        ? `${ev.attacker.name} counters ${ev.defender.name} for ${ev.dmg}.`
        : `${ev.attacker.name} hits ${ev.defender.name} for ${ev.dmg}${ev.type === "crit" ? " — critical!" : ""}.`);
      if (ev.type === "crit") sfx.crit(); else sfx.hit();
    }
    if (ev.fell) {
      floatText(c.px, c.py - 78, `${ev.defender.name} FALLS`, "#ffd166", 22);
      burst(c.px, c.py - 16, "#ffd166", 34, 180);
      logLine(`✦ ${ev.defender.name} falls. The ledger inscribes it.`);
      sfx.fall();
    }
    await sleep(340);
  }
}

async function doAttack(attacker, defender, opts = {}) {
  await animateStrike(attacker, defender);
  const events = resolveAttack(state, attacker, defender, opts);
  if (opts.burn && defender.alive && events.some(e => e.type === "hit" || e.type === "crit")) {
    defender.status.burn = 2;
    logLine(`${defender.name} catches fire (Burn 2 turns).`);
  }
  await showEvents(events);
}

async function useAbility(unit, targetTile) {
  if (state.acted || unit.cd > 0) return;
  const ability = unit.ability;
  state.busy = true;
  state.previewTarget = null; state.forecast = null;
  if (ability.id === "aegis") {
    unit.shield = 8; unit.shieldTurns = 2;
    for (const ally of adjacentUnits(state, unit, "warden")) { ally.shield = 8; ally.shieldTurns = 2; }
    floatText(unit.px, unit.py - 56, "AEGIS WALL +8", "#8ecbff", 20);
    logLine("Bram raises the Aegis Wall: he and adjacent allies gain Shield 8.");
    sfx.heal();
  } else if (ability.id === "smoke") {
    unit.status.smoke = true; unit.status.ambush = true;
    burst(unit.px, unit.py - 10, "#c792ea", 26, 90);
    floatText(unit.px, unit.py - 56, "VANISHED", "#e3c8ff", 20);
    logLine("Kit vanishes into the Smoke Ledger (+50% evasion, next strike +4).");
    sfx.echo();
  } else if (ability.id === "slam") {
    const foes = adjacentUnits(state, unit, "foe");
    burst(unit.px, unit.py + 16, "#d8c9a3", 36, 200);
    sfx.fire();
    let weakest = null;
    for (const foe of foes) {
      const r = applyDamage(state, foe, 8, unit);
      const c = tileCenter(foe.x, foe.y);
      floatText(c.px, c.py - 48, `8${r.fell ? " — FALLS" : ""}`, "#ffd166", 21);
      logLine(`Maud's Vault Slam hits ${foe.name} for 8${r.fell ? " — it falls" : ""}.`);
      if (foe.alive && (!weakest || foe.hp < weakest.hp)) weakest = foe;
    }
    if (weakest) { weakest.status.stunned = true; logLine(`${weakest.name} is stunned by the slam.`); }
    if (!foes.length) logLine("Maud slams the flagstones. No foe was adjacent.");
  } else if (ability.id === "pierce" && targetTile) {
    const dx = Math.sign(targetTile.x - unit.x), dy = Math.sign(targetTile.y - unit.y);
    const tiles = lineTiles(unit, dx, dy);
    const last = tiles[tiles.length - 1];
    await animateStrike(unit, { x: last.x, y: last.y });
    let hitAny = false;
    for (const t of tiles) {
      const foe = unitAt(state, t.x, t.y);
      if (foe && foe.side === "foe") {
        hitAny = true;
        const events = resolveAttack(state, unit, foe, { ignoreCover: true, noCounter: true });
        await showEvents(events);
      }
    }
    logLine(hitAny ? "Sella's Piercing Shot threads the whole line, ignoring cover."
                   : "Sella's Piercing Shot finds only empty air.");
  } else if (ability.id === "fireball" && targetTile) {
    await animateStrike(unit, targetTile);
    sfx.fire();
    for (const t of areaTiles(targetTile.x, targetTile.y, 1)) {
      const c = tileCenter(t.x, t.y);
      burst(c.px, c.py, "#ff9f43", 12, 150);
      const victim = unitAt(state, t.x, t.y);
      if (victim) {
        const r = applyDamage(state, victim, 9, unit);
        victim.status.burn = Math.max(victim.status.burn, 2);
        floatText(c.px, c.py - 48, `9${r.fell ? " — FALLS" : ""}`, "#ffb37a", 21);
        logLine(`Ledger Fireball hits ${victim.name} for 9 and sets them burning${r.fell ? " — they fall" : ""}.`);
      }
    }
    await sleep(420);
  } else if (ability.id === "mendwave" && targetTile) {
    const ally = unitAt(state, targetTile.x, targetTile.y);
    if (ally && ally.side === "warden") {
      ally.hp = clamp(ally.hp + 12, 0, ally.maxHp);
      ally.status.burn = 0; ally.status.marked = false;
      const c = tileCenter(ally.x, ally.y);
      floatText(c.px, c.py - 52, "+12", "#69d97a", 24);
      burst(c.px, c.py - 12, "#4fd1c5", 20, 90);
      logLine(`Ondine's Mending Wave heals ${ally.name} for 12 and washes away Burn and Mark.`);
      sfx.heal();
    }
  }
  unit.cd = ability.cd;
  state.acted = true;
  state.busy = false;
  afterAction(unit);
}

async function useEcho(foe) {
  const unit = activeUnit();
  const echo = state.ledger.echoes.filter(e => !e.spent)
    .sort((a, b) => manhattan(a, foe) - manhattan(b, foe))[0];
  if (!echo || manhattan(echo, foe) > 3) return;
  state.busy = true;
  echo.spent = true;
  const from = tileCenter(echo.x, echo.y), to = tileCenter(foe.x, foe.y);
  const p = { x: from.px, y: from.py - 16, vx: 0, vy: 0, color: "#ffd166" };
  state.projectiles.push(p);
  sfx.echo();
  await tween(340, k => {
    p.x = from.px + (to.px - from.px) * k;
    p.y = (from.py - 16) + (to.py - 16 - (from.py - 16)) * k - Math.sin(k * Math.PI) * 34;
    p.vx = (to.px - from.px) / 80; p.vy = (to.py - from.py) / 80;
  });
  state.projectiles = state.projectiles.filter(v => v !== p);
  const r = applyDamage(state, foe, 10, unit);
  floatText(to.px, to.py - 54, `ECHO 10${r.fell ? " — FALLS" : ""}`, "#ffd166", 23);
  burst(to.px, to.py - 14, "#ffd166", 28, 170);
  logLine(`✦ The Echo of ${echo.name} strikes ${foe.name} for 10${r.fell ? " — it falls" : ""}. The fallen still fight.`);
  state.acted = true;
  state.busy = false;
  afterAction(unit);
}

function afterAction(unit) {
  if (checkEnd()) return;
  if (state.moved && state.acted) {
    unit.actedThisRound = true;
    setTimeout(() => { if (state.phase === "play") beginActivation(); }, 420);
  } else if (state.acted && !state.moved) {
    setMode("move");
    state.modeHint = "Acted. You may still move, or End Turn (Space).";
  } else if (state.moved && !state.acted) {
    setMode("attack");
  }
}

async function runEnemy(foe) {
  const steps = planEnemyTurn(state, foe);
  let movedTiles = 0;
  for (const step of steps) {
    if (!foe.alive || state.phase !== "play") break;
    if (step.type === "move") {
      movedTiles = step.path.length - 1;
      await animateMove(foe, step.path);
      await sleep(160);
    } else if (step.type === "attack" && step.target.alive) {
      await doAttack(foe, step.target, step.opts || {});
    } else if (step.type === "ability") {
      if (step.ability === "toll" && step.target.alive) {
        step.target.hp = clamp(step.target.hp + 10, 0, step.target.maxHp);
        const c = tileCenter(step.target.x, step.target.y);
        floatText(c.px, c.py - 52, "+10", "#f4d35e", 22);
        logLine(`The Bell Acolyte tolls: ${step.target.name} mends 10 HP.`);
        sfx.heal();
      } else if (step.ability === "mark" && step.target.alive) {
        step.target.status.marked = true;
        const c = tileCenter(step.target.x, step.target.y);
        floatText(c.px, c.py - 54, "MARKED", "#c792ea", 20);
        logLine(`The Hex Scribe redacts ${step.target.name}: +4 damage taken until cleansed.`);
        sfx.echo();
      } else if (step.ability === "redact" && step.target.alive) {
        state.ledger.memories.delete(step.target.x + "," + step.target.y);
        step.target.status.stunned = true;
        const c = tileCenter(step.target.x, step.target.y);
        floatText(c.px, c.py - 54, "REDACTED + STUN", "#ff3860", 20);
        burst(c.px, c.py - 12, "#ff3860", 26, 150);
        logLine(`The Redactor erases the memory under ${step.target.name} and stuns them.`);
        state.ledger.inscribe(state.round, `The Redactor redacted a remembered tile. The ledger protests.`);
        sfx.fire();
      }
      await sleep(420);
    }
  }
  if (movedTiles >= 3 && foe.cls === "Rust Lancer") logLine("The Rust Lancer's charge carried its weight.");
}

async function playerTileAction(tile) {
  const unit = activeUnit();
  if (!unit || unit.side !== "warden" || state.busy || state.phase !== "play") return;
  const target = unitAt(state, tile.x, tile.y);
  if (state.mode === "move") {
    if (target && target.side === "foe") { preview(unit, target); return; }
    const node = state.reach?.get(tile.x + "," + tile.y);
    if (node && node.path.length > 1) {
      state.busy = true;
      state.hoverPath = null;
      await animateMove(unit, node.path);
      state.moved = true;
      state.busy = false;
      const terr = terrainAt(state, unit.x, unit.y);
      logLine(`${unit.name} moves to ${unit.x + 1},${unit.y + 1} (${terr.name}).`);
      afterAction(unit);
    }
  } else if (state.mode === "attack") {
    if (target && target.side === "foe" &&
        state.strike.some(t => t.x === tile.x && t.y === tile.y)) {
      if (state.previewTarget === target) {
        state.busy = true;
        state.previewTarget = null; state.forecast = null;
        await doAttack(unit, target);
        state.acted = true;
        state.busy = false;
        afterAction(unit);
      } else preview(unit, target);
    }
  } else if (state.mode === "ability") {
    const kind = unit.ability?.kind;
    if (kind === "line" && state.aimTiles.some(t => t.x === tile.x && t.y === tile.y)) useAbility(unit, tile);
    else if (kind === "aoe" && manhattan(unit, tile) <= 4) useAbility(unit, tile);
    else if (kind === "heal" && target && target.side === "warden" && manhattan(unit, target) <= 3) useAbility(unit, tile);
  } else if (state.mode === "echo") {
    if (target && target.side === "foe") useEcho(target);
  }
}

function preview(unit, foe) {
  state.previewTarget = foe;
  state.forecast = forecast(state, unit, foe);
  state.modeHint = state.mode === "move"
    ? "Preview shown — switch to ATTACK (2) and click the foe to strike"
    : "Click the foe again to strike";
  sfx.select();
}

function advancePhase() {
  if (state.phase === "mapclear") {
    loadMap(state.mapIndex + 1);
    beginActivation();
  } else if (state.phase === "victory" || state.phase === "defeat") {
    startCampaign();
  }
}

// ---- input ---------------------------------------------------------------
function eventTile(ev) {
  const rect = canvas.getBoundingClientRect();
  const px = (ev.clientX - rect.left) * (1280 / rect.width);
  const py = (ev.clientY - rect.top) * (800 / rect.height);
  return { px, py, x: Math.floor((px - OX) / TILE), y: Math.floor((py - OY) / TILE) };
}
canvas.addEventListener("pointermove", ev => {
  const t = eventTile(ev);
  if (t.x < 0 || t.y < 0 || t.x >= GRID_W || t.y >= GRID_H) { state.hoverUnit = null; return; }
  state.cursor = { x: t.x, y: t.y };
  state.hoverUnit = unitAt(state, t.x, t.y);
  const unit = activeUnit();
  if (!unit || unit.side !== "warden" || state.busy) return;
  if (state.mode === "move" && state.reach) {
    const node = state.reach.get(t.x + "," + t.y);
    state.hoverPath = node && node.path.length > 1 ? node.path : null;
  }
  if (state.mode === "attack" && state.hoverUnit?.side === "foe" &&
      state.strike.some(s => s.x === t.x && s.y === t.y)) {
    state.previewTarget = state.hoverUnit;
    state.forecast = forecast(state, unit, state.hoverUnit);
  }
  if (state.mode === "ability" && unit.ability?.kind === "aoe" && manhattan(unit, t) <= 4) {
    state.aimTiles = areaTiles(t.x, t.y, 1);
  }
});
canvas.addEventListener("pointerdown", ev => {
  startMusic();
  const t = eventTile(ev);
  if (state.phase !== "play") { advancePhase(); return; }
  for (const b of actionButtons(state)) {
    if (t.px >= b.x && t.px <= b.x + b.w && t.py >= b.y && t.py <= b.y + b.h) {
      if (!b.enabled) return;
      if (b.id === "end") endTurn(); else setMode(b.id);
      return;
    }
  }
  if (t.x >= 0 && t.y >= 0 && t.x < GRID_W && t.y < GRID_H) playerTileAction(t);
});
window.addEventListener("keydown", ev => {
  startMusic();
  const key = ev.key.toLowerCase();
  if (state.phase !== "play") {
    if (key === "enter" || key === " ") { ev.preventDefault(); advancePhase(); }
    return;
  }
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[key]) {
    ev.preventDefault();
    state.cursor.x = clamp(state.cursor.x + moves[key][0], 0, GRID_W - 1);
    state.cursor.y = clamp(state.cursor.y + moves[key][1], 0, GRID_H - 1);
    state.hoverUnit = unitAt(state, state.cursor.x, state.cursor.y);
    const unit = activeUnit();
    if (unit?.side === "warden" && state.mode === "attack" && state.hoverUnit?.side === "foe" &&
        state.strike?.some(s => s.x === state.cursor.x && s.y === state.cursor.y)) {
      state.previewTarget = state.hoverUnit;
      state.forecast = forecast(state, unit, state.hoverUnit);
    }
  } else if (key === "enter") playerTileAction(state.cursor);
  else if (key === "1") setMode("move");
  else if (key === "2") setMode("attack");
  else if (key === "3") setMode("ability");
  else if (key === "4") setMode("echo");
  else if (key === " ") { ev.preventDefault(); endTurn(); }
  else if (key === "escape") { state.previewTarget = null; state.forecast = null; setMode("move"); }
  else if (key === "m") { setMuted(!isMuted()); logLine(isMuted() ? "Sound muted." : "Sound on."); }
  else if (key === "tab") {
    ev.preventDefault();
    const wardens = state.units.filter(u => u.alive && u.side === "warden");
    const next = wardens[(wardens.findIndex(u => u.x === state.cursor.x && u.y === state.cursor.y) + 1) % wardens.length];
    if (next) { state.cursor = { x: next.x, y: next.y }; state.hoverUnit = next; }
  }
});

// ---- staged scenes for screenshots (real renders of this same game) -----
function stageUnit(name, x, y, hp = null) {
  const u = state.units.find(v => v.name === name);
  if (!u) return null;
  u.x = x; u.y = y;
  const c = tileCenter(x, y); u.px = c.px; u.py = c.py;
  if (hp !== null) u.hp = hp;
  return u;
}
function stageScene(scene) {
  if (scene === "cover") {
    loadMap(0, true);
    state.round = 3;
    stageUnit("Bram", 5, 4, 26); stageUnit("Sella", 7, 4, 19);
    stageUnit("Pyra", 4, 5, 20); stageUnit("Ondine", 3, 6, 22);
    stageUnit("Maud", 5, 6, 34);
    const kit = stageUnit("Kit", 7, 5, 0);
    const brute = stageUnit("Brute 1", 10, 5, 24);
    stageUnit("Hound 1", 8, 2, 11); stageUnit("Imp 1", 10, 2, 15);
    stageUnit("Sniper 1", 11, 3, 18); stageUnit("Hexer 1", 11, 6, 14);
    const lancer = stageUnit("Lancer 1", 8, 6, 21);
    stageUnit("Hound 2", 10, 7, 16);
    state.ledger.rememberWound(state.units.find(u => u.name === "Bram"), 2);
    state.ledger.rememberWound(state.units.find(u => u.name === "Sella"), 3);
    kit.alive = false;
    state.ledger.rememberFall(kit, lancer, 3);
    state.ledger.inscribe(3, "Sella stands on remembered ground: +2 ATK, +10% hit.");
    buildQueue();
    const sella = state.units.find(u => u.name === "Sella");
    state.activeId = sella.id;
    for (const u of state.units) u.actedThisRound = ["Kit", "Hound 1"].includes(u.name);
    setMode("move");
    preview(sella, brute);
    state.cursor = { x: 10, y: 5 };
    state.hoverUnit = sella;
    logLine("Round 3 — Kit fell to the Lancer. His Echo waits at 8,6.");
    logLine("Sella previews the Brute from remembered ground.");
  } else if (scene === "ability") {
    loadMap(1, true);
    state.round = 2;
    stageUnit("Bram", 4, 4, 30); stageUnit("Sella", 3, 2, 22);
    const pyra = stageUnit("Pyra", 5, 4, 18);
    stageUnit("Ondine", 4, 6, 24); stageUnit("Kit", 6, 7, 17); stageUnit("Maud", 5, 6, 38);
    stageUnit("Wraith 1", 8, 3, 13); stageUnit("Brute 1", 8, 4, 29);
    stageUnit("Acolyte 1", 9, 4, 20); stageUnit("Imp 1", 8, 5, 15);
    stageUnit("Sniper 1", 11, 2, 18); stageUnit("Hexer 1", 10, 7, 20);
    stageUnit("Hound 1", 7, 1, 16); stageUnit("Lancer 1", 8, 7, 26);
    state.ledger.rememberWound(state.units.find(u => u.name === "Bram"), 1);
    state.ledger.inscribe(2, "Four Inkbound cluster in the flooded stacks. Pyra smiles.");
    buildQueue();
    state.activeId = pyra.id;
    setMode("ability");
    state.aimTiles = areaTiles(8, 4, 1);
    state.cursor = { x: 8, y: 4 };
    state.hoverUnit = pyra;
    logLine("Pyra aims the Ledger Fireball at four clustered Inkbound.");
  } else if (scene === "ledger") {
    loadMap(2, true);
    state.round = 4;
    state.ledger.memorial = ["Kit"];
    stageUnit("Bram", 6, 4, 24); stageUnit("Sella", 4, 2, 16);
    stageUnit("Pyra", 4, 6, 14); stageUnit("Ondine", 5, 7, 20);
    const maud = stageUnit("Maud", 8, 4, 31);
    const kit = stageUnit("Kit", 7, 5, 0);
    const warlord = stageUnit("The Redactor", 9, 4, 41);
    stageUnit("Brute 1", 9, 2, 22); stageUnit("Brute 2", 9, 6, 27);
    stageUnit("Hexer 1", 11, 1, 12); stageUnit("Acolyte 1", 11, 7, 18);
    stageUnit("Sniper 1", 11, 4, 15); stageUnit("Wraith 1", 8, 1, 19);
    stageUnit("Wraith 2", 8, 7, 10); stageUnit("Lancer 1", 7, 3, 9);
    state.ledger.rememberWound(state.units.find(u => u.name === "Bram"), 3);
    kit.alive = false;
    state.ledger.rememberFall(kit, warlord, 4);
    state.ledger.inscribe(4, "Maud stands beside The Redactor. The Grudge is +25%.");
    buildQueue();
    state.activeId = maud.id;
    setMode("attack");
    preview(maud, warlord);
    state.cursor = { x: 9, y: 4 };
    state.hoverUnit = maud;
    logLine("The Redactor struck Kit down. GRUDGE: +25% damage against him.");
    logLine("Kit's Echo waits at 8,6 — the fallen still fight.");
  } else if (scene === "victory") {
    loadMap(2, true);
    state.ledger.memorial = ["Kit"];
    state.ledger.inscribe(6, "Kit FELL at 8,6. An Echo remains — it can strike once.");
    state.ledger.inscribe(7, "The Echo of Kit struck The Redactor for 10 — it falls.");
    state.ledger.inscribe(7, "GRUDGE fulfilled. The book closes itself, gently.");
    for (const u of state.units) if (u.side === "foe") u.alive = false;
    state.phase = "victory";
  }
  state.banner = null;
  state.busy = false;
}

// ---- main loop -------------------------------------------------------------
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastT);
  lastT = now;
  for (const tw of [...state.tweens]) {
    const k = clamp((now - tw.start) / tw.dur, 0, 1);
    tw.update(k);
    if (k >= 1) { state.tweens = state.tweens.filter(v => v !== tw); tw.resolve(); }
  }
  for (const f of state.floats) { f.y -= dt * 0.045; f.life -= dt / 1100; }
  state.floats = state.floats.filter(f => f.life > 0);
  for (const p of state.particles) {
    p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.vy += 260 * dt / 1000; p.life -= dt / 750;
  }
  state.particles = state.particles.filter(p => p.life > 0);
  render(ctx, state, now);
  requestAnimationFrame(frame);
}

const scene = new URLSearchParams(location.search).get("scene");
if (scene) stageScene(scene);
else startCampaign();
requestAnimationFrame(frame);
