// Disegno del mondo e dell'HUD. Le coordinate sono quelle logiche 480x360; il canvas è scalato alla risoluzione
// vera dello schermo, quindi tutto (forme, testi, effetti) resta liscio e nitido anche su telefono.
import { FLOOR, H, W } from "./config";
import { type Fighter, type Proj, type World, poseOf } from "./game";
import { pads } from "./input";
import { type DrawOpts, type Expr, OUT, drawBall, drawChibi, drawDaruma } from "./puppet";
import { SEQ_LABEL, type Seq } from "./roster";
import { drawPetals, drawStage } from "./stage";

export const FONT = "'Mochiy Pop One', 'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif";
const TAU = Math.PI * 2;

export function txt(g: CanvasRenderingContext2D, s: string, x: number, y: number, col: string, size = 8, align: CanvasTextAlign = "left", outline = OUT) {
  g.font = `${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = "top";
  g.lineJoin = "round";
  g.lineWidth = Math.max(2, size * 0.34);
  g.strokeStyle = outline;
  if (size >= 14) {
    g.strokeText(s, x, y + size * 0.12);
  }
  g.strokeText(s, x, y);
  g.fillStyle = col;
  g.fillText(s, x, y);
}

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, col: string, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  g.fillStyle = col;
  g.fill();
}
function outlined(g: CanvasRenderingContext2D, col: string, lw = 1.1) {
  g.fillStyle = col;
  g.fill();
  g.lineWidth = lw;
  g.lineJoin = "round";
  g.strokeStyle = OUT;
  g.stroke();
}

function shadow(g: CanvasRenderingContext2D, x: number, z: number, w: number, y: number) {
  const k = Math.max(0.3, 1 - y / 120);
  ellipse(g, x, FLOOR + z + 1, w * k, Math.max(1.5, 3.2 * k), "rgba(60,30,50,0.28)");
}

// ---------- oggetti ----------
export function drawItem(g: CanvasRenderingContext2D, kind: string, x: number, y: number, t: number, ammo = 3) {
  g.save();
  g.translate(x, y);
  if (kind === "onigiri") {
    g.beginPath();
    g.moveTo(0, -13);
    g.quadraticCurveTo(3, -13, 8, -3);
    g.quadraticCurveTo(10, 1, 6, 1);
    g.lineTo(-6, 1);
    g.quadraticCurveTo(-10, 1, -8, -3);
    g.quadraticCurveTo(-3, -13, 0, -13);
    outlined(g, "#ffffff");
    g.beginPath();
    g.roundRect(-4.5, -5, 9, 6, 1.2);
    outlined(g, "#24302a", 0.8);
    ellipse(g, -2.2, -8, 0.8, 1, OUT);
    ellipse(g, 2.2, -8, 0.8, 1, OUT);
    ellipse(g, -3.6, -6.4, 1.2, 0.7, "rgba(255,127,158,0.6)");
    ellipse(g, 3.6, -6.4, 1.2, 0.7, "rgba(255,127,158,0.6)");
  } else if (kind === "mochi") {
    g.beginPath();
    g.ellipse(0, -5, 8, 5.6, 0, 0, TAU);
    outlined(g, "#ffe3ee");
    ellipse(g, -2.6, -7, 2.2, 1.2, "#ffffff");
    g.beginPath();
    g.moveTo(-1, -10);
    g.quadraticCurveTo(3, -14, 6, -10.5);
    g.quadraticCurveTo(2, -9, -1, -10);
    outlined(g, "#6cc07a", 0.7);
    ellipse(g, -2.4, -4.6, 0.7, 0.9, OUT);
    ellipse(g, 2.4, -4.6, 0.7, 0.9, OUT);
    ellipse(g, -4, -3.4, 1.2, 0.7, "rgba(255,127,158,0.7)");
    ellipse(g, 4, -3.4, 1.2, 0.7, "rgba(255,127,158,0.7)");
  } else if (kind === "shuriken") {
    for (let i = 0; i < Math.min(ammo, 3); i++) shurikenShape(g, (i - 1) * 3, -4 - i * 1.4, 5.4, t * 0.02 + i);
  } else if (kind === "bomba") {
    g.beginPath();
    g.arc(0, -6, 6.4, 0, TAU);
    outlined(g, "#2c2a3a");
    ellipse(g, -2.2, -8.2, 1.8, 1.2, "#5a5870");
    g.beginPath();
    g.roundRect(-2, -14, 4, 3, 0.8);
    outlined(g, "#8a8aa0", 0.8);
    g.beginPath();
    g.moveTo(0, -14);
    g.quadraticCurveTo(3, -17, 5, -16);
    g.lineWidth = 1;
    g.strokeStyle = "#c9a66a";
    g.stroke();
    if (t % 6 < 4) {
      ellipse(g, 5.4, -16.4, 1.8, 1.8, "#ffd23f");
      ellipse(g, 5.4, -16.4, 0.9, 0.9, "#ffffff");
    }
  } else if (kind === "vaso") {
    g.beginPath();
    g.moveTo(-3, -16);
    g.lineTo(3, -16);
    g.quadraticCurveTo(2, -13, 5, -10);
    g.quadraticCurveTo(10, -4, 4, 0.5);
    g.lineTo(-4, 0.5);
    g.quadraticCurveTo(-10, -4, -5, -10);
    g.quadraticCurveTo(-2, -13, -3, -16);
    outlined(g, "#f4efe4");
    g.strokeStyle = "#3f6fb0";
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(-6.4, -6);
    g.quadraticCurveTo(0, -9, 6.4, -6);
    g.moveTo(-5.6, -3);
    g.quadraticCurveTo(0, -1, 5.6, -3);
    g.stroke();
    ellipse(g, 0, -6.6, 1.8, 1.8, "#3f6fb0");
  }
  g.restore();
}

function shurikenShape(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  g.save();
  g.translate(x, y);
  g.scale(1, 0.85);
  g.rotate(a);
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 ? r * 0.34 : r;
    const aa = (i / 8) * TAU;
    g.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
  }
  g.closePath();
  outlined(g, "#c9d3e2", 0.9);
  g.beginPath();
  g.arc(0, 0, r * 0.22, 0, TAU);
  g.fillStyle = OUT;
  g.fill();
  g.restore();
}

function kunaiShape(g: CanvasRenderingContext2D, x: number, y: number, ang: number) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  // anello e manico
  g.beginPath();
  g.arc(-8.5, 0, 1.8, 0, TAU);
  g.lineWidth = 1.2;
  g.strokeStyle = OUT;
  g.stroke();
  g.beginPath();
  g.roundRect(-7, -1, 5, 2, 0.6);
  outlined(g, "#5a3a4a", 0.7);
  g.beginPath();
  g.moveTo(-2, -2.2);
  g.lineTo(6.5, 0);
  g.lineTo(-2, 2.2);
  g.closePath();
  outlined(g, "#dfe6f2", 0.8);
  g.beginPath();
  g.moveTo(-9.5, 0.5);
  g.quadraticCurveTo(-12, 3, -14, 1.5);
  g.lineWidth = 1.2;
  g.strokeStyle = "#ee4b5a";
  g.stroke();
  g.restore();
}

function flame(g: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, outer: string, inner: string, eyes: boolean, dir: number) {
  const wob = Math.sin(t * 0.5) * 0.12;
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.moveTo(0, r);
  g.bezierCurveTo(r * 1.2, r, r * 1.1, -r * 0.3, -dir * r * (0.2 + wob), -r * 1.9);
  g.bezierCurveTo(-r * 1.1, -r * 0.4, -r * 1.2, r, 0, r);
  g.closePath();
  g.fillStyle = outer;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = OUT;
  g.stroke();
  g.beginPath();
  g.moveTo(0, r * 0.7);
  g.bezierCurveTo(r * 0.7, r * 0.6, r * 0.6, -r * 0.2, -dir * r * 0.1, -r * 1.1);
  g.bezierCurveTo(-r * 0.6, -r * 0.2, -r * 0.7, r * 0.6, 0, r * 0.7);
  g.fillStyle = inner;
  g.fill();
  if (eyes) {
    ellipse(g, dir * r * 0.05 - r * 0.25, r * 0.1, r * 0.12, r * 0.18, OUT);
    ellipse(g, dir * r * 0.05 + r * 0.25, r * 0.1, r * 0.12, r * 0.18, OUT);
  }
  g.restore();
}

function drawProj(g: CanvasRenderingContext2D, p: Proj, cx: number, t: number) {
  const x = p.x - cx;
  const y = FLOOR + p.z - p.y;
  const ground = FLOOR + p.z;
  const dir = Math.sign(p.vx) || 1;
  const k = p.max ? p.life / p.max : 1;
  switch (p.kind) {
    case "shuriken":
      g.globalAlpha = 0.3;
      shurikenShape(g, x - dir * 6, y, 6.4, p.age * 0.6 - 0.5);
      g.globalAlpha = 1;
      shurikenShape(g, x, y, 7, p.age * 0.6);
      break;
    case "kunai":
      kunaiShape(g, x, y, Math.atan2(-p.vy, p.vx || 0.0001));
      break;
    case "windBlade": {
      g.save();
      g.translate(x, y);
      g.scale(dir, 1);
      const r = 15 + Math.sin(p.age * 0.4) * 1.5;
      for (const [o, col, a] of [
        [-6, "rgba(160,220,255,0.35)", 1],
        [0, "rgba(232,246,255,0.95)", 1],
      ] as const) {
        g.beginPath();
        g.ellipse(o, 0, r * 0.55, r, 0, -Math.PI / 2, Math.PI / 2);
        g.ellipse(o - 4, 0, r * 0.32, r * 0.82, 0, Math.PI / 2, -Math.PI / 2, true);
        g.closePath();
        g.globalAlpha = a;
        g.fillStyle = col;
        g.fill();
      }
      g.globalAlpha = 1;
      g.lineWidth = 0.8;
      g.strokeStyle = "#7fc8ff";
      g.stroke();
      g.restore();
      break;
    }
    case "petals":
      for (let i = 0; i < 9; i++) {
        const a = p.age * 0.25 + (i / 9) * TAU;
        const rr = 6 + (i % 3) * 4;
        const px = x + Math.cos(a) * rr * 0.8;
        const py = y - 4 + Math.sin(a) * rr;
        ellipse(g, px, py, 2.6, 1.5, ["#ff8fb5", "#ffb3cc", "#ffffff"][i % 3], a);
      }
      ellipse(g, x, y - 4, 4, 4, "rgba(255,200,220,0.35)");
      break;
    case "onibi":
      g.globalAlpha = 0.35;
      ellipse(g, x, y, 13, 13, "#8fd8ff");
      g.globalAlpha = 1;
      flame(g, x, y, 7, t + p.age, "#5fb8ff", "#e8f8ff", true, dir);
      break;
    case "bossfire":
      g.globalAlpha = 0.3;
      ellipse(g, x, y, 14, 14, "#ffb13c");
      g.globalAlpha = 1;
      flame(g, x, y, 8.5, t + p.age, "#ff7a2a", "#ffe08a", true, dir);
      break;
    case "feather":
      g.save();
      g.translate(x, y);
      g.rotate(Math.sin(p.age * 0.3) * 0.3 + (dir < 0 ? Math.PI : 0));
      g.beginPath();
      g.moveTo(-7, 0);
      g.quadraticCurveTo(0, -4.5, 7, 0);
      g.quadraticCurveTo(0, 4.5, -7, 0);
      outlined(g, "#3a3d58", 0.8);
      g.beginPath();
      g.moveTo(-9, 0);
      g.lineTo(6, 0);
      g.lineWidth = 0.6;
      g.strokeStyle = "#c9c2d8";
      g.stroke();
      g.restore();
      break;
    case "quake":
    case "slam":
    case "stoneBurst": {
      const e = 1 - k;
      g.globalAlpha = Math.max(0, k);
      g.beginPath();
      g.ellipse(x, ground, p.r * (0.3 + e * 0.9), p.r * (0.3 + e * 0.9) * 0.3, 0, 0, TAU);
      g.lineWidth = 3 * k + 1;
      g.strokeStyle = p.kind === "stoneBurst" ? "#c9c2d8" : "#fff3d8";
      g.stroke();
      g.globalAlpha = 1;
      if (p.kind === "quake") {
        // crepe nel terreno
        g.strokeStyle = `rgba(70,40,40,${0.7 * k})`;
        g.lineWidth = 1.2;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + 0.3;
          g.beginPath();
          g.moveTo(x, ground);
          g.lineTo(x + Math.cos(a) * p.r * 0.5, ground + Math.sin(a) * p.r * 0.15);
          g.lineTo(x + Math.cos(a + 0.2) * p.r * 0.85, ground + Math.sin(a + 0.2) * p.r * 0.26);
          g.stroke();
        }
      }
      break;
    }
    case "bloom": {
      const e = 1 - k;
      g.globalAlpha = k;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + e * 2;
        const rr = p.r * (0.3 + e * 0.8);
        ellipse(g, x + Math.cos(a) * rr, y - 18 + Math.sin(a) * rr * 0.45, 4, 2.4, i % 2 ? "#ffb3cc" : "#ffffff", a);
      }
      g.globalAlpha = 1;
      break;
    }
    case "bolt": {
      const top = 0;
      const a = Math.max(0, k);
      g.save();
      g.globalAlpha = a;
      g.beginPath();
      let bx = x;
      g.moveTo(bx, top);
      const steps = 9;
      for (let i = 1; i <= steps; i++) {
        bx = x + (i === steps ? 0 : Math.sin(i * 7.3 + p.age * 3) * 7);
        g.lineTo(bx, top + ((ground - top) * i) / steps);
      }
      g.lineWidth = 7;
      g.strokeStyle = "rgba(255,240,150,0.5)";
      g.stroke();
      g.lineWidth = 3;
      g.strokeStyle = "#fff7c0";
      g.stroke();
      g.lineWidth = 1.2;
      g.strokeStyle = "#ffffff";
      g.stroke();
      ellipse(g, x, ground, 16 * a + 4, 5 * a + 1, "rgba(255,240,160,0.6)");
      g.restore();
      break;
    }
    case "smoke":
      break;
    case "item":
      g.save();
      g.translate(x, y + 5);
      g.rotate(p.age * 0.25 * dir);
      drawItem(g, p.item!, 0, 5, t);
      g.restore();
      break;
  }
}

// ---------- combattenti ----------
function exprOf(f: Fighter): Expr {
  switch (f.state) {
    case "attack":
      return f.move?.expr ?? "fierce";
    case "hurt":
    case "fall":
      return "hurt";
    case "lying":
    case "dead":
      return f.hp <= 0 ? "ko" : "hurt";
    case "dizzy":
      return "ko";
    case "win":
      return "happy";
    case "defend":
      return "fierce";
    case "pick":
      return f.timer > 12 ? "happy" : "normal";
  }
  return f.team === 1 && f.pad < 0 && !f.def.specials.length ? "angry" : "normal";
}

const KEY_COL: Record<string, string> = { D: "#4a7be0", A: "#e0475a", S: "#3fae6a" };
export function keyChip(g: CanvasRenderingContext2D, k: string, x: number, y: number, size = 12) {
  const col = KEY_COL[k] ?? "#5a5470";
  g.beginPath();
  g.roundRect(x, y, size, size, size * 0.3);
  g.fillStyle = OUT;
  g.fill();
  g.beginPath();
  g.roundRect(x + 0.8, y + 0.8, size - 1.6, size - 2.4, size * 0.25);
  g.fillStyle = col;
  g.fill();
  const arrows: Record<string, number> = { "→": 0, R: 0, "↓": 1, N: 1, "←": 2, L: 2, "↑": 3, U: 3 };
  const a = arrows[k];
  const cx = x + size / 2;
  const cy = y + size / 2 - 0.6;
  if (a === undefined) {
    g.font = `${size * 0.62}px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#ffffff";
    g.fillText(k, cx, cy + 0.4);
    return;
  }
  g.save();
  g.translate(cx, cy);
  g.rotate((a * Math.PI) / 2);
  const r = size * 0.3;
  g.beginPath();
  g.moveTo(-r, 0);
  g.lineTo(r * 0.9, 0);
  g.moveTo(r * 0.2, -r * 0.7);
  g.lineTo(r * 0.95, 0);
  g.lineTo(r * 0.2, r * 0.7);
  g.lineWidth = size * 0.14;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = "#ffffff";
  g.stroke();
  g.restore();
}

function seqChips(g: CanvasRenderingContext2D, seq: Seq, dirX: number, x: number, y: number, size: number) {
  const keys = SEQ_LABEL[seq].map((k) => (k === "→" && dirX < 0 ? "←" : k));
  const w = keys.length * (size + 2) - 2;
  let cx = x - w / 2;
  for (const k of keys) {
    keyChip(g, k, cx, y, size);
    cx += size + 2;
  }
}

function drawFighter(g: CanvasRenderingContext2D, w: World, f: Fighter) {
  let x = f.x - w.camX;
  const y = FLOOR + f.z - f.y;
  if (w.freeze > 0 && f.flash > 4) x += w.frame % 2 ? 1 : -1;
  if (f.invul > 0 && f.state === "getup" && w.frame % 4 < 2) return;
  if (f.boss) {
    const dead = f.state === "dead";
    if (dead && f.deadT > 70 && f.deadT % 4 < 2) return;
    drawDaruma(g, x, y, f.face, f.scale, w.frame, 1 - f.hp / f.maxHp, f.squash, f.flash > 0 && f.flash % 2 === 1, dead, f.spinA * f.face, f.hp < f.maxHp * 0.5);
    return;
  }
  const flash = f.flash > 0 && f.flash % 3 !== 0;
  const m = f.state === "attack" ? f.move : null;
  if (m?.ball && f.mf >= m.act && f.mf < m.dur - 4) {
    drawBall(g, f.def.look, x, y, f.scale, f.mf * 0.38 * f.moveDir, flash);
    return;
  }
  const o: DrawOpts = { flash, t: f.t + Math.floor(f.slot * 300), expr: exprOf(f), vx: f.vx, fanOpen: !!m?.fan || f.state === "defend" };
  if (m?.statue && f.mf > m.act) o.stone = true;
  if (m?.tele && Math.abs(f.mf - m.act) < 3) o.alpha = 0.12;
  if (f.state === "dead" && f.pad < 0) o.alpha = Math.max(0, 1 - f.deadT / 32);
  if (f.hold) {
    o.noProp = true;
    o.armsBehind = true;
  }
  // afterimage nelle mosse veloci
  if (m && m.vxFrom !== undefined && m.vxFrom > 5 && f.mf < m.dur * 0.6) {
    for (let i = 2; i >= 1; i--) {
      drawChibi(g, f.def.look, poseOf(f), x - f.moveDir * i * 9, y, f.face, f.scale, { ...o, alpha: 0.18 * (3 - i), flash: false });
    }
  }
  const r = drawChibi(g, f.def.look, poseOf(f), x, y, f.face, f.scale, o);
  if (m?.statue && f.mf > m.act) {
    // muschio e una fogliolina sulla statua
    g.globalAlpha = 0.9;
    ellipse(g, r.head[0] - 4, r.head[1] - 10 * f.scale, 3, 1.4, "#7dbb6a", -0.4);
    g.globalAlpha = 1;
  }
  if (f.hold) {
    // l'oggetto sopra la testa, retto con due manine
    const iy = r.head[1] - 9.5 * f.scale;
    drawItem(g, f.hold.kind, r.head[0], iy, w.frame, f.hold.ammo);
    const hc = f.def.look.hand ?? f.def.look.skin;
    for (const d of [-1, 1]) {
      g.beginPath();
      g.arc(r.head[0] + d * 7 * f.scale, iy - 4 * f.scale, 2.4 * f.scale, 0, TAU);
      outlined(g, hc, 1);
    }
  }
  if (f.state === "dizzy") {
    for (let i = 0; i < 3; i++) {
      const a = w.frame * 0.12 + (i * TAU) / 3;
      star(g, r.head[0] + Math.cos(a) * 11, r.head[1] - 14 * f.scale + Math.sin(a) * 3, 2.6, "#ffd23f");
    }
  }
  // indicatore giocatore
  if (f.pad >= 0 && f.state !== "dead" && !f.specShow) {
    const col = f.pad === 0 ? "#ffd23f" : "#7fdcff";
    const ty = r.head[1] - 20 * f.scale + Math.sin(w.frame * 0.12) * 1.2;
    g.beginPath();
    g.moveTo(r.head[0] - 4, ty - 4);
    g.lineTo(r.head[0] + 4, ty - 4);
    g.lineTo(r.head[0], ty + 1);
    g.closePath();
    outlined(g, col, 1);
  }
  // barra vita dei nemici colpiti di recente
  if (f.pad < 0 && w.mode === "sagra" && w.frame - f.lastHurt < 150 && f.hp > 0) {
    const bw = 24;
    const bx = x - bw / 2;
    const by = y - 54 * f.scale;
    g.beginPath();
    g.roundRect(bx - 1, by - 1, bw + 2, 4.4, 2.2);
    g.fillStyle = OUT;
    g.fill();
    g.beginPath();
    g.roundRect(bx, by, Math.max(1.6, (bw * f.hp) / f.maxHp), 2.4, 1.2);
    g.fillStyle = "#ff6b8a";
    g.fill();
  }
  // la sequenza della speciale appena fatta, sopra la testa
  if (f.specShow) {
    const s = f.specShow;
    const k = s.t > 50 ? (60 - s.t) / 10 : 1;
    g.globalAlpha = s.t < 12 ? s.t / 12 : 1;
    seqChips(g, s.seq, s.dirX, Math.max(22, Math.min(W - 22, r.head[0])), r.head[1] - 27 * f.scale - (1 - k) * 6, 11);
    g.globalAlpha = 1;
  }
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, rot = 0) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = rot + (i / 10) * TAU - Math.PI / 2;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fillStyle = col;
  g.fill();
}

export function drawWorld(g: CanvasRenderingContext2D, w: World) {
  const sh = w.shake > 0.5 ? w.shake : 0;
  g.save();
  g.translate((Math.random() * 2 - 1) * sh, (Math.random() * 2 - 1) * sh);
  drawStage(g, w.camX, w.frame);
  const cx = w.camX;
  for (const f of w.fighters) {
    if (f.state === "dead" && f.pad < 0 && f.deadT > 30 && !f.boss) continue;
    shadow(g, f.x - cx, f.z, f.boss ? 30 * f.scale : 9 * f.scale, f.y);
  }
  for (const it of w.items) if (!it.holder) shadow(g, it.x - cx, it.z, 6, it.y);
  for (const p of w.projs) if (!p.delay && !p.area) shadow(g, p.x - cx, p.z, 4, p.y);
  // tutto in ordine di profondità
  type D = { z: number; draw: () => void };
  const list: D[] = [];
  for (const f of w.fighters) list.push({ z: f.z + (f.state === "lying" || f.state === "dead" ? -0.5 : 0), draw: () => drawFighter(g, w, f) });
  for (const it of w.items) if (!it.holder) list.push({ z: it.z, draw: () => drawItem(g, it.kind, it.x - cx, FLOOR + it.z - it.y + Math.sin(w.frame * 0.08 + it.x) * (it.y < 1 ? 0.8 : 0), w.frame, it.ammo) });
  for (const p of w.projs) if (!p.delay) list.push({ z: p.z + 0.1, draw: () => drawProj(g, p, cx, w.frame) });
  list.sort((a, b) => a.z - b.z);
  for (const d of list) d.draw();
  drawParts(g, w, cx);
  for (const t of w.texts) {
    const k = t.life / t.max;
    const pop = t.max - t.life < 6 ? 1 + (6 - (t.max - t.life)) * 0.08 : 1;
    g.font = `${t.size}px ${FONT}`;
    const half = (g.measureText(t.text).width * pop) / 2 + 4;
    const tx = Math.max(half, Math.min(W - half, t.x - cx));
    g.globalAlpha = k < 0.3 ? k / 0.3 : 1;
    g.save();
    g.translate(tx, t.sy);
    g.scale(pop, pop);
    txt(g, t.text, 0, 0, t.col, t.size, "center");
    g.restore();
    g.globalAlpha = 1;
  }
  drawPetals(g, cx, w.frame);
  g.restore();
  if (w.flashT > 0) {
    g.globalAlpha = Math.min(0.6, w.flashT / 10);
    g.fillStyle = w.flashCol;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
  }
}

function drawParts(g: CanvasRenderingContext2D, w: World, cx: number) {
  for (const p of w.parts) {
    const x = p.x - cx;
    const y = p.sy;
    const k = p.life / p.max;
    switch (p.kind) {
      case "impact": {
        // scoppio da fumetto: stella a punte che si stringe
        const r = p.size * (0.5 + 0.7 * k);
        g.save();
        g.translate(x, y);
        g.rotate(p.rot ?? 0);
        g.beginPath();
        for (let i = 0; i < 16; i++) {
          const rr = i % 2 ? r * 0.45 : r * (i % 4 ? 0.85 : 1.1);
          const a = (i / 16) * TAU;
          g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.85);
        }
        g.closePath();
        g.fillStyle = p.col;
        g.globalAlpha = Math.min(1, k * 1.5);
        g.fill();
        g.lineWidth = 1;
        g.strokeStyle = "#ff8fb5";
        g.stroke();
        ellipse(g, 0, 0, r * 0.32, r * 0.28, "#ffffff");
        g.restore();
        g.globalAlpha = 1;
        break;
      }
      case "spark": {
        const len = 3 + k * 6;
        const ang = Math.atan2(p.vy, p.vx);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - Math.cos(ang) * len, y - Math.sin(ang) * len);
        g.lineWidth = 1.4 * k + 0.4;
        g.lineCap = "round";
        g.strokeStyle = p.col;
        g.stroke();
        break;
      }
      case "spark2":
      case "ember":
        g.globalAlpha = Math.min(1, k * 1.6);
        ellipse(g, x, y, p.size * 0.6 * (0.5 + k), p.size * 0.6 * (0.5 + k), p.col);
        g.globalAlpha = 1;
        break;
      case "star":
        star(g, x, y, p.size * (0.6 + k * 0.6), p.col, (p.rot ?? 0) + (1 - k) * 2);
        break;
      case "dust":
      case "smoke":
        g.globalAlpha = k * (p.kind === "smoke" ? 0.85 : 0.6);
        ellipse(g, x, y, p.size * (1.6 - k * 0.8), p.size * (1.6 - k * 0.8), p.col);
        g.globalAlpha = 1;
        break;
      case "petal":
        g.globalAlpha = Math.min(1, k * 2);
        ellipse(g, x, y, p.size, p.size * 0.55, p.col, p.rot ?? 0);
        g.globalAlpha = 1;
        break;
      case "leaf":
        g.globalAlpha = Math.min(1, k * 2);
        ellipse(g, x, y, p.size * 1.2, p.size * 0.5, p.col, p.rot ?? 0);
        g.globalAlpha = 1;
        break;
      case "heart": {
        const s = 2.4;
        g.globalAlpha = Math.min(1, k * 2);
        g.beginPath();
        g.moveTo(x, y + s);
        g.bezierCurveTo(x - s * 2, y - s * 0.4, x - s, y - s * 1.8, x, y - s * 0.6);
        g.bezierCurveTo(x + s, y - s * 1.8, x + s * 2, y - s * 0.4, x, y + s);
        g.fillStyle = p.col;
        g.fill();
        g.globalAlpha = 1;
        break;
      }
      case "chunk":
      case "crumb":
        g.save();
        g.translate(x, y);
        g.rotate(p.rot ?? 0);
        g.fillStyle = p.col;
        g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.8);
        g.restore();
        break;
      case "ring":
        g.globalAlpha = k;
        g.beginPath();
        g.arc(x, y, p.size * (1.2 - k * 0.8), 0, TAU);
        g.lineWidth = 2.4 * k + 0.5;
        g.strokeStyle = p.col;
        g.stroke();
        g.globalAlpha = 1;
        break;
      case "groundRing":
        g.globalAlpha = k;
        g.beginPath();
        g.ellipse(x, y, p.size * (1.1 - k * 0.8), p.size * (1.1 - k * 0.8) * 0.28, 0, 0, TAU);
        g.lineWidth = 3 * k + 1;
        g.strokeStyle = p.col;
        g.stroke();
        g.globalAlpha = 1;
        break;
      case "aura": {
        const pulse = 1 + Math.sin(p.life * 0.4) * 0.08;
        g.globalAlpha = 0.35 + 0.25 * Math.sin(p.life * 0.3);
        g.beginPath();
        g.ellipse(x, y, p.size * pulse, p.size * 1.25 * pulse, 0, 0, TAU);
        g.lineWidth = 1.6;
        g.strokeStyle = p.col;
        g.stroke();
        g.globalAlpha = 1;
        break;
      }
      case "arc":
      case "arcUp": {
        // scia del colpo (smear)
        const f = p.face ?? 1;
        const r = p.size;
        g.save();
        g.translate(x, y);
        g.scale(f, 1);
        if (p.kind === "arcUp") g.rotate(-0.9);
        g.globalAlpha = Math.min(1, k * 1.4);
        g.beginPath();
        g.ellipse(-r * 0.3, 0, r, r * 0.9, 0, -1.25, 1.1);
        g.ellipse(-r * 0.45, 0, r * 0.75, r * 0.65, 0, 1.1, -1.25, true);
        g.closePath();
        g.fillStyle = p.col;
        g.fill();
        g.restore();
        g.globalAlpha = 1;
        break;
      }
      case "streak": {
        const f = p.face ?? 1;
        g.globalAlpha = k * 0.7;
        for (let i = 0; i < 3; i++) {
          g.beginPath();
          g.moveTo(x, y - 8 + i * 8);
          g.lineTo(x - f * p.size * (0.6 + 0.3 * ((i + 1) % 2)), y - 8 + i * 8);
          g.lineWidth = 1.2;
          g.strokeStyle = p.col;
          g.stroke();
        }
        g.globalAlpha = 1;
        break;
      }
      case "swirl":
        g.globalAlpha = k * 0.8;
        g.beginPath();
        g.ellipse(x, y, p.size, p.size * 0.5, 0, p.rot ?? 0, (p.rot ?? 0) + 3.6);
        g.lineWidth = 2;
        g.strokeStyle = p.col;
        g.stroke();
        g.globalAlpha = 1;
        break;
      case "wind":
        g.globalAlpha = k;
        g.beginPath();
        g.moveTo(x - 5, y);
        g.quadraticCurveTo(x, y - 2, x + 5, y);
        g.lineWidth = 1;
        g.strokeStyle = p.col;
        g.stroke();
        g.globalAlpha = 1;
        break;
      default:
        g.fillStyle = p.col;
        g.fillRect(x, y, p.size, p.size);
    }
  }
}

// ---------- HUD ----------
const portraits = new Map<string, HTMLCanvasElement>();
function portrait(f: Fighter) {
  let c = portraits.get(f.def.id);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = 96;
  c.height = 96;
  const g = c.getContext("2d")!;
  g.scale(3, 3);
  const grad = g.createLinearGradient(0, 0, 0, 32);
  grad.addColorStop(0, "#ffe9f1");
  grad.addColorStop(1, "#ffc9da");
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  if (f.boss) drawDaruma(g, 16, 58, 1, 1.2, 0, 0, 0, false, false, 0, false);
  else drawChibi(g, f.def.look, { rot: 0, lean: 0, crouch: 0, aF: [20, 30], aB: [10, 30], lF: [0, 0], lB: [0, 0] }, 15, 66, 1, 1.75, { noProp: true, t: 100 });
  portraits.set(f.def.id, c);
  return c;
}

function bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, v: number, trail: number, col: string, bg: string) {
  g.beginPath();
  g.roundRect(x - 1, y - 1, w + 2, h + 2, (h + 2) / 2);
  g.fillStyle = OUT;
  g.fill();
  g.beginPath();
  g.roundRect(x, y, w, h, h / 2);
  g.fillStyle = bg;
  g.fill();
  if (trail > v) {
    g.beginPath();
    g.roundRect(x, y, Math.max(h, w * trail), h, h / 2);
    g.fillStyle = "#ffffff";
    g.fill();
  }
  if (v > 0) {
    g.beginPath();
    g.roundRect(x, y, Math.max(h, w * Math.min(1, v)), h, h / 2);
    g.fillStyle = col;
    g.fill();
    g.beginPath();
    g.roundRect(x + 1, y + 0.6, Math.max(0, w * Math.min(1, v) - 2), h * 0.32, h * 0.16);
    g.fillStyle = "rgba(255,255,255,0.45)";
    g.fill();
  }
}

function panel(g: CanvasRenderingContext2D, w: World, f: Fighter, x: number, right: boolean) {
  const narrow = w.mode === "sfida";
  const bw = narrow ? 112 : 132;
  const pw = bw + 46;
  const px = right ? W - pw - x : x;
  g.beginPath();
  g.roundRect(px, 5, pw, 36, 10);
  g.fillStyle = "rgba(46,29,44,0.72)";
  g.fill();
  // ritratto rotondo
  g.save();
  g.beginPath();
  g.arc(px + 19, 23, 15, 0, TAU);
  g.fillStyle = OUT;
  g.fill();
  g.beginPath();
  g.arc(px + 19, 23, 13.6, 0, TAU);
  g.clip();
  g.drawImage(portrait(f), px + 5.4, 9.4, 27.2, 27.2);
  g.restore();
  const col = f.pad === 1 ? "#7fdcff" : f.pad === 0 ? "#ffd23f" : "#ff9aac";
  txt(g, f.pad < 0 && narrow ? `${f.def.name} CPU` : f.def.name, px + 38, 7, col, 8);
  const lowHp = f.hp / f.maxHp < 0.25 && w.frame % 30 < 15;
  bar(g, px + 38, 20, bw, 6, f.hp / f.maxHp, f.hpTrail / f.maxHp, lowHp ? "#ffb0c0" : "#ff4f72", "#5a1d33");
  if (f.maxMp) {
    const full = f.mp >= f.maxMp - 0.01;
    bar(g, px + 38 + 10, 30, bw - 10, 4, f.mp / f.maxMp, 0, full && w.frame % 20 < 10 ? "#bff4ff" : "#4fc3ff", "#1d2d4a");
    g.font = `5px ${FONT}`;
    g.textAlign = "left";
    g.textBaseline = "top";
    g.fillStyle = "#9fe3ff";
    g.fillText("KI", px + 38, 29.4);
    // tacche: quanto costa più o meno una speciale
    g.fillStyle = "rgba(29,45,74,0.9)";
    for (let i = 1; i < 4; i++) g.fillRect(px + 48 + ((bw - 10) * i) / 4 - 0.4, 30, 0.8, 4);
  }
}

function chips(g: CanvasRenderingContext2D, padIdx: number, x: number, y: number, right: boolean) {
  const p = pads[padIdx];
  const toks = p.buf.filter((t) => p.frame - t.f < 70);
  let cx = right ? W - x - toks.length * 12 : x;
  for (const t of toks) {
    const age = p.frame - t.f;
    g.globalAlpha = age > 50 ? 1 - (age - 50) / 20 : 1;
    keyChip(g, t.k, cx, y, 10);
    cx += 12;
  }
  g.globalAlpha = 1;
}

export function drawHud(g: CanvasRenderingContext2D, w: World, best: number, touch = false) {
  const ps = w.fighters.filter((f) => f.pad >= 0);
  if (w.mode === "sagra") {
    if (ps[0]) panel(g, w, ps[0], 5, false);
    if (ps[1]) panel(g, w, ps[1], 5, true);
    const cx = ps[1] ? W / 2 : W - 56;
    const top = ps[1] ? 46 : 7;
    g.beginPath();
    g.roundRect(cx - 50, top - 2, 100, ps[1] ? 32 : 46, 9);
    g.fillStyle = "rgba(46,29,44,0.6)";
    g.fill();
    txt(g, `ONDATA ${w.wave}`, cx, top, "#ffd23f", 8, "center");
    txt(g, String(w.score).padStart(6, "0"), cx, top + 10, "#ffffff", 8, "center");
    if (!ps[1]) txt(g, `REC ${best}`, cx, top + 22, "#d8c8e8", 7, "center");
    const left = w.queue.length + w.fighters.filter((f) => f.team === 1 && f.alive).length;
    if (left && !w.waveGap) txt(g, `NEMICI ${left}`, cx, top + (ps[1] ? 21 : 32), "#ff9aac", 7, "center");
    // promemoria delle speciali nei primi secondi
    if (w.wave === 1 && w.frame < 60 * 12 && ps[0]) {
      const p = ps[0];
      const vis = w.frame > 60 * 10 ? w.frame % 8 < 4 : true;
      if (vis) {
        const n = p.def.specials.length;
        const bx = touch ? W / 2 - 78 : 4;
        g.beginPath();
        g.roundRect(bx, H - 10 - n * 13 - 14, 156, n * 13 + 18, 8);
        g.fillStyle = "rgba(46,29,44,0.62)";
        g.fill();
        txt(g, touch ? "SPECIALI (o trascina A/S)" : "SPECIALI (D = Ctrl o L)", bx + 6, H - 10 - n * 13 - 10, "#ffd23f", 6);
        p.def.specials.forEach((sp, i) => {
          const y = H - 10 - (n - i) * 13 + 2;
          let x = bx + 6;
          for (const key of SEQ_LABEL[sp.seq]) {
            keyChip(g, key, x, y, 10);
            x += 12;
          }
          txt(g, sp.label, x + 3, y + 1.5, "#ffffff", 6);
        });
      }
    }
  } else {
    const [a, b] = w.fighters;
    if (a) panel(g, w, a, 5, false);
    if (b) panel(g, w, b, 5, true);
    const secs = Math.max(0, Math.ceil(w.clock / 60));
    g.beginPath();
    g.arc(W / 2, 22, 15, 0, TAU);
    g.fillStyle = "rgba(46,29,44,0.75)";
    g.fill();
    txt(g, String(secs), W / 2, 13, secs <= 10 ? "#ff6b8a" : "#ffffff", 14, "center");
    for (let i = 0; i < 2; i++) {
      for (let k = 0; k < 2; k++) {
        const x = i === 0 ? W / 2 - 22 - k * 8 : W / 2 + 22 + k * 8;
        g.beginPath();
        g.arc(x, 43, 3, 0, TAU);
        g.fillStyle = OUT;
        g.fill();
        g.beginPath();
        g.arc(x, 43, 2.2, 0, TAU);
        g.fillStyle = w.wins[i] > k ? "#ffd23f" : "#4a3d5a";
        g.fill();
      }
    }
  }
  // combo e buffer dei tasti
  const fighters = w.mode === "sfida" ? w.fighters : ps;
  fighters.forEach((p, i) => {
    const right = i === 1;
    const x = 8;
    if (p.combo >= 2) {
      const pop = p.comboT > 68 ? 1 + (p.comboT - 68) * 0.06 : 1;
      g.save();
      g.translate(right ? W - x : x, 50);
      g.scale(pop, pop);
      txt(g, String(p.combo), 0, 0, "#ffd23f", 16, right ? "right" : "left");
      g.font = `16px ${FONT}`;
      const nw = g.measureText(String(p.combo)).width;
      txt(g, "COLPI", right ? -nw - 3 : nw + 3, 6, "#ff9aac", 7, right ? "right" : "left");
      g.restore();
    }
    if (p.pad >= 0) chips(g, p.pad, x, 72, right);
  });
  // boss
  const boss = w.bossRef;
  if (boss && boss.hp > 0 && boss.x > w.camX - 20 && boss.x < w.camX + W + 20) {
    txt(g, "IL DARUMONE", W / 2, H - 31, "#ff9aac", 7, "center");
    bar(g, 60, H - 20, W - 120, 7, boss.hp / boss.maxHp, boss.hpTrail / boss.maxHp, "#ff4f4f", "#5a1d33");
  }
  // banner
  if (w.banner) {
    const b = w.banner;
    const age = b.max - b.t;
    const s = age < 8 ? 0.4 + (age / 8) * 0.7 : age < 12 ? 1.1 - ((age - 8) / 4) * 0.1 : 1;
    g.save();
    g.translate(W / 2, 128);
    g.scale(s, s);
    txt(g, b.text, 0, -12, b.col, 22, "center");
    g.restore();
    if (b.sub && age > 6) txt(g, b.sub, W / 2, 148, "#ffffff", 9, "center");
  }
  // frecce verso i nemici fuori schermo
  const offscreen = w.fighters.filter((f) => f.team === 1 && f.alive && (f.x < w.camX - 4 || f.x > w.camX + W + 4));
  for (const f of offscreen.slice(0, 3)) {
    const left = f.x < w.camX;
    const y = FLOOR + f.z - 20;
    if (w.frame % 30 < 20) {
      g.beginPath();
      const ax = left ? 6 : W - 6;
      const d = left ? -1 : 1;
      g.moveTo(ax + d * 4, y);
      g.lineTo(ax - d * 4, y - 6);
      g.lineTo(ax - d * 4, y + 6);
      g.closePath();
      outlined(g, "#ff6b8a", 1);
    }
  }
}
