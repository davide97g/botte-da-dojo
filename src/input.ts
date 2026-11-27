// Tastiera e tocco -> comandi per frame. Le speciali si fanno alla Little Fighter: Difesa, direzione, tasto
// (D → A). Il buffer degli ultimi tasti resta visibile a schermo per capire cosa è entrato.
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
  tombola: boolean;
};
export const blankCtrl = (): Ctrl => ({ x: 0, z: 0, a: false, j: false, d: false, aP: false, jP: false, dP: false, run: false, special: null, tombola: false });

export type Tok = { k: "D" | "A" | "S" | "L" | "R" | "U" | "N"; f: number };

const SOLO: Record<string, Act> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  KeyA: "left",
  KeyD: "right",
  KeyW: "up",
  KeyS: "down",
  KeyJ: "a",
  KeyZ: "a",
  KeyF: "a",
  KeyK: "j",
  KeyX: "j",
  KeyG: "j",
  Space: "j",
  KeyL: "d",
  KeyC: "d",
  KeyH: "d",
};
const P1: Record<string, Act> = { KeyA: "left", KeyD: "right", KeyW: "up", KeyS: "down", KeyF: "a", KeyG: "j", KeyH: "d" };
const P2: Record<string, Act> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  Numpad1: "a",
  Numpad2: "j",
  Numpad3: "d",
  Comma: "a",
  Period: "j",
  Slash: "d",
  KeyJ: "a",
  KeyK: "j",
  KeyL: "d",
};

class Pad {
  held = new Set<Act>();
  pressed = new Set<Act>();
  buf: Tok[] = [];
  lastTap: Record<string, number> = {};
  running = 0; // direzione della corsa (0 = no)
  frame = 0;
  shift = false;

  down(a: Act) {
    if (this.held.has(a)) return;
    this.held.add(a);
    this.pressed.add(a);
  }
  up(a: Act) {
    this.held.delete(a);
  }
  clear() {
    this.held.clear();
    this.pressed.clear();
    this.buf = [];
    this.running = 0;
  }

  // face: dove guarda il personaggio (serve a capire "avanti")
  read(face: number): Ctrl {
    const f = ++this.frame;
    const c = blankCtrl();
    const h = this.held;
    c.x = (h.has("right") ? 1 : 0) - (h.has("left") ? 1 : 0);
    c.z = (h.has("down") ? 1 : 0) - (h.has("up") ? 1 : 0);
    c.a = h.has("a");
    c.j = h.has("j");
    c.d = h.has("d");
    const p = this.pressed;
    const tok: Record<Act, Tok["k"]> = { left: "L", right: "R", up: "U", down: "N", a: "A", j: "S", d: "D" };
    for (const a of ["d", "left", "right", "up", "down", "a", "j"] as Act[]) if (p.has(a)) this.buf.push({ k: tok[a], f });
    this.buf = this.buf.filter((t) => f - t.f < 90).slice(-8);
    // corsa: doppio tocco della direzione
    for (const [act, dir] of [
      ["left", -1],
      ["right", 1],
    ] as const) {
      if (p.has(act)) {
        if (f - (this.lastTap[act] ?? -99) < 16) this.running = dir;
        this.lastTap[act] = f;
      }
    }
    if (this.running && c.x !== this.running) this.running = 0;
    c.run = !!this.running || (this.shift && c.x !== 0);
    c.aP = p.has("a");
    c.jP = p.has("j");
    c.dP = p.has("d");
    // tombola: difesa e salto insieme
    if ((c.dP && c.j) || (c.jP && c.d)) {
      const dT = this.buf.filter((t) => t.k === "D" && f - t.f < 8).length;
      const sT = this.buf.filter((t) => t.k === "S" && f - t.f < 8).length;
      if (dT && sT) c.tombola = true;
    }
    if (c.aP || c.jP) c.special = this.detect(f, c.aP ? "A" : "S", face);
    p.clear();
    return c;
  }

  private detect(f: number, btn: "A" | "S", face: number): Ctrl["special"] {
    // dall'ultimo tasto all'indietro: [D] [direzione] [A|S] entro 40 frame
    const recent = this.buf.filter((t) => f - t.f < 40);
    let i = recent.length - 1;
    if (i < 0 || recent[i].k !== btn) return null;
    i--;
    while (i >= 0 && (recent[i].k === "A" || recent[i].k === "S")) i--;
    if (i < 1) return null;
    const dir = recent[i].k;
    if (dir === "D" || dir === "A" || dir === "S") return null;
    let j = i - 1;
    while (j >= 0 && recent[j].k === dir) j--;
    if (j < 0 || recent[j].k !== "D") return null;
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

export function keyDown(e: KeyboardEvent): boolean {
  if (e.key === "Shift") pads[0].shift = true;
  if (twoPlayers) {
    const a1 = P1[e.code];
    const a2 = P2[e.code];
    if (a1) pads[0].down(a1);
    if (a2) pads[1].down(a2);
    return !!(a1 || a2);
  }
  const a = SOLO[e.code];
  if (a) pads[0].down(a);
  return !!a;
}
export function keyUp(e: KeyboardEvent) {
  if (e.key === "Shift") pads[0].shift = false;
  if (twoPlayers) {
    const a1 = P1[e.code];
    const a2 = P2[e.code];
    if (a1) pads[0].up(a1);
    if (a2) pads[1].up(a2);
    return;
  }
  const a = SOLO[e.code];
  if (a) pads[0].up(a);
}
