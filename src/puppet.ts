// Combattenti chibi disegnati nel codice: testa enorme, corpo piccolo, occhioni, guance rosa.
// Uno scheletro ad angoli (bacino, busto, testa, due braccia, due gambe) messo in posa e disegnato con forme
// morbide e contorno scuro. Così ogni personaggio ha tutte le animazioni che servono senza sprite sheet.
// Si disegna in coordinate locali: x in avanti, y in giù, origine al bacino; il canvas fa specchio e rotazioni.

export type Kind = "ninja" | "samurai" | "kunoichi" | "tanuki" | "bandit" | "kappa" | "tengu" | "oni";
export type Prop = "katana" | "fan" | "club" | "none";
export type Expr = "normal" | "fierce" | "angry" | "hurt" | "ko" | "happy" | "calm";

export type Look = {
  kind: Kind;
  skin: string;
  top: string; // giacca / kimono
  trim: string; // colletto, bordi
  legs: string;
  feet: string;
  belt: string;
  hair: string;
  accent: string; // sciarpa, nastri, elmo
  hand?: string;
  arms?: string;
  iris?: string;
  belly?: string;
  build?: number; // larghezza del busto
  wide?: boolean; // hakama: gambe larghe
  skirt?: string; // gonnellina
  prop?: Prop;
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
  eyes?: number; // 0 normali, 1 KO, 2 chiusi (dolore), 3 felici
  lift?: number; // solleva tutto
  sq?: number; // schiacciamento (+ largo e basso, - stretto e alto)
};

export const POSE_IDLE: Pose = { rot: 0, lean: 4, crouch: 1, aF: [35, 70], aB: [20, 60], lF: [10, -6], lB: [-10, -2] };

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
    sq: L(a.sq ?? 0, b.sq ?? 0),
  };
}

export const OUT = "#2e1d2c";
const D2R = Math.PI / 180;
const TAU = Math.PI * 2;
const OL = 1.05; // spessore del contorno, in unità locali

const hexCache = new Map<string, [number, number, number]>();
function rgbOf(hex: string): [number, number, number] {
  let v = hexCache.get(hex);
  if (v) return v;
  const n = parseInt(hex.slice(1), 16);
  v = [n >> 16, (n >> 8) & 255, n & 255];
  hexCache.set(hex, v);
  return v;
}
const toHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");

const shadeCache = new Map<string, string>();
export function shade(hex: string, k: number): string {
  const key = hex + k;
  let v = shadeCache.get(key);
  if (v) return v;
  const [r, g, b] = rgbOf(hex);
  v = k <= 1 ? toHex(r * k, g * k, b * k) : toHex(r + (255 - r) * (k - 1), g + (255 - g) * (k - 1), b + (255 - b) * (k - 1));
  shadeCache.set(key, v);
  return v;
}

// tinta: lampo bianco quando si viene colpiti, grigio pietra per la statua del tanuki
let tint: "none" | "flash" | "stone" = "none";
const stoneCache = new Map<string, string>();
function c(col: string): string {
  if (tint === "none" || col[0] !== "#") return col;
  if (tint === "flash") return "#ffffff";
  let v = stoneCache.get(col);
  if (!v) {
    const [r, g, b] = rgbOf(col);
    const l = 0.3 * r + 0.59 * g + 0.11 * b;
    const k = 70 + l * 0.55;
    v = toHex(k, k - 3, k + 8);
    stoneCache.set(col, v);
  }
  return v;
}

let G: CanvasRenderingContext2D;

const dir = (a: number, len: number): V2 => [Math.sin(a * D2R) * len, Math.cos(a * D2R) * len];
const add = (p: V2, q: V2): V2 => [p[0] + q[0], p[1] + q[1]];

function stroke(pts: V2[], w: number, col: string, out = true) {
  G.beginPath();
  G.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) G.lineTo(pts[i][0], pts[i][1]);
  G.lineCap = "round";
  G.lineJoin = "round";
  if (out) {
    G.strokeStyle = OUT;
    G.lineWidth = w + OL * 2;
    G.stroke();
  }
  G.strokeStyle = c(col);
  G.lineWidth = w;
  G.stroke();
}
function curve(pts: V2[], w: number, col: string, out = true) {
  // linea morbida che passa vicino ai punti (per sciarpe, code, nastri)
  G.beginPath();
  G.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    G.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const l = pts[pts.length - 1];
  G.lineTo(l[0], l[1]);
  G.lineCap = "round";
  G.lineJoin = "round";
  if (out) {
    G.strokeStyle = OUT;
    G.lineWidth = w + OL * 2;
    G.stroke();
  }
  G.strokeStyle = c(col);
  G.lineWidth = w;
  G.stroke();
}
function ell(x: number, y: number, rx: number, ry: number, col: string, out = true, rot = 0) {
  G.beginPath();
  G.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  G.fillStyle = c(col);
  G.fill();
  if (out) {
    G.lineWidth = OL * 1.6;
    G.strokeStyle = OUT;
    G.stroke();
  }
}
function fillPath(col: string, out = true, lw = OL * 1.6) {
  G.fillStyle = c(col);
  G.fill();
  if (out) {
    G.lineWidth = lw;
    G.lineJoin = "round";
    G.strokeStyle = OUT;
    G.stroke();
  }
}
function line(a: V2, b: V2, w: number, col: string) {
  G.beginPath();
  G.moveTo(a[0], a[1]);
  G.lineTo(b[0], b[1]);
  G.lineCap = "round";
  G.lineWidth = w;
  G.strokeStyle = c(col);
  G.stroke();
}

export type DrawOpts = {
  flash?: boolean;
  stone?: boolean;
  t?: number;
  expr?: Expr;
  vx?: number; // velocità: sciarpe e nastri si alzano
  fanOpen?: boolean;
  alpha?: number;
  noProp?: boolean;
  armsBehind?: boolean; // braccia dietro la testa (quando regge un oggetto sopra la testa)
};

/**
 * Disegna un combattente chibi. (x, y) è il punto a terra sotto i piedi, face = 1 guarda a destra, s = scala.
 * Torna mano davanti e centro della testa in coordinate del mondo.
 */
export function drawChibi(g: CanvasRenderingContext2D, look: Look, pose: Pose, x: number, y: number, face: number, s: number, o: DrawOpts = {}) {
  G = g;
  tint = o.flash ? "flash" : o.stone ? "stone" : "none";
  const t = o.t ?? 0;
  const sq = pose.sq ?? 0;
  const hipH = 9.6 - pose.crouch * 0.36;
  const rot = pose.rot * D2R;
  const lean = pose.lean * D2R;
  const lift = (pose.lift ?? 0) * s;
  const sx = s * (1 + sq);
  const sy = s * (1 - sq);

  const la: V2 = [Math.sin(lean), -Math.cos(lean)];
  const sh: V2 = [la[0] * 7.4, la[1] * 7.4];
  const neck: V2 = [la[0] * 10, la[1] * 10];
  const hc: V2 = [la[0] * 17.6 + 0.6, la[1] * 17.6];
  const hipB: V2 = [-1.7, 0];
  const hipF: V2 = [1.7, 0];
  const kneeB = add(hipB, dir(pose.lB[0], 4.3));
  const footB = add(kneeB, dir(pose.lB[0] + pose.lB[1], 4.1));
  const kneeF = add(hipF, dir(pose.lF[0], 4.3));
  const footF = add(kneeF, dir(pose.lF[0] + pose.lF[1], 4.1));
  const shB: V2 = [sh[0] - 1.2, sh[1] + 0.6];
  const shF: V2 = [sh[0] + 1.2, sh[1] + 0.6];
  const elB = add(shB, dir(pose.aB[0], 4.4));
  const hdB = add(elB, dir(pose.aB[0] + pose.aB[1], 4.2));
  const elF = add(shF, dir(pose.aF[0], 4.4));
  const hdF = add(elF, dir(pose.aF[0] + pose.aF[1], 4.2));

  const cr = Math.cos(rot);
  const srr = Math.sin(rot);
  const world = (p: V2): [number, number] => {
    const px = p[0] * cr - p[1] * srr;
    const py = p[0] * srr + p[1] * cr - hipH;
    return [x + px * face * sx, y - lift + py * sy];
  };

  g.save();
  if (o.alpha !== undefined) g.globalAlpha *= o.alpha;
  g.translate(x, y - lift);
  g.scale(face * sx, sy);
  g.translate(0, -hipH);
  g.rotate(rot);

  const arms = look.arms ?? look.top;
  const hand = look.hand ?? look.skin;
  const expr: Expr = pose.eyes === 1 ? "ko" : pose.eyes === 2 ? "hurt" : pose.eyes === 3 ? "happy" : (o.expr ?? "normal");

  backLayer(look, t, o.vx ?? 0, neck, hc, sh);

  // braccio dietro
  stroke([shB, elB, hdB], 3.3, shade(arms, 0.78));
  ell(hdB[0], hdB[1], 2.3, 2.3, shade(hand, 0.82));

  // gambe
  const lw = look.wide ? 5.2 : 3.7;
  stroke([hipB, kneeB, footB], lw, shade(look.legs, 0.8));
  ell(footB[0] + 1, footB[1] + 0.5, 2.5, 1.7, shade(look.feet, 0.8));
  stroke([hipF, kneeF, footF], lw, look.legs);
  ell(footF[0] + 1, footF[1] + 0.5, 2.5, 1.7, look.feet);
  if (look.legs === "#f2c230") {
    // braghe tigrate dell'oni
    for (const [a, b] of [
      [hipF, kneeF],
      [kneeF, footF],
    ] as const) {
      const m: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      line([m[0] - 1.6, m[1] - 0.5], [m[0] + 1.6, m[1] + 0.5], 0.8, "#2e1d2c");
    }
  }

  torso(look, lean, neck);
  if (look.skirt) skirt(look);
  if (o.armsBehind) {
    stroke([shF, elF, hdF], 3.4, arms);
    ell(hdF[0], hdF[1], 2.45, 2.45, hand);
  }

  // testa
  g.save();
  g.translate(hc[0], hc[1]);
  g.rotate(lean * 0.45);
  head(look, expr, t);
  g.restore();

  // braccio davanti + oggetto
  if (look.prop && look.prop !== "none" && !o.noProp) prop(look, elF, hdF, !!o.fanOpen);
  if (!o.armsBehind) {
    stroke([shF, elF, hdF], 3.4, arms);
    ell(hdF[0], hdF[1], 2.45, 2.45, hand);
  }
  g.restore();
  tint = "none";
  return { hand: world(hdF), head: world(hc) };
}

// ---------- strati dietro: sciarpe, code, ali, gusci ----------
function backLayer(look: Look, t: number, vx: number, neck: V2, hc: V2, sh: V2) {
  const k = look.kind;
  const flow = Math.min(1, Math.abs(vx) / 4);
  if (k === "ninja") {
    // sciarpa lunga che sventola
    const base: V2 = [neck[0] - 2.5, neck[1] + 0.5];
    const pts: V2[] = [];
    for (let i = 0; i < 6; i++) {
      const w = Math.sin(t * 0.22 - i * 0.9) * (0.5 + i * 0.45);
      pts.push([base[0] - i * 3.1, base[1] + i * (1.4 - flow * 1.3) + w]);
    }
    curve(pts, 2.6, look.accent);
    // nastri della fascia in testa
    const hb: V2 = [hc[0] - 9.2, hc[1] - 4.6];
    for (const d of [0, 1]) {
      const p: V2[] = [];
      for (let i = 0; i < 4; i++) p.push([hb[0] - i * 2.4, hb[1] + i * (1.1 + d * 0.9 - flow) + Math.sin(t * 0.25 - i - d) * (0.3 + i * 0.35)]);
      curve(p, 1.5, look.accent);
    }
  } else if (k === "samurai") {
    // fodero della katana sul fianco
    stroke(
      [
        [-1, -1.5],
        [-13, 3.5],
      ],
      2.2,
      "#5a2630",
    );
    line([-11.5, 2.9], [-13, 3.5], 2.2, "#d9a640");
  } else if (k === "kunoichi") {
    // fiocco dell'obi con le code
    const b: V2 = [-5.2, -1.8];
    for (const d of [0, 1]) {
      const p: V2[] = [];
      for (let i = 0; i < 4; i++) p.push([b[0] - i * 2.3, b[1] + i * (1.6 + d * 1.1 - flow * 1.2) + Math.sin(t * 0.2 - i - d * 1.4) * (0.2 + i * 0.3)]);
      curve(p, 1.8, look.accent);
    }
    ell(b[0], b[1], 2.2, 1.8, look.accent);
  } else if (k === "tanuki") {
    // coda a strisce
    const sw = Math.sin(t * 0.12) * 0.25;
    G.save();
    G.translate(-6.5, 0.5);
    G.rotate(-0.55 + sw);
    ell(-4.2, 0, 5.8, 3.9, look.skin);
    G.save();
    G.beginPath();
    G.ellipse(-4.2, 0, 5.8, 3.9, 0, 0, TAU);
    G.clip();
    G.fillStyle = c("#4a3326");
    for (const xx of [-7.6, -4.4]) G.fillRect(xx, -5, 1.5, 10);
    G.fillRect(-11, -5, 1.6, 10);
    G.restore();
    G.restore();
  } else if (k === "kappa") {
    // guscio
    G.save();
    G.translate(sh[0] - 4.8, sh[1] + 3);
    G.rotate(0.15);
    ell(0, 0, 5.6, 7.2, "#6f8a3e");
    ell(0.5, 0, 4, 5.6, "#8aa851", false);
    G.strokeStyle = c("#56702e");
    G.lineWidth = 0.7;
    G.beginPath();
    G.moveTo(-3, -2.5);
    G.lineTo(3.5, -2.5);
    G.moveTo(-3, 2.5);
    G.lineTo(3.5, 2.5);
    G.moveTo(0.5, -5.5);
    G.lineTo(0.5, 5.5);
    G.stroke();
    G.restore();
  } else if (k === "tengu") {
    // ali che battono
    const fl = Math.sin(t * 0.3) * 0.25;
    for (const d of [0, 1]) {
      G.save();
      G.translate(sh[0] - 2, sh[1] + 1.5);
      G.rotate(-0.5 - fl - d * 0.35);
      G.beginPath();
      G.moveTo(0, 0);
      G.quadraticCurveTo(-6, -9, -14, -7);
      G.lineTo(-11, -4.5);
      G.lineTo(-13, -2.5);
      G.lineTo(-9.5, -1);
      G.lineTo(-10.5, 1.5);
      G.quadraticCurveTo(-5, 2, 0, 0);
      fillPath(d ? "#232539" : "#35384f");
      G.restore();
    }
  } else if (k === "bandit") {
    // fagotto del ladro sulla schiena (furoshiki a spirali)
    G.save();
    G.translate(sh[0] - 5.6, sh[1] + 1.4);
    ell(0, 0, 5.4, 4.8, "#3f8f5a");
    G.strokeStyle = c("#e8f3ea");
    G.lineWidth = 0.7;
    for (const [cx, cy] of [
      [-1.6, -1.2],
      [2, 1.4],
    ]) {
      G.beginPath();
      for (let a = 0; a < 9; a += 0.4) G.lineTo(cx + Math.cos(a) * a * 0.18, cy + Math.sin(a) * a * 0.18);
      G.stroke();
    }
    ell(3.8, -3.6, 1.6, 1.2, "#3f8f5a");
    G.restore();
  }
}

// ---------- busto ----------
function torso(look: Look, lean: number, neck: V2) {
  const bw = look.build ?? 11;
  G.save();
  G.rotate(lean);
  G.beginPath();
  G.roundRect(-bw / 2, -13.5, bw, 17.6, bw / 2 - 0.4);
  fillPath(look.top);
  G.save();
  G.clip();
  // ombra sul retro
  G.fillStyle = c(shade(look.top, 0.84));
  G.fillRect(-bw / 2, -14, 2.4, 20);
  const k = look.kind;
  if (look.belly) {
    G.beginPath();
    G.ellipse(1.8, -2.6, 4.6, 5.4, 0, 0, TAU);
    G.fillStyle = c(look.belly);
    G.fill();
  }
  if (k === "tanuki") {
    // kesa arancione del monaco, a tracolla
    G.beginPath();
    G.moveTo(-6, -11);
    G.lineTo(-2, -12);
    G.lineTo(7, 3);
    G.lineTo(3, 4);
    G.closePath();
    G.fillStyle = c(look.accent);
    G.fill();
    G.strokeStyle = c(shade(look.accent, 0.75));
    G.lineWidth = 0.6;
    G.beginPath();
    G.moveTo(-3.6, -11.4);
    G.lineTo(5, 3.4);
    G.stroke();
  } else if (k === "oni") {
    // petto nudo, pancetta e perizoma tigrato
    G.beginPath();
    G.ellipse(1.5, -4, 3.6, 3, 0, 0, TAU);
    G.fillStyle = c(shade(look.top, 1.12));
    G.fill();
  } else if (k === "samurai") {
    // corazza a lamelle
    G.fillStyle = c(look.trim);
    for (const yy of [-9.5, -6.5]) G.fillRect(-bw / 2, yy, bw, 0.8);
    G.fillStyle = c(look.accent);
    G.fillRect(-bw / 2, -12.5, bw, 2.2);
  } else if (k === "tengu") {
    // pompon della veste da yamabushi
    for (const yy of [-8.5, -5]) {
      G.beginPath();
      G.arc(3.2, yy, 1.3, 0, TAU);
      G.fillStyle = c("#f0663f");
      G.fill();
    }
  } else if (k === "kappa") {
    G.beginPath();
    G.ellipse(2.2, -4, 3.8, 6, 0, 0, TAU);
    G.fillStyle = c("#e9d98a");
    G.fill();
  }
  if (k !== "oni" && k !== "kappa") {
    // colletto incrociato del kimono
    G.strokeStyle = c(look.trim);
    G.lineWidth = 1.5;
    G.lineCap = "round";
    G.beginPath();
    G.moveTo(-2.6, -12.5);
    G.lineTo(2.4, -4.8);
    G.moveTo(4, -12.5);
    G.lineTo(1.2, -7.6);
    G.stroke();
  }
  // cintura / obi
  G.fillStyle = c(look.belt);
  G.fillRect(-bw / 2, -2.6, bw, 2.8);
  if (k === "oni") {
    G.fillStyle = c("#2e1d2c");
    for (let xx = -bw / 2 + 1; xx < bw / 2; xx += 2.6) G.fillRect(xx, -2.6, 0.9, 2.8);
  }
  G.restore();
  // nodo dell'obi davanti
  if (k === "ninja" || k === "samurai" || k === "bandit" || k === "tengu") {
    ell(bw / 2 - 1.4, -1.3, 1.3, 1.1, look.belt);
    stroke(
      [
        [bw / 2 - 1, -0.6],
        [bw / 2 - 0.2, 2.2],
      ],
      0.9,
      look.belt,
    );
  }
  if (k === "tanuki") {
    // rosario al collo
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * 0.15 + (i / 6) * Math.PI * 0.7;
      ell(Math.cos(a) * 5.2 + 0.6, -12.6 + Math.sin(a) * 4.2, 0.95, 0.95, "#6a3d2a", false);
    }
    ell(1, -7.6, 1.3, 1.3, "#c94a3a", false);
  }
  G.restore();
  // sciarpa del ninja (giro al collo)
  if (look.kind === "ninja") {
    G.beginPath();
    G.roundRect(neck[0] - 4.8, neck[1] - 2, 9.6, 3.6, 1.8);
    fillPath(look.accent);
  }
}

function skirt(look: Look) {
  G.beginPath();
  G.moveTo(-5.6, -1.2);
  G.lineTo(5.8, -1.2);
  G.lineTo(7.6, 4.4);
  G.quadraticCurveTo(0, 5.8, -7.4, 4.4);
  G.closePath();
  fillPath(look.skirt!);
  G.strokeStyle = c(shade(look.skirt!, 0.75));
  G.lineWidth = 0.6;
  G.beginPath();
  for (const xx of [-3, 0.4, 3.8]) {
    G.moveTo(xx, -0.6);
    G.lineTo(xx * 1.25, 4.6);
  }
  G.stroke();
  G.fillStyle = c(look.belt);
  G.fillRect(-5.6, -2.4, 11.4, 2.2);
}

// ---------- testa ----------
const R = 10.3;
function headBase(col: string, rx = R + 0.3, ry = R) {
  ell(0, 0, rx, ry, col);
}
function clipHead(rx = R + 0.3, ry = R) {
  G.save();
  G.beginPath();
  G.ellipse(0, 0, rx, ry, 0, 0, TAU);
  G.clip();
}

function head(look: Look, expr: Expr, t: number) {
  const k = look.kind;
  let ex1 = 0.4;
  let ex2 = 6.2;
  let ey = 1.8;
  let my = 6;
  let mouth = true;
  let cat = false;
  let blush = true;
  let sclera = false;
  if (k === "ninja") {
    headBase(look.top);
    clipHead();
    ell(3.3, 2, 7.6, 5.6, look.skin, false);
    G.lineWidth = 0.8;
    G.strokeStyle = c(shade(look.top, 0.6));
    G.stroke();
    G.fillStyle = c(look.accent);
    G.fillRect(-12, -6.6, 24, 2.8);
    // riflesso sul cappuccio
    G.beginPath();
    G.ellipse(-3.5, -6.5, 4, 2, -0.5, 0, TAU);
    G.fillStyle = c(shade(look.top, 1.25));
    G.fill();
    G.restore();
    G.beginPath();
    G.roundRect(1.6, -7, 6.2, 3.6, 1);
    fillPath("#d8e0ec");
    G.strokeStyle = c("#8a96aa");
    G.lineWidth = 0.6;
    G.beginPath();
    G.arc(4.7, -5.2, 0.9, 0, Math.PI * 1.5);
    G.stroke();
    my = 5.8;
  } else if (k === "samurai") {
    ell(-6, 2.6, 4.6, 5.4, look.hair);
    headBase(look.skin);
    // basette
    clipHead();
    G.fillStyle = c(look.hair);
    G.fillRect(-12, -3, 7, 8);
    G.restore();
    // paranuca
    G.beginPath();
    G.moveTo(-10.4, -3);
    G.lineTo(-13.2, 4.6);
    G.quadraticCurveTo(-8.4, 6.8, -4.4, 3.8);
    G.lineTo(-4, -2);
    G.closePath();
    fillPath(look.accent);
    G.strokeStyle = c(shade(look.accent, 0.7));
    G.lineWidth = 0.6;
    G.beginPath();
    G.moveTo(-11.3, 0);
    G.lineTo(-4.3, 0.6);
    G.moveTo(-12.4, 2.6);
    G.lineTo(-4.6, 2.8);
    G.stroke();
    // elmo
    G.beginPath();
    G.arc(0, -1.2, 11.4, Math.PI * 1.03, Math.PI * 1.97);
    G.quadraticCurveTo(0, -3.6, -11.4, -1.6);
    G.closePath();
    fillPath(look.accent);
    G.beginPath();
    G.ellipse(-3.5, -8, 4.4, 1.8, -0.4, 0, TAU);
    G.fillStyle = c(shade(look.accent, 1.3));
    G.fill();
    stroke(
      [
        [-11, -1.6],
        [11.2, -2.2],
      ],
      1.6,
      "#3a2432",
      false,
    );
    // corna d'oro a mezzaluna
    G.beginPath();
    G.ellipse(3.2, -13.6, 9.6, 6.4, 0, 0.02 * Math.PI, 0.98 * Math.PI);
    G.ellipse(3.2, -14.6, 7.6, 3.8, 0, 0.98 * Math.PI, 0.02 * Math.PI, true);
    G.closePath();
    fillPath("#f4c542");
    ell(3.2, -7.4, 1.9, 1.9, "#f4c542");
    ell(3.2, -7.4, 0.9, 0.9, "#c8423a", false);
    ey = 2.6;
    my = 6.6;
  } else if (k === "kunoichi") {
    ell(-3.6, 2.4, 9.4, 8.8, look.hair);
    ell(-7, -8.4, 3.9, 3.9, look.hair);
    ell(4.6, -10.4, 3.7, 3.7, look.hair);
    headBase(look.hair);
    clipHead();
    ell(3, 2.6, 8, 7.2, look.skin, false);
    // frangia a punte
    G.beginPath();
    G.moveTo(-5, -12);
    G.lineTo(-4.6, -1.2);
    G.lineTo(-2, -4.2);
    G.lineTo(0.6, -1.6);
    G.lineTo(2.6, -4.6);
    G.lineTo(5.2, -2);
    G.lineTo(7.2, -5);
    G.lineTo(10, -2.4);
    G.lineTo(12, -12);
    G.closePath();
    G.fillStyle = c(look.hair);
    G.fill();
    G.beginPath();
    G.ellipse(-2, -6.8, 4.6, 1.8, -0.4, 0, TAU);
    G.fillStyle = c(shade(look.hair, 1.25));
    G.fill();
    G.restore();
    // fiore di ciliegio nello chignon
    flower(6.6, -11.2, 2.4, "#fff0f5", "#ff6f9a");
    cat = true;
    ey = 2.2;
  } else if (k === "tanuki") {
    ell(-6.4, -8.4, 3.4, 3.4, look.skin);
    ell(-6.4, -8.2, 1.8, 1.8, "#4a3326", false);
    ell(4.6, -9.6, 3.3, 3.3, look.skin);
    ell(4.6, -9.4, 1.7, 1.7, "#4a3326", false);
    headBase(look.skin, R + 0.8, R - 0.3);
    clipHead(R + 0.8, R - 0.3);
    ell(0.5, 2, 3.4, 2.8, "#4a3326", false, 0.2);
    ell(6.4, 2, 3.1, 2.7, "#4a3326", false, -0.2);
    ell(4.4, 5.6, 4.8, 3.2, look.belly ?? "#f4e3c6", false);
    G.beginPath();
    G.ellipse(-4, -5.8, 4, 2, -0.4, 0, TAU);
    G.fillStyle = c(shade(look.skin, 1.18));
    G.fill();
    G.restore();
    ell(7.9, 4.2, 1.5, 1.1, "#2a1a1a", false);
    // foglia magica sulla testa
    G.save();
    G.translate(-1, -10.4);
    G.rotate(-0.5);
    G.beginPath();
    G.moveTo(-4.4, 0);
    G.quadraticCurveTo(0, -3.6, 4.4, 0);
    G.quadraticCurveTo(0, 3.6, -4.4, 0);
    fillPath("#5cb85c");
    line([-4.2, 0], [3.6, 0], 0.6, "#3a8a3a");
    G.restore();
    cat = true;
    my = 6.6;
    ex1 = 0.6;
    ex2 = 6.4;
  } else if (k === "bandit") {
    // capelli a punte
    G.beginPath();
    G.moveTo(-10, -2);
    for (let i = 0; i <= 7; i++) {
      const a = Math.PI * (1.05 + i * 0.13);
      const r = i % 2 ? 9.5 : 13.5;
      G.lineTo(Math.cos(a) * r - 0.5, Math.sin(a) * r - 1);
    }
    G.closePath();
    fillPath(look.hair);
    headBase(look.hair);
    clipHead();
    ell(3, 2.8, 7.8, 6.8, look.skin, false);
    G.fillStyle = c(look.accent);
    G.fillRect(-12, 4.2, 24, 8);
    G.restore();
    // nodo del fazzoletto
    G.beginPath();
    G.moveTo(-9.6, 4.6);
    G.lineTo(-14, 3);
    G.lineTo(-13.2, 7.4);
    G.closePath();
    fillPath(look.accent);
    mouth = false;
    blush = false;
    ey = 1.2;
  } else if (k === "kappa") {
    headBase(look.skin);
    clipHead();
    G.beginPath();
    G.moveTo(-12, -12);
    G.lineTo(12, -12);
    G.lineTo(12, -5);
    for (let i = 0; i <= 8; i++) G.lineTo(10 - i * 2.6, -5.2 + (i % 2 ? 1.6 : -0.4));
    G.closePath();
    G.fillStyle = c(look.hair);
    G.fill();
    G.restore();
    ell(-0.4, -9.4, 6.4, 2.5, "#dff3ee");
    ell(-1.6, -9.9, 2.4, 0.8, "#ffffff", false);
    // becco
    G.beginPath();
    G.moveTo(6.4, 3.2);
    G.quadraticCurveTo(11.6, 3.4, 11.2, 5.4);
    G.quadraticCurveTo(8.8, 6.8, 6, 6.2);
    G.closePath();
    fillPath("#f2c14a");
    mouth = false;
  } else if (k === "tengu") {
    headBase(look.skin);
    clipHead();
    G.beginPath();
    G.ellipse(-4, -6, 4, 2, -0.4, 0, TAU);
    G.fillStyle = c(shade(look.skin, 1.35));
    G.fill();
    G.restore();
    // becco
    G.beginPath();
    G.moveTo(5.2, 1.4);
    G.quadraticCurveTo(12, 1, 15, 4.6);
    G.quadraticCurveTo(10, 6.4, 5.2, 6);
    G.closePath();
    fillPath("#f2b33d");
    line([6, 3.9], [12.4, 4.1], 0.5, "#b07a1f");
    // tokin
    G.save();
    G.translate(3, -9.6);
    G.rotate(0.15);
    G.beginPath();
    G.roundRect(-3, -2.2, 6, 4, 1.2);
    fillPath("#1d1b26");
    G.restore();
    sclera = true;
    mouth = false;
    ex1 = -0.2;
    ex2 = 4.8;
    ey = 0.2;
  } else if (k === "oni") {
    // criniera selvaggia
    G.beginPath();
    G.moveTo(-9, 3);
    for (let i = 0; i <= 9; i++) {
      const a = Math.PI * (0.75 + i * 0.14);
      const r = i % 2 ? 10 : 14.5;
      G.lineTo(Math.cos(a) * r - 1, Math.sin(a) * r - 0.5);
    }
    G.closePath();
    fillPath(look.hair);
    headBase(look.skin);
    clipHead();
    G.fillStyle = c(look.hair);
    G.beginPath();
    G.moveTo(-12, -12);
    G.lineTo(12, -12);
    G.lineTo(11, -5);
    G.lineTo(7, -3.6);
    G.lineTo(5, -6);
    G.lineTo(2, -3.4);
    G.lineTo(-1, -6);
    G.lineTo(-4, -3);
    G.lineTo(-12, -2);
    G.closePath();
    G.fill();
    G.restore();
    // corno
    G.beginPath();
    G.moveTo(-0.6, -8.4);
    G.quadraticCurveTo(1.6, -15, 3.4, -18);
    G.quadraticCurveTo(4.8, -13, 5.4, -8.2);
    G.closePath();
    fillPath("#f6dd8a");
    line([0.2, -11], [4.8, -11.2], 0.6, "#c9a64a");
    line([1.2, -13.8], [4.4, -14], 0.6, "#c9a64a");
  }

  // ---------- faccia ----------
  const eye = (ex: number, left: boolean) => {
    switch (expr) {
      case "hurt": {
        const d = left ? 1 : -1;
        G.beginPath();
        G.moveTo(ex - 1.6 * d, ey - 1.8);
        G.lineTo(ex + 1.4 * d, ey);
        G.lineTo(ex - 1.6 * d, ey + 1.8);
        G.lineWidth = 0.95;
        G.lineCap = "round";
        G.lineJoin = "round";
        G.strokeStyle = OUT;
        G.stroke();
        return;
      }
      case "ko": {
        G.beginPath();
        for (let a = 0; a < 12; a += 0.3) G.lineTo(ex + Math.cos(a) * a * 0.17, ey + Math.sin(a) * a * 0.17);
        G.lineWidth = 0.6;
        G.strokeStyle = OUT;
        G.stroke();
        return;
      }
      case "happy":
      case "calm": {
        G.beginPath();
        if (expr === "happy") {
          G.moveTo(ex - 1.7, ey + 0.8);
          G.quadraticCurveTo(ex, ey - 2.4, ex + 1.7, ey + 0.8);
        } else {
          G.moveTo(ex - 1.7, ey);
          G.quadraticCurveTo(ex, ey + 1.6, ex + 1.7, ey);
        }
        G.lineWidth = 0.95;
        G.lineCap = "round";
        G.strokeStyle = OUT;
        G.stroke();
        return;
      }
    }
    // occhi aperti (con battito di ciglia)
    const blink = expr === "normal" && t % 190 < 6;
    if (blink) {
      line([ex - 1.7, ey + 0.4], [ex + 1.7, ey + 0.4], 0.9, OUT);
      return;
    }
    const ry = expr === "fierce" || expr === "angry" ? 2.0 : 2.45;
    if (sclera) {
      ell(ex, ey, 2.1, 2.4, "#fff6d8", false);
      ell(ex + 0.5, ey + 0.3, 1.2, 1.5, OUT, false);
      ell(ex + 0.1, ey - 0.3, 0.45, 0.45, "#ffffff", false);
    } else {
      ell(ex, ey, 1.8, ry, "#2b1b2f", false);
      if (look.iris) {
        G.save();
        G.beginPath();
        G.ellipse(ex, ey, 1.8, ry, 0, 0, TAU);
        G.clip();
        ell(ex, ey + ry * 0.75, 1.9, ry * 0.7, look.iris, false);
        G.restore();
      }
      ell(ex - 0.5, ey - ry * 0.4, 0.75, 0.85, "#ffffff", false);
      ell(ex + 0.65, ey + ry * 0.4, 0.38, 0.38, "#ffffff", false);
    }
    if (expr === "fierce" || expr === "angry") {
      const inner = left ? 1 : -1;
      line([ex - 1.9 * inner, ey - 3.6], [ex + 1.6 * inner, ey - 2.4], 0.95, OUT);
    }
  };
  eye(ex1, true);
  eye(ex2, false);
  if (blush && expr !== "ko") {
    G.globalAlpha *= 0.55;
    ell(ex1 - 1.4, ey + 3.1, 1.8, 1.05, "#ff7f9e", false);
    ell(ex2 + 1.6, ey + 3, 1.6, 1.0, "#ff7f9e", false);
    G.globalAlpha /= 0.55;
  }
  if (!mouth) return;
  const mx = (ex1 + ex2) / 2 + 0.6;
  G.lineWidth = 0.75;
  G.strokeStyle = OUT;
  G.lineCap = "round";
  if (expr === "fierce" || expr === "happy") {
    G.beginPath();
    G.moveTo(mx - 1.5, my - 0.4);
    G.quadraticCurveTo(mx, my + 2.8, mx + 1.5, my - 0.4);
    G.closePath();
    fillPath("#8a2a3e", true, 0.6);
    ell(mx, my + 1, 0.8, 0.5, "#ff8fa6", false);
  } else if (expr === "hurt" || expr === "ko") {
    ell(mx, my + 0.4, 1, expr === "ko" ? 1 : 1.4, "#8a2a3e", false);
  } else if (expr === "angry") {
    G.beginPath();
    G.moveTo(mx - 1.4, my + 0.8);
    G.quadraticCurveTo(mx, my - 0.6, mx + 1.4, my + 0.8);
    G.stroke();
    if (look.kind === "oni") {
      for (const fx of [-1.1, 1.1]) {
        G.beginPath();
        G.moveTo(mx + fx - 0.5, my + 0.6);
        G.lineTo(mx + fx, my - 1);
        G.lineTo(mx + fx + 0.5, my + 0.5);
        G.closePath();
        fillPath("#ffffff", true, 0.4);
      }
    }
  } else if (cat) {
    // boccuccia a "ω"
    G.beginPath();
    G.moveTo(mx - 1.6, my);
    G.quadraticCurveTo(mx - 0.8, my + 1.2, mx, my);
    G.quadraticCurveTo(mx + 0.8, my + 1.2, mx + 1.6, my);
    G.stroke();
  } else {
    G.beginPath();
    G.moveTo(mx - 1.2, my);
    G.quadraticCurveTo(mx, my + 1.3, mx + 1.2, my);
    G.stroke();
  }
}

function flower(x: number, y: number, r: number, petal: string, mid: string) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU - Math.PI / 2;
    ell(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5, r * 0.5, petal, true);
  }
  ell(x, y, r * 0.32, r * 0.32, mid, false);
}

// ---------- oggetti in mano ----------
function prop(look: Look, el: V2, hd: V2, open: boolean) {
  let vx = hd[0] - el[0];
  let vy = hd[1] - el[1];
  const len = Math.hypot(vx, vy) || 1;
  vx /= len;
  vy /= len;
  const px = -vy;
  const py = vx;
  const at = (k: number, p = 0): V2 => [hd[0] + vx * k + px * p, hd[1] + vy * k + py * p];
  if (look.prop === "katana") {
    // lama leggermente curva
    G.beginPath();
    const b0 = at(3.2, 0.9);
    const b1 = at(3.2, -0.9);
    const tip = at(19.5, 1.4);
    const ctl = at(12, 1.9);
    const ctl2 = at(12, -0.4);
    G.moveTo(b0[0], b0[1]);
    G.quadraticCurveTo(ctl[0], ctl[1], tip[0], tip[1]);
    G.quadraticCurveTo(ctl2[0], ctl2[1], b1[0], b1[1]);
    G.closePath();
    fillPath("#e4ebf4");
    line(at(4, 0.6), at(17, 1.6), 0.5, "#ffffff");
    stroke([at(-3.4), at(2.4)], 2, "#3a2530");
    G.fillStyle = c("#e6d4a6");
    for (const k of [-2.2, -0.4, 1.4]) {
      const p = at(k);
      G.fillRect(p[0] - 0.35, p[1] - 0.35, 0.7, 0.7);
    }
    const tb = at(2.8);
    ell(tb[0], tb[1], 0.9, 2.1, "#e0b042", true, Math.atan2(vy, vx));
  } else if (look.prop === "fan") {
    const ang = Math.atan2(vy, vx);
    if (open) {
      G.beginPath();
      G.moveTo(hd[0], hd[1]);
      G.arc(hd[0], hd[1], 10.5, ang - 0.95, ang + 0.95);
      G.closePath();
      fillPath("#ff9fc0");
      G.save();
      G.clip();
      for (let i = 0; i < 6; i++) {
        if (i % 2) continue;
        const a0 = ang - 0.95 + (i / 6) * 1.9;
        G.beginPath();
        G.moveTo(hd[0], hd[1]);
        G.arc(hd[0], hd[1], 11, a0, a0 + 1.9 / 6);
        G.closePath();
        G.fillStyle = c("#fff0f6");
        G.fill();
      }
      G.restore();
      G.beginPath();
      G.arc(hd[0], hd[1], 10.5, ang - 0.95, ang + 0.95);
      G.lineWidth = 1.4;
      G.strokeStyle = c("#d94f7d");
      G.stroke();
      flower(hd[0] + Math.cos(ang) * 6.6, hd[1] + Math.sin(ang) * 6.6, 1.8, "#ffffff", "#ff6f9a");
    } else {
      stroke([at(-1), at(8.4)], 2.3, "#d94f7d");
      const tp = at(8.4);
      ell(tp[0], tp[1], 1, 1, "#f4c542", false);
    }
  } else if (look.prop === "club") {
    stroke([at(-2.4), at(4)], 2.1, "#8a5a32");
    G.beginPath();
    const a = at(3.6, 1.5);
    const b = at(15, 2.6);
    const cc = at(15, -2.6);
    const d = at(3.6, -1.5);
    G.moveTo(a[0], a[1]);
    G.lineTo(b[0], b[1]);
    G.quadraticCurveTo(at(17, 0)[0], at(17, 0)[1], cc[0], cc[1]);
    G.lineTo(d[0], d[1]);
    G.closePath();
    fillPath("#4a4458");
    for (const k of [6.5, 9.5, 12.5]) {
      for (const p of [-1.2, 1.2]) {
        const q = at(k + (p > 0 ? 1.4 : 0), p * (0.7 + k * 0.06));
        ell(q[0], q[1], 0.55, 0.55, "#d9d4e4", false);
      }
    }
  }
}

// ---------- palla del tanuki (pancia rotolante) ----------
export function drawBall(g: CanvasRenderingContext2D, look: Look, x: number, y: number, s: number, ang: number, flash: boolean) {
  G = g;
  tint = flash ? "flash" : "none";
  g.save();
  g.translate(x, y - 10.5 * s);
  g.scale(s, s);
  g.rotate(ang);
  ell(0, 0, 10.5, 10.5, look.skin);
  G.save();
  G.beginPath();
  G.arc(0, 0, 10.5, 0, TAU);
  G.clip();
  ell(2, 2, 7, 6.6, look.belly ?? "#f4e3c6", false);
  G.fillStyle = c(look.accent);
  G.beginPath();
  G.moveTo(-11, -4);
  G.lineTo(-6, -8);
  G.lineTo(11, 6);
  G.lineTo(7, 10);
  G.closePath();
  G.fill();
  G.restore();
  ell(-6, -6, 3, 3, look.skin);
  ell(5, -8, 3, 3, look.skin);
  ell(0, -4, 3, 1.6, "#5cb85c", true, -0.4);
  // occhietti chiusi che girano
  for (const ex of [-1.5, 3.5]) {
    G.beginPath();
    G.moveTo(ex - 1.3, 3);
    G.quadraticCurveTo(ex, 1.6, ex + 1.3, 3);
    G.lineWidth = 0.8;
    G.strokeStyle = OUT;
    G.stroke();
  }
  g.restore();
  tint = "none";
}

// ---------- il Darumone: bambola daruma gigante e arrabbiata ----------
export function drawDaruma(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  face: number,
  s: number,
  t: number,
  cracks: number,
  squash: number,
  flash: boolean,
  ko: boolean,
  roll: number,
  rage: boolean,
) {
  G = g;
  tint = flash ? "flash" : "none";
  const rx = 23 * (1 + squash * 0.18);
  const ry = 25 * (1 - squash * 0.16);
  g.save();
  g.translate(x, y);
  g.scale(face * s, s);
  g.translate(0, -ry);
  g.rotate(roll + Math.sin(t * 0.09) * 0.05);
  // corpo
  G.beginPath();
  G.ellipse(0, 0, rx, ry, 0, 0, TAU);
  fillPath("#d83a34", true, 1.4);
  G.save();
  G.beginPath();
  G.ellipse(0, 0, rx, ry, 0, 0, TAU);
  G.clip();
  G.beginPath();
  G.ellipse(-rx * 0.45, ry * 0.25, rx * 0.7, ry * 0.95, 0, 0, TAU);
  G.fillStyle = c("#b82a28");
  G.fill();
  G.beginPath();
  G.ellipse(rx * 0.3, -ry * 0.55, rx * 0.5, ry * 0.25, -0.3, 0, TAU);
  G.fillStyle = c("#ef5a4e");
  G.fill();
  // decori d'oro sulla pancia
  G.strokeStyle = c("#f4c542");
  G.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    G.beginPath();
    G.ellipse(2, ry * 0.62, rx * (0.45 + i * 0.18), ry * 0.16, 0, Math.PI * 1.05, Math.PI * 1.95);
    G.stroke();
  }
  G.restore();
  // faccia
  G.beginPath();
  G.ellipse(5, -6, 13.5, 11.5, 0, 0, TAU);
  fillPath("#fff3e2", true, 1.2);
  // barba a riccioli
  G.strokeStyle = c("#2e1d2c");
  G.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (0.15 + i * 0.17);
    const cx = 5 + Math.cos(a) * 10;
    const cy = -6 + Math.sin(a) * 8.6;
    G.beginPath();
    G.arc(cx, cy, 1.8, a + 1.4, a + 1.4 + 4.6);
    G.stroke();
  }
  // sopracciglia folte
  for (const [bx, d] of [
    [-1, 1],
    [11, -1],
  ] as const) {
    G.beginPath();
    G.moveTo(bx - 4.4 * d, -14.4);
    G.quadraticCurveTo(bx, -17.6, bx + 3.6 * d, rage ? -11.4 : -12.6);
    G.lineWidth = 2.6;
    G.lineCap = "round";
    G.strokeStyle = c("#2e1d2c");
    G.stroke();
  }
  // occhi: uno dipinto, uno bianco (si colora quando si arrabbia)
  for (const [ex, filled] of [
    [-0.5, true],
    [10.5, rage],
  ] as const) {
    if (ko) {
      G.beginPath();
      for (let a = 0; a < 12; a += 0.3) G.lineTo(ex + Math.cos(a) * a * 0.3, -8 + Math.sin(a) * a * 0.3);
      G.lineWidth = 0.9;
      G.strokeStyle = OUT;
      G.stroke();
      continue;
    }
    ell(ex, -8, 4.2, 4.6, "#ffffff", true);
    if (filled) {
      ell(ex + 0.6, -7.6, 2.6, 2.9, "#2b1b2f", false);
      ell(ex - 0.4, -9, 0.9, 0.9, "#ffffff", false);
    }
  }
  // bocca
  if (ko) ell(5, 1.4, 2, 2.2, "#8a2a3e", false);
  else {
    G.beginPath();
    G.moveTo(1.4, 1.6);
    G.quadraticCurveTo(5, rage ? -1.4 : -0.2, 8.6, 1.6);
    G.lineWidth = 1.2;
    G.strokeStyle = OUT;
    G.stroke();
  }
  G.globalAlpha *= 0.5;
  ell(-4.4, -2, 2.4, 1.4, "#ff7f9e", false);
  ell(14, -2, 2.2, 1.3, "#ff7f9e", false);
  G.globalAlpha /= 0.5;
  // crepe
  if (cracks > 0.05) {
    G.strokeStyle = c("#3a1414");
    G.lineWidth = 1;
    G.lineJoin = "round";
    const n = Math.ceil(cracks * 6);
    for (let i = 0; i < n; i++) {
      const a = i * 2.39 + 0.6;
      let px = Math.cos(a) * rx * 0.95;
      let py = Math.sin(a) * ry * 0.95;
      G.beginPath();
      G.moveTo(px, py);
      for (let k = 0; k < 4; k++) {
        px -= Math.cos(a) * 3.2 + (k % 2 ? 1.6 : -1.6);
        py -= Math.sin(a) * 3.2 + (k % 2 ? -1.2 : 1.2);
        G.lineTo(px, py);
      }
      G.stroke();
    }
  }
  g.restore();
  tint = "none";
}
