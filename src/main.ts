import { initAudio, isMuted, setSfxOn, sfx, startMusic, stopMusic, toggleMute } from "./audio";
import { H, W, pick } from "./config";
import { Fighter, World } from "./game";
import { type Act, keyDown, keyUp, pads, setTwoPlayers } from "./input";
import { POSE_IDLE, drawPuppet, lerpPose } from "./puppet";
import { drawHud, drawWorld } from "./render";
import { BOSS, ENEMIES, HEROES, POSES, SEQ_LABEL, type FighterDef } from "./roster";
import { board, player, setNick, submit, type Board } from "./scores";
import { buildStage } from "./stage";

// ---------- tele: il gioco disegna su 480x360, poi si copia ingrandito senza sfocare ----------
const view = document.getElementById("game") as HTMLCanvasElement;
const vg = view.getContext("2d")!;
const screen = document.createElement("canvas");
screen.width = W;
screen.height = H;
const g = screen.getContext("2d")!;
g.imageSmoothingEnabled = false;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = {
  title: $("title"),
  select: $("select"),
  pause: $("pause"),
  over: $("over"),
  touch: $("touch"),
  hudbtns: $("hudbtns"),
  mute: $<HTMLButtonElement>("mute"),
  two: $<HTMLInputElement>("two"),
  nick: $<HTMLInputElement>("nick-input"),
  cards: $("cards"),
  info: $("info"),
  selTitle: $("sel-title"),
  tbtn: document.querySelector<HTMLButtonElement>("#btns .t")!,
};

const isTouch = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window || location.search.includes("touch");
let rect = { x: 0, y: 0, w: W * 2, h: H * 2 };
document.body.classList.toggle("touch", isTouch);

function layout() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const portrait = isTouch && vh > vw * 1.1;
  let w: number;
  let h: number;
  let x: number;
  let y: number;
  if (portrait) {
    w = vw;
    h = Math.round((vw * 3) / 4);
    x = 0;
    y = Math.max(0, Math.min(Math.round((vh - h) * 0.22), 90));
  } else {
    const s = Math.min(vw / W, vh / H);
    w = Math.round(W * s);
    h = Math.round(H * s);
    x = Math.round((vw - w) / 2);
    y = Math.round((vh - h) / 2);
  }
  rect = { x, y, w, h };
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  view.style.left = `${x}px`;
  view.style.top = `${y}px`;
  view.style.width = `${w}px`;
  view.style.height = `${h}px`;
  view.width = Math.round(w * dpr);
  view.height = Math.round(h * dpr);
  vg.imageSmoothingEnabled = false;
  ui.hudbtns.style.right = `${Math.max(8, vw - (x + w) + 8)}px`;
  ui.hudbtns.style.top = `${y + h - 44}px`;
  document.body.classList.toggle("landscape-touch", isTouch && !portrait);
  // in verticale i comandi stanno sotto il gioco: li ingrandisco se c'è spazio
  const free = vh - (y + h);
  const k = portrait ? Math.max(0.8, Math.min(1.25, (free - 20) / 170)) : 0.85;
  ($("dpad").style as CSSStyleDeclaration).transform = `scale(${k})`;
  $("dpad").style.transformOrigin = "left bottom";
  $("btns").style.transform = `scale(${k})`;
  $("btns").style.transformOrigin = "right bottom";
}
window.addEventListener("resize", layout);
layout();

// ---------- salvataggi ----------
const STORE = "rissa-al-mercatino";
function loadNum(k: string) {
  try {
    return Number(localStorage.getItem(`${STORE}-${k}`) || 0) || 0;
  } catch {
    return 0;
  }
}
function saveNum(k: string, v: number) {
  try {
    localStorage.setItem(`${STORE}-${k}`, String(v));
  } catch {
    /* pazienza */
  }
}
let best = loadNum("best");

// ---------- stato ----------
type State = "title" | "select" | "play" | "pause" | "over";
let state: State = "title";
let mode: "sagra" | "sfida" = "sagra";
let two = false;
let picks: FighterDef[] = [];
let selIdx = 0;
let world: World;
let demo = true;

function newDemo() {
  const a = pick(HEROES);
  let b = pick(HEROES);
  while (b === a) b = pick(HEROES);
  world = new World("sfida", [a, b], false);
  world.started = 0;
  world.banner = null;
  for (const f of world.fighters) f.card = null;
  demo = true;
}

function show(el: HTMLElement | null) {
  for (const s of [ui.title, ui.select, ui.pause, ui.over]) s.hidden = s !== el;
  $("pausebtn").hidden = !(state === "play" || state === "pause");
}

function setMuteIcon() {
  ui.mute.textContent = isMuted() ? "♪ NO" : "♪ ON";
}
setMuteIcon();

function showTitle() {
  state = "title";
  show(ui.title);
  ui.touch.hidden = true;
  setSfxOn(false);
  if (!demo) newDemo();
  startMusic("menu");
  refreshBoard($("board-title"));
}

function keysHint() {
  if (two)
    return "<b>G1</b>: WASD muovi · <b>F</b> attacca · <b>G</b> salta · <b>H</b> difendi<br><b>G2</b>: frecce muovi · <b>J</b> attacca · <b>K</b> salta · <b>L</b> difendi<br>(o 1 2 3 del tastierino) · <b>M</b> audio · <b>P</b> pausa";
  return "<b>Frecce/WASD</b> muovi · doppio tocco corri<br><b>J</b> attacca · <b>K</b> salta · <b>L</b> difendi<br>Speciali: <b>Difesa, direzione, Attacco</b> (D→A)<br><b>M</b> audio · <b>P</b> pausa";
}

function startSelect(m: "sagra" | "sfida") {
  initAudio();
  sfx.select();
  mode = m;
  two = ui.two.checked;
  setTwoPlayers(two);
  setNick(ui.nick.value);
  picks = [];
  selIdx = 0;
  state = "select";
  show(ui.select);
  renderSelect();
}

function selPrompt() {
  if (picks.length === 0) return two ? "GIOCATORE 1: SCEGLI" : "SCEGLI IL TUO COMBATTENTE";
  if (two) return "GIOCATORE 2: SCEGLI";
  return "SCEGLI L'AVVERSARIO (CPU)";
}

const cardCanvases: HTMLCanvasElement[] = [];
function renderSelect() {
  ui.selTitle.textContent = selPrompt();
  if (!ui.cards.childElementCount) {
    HEROES.forEach((h, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "card";
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 64;
      cardCanvases.push(c);
      b.append(c);
      const n = document.createElement("span");
      n.textContent = h.name;
      b.append(n);
      b.addEventListener("click", () => {
        if (selIdx === i) confirmPick();
        else {
          selIdx = i;
          sfx.select();
          renderSelect();
        }
      });
      ui.cards.append(b);
    });
  }
  [...ui.cards.children].forEach((el, i) => {
    el.classList.toggle("on", i === selIdx);
    el.classList.toggle("taken", picks.includes(HEROES[i]));
  });
  const h = HEROES[selIdx];
  const stars = (v: number, lo: number, hi: number) => "■".repeat(Math.max(1, Math.round(((v - lo) / (hi - lo)) * 4) + 1)).padEnd(5, "□");
  ui.info.innerHTML = `<h3>${h.name} <span style="font-size:8px;color:#cfd6ff">${h.title}</span></h3>
  <p>${h.desc}</p>
  <div class="stats"><span>VITA ${stars(h.hp, 180, 240)}</span><span>FORZA ${stars(h.power, 0.95, 1.15)}</span><span>VELOCITÀ ${stars(h.speed, 1.35, 1.65)}</span></div>
  <div class="moves">${h.specials.map((s) => `<div class="mv"><span class="seq">${SEQ_LABEL[s.seq].map((k) => `<span class="k ${k}">${k}</span>`).join("")}</span><span>${s.label} <i>${s.info}</i></span></div>`).join("")}</div>`;
}

function drawCards(t: number) {
  if (state !== "select") return;
  cardCanvases.forEach((c, i) => {
    const cg = c.getContext("2d")!;
    cg.imageSmoothingEnabled = false;
    cg.clearRect(0, 0, 64, 64);
    const on = i === selIdx;
    const pose = on ? lerpPose(POSES.win, { ...POSES.win, aF: [140, 40], aB: [130, 40] }, (Math.sin(t * 0.2) + 1) / 2) : lerpPose(POSE_IDLE, POSES.idle2, (Math.sin(t * 0.08 + i) + 1) / 2);
    drawPuppet(cg, HEROES[i].look, pose, 30, 58, 1, 1.05);
  });
}

function confirmPick() {
  if (state !== "select") return;
  sfx.select();
  picks.push(HEROES[selIdx]);
  const need = 2;
  if (mode === "sagra" && !two) return startGame();
  if (picks.length < need) {
    selIdx = (selIdx + 1) % HEROES.length;
    renderSelect();
    return;
  }
  startGame();
}

function startGame() {
  initAudio();
  demo = false;
  world = new World(mode, picks, two);
  world.onEvent = onEvent;
  state = "play";
  show(null);
  ui.touch.hidden = !isTouch;
  setSfxOn(true);
  pads.forEach((p) => p.clear());
  startMusic(mode === "sagra" ? "fight" : "fight");
  lastPicks = picks.slice();
}
let lastPicks: FighterDef[] = [];

function onEvent(e: string) {
  if (e === "boss") startMusic("boss");
  if (e === "bossdown") startMusic("fight");
  if (e === "over") setTimeout(() => gameOver(), 1600);
  if (e === "match") setTimeout(() => matchOver(), 1400);
}

function togglePause() {
  if (state === "play") {
    state = "pause";
    show(ui.pause);
    renderPause();
  } else if (state === "pause") {
    state = "play";
    show(null);
  }
}

function renderPause() {
  const ps = world.fighters.filter((f) => f.pad >= 0);
  $("pause-info").innerHTML =
    `${keysHint()}<br><b style="color:#ffd23f">DIFESA + SALTO</b> insieme: Tombolata (quando la cartella è piena)<br>` +
    ps
      .map(
        (p) =>
          `<div style="margin-top:8px;color:#ffd23f">${p.def.name}</div>` +
          p.def.specials.map((s) => `<div class="mv"><span class="seq">${SEQ_LABEL[s.seq].map((k) => `<span class="k ${k}">${k}</span>`).join("")}</span><span>${s.label}</span></div>`).join(""),
      )
      .join("");
}

async function gameOver() {
  if (state !== "play") return;
  state = "over";
  const ps = world.fighters.filter((f) => f.pad >= 0);
  const combo = Math.max(...ps.map((p) => p.bestCombo), 0);
  const score = world.score;
  const rec = score > best;
  if (rec) {
    best = score;
    saveNum("best", best);
  }
  $("over-title").textContent = "K.O.";
  $("over-sub").textContent = `Caduto all'ondata ${world.wave}`;
  $("final").textContent = String(score);
  $("final-best").textContent = rec ? "NUOVO RECORD!" : `Record ${best}`;
  $("final-best").classList.toggle("record", rec);
  $("over-stats").textContent = `Combo migliore: ${combo} colpi`;
  $("rank").textContent = " ";
  $("over-board-wrap").hidden = false;
  $("retry").textContent = "RIPROVA";
  show(ui.over);
  ui.touch.hidden = true;
  $("board-over").innerHTML = "";
  stopMusic();
  const rank = await submit(score, world.wave, combo);
  $("rank").textContent = rank ? `Sei ${rank}° in classifica` : " ";
  refreshBoard($("board-over"));
}

function matchOver() {
  if (state !== "play") return;
  state = "over";
  const w = world.fighters[world.winner];
  $("over-title").textContent = w ? `VINCE ${w.def.name}!` : "PAREGGIO";
  $("over-sub").textContent = w ? (w.pad < 0 ? "La CPU ti ha suonato." : two ? `Giocatore ${w.pad + 1}, offri tu il vin brulé.` : "Il mercatino è salvo.") : " ";
  $("final").textContent = `${world.wins[0]} - ${world.wins[1]}`;
  $("final-best").textContent = " ";
  $("final-best").classList.remove("record");
  $("over-stats").textContent = " ";
  $("rank").textContent = " ";
  $("over-board-wrap").hidden = true;
  $("retry").textContent = "RIVINCITA";
  show(ui.over);
  ui.touch.hidden = true;
  if (w && w.pad >= 0) sfx.win();
  else sfx.over();
  stopMusic();
}

async function refreshBoard(el: HTMLElement) {
  const b: Board | null = await board(5);
  if (!b || !b.rows.length) {
    el.innerHTML = `<li class="empty">${b ? "Ancora nessuno. Sii il primo!" : "Classifica offline"}</li>`;
    return;
  }
  el.innerHTML = b.rows.map((r) => `<li class="${r.me ? "me" : ""}"><span>${r.rank}.</span><b>${r.me ? "TU" : r.tag}</b><em>${r.score}</em></li>`).join("");
}

// ---------- bottoni ----------
$("go-sagra").addEventListener("click", () => startSelect("sagra"));
$("go-sfida").addEventListener("click", () => startSelect("sfida"));
$("sel-go").addEventListener("click", confirmPick);
$("sel-back").addEventListener("click", () => {
  if (picks.length) {
    picks.pop();
    renderSelect();
  } else showTitle();
});
$("resume").addEventListener("click", togglePause);
$("quit").addEventListener("click", () => {
  stopMusic();
  showTitle();
});
$("retry").addEventListener("click", () => {
  picks = lastPicks.slice();
  startGame();
});
$("menu").addEventListener("click", showTitle);
ui.mute.addEventListener("click", () => {
  initAudio();
  toggleMute();
  setMuteIcon();
  ui.mute.blur();
});
$("pausebtn").addEventListener("click", () => {
  if (state === "play" || state === "pause") togglePause();
  ($("pausebtn") as HTMLButtonElement).blur();
});
$("nick").addEventListener("submit", (e) => {
  e.preventDefault();
  ui.nick.blur();
});
ui.nick.addEventListener("blur", () => setNick(ui.nick.value));
ui.nick.value = player().nick ?? "";
ui.two.addEventListener("change", () => {
  two = ui.two.checked;
  $("keys-hint").innerHTML = keysHint();
});

// ---------- tastiera ----------
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type !== "checkbox") return;
  if (e.code === "KeyM") {
    initAudio();
    toggleMute();
    setMuteIcon();
    return;
  }
  if (e.code === "KeyP" || e.code === "Escape") {
    if (state === "play" || state === "pause") togglePause();
    else if (state === "select") $("sel-back").click();
    else if (state === "over" && e.code === "Escape") showTitle();
    return;
  }
  if (state === "select") {
    if (e.repeat) return;
    if (["ArrowLeft", "KeyA"].includes(e.code)) {
      selIdx = (selIdx + HEROES.length - 1) % HEROES.length;
      sfx.select();
      renderSelect();
    } else if (["ArrowRight", "KeyD"].includes(e.code)) {
      selIdx = (selIdx + 1) % HEROES.length;
      sfx.select();
      renderSelect();
    } else if (["Enter", "Space", "KeyJ", "KeyF", "KeyZ"].includes(e.code)) {
      e.preventDefault();
      confirmPick();
    }
    return;
  }
  if (state === "title") {
    if (e.code === "Enter") startSelect("sagra");
    return;
  }
  if (state === "over") {
    if (e.code === "Enter" && !e.repeat) $("retry").click();
    return;
  }
  if (state !== "play") return;
  initAudio();
  if (keyDown(e)) e.preventDefault();
});
window.addEventListener("keyup", (e) => keyUp(e));
window.addEventListener("blur", () => {
  pads.forEach((p) => p.clear());
  if (state === "play") togglePause();
});

// ---------- tocco: croce analogica + tre tasti ----------
const dpad = $("dpad");
const knob = $("knob");
let dpadId: number | null = null;
const dHeld = new Set<Act>();
function dpadSet(e: PointerEvent) {
  const r = dpad.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const dx = e.clientX - cx;
  const dy = e.clientY - cy;
  const max = r.width / 2;
  const d = Math.hypot(dx, dy);
  const k = d > max * 0.6 ? (max * 0.6) / d : 1;
  knob.style.transform = `translate(${(dx * k * 150) / r.width}px, ${(dy * k * 150) / r.width}px)`;
  const want = new Set<Act>();
  if (d > max * 0.22) {
    const a = Math.atan2(dy, dx);
    const ox = Math.cos(a);
    const oy = Math.sin(a);
    if (ox > 0.38) want.add("right");
    if (ox < -0.38) want.add("left");
    if (oy > 0.38) want.add("down");
    if (oy < -0.38) want.add("up");
  }
  for (const a of dHeld) if (!want.has(a)) pads[0].up(a);
  for (const a of want) if (!dHeld.has(a)) pads[0].down(a);
  dHeld.clear();
  want.forEach((a) => dHeld.add(a));
}
function dpadEnd() {
  dpadId = null;
  knob.style.transform = "";
  for (const a of dHeld) pads[0].up(a);
  dHeld.clear();
}
dpad.addEventListener("pointerdown", (e) => {
  initAudio();
  dpadId = e.pointerId;
  dpad.setPointerCapture(e.pointerId);
  dpadSet(e);
});
dpad.addEventListener("pointermove", (e) => {
  if (e.pointerId === dpadId) dpadSet(e);
});
dpad.addEventListener("pointerup", dpadEnd);
dpad.addEventListener("pointercancel", dpadEnd);
for (const b of document.querySelectorAll<HTMLButtonElement>("#btns button")) {
  const act = b.dataset.act!;
  const down = (e: PointerEvent) => {
    e.preventDefault();
    initAudio();
    b.setPointerCapture(e.pointerId);
    b.classList.add("held");
    if (act === "t") {
      // la tombola è difesa + salto insieme
      pads[0].down("d");
      pads[0].down("j");
      setTimeout(() => {
        pads[0].up("d");
        pads[0].up("j");
      }, 60);
    } else pads[0].down(act as Act);
  };
  const up = () => {
    b.classList.remove("held");
    if (act !== "t") pads[0].up(act as Act);
  };
  b.addEventListener("pointerdown", down);
  b.addEventListener("pointerup", up);
  b.addEventListener("pointercancel", up);
  b.addEventListener("contextmenu", (e) => e.preventDefault());
}

// ---------- ciclo a passo fisso ----------
let acc = 0;
let last = performance.now();
let tick = 0;
function frame(now: number) {
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;
  const stepDt = 1 / 60;
  while (acc >= stepDt) {
    acc -= stepDt;
    tick++;
    if (state === "play" || state === "title" || state === "select" || state === "over") {
      if (still) {
        /* copertina: niente simulazione */
      } else if (demo) {
        world.step((f) => world.aiCtrl(f));
        if (world.matchOver) newDemo();
      } else if (state === "play" || state === "over") {
        world.step((f) => (auto ? world.aiCtrl(f) : pads[f.pad].read(f.face)));
      }
    }
  }
  drawCards(tick);
  drawWorld(g, world);
  if (!demo) drawHud(g, world, best);
  if (state === "play" && isTouch) {
    const ready = world.fighters.some((f) => f.pad === 0 && f.card?.ready);
    if (ui.tbtn.hidden === ready) ui.tbtn.hidden = !ready;
  }
  vg.drawImage(screen, 0, 0, view.width, view.height);
  requestAnimationFrame(frame);
}

// i font servono anche per le insegne delle bancarelle
document.fonts.load("8px 'Press Start 2P'").finally(() => {
  buildStage();
  newDemo();
  showTitle();
  requestAnimationFrame(frame);
});

// debug/screenshot: accesso al mondo da console, e pilota automatico per i test
let auto = false;
let still = false;
// scena ferma per la copertina: i quattro contro i Babbi abusivi, il Gonfiabilone dietro
function coverScene() {
  const w = new World("sagra", HEROES, false);
  w.banner = null;
  w.queue = [];
  w.camX = 0;
  const [bef, zam, non, gin] = w.fighters;
  const at = (f: Fighter, x: number, z: number, face: number, move: string, k = 0) => {
    f.x = x;
    f.z = z;
    f.face = face;
    f.pad = -1;
    f.card = null;
    if (move) {
      w.startMove(f, move);
      f.mf = f.move!.act + k;
    }
  };
  const boss = new Fighter(BOSS, 1, -1, 250, 8);
  boss.face = -1;
  w.fighters.push(boss);
  at(bef, 92, 64, 1, "coal", 1);
  at(zam, 400, 58, -1, "soundWave", 2);
  at(non, 196, 104, 1, "fin", 1);
  at(gin, 320, 100, -1, "jab", 1);
  w.texts = [];
  const babbo = new Fighter(ENEMIES.babbo, 1, -1, 244, 104);
  babbo.state = "fall";
  babbo.y = 34;
  babbo.vy = 2;
  babbo.face = -1;
  const elfo = new Fighter(ENEMIES.elfo, 1, -1, 290, 96);
  elfo.state = "hurt";
  elfo.hurtBack = false;
  elfo.face = 1;
  w.fighters.push(babbo, elfo);
  w.projs.push({ kind: "coal", x: 150, y: 36, z: 64, vx: 5, vy: 0, vz: 0, grav: 0, team: 0, owner: bef, life: 99, age: 0, r: 5, dz: 10, hb: { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 0, kbx: 0, kby: 0 }, pierce: false, hitLog: new Set() });
  w.projs.push({ kind: "wave", x: 352, y: 30, z: 58, vx: -4, vy: 0, vz: 0, grav: 0, team: 0, owner: zam, life: 99, age: 3, r: 10, dz: 10, hb: { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 0, kbx: 0, kby: 0 }, pierce: true, hitLog: new Set() });
  w.parts.push({ x: 226, sy: 216 + 104 - 40, vx: 0, vy: 0, g: 0, life: 7, max: 7, col: "#fff3a0", size: 14, kind: "impact" });
  w.parts.push({ x: 300, sy: 216 + 96 - 34, vx: 0, vy: 0, g: 0, life: 6, max: 7, col: "#ffffff", size: 10, kind: "impact" });
  w.burst(226, 216 + 104 - 40, 14, "#fff3a0", 3, "spark");
  w.burst(226, 216 + 104 - 40, 8, "#e8eefc", 2, "snow");
  for (let i = 0; i < 4; i++) w.updateParts();
  w.text(214, 216 + 104 - 74, "SBAM!", "#ffd23f", 8, 99);
  world = w;
  demo = true;
  still = true;
}
Object.assign(window, {
  rissaCover: coverScene,
  rissaPads: () => pads,
  rissa: () => world,
  rissaAuto: (v: boolean) => (auto = v),
  rissaSim: (n: number) => {
    for (let i = 0; i < n && !world.over && !world.matchOver; i++) world.step((f) => world.aiCtrl(f));
    return world;
  },
});
export type { Fighter };
