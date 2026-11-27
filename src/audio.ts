// Effetti e musica generati con Web Audio: nessun file audio esterno.
// Musica originale su scale pentatoniche giapponesi: una corsa con taiko, shamisen e koto per i combattimenti
// (scala "in" su la), una variante più bassa e tirata per il Darumone, e una ninna nanna col flauto per i menu
// (scala "yo" su re).

let ctx: AudioContext | null = null;
let master: GainNode;
let musicBus: GainNode;
let sfxBus: GainNode;
let noiseBuf: AudioBuffer;
let wet: GainNode | null = null;
const STORE = "botte-da-dojo-muted";
let muted = (() => {
  try {
    return localStorage.getItem(STORE) === "1";
  } catch {
    return false;
  }
})();

export function initAudio() {
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume();
    return;
  }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.0001;
  musicBus.connect(master);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = sfxOn ? 0.75 : 0;
  sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // riverbero da cortile di legno
  const rev = ctx.createConvolver();
  const len = ctx.sampleRate * 1.8;
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const b = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  rev.buffer = ir;
  wet = ctx.createGain();
  wet.gain.value = 0.32;
  wet.connect(rev).connect(master);
  if (wantMusic) startMusic(wantMusic);
}

export function toggleMute() {
  muted = !muted;
  try {
    localStorage.setItem(STORE, muted ? "1" : "0");
  } catch {
    /* pazienza */
  }
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.02);
  return muted;
}
export const isMuted = () => muted;

// effetti spenti durante la demo dietro ai menu
let sfxOn = true;
export function setSfxOn(v: boolean) {
  sfxOn = v;
  if (ctx) sfxBus.gain.setTargetAtTime(v ? 0.75 : 0, ctx.currentTime, 0.02);
}

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const now = () => (ctx ? ctx.currentTime : 0);

function tone(bus: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, rv = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  if (rv && wet) {
    const s = ctx.createGain();
    s.gain.value = rv;
    g.connect(s).connect(wet);
  }
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(bus: AudioNode, t: number, dur: number, vol: number, freq = 2000, type: BiquadFilterType = "bandpass", q = 0.8, f1 = 0, rv = 0) {
  if (!ctx) return;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(bus);
  if (rv && wet) {
    const sg = ctx.createGain();
    sg.gain.value = rv;
    g.connect(sg).connect(wet);
  }
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
}

const lastPlay: Record<string, number> = {};
// evita il muro di suono quando dieci colpi arrivano nello stesso frame
function gate(k: string, gap = 0.03) {
  const t = now();
  if (lastPlay[k] && t - lastPlay[k] < gap) return false;
  lastPlay[k] = t;
  return true;
}

// campanella (metallo con parziali non armoniche)
function bell(bus: AudioNode, f: number, t: number, dur: number, vol: number, rv = 0.4) {
  for (const [k, v] of [
    [1, 1],
    [2.76, 0.4],
    [5.4, 0.2],
  ])
    tone(bus, "sine", f * k, f * k, t, dur / k, vol * v, rv);
}

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export const sfx = {
  whoosh(pitch = 1) {
    if (!gate("wh", 0.05)) return;
    noise(sfxBus, now(), 0.12, 0.2, 900 * pitch, "bandpass", 1.5, 2800 * pitch);
  },
  hit(heavy: boolean) {
    if (!gate("hit", 0.025)) return;
    const t = now();
    if (heavy) {
      tone(sfxBus, "sine", 180, 40, t, 0.24, 0.95);
      noise(sfxBus, t, 0.18, 0.65, 1400, "lowpass", 0.7);
      tone(sfxBus, "square", 130, 60, t, 0.06, 0.12);
      tone(sfxBus, "triangle", 1100, 500, t, 0.07, 0.12);
    } else {
      tone(sfxBus, "sine", 240, 80, t, 0.1, 0.6);
      noise(sfxBus, t, 0.07, 0.45, 2400, "bandpass", 0.9);
      tone(sfxBus, "triangle", 900, 600, t, 0.04, 0.1);
    }
  },
  block() {
    if (!gate("bl", 0.04)) return;
    const t = now();
    bell(sfxBus, 1300, t, 0.18, 0.12, 0.2);
    noise(sfxBus, t, 0.05, 0.25, 4000, "highpass");
  },
  jump() {
    tone(sfxBus, "sine", 380, 900, now(), 0.12, 0.16);
  },
  jumpBig() {
    const t = now();
    tone(sfxBus, "sine", 140, 520, t, 0.3, 0.4);
    noise(sfxBus, t, 0.25, 0.2, 600, "bandpass", 1, 2000);
  },
  land() {
    if (!gate("ld", 0.06)) return;
    noise(sfxBus, now(), 0.07, 0.2, 400, "lowpass");
  },
  thud() {
    if (!gate("th", 0.05)) return;
    const t = now();
    tone(sfxBus, "sine", 110, 35, t, 0.25, 0.7);
    noise(sfxBus, t, 0.18, 0.35, 500, "lowpass");
  },
  pick() {
    const t = now();
    tone(sfxBus, "triangle", hz(81), hz(81), t, 0.06, 0.14);
    tone(sfxBus, "triangle", hz(88), hz(88), t + 0.06, 0.09, 0.14);
  },
  eat() {
    const t = now();
    for (let i = 0; i < 2; i++) {
      noise(sfxBus, t + i * 0.12, 0.07, 0.3, 1500, "bandpass", 3);
      tone(sfxBus, "sine", 300, 200, t + i * 0.12, 0.08, 0.2);
    }
    [74, 76, 79, 81, 86].forEach((n, i) => tone(sfxBus, "triangle", hz(n), hz(n), t + 0.3 + i * 0.06, 0.14, 0.13, 0.3));
  },
  throw() {
    noise(sfxBus, now(), 0.18, 0.2, 600, "bandpass", 2, 2200);
  },
  boom() {
    const t = now();
    tone(sfxBus, "sine", 120, 30, t, 0.5, 0.95);
    noise(sfxBus, t, 0.55, 0.85, 1800, "lowpass", 0.5, 200);
  },
  glass() {
    const t = now();
    [2200, 2900, 3700, 3100].forEach((f, i) => tone(sfxBus, "triangle", f, f * 0.97, t + i * 0.025, 0.16, 0.08));
    noise(sfxBus, t, 0.18, 0.35, 5000, "highpass");
  },
  fuse() {
    if (!gate("fu", 0.12)) return;
    noise(sfxBus, now(), 0.1, 0.06, 5000, "highpass");
  },
  nope() {
    if (!gate("no", 0.2)) return;
    const t = now();
    tone(sfxBus, "square", 160, 150, t, 0.07, 0.06);
    tone(sfxBus, "square", 130, 120, t + 0.09, 0.1, 0.06);
  },
  tink() {
    if (!gate("tk", 0.04)) return;
    bell(sfxBus, 2600, now(), 0.1, 0.06, 0.1);
  },
  combo(n: number) {
    const t = now();
    const base = 74 + Math.min(4, Math.floor(n / 4)) * 2;
    [0, 4, 7].forEach((d, i) => tone(sfxBus, "triangle", hz(base + PENTA[d % PENTA.length]), hz(base + PENTA[d % PENTA.length]), t + i * 0.05, 0.12, 0.1, 0.3));
  },
  // speciali
  shuriken() {
    const t = now();
    for (let i = 0; i < 3; i++) {
      tone(sfxBus, "triangle", 2600, 3400, t + i * 0.08, 0.05, 0.05);
      noise(sfxBus, t + i * 0.08, 0.08, 0.15, 3500, "bandpass", 3, 6000);
    }
  },
  kunai() {
    const t = now();
    for (let i = 0; i < 3; i++) noise(sfxBus, t + i * 0.06, 0.1, 0.18, 2500, "bandpass", 4, 7000);
    bell(sfxBus, 2200, t + 0.05, 0.12, 0.05, 0.2);
  },
  smoke() {
    const t = now();
    noise(sfxBus, t, 0.4, 0.4, 1500, "lowpass", 0.7, 200);
    tone(sfxBus, "sine", 900, 1800, t + 0.05, 0.15, 0.08, 0.4);
  },
  poof() {
    const t = now();
    noise(sfxBus, t, 0.3, 0.45, 1200, "lowpass", 0.8, 150);
    tone(sfxBus, "sine", 600, 150, t, 0.15, 0.2);
  },
  rise() {
    const t = now();
    noise(sfxBus, t, 0.25, 0.3, 600, "bandpass", 1.6, 4000);
    tone(sfxBus, "triangle", 300, 900, t, 0.2, 0.08);
  },
  slash() {
    const t = now();
    noise(sfxBus, t, 0.22, 0.45, 2500, "bandpass", 2, 9000);
    tone(sfxBus, "triangle", 1800, 2600, t, 0.12, 0.07);
    bell(sfxBus, 3200, t + 0.02, 0.25, 0.04, 0.3);
  },
  wind() {
    const t = now();
    noise(sfxBus, t, 0.5, 0.35, 500, "bandpass", 3, 3000, 0.3);
    tone(sfxBus, "sine", 500, 1400, t, 0.3, 0.06, 0.3);
  },
  quake() {
    const t = now();
    tone(sfxBus, "sine", 70, 28, t, 0.7, 1);
    noise(sfxBus, t, 0.6, 0.7, 700, "lowpass", 0.6, 90);
    noise(sfxBus, t + 0.05, 0.3, 0.3, 3000, "highpass");
  },
  zen() {
    bell(sfxBus, 880, now(), 1.2, 0.12, 0.6);
  },
  counter() {
    const t = now();
    bell(sfxBus, 520, t, 1, 0.25, 0.6);
    noise(sfxBus, t, 0.2, 0.4, 3000, "bandpass", 2, 9000);
  },
  petals() {
    const t = now();
    for (let i = 0; i < 6; i++) tone(sfxBus, "sine", hz(81 + PENTA[i % 6]), hz(81 + PENTA[i % 6]), t + i * 0.04, 0.2, 0.05, 0.5);
    noise(sfxBus, t, 0.35, 0.2, 1200, "bandpass", 1.5, 3500);
  },
  tornado() {
    const t = now();
    for (let i = 0; i < 6; i++) noise(sfxBus, t + i * 0.07, 0.08, 0.25, 1400 + i * 260, "bandpass", 3);
  },
  slide() {
    noise(sfxBus, now(), 0.35, 0.35, 800, "bandpass", 1, 300);
  },
  heal() {
    const t = now();
    [74, 76, 79, 81, 86, 88].forEach((n, i) => tone(sfxBus, "sine", hz(n), hz(n), t + 0.1 + i * 0.07, 0.4, 0.11, 0.5));
  },
  fire() {
    const t = now();
    noise(sfxBus, t, 0.35, 0.35, 400, "bandpass", 1.2, 1800);
    tone(sfxBus, "sine", 200, 500, t, 0.25, 0.1);
  },
  roll() {
    const t = now();
    noise(sfxBus, t, 0.8, 0.35, 300, "lowpass", 1, 600);
    tone(sfxBus, "sine", 90, 140, t, 0.6, 0.2);
  },
  drum() {
    const t = now();
    for (let i = 0; i < 3; i++) taikoAt(sfxBus, t + i * 0.13, 0.9);
  },
  thunder() {
    const t = now();
    noise(sfxBus, t, 0.12, 0.7, 5000, "highpass");
    noise(sfxBus, t + 0.02, 0.8, 0.5, 900, "lowpass", 0.7, 80);
    tone(sfxBus, "sawtooth", 80, 40, t, 0.4, 0.15);
  },
  slam() {
    const t = now();
    tone(sfxBus, "sine", 90, 28, t, 0.6, 1);
    noise(sfxBus, t, 0.4, 0.7, 900, "lowpass", 0.6, 120);
  },
  air() {
    noise(sfxBus, now(), 0.5, 0.35, 400, "bandpass", 0.8, 1600);
  },
  deflate() {
    // il Darumone si incrina
    const t = now();
    for (let i = 0; i < 5; i++) noise(sfxBus, t + i * 0.09, 0.06, 0.5, 3000 + i * 500, "bandpass", 2);
    tone(sfxBus, "sawtooth", 300, 60, t, 1.2, 0.1);
  },
  shatter() {
    const t = now();
    noise(sfxBus, t, 0.6, 0.7, 4000, "highpass");
    tone(sfxBus, "sine", 100, 30, t, 0.6, 0.8);
    [1900, 2500, 3100, 2200, 2800].forEach((f, i) => tone(sfxBus, "triangle", f, f * 0.95, t + i * 0.04, 0.2, 0.06));
  },
  bounce() {
    const t = now();
    tone(sfxBus, "sine", 80, 240, t, 0.18, 0.5);
  },
  // gioco
  ko() {
    const t = now();
    [81, 76, 74, 69].forEach((n, i) => tone(sfxBus, "triangle", hz(n), hz(n - 1), t + i * 0.09, 0.14, 0.12));
  },
  wave1() {
    const t = now();
    taikoAt(sfxBus, t, 0.8);
    taikoAt(sfxBus, t + 0.18, 0.6);
    [74, 76, 79, 81].forEach((n, i) => tone(sfxBus, "triangle", hz(n), hz(n), t + 0.3 + i * 0.08, 0.2, 0.12, 0.35));
  },
  clear() {
    const t = now();
    [69, 71, 74, 76, 79, 81, 86].forEach((n, i) => tone(sfxBus, "triangle", hz(n), hz(n), t + i * 0.06, 0.3, 0.13, 0.4));
  },
  boss() {
    const t = now();
    for (let i = 0; i < 4; i++) taikoAt(sfxBus, t + i * 0.22, 1);
    bell(sfxBus, 110, t + 0.9, 2.5, 0.35, 0.7);
  },
  over() {
    const t = now();
    [81, 77, 76, 70, 69].forEach((n, i) => tone(sfxBus, "triangle", hz(n - 12), hz(n - 12), t + i * 0.24, 0.32, 0.14, 0.4));
  },
  win() {
    const t = now();
    [74, 76, 79, 81, 79, 81, 86].forEach((n, i) => tone(sfxBus, "triangle", hz(n), hz(n), t + i * 0.1, 0.2, 0.12, 0.35));
  },
  select() {
    const t = now();
    tone(sfxBus, "triangle", hz(86), hz(86), t, 0.07, 0.12);
    tone(sfxBus, "triangle", hz(93), hz(93), t + 0.05, 0.1, 0.1);
  },
};

// ---------- musica ----------
type Song = {
  tempo: number; // passi al minuto
  steps: number; // passi per giro
  play: (s: number, t: number, len: number) => void;
};

// koto: pizzico con un filo di intonazione che cala all'attacco
function koto(freq: number, t: number, dur: number, vol: number, rv = 0.2, bus: AudioNode = musicBus) {
  if (!ctx) return;
  for (const [type, k, v] of [
    ["triangle", 1, 1],
    ["sine", 2, 0.35],
  ] as const) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq * k * 1.012, t);
    o.frequency.exponentialRampToValueAtTime(freq * k, t + 0.04);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol * v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    if (rv && wet) {
      const s = ctx.createGain();
      s.gain.value = rv;
      g.connect(s).connect(wet);
    }
    o.start(t);
    o.stop(t + dur + 0.02);
  }
}
// shamisen: corda secca con un ronzio
function shamisen(freq: number, t: number, dur: number, vol: number) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(freq * 1.02, t);
  o.frequency.exponentialRampToValueAtTime(freq, t + 0.03);
  f.type = "bandpass";
  f.frequency.setValueAtTime(freq * 4, t);
  f.frequency.exponentialRampToValueAtTime(freq * 1.5, t + dur);
  f.Q.value = 1.4;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(musicBus);
  o.start(t);
  o.stop(t + dur + 0.02);
  noise(musicBus, t, 0.02, vol * 0.6, 3000, "bandpass", 2);
}
// flauto di bambù: seno con vibrato e un soffio all'attacco
function flute(freq: number, t: number, dur: number, vol: number) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const lfo = ctx.createOscillator();
  const lg = ctx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(freq * 0.985, t);
  o.frequency.linearRampToValueAtTime(freq, t + 0.08);
  lfo.frequency.value = 5.2;
  lg.gain.setValueAtTime(0, t);
  lg.gain.linearRampToValueAtTime(freq * 0.012, t + Math.min(dur, 0.4));
  lfo.connect(lg).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.06);
  g.gain.setValueAtTime(vol * 0.85, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(musicBus);
  if (wet) {
    const s = ctx.createGain();
    s.gain.value = 0.5;
    g.connect(s).connect(wet);
  }
  o.start(t);
  lfo.start(t);
  o.stop(t + dur + 0.05);
  lfo.stop(t + dur + 0.05);
  noise(musicBus, t, 0.12, vol * 0.5, freq * 2, "bandpass", 2);
}
function taikoAt(bus: AudioNode, t: number, v = 0.8) {
  tone(bus, "sine", 110, 42, t, 0.32, v);
  noise(bus, t, 0.12, v * 0.35, 600, "lowpass", 0.8);
}
function shime(t: number, v = 0.2) {
  tone(musicBus, "triangle", 520, 380, t, 0.06, v);
  noise(musicBus, t, 0.04, v * 0.8, 3000, "bandpass", 1.5);
}
function woodblock(t: number, v = 0.12) {
  tone(musicBus, "sine", 1250, 1150, t, 0.05, v);
}

// Corsa del dojo, in la (scala "in": la si♭ re mi fa). Melodie in ottavi: -1 pausa, 0 tieni.
const IN_A = [
  69, 0, 70, 0, 74, 0, 76, 74,
  77, 0, 76, 0, 74, 70, 69, 0,
  64, 0, 65, 0, 69, 0, 70, 69,
  65, 64, 62, 0, 64, 0, -1, -1,
];
const IN_B = [
  81, 0, 77, 0, 76, 0, 74, 76,
  77, 0, 81, 0, 82, 81, 77, 76,
  74, 0, 76, 77, 74, 0, 70, 69,
  70, 0, 74, 0, 69, 0, 0, -1,
];
const IN_ROOTS = [45, 41, 38, 40];
// taiko: 16 sedicesimi per battuta. 2 = colpo forte, 1 = medio
const TAIKO = [2, 0, 0, 1, 0, 0, 1, 0, 2, 0, 0, 1, 0, 1, 1, 0];

function dojoRun(shift: number, tempo: number, heavy: boolean): Song {
  return {
    tempo,
    steps: 64 * 4,
    play(s, t, len) {
      const part = Math.floor(s / 64); // 0 A, 1 A con koto, 2 B, 3 B pieno
      const i = s % 64;
      const bar = Math.floor(i / 16);
      const b = i % 16;
      const root = IN_ROOTS[bar] + shift;
      // percussioni
      const tk = TAIKO[b];
      if (tk === 2) taikoAt(musicBus, t, heavy ? 0.85 : 0.7);
      else if (tk === 1 && (part > 0 || b < 8)) taikoAt(musicBus, t, heavy ? 0.45 : 0.35);
      if (b % 4 === 2) shime(t, 0.13);
      if (part >= 2 && b % 2 === 1) shime(t, 0.05);
      if (b === 12 && bar === 3) woodblock(t, 0.18);
      if (b === 14 && bar === 3) woodblock(t, 0.18);
      // shamisen: ostinato in ottavi
      if (b % 2 === 0) {
        const pat = [0, 12, 7, 12, 0, 12, 10, 7];
        shamisen(hz(root + 12 + pat[(b / 2) % 8]), t, len * 1.6, heavy ? 0.09 : 0.07);
      }
      // melodia (in ottavi)
      if (b % 2 === 0) {
        const mel = part < 2 ? IN_A : IN_B;
        const k = i / 2;
        const m = mel[k];
        if (m > 0) {
          let d = 1;
          while (k + d < 32 && mel[k + d] === 0) d++;
          koto(hz(m + shift), t, len * 2 * d * 1.4, 0.1, 0.25);
          if (part === 3) koto(hz(m + shift + 12), t + len * 0.5, len * 2, 0.025, 0.4);
          if (part === 1 || part === 3) flute(hz(m + shift), t, len * 2 * d * 0.95, 0.028);
        }
      }
      // arpeggio di koto in sottofondo
      if (part >= 1 && b % 2 === 1) {
        const arp = [0, 7, 12, 7, 0, 7, 10, 12];
        koto(hz(root + 24 + arp[Math.floor(b / 2) % 8]), t, len * 3, 0.022, 0.35);
      }
    },
  };
}

// Ninna nanna dei menu, in re (scala "yo": re mi sol la si)
const YO = [
  74, 0, 0, 76, 79, 0, 76, 74,
  71, 0, 0, 0, 69, 0, -1, -1,
  67, 0, 69, 71, 74, 0, 71, 69,
  67, 0, 0, 0, 64, 0, -1, -1,
  74, 0, 76, 79, 81, 0, 79, 76,
  79, 0, 0, 0, 83, 0, 81, 79,
  76, 0, 74, 71, 74, 0, 76, 0,
  74, 0, 0, 0, 0, 0, -1, -1,
];
const YO_CH = [
  [50, 57, 62, 66],
  [55, 62, 67, 71],
  [52, 59, 64, 67],
  [50, 57, 62, 69],
];
const lullaby: Song = {
  tempo: 170,
  steps: 64,
  play(s, t, len) {
    const bar = Math.floor(s / 8) % 4;
    const b = s % 8;
    const ch = YO_CH[bar];
    koto(hz(ch[b % 4] + (b >= 4 ? 12 : 0)), t, len * 4, 0.04, 0.4);
    if (b === 0) koto(hz(ch[0] - 12), t, len * 6, 0.06, 0.3);
    const m = YO[s];
    if (m > 0) {
      let d = 1;
      while (s + d < 64 && YO[s + d] === 0) d++;
      flute(hz(m), t, len * d * 0.95, 0.06);
    }
    if (b === 4 && s % 32 === 28) woodblock(t, 0.08);
  },
};

const SONGS: Record<string, Song> = {
  fight: dojoRun(0, 600, false),
  boss: dojoRun(-5, 660, true),
  menu: lullaby,
};

let current: Song | null = null;
let wantMusic: string | null = null;
let step = 0;
let nextTime = 0;
let timer: number | undefined;

export function startMusic(name: string) {
  wantMusic = name;
  if (!ctx) return;
  const song = SONGS[name];
  if (current === song) return;
  current = song;
  step = 0;
  nextTime = ctx.currentTime + 0.08;
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setTargetAtTime(0.6, ctx.currentTime, 0.05);
  if (timer === undefined) timer = window.setInterval(schedule, 25);
}

export function stopMusic() {
  wantMusic = null;
  current = null;
  if (ctx) musicBus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.1);
}

function schedule() {
  if (!ctx || !current) return;
  const len = 60 / current.tempo;
  while (nextTime < ctx.currentTime + 0.12) {
    current.play(step, nextTime, len);
    step = (step + 1) % current.steps;
    nextTime += len;
  }
}
