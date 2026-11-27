// Il cortile del dojo, disegnato nel codice a strati con parallasse: cielo al tramonto e montagne lontane,
// bambù e ciliegi in fiore, il dojo con il torii rosso, lanterne che dondolano, petali che cadono.
// Gli strati fissi si disegnano una volta sola a risoluzione doppia, le cose che si muovono a ogni frame.
import { FLOOR, H, STAGE_W, W, ZMAX } from "./config";
import { OUT } from "./puppet";

const RES = 2;
let seed = 7;
const sr = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const TAU = Math.PI * 2;

type Layer = { c: HTMLCanvasElement; w: number; h: number };
function layer(w: number, h: number): { L: Layer; g: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * RES);
  c.height = Math.ceil(h * RES);
  const g = c.getContext("2d")!;
  g.scale(RES, RES);
  return { L: { c, w, h }, g };
}
function put(g: CanvasRenderingContext2D, L: Layer, x: number, y: number) {
  g.drawImage(L.c, x, y, L.w, L.h);
}

let sky: Layer;
let far: Layer;
let mid: Layer;
let back: Layer;
let ground: Layer;
const MID_K = 0.55;
const FAR_K = 0.22;
const TORII_X = 500;
type Lantern = { x: number; y: number; ph: number; col: string; len: number };
const lanterns: Lantern[] = [];

function ell(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, col: string, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, TAU);
  g.fillStyle = col;
  g.fill();
}

function buildSky() {
  const { L, g } = layer(W, FLOOR);
  const gr = g.createLinearGradient(0, 0, 0, FLOOR);
  gr.addColorStop(0, "#8d93dc");
  gr.addColorStop(0.45, "#e8a9c8");
  gr.addColorStop(0.8, "#ffd2b4");
  gr.addColorStop(1, "#ffe6c4");
  g.fillStyle = gr;
  g.fillRect(0, 0, W, FLOOR);
  // sole grande e pallido
  const sun = g.createRadialGradient(330, 92, 10, 330, 92, 70);
  sun.addColorStop(0, "rgba(255,246,220,0.9)");
  sun.addColorStop(1, "rgba(255,246,220,0)");
  g.fillStyle = sun;
  g.fillRect(250, 20, 160, 150);
  ell(g, 330, 92, 30, 30, "#fff3d6");
  // stelline del primo crepuscolo
  for (let i = 0; i < 26; i++) ell(g, sr() * W, sr() * 50, 0.6, 0.6, "rgba(255,255,255,0.7)");
  // nuvole a fasce
  const cloud = (x: number, y: number, w: number, col: string) => {
    g.fillStyle = col;
    g.beginPath();
    g.roundRect(x, y, w, 7, 3.5);
    g.fill();
    for (let k = 0; k < 3; k++) ell(g, x + w * (0.25 + k * 0.25), y + 1, 6 + (k % 2) * 3, 5 + (k % 2) * 2, col);
  };
  cloud(250, 98, 110, "rgba(255,214,226,0.9)");
  cloud(300, 112, 80, "rgba(255,226,236,0.85)");
  cloud(40, 70, 90, "rgba(255,236,244,0.7)");
  cloud(150, 40, 60, "rgba(255,236,244,0.55)");
  sky = L;
}

function buildFar() {
  const w = Math.ceil((STAGE_W - W) * FAR_K + W) + 20;
  const { L, g } = layer(w, FLOOR);
  // montagne a strati
  const ridge = (base: number, amp: number, col: string, step: number, ph: number) => {
    g.beginPath();
    g.moveTo(0, FLOOR);
    for (let x = 0; x <= w + step; x += step) g.lineTo(x, base - Math.abs(Math.sin(x * 0.012 + ph)) * amp - Math.sin(x * 0.031 + ph * 2) * amp * 0.25);
    g.lineTo(w, FLOOR);
    g.closePath();
    g.fillStyle = col;
    g.fill();
  };
  // il monte grande innevato
  const mx = w * 0.4;
  g.beginPath();
  g.moveTo(mx - 170, FLOOR - 40);
  g.quadraticCurveTo(mx - 60, FLOOR - 120, mx - 18, FLOOR - 158);
  g.lineTo(mx + 18, FLOOR - 158);
  g.quadraticCurveTo(mx + 60, FLOOR - 120, mx + 170, FLOOR - 40);
  g.closePath();
  g.fillStyle = "#a993d6";
  g.fill();
  g.beginPath();
  g.moveTo(mx - 46, FLOOR - 128);
  g.lineTo(mx - 18, FLOOR - 158);
  g.lineTo(mx + 18, FLOOR - 158);
  g.lineTo(mx + 46, FLOOR - 128);
  for (let k = 0; k < 6; k++) g.lineTo(mx + 46 - k * 18.4, FLOOR - 128 + (k % 2 ? 9 : 0));
  g.closePath();
  g.fillStyle = "#fbf3ff";
  g.fill();
  ridge(FLOOR - 52, 40, "#b8a2df", 6, 1);
  ridge(FLOOR - 30, 28, "#c7b0e4", 5, 3);
  // pagoda lontana sulla collina
  const pg = (px: number, py: number, sc: number) => {
    g.fillStyle = "#9b83c9";
    for (let i = 0; i < 4; i++) {
      const ww = (26 - i * 4) * sc;
      const yy = py - i * 11 * sc;
      g.beginPath();
      g.moveTo(px - ww, yy);
      g.quadraticCurveTo(px - ww * 0.6, yy - 3 * sc, px - ww * 0.45, yy - 5 * sc);
      g.lineTo(px + ww * 0.45, yy - 5 * sc);
      g.quadraticCurveTo(px + ww * 0.6, yy - 3 * sc, px + ww, yy);
      g.closePath();
      g.fill();
      g.fillRect(px - ww * 0.4, yy - 1, ww * 0.8, 6 * sc);
    }
    g.fillRect(px - 0.8 * sc, py - 54 * sc, 1.6 * sc, 12 * sc);
  };
  pg(w * 0.78, FLOOR - 62, 1);
  pg(w * 0.12, FLOOR - 46, 0.7);
  // nebbiolina
  const mist = g.createLinearGradient(0, FLOOR - 50, 0, FLOOR);
  mist.addColorStop(0, "rgba(255,230,240,0)");
  mist.addColorStop(1, "rgba(255,230,240,0.7)");
  g.fillStyle = mist;
  g.fillRect(0, FLOOR - 50, w, 50);
  far = L;
}

function bamboo(g: CanvasRenderingContext2D, x: number, top: number, wdt: number, col: string) {
  g.fillStyle = col;
  g.beginPath();
  g.roundRect(x, top, wdt, FLOOR - top, wdt / 2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.18)";
  g.fillRect(x + wdt * 0.2, top, wdt * 0.22, FLOOR - top);
  g.fillStyle = "rgba(30,60,30,0.35)";
  for (let y = top + 10 + sr() * 10; y < FLOOR; y += 18 + sr() * 6) g.fillRect(x - 0.5, y, wdt + 1, 1.2);
  // foglie
  for (let k = 0; k < 4; k++) {
    const ly = top + 8 + sr() * 70;
    const d = sr() < 0.5 ? -1 : 1;
    for (let j = 0; j < 3; j++) ell(g, x + wdt / 2 + d * (6 + j * 3), ly + j * 2, 7, 1.6, j % 2 ? "#5fa860" : "#76bd6c", d * (0.4 + j * 0.15));
  }
}

function sakura(g: CanvasRenderingContext2D, x: number, base: number, sc: number) {
  // tronco e rami
  g.strokeStyle = "#5a3a40";
  g.lineCap = "round";
  g.lineWidth = 7 * sc;
  g.beginPath();
  g.moveTo(x, base);
  g.quadraticCurveTo(x - 6 * sc, base - 40 * sc, x + 4 * sc, base - 70 * sc);
  g.stroke();
  g.lineWidth = 3.4 * sc;
  for (const [dx, dy] of [
    [-34, -84],
    [30, -92],
    [-10, -104],
  ]) {
    g.beginPath();
    g.moveTo(x + 2 * sc, base - 62 * sc);
    g.quadraticCurveTo(x + dx * 0.4 * sc, base + (dy + 10) * sc, x + dx * sc, base + dy * sc);
    g.stroke();
  }
  // chioma a nuvole rosa
  const blobs: [number, number, number][] = [];
  for (let i = 0; i < 26; i++) {
    const a = sr() * TAU;
    const r = sr();
    blobs.push([x + Math.cos(a) * 44 * r * sc, base - 94 * sc + Math.sin(a) * 26 * r * sc, (9 + sr() * 8) * sc]);
  }
  for (const [bx, by, r] of blobs) ell(g, bx, by + 3 * sc, r, r * 0.9, "#e98fb0");
  for (const [bx, by, r] of blobs) ell(g, bx, by, r * 0.92, r * 0.84, "#ffb3cc");
  for (const [bx, by, r] of blobs) if (sr() < 0.5) ell(g, bx - r * 0.25, by - r * 0.3, r * 0.45, r * 0.35, "#ffd6e4");
}

function buildMid() {
  const w = Math.ceil((STAGE_W - W) * MID_K + W) + 40;
  const { L, g } = layer(w, FLOOR);
  // collina
  g.beginPath();
  g.moveTo(0, FLOOR);
  for (let x = 0; x <= w; x += 8) g.lineTo(x, FLOOR - 34 - Math.sin(x * 0.01) * 10 - Math.sin(x * 0.027) * 6);
  g.lineTo(w, FLOOR);
  g.closePath();
  g.fillStyle = "#9fc58c";
  g.fill();
  // boschetti di bambù e ciliegi alternati
  let x = -10;
  let i = 0;
  while (x < w) {
    if (i % 3 === 1) {
      sakura(g, x + 40, FLOOR - 30, 0.9 + sr() * 0.2);
      x += 100;
    } else {
      const n = 5 + Math.floor(sr() * 4);
      for (let k = 0; k < n; k++) bamboo(g, x + k * 9 + sr() * 4, 30 + sr() * 50, 4 + sr() * 2, k % 2 ? "#6aa65c" : "#7fb86a");
      x += n * 9 + 30;
    }
    i++;
  }
  const mist = g.createLinearGradient(0, FLOOR - 40, 0, FLOOR);
  mist.addColorStop(0, "rgba(255,235,240,0)");
  mist.addColorStop(1, "rgba(255,235,240,0.5)");
  g.fillStyle = mist;
  g.fillRect(0, FLOOR - 40, w, 40);
  mid = L;
}

function torii(g: CanvasRenderingContext2D, x: number) {
  const top = FLOOR - 150;
  const red = "#e0483e";
  const dark = "#2e1d2c";
  // pilastri
  for (const d of [-1, 1]) {
    g.fillStyle = OUT;
    g.fillRect(x + d * 46 - 6, top + 20, 12, FLOOR - top - 20);
    g.fillStyle = red;
    g.fillRect(x + d * 46 - 5, top + 21, 10, FLOOR - top - 22);
    g.fillStyle = "rgba(255,255,255,0.18)";
    g.fillRect(x + d * 46 - 3, top + 21, 2.5, FLOOR - top - 22);
    g.fillStyle = dark;
    g.fillRect(x + d * 46 - 7, FLOOR - 12, 14, 12);
  }
  // nuki (trave bassa)
  g.fillStyle = OUT;
  g.fillRect(x - 64, top + 34, 128, 9);
  g.fillStyle = red;
  g.fillRect(x - 63, top + 35, 126, 7);
  // kasagi (trave alta curva)
  g.beginPath();
  g.moveTo(x - 80, top - 4);
  g.quadraticCurveTo(x, top + 8, x + 80, top - 4);
  g.lineTo(x + 76, top + 6);
  g.quadraticCurveTo(x, top + 16, x - 76, top + 6);
  g.closePath();
  g.fillStyle = dark;
  g.fill();
  g.beginPath();
  g.moveTo(x - 70, top + 6);
  g.quadraticCurveTo(x, top + 16, x + 70, top + 6);
  g.lineTo(x + 68, top + 15);
  g.quadraticCurveTo(x, top + 24, x - 68, top + 15);
  g.closePath();
  g.fillStyle = red;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = OUT;
  g.stroke();
  // targa
  g.fillStyle = OUT;
  g.fillRect(x - 9, top + 17, 18, 18);
  g.fillStyle = "#2e1d2c";
  g.fillRect(x - 8, top + 18, 16, 16);
  g.strokeStyle = "#f4c542";
  g.lineWidth = 1;
  g.strokeRect(x - 6, top + 20, 12, 12);
  ell(g, x, top + 26, 3, 3, "#f4c542");
}

function dojo(g: CanvasRenderingContext2D, x0: number, x1: number) {
  const roofY = FLOOR - 110;
  const wallTop = roofY + 22;
  // muro bianco con travi
  g.fillStyle = "#f6ecdc";
  g.fillRect(x0, wallTop, x1 - x0, FLOOR - wallTop);
  g.fillStyle = "#7a4a3a";
  g.fillRect(x0, wallTop, x1 - x0, 4);
  g.fillRect(x0, FLOOR - 18, x1 - x0, 4);
  g.fillRect(x0, wallTop + 34, x1 - x0, 3);
  for (let x = x0; x <= x1; x += 44) g.fillRect(x - 2, wallTop, 4, FLOOR - wallTop);
  // shoji illuminati
  for (let x = x0 + 6; x + 32 < x1; x += 44) {
    g.fillStyle = "#5a3a2e";
    g.fillRect(x + 2, wallTop + 40, 32, FLOOR - wallTop - 60);
    g.fillStyle = sr() < 0.7 ? "#ffe7b8" : "#f3e4cc";
    g.fillRect(x + 3.5, wallTop + 41.5, 29, FLOOR - wallTop - 63);
    g.fillStyle = "rgba(90,58,46,0.6)";
    for (let k = 1; k < 4; k++) g.fillRect(x + 3.5 + k * 7.25 - 0.4, wallTop + 41.5, 0.8, FLOOR - wallTop - 63);
    for (let k = 1; k < 5; k++) g.fillRect(x + 3.5, wallTop + 41.5 + k * ((FLOOR - wallTop - 63) / 5) - 0.4, 29, 0.8);
    // finestrella alta rotonda
    ell(g, x + 18, wallTop + 18, 8, 8, "#5a3a2e");
    ell(g, x + 18, wallTop + 18, 6.6, 6.6, "#ffe7b8");
    g.fillStyle = "rgba(90,58,46,0.6)";
    g.fillRect(x + 11.5, wallTop + 17.6, 13, 0.8);
    g.fillRect(x + 17.6, wallTop + 11.5, 0.8, 13);
  }
  // veranda di legno
  g.fillStyle = "#a8764e";
  g.fillRect(x0 - 4, FLOOR - 14, x1 - x0 + 8, 14);
  g.fillStyle = "#8a5a3a";
  for (let x = x0; x < x1; x += 10) g.fillRect(x, FLOOR - 14, 1, 14);
  g.fillStyle = "#c48e60";
  g.fillRect(x0 - 4, FLOOR - 14, x1 - x0 + 8, 2.5);
  // tetto a tegole con le punte all'insù
  g.beginPath();
  g.moveTo(x0 - 20, roofY + 22);
  g.quadraticCurveTo(x0 - 6, roofY + 18, x0 + 6, roofY + 4);
  g.lineTo(x1 - 6, roofY + 4);
  g.quadraticCurveTo(x1 + 6, roofY + 18, x1 + 20, roofY + 22);
  g.lineTo(x1 + 18, roofY + 26);
  g.lineTo(x0 - 18, roofY + 26);
  g.closePath();
  g.fillStyle = "#4a4f6e";
  g.fill();
  g.lineWidth = 1.2;
  g.strokeStyle = OUT;
  g.stroke();
  g.strokeStyle = "rgba(255,255,255,0.15)";
  g.lineWidth = 1;
  for (let x = x0; x < x1; x += 6) {
    g.beginPath();
    g.moveTo(x, roofY + 6);
    g.lineTo(x - 2, roofY + 24);
    g.stroke();
  }
  g.fillStyle = "#363a55";
  g.fillRect(x0 + 4, roofY - 2, x1 - x0 - 8, 7);
  ell(g, x0 + 6, roofY + 1, 4, 4, "#f4c542");
  ell(g, x1 - 6, roofY + 1, 4, 4, "#f4c542");
  // lanterne sotto la gronda
  for (let x = x0 + 26; x < x1 - 10; x += 88) lanterns.push({ x, y: roofY + 26, ph: sr() * 6, col: sr() < 0.6 ? "#ff6b5a" : "#fff1d6", len: 8 + sr() * 4 });
}

function stoneLantern(g: CanvasRenderingContext2D, x: number) {
  const b = FLOOR;
  const st = "#a8a2b8";
  const dk = "#7d7792";
  const R = (xx: number, yy: number, w: number, h: number, c: string) => {
    g.fillStyle = OUT;
    g.fillRect(x + xx - 0.8, b + yy - 0.8, w + 1.6, h + 1.6);
    g.fillStyle = c;
    g.fillRect(x + xx, b + yy, w, h);
  };
  R(-9, -6, 18, 6, dk);
  R(-3, -26, 6, 20, st);
  R(-8, -32, 16, 6, dk);
  R(-6, -44, 12, 12, st);
  g.fillStyle = "#ffd88a";
  g.fillRect(x - 3, b - 41, 6, 6);
  g.beginPath();
  g.moveTo(x - 13, b - 44);
  g.quadraticCurveTo(x, b - 56, x + 13, b - 44);
  g.closePath();
  g.fillStyle = dk;
  g.fill();
  g.lineWidth = 0.8;
  g.strokeStyle = OUT;
  g.stroke();
  ell(g, x, b - 53, 2.4, 2.4, st);
}

function buildBack() {
  const { L, g } = layer(STAGE_W, FLOOR + 4);
  // il dojo ai due lati, il torii in mezzo con il passaggio aperto sul boschetto
  dojo(g, 10, TORII_X - 96);
  dojo(g, TORII_X + 96, STAGE_W - 10);
  // gradini davanti al passaggio
  g.fillStyle = "#c9b79c";
  g.fillRect(TORII_X - 60, FLOOR - 8, 120, 8);
  g.fillStyle = "#b5a084";
  g.fillRect(TORII_X - 60, FLOOR - 8, 120, 1.5);
  torii(g, TORII_X);
  for (const x of [TORII_X - 90, TORII_X + 90, 60, STAGE_W - 60]) stoneLantern(g, x);
  // cespugli tondi davanti al muro
  for (let x = 30; x < STAGE_W; x += 70 + sr() * 50) {
    if (Math.abs(x - TORII_X) < 110) continue;
    for (let k = 0; k < 3; k++) ell(g, x + k * 7, FLOOR - 5 - (k % 2) * 3, 8, 6, k % 2 ? "#6aa65c" : "#5a9450");
    if (sr() < 0.5) for (let k = 0; k < 4; k++) ell(g, x + sr() * 14, FLOOR - 7 - sr() * 5, 1.4, 1.4, "#ffb3cc");
  }
  back = L;
}

function buildGround() {
  const h = H - FLOOR;
  const { L, g } = layer(STAGE_W, h);
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, "#ead3b2");
  gr.addColorStop(1, "#f4e2c4");
  g.fillStyle = gr;
  g.fillRect(0, 0, STAGE_W, h);
  // sabbia rastrellata ai lati, lastre di pietra al centro (prospettiva finta: file più fitte in fondo)
  g.strokeStyle = "rgba(170,130,90,0.25)";
  g.lineWidth = 0.7;
  for (let y = 4; y < ZMAX + 4; y += 3 + (y / h) * 5) {
    g.beginPath();
    for (let x = 0; x <= STAGE_W; x += 10) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 0.6);
    g.stroke();
  }
  let y = 6;
  let row = 0;
  while (y < ZMAX + 4) {
    const rh = 6 + Math.floor((y / h) * 10);
    const sw = 24 + Math.floor((y / h) * 18);
    const off = row % 2 ? sw / 2 : 0;
    for (let x = -off; x < STAGE_W; x += sw) {
      const v = 0.92 + sr() * 0.12;
      const base = [0xd8, 0xcf, 0xc6];
      g.fillStyle = `rgb(${Math.round(base[0] * v)},${Math.round(base[1] * v)},${Math.round(base[2] * v + 6)})`;
      g.beginPath();
      g.roundRect(x + 1, y + 1, sw - 2, rh - 2, 2);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.25)";
      g.fillRect(x + 2, y + 1.2, sw - 4, 1);
    }
    y += rh;
    row++;
  }
  // muschio e petali sparsi
  for (let i = 0; i < 90; i++) {
    const px = sr() * STAGE_W;
    const py = 4 + sr() * (ZMAX + 2);
    if (sr() < 0.25) ell(g, px, py, 3 + sr() * 4, 1 + sr() * 1.4, "rgba(110,160,90,0.35)");
    else ell(g, px, py, 1.6, 0.9, sr() < 0.5 ? "#ffb3cc" : "#ffd6e4", sr() * 3);
  }
  // ombra del muro in fondo
  const sh = g.createLinearGradient(0, 0, 0, 10);
  sh.addColorStop(0, "rgba(80,50,60,0.25)");
  sh.addColorStop(1, "rgba(80,50,60,0)");
  g.fillStyle = sh;
  g.fillRect(0, 0, STAGE_W, 10);
  // bordo davanti: pedana di legno
  g.fillStyle = "#9a6a44";
  g.fillRect(0, ZMAX + 10, STAGE_W, h);
  g.fillStyle = "#b98458";
  g.fillRect(0, ZMAX + 10, STAGE_W, 3);
  g.fillStyle = "rgba(60,30,20,0.4)";
  for (let x = 0; x < STAGE_W; x += 26) g.fillRect(x, ZMAX + 13, 1, h);
  ground = L;
}

export function buildStage() {
  seed = 7;
  lanterns.length = 0;
  buildSky();
  buildFar();
  buildMid();
  buildBack();
  buildGround();
}

function drawLanterns(g: CanvasRenderingContext2D, camX: number, t: number) {
  for (const l of lanterns) {
    const x0 = l.x - camX;
    if (x0 < -20 || x0 > W + 20) continue;
    const sw = Math.sin(t * 0.03 + l.ph) * 0.12;
    const x = x0 + Math.sin(sw) * l.len;
    const y = l.y + Math.cos(sw) * l.len;
    g.strokeStyle = OUT;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(x0, l.y);
    g.lineTo(x, y);
    g.stroke();
    const glow = 0.25 + 0.08 * Math.sin(t * 0.13 + l.ph * 3);
    ell(g, x, y + 8, 16, 16, `rgba(255,200,120,${glow})`);
    g.save();
    g.translate(x, y + 8);
    g.rotate(sw);
    g.fillStyle = OUT;
    g.fillRect(-4, -9.5, 8, 2.5);
    g.fillRect(-4, 7, 8, 2.5);
    g.beginPath();
    g.ellipse(0, 0, 7, 8.4, 0, 0, TAU);
    g.fillStyle = l.col;
    g.fill();
    g.lineWidth = 0.9;
    g.strokeStyle = OUT;
    g.stroke();
    g.strokeStyle = "rgba(46,29,44,0.3)";
    g.lineWidth = 0.5;
    for (const k of [-4, 0, 4]) {
      g.beginPath();
      g.ellipse(0, k, 6.6 * Math.sqrt(1 - (k * k) / 70), 1, 0, 0, Math.PI);
      g.stroke();
    }
    ell(g, -2.4, -2.6, 1.6, 2.6, "rgba(255,255,255,0.45)");
    g.restore();
  }
}

export function drawStage(g: CanvasRenderingContext2D, camX: number, t: number) {
  put(g, sky, 0, 0);
  put(g, far, -camX * FAR_K, 0);
  put(g, mid, -camX * MID_K, 0);
  put(g, back, -camX, 0);
  drawLanterns(g, camX, t);
  put(g, ground, -camX, FLOOR);
}

// petali che cadono, in primo piano
const petals = Array.from({ length: 46 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 0.25 + Math.random() * 0.5, s: 1.4 + Math.random() * 1.6, ph: Math.random() * 6, rot: Math.random() * 6 }));
export function drawPetals(g: CanvasRenderingContext2D, camX: number, t: number) {
  for (const p of petals) {
    p.y += p.v;
    p.x += Math.sin(t * 0.02 + p.ph) * 0.35 - 0.15;
    p.rot += 0.03;
    if (p.y > H + 4) {
      p.y = -4;
      p.x = Math.random() * W;
    }
    const x = (((p.x - camX * 0.3 * p.v) % (W + 10)) + W + 10) % (W + 10) - 5;
    g.beginPath();
    g.ellipse(x, p.y, p.s, p.s * 0.55 * Math.abs(Math.cos(p.rot)) + 0.3, p.rot * 0.5, 0, TAU);
    g.fillStyle = p.s > 2.4 ? "#ffc2d6" : "#ffd6e4";
    g.fill();
  }
}
