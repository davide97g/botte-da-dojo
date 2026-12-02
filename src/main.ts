import { initAudio, isMuted, setSfxOn, sfx, startMusic, stopMusic, toggleMute } from "./audio";
import { H, W, pick } from "./config";
import { Fighter, World, mkProj } from "./game";
import { type Act, keyDown, keyUp, pads, setTwoPlayers } from "./input";
import { POSE_IDLE, drawChibi, lerpPose } from "./puppet";
import { drawHud, drawWorld } from "./render";
import { BOSS, ENEMIES, HEROES, POSES, SEQ_LABEL, type FighterDef, type Seq } from "./roster";
import { board, displayName, player, setNick, submit, type Board, type Row } from "./scores";
import { buildStage } from "./stage";

// ---------- tela: il gioco ragiona in 480x360 e disegna alla risoluzione vera dello schermo ----------
const view = document.getElementById("game") as HTMLCanvasElement;
const g = view.getContext("2d")!;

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
};

const isTouch = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window || location.search.includes("touch");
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
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.style.left = `${x}px`;
  view.style.top = `${y}px`;
  view.style.width = `${w}px`;
  view.style.height = `${h}px`;
  view.width = Math.round(w * dpr);
  view.height = Math.round(h * dpr);
  ui.hudbtns.style.right = `${Math.max(8, vw - (x + w) + 8)}px`;
  ui.hudbtns.style.top = `${y + h - 44}px`;
  document.body.classList.toggle("landscape-touch", isTouch && !portrait);
  const free = vh - (y + h);
  const k = portrait ? Math.max(0.8, Math.min(1.25, (free - 20) / 170)) : 0.85;
  $("dpad").style.transform = `scale(${k})`;
  $("dpad").style.transformOrigin = "left bottom";
  $("btns").style.transform = `scale(${k})`;
  $("btns").style.transformOrigin = "right bottom";
}
window.addEventListener("resize", layout);
layout();

// ---------- salvataggi ----------
const STORE = "botte-da-dojo";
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
  demo = true;
}

function show(el: HTMLElement | null) {
  for (const s of [ui.title, ui.select, ui.pause, ui.over]) s.hidden = s !== el;
  $("pausebtn").hidden = !(state === "play" || state === "pause");
}

function setMuteIcon() {
  ui.mute.textContent = isMuted() ? "♪ NO" : "♪ SÌ";
}
setMuteIcon();

function showTitle() {
  state = "title";
  show(ui.title);
  ui.touch.hidden = true;
  setSfxOn(false);
  if (!demo) newDemo();
  startMusic("menu");
  refreshBoard("title");
}

const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
function keysHint() {
  if (isTouch && !two)
    return "Croce per muoverti, <b>A</b> attacca, <b>S</b> salta, <b>D</b> difendi.<br>Speciali: <b>D</b>, direzione, <b>A</b> o <b>S</b>.<br>Scorciatoia: <b>trascina A o S</b> verso una direzione.";
  if (two)
    return "<b>G1</b>: WASD · <b>Spazio</b>/F attacca · <b>Shift sx</b>/G salta · <b>Ctrl sx</b>/H difende<br><b>G2</b>: frecce · <b>J</b> attacca · <b>K</b>/Shift dx salta · <b>L</b>/Ctrl dx difende<br>Speciali: Difesa, direzione, Attacco (o Salto) · <b>M</b> audio · <b>P</b> pausa";
  return (
    "<b>Frecce/WASD</b> muovi · doppio tocco: corri<br><b>Spazio</b> (J) attacca · <b>Shift</b> (K) salta · <b>Ctrl</b> (L) difende<br>" +
    "Speciali: <b>Difesa, direzione, Attacco/Salto</b> (Ctrl, →, Spazio)<br>" +
    (MAC
      ? "Ctrl tenuto: muovi con <b>WASD</b> e attacca con <b>J</b> (Ctrl+frecce e Ctrl+Spazio sono del Mac), oppure premi in fila o tieni <b>L</b><br>"
      : "Ctrl tenuto: muovi con le <b>frecce</b> (Ctrl+W chiude la scheda), oppure premi in fila o tieni <b>L</b><br>") +
    "<b>M</b> audio · <b>P</b> pausa"
  );
}
$("keys-hint").innerHTML = keysHint();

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

function seqHtml(seq: Seq) {
  return `<span class="seq">${SEQ_LABEL[seq].map((k) => `<span class="k ${k === "D" || k === "A" || k === "S" ? k : "dir"}">${k}</span>`).join("")}</span>`;
}
function movesHtml(h: FighterDef) {
  return `<div class="moves">${h.specials.map((s) => `<div class="mv">${seqHtml(s.seq)}<span>${s.label} <i>${s.info}</i></span></div>`).join("")}</div>`;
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
      c.width = 192;
      c.height = 192;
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
  const stars = (v: number, lo: number, hi: number) => "●".repeat(Math.max(1, Math.round(((v - lo) / (hi - lo)) * 4) + 1)).padEnd(5, "○");
  ui.info.innerHTML = `<h3>${h.name} <span>${h.title}</span></h3>
  <p>${h.desc}</p>
  <div class="stats"><span>VITA ${stars(h.hp, 180, 250)}</span><span>FORZA ${stars(h.power, 0.95, 1.18)}</span><span>VELOCITÀ ${stars(h.speed, 1.35, 1.8)}</span></div>
  ${movesHtml(h)}`;
}

function drawCards(t: number) {
  if (state !== "select") return;
  cardCanvases.forEach((c, i) => {
    const cg = c.getContext("2d")!;
    cg.setTransform(3, 0, 0, 3, 0, 0);
    cg.clearRect(0, 0, 64, 64);
    const on = i === selIdx;
    const pose = on ? lerpPose(POSES.win, { ...POSES.win, aF: [140, 40], aB: [130, 40] }, (Math.sin(t * 0.2) + 1) / 2) : lerpPose(POSE_IDLE, POSES.idle2, (Math.sin(t * 0.1 + i) + 1) / 2);
    if (on) pose.lift = Math.abs(Math.sin(t * 0.2)) * 4;
    cg.beginPath();
    cg.ellipse(32, 59, 13, 3, 0, 0, Math.PI * 2);
    cg.fillStyle = "rgba(60,30,50,0.25)";
    cg.fill();
    drawChibi(cg, HEROES[i].look, pose, 31, 59, 1, 1.3, { t: t + i * 40, expr: on ? "happy" : "normal", fanOpen: on });
  });
}

function confirmPick() {
  if (state !== "select") return;
  sfx.select();
  picks.push(HEROES[selIdx]);
  if (mode === "sagra" && !two) return startGame();
  if (picks.length < 2) {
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
  startMusic("fight");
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
    `<p class="hint">${keysHint()}</p>` +
    ps.map((p) => `<div class="who">${p.def.name}${ps.length > 1 ? ` (G${p.pad + 1})` : ""}</div>${movesHtml(p.def)}`).join("") +
    `<p class="note">Le speciali costano KI (barra azzurra): si ricarica colpendo, parando e col tempo. Pugno, pugno, speciale: le speciali interrompono i colpi normali.</p>`;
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
  world.banner = null;
  $("over-title").textContent = "K.O.";
  $("over-sub").textContent = `Caduto all'ondata ${world.wave}`;
  $("final").textContent = String(score);
  $("score-top").classList.remove("solo");
  $("best-box").hidden = false;
  $("best-label").textContent = rec ? "NUOVO RECORD!" : "RECORD";
  $("final-best").textContent = String(best);
  $("best-box").classList.toggle("record", rec);
  $("over-stats").textContent = `Combo migliore: ${combo} colpi`;
  $("over-board-wrap").hidden = false;
  $("retry").textContent = "RIPROVA";
  show(ui.over);
  ui.touch.hidden = true;
  $("podium-over").innerHTML = "";
  $("board-over").innerHTML = "";
  $("next-over").textContent = "";
  stopMusic();
  await submit(score, world.wave, combo);
  refreshBoard("over");
}

function matchOver() {
  if (state !== "play") return;
  state = "over";
  const w = world.fighters[world.winner];
  world.banner = null;
  $("over-title").textContent = w ? `VINCE ${w.def.name}!` : "PAREGGIO";
  $("over-sub").textContent = w ? (w.pad < 0 ? "La CPU ti ha battuto." : two ? `Giocatore ${w.pad + 1}, offri tu il tè.` : "Il dojo è salvo.") : " ";
  $("final").textContent = `${world.wins[0]} - ${world.wins[1]}`;
  $("score-top").classList.add("solo");
  $("best-box").hidden = true;
  $("over-stats").textContent = " ";
  $("over-board-wrap").hidden = true;
  $("retry").textContent = "RIVINCITA";
  show(ui.over);
  ui.touch.hidden = true;
  if (w && w.pad >= 0) sfx.win();
  else sfx.over();
  stopMusic();
}

// ---------- classifica: podio dei primi 3, lista sotto, la tua riga in fondo se sei più giù ----------
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function nameHtml(r: { tag: string; name: string | null }, me: boolean) {
  const n = `<span class="${r.name?.trim() ? "" : "anon"}">${esc(displayName(r))}</span>`;
  return me ? `${n}<i class="pill">TU</i>` : n;
}
function podHtml(r: Row | undefined, place: 1 | 2 | 3) {
  if (!r) return "<div></div>";
  return (
    `<div class="pod p${place}${r.me ? " me" : ""}">${place === 1 ? '<i class="crown"></i>' : ""}` +
    `<div class="who">${nameHtml(r, !!r.me)}</div><div class="pts">${r.score}</div><div class="blk">${place}</div></div>`
  );
}
function rowHtml(r: { rank: number | null; tag: string; name: string | null; score: number }, me: boolean) {
  return `<li class="${me ? "me" : ""}"><span>${r.rank ?? "–"}°</span><b>${nameHtml(r, me)}</b><em>${r.score}</em></li>`;
}

async function refreshBoard(where: "title" | "over") {
  const pod = $(`podium-${where}`);
  const list = $(`board-${where}`);
  const next = where === "over" ? $("next-over") : null;
  const b: Board | null = await board(10);
  if (!b || !b.rows.length) {
    pod.innerHTML = "";
    list.innerHTML = `<li class="empty">${b ? "Ancora nessuno. Sii il primo!" : "Classifica offline"}</li>`;
    if (next) next.textContent = "";
    return;
  }
  const [r1, r2, r3] = b.rows;
  pod.innerHTML = podHtml(r2, 2) + podHtml(r1, 1) + podHtml(r3, 3);
  // fine partita: almeno fino al 6°, fino al 10° se lo schermo è alto; titolo: 4° e 5°
  const upTo = where === "title" ? 5 : window.innerHeight >= 740 ? 10 : 6;
  const shown = b.rows.slice(3, upTo);
  const inView = b.rows.slice(0, upTo).some((r) => r.me);
  let html = shown.map((r) => rowHtml(r, !!r.me)).join("");
  if (b.me && b.me.rank && !inView) html += `<li class="gap">···</li>` + rowHtml(b.me, true);
  list.innerHTML = html;
  if (next) {
    if (!b.me || !b.me.rank) next.textContent = "";
    else if (b.me.rank === 1) next.textContent = "Sei in testa!";
    else if (b.next) next.textContent = `+${b.next.score - b.me.score + 1} punti e superi "${displayName(b.next)}" (${b.next.rank}°)`;
    else next.textContent = "";
  }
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

// ---------- tocco: croce analogica + tre tasti (trascinare A o S verso una direzione = speciale) ----------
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
  for (const a of dHeld) if (!want.has(a)) pads[0].up(`touch-${a}`);
  for (const a of want) if (!dHeld.has(a)) pads[0].down(`touch-${a}`, a);
  dHeld.clear();
  want.forEach((a) => dHeld.add(a));
}
function dpadEnd() {
  dpadId = null;
  knob.style.transform = "";
  for (const a of dHeld) pads[0].up(`touch-${a}`);
  dHeld.clear();
}
dpad.addEventListener("pointerdown", (e) => {
  initAudio();
  dpadId = e.pointerId;
  try {
    dpad.setPointerCapture(e.pointerId);
  } catch {
    /* puntatore già perso */
  }
  dpadSet(e);
});
dpad.addEventListener("pointermove", (e) => {
  if (e.pointerId === dpadId) dpadSet(e);
});
dpad.addEventListener("pointerup", dpadEnd);
dpad.addEventListener("pointercancel", dpadEnd);
for (const b of document.querySelectorAll<HTMLButtonElement>("#btns button")) {
  const act = b.dataset.act as Act;
  let sx = 0;
  let sy = 0;
  let swiped = false;
  const down = (e: PointerEvent) => {
    e.preventDefault();
    initAudio();
    try {
      b.setPointerCapture(e.pointerId);
    } catch {
      /* puntatore già perso */
    }
    b.classList.add("held");
    sx = e.clientX;
    sy = e.clientY;
    swiped = false;
    pads[0].down(`btn-${act}`, act);
  };
  const move = (e: PointerEvent) => {
    if (swiped || act === "d" || !b.classList.contains("held")) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    if (Math.hypot(dx, dy) < 26) return;
    swiped = true;
    const dir: Act = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
    pads[0].tap(["d", dir, act]);
    b.classList.add("swiped");
    setTimeout(() => b.classList.remove("swiped"), 250);
  };
  const up = () => {
    b.classList.remove("held");
    pads[0].up(`btn-${act}`);
  };
  b.addEventListener("pointerdown", down);
  b.addEventListener("pointermove", move);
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
    if (still) {
      /* copertina: niente simulazione */
    } else if (demo) {
      world.step((f) => world.aiCtrl(f));
      if (world.matchOver) newDemo();
    } else if (state === "play" || state === "over") {
      world.step((f) => (auto ? world.aiCtrl(f) : pads[f.pad].read(f.face)));
    }
  }
  drawCards(tick);
  g.setTransform(view.width / W, 0, 0, view.height / H, 0, 0);
  drawWorld(g, world);
  if (!demo) drawHud(g, world, best, isTouch);
  requestAnimationFrame(frame);
}

document.fonts.load("10px 'Mochiy Pop One'").finally(() => {
  buildStage();
  newDemo();
  showTitle();
  requestAnimationFrame(frame);
});

// debug/screenshot: accesso al mondo da console, pilota automatico per i test, scena ferma per la copertina
let auto = false;
let still = false;
function coverScene() {
  const w = new World("sagra", HEROES, false);
  w.banner = null;
  w.queue = [];
  w.items = [];
  w.camX = 270;
  const [nino, samu, momo, pan] = w.fighters;
  const at = (f: Fighter, x: number, z: number, face: number, move: string, k = 0) => {
    f.x = x;
    f.z = z;
    f.face = face;
    f.pad = -1;
    if (move) {
      w.startMove(f, move);
      f.mf = f.def.moves[move].act + k;
      f.t = 3;
    }
  };
  const boss = new Fighter(BOSS, 1, -1, 270 + 250, 6);
  boss.face = -1;
  w.fighters.push(boss);
  at(nino, 270 + 96, 74, 1, "shuriken", 1);
  at(samu, 270 + 392, 62, -1, "dashSlash", 2);
  at(momo, 270 + 182, 104, 1, "petalStorm", 1);
  at(pan, 270 + 322, 100, -1, "fin", 1);
  const bri = new Fighter(ENEMIES.brigante, 1, -1, 270 + 245, 100);
  bri.state = "fall";
  bri.y = 30;
  bri.vy = 2;
  bri.face = 1;
  const kap = new Fighter(ENEMIES.kappetto, 1, -1, 270 + 142, 70);
  kap.state = "hurt";
  kap.face = -1;
  w.fighters.push(bri, kap);
  w.texts = [];
  w.parts = [];
  const nh = { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 0, kbx: 0, kby: 0 };
  w.projs.push(mkProj("shuriken", 270 + 122, 40, 72, 7, 0, 0, 0, nino, nh, { age: 5 }));
  w.projs.push(mkProj("petals", 270 + 214, 30, 104, 3.6, 0, 0, 0, momo, nh, { age: 9 }));
  w.parts.push({ x: 270 + 252, sy: 216 + 100 - 44, vx: 0, vy: 0, g: 0, life: 7, max: 8, col: "#fff3a0", size: 15, kind: "impact", rot: 0.3 });
  w.parts.push({ x: 270 + 146, sy: 216 + 70 - 30, vx: 0, vy: 0, g: 0, life: 6, max: 8, col: "#ffffff", size: 11, kind: "impact", rot: 1 });
  w.burst(270 + 252, 216 + 100 - 44, 14, "#fff3a0", 3, "spark");
  w.burst(270 + 252, 216 + 100 - 44, 8, "#ffb3cc", 2.4, "petal");
  for (let i = 0; i < 4; i++) w.updateParts();
  w.text(270 + 250, 216 + 100 - 80, "DON!", "#ffd23f", 12, 99);
  world = w;
  demo = true;
  still = true;
}
// vetrina delle speciali per i test: eroe al centro, due briganti fermi davanti, mossa avanzata di n frame
function showcase(hero: number, move: string, n: number) {
  const w = new World("sagra", [HEROES[hero]], false);
  w.banner = null;
  w.queue = [];
  w.camX = 260;
  const h = w.fighters[0];
  h.x = 260 + 170;
  h.z = 60;
  h.pad = -1;
  for (const [dx, dz] of [
    [55, 60],
    [120, 70],
  ]) {
    const e = new Fighter(ENEMIES.brigante, 1, -1, h.x + dx, dz);
    e.face = -1;
    e.hp = e.maxHp = 9999;
    w.fighters.push(e);
  }
  w.aiCtrl = () => ({ x: 0, z: 0, a: false, j: false, d: false, aP: false, jP: false, dP: false, run: false, special: null });
  w.updateWaves = () => {};
  const sp = HEROES[hero].specials.find((x) => x.move === move);
  if (sp) h.specShow = { seq: sp.seq, dirX: 1, t: 60 };
  w.startMove(h, move);
  for (let i = 0; i < n; i++) w.step((f) => w.aiCtrl(f));
  world = w;
  demo = true;
  still = true;
}
Object.assign(window, {
  dojoShow: showcase,
  dojoCover: coverScene,
  dojoPads: () => pads,
  dojo: () => world,
  dojoAuto: (v: boolean) => (auto = v),
  dojoSim: (n: number) => {
    for (let i = 0; i < n && !world.over && !world.matchOver; i++) world.step((f) => world.aiCtrl(f));
    return world;
  },
});
export type { Fighter };
