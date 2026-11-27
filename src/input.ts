// Tastiera e tocco -> comandi per frame. Le speciali si fanno alla Little Fighter: Difesa, direzione, tasto
// (D → A). Vanno bene in sequenza (Ctrl, poi →, poi Spazio) o insieme (L tenuto + → + Spazio), entro mezzo secondo.
// Il buffer degli ultimi tasti resta visibile a schermo per capire cosa è entrato.
import type { Seq } from "./roster";

export type Act = "left" | "right" | "up" | "down" | "a" | "j" | "d";
export type Ctrl = {
  x: number;
  z: number;
  a: boolean;
  j: boolean;
  d: boolean;
  aP: boolean;
  jP: boolean;
  dP: boolean;
  run: boolean;
  special: { seq: Seq; dirX: number } | null;
};
export const blankCtrl = (): Ctrl => ({ x: 0, z: 0, a: false, j: false, d: false, aP: false, jP: false, dP: false, run: false, special: null });

export type Tok = { k: "D" | "A" | "S" | "L" | "R" | "U" | "N"; f: number };

export const WINDOW = 30; // frame (mezzo secondo) per tutta la sequenza
const TOGETHER = 6; // direzione premuta appena prima della difesa: vale come "insieme"

// un giocatore: frecce o WASD, Spazio/J/Z attacca, Shift/K/X salta, Ctrl/L/C difende
const SOLO: Record<string, Act> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  KeyA: "left",
  KeyD: "right",
  KeyW: "up",
  KeyS: "down",
  Space: "a",
  KeyJ: "a",
  KeyZ: "a",
  ShiftLeft: "j",
  ShiftRight: "j",
  KeyK: "j",
  KeyX: "j",
  ControlLeft: "d",
  ControlRight: "d",
  KeyL: "d",
  KeyC: "d",
};
// a due: G1 a sinistra (WASD, Spazio/F attacca, Shift sinistro/G salta, Ctrl sinistro/H difende)
const P1: Record<string, Act> = {
  KeyA: "left",
  KeyD: "right",
  KeyW: "up",
  KeyS: "down",
  Space: "a",
  KeyF: "a",
  ShiftLeft: "j",
  KeyG: "j",
  ControlLeft: "d",
  KeyH: "d",
};
// G2 a destra (frecce, J attacca, K o Shift destro salta, L o Ctrl destro difende; anche 1 2 3 del tastierino)
const P2: Record<string, Act> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  KeyJ: "a",
  KeyK: "j",
  KeyL: "d",
  ShiftRight: "j",
  ControlRight: "d",
  Numpad1: "a",
  Numpad2: "j",
  Numpad3: "d",
  Comma: "a",
  Period: "j",
  Slash: "d",
};

const TOK: Record<Act, Tok["k"]> = { left: "L", right: "R", up: "U", down: "N", a: "A", j: "S", d: "D" };
const isDir = (k: Tok["k"]) => k === "L" || k === "R" || k === "U" || k === "N";

class Pad {
  // chi tiene premuta ogni azione (codice fisico del tasto o del tocco)
  codes = new Map<string, Act>();
  pressed = new Set<Act>();
  buf: Tok[] = [];
  lastTap: Record<string, number> = {};
  running = 0; // direzione della corsa (0 = no)
  frame = 0;

  holds(a: Act) {
    for (const v of this.codes.values()) if (v === a) return true;
    return false;
  }
  down(code: string, a: Act) {
    if (this.codes.has(code)) return;
    if (!this.holds(a)) this.pressed.add(a);
    this.codes.set(code, a);
  }
  up(code: string) {
    this.codes.delete(code);
  }
  clear() {
    this.codes.clear();
    this.pressed.clear();
    this.buf = [];
    this.running = 0;
  }
  // scorciatoia del tocco: inserisce una sequenza intera (es. D, →, A) come se fosse stata digitata ora
  tap(seq: Act[]) {
    const f = this.frame + 1;
    for (const a of seq.slice(0, -1)) this.buf.push({ k: TOK[a], f });
    this.pressed.add(seq[seq.length - 1]);
  }

  // face: dove guarda il personaggio
  read(face: number): Ctrl {
    const f = ++this.frame;
    const c = blankCtrl();
    const h = (a: Act) => this.holds(a);
    c.x = (h("right") ? 1 : 0) - (h("left") ? 1 : 0);
    c.z = (h("down") ? 1 : 0) - (h("up") ? 1 : 0);
    c.a = h("a");
    c.j = h("j");
    c.d = h("d");
    const p = this.pressed;
    for (const a of ["d", "left", "right", "up", "down", "a", "j"] as Act[]) if (p.has(a)) this.buf.push({ k: TOK[a], f });
    this.buf = this.buf.filter((t) => f - t.f < 90).slice(-10);
    // corsa: doppio tocco della direzione
    for (const [act, d] of [
      ["left", -1],
      ["right", 1],
    ] as const) {
      if (p.has(act)) {
        if (f - (this.lastTap[act] ?? -99) < 16) this.running = d;
        this.lastTap[act] = f;
      }
    }
    if (this.running && c.x !== this.running) this.running = 0;
    c.run = !!this.running;
    c.aP = p.has("a");
    c.jP = p.has("j");
    c.dP = p.has("d");
    if (c.aP || c.jP) c.special = this.detect(f, c.aP ? "A" : "S", face);
    p.clear();
    return c;
  }

  private detect(f: number, btn: "A" | "S", face: number): Ctrl["special"] {
    // tutto quello che è entrato nella finestra, tranne il tasto appena premuto
    const win = this.buf.filter((t) => f - t.f <= WINDOW && !(t.f === f && (t.k === "A" || t.k === "S")));
    let tD = -1e9;
    for (const t of win) if (t.k === "D") tD = t.f;
    const dHeld = this.holds("d");
    if (tD < -1e8 && !dHeld) return null;
    // direzione: l'ultima premuta dopo (o quasi insieme a) Difesa; con Difesa tenuta basta che sia nella finestra
    let dir: Tok["k"] | null = null;
    for (let i = win.length - 1; i >= 0; i--) {
      const t = win[i];
      if (isDir(t.k) && (t.f >= tD - TOGETHER || dHeld)) {
        dir = t.k;
        break;
      }
    }
    // Difesa toccata nella finestra con una direzione già tenuta: vale anche così
    if (!dir && tD > -1e8) {
      if (this.holds("up")) dir = "U";
      else if (this.holds("down")) dir = "N";
      else if (this.holds("right")) dir = "R";
      else if (this.holds("left")) dir = "L";
    }
    if (!dir) return null;
    this.buf = this.buf.filter((t) => t.f === f); // consumata: resta solo il tasto finale per il buffer a schermo
    const b = btn === "A" ? "A" : "J";
    if (dir === "U") return { seq: `DU${b}` as Seq, dirX: 0 };
    if (dir === "N") return { seq: `DD${b}` as Seq, dirX: 0 };
    void face;
    return { seq: `DF${b}` as Seq, dirX: dir === "R" ? 1 : -1 };
  }
}

export const pads = [new Pad(), new Pad()];
let twoPlayers = false;
export function setTwoPlayers(v: boolean) {
  twoPlayers = v;
  pads.forEach((p) => p.clear());
}

// i modificatori a volte perdono il keyup (il sistema si prende Ctrl+freccia): li rilascio se l'evento dice che non sono giù
function syncMods(e: KeyboardEvent) {
  for (const p of pads) {
    if (!e.ctrlKey) {
      p.up("ControlLeft");
      p.up("ControlRight");
    }
    if (!e.shiftKey) {
      p.up("ShiftLeft");
      p.up("ShiftRight");
    }
  }
}

// alcuni browser (e i test automatici) mandano Ctrl e Shift senza "code": lo ricavo dal tasto
function codeOf(e: KeyboardEvent) {
  if (e.code) return e.code;
  if (e.key === "Control") return "ControlLeft";
  if (e.key === "Shift") return "ShiftLeft";
  if (e.key === " ") return "Space";
  if (e.key.startsWith("Arrow")) return e.key;
  if (/^[a-z]$/i.test(e.key)) return `Key${e.key.toUpperCase()}`;
  return "";
}

export function keyDown(e: KeyboardEvent): boolean {
  const code = codeOf(e);
  if (e.code) syncMods(e);
  if (twoPlayers) {
    const a1 = P1[code];
    const a2 = P2[code];
    if (a1) pads[0].down(code, a1);
    if (a2) pads[1].down(code, a2);
    return !!(a1 || a2);
  }
  const a = SOLO[code];
  if (a) pads[0].down(code, a);
  return !!a;
}
export function keyUp(e: KeyboardEvent) {
  const code = codeOf(e);
  for (const p of pads) p.up(code);
  if (e.code) syncMods(e);
}
