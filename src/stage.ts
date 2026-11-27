// La piazza del mercatino di Natale, disegnata nel codice a strati con parallasse:
// cielo e campanili lontani, palazzi con i portici, bancarelle, albero, sampietrini con la neve.
import { FLOOR, H, STAGE_W, W, ZMAX } from "./config";

let seed = 7;
const sr = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

function layer(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  return { c, g };
}

type Bulb = { x: number; y: number; ph: number; col: number };
const BULB_COLS = ["#ff4d4d", "#ffd23f", "#3fd2ff", "#7dff6a", "#ff8af0"];

let sky: HTMLCanvasElement;
let far: HTMLCanvasElement;
let mid: HTMLCanvasElement;
let back: HTMLCanvasElement;
let ground: HTMLCanvasElement;
const midBulbs: Bulb[] = [];
const backBulbs: Bulb[] = [];
const treeBulbs: Bulb[] = [];
const MID_K = 0.6;
const FAR_K = 0.25;
const TREE_X = 520;

const OUT = "#120e1a";

function rect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string) {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function buildSky() {
  const { c, g } = layer(W, FLOOR);
  const gr = g.createLinearGradient(0, 0, 0, FLOOR);
  gr.addColorStop(0, "#0b1030");
  gr.addColorStop(0.6, "#1f2a5c");
  gr.addColorStop(1, "#3b3f78");
  g.fillStyle = gr;
  g.fillRect(0, 0, W, FLOOR);
  for (let i = 0; i < 70; i++) rect(g, sr() * W, sr() * 120, 1, 1, sr() < 0.3 ? "#fff6c8" : "#9fb0ff");
  // luna
  g.fillStyle = "#fff3c4";
  for (let dy = -11; dy <= 11; dy++) {
    const hw = Math.round(Math.sqrt(121 - dy * dy));
    g.fillRect(400 - hw, 38 + dy, hw * 2, 1);
  }
  g.fillStyle = "#e9d9a0";
  g.fillRect(394, 34, 4, 3);
  g.fillRect(403, 42, 3, 3);
  sky = c;
}

function buildFar() {
  const w = Math.ceil((STAGE_W - W) * FAR_K + W) + 20;
  const { c, g } = layer(w, FLOOR);
  let x = -10;
  while (x < w) {
    const bw = 30 + sr() * 50;
    const bh = 40 + sr() * 50;
    rect(g, x, FLOOR - 60 - bh, bw, bh + 60, "#262c5a");
    x += bw - 4;
  }
  // campanile e cupola
  const tower = (tx: number) => {
    rect(g, tx, FLOOR - 170, 22, 170, "#2c3366");
    rect(g, tx - 3, FLOOR - 176, 28, 8, "#2c3366");
    rect(g, tx + 6, FLOOR - 160, 10, 14, "#ffd88a");
    rect(g, tx + 10, FLOOR - 160, 2, 14, "#2c3366");
    for (let i = 0; i < 12; i++) rect(g, tx + 11 - i, FLOOR - 176 - 14 + i, i * 2, 1, "#2c3366");
  };
  tower(60);
  tower(w - 120);
  const domeX = w * 0.45;
  for (let dy = 0; dy < 34; dy++) {
    const hw = Math.round(Math.sqrt(34 * 34 - dy * dy) * 1.1);
    rect(g, domeX - hw, FLOOR - 120 - dy, hw * 2, 1, "#2a3062");
  }
  rect(g, domeX - 3, FLOOR - 168, 6, 16, "#2a3062");
  rect(g, domeX - 40, FLOOR - 120, 80, 120, "#2a3062");
  far = c;
}

function buildMid() {
  const w = Math.ceil((STAGE_W - W) * MID_K + W) + 40;
  const { c, g } = layer(w, FLOOR);
  const facade = ["#b5654a", "#c98b4f", "#d8b35f", "#a85a52", "#c9a07a", "#8f6b5a"];
  let x = -6;
  while (x < w) {
    const bw = 70 + Math.floor(sr() * 40);
    const top = 40 + Math.floor(sr() * 40);
    const col = facade[Math.floor(sr() * facade.length)];
    rect(g, x, top, bw, FLOOR - top, col);
    rect(g, x, top, bw, 3, "#5a3a32");
    rect(g, x, top - 4, bw, 4, "#7a4a3a");
    // tetto con neve
    rect(g, x - 2, top - 6, bw + 4, 3, "#eef3ff");
    rect(g, x + bw - 2, top, 2, FLOOR - top, "rgba(0,0,0,0.25)");
    // finestre
    const cols = Math.floor((bw - 10) / 16);
    for (let r = 0; r < 3; r++) {
      const wy = top + 12 + r * 24;
      if (wy > FLOOR - 70) break;
      for (let k = 0; k < cols; k++) {
        const wx = x + 8 + k * 16;
        const lit = sr() < 0.6;
        rect(g, wx - 1, wy - 1, 10, 16, "#3a2a2a");
        rect(g, wx, wy, 8, 14, lit ? (sr() < 0.5 ? "#ffd88a" : "#ffc46b") : "#2b2f4f");
        rect(g, wx + 3, wy, 2, 14, "#3a2a2a");
        // persiane verdi
        rect(g, wx - 4, wy, 3, 14, "#3f6b4a");
        rect(g, wx + 9, wy, 3, 14, "#3f6b4a");
        rect(g, wx - 2, wy + 14, 12, 2, "#e8e0d0");
      }
    }
    // portici
    const ay = FLOOR - 46;
    rect(g, x, ay - 4, bw, 4, "#5a3a32");
    for (let ax = x + 4; ax + 18 < x + bw; ax += 22) {
      rect(g, ax, ay, 18, 46, "#2a1e22");
      for (let dy = 0; dy < 9; dy++) {
        const hw = Math.round(Math.sqrt(81 - dy * dy));
        rect(g, ax + 9 - hw, ay - dy + 9, hw * 2, 1, "#2a1e22");
      }
      rect(g, ax + 3, ay + 20, 12, 26, "#5b3a2a");
      rect(g, ax + 4, ay + 21, 10, 10, "#ffcf7a");
    }
    // ghirlanda di luci tra i balconi
    for (let k = 0; k < bw; k += 7) midBulbs.push({ x: x + k, y: top + 8 + Math.round(Math.sin(k / 12) * 3), ph: sr() * 6, col: Math.floor(sr() * 5) });
    x += bw;
  }
  mid = c;
}

function stall(g: CanvasRenderingContext2D, x: number, label: string, awning: string) {
  const y = FLOOR;
  rect(g, x, y - 56, 84, 56, OUT);
  rect(g, x + 2, y - 54, 80, 54, "#8a5a32");
  for (let k = 0; k < 80; k += 8) rect(g, x + 2 + k, y - 54, 1, 54, "#6e4626");
  // tetto spiovente innevato
  for (let i = 0; i < 12; i++) rect(g, x - 6 + i, y - 68 + i, 96 - i * 2, 1, i < 4 ? "#f2f6ff" : "#5e3a22");
  // tendina a strisce
  for (let k = 0; k < 84; k += 12) {
    rect(g, x + k, y - 54, 6, 10, awning);
    rect(g, x + k + 6, y - 54, 6, 10, "#f4f1ea");
  }
  for (let k = 0; k < 84; k += 6) rect(g, x + k + 1, y - 44, 4, 2, k % 12 ? "#f4f1ea" : awning);
  // bancone con merce
  rect(g, x + 4, y - 28, 76, 6, "#c9955a");
  rect(g, x + 4, y - 22, 76, 22, "#6e4626");
  const goods = ["#d42f2f", "#f2c94c", "#f4f1ea", "#7a4a24", "#2e8b57"];
  for (let k = 0; k < 9; k++) rect(g, x + 8 + k * 8, y - 34, 6, 6, goods[(k + label.length) % goods.length]);
  // insegna
  g.font = "8px 'Press Start 2P', monospace";
  const tw = Math.ceil(g.measureText(label).width);
  rect(g, x + 42 - tw / 2 - 4, y - 84, tw + 8, 13, OUT);
  rect(g, x + 42 - tw / 2 - 3, y - 83, tw + 6, 11, "#f4e3b5");
  g.fillStyle = "#7a1f1f";
  g.textBaseline = "top";
  g.fillText(label, x + 42 - tw / 2, y - 81);
  for (let k = 0; k < 84; k += 6) backBulbs.push({ x: x + k, y: y - 69 + Math.round(Math.abs(Math.sin(k / 14)) * 3), ph: sr() * 6, col: Math.floor(sr() * 5) });
}

function buildBack() {
  const { c, g } = layer(STAGE_W, FLOOR + 4);
  const labels = ["VIN BRULÉ", "TORRONI", "PRESEPI", "CALDARROSTE", "PANETTONI", "ZAMPOGNE", "PALLINE"];
  const aw = ["#c0392b", "#2e8b57", "#c0392b", "#2e6b8b", "#c0392b", "#2e8b57", "#8b2e6b"];
  let i = 0;
  for (let x = 20; x < STAGE_W - 60; x += 120) {
    if (Math.abs(x + 42 - TREE_X) < 70) {
      x += 30;
      continue;
    }
    stall(g, x, labels[i % labels.length], aw[i % aw.length]);
    i++;
  }
  // albero di Natale in mezzo alla piazza
  const tx = TREE_X;
  rect(g, tx - 5, FLOOR - 16, 10, 16, "#5a3a22");
  for (let k = 0; k < 5; k++) {
    const top = FLOOR - 150 + k * 26;
    const hh = 40;
    for (let dy = 0; dy < hh; dy++) {
      const hw = 6 + Math.round((dy / hh) * (22 + k * 8));
      rect(g, tx - hw - 1, top + dy, hw * 2 + 2, 1, OUT);
      rect(g, tx - hw, top + dy, hw * 2, 1, dy % 7 < 2 ? "#1f6b3f" : "#2a8a52");
      if (dy === hh - 1) rect(g, tx - hw, top + dy - 1, hw * 2, 2, "#eef3ff");
    }
  }
  for (let k = 0; k < 60; k++) {
    const yy = FLOOR - 140 + sr() * 130;
    const t = (yy - (FLOOR - 150)) / 150;
    treeBulbs.push({ x: tx + (sr() * 2 - 1) * (10 + t * 50), y: yy, ph: sr() * 6, col: Math.floor(sr() * 5) });
  }
  back = c;
}

function buildGround() {
  const h = H - FLOOR;
  const { c, g } = layer(STAGE_W, h);
  rect(g, 0, 0, STAGE_W, h, "#5d5a6e");
  // sampietrini: file più fitte in fondo (prospettiva finta)
  let y = 0;
  let row = 0;
  while (y < h) {
    const rh = 3 + Math.floor((y / h) * 6);
    const sw = 6 + Math.floor((y / h) * 8);
    const off = row % 2 ? sw / 2 : 0;
    for (let x = -off; x < STAGE_W; x += sw) {
      const v = 0.85 + sr() * 0.3;
      const base = 0x6f;
      const cc = Math.round(base * v);
      rect(g, x + 1, y + 1, sw - 1, rh - 1, `rgb(${cc},${cc - 4},${cc + 14})`);
    }
    y += rh;
    row++;
  }
  // neve a chiazze e bordo innevato in fondo
  for (let i = 0; i < 70; i++) {
    const cx = sr() * STAGE_W;
    const cy = sr() * h;
    const rx = 8 + sr() * 30;
    const ry = 2 + sr() * 5;
    g.fillStyle = sr() < 0.5 ? "#e8eefc" : "#d4dcf0";
    for (let dy = -Math.floor(ry); dy <= ry; dy++) {
      const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
      g.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1);
    }
  }
  rect(g, 0, 0, STAGE_W, 3, "#eef3ff");
  rect(g, 0, 3, STAGE_W, 2, "#b9c2dc");
  // bordo davanti (marciapiede)
  rect(g, 0, ZMAX + 8, STAGE_W, h, "#3e3b4c");
  rect(g, 0, ZMAX + 8, STAGE_W, 2, "#eef3ff");
  ground = c;
}

export function buildStage() {
  seed = 7;
  buildSky();
  buildFar();
  buildMid();
  buildBack();
  buildGround();
}

function bulbs(g: CanvasRenderingContext2D, list: Bulb[], ox: number, t: number, minX: number, maxX: number, size = 2) {
  for (const b of list) {
    const x = Math.round(b.x - ox);
    if (x < minX || x > maxX) continue;
    const on = Math.sin(t * 0.05 + b.ph) > -0.4;
    g.fillStyle = on ? BULB_COLS[(b.col + Math.floor(t / 40)) % 5] : "#3a3550";
    g.fillRect(x, Math.round(b.y), size, size);
  }
}

export function drawStage(g: CanvasRenderingContext2D, camX: number, t: number) {
  g.drawImage(sky, 0, 0);
  g.drawImage(far, -Math.round(camX * FAR_K), 0);
  const mx = Math.round(camX * MID_K);
  g.drawImage(mid, -mx, 0);
  bulbs(g, midBulbs, mx, t, -2, W + 2);
  g.drawImage(back, -Math.round(camX), 0);
  bulbs(g, backBulbs, Math.round(camX), t, -2, W + 2);
  bulbs(g, treeBulbs, Math.round(camX), t, -2, W + 2);
  // stella in cima all'albero
  const sx = TREE_X - Math.round(camX);
  if (sx > -20 && sx < W + 20) {
    const pulse = Math.sin(t * 0.08) > 0 ? "#fff3a0" : "#ffd23f";
    g.fillStyle = pulse;
    g.fillRect(sx - 1, FLOOR - 160, 3, 11);
    g.fillRect(sx - 5, FLOOR - 156, 11, 3);
    g.fillRect(sx - 3, FLOOR - 158, 7, 7);
  }
  g.drawImage(ground, -Math.round(camX), FLOOR);
}

// neve che cade, in primo piano
const flakes = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 0.3 + Math.random() * 0.7, s: Math.random() < 0.2 ? 2 : 1, ph: Math.random() * 6 }));
export function drawSnow(g: CanvasRenderingContext2D, camX: number, t: number, wind = 0) {
  g.fillStyle = "#f4f7ff";
  for (const f of flakes) {
    f.y += f.v;
    f.x += Math.sin(t * 0.02 + f.ph) * 0.3 + wind;
    if (f.y > H) {
      f.y = -4;
      f.x = Math.random() * W;
    }
    const x = (((f.x - camX * 0.2 * f.v) % W) + W) % W;
    g.fillRect(Math.round(x), Math.round(f.y), f.s, f.s);
  }
}
