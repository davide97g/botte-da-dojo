// Personaggi, nemici e mosse. Le pose sono angoli dello scheletro di puppet.ts.
import { POSE_IDLE, type Look, type Pose } from "./puppet";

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
  p2?: Pose; // posa di ritorno (se diversa da quella base)
  hits?: HitBox[];
  vx?: number; // spinta in avanti durante la mossa
  vxFrom?: number;
  vxTo?: number;
  jump?: number; // salto all'inizio
  lift?: number; // vola a questa altezza (volo sulla scopa)
  mp?: number;
  spin?: number; // gira su sé stesso ogni N frame
  air?: boolean;
  invul?: boolean;
  chain?: string;
  name?: string; // nome mostrato a schermo (speciali)
  sfx?: string; // effetto al frame act
  spawn?: string; // proiettile o effetto lanciato al frame act
  heal?: number;
  slam?: boolean; // l'effetto parte all'atterraggio
};

export type Seq = "DFA" | "DUA" | "DDA" | "DFJ" | "DUJ" | "DDJ";
export type Special = { seq: Seq; move: string; label: string; info: string };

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
  idle2: P({ crouch: 2, aF: [38, 78], aB: [22, 72] }),
  walk1: P({ lean: 6, lF: [28, -14], lB: [-24, -6], aF: [10, 50], aB: [45, 60] }),
  walk2: P({ lean: 6, lF: [-24, -6], lB: [28, -14], aF: [45, 60], aB: [10, 50] }),
  run1: P({ lean: 18, crouch: 2, lF: [50, -50], lB: [-40, -20], aF: [-30, 80], aB: [70, 60] }),
  run2: P({ lean: 18, crouch: 2, lF: [-40, -20], lB: [50, -50], aF: [70, 60], aB: [-30, 80] }),
  jump: P({ lean: 6, crouch: 0, lF: [55, -80], lB: [10, -70], aF: [130, 30], aB: [110, 40] }),
  fallAir: P({ rot: -40, lean: -10, aF: [150, 20], aB: [120, 20], lF: [40, -30], lB: [10, -20], eyes: 2 }),
  lying: P({ rot: -90, lean: 0, crouch: 14, aF: [170, 0], aB: [150, 0], lF: [10, 0], lB: [-5, 0], eyes: 2 }),
  ko: P({ rot: -90, lean: 0, crouch: 14, aF: [170, 0], aB: [150, 0], lF: [10, 0], lB: [-5, 0], eyes: 1 }),
  getup: P({ lean: 40, crouch: 8, lF: [60, -90], lB: [-20, -40], aF: [40, 20], aB: [30, 20] }),
  hurt: P({ lean: -18, crouch: 1, aF: [-30, 40], aB: [-50, 40], lF: [16, -10], lB: [-14, 0], eyes: 2 }),
  hurt2: P({ lean: 22, crouch: 3, aF: [10, 20], aB: [-10, 30], lF: [20, -20], lB: [-10, -10], eyes: 2 }),
  defend: P({ lean: -4, crouch: 3, aF: [75, 110], aB: [65, 115], lF: [22, -18], lB: [-14, -6] }),
  dizzy: P({ lean: -8, crouch: 2, aF: [-10, 20], aB: [10, 20], lF: [10, 0], lB: [-10, 0], eyes: 2 }),
  pick: P({ lean: 40, crouch: 7, aF: [40, 0], aB: [30, 10], lF: [50, -70], lB: [-10, -40] }),
  hold: P({ aF: [165, 10], aB: [150, 20] }),
  win: P({ aF: [170, 10], aB: [160, 10], lF: [8, 0], lB: [-8, 0] }),
};

// ---------- mosse base, uguali per tutti con portata e potenza diverse ----------
function basics(reach: number, look: Partial<Record<"fin", Pose>> = {}): Record<string, Move> {
  return {
    jab: {
      dur: 15,
      act: 4,
      p0: P({ lean: 0, aF: [20, 110], aB: [30, 80] }),
      p1: P({ lean: 14, aF: [88, 2], aB: [10, 70], lF: [20, -6], lB: [-18, 0] }),
      hits: [{ from: 4, to: 7, x0: 2, x1: 18 + reach, y0: 20, y1: 40, dmg: 6, kbx: 1.4, kby: 0, stun: 16 }],
      vx: 0.6,
      chain: "jab2",
      sfx: "whoosh",
    },
    jab2: {
      dur: 16,
      act: 4,
      p0: P({ lean: 4, aF: [30, 100], aB: [10, 100] }),
      p1: P({ lean: 16, aF: [20, 90], aB: [92, 0], lF: [22, -8], lB: [-20, 0] }),
      hits: [{ from: 4, to: 7, x0: 2, x1: 16 + reach, y0: 20, y1: 40, dmg: 7, kbx: 1.6, kby: 0, stun: 18 }],
      vx: 0.8,
      chain: "fin",
      sfx: "whoosh",
    },
    fin: {
      dur: 26,
      act: 8,
      p0: P({ lean: -6, crouch: 5, aF: [-20, 110], aB: [40, 80], lF: [30, -40], lB: [-20, -10] }),
      p1: look.fin ?? P({ lean: 8, crouch: 0, aF: [160, 5], aB: [-20, 60], lF: [30, -10], lB: [-30, 0] }),
      hits: [{ from: 8, to: 11, x0: 0, x1: 18 + reach, y0: 18, y1: 48, dmg: 11, kbx: 2.6, kby: 5.2, fall: true, heavy: true }],
      vx: 1,
      sfx: "whoosh",
    },
    runAtk: {
      dur: 26,
      act: 6,
      p0: P({ lean: 20, crouch: 4, aF: [10, 60], aB: [-20, 60] }),
      p1: P({ lean: 34, crouch: 3, aF: [88, 0], aB: [80, 10], lF: [40, -20], lB: [-40, -10] }),
      hits: [{ from: 5, to: 13, x0: 0, x1: 18 + reach, y0: 14, y1: 40, dmg: 12, kbx: 3.4, kby: 4, fall: true, heavy: true }],
      vxFrom: 4.2,
      vxTo: 0,
      sfx: "whoosh",
    },
    jumpAtk: {
      dur: 22,
      act: 4,
      air: true,
      p0: P({ lean: 0, lF: [40, -70], lB: [0, -60], aF: [120, 40], aB: [100, 40] }),
      p1: P({ lean: -10, lF: [70, -4], lB: [-10, -80], aF: [130, 20], aB: [40, 30] }),
      hits: [{ from: 4, to: 14, x0: 0, x1: 18 + reach * 0.5, y0: -4, y1: 26, dmg: 10, kbx: 2.4, kby: 2.5, stun: 22, heavy: true }],
      sfx: "whoosh",
    },
    throw: {
      dur: 18,
      act: 7,
      p0: P({ lean: -10, aF: [175, 40], aB: [60, 30] }),
      p1: P({ lean: 18, aF: [70, 0], aB: [20, 40], lF: [26, -6], lB: [-24, 0] }),
      spawn: "release",
      sfx: "throw",
    },
  };
}

// ---------- i quattro giocabili ----------
const befana: FighterDef = {
  id: "befana",
  name: "BEFANA",
  title: "la vecchina della scopa",
  desc: "Lenta ad alzarsi, ma con la scopa arriva lontano. Carbone per tutti.",
  look: {
    skin: "#e2b08e",
    hair: "#d8d8d8",
    top: "#6b4a3a",
    legs: "#3b3040",
    shoes: "#2a2020",
    head: "scarf",
    hat: "#4b2f5e",
    hat2: "#e0a030",
    bigNose: true,
    skirt: "#5b3b6b",
    apron: "#8a7a5a",
    prop: "broom",
  },
  hp: 200,
  mp: 100,
  speed: 1.55,
  jump: 6.4,
  scale: 1,
  power: 1,
  moves: {
    ...basics(8),
    coal: {
      dur: 26,
      act: 9,
      mp: 20,
      p0: P({ lean: -12, aF: [175, 30], aB: [40, 40] }),
      p1: P({ lean: 18, aF: [80, -10], aB: [10, 40], lF: [26, -8], lB: [-24, 0] }),
      spawn: "coal",
      sfx: "coal",
      name: "CARBONE!",
    },
    broomSpin: {
      dur: 40,
      act: 4,
      mp: 30,
      jump: 4.6,
      vx: 1.2,
      spin: 3,
      air: true,
      p0: P({ crouch: 5, aF: [90, 0], aB: [90, 0] }),
      p1: P({ lean: 0, aF: [95, 0], aB: [85, 0], lF: [40, -60], lB: [-20, -50] }),
      hits: [{ from: 4, to: 34, x0: -22, x1: 30, y0: 0, y1: 46, dz: 14, dmg: 6, kbx: 2, kby: 4.5, stun: 22, every: 8, heavy: true }],
      sfx: "broomSpin",
      name: "SCOPA ROTANTE",
    },
    broomFly: {
      dur: 44,
      act: 6,
      mp: 35,
      lift: 14,
      invul: true,
      vxFrom: 6.5,
      vxTo: 3,
      p0: P({ crouch: 6, aF: [60, 20], aB: [50, 20] }),
      p1: P({ lean: 28, crouch: 4, aF: [100, -60], aB: [90, -50], lF: [80, -80], lB: [60, -70] }),
      hits: [{ from: 6, to: 40, x0: -6, x1: 30, y0: -16, y1: 40, dz: 14, dmg: 15, kbx: 3.6, kby: 5.5, fall: true, heavy: true }],
      sfx: "fly",
      name: "VOLO DI SCOPA",
    },
  },
  specials: [
    { seq: "DFA", move: "coal", label: "Carbone!", info: "lancia un pezzo di carbone" },
    { seq: "DUA", move: "broomSpin", label: "Scopa rotante", info: "gira in aria e solleva" },
    { seq: "DFJ", move: "broomFly", label: "Volo di scopa", info: "attraversa tutti in volo" },
  ],
};

const zampognaro: FighterDef = {
  id: "zampognaro",
  name: "ZAMPOGNARO",
  title: "il pastore d'Abruzzo",
  desc: "Robusto. Suona la zampogna così forte che le note fanno male.",
  look: {
    skin: "#d49a74",
    hair: "#3a2618",
    top: "#8c2f2f",
    legs: "#6b5640",
    shoes: "#3a2a1a",
    head: "cone",
    hat: "#1e1a1e",
    hat2: "#d43a3a",
    beard: "#3a2618",
    vest: "#ece4cf",
    bagpipe: true,
    build: 10,
  },
  hp: 240,
  mp: 100,
  speed: 1.4,
  jump: 6,
  scale: 1.05,
  power: 1.15,
  moves: {
    ...basics(4),
    soundWave: {
      dur: 28,
      act: 10,
      mp: 22,
      p0: P({ lean: -14, crouch: 2, aF: [100, 100], aB: [80, 100] }),
      p1: P({ lean: 10, aF: [110, 90], aB: [90, 90] }),
      spawn: "wave",
      sfx: "wave",
      name: "SUONATA FURIOSA",
    },
    sour: {
      dur: 40,
      act: 12,
      mp: 35,
      p0: P({ lean: -20, crouch: 4, aF: [120, 80], aB: [100, 90] }),
      p1: P({ lean: -26, crouch: 0, aF: [130, 70], aB: [110, 80], lF: [30, -10], lB: [-30, 0] }),
      spawn: "sour",
      sfx: "sour",
      name: "NOTA STONATA",
    },
    sheep: {
      dur: 30,
      act: 10,
      mp: 40,
      p0: P({ lean: -8, aF: [160, 20], aB: [150, 30] }),
      p1: P({ lean: 16, aF: [80, 0], aB: [70, 10], lF: [26, -6], lB: [-24, 0] }),
      spawn: "sheep",
      sfx: "sheep",
      name: "CARICA DEL GREGGE",
    },
  },
  specials: [
    { seq: "DFA", move: "soundWave", label: "Suonata furiosa", info: "onda di note che trapassa" },
    { seq: "DDA", move: "sour", label: "Nota stonata", info: "stordisce chi è vicino" },
    { seq: "DFJ", move: "sheep", label: "Carica del gregge", info: "manda avanti le pecore" },
  ],
};

const nonna: FighterDef = {
  id: "nonna",
  name: "NONNA PINA",
  title: "la regina del mattarello",
  desc: "Fa i tortellini da sessant'anni. Ha visto di peggio.",
  look: {
    skin: "#eab896",
    hair: "#cfcfd6",
    top: "#3e6e8e",
    legs: "#d6b8a0",
    shoes: "#3a2a30",
    head: "bun",
    glasses: true,
    skirt: "#4a4a5e",
    apron: "#f3efe6",
    prop: "pin",
  },
  hp: 190,
  mp: 110,
  speed: 1.5,
  jump: 6.2,
  scale: 0.95,
  power: 1.05,
  moves: {
    ...basics(6),
    pasta: {
      dur: 26,
      act: 8,
      mp: 22,
      p0: P({ lean: -8, aF: [160, 40], aB: [140, 40] }),
      p1: P({ lean: 14, aF: [90, 0], aB: [80, 0], lF: [24, -6], lB: [-22, 0] }),
      spawn: "pasta",
      sfx: "pasta",
      name: "PIOGGIA DI TORTELLINI",
    },
    slam: {
      dur: 46,
      act: 14,
      mp: 32,
      jump: 6.4,
      vx: 1.6,
      air: true,
      slam: true,
      p0: P({ lean: -14, crouch: 3, aF: [178, 0], aB: [170, 10], lF: [40, -70], lB: [0, -60] }),
      p1: P({ lean: 24, crouch: 4, aF: [80, -10], aB: [70, 0], lF: [30, -40], lB: [-20, -20] }),
      spawn: "slam",
      sfx: "slam",
      name: "MATTARELLATA",
    },
    soup: {
      dur: 60,
      act: 20,
      mp: 40,
      heal: 45,
      p0: P({ crouch: 2, aF: [110, 120], aB: [80, 100] }),
      p1: P({ lean: -14, aF: [150, 120], aB: [90, 110], eyes: 2 }),
      spawn: "soup",
      sfx: "heal",
      name: "BRODO CALDO",
    },
  },
  specials: [
    { seq: "DFA", move: "pasta", label: "Pioggia di tortellini", info: "tre tortellini a ventaglio" },
    { seq: "DUA", move: "slam", label: "Mattarellata", info: "salta e schiaccia: onda d'urto" },
    { seq: "DDJ", move: "soup", label: "Brodo caldo", info: "recupera vita" },
  ],
};

const pasticcere: FighterDef = {
  id: "pasticcere",
  name: "GINO",
  title: "il pasticcere",
  desc: "Sforna panettoni da combattimento. Zucchero a velo negli occhi.",
  look: {
    skin: "#e7b28e",
    hair: "#2a1d17",
    top: "#f4f1ea",
    legs: "#43434f",
    shoes: "#1f1f24",
    head: "toque",
    mustache: "#2a1d17",
    scarf2: "#d43a3a",
    prop: "spatula",
  },
  hp: 210,
  mp: 100,
  speed: 1.65,
  jump: 6.5,
  scale: 1,
  power: 1,
  moves: {
    ...basics(7),
    panettone: {
      dur: 30,
      act: 11,
      mp: 28,
      p0: P({ lean: -16, crouch: 3, aF: [170, 40], aB: [160, 40] }),
      p1: P({ lean: 16, aF: [120, 0], aB: [110, 0], lF: [26, -6], lB: [-24, 0] }),
      spawn: "panettone",
      sfx: "throw",
      name: "PANETTONE VOLANTE",
    },
    sugar: {
      dur: 34,
      act: 10,
      mp: 32,
      p0: P({ lean: -6, aF: [60, 100], aB: [40, 90] }),
      p1: P({ lean: 12, aF: [100, -10], aB: [80, 20] }),
      spawn: "sugar",
      sfx: "sugar",
      name: "ZUCCHERO A VELO",
    },
    whirl: {
      dur: 42,
      act: 4,
      mp: 30,
      spin: 3,
      vxFrom: 4.4,
      vxTo: 1,
      p0: P({ crouch: 4, aF: [90, 0], aB: [90, 0] }),
      p1: P({ lean: 6, crouch: 2, aF: [95, 0], aB: [95, 0], lF: [30, -20], lB: [-30, -10] }),
      hits: [
        { from: 4, to: 32, x0: -20, x1: 24, y0: 6, y1: 42, dz: 13, dmg: 5, kbx: 1.6, kby: 0, stun: 14, every: 7 },
        { from: 33, to: 38, x0: -20, x1: 26, y0: 6, y1: 42, dz: 13, dmg: 9, kbx: 3.4, kby: 5, fall: true, heavy: true },
      ],
      sfx: "spin",
      name: "FRUSTA ROTANTE",
    },
  },
  specials: [
    { seq: "DFA", move: "panettone", label: "Panettone volante", info: "parabola che esplode" },
    { seq: "DDA", move: "sugar", label: "Zucchero a velo", info: "nuvola che congela" },
    { seq: "DFJ", move: "whirl", label: "Frusta rotante", info: "trottola in avanti" },
  ],
};

export const HEROES: FighterDef[] = [befana, zampognaro, nonna, pasticcere];

// ---------- nemici della sagra ----------
export const ENEMIES: Record<string, FighterDef> = {
  babbo: {
    id: "babbo",
    name: "BABBO ABUSIVO",
    title: "",
    desc: "",
    look: { skin: "#ebb594", hair: "#f4f1ea", top: "#c0392b", legs: "#a8322a", shoes: "#1c1c22", head: "santa", beard: "#f4f1ea", belt: "#1c1c22", sack: true, build: 11 },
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
  elfo: {
    id: "elfo",
    name: "ELFO PRECARIO",
    title: "",
    desc: "",
    look: { skin: "#f0c09c", hair: "#c46a2a", top: "#2e8b57", legs: "#c0392b", shoes: "#2e6b3a", head: "elf", hat: "#2e8b57", hat2: "#f4f1ea", belt: "#3a2a1a" },
    hp: 38,
    mp: 0,
    speed: 1.9,
    jump: 6.2,
    scale: 0.78,
    power: 0.45,
    moves: basics(2),
    specials: [],
    ai: "fast",
    score: 80,
  },
  monello: {
    id: "monello",
    name: "MONELLO",
    title: "",
    desc: "",
    look: { skin: "#eab896", hair: "#6b3a1a", top: "#3a6ec0", legs: "#2a2a3a", shoes: "#c0392b", head: "beanie", hat: "#f2c94c", hat2: "#c0392b", scarf2: "#f2c94c" },
    hp: 45,
    mp: 0,
    speed: 1.35,
    jump: 6,
    scale: 0.84,
    power: 0.55,
    moves: {
      ...basics(2),
      snowball: {
        dur: 30,
        act: 14,
        p0: P({ lean: -14, crouch: 2, aF: [175, 40], aB: [50, 30] }),
        p1: P({ lean: 16, aF: [80, 0], aB: [10, 40], lF: [26, -6], lB: [-24, 0] }),
        spawn: "snowball",
        sfx: "throw",
      },
    },
    specials: [],
    ai: "thrower",
    score: 110,
  },
  renna: {
    id: "renna",
    name: "ULTRÀ DELLA RENNA",
    title: "",
    desc: "",
    look: { skin: "#d9a07c", hair: "#3a2618", top: "#7a4a24", legs: "#3a3040", shoes: "#1c1c22", head: "antlers", hat: "#c0392b", scarf2: "#c0392b", build: 11 },
    hp: 90,
    mp: 0,
    speed: 1.2,
    jump: 5.6,
    scale: 1.08,
    power: 0.7,
    moves: {
      ...basics(4),
      ram: {
        dur: 40,
        act: 10,
        p0: P({ lean: 30, crouch: 6, aF: [-30, 40], aB: [-40, 40], lF: [40, -60], lB: [-30, -20] }),
        p1: P({ lean: 55, crouch: 4, aF: [-40, 30], aB: [-50, 30], lF: [50, -40], lB: [-50, -10] }),
        hits: [{ from: 10, to: 34, x0: 0, x1: 22, y0: 14, y1: 44, dmg: 13, kbx: 4, kby: 4.5, fall: true, heavy: true }],
        vxFrom: 0,
        vxTo: 5.5,
        sfx: "whoosh",
      },
    },
    specials: [],
    ai: "charger",
    score: 140,
  },
};

export const BOSS: FighterDef = {
  id: "gonfiabilone",
  name: "IL GONFIABILONE",
  title: "",
  desc: "",
  look: ENEMIES.babbo.look,
  hp: 520,
  mp: 0,
  speed: 0.9,
  jump: 7,
  scale: 1.5,
  power: 1,
  moves: {},
  specials: [],
  ai: "boss",
  score: 2000,
};

export const SEQ_LABEL: Record<Seq, string[]> = {
  DFA: ["D", "→", "A"],
  DUA: ["D", "↑", "A"],
  DDA: ["D", "↓", "A"],
  DFJ: ["D", "→", "S"],
  DUJ: ["D", "↑", "S"],
  DDJ: ["D", "↓", "S"],
};

// La Smorfia napoletana: i numeri della tombola con il loro significato (solo quelli da famiglia).
export const SMORFIA: Record<number, string> = {
  1: "l'Italia",
  3: "la gatta",
  4: "il maiale",
  8: "la Madonna",
  10: "i fagioli",
  11: "i topolini",
  13: "Sant'Antonio",
  14: "l'ubriaco",
  18: "il sangue",
  19: "la risata",
  20: "la festa",
  22: "il pazzo",
  23: "lo scemo",
  25: "Natale",
  33: "gli anni di Cristo",
  34: "la testa",
  37: "il monaco",
  42: "il caffè",
  47: "il morto",
  48: "il morto che parla",
  52: "la mamma",
  55: "la musica",
  56: "la caduta",
  61: "il cacciatore",
  63: "la sposa",
  68: "la zuppa cotta",
  72: "la meraviglia",
  75: "Pulcinella",
  77: "i diavoli",
  81: "i fiori",
  90: "la paura",
};
