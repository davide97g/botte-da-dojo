// Effetti e musica generati con Web Audio: nessun file audio esterno.
// Musica originale: una tarantella in 6/8 con bordone di zampogna (combattimento), una pastorale lenta (menu)
// e una variante più tirata in re minore per il Gonfiabilone.

let ctx: AudioContext | null = null;
let master: GainNode;
let musicBus: GainNode;
let sfxBus: GainNode;
let noiseBuf: AudioBuffer;
let wet: GainNode | null = null;
const STORE = "rissa-muted";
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
  master.connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.0001;
  musicBus.connect(master);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = sfxOn ? 0.7 : 0;
  sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // riverbero corto (piazza con i portici)
  const rev = ctx.createConvolver();
  const len = ctx.sampleRate * 1.4;
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const b = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.5);
  }
  rev.buffer = ir;
  wet = ctx.createGain();
  wet.gain.value = 0.3;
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
  if (ctx) sfxBus.gain.setTargetAtTime(v ? 0.7 : 0, ctx.currentTime, 0.02);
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

function noise(bus: AudioNode, t: number, dur: number, vol: number, freq = 2000, type: BiquadFilterType = "bandpass", q = 0.8, f1 = 0) {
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

export const sfx = {
  whoosh(pitch = 1) {
    if (!gate("wh", 0.05)) return;
    noise(sfxBus, now(), 0.12, 0.18, 900 * pitch, "bandpass", 1.5, 2600 * pitch);
  },
  hit(heavy: boolean) {
    if (!gate("hit", 0.025)) return;
    const t = now();
    if (heavy) {
      tone(sfxBus, "sine", 170, 42, t, 0.22, 0.9);
      noise(sfxBus, t, 0.16, 0.6, 1200, "lowpass", 0.7);
      tone(sfxBus, "square", 120, 60, t, 0.06, 0.12);
    } else {
      tone(sfxBus, "sine", 220, 70, t, 0.1, 0.6);
      noise(sfxBus, t, 0.07, 0.45, 2200, "bandpass", 0.9);
    }
  },
  block() {
    if (!gate("bl", 0.04)) return;
    const t = now();
    tone(sfxBus, "triangle", 1250, 900, t, 0.09, 0.25);
    noise(sfxBus, t, 0.05, 0.25, 4000, "highpass");
  },
  jump() {
    tone(sfxBus, "square", 240, 520, now(), 0.09, 0.07);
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
    tone(sfxBus, "square", 660, 660, t, 0.05, 0.08);
    tone(sfxBus, "square", 990, 990, t + 0.05, 0.07, 0.08);
  },
  eat() {
    const t = now();
    for (let i = 0; i < 3; i++) noise(sfxBus, t + i * 0.09, 0.06, 0.25, 1800, "bandpass", 3);
    [72, 76, 79, 84].forEach((n, i) => tone(sfxBus, "triangle", hz(n), hz(n), t + 0.3 + i * 0.06, 0.12, 0.14));
  },
  throw() {
    noise(sfxBus, now(), 0.18, 0.2, 600, "bandpass", 2, 2000);
  },
  boom() {
    const t = now();
    tone(sfxBus, "sine", 120, 30, t, 0.5, 0.9);
    noise(sfxBus, t, 0.5, 0.8, 1800, "lowpass", 0.5, 200);
  },
  glass() {
    const t = now();
    [2600, 3300, 4100, 3700].forEach((f, i) => tone(sfxBus, "triangle", f, f * 0.98, t + i * 0.025, 0.18, 0.08));
    noise(sfxBus, t, 0.15, 0.3, 6000, "highpass");
  },
  fuse() {
    if (!gate("fu", 0.12)) return;
    noise(sfxBus, now(), 0.1, 0.06, 5000, "highpass");
  },
  // speciali
  coal() {
    const t = now();
    noise(sfxBus, t, 0.2, 0.3, 500, "bandpass", 2, 1500);
    tone(sfxBus, "sawtooth", 300, 120, t, 0.15, 0.08);
  },
  broomSpin() {
    const t = now();
    for (let i = 0; i < 4; i++) noise(sfxBus, t + i * 0.08, 0.08, 0.25, 1200 + i * 300, "bandpass", 2);
  },
  fly() {
    const t = now();
    tone(sfxBus, "sawtooth", 200, 700, t, 0.35, 0.08, 0.3);
    noise(sfxBus, t, 0.4, 0.25, 800, "bandpass", 1, 3000);
  },
  wave() {
    const t = now();
    for (const n of [57, 64, 69]) tone(sfxBus, "sawtooth", hz(n), hz(n + 7), t, 0.4, 0.07, 0.4);
  },
  sour() {
    const t = now();
    for (const n of [60, 61, 66, 67]) tone(sfxBus, "sawtooth", hz(n), hz(n - 3), t, 0.5, 0.06, 0.4);
  },
  sheep() {
    const t = now();
    const o = ctx?.createOscillator();
    if (!ctx || !o) return;
    const g = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    o.type = "sawtooth";
    o.frequency.value = 420;
    lfo.frequency.value = 13;
    lg.gain.value = 30;
    lfo.connect(lg).connect(o.frequency);
    const fl = ctx.createBiquadFilter();
    fl.type = "bandpass";
    fl.frequency.value = 1100;
    fl.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(fl).connect(g).connect(sfxBus);
    o.start(t);
    lfo.start(t);
    o.stop(t + 0.6);
    lfo.stop(t + 0.6);
  },
  pasta() {
    const t = now();
    for (let i = 0; i < 3; i++) tone(sfxBus, "square", 500 + i * 160, 900 + i * 200, t + i * 0.05, 0.06, 0.08);
  },
  slam() {
    const t = now();
    tone(sfxBus, "sine", 90, 28, t, 0.6, 1);
    noise(sfxBus, t, 0.4, 0.7, 900, "lowpass", 0.6, 120);
  },
  heal() {
    const t = now();
    noise(sfxBus, t, 0.3, 0.18, 700, "bandpass", 4, 300);
    [72, 76, 79, 84, 88].forEach((n, i) => tone(sfxBus, "sine", hz(n), hz(n), t + 0.15 + i * 0.07, 0.3, 0.12, 0.4));
  },
  sugar() {
    const t = now();
    for (let i = 0; i < 8; i++) tone(sfxBus, "sine", 2000 + Math.random() * 2500, 3000, t + i * 0.03, 0.12, 0.05, 0.5);
    noise(sfxBus, t, 0.4, 0.15, 6000, "highpass");
  },
  spin() {
    const t = now();
    for (let i = 0; i < 5; i++) noise(sfxBus, t + i * 0.07, 0.07, 0.22, 2000 + i * 200, "bandpass", 3);
    tone(sfxBus, "triangle", 900, 1400, t, 0.35, 0.05);
  },
  air() {
    noise(sfxBus, now(), 0.5, 0.35, 400, "bandpass", 0.8, 1600);
  },
  deflate() {
    const t = now();
    tone(sfxBus, "sawtooth", 600, 80, t, 1.6, 0.12);
    noise(sfxBus, t, 1.6, 0.3, 3000, "bandpass", 1, 400);
  },
  bounce() {
    const t = now();
    tone(sfxBus, "sine", 80, 260, t, 0.18, 0.5);
  },
  // gioco
  ko() {
    const t = now();
    [72, 67, 64, 60].forEach((n, i) => tone(sfxBus, "square", hz(n), hz(n - 1), t + i * 0.1, 0.12, 0.08));
  },
  number() {
    if (!gate("nu", 0.06)) return;
    const t = now();
    tone(sfxBus, "triangle", hz(84), hz(84), t, 0.06, 0.08);
  },
  cinquina() {
    const t = now();
    [67, 71, 74, 79].forEach((n, i) => tone(sfxBus, "square", hz(n), hz(n), t + i * 0.07, 0.1, 0.1, 0.3));
  },
  tombolaReady() {
    const t = now();
    [72, 76, 79, 84, 79, 84, 88].forEach((n, i) => tone(sfxBus, "square", hz(n), hz(n), t + i * 0.07, 0.11, 0.1, 0.3));
  },
  firework() {
    const t = now();
    tone(sfxBus, "sine", 300, 1600, t, 0.35, 0.08);
    noise(sfxBus, t + 0.35, 0.5, 0.6, 2500, "lowpass", 0.5, 300);
    for (let i = 0; i < 6; i++) noise(sfxBus, t + 0.45 + Math.random() * 0.4, 0.04, 0.25, 6000, "highpass");
  },
  wave1() {
    const t = now();
    [69, 73, 76, 81].forEach((n, i) => tone(sfxBus, "square", hz(n), hz(n), t + i * 0.09, 0.14, 0.1, 0.3));
  },
  clear() {
    const t = now();
    [72, 76, 79, 84].forEach((n, i) => tone(sfxBus, "triangle", hz(n), hz(n), t + i * 0.1, 0.25, 0.14, 0.4));
  },
  boss() {
    const t = now();
    for (let i = 0; i < 3; i++) tone(sfxBus, "sawtooth", hz(45), hz(44), t + i * 0.3, 0.26, 0.2, 0.3);
    tone(sfxBus, "sawtooth", hz(57), hz(57), t + 0.9, 0.8, 0.2, 0.5);
  },
  over() {
    const t = now();
    [69, 68, 67, 66, 57].forEach((n, i) => tone(sfxBus, "square", hz(n), hz(n), t + i * 0.22, 0.26, 0.11, 0.3));
  },
  win() {
    const t = now();
    [69, 73, 76, 81, 76, 81, 85].forEach((n, i) => tone(sfxBus, "square", hz(n), hz(n), t + i * 0.1, 0.16, 0.1, 0.3));
  },
  select() {
    const t = now();
    tone(sfxBus, "square", hz(81), hz(81), t, 0.05, 0.08);
    tone(sfxBus, "square", hz(88), hz(88), t + 0.05, 0.08, 0.08);
  },
};

// ---------- musica ----------
type Song = {
  tempo: number; // ottavi al minuto
  steps: number; // ottavi per giro
  play: (s: number, t: number, len: number) => void;
};

function pluck(freq: number, t: number, dur: number, vol: number, type: OscillatorType = "square", cutoff = 3000, rv = 0.15) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  f.type = "lowpass";
  f.frequency.setValueAtTime(cutoff, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.3), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(musicBus);
  if (rv && wet) {
    const s = ctx.createGain();
    s.gain.value = rv;
    g.connect(s).connect(wet);
  }
  o.start(t);
  o.stop(t + dur + 0.03);
}

// bordone di zampogna: quinte di sega filtrate, tenute per tutto il giro
function drone(notes: number[], t: number, dur: number, vol: number) {
  if (!ctx) return;
  for (const n of notes) {
    for (const det of [-6, 5]) {
      const o = ctx.createOscillator();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o.type = "sawtooth";
      o.frequency.value = hz(n);
      o.detune.value = det;
      f.type = "lowpass";
      f.frequency.value = 900;
      f.Q.value = 3;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.15);
      g.gain.setValueAtTime(vol, t + dur - 0.1);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(f).connect(g).connect(musicBus);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }
}

function kick(t: number, v = 0.8) {
  tone(musicBus, "sine", 150, 40, t, 0.18, v);
}
function jingle(t: number, v: number) {
  noise(musicBus, t, 0.05, v, 7500, "highpass");
}
function snare(t: number, v = 0.35) {
  noise(musicBus, t, 0.12, v, 1800, "bandpass", 0.7);
}

// Tarantella in la minore, 8 battute da 6 ottavi. -1 = pausa, 0 = tieni.
const TAR_CH = [
  [57, 60, 64],
  [56, 59, 64],
  [56, 59, 62],
  [57, 60, 64],
  [62, 65, 69],
  [57, 60, 64],
  [56, 59, 62],
  [57, 60, 64],
];
const TAR_BASS = [45, 40, 40, 45, 50, 45, 40, 45];
const TAR_A = [
  69, 71, 72, 71, 69, 68,
  71, 72, 74, 72, 71, 68,
  76, 74, 72, 71, 72, 74,
  72, 71, 69, 69, 0, -1,
  74, 76, 77, 76, 74, 72,
  72, 74, 76, 74, 72, 71,
  71, 72, 74, 76, 68, 71,
  69, 0, 76, 81, 0, -1,
];
const TAR_B = [
  81, 0, 79, 77, 76, 74,
  76, 0, 74, 72, 71, 68,
  80, 81, 83, 84, 83, 81,
  80, 0, 76, 0, 71, 72,
  74, 77, 81, 77, 74, 72,
  76, 72, 69, 72, 76, 81,
  80, 76, 71, 74, 80, 83,
  81, 0, 0, 69, 0, -1,
];

function tarantella(shift: number, tempo: number): Song {
  return {
    tempo,
    steps: 48 * 4,
    play(s, t, len) {
      const part = Math.floor(s / 48); // 0: A, 1: A con mandolino, 2: B, 3: B + controcanto
      const i = s % 48;
      const bar = Math.floor(i / 6);
      const b = i % 6;
      const ch = TAR_CH[bar].map((n) => n + shift);
      if (i === 0) drone([45 + shift, 52 + shift], t, len * 48, 0.018);
      // tamburello: ogni ottavo, accenti sull'1 e sul 4
      jingle(t, b % 3 === 0 ? 0.16 : 0.07);
      if (b === 0) kick(t, 0.7);
      if (b === 3) kick(t, part >= 2 ? 0.6 : 0.45);
      if (part >= 1 && b === 3 && bar % 2 === 1) snare(t);
      // basso sull'1 e sul 4 (fondamentale e quinta)
      if (b === 0) pluck(hz(TAR_BASS[bar] + shift), t, len * 2, 0.22, "triangle", 900, 0);
      if (b === 3) pluck(hz(TAR_BASS[bar] + shift + 7), t, len * 2, 0.18, "triangle", 900, 0);
      // accordi in levare (organetto)
      if (b === 1 || b === 2 || b === 4 || b === 5)
        for (const n of ch) pluck(hz(n), t, len * 0.8, 0.028, "square", 1600, 0.05);
      // melodia
      const mel = part < 2 ? TAR_A : TAR_B;
      const m = mel[i];
      if (m > 0) {
        let d = 1;
        while (i + d < 48 && mel[i + d] === 0) d++;
        pluck(hz(m + shift), t, len * d * 0.95, 0.075, part === 1 || part === 3 ? "sawtooth" : "square", 3200, 0.2);
        // mandolino: ribattuto d'ottava nella seconda passata
        if (part === 1 || part === 3) pluck(hz(m + shift + 12), t + len * 0.5, len * 0.4, 0.025, "square", 4000, 0.1);
      }
      if (part === 3 && b % 2 === 0) pluck(hz(ch[(i / 2) % 3 | 0] + 12), t, len * 1.5, 0.025, "triangle", 4000, 0.3);
    },
  };
}

// Pastorale per i menu: lenta, do maggiore, bordone e melodia "di ciaramella"
const PAST = [
  72, 0, 74, 76, 0, 74, 72, 0, 0, 67, 0, -1,
  69, 0, 71, 72, 0, 74, 71, 0, 0, 67, 0, -1,
  76, 0, 77, 79, 0, 77, 76, 0, 74, 72, 0, 74,
  76, 0, 74, 72, 0, 71, 72, 0, 0, 0, 0, -1,
];
const pastorale: Song = {
  tempo: 200,
  steps: 48,
  play(s, t, len) {
    const b = s % 6;
    if (s % 48 === 0) drone([48, 55], t, len * 48, 0.022);
    if (b === 0) pluck(hz(36 + (s % 24 < 12 ? 0 : 7)), t, len * 5, 0.16, "triangle", 600, 0);
    const m = PAST[s % 48];
    if (m > 0) {
      let d = 1;
      while ((s % 48) + d < 48 && PAST[(s % 48) + d] === 0) d++;
      pluck(hz(m), t, len * d * 0.95, 0.07, "square", 2200, 0.35);
      pluck(hz(m + 12), t, len * d * 0.6, 0.012, "sine", 5000, 0.5);
    }
    if (b === 3) jingle(t, 0.04);
  },
};

const SONGS: Record<string, Song> = {
  fight: tarantella(0, 430),
  boss: tarantella(5, 470),
  menu: pastorale,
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
  musicBus.gain.setTargetAtTime(0.55, ctx.currentTime, 0.05);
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
