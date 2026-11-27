// Pupazzi in pixel art disegnati nel codice: uno scheletro (bacino, busto, testa, due braccia, due gambe)
// messo in posa ad angoli e "timbrato" pixel per pixel con contorno scuro. Così ogni personaggio ha
// tutte le animazioni che servono (camminata, corsa, pugni, salto, caduta, mosse speciali) senza sprite sheet.

export type Head = "scarf" | "cone" | "bun" | "toque" | "santa" | "elf" | "antlers" | "beanie" | "hair";
export type Prop = "broom" | "pin" | "spatula" | "none";

export type Look = {
  skin: string;
  hair: string;
  top: string;
  legs: string;
  shoes: string;
  head: Head;
  hat?: string;
  hat2?: string;
  beard?: string;
  mustache?: string;
  glasses?: boolean;
  bigNose?: boolean;
  skirt?: string;
  apron?: string;
  vest?: string;
  belt?: string;
  prop?: Prop;
  bagpipe?: boolean;
  sack?: boolean;
  scarf2?: string; // sciarpa al collo
  build?: number; // larghezza del busto
};

type V2 = [number, number];
export type Pose = {
  rot: number; // rotazione di tutto il corpo attorno al bacino (gradi, + = in avanti)
  lean: number; // inclinazione del busto
  crouch: number; // quanto si abbassa il bacino
  aF: V2; // braccio davanti: spalla, gomito (gradi da "giù", + = in avanti)
  aB: V2;
  lF: V2; // gamba davanti: anca, ginocchio
  lB: V2;
  eyes?: number; // 0 normali, 1 KO (x), 2 chiusi
  lift?: number; // solleva tutto (salti nei disegni statici)
};

export const POSE_IDLE: Pose = { rot: 0, lean: 4, crouch: 1, aF: [35, 75], aB: [20, 70], lF: [12, -8], lB: [-10, -4] };

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const L = (x: number, y: number) => x + (y - x) * t;
  const L2 = (x: V2, y: V2): V2 => [L(x[0], y[0]), L(x[1], y[1])];
  return {
    rot: L(a.rot, b.rot),
    lean: L(a.lean, b.lean),
    crouch: L(a.crouch, b.crouch),
    aF: L2(a.aF, b.aF),
    aB: L2(a.aB, b.aB),
    lF: L2(a.lF, b.lF),
    lB: L2(a.lB, b.lB),
    eyes: t < 0.5 ? a.eyes : b.eyes,
    lift: L(a.lift ?? 0, b.lift ?? 0),
  };
}

const OUT = "#1a1420";
const D2R = Math.PI / 180;

const shadeCache = new Map<string, string>();
export function shade(hex: string, k: number): string {
  const key = hex + k;
  let v = shadeCache.get(key);
  if (v) return v;
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * k)));
  v = `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  shadeCache.set(key, v);
  return v;
}

function seg(g: CanvasRenderingContext2D, a: V2, b: V2, w: number, w2 = w) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const ww = Math.max(1, Math.round(w + (w2 - w) * t));
    g.fillRect(Math.round(a[0] + dx * t - ww / 2), Math.round(a[1] + dy * t - ww / 2), ww, ww);
  }
}
function oseg(g: CanvasRenderingContext2D, a: V2, b: V2, w: number, col: string, w2 = w) {
  g.fillStyle = OUT;
  seg(g, a, b, w + 2, w2 + 2);
  g.fillStyle = col;
  seg(g, a, b, w, w2);
}
export function disc(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const R = Math.max(0.5, r);
  for (let dy = -Math.floor(R); dy <= Math.floor(R); dy++) {
    const hw = Math.round(Math.sqrt(Math.max(0, R * R - dy * dy)));
    g.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2 || 1, 1);
  }
}
export function oval(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  for (let dy = -Math.floor(ry); dy <= Math.floor(ry); dy++) {
    const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
    g.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2 || 1, 1);
  }
}
function odisc(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, col: string) {
  g.fillStyle = OUT;
  disc(g, cx, cy, r + 1);
  g.fillStyle = col;
  disc(g, cx, cy, r);
}

/**
 * Disegna un pupazzo. (x, y) è il punto a terra sotto i piedi in coordinate schermo, face = 1 guarda a destra.
 * flash: lampo bianco quando viene colpito.
 */
export function drawPuppet(
  g: CanvasRenderingContext2D,
  look: Look,
  pose: Pose,
  x: number,
  y: number,
  face: number,
  s: number,
  flash = false,
) {
  const f = face;
  y -= (pose.lift ?? 0) * s;
  const hipLocal: V2 = [0, 18 - pose.crouch];
  const rot = pose.rot * D2R;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  // punto locale (avanti, su) -> schermo, ruotato attorno al bacino
  const P = (fw: number, up: number): V2 => {
    const dx = fw - hipLocal[0];
    const dy = up - hipLocal[1];
    const rx = dx * cr + dy * sr;
    const ry = -dx * sr + dy * cr;
    return [x + f * (hipLocal[0] + rx) * s, y - (hipLocal[1] + ry) * s];
  };
  const dir = (a: number, len: number): V2 => [Math.sin(a * D2R) * len, -Math.cos(a * D2R) * len];
  const L = (p: V2, a: number, len: number): V2 => {
    const d = dir(a, len);
    return [p[0] + d[0], p[1] + d[1]];
  };
  const lean = pose.lean;
  const hip = hipLocal;
  const sh: V2 = [hip[0] + Math.sin(lean * D2R) * 13, hip[1] + Math.cos(lean * D2R) * 13];
  const neck: V2 = [hip[0] + Math.sin(lean * D2R) * 19, hip[1] + Math.cos(lean * D2R) * 19];
  const kneeF = L(hip, pose.lF[0], 9);
  const footF = L(kneeF, pose.lF[0] + pose.lF[1], 9);
  const kneeB = L(hip, pose.lB[0], 9);
  const footB = L(kneeB, pose.lB[0] + pose.lB[1], 9);
  const elF = L(sh, pose.aF[0], 7);
  const hdF = L(elF, pose.aF[0] + pose.aF[1], 7);
  const elB = L(sh, pose.aB[0], 7);
  const hdB = L(elB, pose.aB[0] + pose.aB[1], 7);

  const W = (w: number) => Math.max(1, Math.round(w * s));
  const col = (c: string) => (flash ? "#ffffff" : c);
  const back = (c: string) => (flash ? "#e8e8f0" : shade(c, 0.72));

  // sacco sulla schiena (Babbi abusivi)
  if (look.sack) {
    const c = P(sh[0] - 5, sh[1] - 4);
    odisc(g, c[0], c[1], 7 * s, col("#8a5a2b"));
    g.fillStyle = col("#a8743a");
    disc(g, c[0] - f * 2 * s, c[1] - 2 * s, 3 * s);
  }

  // braccio dietro
  oseg(g, P(...sh), P(...elB), W(3), back(look.top));
  oseg(g, P(...elB), P(...hdB), W(3), back(look.top));
  g.fillStyle = back(look.skin);
  disc(g, P(...hdB)[0], P(...hdB)[1], 1.6 * s);

  // gambe
  const legCol = look.legs;
  oseg(g, P(...hip), P(...kneeB), W(4), back(legCol));
  oseg(g, P(...kneeB), P(...footB), W(4), back(legCol));
  oseg(g, P(...footB), P(footB[0] + 3, footB[1]), W(3), back(look.shoes));
  oseg(g, P(...hip), P(...kneeF), W(4), col(legCol));
  oseg(g, P(...kneeF), P(...footF), W(4), col(legCol));
  oseg(g, P(...footF), P(footF[0] + 3, footF[1]), W(3), col(look.shoes));

  // busto
  const bw = (look.build ?? 9) * s;
  oseg(g, P(hip[0], hip[1] + 1), P(...sh), bw, col(look.top), bw - 1);
  if (look.vest) {
    g.fillStyle = col(look.vest);
    seg(g, P(hip[0] - 1, hip[1] + 2), P(sh[0] - 1, sh[1] - 1), Math.max(1, bw - 3 * s));
    g.fillStyle = col(shade(look.vest, 0.85));
    for (let i = 0; i < 4; i++) {
      const p = P(hip[0] + (sh[0] - hip[0]) * (i / 4) - 2, hip[1] + 3 + (sh[1] - hip[1]) * (i / 4));
      g.fillRect(Math.round(p[0]), Math.round(p[1]), W(1), W(1));
    }
  }
  if (look.skirt) {
    const knees: V2 = [(kneeF[0] + kneeB[0]) / 2, Math.min(kneeF[1], kneeB[1]) - 1];
    oseg(g, P(hip[0], hip[1] + 2), P(...knees), W(9), col(look.skirt), W(13));
    g.fillStyle = col(shade(look.skirt, 0.8));
    seg(g, P(knees[0] - 4, knees[1] + 1), P(knees[0] + 4, knees[1] + 1), W(1));
  }
  if (look.apron) {
    const a = P(hip[0] + 2, hip[1] + 6);
    const b = P(hip[0] + 3, hip[1] - 8);
    g.fillStyle = col(look.apron);
    seg(g, a, b, W(5), W(7));
  }
  if (look.belt) {
    g.fillStyle = col(look.belt);
    seg(g, P(hip[0] - 4, hip[1] + 2), P(hip[0] + 4, hip[1] + 2), W(2));
    g.fillStyle = col("#f2c94c");
    const bk = P(hip[0] + 3, hip[1] + 2);
    g.fillRect(Math.round(bk[0] - s), Math.round(bk[1] - s), W(2), W(2));
  }
  if (look.scarf2) {
    g.fillStyle = col(look.scarf2);
    seg(g, P(neck[0] - 3, neck[1] - 1), P(neck[0] + 3, neck[1] - 1), W(3));
    seg(g, P(neck[0] - 3, neck[1] - 1), P(neck[0] - 6, neck[1] - 7), W(2));
  }

  // zampogna: otre sul petto, bordoni oltre la spalla
  if (look.bagpipe) {
    const bag = P(sh[0] + 3, sh[1] - 6);
    g.fillStyle = OUT;
    seg(g, bag, P(sh[0] - 6, sh[1] + 11), W(2) + 2);
    seg(g, bag, P(sh[0] - 2, sh[1] + 13), W(2) + 2);
    g.fillStyle = col("#5a3a22");
    seg(g, bag, P(sh[0] - 6, sh[1] + 11), W(2));
    seg(g, bag, P(sh[0] - 2, sh[1] + 13), W(2));
    g.fillStyle = col("#e8d9b0");
    const t1 = P(sh[0] - 6, sh[1] + 11);
    const t2 = P(sh[0] - 2, sh[1] + 13);
    g.fillRect(Math.round(t1[0] - s), Math.round(t1[1] - s), W(2), W(2));
    g.fillRect(Math.round(t2[0] - s), Math.round(t2[1] - s), W(2), W(2));
    odisc(g, bag[0], bag[1], 5 * s, col("#c9b28a"));
    g.fillStyle = col("#a88f66");
    disc(g, bag[0] + f * s, bag[1] + 2 * s, 2.5 * s);
  }

  // testa
  const hc = P(neck[0] + 0.5, neck[1] + 5);
  drawHead(g, look, hc[0], hc[1], f, s, pose.eyes ?? 0, flash);

  // braccio davanti + oggetto in mano
  oseg(g, P(...sh), P(...elF), W(3), col(look.top));
  const hd = P(...hdF);
  const el = P(...elF);
  if (look.prop && look.prop !== "none") drawProp(g, look.prop, el, hd, s, flash);
  oseg(g, el, hd, W(3), col(look.top));
  g.fillStyle = OUT;
  disc(g, hd[0], hd[1], 2.2 * s);
  g.fillStyle = col(look.skin);
  disc(g, hd[0], hd[1], 1.6 * s);
  return { hand: hd, head: hc };
}

function drawProp(g: CanvasRenderingContext2D, prop: Prop, el: V2, hd: V2, s: number, flash: boolean) {
  let vx = hd[0] - el[0];
  let vy = hd[1] - el[1];
  const len = Math.hypot(vx, vy) || 1;
  vx /= len;
  vy /= len;
  const at = (k: number): V2 => [hd[0] + vx * k * s, hd[1] + vy * k * s];
  const c = (h: string) => (flash ? "#ffffff" : h);
  const W = (w: number) => Math.max(1, Math.round(w * s));
  if (prop === "broom") {
    oseg(g, at(-9), at(15), W(2), c("#7a4a24"));
    const px = -vy;
    const py = vx;
    const e = at(15);
    const tip = at(23);
    g.fillStyle = OUT;
    seg(g, e, [tip[0] + px * 4 * s, tip[1] + py * 4 * s], W(2) + 1);
    seg(g, e, [tip[0] - px * 4 * s, tip[1] - py * 4 * s], W(2) + 1);
    seg(g, e, tip, W(4) + 1);
    g.fillStyle = c("#e0b450");
    seg(g, e, [tip[0] + px * 4 * s, tip[1] + py * 4 * s], W(2));
    seg(g, e, [tip[0] - px * 4 * s, tip[1] - py * 4 * s], W(2));
    seg(g, e, tip, W(4));
    g.fillStyle = c("#b4862e");
    seg(g, at(16), at(17), W(4));
  } else if (prop === "pin") {
    oseg(g, at(-3), at(11), W(4), c("#e8c48a"));
    g.fillStyle = c("#9a6b3a");
    seg(g, at(-5), at(-3), W(2));
    seg(g, at(11), at(13), W(2));
  } else if (prop === "spatula") {
    oseg(g, at(-2), at(8), W(2), c("#8a5a2b"));
    oseg(g, at(9), at(15), W(4), c("#c8ccd8"), W(5));
  }
}

function drawHead(g: CanvasRenderingContext2D, look: Look, hx: number, hy: number, f: number, s: number, eyes: number, flash: boolean) {
  const r = 5 * s;
  const c = (h: string) => (flash ? "#ffffff" : h);
  const W = (w: number) => Math.max(1, Math.round(w * s));
  const px = (dx: number, dy: number, w = 1, h = 1, col?: string) => {
    if (col) g.fillStyle = c(col);
    g.fillRect(Math.round(hx + f * dx * s - (f < 0 ? (w - 1) * s : 0)), Math.round(hy + dy * s), W(w), W(h));
  };
  // dietro la testa
  if (look.head === "scarf") {
    g.fillStyle = OUT;
    disc(g, hx - f * s, hy, r + 2 * s);
  }
  if (look.head === "bun") {
    g.fillStyle = OUT;
    disc(g, hx - f * 5 * s, hy - 4 * s, 3 * s);
    g.fillStyle = c(look.hair);
    disc(g, hx - f * 5 * s, hy - 4 * s, 2 * s);
  }
  odisc(g, hx, hy, r, c(look.skin));
  // capelli
  if (look.head === "hair" || look.head === "bun" || look.head === "beanie" || look.head === "antlers") {
    g.fillStyle = c(look.hair);
    for (let dy = -5; dy <= -1; dy++) {
      const hw = Math.round(Math.sqrt(25 - dy * dy));
      g.fillRect(Math.round(hx - hw * s), Math.round(hy + dy * s), Math.round(hw * 2 * s), W(1));
    }
    // nuca
    g.fillRect(Math.round(f > 0 ? hx - 5 * s : hx + 2 * s), Math.round(hy - 1 * s), W(3), W(4));
  }
  // occhi
  if (eyes === 1) {
    px(2, -2, 1, 1, OUT);
    px(4, -2, 1, 1);
    px(3, -1, 1, 1);
    px(2, 0, 1, 1);
    px(4, 0, 1, 1);
  } else if (eyes === 2) {
    px(2, -1, 2, 1, OUT);
  } else {
    px(2, -2, 1, 2, OUT);
    if (!look.glasses) px(1, -3, 2, 1, look.hair === "#f2f2f2" ? "#d8d8d8" : look.hair);
  }
  // naso
  if (look.bigNose) {
    px(4, -1, 3, 2, shade(look.skin, 0.85));
    px(5, 1, 1, 1, "#6b4a3a");
  } else px(5, -1, 1, 2, shade(look.skin, 0.82));
  if (look.glasses) {
    g.fillStyle = c("#2a2a2a");
    px(1, -3, 3, 1);
    px(1, -1, 3, 1);
    px(1, -3, 1, 3);
    px(3, -3, 1, 3);
    px(-3, -2, 4, 1);
  }
  if (look.beard) {
    g.fillStyle = OUT;
    oval(g, hx + f * 1.5 * s, hy + 4 * s, 4.5 * s, 4 * s);
    g.fillStyle = c(look.beard);
    oval(g, hx + f * 1.5 * s, hy + 4 * s, 3.5 * s, 3.2 * s);
    px(3, 1, 2, 1, "#c9877a");
  }
  if (look.mustache) {
    px(2, 1, 4, 1, look.mustache);
    px(5, 2, 1, 1);
  }
  // copricapi
  const hat = look.hat ?? "#c0392b";
  const hat2 = look.hat2 ?? "#f4f1ea";
  if (look.head === "santa") {
    g.fillStyle = OUT;
    seg(g, [hx, hy - 4 * s], [hx - f * 9 * s, hy - 7 * s], 9 * s + 2, 2 + 2);
    g.fillStyle = c(hat);
    seg(g, [hx, hy - 4 * s], [hx - f * 9 * s, hy - 7 * s], 9 * s, 2);
    g.fillStyle = OUT;
    g.fillRect(Math.round(hx - 6 * s), Math.round(hy - 4 * s), Math.round(12 * s), W(3) + 1);
    g.fillStyle = c(hat2);
    g.fillRect(Math.round(hx - 6 * s), Math.round(hy - 4 * s), Math.round(12 * s), W(2));
    g.fillStyle = c(hat2);
    disc(g, hx - f * 10 * s, hy - 7 * s, 2 * s);
  } else if (look.head === "elf") {
    g.fillStyle = OUT;
    seg(g, [hx, hy - 3 * s], [hx + f * 4 * s, hy - 13 * s], 10 * s + 2, 2 + 1);
    g.fillStyle = c(hat);
    seg(g, [hx, hy - 3 * s], [hx + f * 4 * s, hy - 13 * s], 10 * s, 2);
    g.fillStyle = c(hat2);
    g.fillRect(Math.round(hx - 5 * s), Math.round(hy - 3 * s), Math.round(10 * s), W(2));
    g.fillStyle = c("#f2c94c");
    disc(g, hx + f * 4 * s, hy - 13 * s, 1.3 * s);
    px(-6, -1, 2, 2, look.skin);
    px(-7, -3, 1, 2);
  } else if (look.head === "cone") {
    g.fillStyle = OUT;
    g.fillRect(Math.round(hx - 7 * s), Math.round(hy - 5 * s), Math.round(14 * s), W(2) + 1);
    seg(g, [hx, hy - 5 * s], [hx - f * s, hy - 13 * s], 8 * s + 2, 2 + 2);
    g.fillStyle = c(hat);
    g.fillRect(Math.round(hx - 7 * s), Math.round(hy - 5 * s), Math.round(14 * s), W(2) - 1 || 1);
    seg(g, [hx, hy - 5 * s], [hx - f * s, hy - 13 * s], 8 * s, 2);
    g.fillStyle = c(hat2);
    seg(g, [hx - 3 * s, hy - 7 * s], [hx + 3 * s, hy - 7 * s], W(1));
    seg(g, [hx - f * s, hy - 12 * s], [hx - f * 8 * s, hy - 5 * s], W(1));
    seg(g, [hx - f * s, hy - 12 * s], [hx - f * 6 * s, hy - 3 * s], W(1));
  } else if (look.head === "scarf") {
    g.fillStyle = c(hat);
    for (let dy = -6; dy <= 3; dy++) {
      const hw = Math.round(Math.sqrt(Math.max(0, 36 - dy * dy)));
      // dal retro fino a metà testa (sopra copre anche la fronte): la faccia resta scoperta
      const back = hw + 1;
      const front = dy < -2 ? hw : 0;
      const x0 = f > 0 ? hx - back * s : hx - front * s;
      g.fillRect(Math.round(x0), Math.round(hy + dy * s), Math.round((back + front) * s), W(1));
    }
    g.fillStyle = c(hat2);
    px(-5, -4, 1, 1);
    px(-3, -2, 1, 1);
    px(-4, 1, 1, 1);
    px(-1, -5, 1, 1);
    // nodo sotto il mento
    px(1, 4, 3, 2, hat);
    px(2, 6, 2, 2);
    px(-1, 2, 1, 2, look.hair);
    px(4, -4, 1, 1, "#8b5a3c");
  } else if (look.head === "toque") {
    g.fillStyle = OUT;
    g.fillRect(Math.round(hx - 5 * s) - 1, Math.round(hy - 11 * s), Math.round(10 * s) + 2, Math.round(8 * s) + 1);
    disc(g, hx - f * s, hy - 12 * s, 6 * s + 1);
    g.fillStyle = c("#ffffff");
    g.fillRect(Math.round(hx - 5 * s), Math.round(hy - 11 * s), Math.round(10 * s), Math.round(7 * s));
    disc(g, hx - f * s, hy - 12 * s, 6 * s);
    g.fillStyle = c("#dfe3ea");
    g.fillRect(Math.round(hx - 5 * s), Math.round(hy - 6 * s), Math.round(10 * s), W(2));
    px(-3, -14, 2, 1);
    px(1, -15, 2, 1);
  } else if (look.head === "beanie") {
    g.fillStyle = OUT;
    disc(g, hx, hy - 3 * s, 5.5 * s + 1);
    g.fillStyle = c(hat);
    disc(g, hx, hy - 3 * s, 5.5 * s);
    g.fillStyle = c(hat2);
    g.fillRect(Math.round(hx - 6 * s), Math.round(hy - 2 * s), Math.round(12 * s), W(2));
    disc(g, hx - f * s, hy - 9 * s, 2 * s);
  } else if (look.head === "antlers") {
    g.fillStyle = OUT;
    const ant = (sx: number) => {
      seg(g, [hx + sx * s, hy - 4 * s], [hx + (sx - f * 2) * s, hy - 12 * s], W(2) + 2);
      seg(g, [hx + (sx - f) * s, hy - 8 * s], [hx + (sx + f * 3) * s, hy - 11 * s], W(1) + 2);
    };
    ant(-1);
    ant(3);
    g.fillStyle = c("#8b5a2b");
    const ant2 = (sx: number) => {
      seg(g, [hx + sx * s, hy - 4 * s], [hx + (sx - f * 2) * s, hy - 12 * s], W(2));
      seg(g, [hx + (sx - f) * s, hy - 8 * s], [hx + (sx + f * 3) * s, hy - 11 * s], W(1));
    };
    ant2(-1);
    ant2(3);
    px(-5, -4, 10, 1, hat);
    px(5, -1, 2, 2, "#c0392b");
  }
}

/** Il Gonfiabilone: Babbo Natale gonfiabile gigante. puff = quanto è gonfio (1 pieno, 0.5 sgonfio). */
export function drawInflatable(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  face: number,
  s: number,
  t: number,
  puff: number,
  squash: number,
  flash: boolean,
  ko: boolean,
) {
  const c = (h: string) => (flash ? "#ffffff" : h);
  const f = face;
  const wob = Math.sin(t * 0.12) * 1.5;
  const rx = 21 * s * puff * (1 + squash * 0.25);
  const ry = 24 * s * puff * (1 - squash * 0.2);
  const cy = y - ry - 6 * s;
  // piedi
  g.fillStyle = OUT;
  oval(g, x - 9 * s, y - 3 * s, 7 * s + 1, 4 * s + 1);
  oval(g, x + 9 * s, y - 3 * s, 7 * s + 1, 4 * s + 1);
  g.fillStyle = c("#1c1c24");
  oval(g, x - 9 * s, y - 3 * s, 7 * s, 4 * s);
  oval(g, x + 9 * s, y - 3 * s, 7 * s, 4 * s);
  // pancione
  g.fillStyle = OUT;
  oval(g, x, cy, rx + 2, ry + 2);
  g.fillStyle = c("#d42f2f");
  oval(g, x, cy, rx, ry);
  g.fillStyle = c("#b02222");
  oval(g, x - f * rx * 0.35, cy + ry * 0.2, rx * 0.55, ry * 0.7);
  g.fillStyle = c("#e84848");
  oval(g, x + f * rx * 0.25, cy - ry * 0.25, rx * 0.5, ry * 0.5);
  // pelliccia e cintura
  g.fillStyle = c("#f4f1ea");
  g.fillRect(Math.round(x - 3 * s), Math.round(cy - ry), Math.round(6 * s), Math.round(ry * 2));
  g.fillStyle = OUT;
  g.fillRect(Math.round(x - rx), Math.round(cy + ry * 0.25), Math.round(rx * 2), Math.round(6 * s));
  g.fillStyle = c("#2a2a30");
  g.fillRect(Math.round(x - rx + 1), Math.round(cy + ry * 0.25 + 1), Math.round(rx * 2 - 2), Math.round(6 * s - 2));
  g.fillStyle = c("#f2c94c");
  g.fillRect(Math.round(x - 4 * s), Math.round(cy + ry * 0.25), Math.round(8 * s), Math.round(6 * s));
  g.fillStyle = c("#2a2a30");
  g.fillRect(Math.round(x - 2 * s), Math.round(cy + ry * 0.25 + 2 * s), Math.round(4 * s), Math.round(2 * s));
  // riflesso da plastica
  g.fillStyle = c("rgba(255,255,255,0.55)");
  oval(g, x + f * rx * 0.45, cy - ry * 0.5, rx * 0.12, ry * 0.2);
  // braccini
  const arm = Math.sin(t * 0.2) * 4;
  for (const side of [-1, 1]) {
    const ax = x + side * (rx - 2 * s);
    const ay = cy - ry * 0.2 + side * arm * s * 0.5;
    g.fillStyle = OUT;
    oval(g, ax + side * 5 * s, ay, 7 * s + 1, 5 * s + 1);
    g.fillStyle = c("#d42f2f");
    oval(g, ax + side * 5 * s, ay, 7 * s, 5 * s);
    g.fillStyle = OUT;
    disc(g, ax + side * 12 * s, ay + 1 * s, 4 * s + 1);
    g.fillStyle = c("#f4f1ea");
    disc(g, ax + side * 12 * s, ay + 1 * s, 4 * s);
  }
  // testa
  const hy = cy - ry - 7 * s + wob;
  const hx = x + f * 2 * s;
  g.fillStyle = OUT;
  disc(g, hx, hy, 10 * s + 1);
  g.fillStyle = c("#f1c6a6");
  disc(g, hx, hy, 10 * s);
  // barba
  g.fillStyle = OUT;
  oval(g, hx + f * 1 * s, hy + 7 * s, 10 * s + 1, 8 * s + 1);
  g.fillStyle = c("#f4f1ea");
  oval(g, hx + f * 1 * s, hy + 7 * s, 10 * s, 8 * s);
  g.fillStyle = c("#dcd8cf");
  oval(g, hx + f * 1 * s, hy + 11 * s, 6 * s, 3 * s);
  // occhi e bocca
  g.fillStyle = OUT;
  if (ko) {
    for (const ex of [1, 6]) {
      g.fillRect(Math.round(hx + f * ex * s - s), Math.round(hy - 4 * s), Math.round(3 * s), Math.round(s));
    }
  } else {
    for (const ex of [1, 6]) g.fillRect(Math.round(hx + f * ex * s - s), Math.round(hy - 5 * s), Math.round(2 * s), Math.round(3 * s));
    // sopracciglia arrabbiate
    g.fillStyle = c("#f4f1ea");
    g.fillRect(Math.round(hx + f * 0 * s - 2 * s), Math.round(hy - 7 * s), Math.round(4 * s), Math.round(s));
    g.fillRect(Math.round(hx + f * 6 * s - 2 * s), Math.round(hy - 7 * s), Math.round(4 * s), Math.round(s));
  }
  g.fillStyle = c("#e0907a");
  disc(g, hx + f * 4 * s, hy - 1 * s, 2.2 * s);
  g.fillStyle = c("#7a1f1f");
  oval(g, hx + f * 4 * s, hy + 4 * s, 3 * s, (ko ? 2.5 : 1.5) * s);
  // cappello
  g.fillStyle = OUT;
  seg(g, [hx, hy - 9 * s], [hx - f * 16 * s, hy - 14 * s + wob * 2], 16 * s + 2, 4);
  g.fillStyle = c("#d42f2f");
  seg(g, [hx, hy - 9 * s], [hx - f * 16 * s, hy - 14 * s + wob * 2], 16 * s, 3);
  g.fillStyle = OUT;
  g.fillRect(Math.round(hx - 11 * s), Math.round(hy - 10 * s), Math.round(22 * s), Math.round(5 * s) + 1);
  g.fillStyle = c("#f4f1ea");
  g.fillRect(Math.round(hx - 11 * s), Math.round(hy - 10 * s), Math.round(22 * s), Math.round(4 * s));
  disc(g, hx - f * 17 * s, hy - 14 * s + wob * 2, 4 * s);
  // valvola
  g.fillStyle = c("#f2c94c");
  g.fillRect(Math.round(x - f * rx), Math.round(cy + ry * 0.5), Math.round(3 * s), Math.round(3 * s));
}
