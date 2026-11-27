// Personaggi, nemici e mosse. Le pose sono angoli dello scheletro di puppet.ts.
import { POSE_IDLE, type Expr, type Look, type Pose } from "./puppet";

export type HitBox = {
  from: number;
  to: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  dz?: number;
  dmg: number;
  kbx: number;
  kby: number;
  fall?: boolean;
  stun?: number;
  heavy?: boolean;
  dizzy?: boolean;
  every?: number; // colpisce di nuovo ogni N frame (mosse rotanti)
};

export type Move = {
  dur: number;
  act: number; // frame in cui la posa di colpo è raggiunta
  p0: Pose;
  p1: Pose;
  hits?: HitBox[];
  vx?: number; // spinta in avanti durante la mossa
  vxFrom?: number;
  vxTo?: number;
  jump?: number; // salto all'inizio
  mp?: number; // ki consumato
  spin?: number; // gira su sé stesso ogni N frame
  flip?: number; // capriola: giri completi durante la mossa (+ in avanti)
  air?: boolean;
  invul?: boolean;
  chain?: string;
  name?: string; // nome mostrato a schermo (speciali)
  sfx?: string; // effetto al frame act
  spawn?: string; // proiettile o effetto lanciato al frame act
  spawnAt?: { at: number; kind: string }; // un secondo effetto più avanti
  heal?: number;
  slam?: boolean; // l'effetto parte all'atterraggio
  fx?: "swish" | "slash" | "kick" | "rise"; // scia disegnata al frame act
  tele?: boolean; // passo d'ombra: sparisce e riappare dietro al nemico
  counter?: [number, number]; // parata zen: finestra in cui un colpo subito fa scattare il contrattacco
  counterMove?: string;
  ball?: boolean; // si arrotola (pancia rotolante)
  statue?: boolean; // diventa una statua di pietra
  expr?: Expr;
  fan?: boolean; // ventaglio aperto
};

export type Seq = "DFA" | "DUA" | "DDA" | "DFJ" | "DUJ" | "DDJ";
export type AiTag = "ranged" | "close" | "dash" | "heal" | "counter" | "far";
export type Special = { seq: Seq; move: string; label: string; info: string; ai: AiTag };

export type FighterDef = {
  id: string;
  name: string;
  title: string;
  desc: string;
  look: Look;
  hp: number;
  mp: number;
  speed: number;
  jump: number;
  scale: number;
  power: number; // moltiplicatore danni
  moves: Record<string, Move>;
  specials: Special[];
  ai?: "brawler" | "fast" | "thrower" | "charger" | "boss";
  score?: number;
};

const P = (o: Partial<Pose>): Pose => ({ ...POSE_IDLE, ...o });

export const POSES = {
  idle: POSE_IDLE,
  idle2: P({ crouch: 1.6, aF: [40, 76], aB: [24, 66], sq: 0.05 }),
  walk1: P({ lean: 6, lF: [32, -14], lB: [-26, -6], aF: [10, 40], aB: [50, 50] }),
  walk2: P({ lean: 6, lF: [-26, -6], lB: [32, -14], aF: [50, 50], aB: [10, 40] }),
  run1: P({ lean: 18, crouch: 2, lF: [60, -50], lB: [-45, -20], aF: [-50, 70], aB: [-40, 60] }),
  run2: P({ lean: 18, crouch: 2, lF: [-45, -20], lB: [60, -50], aF: [-40, 60], aB: [-50, 70] }),
  jump: P({ lean: 4, crouch: 0, lF: [60, -80], lB: [10, -70], aF: [140, 30], aB: [120, 40], sq: -0.06 }),
  fallAir: P({ rot: -40, lean: -10, aF: [150, 20], aB: [120, 20], lF: [40, -30], lB: [10, -20], eyes: 2 }),
  lying: P({ rot: -76, lean: 0, crouch: 14, aF: [170, 0], aB: [150, 0], lF: [10, 0], lB: [-5, 0], eyes: 2 }),
  ko: P({ rot: -76, lean: 0, crouch: 14, aF: [170, 0], aB: [150, 0], lF: [10, 0], lB: [-5, 0], eyes: 1 }),
  getup: P({ lean: 30, crouch: 6, lF: [60, -90], lB: [-20, -40], aF: [40, 20], aB: [30, 20], sq: 0.08 }),
  hurt: P({ lean: -18, crouch: 1, aF: [-30, 40], aB: [-50, 40], lF: [16, -10], lB: [-14, 0], eyes: 2 }),
  hurt2: P({ lean: 22, crouch: 3, aF: [10, 20], aB: [-10, 30], lF: [20, -20], lB: [-10, -10], eyes: 2 }),
  defend: P({ lean: -4, crouch: 3, aF: [80, 100], aB: [70, 105], lF: [22, -18], lB: [-14, -6], sq: 0.05 }),
  dizzy: P({ lean: -8, crouch: 2, aF: [-10, 20], aB: [10, 20], lF: [10, 0], lB: [-10, 0], eyes: 1 }),
  pick: P({ lean: 34, crouch: 7, aF: [50, 0], aB: [40, 10], lF: [50, -70], lB: [-10, -40], sq: 0.08 }),
  hold: P({ aF: [165, 10], aB: [150, 20] }),
  win: P({ aF: [170, 10], aB: [160, 10], lF: [8, 0], lB: [-8, 0], eyes: 3 }),
  eat: P({ lean: -6, aF: [140, 80], aB: [130, 80], eyes: 3 }),
};

// ---------- mosse base, uguali per tutti con portata, potenza e stile diversi ----------
type Style = "fist" | "sword" | "fan" | "paw" | "club";
function basics(reach: number, style: Style = "fist"): Record<string, Move> {
  const sword = style === "sword" || style === "club";
  const fx = sword ? "slash" : style === "fan" ? "swish" : "swish";
  return {
    jab: {
      dur: 15,
      act: 4,
      p0: sword ? P({ lean: -4, aF: [160, 20], aB: [140, 30] }) : P({ lean: 0, aF: [20, 110], aB: [30, 80] }),
      p1: sword ? P({ lean: 16, aF: [70, 10], aB: [60, 20], lF: [22, -6], lB: [-18, 0] }) : P({ lean: 14, aF: [88, 2], aB: [10, 70], lF: [22, -6], lB: [-18, 0] }),
      hits: [{ from: 4, to: 7, x0: 2, x1: 18 + reach, y0: 16, y1: 40, dmg: 6, kbx: 1.4, kby: 0, stun: 16 }],
      vx: 0.7,
      chain: "jab2",
      sfx: "whoosh",
      fx,
      expr: "fierce",
      fan: style === "fan",
    },
    jab2: {
      dur: 16,
      act: 4,
      p0: sword ? P({ lean: 4, aF: [40, 20], aB: [30, 30] }) : P({ lean: 4, aF: [30, 100], aB: [10, 100] }),
      p1: sword ? P({ lean: 14, aF: [140, -10], aB: [120, 0], lF: [22, -8], lB: [-20, 0] }) : P({ lean: 16, aF: [20, 90], aB: [92, 0], lF: [22, -8], lB: [-20, 0] }),
      hits: [{ from: 4, to: 7, x0: 2, x1: 16 + reach, y0: 16, y1: 44, dmg: 7, kbx: 1.6, kby: 0, stun: 18 }],
      vx: 0.9,
      chain: "fin",
      sfx: "whoosh",
      fx: sword ? "rise" : fx,
      expr: "fierce",
      fan: style === "fan",
    },
    fin: {
      dur: 26,
      act: 8,
      p0: P({ lean: -6, crouch: 5, aF: [-20, 110], aB: [40, 80], lF: [30, -40], lB: [-20, -10], sq: 0.1 }),
      p1: sword
        ? P({ lean: 22, crouch: 2, aF: [100, 0], aB: [90, 10], lF: [40, -10], lB: [-30, 0] })
        : style === "paw"
          ? P({ lean: 26, crouch: 2, aF: [95, 0], aB: [85, 0], lF: [30, -10], lB: [-40, 0], sq: -0.1 })
          : P({ lean: -10, crouch: 0, aF: [-30, 60], aB: [10, 60], lF: [100, 0], lB: [-20, 0] }),
      hits: [{ from: 8, to: 11, x0: 0, x1: 18 + reach, y0: 12, y1: 46, dmg: 11, kbx: 2.6, kby: 5.2, fall: true, heavy: true }],
      vx: 1.2,
      sfx: "whoosh",
      fx: sword ? "slash" : "kick",
      expr: "fierce",
      fan: style === "fan",
    },
    runAtk: {
      dur: 26,
      act: 6,
      p0: P({ lean: 20, crouch: 4, aF: [10, 60], aB: [-20, 60] }),
      p1: P({ lean: 34, crouch: 3, aF: [92, 0], aB: [84, 10], lF: [40, -20], lB: [-40, -10], sq: -0.08 }),
      hits: [{ from: 5, to: 13, x0: 0, x1: 18 + reach, y0: 10, y1: 40, dmg: 12, kbx: 3.4, kby: 4, fall: true, heavy: true }],
      vxFrom: 4.4,
      vxTo: 0,
      sfx: "whoosh",
      fx: "swish",
      expr: "fierce",
      fan: style === "fan",
    },
    jumpAtk: {
      dur: 22,
      act: 4,
      air: true,
      p0: P({ lean: 0, lF: [40, -70], lB: [0, -60], aF: [120, 40], aB: [100, 40] }),
      p1: P({ lean: -10, lF: [80, -4], lB: [-10, -80], aF: [130, 20], aB: [40, 30] }),
      hits: [{ from: 4, to: 14, x0: 0, x1: 18 + reach * 0.5, y0: -4, y1: 26, dmg: 10, kbx: 2.4, kby: 2.5, stun: 22, heavy: true }],
      sfx: "whoosh",
      fx: "kick",
      expr: "fierce",
    },
    throw: {
      dur: 18,
      act: 7,
      p0: P({ lean: -10, aF: [175, 40], aB: [60, 30] }),
      p1: P({ lean: 18, aF: [70, 0], aB: [20, 40], lF: [26, -6], lB: [-24, 0] }),
      spawn: "release",
      sfx: "throw",
      expr: "fierce",
    },
  };
}

// ---------- i quattro giocabili ----------
const nino: FighterDef = {
  id: "nino",
  name: "NINO",
  title: "il ninja tascabile",
  desc: "Piccolo, velocissimo, sparisce nel fumo. Le stelline le tira a manciate.",
  look: {
    kind: "ninja",
    skin: "#ffd9c0",
    top: "#3a4a8c",
    trim: "#26315e",
    legs: "#2c3970",
    feet: "#e9e4f0",
    belt: "#ffb13c",
    hair: "#2a2240",
    accent: "#ee4b5a",
    iris: "#5a7ae6",
    hand: "#3a4a8c",
    build: 10.5,
  },
  hp: 180,
  mp: 100,
  speed: 1.8,
  jump: 6.8,
  scale: 0.96,
  power: 0.95,
  moves: {
    ...basics(6),
    shuriken: {
      dur: 24,
      act: 7,
      mp: 18,
      p0: P({ lean: -12, aF: [165, 30], aB: [40, 40] }),
      p1: P({ lean: 16, aF: [95, -5], aB: [10, 40], lF: [26, -8], lB: [-24, 0] }),
      spawn: "shuriken3",
      sfx: "shuriken",
      name: "SHURIKEN A RAFFICA",
      expr: "fierce",
    },
    smokeStep: {
      dur: 36,
      act: 9,
      mp: 24,
      tele: true,
      p0: P({ crouch: 5, aF: [70, 100], aB: [60, 100], sq: 0.12 }),
      p1: P({ lean: -14, crouch: 0, aF: [-30, 60], aB: [20, 50], lF: [100, 0], lB: [-30, 10] }),
      hits: [{ from: 10, to: 18, x0: -4, x1: 26, y0: 8, y1: 42, dmg: 15, kbx: 3, kby: 5.5, fall: true, heavy: true }],
      sfx: "smoke",
      name: "PASSO D'OMBRA",
      expr: "fierce",
    },
    moonKick: {
      dur: 36,
      act: 6,
      mp: 22,
      jump: 6.4,
      vx: 1.4,
      air: true,
      flip: -1,
      p0: P({ crouch: 6, aF: [40, 60], aB: [30, 60], sq: 0.15 }),
      p1: P({ lean: -10, aF: [-40, 50], aB: [-30, 50], lF: [160, 0], lB: [20, -60] }),
      hits: [{ from: 5, to: 20, x0: -6, x1: 24, y0: 6, y1: 54, dz: 13, dmg: 14, kbx: 1.5, kby: 7.6, fall: true, heavy: true }],
      sfx: "rise",
      fx: "rise",
      name: "CALCIO DELLA LUNA",
      expr: "fierce",
    },
    kunaiRain: {
      dur: 34,
      act: 11,
      mp: 30,
      p0: P({ crouch: 4, aF: [178, 0], aB: [172, 0], sq: 0.1 }),
      p1: P({ lean: -14, crouch: 0, aF: [150, 30], aB: [140, 30], lift: 4 }),
      spawn: "kunaiRain",
      sfx: "kunai",
      name: "PIOGGIA DI KUNAI",
      expr: "fierce",
    },
    smokeBomb: {
      dur: 30,
      act: 9,
      mp: 26,
      p0: P({ lean: -8, aF: [160, 30], aB: [40, 40] }),
      p1: P({ lean: 22, crouch: 4, aF: [60, 10], aB: [10, 40], lF: [30, -20], lB: [-24, 0] }),
      spawn: "smokeBomb",
      sfx: "smoke",
      name: "BOMBA FUMOGENA",
      expr: "fierce",
    },
  },
  specials: [
    { seq: "DFA", move: "shuriken", label: "Shuriken a raffica", info: "tre stelline di fila", ai: "ranged" },
    { seq: "DFJ", move: "smokeStep", label: "Passo d'ombra", info: "sparisce e calcia alle spalle", ai: "far" },
    { seq: "DUA", move: "moonKick", label: "Calcio della luna", info: "capriola che lancia in aria", ai: "close" },
    { seq: "DDA", move: "kunaiRain", label: "Pioggia di kunai", info: "lame dal cielo davanti a te", ai: "ranged" },
    { seq: "DDJ", move: "smokeBomb", label: "Bomba fumogena", info: "nuvola che stordisce", ai: "close" },
  ],
};

const samu: FighterDef = {
  id: "samu",
  name: "SAMU",
  title: "il samurai in miniatura",
  desc: "Katana più grande di lui ed elmo con le corna d'oro. Lento, ma ogni taglio pesa.",
  look: {
    kind: "samurai",
    skin: "#ffd9c0",
    top: "#3d5c9e",
    trim: "#24376a",
    legs: "#2b2f4a",
    feet: "#f1ece2",
    belt: "#f4c542",
    hair: "#2a1d26",
    accent: "#d9453b",
    iris: "#a0522d",
    arms: "#3d5c9e",
    wide: true,
    build: 11.5,
    prop: "katana",
  },
  hp: 230,
  mp: 100,
  speed: 1.45,
  jump: 6.2,
  scale: 1.02,
  power: 1.18,
  moves: {
    ...basics(10, "sword"),
    dashSlash: {
      dur: 32,
      act: 6,
      mp: 24,
      invul: true,
      vxFrom: 9,
      vxTo: 0.4,
      p0: P({ crouch: 6, lean: 20, aF: [-50, -20], aB: [-40, -10], sq: 0.12 }),
      p1: P({ lean: 34, crouch: 3, aF: [95, 0], aB: [80, 10], lF: [60, -20], lB: [-50, -10] }),
      hits: [{ from: 6, to: 20, x0: -8, x1: 28, y0: 6, y1: 44, dz: 14, dmg: 18, kbx: 3.6, kby: 5, fall: true, heavy: true }],
      sfx: "slash",
      fx: "slash",
      name: "TAGLIO LAMPO",
      expr: "fierce",
    },
    skySlash: {
      dur: 38,
      act: 7,
      mp: 22,
      jump: 6.6,
      vx: 1,
      air: true,
      p0: P({ crouch: 6, aF: [20, 10], aB: [10, 20], sq: 0.15 }),
      p1: P({ lean: -6, aF: [178, 0], aB: [160, 10], lF: [30, -60], lB: [-10, -30] }),
      hits: [{ from: 6, to: 16, x0: -4, x1: 24, y0: 4, y1: 62, dz: 13, dmg: 15, kbx: 1.2, kby: 8, fall: true, heavy: true }],
      sfx: "slash",
      fx: "rise",
      name: "FENDENTE AL CIELO",
      expr: "fierce",
    },
    windBlade: {
      dur: 30,
      act: 10,
      mp: 22,
      p0: P({ lean: -10, aF: [165, 30], aB: [150, 30] }),
      p1: P({ lean: 18, aF: [80, 0], aB: [70, 10], lF: [26, -6], lB: [-24, 0] }),
      spawn: "windBlade",
      sfx: "wind",
      fx: "slash",
      name: "ONDA DI VENTO",
      expr: "fierce",
    },
    quake: {
      dur: 42,
      act: 16,
      mp: 30,
      p0: P({ lean: -10, aF: [178, 0], aB: [172, 0], lift: 3, sq: -0.08 }),
      p1: P({ lean: 34, crouch: 7, aF: [55, 20], aB: [50, 25], lF: [40, -40], lB: [-40, -10], sq: 0.14 }),
      spawn: "quake",
      sfx: "quake",
      name: "PESTONE SISMICO",
      expr: "fierce",
    },
    zen: {
      dur: 48,
      act: 4,
      mp: 14,
      counter: [3, 42],
      counterMove: "zenStrike",
      p0: P({ crouch: 3, aF: [30, 100], aB: [25, 100] }),
      p1: P({ crouch: 4, lean: -2, aF: [20, 110], aB: [15, 110], lF: [25, -20], lB: [-20, -10] }),
      sfx: "zen",
      name: "PARATA ZEN",
      expr: "calm",
    },
    zenStrike: {
      dur: 30,
      act: 5,
      invul: true,
      vxFrom: 6.5,
      vxTo: 0,
      p0: P({ crouch: 5, aF: [-40, -10], aB: [-30, 0] }),
      p1: P({ lean: 30, crouch: 2, aF: [100, 0], aB: [90, 0], lF: [60, -20], lB: [-50, -10] }),
      hits: [{ from: 4, to: 13, x0: -10, x1: 32, y0: 4, y1: 50, dz: 16, dmg: 24, kbx: 4.2, kby: 6, fall: true, heavy: true }],
      sfx: "counter",
      fx: "slash",
      name: "CONTRATTACCO!",
      expr: "fierce",
    },
  },
  specials: [
    { seq: "DFA", move: "dashSlash", label: "Taglio lampo", info: "scatto che attraversa tutti", ai: "dash" },
    { seq: "DUA", move: "skySlash", label: "Fendente al cielo", info: "taglio verso l'alto", ai: "close" },
    { seq: "DFJ", move: "windBlade", label: "Onda di vento", info: "mezzaluna che trapassa", ai: "ranged" },
    { seq: "DDA", move: "quake", label: "Pestone sismico", info: "onda d'urto da entrambi i lati", ai: "close" },
    { seq: "DDJ", move: "zen", label: "Parata zen", info: "se ti colpiscono, contrattacca", ai: "counter" },
  ],
};

const momo: FighterDef = {
  id: "momo",
  name: "MOMO",
  title: "la kunoichi dei ciliegi",
  desc: "Ventaglio d'acciaio e petali taglienti. Si cura con la fioritura.",
  look: {
    kind: "kunoichi",
    skin: "#ffdcc6",
    top: "#7a5ad8",
    trim: "#ffd6e6",
    legs: "#3a2c4a",
    feet: "#fff0f6",
    belt: "#ff6f9a",
    hair: "#ff8fb5",
    accent: "#ff6f9a",
    iris: "#d0508a",
    skirt: "#5c3fb0",
    build: 10.2,
    prop: "fan",
  },
  hp: 200,
  mp: 110,
  speed: 1.65,
  jump: 6.6,
  scale: 0.96,
  power: 1,
  moves: {
    ...basics(8, "fan"),
    petalStorm: {
      dur: 30,
      act: 10,
      mp: 22,
      p0: P({ lean: -12, aF: [160, 20], aB: [40, 40] }),
      p1: P({ lean: 16, aF: [85, 0], aB: [10, 40], lF: [26, -6], lB: [-24, 0] }),
      spawn: "petals",
      sfx: "petals",
      fx: "swish",
      name: "TEMPESTA DI PETALI",
      expr: "fierce",
      fan: true,
    },
    kunaiFan: {
      dur: 24,
      act: 7,
      mp: 18,
      p0: P({ lean: -10, aF: [130, 60], aB: [160, 30] }),
      p1: P({ lean: 16, aF: [95, -5], aB: [80, 0], lF: [26, -8], lB: [-24, 0] }),
      spawn: "kunaiFan",
      sfx: "kunai",
      name: "VENTAGLIO DI KUNAI",
      expr: "fierce",
    },
    fanTornado: {
      dur: 42,
      act: 4,
      mp: 28,
      jump: 4.8,
      vx: 1.3,
      spin: 3,
      air: true,
      p0: P({ crouch: 5, aF: [90, 0], aB: [90, 0], sq: 0.1 }),
      p1: P({ lean: 0, aF: [95, 0], aB: [85, 0], lF: [40, -60], lB: [-20, -50] }),
      hits: [{ from: 4, to: 36, x0: -22, x1: 28, y0: 0, y1: 48, dz: 14, dmg: 6, kbx: 2, kby: 4.5, stun: 22, every: 8, heavy: true }],
      sfx: "tornado",
      name: "TORNADO DEL VENTAGLIO",
      expr: "fierce",
      fan: true,
    },
    slide: {
      dur: 30,
      act: 5,
      mp: 16,
      vxFrom: 7,
      vxTo: 0,
      p0: P({ crouch: 6, lean: 10, sq: 0.1 }),
      p1: P({ rot: -28, lean: -6, crouch: 9, aF: [-60, 40], aB: [-80, 40], lF: [95, 0], lB: [40, -60] }),
      hits: [{ from: 5, to: 20, x0: 0, x1: 24, y0: 0, y1: 20, dz: 12, dmg: 12, kbx: 2, kby: 6.4, fall: true, heavy: true }],
      sfx: "slide",
      name: "SCIVOLATA DEL PETALO",
      expr: "fierce",
    },
    bloom: {
      dur: 56,
      act: 18,
      mp: 40,
      heal: 40,
      p0: P({ crouch: 2, aF: [110, 120], aB: [80, 100] }),
      p1: P({ lean: -10, aF: [170, 20], aB: [160, 20], eyes: 3, lift: 3 }),
      spawn: "bloom",
      sfx: "heal",
      name: "FIORITURA",
      fan: true,
    },
  },
  specials: [
    { seq: "DFA", move: "petalStorm", label: "Tempesta di petali", info: "vortice di petali che trapassa", ai: "ranged" },
    { seq: "DFJ", move: "kunaiFan", label: "Ventaglio di kunai", info: "tre lame a ventaglio", ai: "ranged" },
    { seq: "DUA", move: "fanTornado", label: "Tornado del ventaglio", info: "trottola in aria", ai: "close" },
    { seq: "DDA", move: "slide", label: "Scivolata del petalo", info: "scivolata che fa cadere", ai: "dash" },
    { seq: "DDJ", move: "bloom", label: "Fioritura", info: "recupera vita e respinge", ai: "heal" },
  ],
};

const pancetta: FighterDef = {
  id: "pancetta",
  name: "PANCETTA",
  title: "il tanuki monaco",
  desc: "Pancione, rosario e una foglia magica in testa. Si trasforma in statua e rotola.",
  look: {
    kind: "tanuki",
    skin: "#b07a52",
    top: "#b07a52",
    trim: "#8a5a3a",
    legs: "#4a3326",
    feet: "#4a3326",
    belt: "#e8873a",
    hair: "#4a3326",
    accent: "#ef8a2f",
    iris: "#7a4a2a",
    hand: "#4a3326",
    arms: "#a06c46",
    belly: "#f6e6c8",
    build: 13,
  },
  hp: 250,
  mp: 100,
  speed: 1.35,
  jump: 6,
  scale: 1.06,
  power: 1.12,
  moves: {
    ...basics(5, "paw"),
    onibi: {
      dur: 30,
      act: 11,
      mp: 22,
      p0: P({ lean: -10, crouch: 2, aF: [120, 90], aB: [110, 90] }),
      p1: P({ lean: 14, aF: [90, 0], aB: [88, 0], lF: [26, -6], lB: [-24, 0] }),
      spawn: "onibi",
      sfx: "fire",
      name: "FUOCO FATUO",
      expr: "fierce",
    },
    roll: {
      dur: 56,
      act: 8,
      mp: 30,
      ball: true,
      vxFrom: 6.6,
      vxTo: 2.4,
      p0: P({ crouch: 6, sq: 0.15 }),
      p1: P({ crouch: 6 }),
      hits: [{ from: 8, to: 50, x0: -14, x1: 16, y0: 0, y1: 28, dz: 14, dmg: 7, kbx: 3, kby: 4.6, stun: 20, every: 9, heavy: true }],
      sfx: "roll",
      name: "PANCIA ROTOLANTE",
      expr: "fierce",
    },
    sumo: {
      dur: 50,
      act: 14,
      mp: 30,
      jump: 7.2,
      vx: 1.5,
      air: true,
      slam: true,
      p0: P({ lean: -10, crouch: 3, aF: [178, 0], aB: [170, 10], lF: [60, -70], lB: [0, -60] }),
      p1: P({ lean: 10, crouch: 4, aF: [90, 10], aB: [80, 10], lF: [80, -50], lB: [-40, -20], sq: 0.1 }),
      spawn: "slam",
      sfx: "jumpBig",
      name: "SALTO DEL SUMO",
      expr: "fierce",
    },
    thunder: {
      dur: 48,
      act: 16,
      mp: 34,
      p0: P({ crouch: 3, lean: -8, aF: [60, 100], aB: [55, 100] }),
      p1: P({ crouch: 4, lean: -16, aF: [170, 10], aB: [160, 10], sq: 0.06 }),
      spawn: "thunder",
      sfx: "drum",
      name: "TAMBURO DEL TUONO",
      expr: "fierce",
    },
    statue: {
      dur: 82,
      act: 8,
      mp: 24,
      statue: true,
      invul: true,
      p0: P({ crouch: 4, aF: [120, 100], aB: [110, 100], sq: 0.1 }),
      p1: P({ crouch: 3, aF: [100, 110], aB: [95, 110], lF: [8, 0], lB: [-8, 0] }),
      spawnAt: { at: 74, kind: "stoneBurst" },
      sfx: "poof",
      name: "STATUA DI PIETRA",
      expr: "calm",
    },
  },
  specials: [
    { seq: "DFA", move: "onibi", label: "Fuoco fatuo", info: "fiammella che rimbalza", ai: "ranged" },
    { seq: "DFJ", move: "roll", label: "Pancia rotolante", info: "palla che travolge", ai: "dash" },
    { seq: "DUA", move: "sumo", label: "Salto del sumo", info: "atterra con un'onda d'urto", ai: "close" },
    { seq: "DDA", move: "thunder", label: "Tamburo del tuono", info: "fulmini sui nemici vicini", ai: "far" },
    { seq: "DDJ", move: "statue", label: "Statua di pietra", info: "invulnerabile, poi esplode", ai: "counter" },
  ],
};

export const HEROES: FighterDef[] = [nino, samu, momo, pancetta];

// ---------- nemici del dojo ----------
export const ENEMIES: Record<string, FighterDef> = {
  brigante: {
    id: "brigante",
    name: "BRIGANTE",
    title: "",
    desc: "",
    look: { kind: "bandit", skin: "#f6cfb2", top: "#6c5a86", trim: "#4a3d60", legs: "#4a3d60", feet: "#2e2638", belt: "#2e2638", hair: "#2e2638", accent: "#4b4f6e", build: 11.5 },
    hp: 70,
    mp: 0,
    speed: 1.05,
    jump: 5.5,
    scale: 1,
    power: 0.6,
    moves: basics(3),
    specials: [],
    ai: "brawler",
    score: 100,
  },
  kappetto: {
    id: "kappetto",
    name: "KAPPETTO",
    title: "",
    desc: "",
    look: { kind: "kappa", skin: "#79c57a", top: "#79c57a", trim: "#5aa25c", legs: "#5aa25c", feet: "#5aa25c", belt: "#3f7f4a", hair: "#2f6b45", accent: "#6f8a3e", build: 10 },
    hp: 38,
    mp: 0,
    speed: 1.9,
    jump: 6.4,
    scale: 0.8,
    power: 0.45,
    moves: basics(2),
    specials: [],
    ai: "fast",
    score: 80,
  },
  tenguino: {
    id: "tenguino",
    name: "TENGUINO",
    title: "",
    desc: "",
    look: { kind: "tengu", skin: "#30324a", top: "#f2ead8", trim: "#c9bfa6", legs: "#e6dcc4", feet: "#7a4a2a", belt: "#3a3550", hair: "#1d1b26", accent: "#f0663f", hand: "#f2b33d", build: 10.5 },
    hp: 45,
    mp: 0,
    speed: 1.35,
    jump: 6,
    scale: 0.86,
    power: 0.55,
    moves: {
      ...basics(2),
      feather: {
        dur: 30,
        act: 14,
        p0: P({ lean: -14, crouch: 2, aF: [175, 40], aB: [50, 30] }),
        p1: P({ lean: 16, aF: [80, 0], aB: [10, 40], lF: [26, -6], lB: [-24, 0] }),
        spawn: "feather",
        sfx: "throw",
      },
    },
    specials: [],
    ai: "thrower",
    score: 110,
  },
  onino: {
    id: "onino",
    name: "ONINO",
    title: "",
    desc: "",
    look: { kind: "oni", skin: "#e8604f", top: "#e8604f", trim: "#c44a3c", legs: "#f2c230", feet: "#c44a3c", belt: "#f2c230", hair: "#3a2240", accent: "#f2c230", build: 12.5, prop: "club" },
    hp: 90,
    mp: 0,
    speed: 1.2,
    jump: 5.6,
    scale: 1.1,
    power: 0.7,
    moves: {
      ...basics(8, "club"),
      ram: {
        dur: 40,
        act: 10,
        p0: P({ lean: -10, crouch: 4, aF: [170, 20], aB: [160, 30], lF: [40, -60], lB: [-30, -20] }),
        p1: P({ lean: 40, crouch: 4, aF: [100, 0], aB: [90, 0], lF: [60, -40], lB: [-50, -10] }),
        hits: [{ from: 10, to: 34, x0: 0, x1: 26, y0: 10, y1: 44, dmg: 13, kbx: 4, kby: 4.5, fall: true, heavy: true }],
        vxFrom: 0,
        vxTo: 5.5,
        sfx: "whoosh",
        fx: "slash",
        expr: "angry",
      },
    },
    specials: [],
    ai: "charger",
    score: 140,
  },
};

export const BOSS: FighterDef = {
  id: "darumone",
  name: "IL DARUMONE",
  title: "",
  desc: "",
  look: ENEMIES.brigante.look,
  hp: 540,
  mp: 0,
  speed: 0.9,
  jump: 7,
  scale: 1.45,
  power: 1,
  moves: {},
  specials: [],
  ai: "boss",
  score: 2000,
};

// tasti mostrati per ogni sequenza (D difesa, A attacco, S salto)
export const SEQ_LABEL: Record<Seq, string[]> = {
  DFA: ["D", "→", "A"],
  DUA: ["D", "↑", "A"],
  DDA: ["D", "↓", "A"],
  DFJ: ["D", "→", "S"],
  DUJ: ["D", "↑", "S"],
  DDJ: ["D", "↓", "S"],
};
