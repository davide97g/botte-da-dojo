// Disegno del mondo e dell'HUD sulla tela logica 480x360.
import { FLOOR, H, W } from "./config";
import { type Fighter, type Item, type Proj, type World, poseOf } from "./game";
import { pads } from "./input";
import { disc, drawInflatable, drawPuppet, oval } from "./puppet";
import { SEQ_LABEL } from "./roster";
import { drawSnow, drawStage } from "./stage";

const OUT = "#120e1a";
export const FONT = "'Press Start 2P', monospace";

export function txt(g: CanvasRenderingContext2D, s: string, x: number, y: number, col: string, size = 8, align: CanvasTextAlign = "left", outline = OUT) {
  g.font = `${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = "top";
  const o = size >= 16 ? 2 : 1;
  g.fillStyle = outline;
  for (const [dx, dy] of [
    [-o, 0],
    [o, 0],
    [0, -o],
    [0, o],
    [o, o],
    [-o, o],
    [o, -o],
    [-o, -o],
  ])
    g.fillText(s, Math.round(x + dx), Math.round(y + dy));
  if (size >= 16) g.fillText(s, Math.round(x), Math.round(y + 3));
  g.fillStyle = col;
  g.fillText(s, Math.round(x), Math.round(y));
}

function shadow(g: CanvasRenderingContext2D, x: number, z: number, w: number, y: number) {
  const k = Math.max(0.3, 1 - y / 120);
  g.fillStyle = "rgba(10,8,30,0.35)";
  oval(g, x, FLOOR + z + 1, w * k, Math.max(1.5, 3 * k));
}

export function drawItem(g: CanvasRenderingContext2D, kind: string, x: number, y: number, t: number) {
  x = Math.round(x);
  y = Math.round(y);
  if (kind === "panettone") {
    g.fillStyle = OUT;
    g.fillRect(x - 6, y - 10, 12, 11);
    oval(g, x, y - 9, 7, 4);
    g.fillStyle = "#c0392b";
    g.fillRect(x - 5, y - 6, 10, 6);
    g.fillStyle = "#f4f1ea";
    for (let i = 0; i < 10; i += 3) g.fillRect(x - 5 + i, y - 6, 1, 6);
    g.fillStyle = "#c98a3a";
    oval(g, x, y - 8, 6, 3);
    g.fillStyle = "#e8b060";
    g.fillRect(x - 3, y - 10, 4, 1);
    g.fillStyle = "#5a2a18";
    g.fillRect(x + 1, y - 9, 1, 1);
    g.fillRect(x - 3, y - 8, 1, 1);
  } else if (kind === "torrone") {
    g.fillStyle = OUT;
    g.fillRect(x - 8, y - 6, 16, 7);
    g.fillStyle = "#f4efe0";
    g.fillRect(x - 7, y - 5, 14, 5);
    g.fillStyle = "#b07a3a";
    g.fillRect(x - 4, y - 4, 2, 1);
    g.fillRect(x + 1, y - 2, 2, 1);
    g.fillRect(x + 4, y - 4, 1, 1);
    g.fillStyle = "#c0392b";
    g.fillRect(x - 7, y - 5, 2, 5);
    g.fillRect(x + 5, y - 5, 2, 5);
  } else if (kind === "petardo") {
    g.fillStyle = OUT;
    g.fillRect(x - 3, y - 10, 6, 11);
    g.fillStyle = "#d42f2f";
    g.fillRect(x - 2, y - 9, 4, 9);
    g.fillStyle = "#f2c94c";
    g.fillRect(x - 2, y - 6, 4, 1);
    g.fillStyle = "#5a4a3a";
    g.fillRect(x, y - 13, 1, 3);
    if (t % 6 < 3) {
      g.fillStyle = "#ffd23f";
      g.fillRect(x - 1 + (t % 3), y - 15, 2, 2);
    }
  } else if (kind === "pallina") {
    g.fillStyle = OUT;
    disc(g, x, y - 5, 5);
    g.fillStyle = "#3fa8ff";
    disc(g, x, y - 5, 4);
    g.fillStyle = "#bfe6ff";
    g.fillRect(x - 2, y - 7, 2, 2);
    g.fillStyle = "#f2c94c";
    g.fillRect(x - 1, y - 11, 3, 2);
  }
}

function drawProj(g: CanvasRenderingContext2D, p: Proj, cx: number, t: number) {
  const x = Math.round(p.x - cx);
  const y = Math.round(FLOOR + p.z - p.y);
  const dir = Math.sign(p.vx) || 1;
  switch (p.kind) {
    case "coal":
      g.fillStyle = OUT;
      g.fillRect(x - 4, y - 3, 8, 7);
      g.fillStyle = "#2a2a30";
      g.fillRect(x - 3, y - 2, 6, 5);
      g.fillStyle = t % 4 < 2 ? "#ff7a2a" : "#ffb13c";
      g.fillRect(x - 1, y - 1, 2, 1);
      g.fillRect(x + 1, y + 1, 1, 1);
      break;
    case "wave":
      for (let i = 0; i < 3; i++) {
        const h = 10 + i * 5 + Math.sin((p.age + i * 3) * 0.5) * 2;
        const ax = x - dir * i * 5;
        g.fillStyle = i === 0 ? "#ffd23f" : i === 1 ? "#ff8af0" : "#7fdcff";
        for (let k = -h; k <= h; k++) {
          const bx = ax + dir * Math.round(Math.sqrt(Math.max(0, h * h - k * k)) * 0.45);
          g.fillRect(bx, y + k, 3, 1);
        }
      }
      break;
    case "sheep": {
      const leg = Math.floor(p.age / 4) % 2;
      g.fillStyle = OUT;
      g.fillRect(x - 6, y - 4, 2, 5);
      g.fillRect(x + 3, y - 4, 2, 5);
      g.fillStyle = "#2a2a30";
      g.fillRect(x - 6 + leg, y - 4, 1, 4);
      g.fillRect(x + 3 - leg, y - 4, 1, 4);
      g.fillStyle = OUT;
      oval(g, x, y - 9, 9, 6);
      g.fillStyle = "#f4f1ea";
      oval(g, x, y - 9, 8, 5);
      g.fillStyle = "#dcd8cf";
      g.fillRect(x - 5, y - 8, 2, 1);
      g.fillRect(x + 1, y - 11, 2, 1);
      g.fillStyle = OUT;
      g.fillRect(x + dir * 8 - 3, y - 13, 6, 6);
      g.fillStyle = "#2a2a30";
      g.fillRect(x + dir * 8 - 2, y - 12, 4, 4);
      g.fillStyle = "#ffffff";
      g.fillRect(x + dir * 9, y - 11, 1, 1);
      break;
    }
    case "pasta":
      g.fillStyle = OUT;
      disc(g, x, y, 4);
      g.fillStyle = "#f2d488";
      disc(g, x, y, 3);
      g.fillStyle = "#c99a4a";
      g.fillRect(x - 1, y - 1, 2, 2);
      break;
    case "panettone":
      drawItem(g, "panettone", x, y + 5, t);
      break;
    case "snowball":
      g.fillStyle = OUT;
      disc(g, x, y, 4);
      g.fillStyle = "#f4f7ff";
      disc(g, x, y, 3);
      break;
    case "item":
      drawItem(g, p.item!, x, y + 5, t);
      break;
    case "air":
      g.fillStyle = "rgba(230,240,255,0.7)";
      for (let i = 0; i < 4; i++) {
        const a = p.age * 0.4 + i * 1.6;
        g.fillRect(x + Math.round(Math.cos(a) * 10), y + Math.round(Math.sin(a) * 8), 6, 1);
        g.fillRect(x + Math.round(Math.cos(a + 3) * 6), y + Math.round(Math.sin(a + 3) * 5), 4, 1);
      }
      break;
    case "sugar":
      g.fillStyle = "rgba(255,255,255,0.5)";
      for (let i = 0; i < 6; i++) {
        const ox = Math.sin(p.age * 0.05 + i) * p.r * 0.7;
        oval(g, x + ox, y - 14 - (i % 3) * 8, 10, 6);
      }
      break;
    case "firework":
    case "rocket":
      g.fillStyle = "#ffffff";
      g.fillRect(x - 1, y - 1, 3, 3);
      break;
  }
}

function drawFighter(g: CanvasRenderingContext2D, w: World, f: Fighter) {
  let x = f.x - w.camX;
  const y = FLOOR + f.z - f.y;
  if (w.freeze > 0 && f.flash > 4) x += w.frame % 2 ? 1 : -1;
  if (f.state === "dead" && f.pad < 0 && f.deadT > 20 && f.deadT % 4 < 2) return;
  if (f.invul > 0 && f.state === "getup" && w.frame % 4 < 2) return;
  if (f.boss) {
    drawInflatable(g, x, y, f.face, f.scale, w.frame, f.puff, f.squash, f.flash > 0 && f.flash % 2 === 1, f.state === "dead");
    return;
  }
  const flash = (f.flash > 0 && f.flash % 3 !== 0) || f.state === "frozen";
  const r = drawPuppet(g, f.def.look, poseOf(f), x, y, f.face, f.scale, flash);
  if (f.hold) drawItem(g, f.hold.kind, r.hand[0], r.head[1] - 6 * f.scale, w.frame);
  if (f.state === "dizzy") {
    for (let i = 0; i < 3; i++) {
      const a = w.frame * 0.15 + (i * Math.PI * 2) / 3;
      g.fillStyle = "#ffd23f";
      g.fillRect(Math.round(r.head[0] + Math.cos(a) * 8), Math.round(r.head[1] - 10 + Math.sin(a) * 3), 2, 2);
    }
  }
  // indicatore giocatore
  if (f.pad >= 0 && f.state !== "dead") {
    const col = f.pad === 0 ? "#ffd23f" : "#7fdcff";
    const ty = Math.round(r.head[1] - 22 * f.scale);
    g.fillStyle = OUT;
    g.fillRect(Math.round(x) - 3, ty - 1, 7, 4);
    g.fillStyle = col;
    g.fillRect(Math.round(x) - 2, ty, 5, 1);
    g.fillRect(Math.round(x) - 1, ty + 1, 3, 1);
    g.fillRect(Math.round(x), ty + 2, 1, 1);
  }
  // barra vita dei nemici colpiti di recente
  if (f.pad < 0 && w.mode === "sagra" && w.frame - f.lastHurt < 150 && f.hp > 0) {
    const bw = 22;
    const bx = Math.round(x - bw / 2);
    const by = Math.round(y - 52 * f.scale);
    g.fillStyle = OUT;
    g.fillRect(bx - 1, by - 1, bw + 2, 4);
    g.fillStyle = "#5a1a1a";
    g.fillRect(bx, by, bw, 2);
    g.fillStyle = "#ff5d5d";
    g.fillRect(bx, by, Math.round((bw * f.hp) / f.maxHp), 2);
  }
}

export function drawWorld(g: CanvasRenderingContext2D, w: World) {
  const sh = w.shake > 0.5 ? w.shake : 0;
  g.save();
  g.translate(Math.round((Math.random() * 2 - 1) * sh), Math.round((Math.random() * 2 - 1) * sh));
  drawStage(g, w.camX, w.frame);
  const cx = w.camX;
  for (const f of w.fighters) shadow(g, f.x - cx, f.z, f.boss ? 26 * f.scale * f.puff : 9 * f.scale, f.y);
  for (const it of w.items) if (!it.holder) shadow(g, it.x - cx, it.z, 6, it.y);
  for (const p of w.projs) if (!p.delay && p.kind !== "sour" && p.kind !== "slam" && p.kind !== "sugar" && p.kind !== "rocket") shadow(g, p.x - cx, p.z, p.kind === "sheep" ? 8 : 4, p.y);
  // tutto in ordine di profondità
  type D = { z: number; draw: () => void };
  const list: D[] = [];
  for (const f of w.fighters) list.push({ z: f.z + (f.state === "lying" || f.state === "dead" ? -0.5 : 0), draw: () => drawFighter(g, w, f) });
  for (const it of w.items) if (!it.holder) list.push({ z: it.z, draw: () => drawItem(g, it.kind, it.x - cx, FLOOR + it.z - it.y, w.frame) });
  for (const p of w.projs) if (!p.delay) list.push({ z: p.z + 0.1, draw: () => drawProj(g, p, cx, w.frame) });
  list.sort((a, b) => a.z - b.z);
  for (const d of list) d.draw();
  // particelle
  for (const p of w.parts) {
    const x = Math.round(p.x - cx);
    const y = Math.round(p.sy);
    const k = p.life / p.max;
    if (p.kind === "impact") {
      // stella d'impatto: due croci che si stringono
      const r = Math.round(p.size * (0.4 + 0.6 * k));
      g.fillStyle = p.col;
      g.fillRect(x - r, y - 1, r * 2, 2);
      g.fillRect(x - 1, y - Math.round(r * 0.8), 2, Math.round(r * 1.6));
      const d = Math.round(r * 0.5);
      for (let i = -d; i <= d; i++) {
        g.fillRect(x + i, y + i, 1, 1);
        g.fillRect(x + i, y - i, 1, 1);
      }
      disc(g, x, y, Math.max(1, r * 0.3));
    } else if (p.kind === "spark") {
      g.fillStyle = p.col;
      const len = Math.round(3 + k * 4);
      const ang = Math.atan2(p.vy, p.vx);
      for (let i = 0; i < len; i++) g.fillRect(Math.round(x - Math.cos(ang) * i), Math.round(y - Math.sin(ang) * i), 1, 1);
    } else if (p.kind === "note") {
      const note = (c: string, o: number) => {
        g.fillStyle = c;
        g.fillRect(x + 1 - o, y - 6 - o, 2 + o * 2, 8 + o * 2);
        g.fillRect(x - 2 - o, y - o, 4 + o * 2, 3 + o * 2);
        g.fillRect(x + 1 - o, y - 6 - o, 3 + o * 2, 2 + o * 2);
      };
      note(OUT, 1);
      note(p.col, 0);
    } else if (p.kind === "dust" || p.kind === "steam") {
      g.globalAlpha = k * 0.8;
      g.fillStyle = p.col;
      disc(g, x, y, p.size * (1.5 - k));
      g.globalAlpha = 1;
    } else if (p.kind === "star") {
      g.fillStyle = p.col;
      g.fillRect(x - 1, y, 3, 1);
      g.fillRect(x, y - 1, 1, 3);
    } else {
      g.fillStyle = p.col;
      g.fillRect(x, y, p.size, p.size);
    }
  }
  for (const t of w.texts) {
    const k = t.life / t.max;
    if (k < 0.3 && w.frame % 4 < 2) continue;
    // le scritte restano dentro lo schermo
    const half = (Math.max(t.text.length, t.sub?.length ?? 0) * 8) / 2 + 4;
    const tx = Math.max(half, Math.min(W - half, t.x - cx));
    txt(g, t.text, tx, t.sy, t.col, 8, "center");
    if (t.sub) txt(g, t.sub, tx, t.sy + 10, "#ffd23f", 8, "center");
  }
  drawSnow(g, cx, w.frame);
  g.restore();
  if (w.flashT > 0) {
    g.globalAlpha = Math.min(0.7, w.flashT / 10);
    g.fillStyle = w.flashCol;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
  }
}

// ---------- HUD ----------
// tasto a schermo: lettera su colore del tasto, oppure freccia in pixel (il font non ha le frecce)
const KEY_COL: Record<string, string> = { D: "#3a6ec0", A: "#c0392b", S: "#2e8b57" };
function keyChip(g: CanvasRenderingContext2D, k: string, x: number, y: number) {
  const col = KEY_COL[k] ?? "#4a4a5e";
  g.fillStyle = OUT;
  g.fillRect(x - 1, y - 1, 13, 13);
  g.fillStyle = col;
  g.fillRect(x, y, 11, 11);
  const arrows: Record<string, number> = { "→": 0, R: 0, "↓": 1, N: 1, "←": 2, L: 2, "↑": 3, U: 3 };
  const a = arrows[k];
  if (a === undefined) {
    txt(g, k, x + 6, y + 2, "#ffffff", 8, "center", col);
    return;
  }
  g.fillStyle = "#ffffff";
  // freccia verso destra su griglia 7x7, poi ruotata
  const px = [
    [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3],
    [4, 1], [5, 2], [4, 5], [5, 4], [3, 0], [3, 6],
  ];
  for (const [u, v] of px) {
    let X = u;
    let Y = v;
    for (let r = 0; r < a; r++) [X, Y] = [6 - Y, X];
    g.fillRect(x + 2 + X, y + 2 + Y, 1, 1);
  }
}
const portraits = new Map<string, HTMLCanvasElement>();
function portrait(f: Fighter) {
  let c = portraits.get(f.def.id);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = 26;
  c.height = 26;
  const g = c.getContext("2d")!;
  g.fillStyle = "#2b2f5c";
  g.fillRect(0, 0, 26, 26);
  if (f.boss) drawInflatable(g, 12, 60, 1, 0.55, 0, 1, 0, false, false);
  else drawPuppet(g, f.def.look, { ...poseOf(f), rot: 0, lean: 0, crouch: 0, aF: [20, 30], aB: [10, 30], lF: [0, 0], lB: [0, 0] }, 11, 86, 1, 1.75);
  portraits.set(f.def.id, c);
  return c;
}

function bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, v: number, trail: number, col: string, bg: string) {
  g.fillStyle = OUT;
  g.fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle = bg;
  g.fillRect(x, y, w, h);
  if (trail > v) {
    g.fillStyle = "#ffffff";
    g.fillRect(x, y, Math.round(w * trail), h);
  }
  g.fillStyle = col;
  g.fillRect(x, y, Math.round(w * Math.max(0, v)), h);
  g.fillStyle = "rgba(255,255,255,0.35)";
  g.fillRect(x, y, Math.round(w * Math.max(0, v)), 1);
}

function panel(g: CanvasRenderingContext2D, w: World, f: Fighter, x: number, right: boolean) {
  // a due pannelli in sfida le barre si accorciano per lasciare posto al tempo
  const narrow = w.mode === "sfida";
  const bw = narrow ? 104 : 130;
  const pw = bw + 96;
  const px = right ? W - pw - x : x;
  g.fillStyle = "rgba(14,12,34,0.72)";
  g.fillRect(px, 5, pw, 38);
  g.fillStyle = OUT;
  g.fillRect(px + 3, 8, 28, 28);
  g.drawImage(portrait(f), px + 4, 9);
  const col = f.pad === 1 ? "#7fdcff" : f.pad === 0 ? "#ffd23f" : "#ff8a8a";
  txt(g, f.pad < 0 && narrow ? `${f.def.name} CPU`.slice(0, 15) : f.def.name, px + 36, 9, col, 8);
  const lowHp = f.hp / f.maxHp < 0.25 && w.frame % 30 < 15;
  bar(g, px + 36, 20, bw, 6, f.hp / f.maxHp, f.hpTrail / f.maxHp, lowHp ? "#ff9a9a" : "#e83a3a", "#4a1a22");
  if (f.maxMp) bar(g, px + 36, 30, bw, 3, f.mp / f.maxMp, 0, "#3a8cff", "#1a2a4a");
  // cartella della tombola
  if (f.card) {
    const cx0 = px + bw + 42;
    const c = f.card;
    g.fillStyle = c.ready ? (w.frame % 16 < 8 ? "#ffd23f" : "#ff5d5d") : "#f4e3b5";
    g.fillRect(cx0, 8, 50, 28);
    for (let i = 0; i < 15; i++) {
      const cx = cx0 + 2 + (i % 5) * 9.6;
      const cy = 10 + Math.floor(i / 5) * 8.6;
      g.fillStyle = c.rows[Math.floor(i / 5)] ? "#2e8b57" : "#c9b48a";
      g.fillRect(Math.round(cx), Math.round(cy), 8, 7);
      if (c.marked[i]) {
        g.fillStyle = "#c0392b";
        g.fillRect(Math.round(cx) + 2, Math.round(cy) + 2, 4, 3);
      }
    }
  }
}

function chips(g: CanvasRenderingContext2D, w: World, padIdx: number, x: number, y: number, right: boolean) {
  const p = pads[padIdx];
  const toks = p.buf.filter((t) => p.frame - t.f < 70);
  let cx = right ? W - x - toks.length * 13 : x;
  for (const t of toks) {
    const age = p.frame - t.f;
    g.globalAlpha = age > 50 ? 1 - (age - 50) / 20 : 1;
    keyChip(g, t.k, cx, y);
    cx += 13;
  }
  g.globalAlpha = 1;
  void w;
}

export function drawHud(g: CanvasRenderingContext2D, w: World, best: number) {
  const ps = w.fighters.filter((f) => f.pad >= 0);
  if (w.mode === "sagra") {
    if (ps[0]) panel(g, w, ps[0], 5, false);
    if (ps[1]) panel(g, w, ps[1], 5, true);
    const cx = ps[1] ? W / 2 : W - 60;
    txt(g, `ONDATA ${w.wave}`, cx, ps[1] ? 48 : 9, "#ffd23f", 8, "center");
    txt(g, String(w.score).padStart(6, "0"), cx, ps[1] ? 58 : 21, "#ffffff", 8, "center");
    if (!ps[1]) txt(g, `REC ${best}`, cx, 32, "#a8b0d8", 8, "center");
    const left = w.queue.length + w.fighters.filter((f) => f.team === 1 && f.alive).length;
    if (left && !w.waveGap) txt(g, `NEMICI ${left}`, cx, ps[1] ? 68 : 43, "#ff8a8a", 8, "center");
    // promemoria delle speciali nei primi secondi
    if (w.wave === 1 && w.frame < 60 * 12 && ps[0]) {
      const p = ps[0];
      const k = w.frame > 60 * 10 ? (w.frame % 8 < 4 ? 0 : 1) : 1;
      if (k) {
        p.def.specials.forEach((sp, i) => {
          const y = H - 46 + i * 14;
          let x = 8;
          for (const key of SEQ_LABEL[sp.seq]) {
            keyChip(g, key, x, y);
            x += 13;
          }
          txt(g, sp.label, x + 4, y + 2, "#ffffff", 8);
        });
      }
    }
  } else {
    const [a, b] = w.fighters;
    if (a) panel(g, w, a, 5, false);
    if (b) panel(g, w, b, 5, true);
    const secs = Math.max(0, Math.ceil(w.clock / 60));
    txt(g, String(secs), W / 2, 12, secs <= 10 ? "#ff5d5d" : "#ffffff", 16, "center");
    for (let i = 0; i < 2; i++) {
      for (let k = 0; k < 2; k++) {
        g.fillStyle = OUT;
        const x = i === 0 ? W / 2 - 22 - k * 8 : W / 2 + 16 + k * 8;
        g.fillRect(x, 34, 6, 6);
        g.fillStyle = w.wins[i] > k ? "#ffd23f" : "#3a3550";
        g.fillRect(x + 1, 35, 4, 4);
      }
    }
  }
  // combo e buffer dei tasti
  ps.forEach((p, i) => {
    const right = i === 1;
    const x = 8;
    if (p.combo >= 2) {
      const s = `${p.combo} COLPI`;
      txt(g, s, right ? W - x : x, 50, "#ffd23f", 8, right ? "right" : "left");
    }
    chips(g, w, p.pad, x, 62, right);
  });
  // boss
  const boss = w.bossRef;
  if (boss && boss.hp > 0 && boss.x > w.camX - 20 && boss.x < w.camX + W + 20) {
    txt(g, "IL GONFIABILONE", 40 + (W - 150) / 2, H - 30, "#ff8a8a", 8, "center");
    bar(g, 40, H - 18, W - 150, 7, boss.hp / boss.maxHp, boss.hpTrail / boss.maxHp, "#e83a3a", "#4a1a22");
  }
  // banner
  if (w.banner) {
    const b = w.banner;
    txt(g, b.text, W / 2, 120, b.col, 16, "center");
    if (b.sub) txt(g, b.sub, W / 2, 146, "#ffffff", 8, "center");
  }
  // freccia "avanti" quando l'ondata è pulita e i nemici arrivano da fuori schermo
  const offscreen = w.fighters.filter((f) => f.team === 1 && f.alive && (f.x < w.camX - 4 || f.x > w.camX + W + 4));
  for (const f of offscreen.slice(0, 3)) {
    const left = f.x < w.camX;
    const y = Math.round(FLOOR + f.z - 20);
    if (w.frame % 30 < 20) txt(g, left ? "◀" : "▶", left ? 6 : W - 14, y, "#ff5d5d", 8);
  }
}
