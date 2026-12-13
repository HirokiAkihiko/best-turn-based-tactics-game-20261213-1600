// All drawing: board, terrain, unit silhouettes, overlays, initiative
// strip, forecast card, the Ledger panel and action buttons.
// Screenshot-first: every system the game has is legible in one frame.
import { GRID_W, GRID_H, TERRAIN } from "./data.js";
import { terrainChar, unitAt } from "./board.js";
import { tileHash, clamp } from "./rng.js";

export const TILE = 64, OX = 16, OY = 84;
export const tileCenter = (x, y) => ({ px: OX + x * TILE + TILE / 2, py: OY + y * TILE + TILE / 2 });

const INK = "#141824", PARCH = "#e8dcc0", GOLD = "#e3b341", TEAL = "#2dd4bf", RED = "#ff5470";

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, fill = "rgba(22,26,40,0.92)") {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = "rgba(227,179,65,0.55)"; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, str, x, y, size = 15, color = PARCH, align = "left", bold = false) {
  ctx.font = `${bold ? "bold " : ""}${size}px Georgia, serif`;
  ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function outlinedText(ctx, str, x, y, size, color, align = "center") {
  ctx.font = `bold ${size}px Georgia, serif`;
  ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.lineWidth = 4; ctx.strokeStyle = "rgba(10,12,20,0.9)";
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}

// Action buttons along the bottom; main.js hit-tests the same rectangles.
export function actionButtons(state) {
  const u = state.units.find(v => v.id === state.activeId);
  const mine = u && u.side === "warden" && state.phase === "play" && !state.busy;
  const echoReady = state.ledger.echoes.some(e => !e.spent);
  const defs = [
    { id: "move", label: "MOVE", sub: "1 · blue tiles", enabled: mine && !state.moved },
    { id: "attack", label: "ATTACK", sub: "2 · red range", enabled: mine && !state.acted },
    { id: "ability", label: u?.ability ? u.ability.name.toUpperCase() : "ABILITY",
      sub: u?.cd > 0 ? `3 · cooldown ${u.cd}` : "3 · ready", enabled: mine && !state.acted && !!u?.ability && u.cd === 0 },
    { id: "echo", label: "ECHO STRIKE", sub: echoReady ? "4 · the fallen strike" : "4 · no echo yet",
      enabled: mine && !state.acted && echoReady },
    { id: "end", label: "END TURN", sub: "Space", enabled: !!mine },
  ];
  return defs.map((d, i) => ({ ...d, x: 16 + i * 156, y: 676, w: 148, h: 52 }));
}

const TILE_COLORS = {
  ".": ["#3a4058", "#323850"], "~": ["#1d4e6e", "#1a4563"], "^": ["#6b5b3e", "#5f5138"],
  "#": ["#4a4258", "#403a4e"], "*": ["#5e3428", "#522c22"], "=": ["#7a5c38", "#6e5232"],
  "X": ["#262a3a", "#20242f"],
};

function drawTile(ctx, state, x, y, t) {
  const ch = terrainChar(state, x, y);
  const px = OX + x * TILE, py = OY + y * TILE;
  const [c1, c2] = TILE_COLORS[ch] || TILE_COLORS["."];
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, c1); grad.addColorStop(1, c2);
  ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
  // deterministic speckle so stone and ash have grain
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (let i = 0; i < 5; i++) {
    const sx = px + 6 + tileHash(x, y, i) * (TILE - 12);
    const sy = py + 6 + tileHash(y, x, i + 9) * (TILE - 12);
    ctx.fillRect(sx, sy, 3, 2);
  }
  ctx.strokeStyle = "rgba(10,12,20,0.45)"; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (ch === "~") {
    ctx.strokeStyle = "rgba(140,220,255,0.75)"; ctx.lineWidth = 2.5;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      const wy = py + 16 + r * 16 + Math.sin(t / 500 + x + r) * 2;
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 22, wy - 6, px + 32, wy);
      ctx.quadraticCurveTo(px + 42, wy + 6, px + TILE - 8, wy);
      ctx.stroke();
    }
  } else if (ch === "^") {
    ctx.strokeStyle = "rgba(255,226,160,0.9)"; ctx.lineWidth = 4; ctx.lineJoin = "round";
    for (let r = 0; r < 2; r++) {
      ctx.beginPath();
      ctx.moveTo(px + 16, py + 40 - r * 14); ctx.lineTo(cx, py + 26 - r * 14); ctx.lineTo(px + TILE - 16, py + 40 - r * 14);
      ctx.stroke();
    }
    text(ctx, "HIGH +1 RNG", cx, py + TILE - 9, 10, "#ffe2a0", "center", true);
  } else if (ch === "#") {
    ctx.fillStyle = "#8d84a8";
    ctx.fillRect(px + 10, py + 14, 10, 36); ctx.fillRect(px + TILE - 20, py + 10, 10, 40);
    ctx.fillRect(px + 8, py + 8, TILE - 16, 8);
    ctx.fillStyle = "rgba(20,22,34,0.5)";
    ctx.fillRect(px + 13, py + 22, 4, 20); ctx.fillRect(px + TILE - 17, py + 18, 4, 24);
    text(ctx, "COVER -25%", cx, py + TILE - 9, 10, "#cfc4ee", "center", true);
  } else if (ch === "*") {
    for (let i = 0; i < 4; i++) {
      const fx = px + 14 + tileHash(x, y, i + 20) * (TILE - 28);
      const fh = 12 + Math.sin(t / 160 + i * 2 + x) * 4;
      ctx.fillStyle = i % 2 ? "#ff9f43" : "#ff6b35";
      ctx.beginPath();
      ctx.moveTo(fx - 5, py + TILE - 10); ctx.quadraticCurveTo(fx, py + TILE - 10 - fh * 1.6, fx + 5, py + TILE - 10);
      ctx.fill();
    }
    text(ctx, "EMBER 3", cx, py + 11, 10, "#ffb37a", "center", true);
  } else if (ch === "=") {
    ctx.strokeStyle = "rgba(40,26,12,0.8)"; ctx.lineWidth = 3;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(px + i * 16, py + 4); ctx.lineTo(px + i * 16, py + TILE - 4); ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,220,160,0.25)"; ctx.fillRect(px, py + 4, TILE, 5); ctx.fillRect(px, py + TILE - 9, TILE, 5);
  } else if (ch === "X") {
    ctx.fillStyle = "#3d4358";
    ctx.beginPath();
    ctx.moveTo(px + 8, py + TILE - 8); ctx.lineTo(px + 22, py + 18); ctx.lineTo(px + 38, py + TILE - 20);
    ctx.lineTo(px + 48, py + 26); ctx.lineTo(px + TILE - 8, py + TILE - 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 2; ctx.stroke();
  }
}

function drawMemory(ctx, state, x, y, t) {
  const m = state.ledger.memoryAt(x, y);
  if (!m) return;
  const { px, py } = tileCenter(x, y);
  const pulse = 0.65 + Math.sin(t / 300) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.strokeStyle = m.kind === "fall" ? "#ffd166" : "#e3b341";
  ctx.lineWidth = m.kind === "fall" ? 3.5 : 2.5;
  ctx.beginPath();
  ctx.moveTo(px, py - 24); ctx.lineTo(px + 24, py); ctx.lineTo(px, py + 24); ctx.lineTo(px - 24, py);
  ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd166"; ctx.fill();
  ctx.restore();
  outlinedText(ctx, m.kind === "fall" ? "✦ FALL" : "✦ REMEMBERED", px, py + 27, 10, "#ffd166");
}

function drawOverlays(ctx, state) {
  const fill = (tiles, color, border) => {
    for (const t of tiles) {
      ctx.fillStyle = color;
      ctx.fillRect(OX + t.x * TILE + 2, OY + t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = border; ctx.lineWidth = 2;
      ctx.strokeRect(OX + t.x * TILE + 3, OY + t.y * TILE + 3, TILE - 6, TILE - 6);
    }
  };
  if (state.mode === "move" && state.reach) fill([...state.reach.values()], "rgba(64,156,255,0.34)", "rgba(120,200,255,0.9)");
  if (state.showStrike && state.strike) {
    // strike range as a red border over the blue move tiles: both readable
    ctx.strokeStyle = "rgba(255,84,112,0.95)"; ctx.lineWidth = 2.5;
    for (const t of state.strike) {
      ctx.strokeRect(OX + t.x * TILE + 7, OY + t.y * TILE + 7, TILE - 14, TILE - 14);
    }
  }
  if (state.mode === "attack" && state.strike) fill(state.strike, "rgba(255,60,80,0.30)", "rgba(255,110,130,0.95)");
  if ((state.mode === "ability" || state.mode === "echo") && state.aimTiles) {
    fill(state.aimTiles, "rgba(180,110,255,0.32)", "rgba(210,160,255,0.95)");
  }
  if (state.hoverPath) {
    ctx.fillStyle = "#fff3c4";
    for (const p of state.hoverPath) {
      const { px, py } = tileCenter(p.x, p.y);
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (state.previewTarget) {
    const { px, py } = tileCenter(state.previewTarget.x, state.previewTarget.y);
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, py, 27, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - 34, py); ctx.lineTo(px - 20, py); ctx.moveTo(px + 20, py); ctx.lineTo(px + 34, py);
    ctx.moveTo(px, py - 34); ctx.lineTo(px, py - 20); ctx.moveTo(px, py + 20); ctx.lineTo(px, py + 34);
    ctx.stroke();
  }
  // keyboard cursor corner brackets
  const cx = OX + state.cursor.x * TILE, cy = OY + state.cursor.y * TILE;
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
  for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * TILE + dx * 14, cy + sy * TILE);
    ctx.lineTo(cx + sx * TILE, cy + sy * TILE);
    ctx.lineTo(cx + sx * TILE, cy + sy * TILE + dy * 14);
    ctx.stroke();
  }
}

// Distinct silhouettes per class, drawn as bold shapes with dark outline.
function drawGlyph(ctx, u, px, py, s = 1, ghost = false) {
  ctx.save();
  ctx.translate(px, py); ctx.scale(s, s);
  if (ghost) ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(12,14,22,0.9)"; ctx.lineJoin = "round";
  const body = u.color, acc = u.accent || "#ffffff";
  const shape = (fill, fn) => { ctx.beginPath(); fn(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
  // cloak / body base shared by the humanoid classes
  const cloak = () => shape(body, () => {
    ctx.moveTo(-13, 20); ctx.quadraticCurveTo(-15, -6, -7, -14);
    ctx.lineTo(7, -14); ctx.quadraticCurveTo(15, -6, 13, 20); ctx.closePath();
  });
  const head = (skin = "#f2c9a0") => shape(skin, () => ctx.arc(0, -19, 8, 0, Math.PI * 2));
  switch (u.glyph) {
    case "shield":
      cloak(); head();
      shape(acc, () => { ctx.moveTo(-16, -12); ctx.lineTo(-2, -16); ctx.lineTo(-2, 8); ctx.quadraticCurveTo(-9, 18, -16, 8); ctx.closePath(); });
      ctx.strokeStyle = "#dfe9f5"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(10, 14); ctx.lineTo(20, -16); ctx.stroke();
      break;
    case "bow":
      cloak(); head();
      ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(12, -2, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = "#f5f0dc"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(17, -18); ctx.lineTo(17, 14); ctx.stroke();
      ctx.strokeStyle = "#ffe9a8"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(20, -2); ctx.stroke();
      break;
    case "flame":
      cloak(); head();
      shape("#ffb347", () => { ctx.moveTo(14, 8); ctx.quadraticCurveTo(4, -8, 14, -24); ctx.quadraticCurveTo(24, -8, 20, 8); ctx.closePath(); });
      shape("#ff6b35", () => { ctx.moveTo(15, 6); ctx.quadraticCurveTo(10, -4, 15, -14); ctx.quadraticCurveTo(20, -4, 18, 6); ctx.closePath(); });
      break;
    case "wave":
      cloak(); head();
      ctx.strokeStyle = acc; ctx.lineWidth = 5; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(13, -4, 11, Math.PI * 0.9, Math.PI * 2.15); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(13, -15); ctx.quadraticCurveTo(24, -20, 22, -8); ctx.stroke();
      break;
    case "dagger":
      cloak(); head("#e8b48c");
      shape(acc, () => { ctx.moveTo(-9, -26); ctx.lineTo(9, -26); ctx.lineTo(6, -14); ctx.lineTo(-6, -14); ctx.closePath(); });
      ctx.strokeStyle = "#e8ecff"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(12, 12); ctx.lineTo(22, -8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-12, 12); ctx.lineTo(-20, -4); ctx.stroke();
      break;
    case "hammer":
      shape(body, () => { ctx.moveTo(-17, 20); ctx.lineTo(-15, -16); ctx.lineTo(15, -16); ctx.lineTo(17, 20); ctx.closePath(); });
      shape("#9a8b74", () => ctx.arc(0, -20, 9, 0, Math.PI * 2));
      ctx.strokeStyle = "#6e5232"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(12, 16); ctx.lineTo(20, -12); ctx.stroke();
      shape("#c9ced6", () => ctx.rect(10, -24, 22, 13));
      break;
    case "hound":
      shape(body, () => { ctx.ellipse(-2, 8, 19, 11, 0, 0, Math.PI * 2); });
      shape(body, () => { ctx.moveTo(12, 0); ctx.lineTo(28, 6); ctx.lineTo(13, 13); ctx.closePath(); });
      shape("#7a1f2b", () => { ctx.moveTo(6, -4); ctx.lineTo(2, -16); ctx.lineTo(13, -8); ctx.closePath(); });
      ctx.fillStyle = "#ffe66d"; ctx.beginPath(); ctx.arc(16, 4, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = body; ctx.lineWidth = 5;
      for (const lx of [-14, -4, 8]) { ctx.beginPath(); ctx.moveTo(lx, 16); ctx.lineTo(lx - 2, 24); ctx.stroke(); }
      break;
    case "brute":
      shape(body, () => { ctx.moveTo(-19, 20); ctx.quadraticCurveTo(-22, -18, -8, -20); ctx.lineTo(8, -20); ctx.quadraticCurveTo(22, -18, 19, 20); ctx.closePath(); });
      shape("#d9a08c", () => ctx.arc(0, -24, 9, 0, Math.PI * 2));
      shape("#e8e0cc", () => { ctx.moveTo(-9, -30); ctx.quadraticCurveTo(-22, -34, -20, -20); ctx.quadraticCurveTo(-13, -24, -8, -24); ctx.closePath(); });
      shape("#e8e0cc", () => { ctx.moveTo(9, -30); ctx.quadraticCurveTo(22, -34, 20, -20); ctx.quadraticCurveTo(13, -24, 8, -24); ctx.closePath(); });
      break;
    case "needle":
      cloak(); head("#e8c39a");
      ctx.strokeStyle = "#f5f0dc"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-14, 18); ctx.lineTo(24, -22); ctx.stroke();
      shape(acc, () => { ctx.moveTo(-10, -26); ctx.lineTo(10, -26); ctx.lineTo(0, -34); ctx.closePath(); });
      break;
    case "hex":
      cloak(); head("#d9c2e8");
      shape("#f2ead8", () => ctx.rect(4, -6, 18, 22));
      ctx.strokeStyle = "#9b5de5"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(18, 0); ctx.moveTo(8, 6); ctx.lineTo(18, 6); ctx.stroke();
      shape("#c792ea", () => { ctx.moveTo(-8, -24); ctx.lineTo(8, -24); ctx.lineTo(0, -38); ctx.closePath(); });
      break;
    case "wraith":
      ctx.globalAlpha *= 0.88;
      shape(body, () => {
        ctx.moveTo(-14, 18); ctx.quadraticCurveTo(-16, -20, 0, -24);
        ctx.quadraticCurveTo(16, -20, 14, 18);
        ctx.lineTo(7, 10); ctx.lineTo(0, 19); ctx.lineTo(-7, 10); ctx.closePath();
      });
      ctx.fillStyle = "#0d2b33";
      ctx.beginPath(); ctx.arc(-5, -12, 3, 0, Math.PI * 2); ctx.arc(5, -12, 3, 0, Math.PI * 2); ctx.fill();
      break;
    case "imp":
      shape(body, () => ctx.arc(0, 4, 13, 0, Math.PI * 2));
      shape("#ffcf99", () => ctx.arc(0, -12, 9, 0, Math.PI * 2));
      shape("#b3541e", () => { ctx.moveTo(-8, -18); ctx.lineTo(-15, -28); ctx.lineTo(-3, -21); ctx.closePath(); });
      shape("#b3541e", () => { ctx.moveTo(8, -18); ctx.lineTo(15, -28); ctx.lineTo(3, -21); ctx.closePath(); });
      shape("rgba(255,180,120,0.85)", () => { ctx.moveTo(-12, 0); ctx.quadraticCurveTo(-28, -12, -24, 6); ctx.quadraticCurveTo(-17, 4, -12, 8); ctx.closePath(); });
      shape("rgba(255,180,120,0.85)", () => { ctx.moveTo(12, 0); ctx.quadraticCurveTo(28, -12, 24, 6); ctx.quadraticCurveTo(17, 4, 12, 8); ctx.closePath(); });
      break;
    case "lance":
      cloak(); head("#e0aa84");
      ctx.strokeStyle = "#c9ced6"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-16, 20); ctx.lineTo(24, -26); ctx.stroke();
      shape("#e8e0cc", () => { ctx.moveTo(24, -26); ctx.lineTo(16, -24); ctx.lineTo(22, -16); ctx.closePath(); });
      shape(acc, () => { ctx.moveTo(-8, -27); ctx.lineTo(8, -27); ctx.lineTo(8, -20); ctx.lineTo(-8, -20); ctx.closePath(); });
      break;
    case "bell":
      cloak(); head("#f2d5a0");
      shape("#f4d35e", () => { ctx.moveTo(6, -18); ctx.quadraticCurveTo(20, -18, 20, 2); ctx.lineTo(24, 8); ctx.lineTo(2, 8); ctx.quadraticCurveTo(6, 2, 6, -18); ctx.closePath(); });
      ctx.fillStyle = "#8a6d1f"; ctx.beginPath(); ctx.arc(13, 12, 3.5, 0, Math.PI * 2); ctx.fill();
      break;
    case "crown":
      shape(body, () => { ctx.moveTo(-18, 22); ctx.quadraticCurveTo(-20, -14, -9, -18); ctx.lineTo(9, -18); ctx.quadraticCurveTo(20, -14, 18, 22); ctx.closePath(); });
      shape("#e8c39a", () => ctx.arc(0, -23, 9, 0, Math.PI * 2));
      shape("#ffd166", () => {
        ctx.moveTo(-12, -30); ctx.lineTo(-12, -42); ctx.lineTo(-5, -34); ctx.lineTo(0, -44);
        ctx.lineTo(5, -34); ctx.lineTo(12, -42); ctx.lineTo(12, -30); ctx.closePath();
      });
      ctx.strokeStyle = "#2b2f3f"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(24, -18); ctx.stroke();
      break;
    default:
      cloak(); head();
  }
  ctx.restore();
}

function drawUnit(ctx, state, u, t) {
  if (!u.alive) return;
  const bob = Math.sin(t / 420 + u.x * 1.7 + u.y) * 2;
  const px = u.px, py = u.py + bob;
  const active = u.id === state.activeId && state.phase === "play";
  // ground shadow + team ring
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath(); ctx.ellipse(px, u.py + 24, 21, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === "warden" ? TEAL : RED;
  ctx.lineWidth = active ? 4 : 2.5;
  ctx.beginPath(); ctx.ellipse(px, u.py + 23, 23, 8, 0, 0, Math.PI * 2); ctx.stroke();
  if (active) {
    const r = 30 + Math.sin(t / 200) * 3;
    ctx.strokeStyle = "rgba(255,209,102,0.95)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, py - 4, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.moveTo(px - 8, py - 52 + Math.sin(t / 200) * 3);
    ctx.lineTo(px + 8, py - 52 + Math.sin(t / 200) * 3);
    ctx.lineTo(px, py - 40 + Math.sin(t / 200) * 3);
    ctx.closePath(); ctx.fill();
  }
  if (u.actedThisRound && !active) ctx.globalAlpha = 0.62;
  drawGlyph(ctx, u, px, py, u.cls === "The Redactor" || u.cls === "Husk Brute" ? 1.12 : 1);
  ctx.globalAlpha = 1;
  // name + hp bar
  outlinedText(ctx, u.name, px, py - 38, 13, u.side === "warden" ? "#d9fbf5" : "#ffd9de");
  const w = 46, frac = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = "rgba(10,12,20,0.85)"; ctx.fillRect(px - w / 2 - 1, py + 28, w + 2, 9);
  ctx.fillStyle = frac > 0.5 ? "#69d97a" : frac > 0.25 ? "#f2c14e" : "#ff5470";
  ctx.fillRect(px - w / 2, py + 29, w * frac, 7);
  outlinedText(ctx, `${u.hp}`, px + w / 2 + 11, py + 32, 12, "#ffffff");
  // status badges
  const badges = [];
  if (u.status.burn > 0) badges.push(["BURN", "#ff9f43"]);
  if (u.status.marked) badges.push(["MARK", "#c792ea"]);
  if (u.status.stunned) badges.push(["STUN", "#ffe66d"]);
  if (u.shield > 0) badges.push([`SHIELD ${u.shield}`, "#8ecbff"]);
  if (state.ledger.grudges.has(u.id)) badges.push(["GRUDGE", "#ff3860"]);
  badges.forEach(([label, color], i) => {
    const bw = label.length * 7 + 8;
    const bx = px - bw / 2, by = py - 58 - i * 15;
    roundRect(ctx, bx, by - 7, bw, 14, 6);
    ctx.fillStyle = "rgba(12,14,22,0.88)"; ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.stroke();
    text(ctx, label, px, by, 10, color, "center", true);
  });
}

function drawEchoes(ctx, state, t) {
  for (const echo of state.ledger.echoes) {
    if (unitAt(state, echo.x, echo.y)) continue;
    const { px, py } = tileCenter(echo.x, echo.y);
    const ghostUnit = { glyph: "wraith", color: echo.spent ? "#5a6478" : "#ffd166", accent: "#fff3c4" };
    drawGlyph(ctx, ghostUnit, px, py + Math.sin(t / 500) * 3, 0.95, true);
    outlinedText(ctx, echo.spent ? `${echo.name} · spent` : `${echo.name} · ECHO`, px, py - 34, 11,
      echo.spent ? "#9aa3b8" : "#ffd166");
  }
}

function drawInitiative(ctx, state) {
  panel(ctx, 392, 8, 592, 68);
  text(ctx, "TURN ORDER", 404, 22, 12, GOLD, "left", true);
  text(ctx, `Round ${state.round}`, 972, 22, 13, PARCH, "right", true);
  const order = state.queue.map(id => state.units.find(u => u.id === id)).filter(u => u && u.alive);
  order.slice(0, 15).forEach((u, i) => {
    const cx = 422 + i * 36, cy = 50;
    const active = u.id === state.activeId;
    ctx.beginPath(); ctx.arc(cx, cy, active ? 18 : 15, 0, Math.PI * 2);
    ctx.fillStyle = u.actedThisRound && !active ? "#2a2f42" : "#232840"; ctx.fill();
    ctx.strokeStyle = active ? "#ffd166" : u.side === "warden" ? TEAL : RED;
    ctx.lineWidth = active ? 3.5 : 2; ctx.stroke();
    drawGlyph(ctx, u, cx, cy + 6, 0.42);
    if (active) outlinedText(ctx, "▼", cx, cy - 24, 13, "#ffd166");
  });
}

function drawSidePanel(ctx, state) {
  const x = 800, w = 464;
  const u = state.units.find(v => v.id === state.activeId);
  const wardens = state.units.filter(v => v.alive && v.side === "warden").length;
  const foes = state.units.filter(v => v.alive && v.side === "foe").length;
  panel(ctx, x, 84, w, 118);
  text(ctx, state.mapName, x + 14, 102, 17, "#ffd166", "left", true);
  text(ctx, `Wardens ${wardens}/6   ·   Inkbound left ${foes}`, x + 14, 124, 15, PARCH);
  wrapText(ctx, state.objective, x + 14, 146, w - 28, 14, "#cbbd97", 2);
  if (u) {
    const turnLabel = u.side === "warden" ? "YOUR TURN" : "INKBOUND TURN";
    text(ctx, `${turnLabel}: ${u.name} the ${u.cls}`, x + 14, 186, 16,
      u.side === "warden" ? TEAL : RED, "left", true);
  }

  // Active / hovered unit card
  const card = state.hoverUnit || u;
  panel(ctx, x, 210, w, 150);
  if (card) {
    drawGlyph(ctx, card, x + 44, 262, 1.15);
    text(ctx, `${card.name} — ${card.cls}`, x + 84, 232, 19, "#ffffff", "left", true);
    const frac = clamp(card.hp / card.maxHp, 0, 1);
    ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(x + 84, 246, 220, 14);
    ctx.fillStyle = frac > 0.5 ? "#69d97a" : frac > 0.25 ? "#f2c14e" : "#ff5470";
    ctx.fillRect(x + 84, 246, 220 * frac, 14);
    text(ctx, `HP ${card.hp}/${card.maxHp}${card.shield ? `  +${card.shield} shield` : ""}`, x + 314, 253, 14, PARCH);
    text(ctx, `ATK ${card.atk}   DEF ${card.def}   MOVE ${card.move}   RANGE ${card.range[0]}–${card.range[1]}   SPD ${card.speed}`,
      x + 84, 276, 15, PARCH, "left", true);
    const terr = TERRAIN[terrainChar(state, card.x, card.y)];
    text(ctx, `Standing on: ${terr.name}`, x + 84, 298, 14, "#cbbd97");
    if (card.ability) {
      text(ctx, `★ ${card.ability.name}${card.cd ? ` (cooldown ${card.cd})` : ""}`, x + 16, 326, 15, GOLD, "left", true);
      wrapText(ctx, card.ability.desc, x + 16, 346, w - 32, 13, "#cbbd97", 1);
    }
  }

  // Forecast or ledger
  panel(ctx, x, 368, w, 292);
  if (state.forecast && state.previewTarget) {
    const f = state.forecast, a = u, d = state.previewTarget;
    text(ctx, "DAMAGE PREVIEW", x + 14, 388, 14, GOLD, "left", true);
    text(ctx, `${a.name}  →  ${d.cls.startsWith("The ") ? d.name : d.name + " the " + d.cls}`, x + 14, 412, 18, "#ffffff", "left", true);
    text(ctx, `Hit ${f.hit}%`, x + 14, 442, 22, f.hit >= 70 ? "#69d97a" : "#f2c14e", "left", true);
    text(ctx, `Damage ${f.dmg}${f.lethal ? "  — LETHAL" : ""}`, x + 150, 442, 22, f.lethal ? RED : "#ffffff", "left", true);
    text(ctx, `Crit ${f.critChance}% for ${f.critDmg}`, x + 14, 472, 15, PARCH);
    text(ctx, f.canCounter ? `Counter: ${f.counterDmg} damage back` : "No counter — out of their range",
      x + 14, 496, 15, f.canCounter ? "#ffb37a" : "#9fe8c1");
    text(ctx, "Why:", x + 14, 524, 14, GOLD, "left", true);
    wrapText(ctx, f.reasons.length ? f.reasons.join(" · ") : "clean shot, no modifiers",
      x + 14, 546, w - 28, 14, "#cbbd97", 3);
    const recent = state.ledger.entries.slice(-2);
    if (recent.length) {
      text(ctx, "✦ From the ledger:", x + 14, 582, 13, GOLD, "left", true);
      recent.forEach((e, i) => wrapText(ctx, `R${e.round} — ${e.text}`, x + 14, 602 + i * 22, w - 28, 12.5, "#a99c7c", 1));
    }
    text(ctx, "Click the foe again to strike. Esc to cancel.", x + 14, 646, 14, TEAL, "left", true);
  } else {
    text(ctx, "✦ THE LEDGER REMEMBERS", x + 14, 388, 16, GOLD, "left", true);
    text(ctx, "Wounds write tiles · falls leave Echoes · killers earn Grudges",
      x + 14, 410, 13, "#cbbd97");
    const entries = state.ledger.entries.slice(-7);
    if (!entries.length) {
      wrapText(ctx, "No entries yet. The first wound will be inscribed on its tile, and it will matter.",
        x + 14, 438, w - 28, 14, "#cbbd97", 3);
    }
    entries.forEach((e, i) => {
      wrapText(ctx, `R${e.round} — ${e.text}`, x + 14, 436 + i * 30, w - 28, 13.5,
        i === entries.length - 1 ? "#ffe9a8" : "#cbbd97", 2);
    });
    if (state.ledger.memorial.length) {
      text(ctx, `Memorial: ${state.ledger.memorial.join(", ")} — carried in the book.`,
        x + 14, 640, 13, "#ffd166");
    }
  }
}

function wrapText(ctx, str, x, y, maxW, size, color, maxLines) {
  ctx.font = `${size}px Georgia, serif`;
  const words = String(str).split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, x, y + lines * (size + 5), size, color);
      lines++; line = word;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line && lines < maxLines) text(ctx, line, x, y + lines * (size + 5), size, color);
}

function drawBottom(ctx, state) {
  for (const b of actionButtons(state)) {
    const selected = state.mode === b.id;
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fillStyle = selected ? "#8a6d1f" : b.enabled ? "#2b3350" : "#1c2030";
    ctx.fill();
    ctx.strokeStyle = selected ? "#ffd166" : b.enabled ? GOLD : "#3a4058";
    ctx.lineWidth = selected ? 3 : 1.5; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + 18, b.label.length > 13 ? 13 : 16,
      b.enabled ? "#ffffff" : "#6b7288", "center", true);
    text(ctx, b.sub, b.x + b.w / 2, b.y + 38, 12, b.enabled ? "#cbbd97" : "#565e75", "center");
  }
  // last two log lines
  state.log.slice(-2).forEach((line, i) => {
    text(ctx, line, 16, 748 + i * 24, 15, i === 1 ? "#ffe9a8" : "#a99c7c");
  });
  text(ctx, state.modeHint || "", 1264, 748, 15, TEAL, "right", true);
  text(ctx, "Ashledger Tactics · 6 wardens · 9 foe types · 3 maps · 12 abilities",
    1264, 774, 13, "#8d8271", "right");
}

function drawBanner(ctx, state, t) {
  if (state.phase !== "play") {
    ctx.fillStyle = "rgba(8,10,18,0.72)";
    ctx.fillRect(0, 0, 1280, 800);
    panel(ctx, 290, 210, 700, 340, "rgba(24,28,44,0.97)");
    const titles = {
      mapclear: ["MAP CLEARED", "The ledger turns a page. The fallen are carried in the book."],
      victory: ["THE LEDGER IS WHOLE", "The Redactor is unmade. Every name is remembered."],
      defeat: ["THE INK PREVAILS", "The wardens fall — but the ledger remembers them all."],
    };
    const [title, sub] = titles[state.phase] || titles.victory;
    text(ctx, title, 640, 280, 44, "#ffd166", "center", true);
    text(ctx, sub, 640, 330, 18, PARCH, "center");
    const entries = state.ledger.entries.slice(-4);
    entries.forEach((e, i) => text(ctx, `R${e.round} — ${e.text}`, 640, 378 + i * 26, 15, "#cbbd97", "center"));
    if (state.ledger.memorial.length) {
      text(ctx, `Memorial: ${state.ledger.memorial.join(", ")}`, 640, 492, 16, "#ffd166", "center", true);
    }
    text(ctx, state.phase === "mapclear" ? "Click or press Enter for the next map" : "Click or press Enter to play again",
      640, 528, 17, TEAL, "center", true);
    return;
  }
  if (state.banner && t < state.banner.until) {
    const a = clamp((state.banner.until - t) / 500, 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    panel(ctx, 190, 330, 404, 64, "rgba(16,19,30,0.92)");
    text(ctx, state.banner.text, 392, 362, 26, "#ffd166", "center", true);
    ctx.restore();
  }
}

export function render(ctx, state, t) {
  const bg = ctx.createLinearGradient(0, 0, 0, 800);
  bg.addColorStop(0, "#1b2033"); bg.addColorStop(1, "#10131c");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1280, 800);
  // header
  text(ctx, "ASHLEDGER TACTICS", 16, 26, 27, "#ffd166", "left", true);
  text(ctx, "The ledger that remembers every fall", 16, 54, 15, "#cbbd97");
  drawInitiative(ctx, state);
  // board frame
  ctx.fillStyle = "#0d1019";
  ctx.fillRect(OX - 6, OY - 6, GRID_W * TILE + 12, GRID_H * TILE + 12);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
  ctx.strokeRect(OX - 6, OY - 6, GRID_W * TILE + 12, GRID_H * TILE + 12);
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) drawTile(ctx, state, x, y, t);
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) drawMemory(ctx, state, x, y, t);
  drawOverlays(ctx, state);
  drawEchoes(ctx, state, t);
  const sorted = [...state.units].sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(ctx, state, u, t);
  // projectiles
  for (const p of state.projectiles) {
    ctx.strokeStyle = p.color; ctx.lineWidth = 3.5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(p.x - p.vx * 3, p.y - p.vy * 3); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of state.particles) {
    ctx.save(); ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const f of state.floats) {
    ctx.save(); ctx.globalAlpha = clamp(f.life, 0, 1);
    outlinedText(ctx, f.text, f.x, f.y, f.size, f.color);
    ctx.restore();
  }
  drawSidePanel(ctx, state);
  drawBottom(ctx, state);
  drawBanner(ctx, state, t);
}
