// Il mondo: combattenti, proiettili, oggetti, particelle, ondate, boss.
// Tutto gira a passo fisso di 1/60 s; l'"hit-stop" congela il mondo per qualche frame a ogni colpo.
import { sfx } from "./audio";
import { FLOOR, GRAV, STAGE_W, W, ZMAX, clamp, lerp, pick, rint, rnd } from "./config";
import { type Ctrl, blankCtrl } from "./input";
import { POSE_IDLE, type Pose, lerpPose } from "./puppet";
import { BOSS, ENEMIES, type FighterDef, type HitBox, type Move, POSES, type Seq } from "./roster";

export type St = "idle" | "walk" | "run" | "jump" | "attack" | "defend" | "hurt" | "fall" | "lying" | "getup" | "dizzy" | "pick" | "dead" | "win";

export type ItemKind = "onigiri" | "mochi" | "shuriken" | "bomba" | "vaso";
export type Item = { kind: ItemKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; holder: Fighter | null; fuse: number; life: number; ammo: number; dead?: boolean };

export type Proj = {
  kind: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grav: number;
  team: number;
  owner: Fighter | null;
  life: number;
  max: number;
  age: number;
  r: number;
  dz: number;
  hb: HitBox;
  pierce: boolean;
  hitLog: Set<Fighter>;
  item?: ItemKind;
  fuse?: number;
  delay?: number;
  dead?: boolean;
  area?: boolean; // colpisce tutto nel raggio una volta sola, poi fa solo scena
};

export type Part = {
  x: number;
  sy: number;
  vx: number;
  vy: number;
  g: number;
  life: number;
  max: number;
  col: string;
  size: number;
  kind?: string;
  rot?: number;
  vr?: number;
  face?: number;
};
export type FText = { x: number; sy: number; text: string; col: string; life: number; max: number; size: number; vy: number };

export class Fighter {
  x: number;
  y = 0;
  z: number;
  vx = 0;
  vy = 0;
  vz = 0;
  face = 1;
  hp: number;
  maxHp: number;
  hpTrail: number;
  mp: number;
  maxMp: number;
  state: St = "idle";
  t = 0;
  timer = 0;
  move: Move | null = null;
  moveId = "";
  mf = 0;
  moveDir = 1;
  hitLog = new Map<Fighter, number>();
  moveHit = false;
  chainQueued = false;
  slamDone = false;
  bounced = false;
  fallMeter = 0;
  invul = 0;
  flash = 0;
  landT = 0;
  hold: Item | null = null;
  combo = 0;
  comboT = 0;
  bestCombo = 0;
  lastHurt = -999;
  hurtBack = false;
  specShow: { seq: Seq; dirX: number; t: number } | null = null;
  scale: number;
  power: number;
  boss = false;
  puff = 1;
  squash = 0;
  spinA = 0;
  bossAct = "walk";
  bossCd = 90;
  deadT = 0;
  remove = false;
  engaged = false;
  entered = false;
  slot = rnd();
  ai = { cd: 40, think: 0, hold: 0, chain: 0, tx: 0, tz: 0 };
  name: string;
  constructor(
    public def: FighterDef,
    public team: number,
    public pad: number, // -1 = CPU
    x: number,
    z: number,
    mul = 1,
  ) {
    this.x = x;
    this.z = z;
    this.maxHp = this.hp = this.hpTrail = Math.round(def.hp * mul);
    this.maxMp = def.mp;
    this.mp = def.mp * 0.6;
    this.scale = def.scale * 1.3;
    this.power = def.power;
    this.name = def.name;
    this.boss = def.ai === "boss";
    this.t = Math.floor(rnd() * 200);
  }
  get alive() {
    return this.hp > 0 && this.state !== "dead";
  }
  get airborne() {
    return this.y > 0.01;
  }
  get width() {
    return this.boss ? 22 * this.scale : 7.5 * this.scale;
  }
  get height() {
    if (this.boss) return 50 * this.scale;
    if (this.move?.ball) return 24 * this.scale;
    return this.state === "lying" || this.state === "fall" ? 14 : 40 * this.scale;
  }
}

const ONOMA = ["DON!", "BAN!", "ZAN!", "SBAM!", "PAF!", "DOKAN!", "BISHI!", "POW!"];
const COMBO_WORDS: Record<number, string> = { 3: "BUONO!", 5: "SUGOI!", 8: "KAWAII!", 12: "BANZAI!", 16: "INARRESTABILE!", 20: "LEGGENDA!" };
const PETALS = ["#ffb3cc", "#ff8fb5", "#ffd6e6", "#ffffff"];

export type Mode = "sagra" | "sfida";

export class World {
  fighters: Fighter[] = [];
  projs: Proj[] = [];
  items: Item[] = [];
  parts: Part[] = [];
  texts: FText[] = [];
  frame = 0;
  freeze = 0;
  slow = 0;
  shake = 0;
  flashT = 0;
  flashCol = "#ffffff";
  camX = 0;
  score = 0;
  wave = 0;
  queue: string[] = [];
  spawnT = 0;
  waveGap = 0;
  banner: { text: string; sub: string; t: number; max: number; col: string } | null = null;
  over = false;
  overT = 0;
  bossRef: Fighter | null = null;
  // sfida
  round = 1;
  wins = [0, 0];
  roundOver = 0;
  matchOver = false;
  winner = -1;
  clock = 99 * 60;
  started = 0;
  heroDefs: FighterDef[] = [];
  onEvent: (e: string) => void = () => {};

  constructor(
    public mode: Mode,
    heroes: FighterDef[],
    public coop: boolean, // sagra a due / sfida contro G2
  ) {
    this.heroDefs = heroes;
    if (mode === "sagra") {
      heroes.forEach((d, i) => {
        const f = new Fighter(d, 0, i, 200 + i * 40, 50 + i * 30);
        this.fighters.push(f);
      });
      this.camX = 0;
      this.nextWave();
    } else {
      this.setupRound();
    }
  }

  setBanner(text: string, sub: string, t: number, col: string) {
    this.banner = { text, sub, t, max: t, col };
  }

  setupRound() {
    this.fighters = [];
    this.projs = [];
    this.items = [];
    const [a, b] = this.heroDefs;
    const p1 = new Fighter(a, 0, 0, STAGE_W / 2 - 90, 60);
    const p2 = new Fighter(b, 1, this.coop ? 1 : -1, STAGE_W / 2 + 90, 60);
    p2.face = -1;
    if (!this.coop) p2.name = `${b.name} (CPU)`;
    this.fighters.push(p1, p2);
    this.camX = STAGE_W / 2 - W / 2;
    this.clock = 99 * 60;
    this.roundOver = 0;
    this.setBanner(`ROUND ${this.round}`, "HAJIME!", 110, "#ffd23f");
    this.started = 70;
    sfx.wave1();
    this.dropItem();
  }

  players() {
    return this.fighters.filter((f) => f.pad >= 0);
  }

  // ---------- ondate ----------
  nextWave() {
    this.wave++;
    const n = this.wave;
    const boss = n % 5 === 0;
    const q: string[] = [];
    if (boss) {
      q.push("boss");
      for (let i = 0; i < Math.floor(n / 5); i++) q.push("kappetto");
    } else {
      const count = 3 + n + Math.floor(n / 3);
      for (let i = 0; i < count; i++) {
        const pool = ["brigante", "brigante"];
        if (n >= 2) pool.push("kappetto", "kappetto");
        if (n >= 3) pool.push("tenguino");
        if (n >= 4) pool.push("onino");
        if (n >= 7) pool.push("onino", "tenguino");
        q.push(i === 0 ? "brigante" : pick(pool));
      }
    }
    this.queue = q;
    this.spawnT = 70;
    if (boss) this.setBanner(`ONDATA ${n}`, "ARRIVA IL DARUMONE!", 150, "#ff6b6b");
    else this.setBanner(`ONDATA ${n}`, n === 1 ? "Difendi il dojo!" : pick(["Altri briganti al tempio!", "Non mollare!", "Il tè si fredda!", "Ancora loro?!", "Ganbatte!"]), 120, "#ffd23f");
    if (boss) sfx.boss();
    else sfx.wave1();
    this.onEvent(boss ? "boss" : "wave");
    this.dropItem();
    if (rnd() < 0.4 || n % 3 === 0) this.dropItem(rnd() < 0.6 ? "onigiri" : "mochi");
  }

  maxAlive() {
    return Math.min(2 + Math.floor(this.wave / 2), 6) + (this.coop ? 1 : 0);
  }

  spawnEnemy(id: string) {
    let fromLeft = rnd() < 0.5;
    if (this.camX < 40) fromLeft = rnd() < 0.25;
    if (this.camX > STAGE_W - W - 40) fromLeft = rnd() < 0.75;
    const x = fromLeft ? this.camX - 30 : this.camX + W + 30;
    const z = rint(10, ZMAX - 10);
    const mul = 1 + 0.1 * (this.wave - 1) + (this.coop ? 0.3 : 0);
    let f: Fighter;
    if (id === "boss") {
      const k = Math.floor(this.wave / 5);
      f = new Fighter(BOSS, 1, -1, x, 60, 1 + 0.35 * (k - 1) + (this.coop ? 0.4 : 0));
      f.x = fromLeft ? this.camX - 60 : this.camX + W + 60;
      this.bossRef = f;
    } else {
      f = new Fighter(ENEMIES[id], 1, -1, x, z, mul);
      f.power *= 1 + 0.06 * (this.wave - 1);
    }
    f.face = fromLeft ? 1 : -1;
    this.fighters.push(f);
  }

  dropItem(kind?: ItemKind) {
    const k = kind ?? pick<ItemKind>(["shuriken", "bomba", "vaso", "shuriken", "vaso"]);
    this.items.push({ kind: k, x: this.camX + 60 + rnd() * (W - 120), y: 220, z: rint(15, ZMAX - 10), vx: 0, vy: 0, vz: 0, holder: null, fuse: 0, life: 60 * 25, ammo: 3 });
  }

  // ---------- ciclo ----------
  step(read: (f: Fighter) => Ctrl) {
    this.frame++;
    if (this.banner && --this.banner.t <= 0) this.banner = null;
    if (this.flashT > 0) this.flashT--;
    this.shake *= 0.85;
    if (this.freeze > 0) {
      this.freeze--;
      return;
    }
    if (this.slow > 0) {
      this.slow--;
      if (this.slow % 3 !== 0) return;
    }
    const ctrls = new Map<Fighter, Ctrl>();
    this.assignEngagement();
    for (const f of this.fighters) {
      if (f.pad >= 0) ctrls.set(f, read(f));
      else ctrls.set(f, this.aiCtrl(f));
    }
    if (this.started > 0) {
      this.started--;
      for (const c of ctrls.values()) Object.assign(c, blankCtrl());
    }
    for (const f of this.fighters) {
      if (f.boss) this.updateBoss(f);
      else this.updateFighter(f, ctrls.get(f) ?? blankCtrl());
    }
    for (const f of this.fighters) {
      if (f.move && f.state === "attack") this.moveHits(f);
    }
    this.updateProjs();
    this.updateItems();
    this.updateParts();
    this.fighters = this.fighters.filter((f) => !f.remove);
    this.updateCamera();
    if (this.mode === "sagra") this.updateWaves();
    else this.updateRound();
  }

  updateCamera() {
    const ps = this.players().filter((p) => p.state !== "dead");
    if (!ps.length) return;
    const cx = ps.reduce((s, p) => s + p.x, 0) / ps.length;
    let target = clamp(cx - W / 2, 0, STAGE_W - W);
    if (this.mode === "sfida") {
      const xs = this.fighters.map((f) => f.x);
      target = clamp((Math.min(...xs) + Math.max(...xs)) / 2 - W / 2, 0, STAGE_W - W);
    }
    this.camX += (target - this.camX) * 0.12;
    for (const p of this.mode === "sfida" ? this.fighters : ps) p.x = clamp(p.x, this.camX + 16, this.camX + W - 16);
  }

  updateWaves() {
    const enemies = this.fighters.filter((f) => f.team === 1);
    const alive = enemies.filter((f) => f.alive).length;
    if (this.over) {
      this.overT++;
      return;
    }
    const ps = this.players();
    if (ps.length && ps.every((p) => p.state === "dead" || (p.hp <= 0 && p.state === "lying"))) {
      this.over = true;
      this.overT = 0;
      for (const p of ps) this.endCombo(p);
      this.setBanner("K.O.", "Il dojo è caduto...", 9999, "#ff6b6b");
      sfx.over();
      this.onEvent("over");
      return;
    }
    if (this.waveGap > 0) {
      if (--this.waveGap === 0) this.nextWave();
      return;
    }
    if (this.queue.length && this.spawnT-- <= 0 && alive < this.maxAlive()) {
      this.spawnEnemy(this.queue.shift()!);
      this.spawnT = Math.max(25, 70 - this.wave * 4) + rint(0, 30);
    }
    if (!this.queue.length && enemies.length === 0) {
      const bonus = 300 * this.wave;
      this.score += bonus;
      this.setBanner("ONDATA SUPERATA!", `+${bonus} punti · +vita`, 120, "#7dff9a");
      sfx.clear();
      for (const p of ps) {
        if (p.state === "dead") continue;
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.25);
        p.mp = p.maxMp;
      }
      this.waveGap = 160;
      this.onEvent("clear");
    }
  }

  updateRound() {
    if (this.matchOver) return;
    const [a, b] = this.fighters;
    if (!a || !b) return;
    if (this.roundOver > 0) {
      if (--this.roundOver === 0) {
        if (this.wins[0] >= 2 || this.wins[1] >= 2) {
          this.matchOver = true;
          this.winner = this.wins[0] >= 2 ? 0 : 1;
          this.onEvent("match");
        } else {
          this.round++;
          this.setupRound();
        }
      }
      return;
    }
    if (this.started <= 0) this.clock--;
    const aDown = a.hp <= 0;
    const bDown = b.hp <= 0;
    if (aDown || bDown || this.clock <= 0) {
      let w: number;
      if (aDown && bDown) w = -1;
      else if (aDown) w = 1;
      else if (bDown) w = 0;
      else w = a.hp / a.maxHp > b.hp / b.maxHp ? 0 : a.hp / a.maxHp < b.hp / b.maxHp ? 1 : -1;
      if (w >= 0) this.wins[w]++;
      const winF = w >= 0 ? this.fighters[w] : null;
      this.setBanner(this.clock <= 0 ? "TEMPO!" : "K.O.!", winF ? `Round a ${winF.def.name}` : "Pareggio", 170, "#ffd23f");
      if (winF && winF.alive) {
        winF.state = "win";
        winF.timer = 0;
        winF.t = 0;
        winF.move = null;
      }
      this.slow = 60;
      sfx.ko();
      this.roundOver = 200;
      for (const f of this.fighters) this.endCombo(f);
    }
  }

  // ---------- combattenti ----------
  startMove(f: Fighter, id: string) {
    const m = f.def.moves[id];
    if (!m) return;
    f.move = m;
    f.moveId = id;
    f.mf = 0;
    f.state = "attack";
    f.t = 0;
    f.hitLog.clear();
    f.moveHit = false;
    f.chainQueued = false;
    f.slamDone = false;
    f.moveDir = f.face;
    if (m.jump) {
      f.vy = m.jump;
      f.y = Math.max(f.y, 0.5);
    }
    if (m.vx !== undefined) f.vx = f.face * m.vx;
    if (m.name) {
      this.text(f.x, this.sy(f) - 72 * f.scale, m.name, "#ffd23f", 9, 70);
      this.burst(f.x, this.sy(f) - 26 * f.scale, 10, "#fff3a0", 2.2, "star");
      this.parts.push({ x: f.x, sy: this.sy(f) - 22 * f.scale, vx: 0, vy: 0, g: 0, life: 14, max: 14, col: f.def.look.accent, size: 26, kind: "ring" });
    }
    if (m.invul) f.invul = m.dur;
    if (m.statue) f.invul = m.dur + 4;
  }

  sy(f: { z: number; y: number }) {
    return FLOOR + f.z - f.y;
  }

  updateFighter(f: Fighter, c: Ctrl) {
    f.t++;
    if (f.invul > 0) f.invul--;
    if (f.flash > 0) f.flash--;
    if (f.landT > 0) f.landT--;
    if (f.specShow && --f.specShow.t <= 0) f.specShow = null;
    if (f.comboT > 0 && --f.comboT === 0) this.endCombo(f);
    if (f.mp < f.maxMp && f.state !== "dead") f.mp = Math.min(f.maxMp, f.mp + 0.06);
    f.fallMeter = Math.max(0, f.fallMeter - 0.6);
    if (f.hpTrail > f.hp) f.hpTrail = Math.max(f.hp, f.hpTrail - 0.5);
    else f.hpTrail = f.hp;
    const d = f.def;
    const ground = ["idle", "walk", "run", "defend"].includes(f.state);

    if (ground) {
      if (this.trySpecial(f, c)) return this.physics(f);
      if (c.aP) {
        if (f.hold) this.startMove(f, "throw");
        else {
          const it = this.nearItem(f);
          if (it) this.pickUp(f, it);
          else if (f.state === "run") this.startMove(f, "runAtk");
          else this.startMove(f, "jab");
        }
        return this.physics(f);
      }
      if (c.jP) {
        const run = f.state === "run" && c.x !== 0;
        f.state = "jump";
        f.t = 0;
        f.vy = d.jump;
        f.vx = c.x * d.speed * (run ? 2.6 : 1.25);
        f.vz = c.z * d.speed * 0.7;
        f.y = 0.5;
        sfx.jump();
        this.dust(f.x, this.sy(f), 3);
        return this.physics(f);
      }
      if (c.d && !c.x) {
        if (f.state !== "defend") f.t = 0;
        f.state = "defend";
        f.vx *= 0.6;
        f.vz *= 0.6;
        return this.physics(f);
      }
      const running = c.run && c.x !== 0;
      f.vx = c.x * d.speed * (running ? 2.4 : 1);
      f.vz = c.z * d.speed * (running ? 0.4 : 0.7);
      if (c.x) f.face = c.x;
      const ns: St = running ? "run" : c.x || c.z ? "walk" : "idle";
      if (ns !== f.state) {
        f.state = ns;
        f.t = 0;
      }
      if (running && f.t % 10 === 0) this.dust(f.x - f.face * 6, this.sy(f), 1);
      return this.physics(f);
    }

    switch (f.state) {
      case "jump":
        // appena staccati da terra la speciale annulla il salto (D, →, S premuti un filo troppo veloci)
        if (c.special && f.t < 6 && f.vy > 0) {
          const [y, vy, vx] = [f.y, f.vy, f.vx];
          f.y = 0;
          f.vy = 0;
          f.vx = 0;
          if (this.trySpecial(f, c)) break;
          [f.y, f.vy, f.vx] = [y, vy, vx];
        }
        if (this.trySpecial(f, c, true)) break;
        if (c.aP) {
          if (f.hold) this.startMove(f, "throw");
          else this.startMove(f, "jumpAtk");
        }
        break;
      case "attack":
        this.updateMove(f, c);
        break;
      case "hurt":
      case "dizzy":
      case "pick":
        f.vx *= 0.82;
        f.vz *= 0.82;
        if (f.state === "dizzy" && f.t % 14 === 0) this.burst(f.x, this.sy(f) - 50 * f.scale, 1, "#ffd23f", 0.6, "star");
        if (--f.timer <= 0) {
          f.state = "idle";
          f.t = 0;
        }
        break;
      case "fall":
        break;
      case "lying":
        f.vx *= 0.8;
        f.vz *= 0.8;
        if (--f.timer <= 0) {
          if (f.hp <= 0) {
            if (f.pad >= 0 && this.mode === "sagra") {
              f.state = "dead";
              f.deadT = 0;
            } else if (this.mode === "sfida") {
              f.timer = 9999;
            } else {
              f.state = "dead";
              f.deadT = 0;
              this.onDeath(f);
            }
          } else {
            f.state = "getup";
            f.t = 0;
            f.timer = 18;
            f.invul = 40;
          }
        }
        break;
      case "getup":
        if (--f.timer <= 0) {
          f.state = "idle";
          f.t = 0;
        }
        break;
      case "dead":
        f.deadT++;
        if (f.pad < 0 && f.deadT === 30) this.poof(f.x, this.sy(f) - 10, 8);
        if (f.pad < 0 && f.deadT > 34) f.remove = true;
        break;
      case "win":
        f.vx *= 0.8;
        if (f.timer > 0 && --f.timer === 0) {
          f.state = "idle";
          f.t = 0;
        }
        break;
    }
    this.physics(f);
  }

  physics(f: Fighter) {
    const m = f.state === "attack" ? f.move : null;
    if (f.y > 0 || f.vy > 0) f.vy -= GRAV;
    f.x += f.vx;
    f.z += f.vz;
    f.y += f.vy;
    f.z = clamp(f.z, 0, ZMAX);
    if (f.x > 14 && f.x < STAGE_W - 14) f.entered = true;
    if (f.pad >= 0 || this.mode === "sfida" || f.entered) f.x = clamp(f.x, 20, STAGE_W - 20);
    else f.x = clamp(f.x, -80, STAGE_W + 80);
    if (f.y <= 0 && f.vy <= 0 && (f.y < 0 || f.state === "jump" || f.state === "fall" || (m && m.air))) {
      const impact = f.vy;
      f.y = 0;
      if (f.state === "jump") {
        f.state = "idle";
        f.t = 0;
        f.vx *= 0.3;
        f.vz *= 0.3;
        f.vy = 0;
        f.landT = 8;
        sfx.land();
        this.dust(f.x, this.sy(f), 3);
      } else if (f.state === "fall") {
        if (!f.bounced && impact < -2.5) {
          f.bounced = true;
          f.vy = -impact * 0.38;
          f.y = 0.5;
          f.vx *= 0.6;
          sfx.thud();
          this.dust(f.x, this.sy(f), 7);
          this.shake = Math.max(this.shake, 3);
        } else {
          f.vy = 0;
          f.state = "lying";
          f.t = 0;
          f.timer = f.hp <= 0 ? 50 : 38;
          f.vx *= 0.5;
          if (f.bounced) this.dust(f.x, this.sy(f), 3);
        }
      } else if (m && m.air) {
        f.vy = 0;
        f.landT = 8;
        if (m.slam && !f.slamDone) {
          f.slamDone = true;
          f.vx = 0;
          this.spawn(f, "slam");
          sfx.slam();
        } else if (!m.slam) {
          f.state = "idle";
          f.t = 0;
          f.move = null;
          f.vx *= 0.3;
          sfx.land();
          this.dust(f.x, this.sy(f), 3);
        }
      }
      f.vy = Math.max(0, f.vy);
    }
  }

  updateMove(f: Fighter, c: Ctrl) {
    const m = f.move!;
    f.mf++;
    const k = f.mf;
    if (m.vxFrom !== undefined) f.vx = f.moveDir * lerp(m.vxFrom, m.vxTo ?? 0, k / m.dur);
    else if (!m.air) f.vx *= k < m.act + 4 ? 0.92 : 0.75;
    if (!m.air) f.vz *= 0.7;
    if (m.air && f.y > 0) {
      f.vx += c.x * 0.05;
      f.vz = c.z * f.def.speed * 0.5;
    }
    if (m.statue) {
      f.vx = 0;
      f.vz = 0;
    }
    if (m.spin && k > m.act && k < m.dur - 6 && k % m.spin === 0) f.face = -f.face;
    if (k === m.act) {
      if (m.sfx) (sfx as Record<string, (...a: unknown[]) => void>)[m.sfx]?.();
      if (m.tele) this.teleport(f);
      if (m.spawn && !m.slam) this.spawn(f, m.spawn);
      if (m.fx) this.swoosh(f, m.fx);
      if (m.heal) {
        const h = Math.min(m.heal, f.maxHp - f.hp);
        f.hp += h;
        if (h >= 1) this.text(f.x, this.sy(f) - 54, `+${Math.round(h)}`, "#7dff9a", 10, 60);
      }
      if (m.statue) this.poof(f.x, this.sy(f) - 20, 14);
      if (m.counter) this.parts.push({ x: f.x, sy: this.sy(f) - 24 * f.scale, vx: 0, vy: 0, g: 0, life: m.counter[1] - m.counter[0], max: m.counter[1] - m.counter[0], col: "#bfe6ff", size: 22, kind: "aura" });
    }
    if (m.spawnAt && k === m.spawnAt.at) this.spawn(f, m.spawnAt.kind);
    // scie e polvere durante le mosse veloci
    if (m.vxFrom !== undefined && m.vxFrom > 5 && k < m.dur * 0.7 && k % 2 === 0) {
      if (m.ball) this.dust(f.x - f.moveDir * 8, this.sy(f), 1);
      else this.parts.push({ x: f.x - f.moveDir * 4, sy: this.sy(f) - 22 * f.scale, vx: -f.moveDir * 0.5, vy: 0, g: 0, life: 9, max: 9, col: "#ffffff", size: 30, kind: "streak", face: f.moveDir });
    }
    if (m.spin && k > m.act && k < m.dur - 6 && k % 4 === 0) this.parts.push({ x: f.x, sy: this.sy(f) - 22 * f.scale, vx: 0, vy: 0, g: 0, life: 10, max: 10, col: m.fan ? "#ffc2d6" : "#e8f6ff", size: 22, kind: "swirl", rot: k * 0.5 });
    if (m.spawn === "bloom" && k > m.act && k % 4 === 0) this.burst(f.x, this.sy(f) - 30, 2, pick(PETALS), 1.4, "petal");
    if (m.counter && k > m.counter[0] && k < m.counter[1] && k % 6 === 0) this.burst(f.x, this.sy(f) - 30, 1, "#bfe6ff", 0.8, "star");
    const lastHit = m.hits ? Math.max(...m.hits.map((h) => h.to)) : m.act;
    // una speciale può interrompere i colpi normali: pugno, pugno, speciale
    if (c.special && !m.mp && !m.air && f.moveId !== "throw" && this.trySpecial(f, c)) return;
    if (c.aP && m.chain && k >= m.act - 2) f.chainQueued = true;
    const canChain = f.chainQueued && m.chain && (m.chain !== "fin" || f.moveHit);
    if (canChain && k >= lastHit + 2) {
      this.startMove(f, m.chain!);
      return;
    }
    if (k >= m.dur) {
      if (m.spin) f.face = f.moveDir;
      f.move = null;
      if (f.y > 0.5) {
        f.state = "jump";
      } else {
        f.state = "idle";
        f.y = 0;
      }
      f.t = 0;
    }
  }

  trySpecial(f: Fighter, c: Ctrl, air = false) {
    if (!c.special) return false;
    const sp = f.def.specials.find((s) => s.seq === c.special!.seq);
    if (!sp) return false;
    const m = f.def.moves[sp.move];
    // in aria si possono fare solo le speciali che non partono da terra con un salto
    if (air && (m.jump || m.slam || m.ball || m.statue)) return false;
    if (f.mp < (m.mp ?? 0)) {
      if (f.pad >= 0) {
        this.text(f.x, this.sy(f) - 54, "POCO KI!", "#7fdcff", 7, 40);
        sfx.nope();
      }
      return false;
    }
    if (c.special.dirX) f.face = c.special.dirX;
    f.mp -= m.mp ?? 0;
    f.specShow = { seq: sp.seq, dirX: c.special.dirX || f.face, t: 60 };
    this.startMove(f, sp.move);
    // un attimo di fermo per far "sentire" la speciale
    this.freeze = Math.max(this.freeze, 3);
    this.shake = Math.max(this.shake, 2);
    return true;
  }

  teleport(f: Fighter) {
    this.poof(f.x, this.sy(f) - 18, 12);
    let best: Fighter | null = null;
    let bd = 1e9;
    for (const t of this.fighters) {
      if (t.team === f.team || !t.alive) continue;
      const dx = t.x - f.x;
      if (Math.abs(dx) > 230 || Math.abs(t.z - f.z) > 50) continue;
      const d = Math.abs(dx) + (Math.sign(dx) === f.face ? 0 : 60);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    if (best) {
      const side = Math.sign(best.x - f.x) || f.face;
      f.x = clamp(best.x + side * (best.boss ? 44 : 20), 20, STAGE_W - 20);
      f.z = best.z;
      f.face = -side;
    } else f.x = clamp(f.x + f.face * 90, 20, STAGE_W - 20);
    f.moveDir = f.face;
    f.y = 0;
    this.poof(f.x, this.sy(f) - 18, 12);
  }

  swoosh(f: Fighter, kind: string) {
    const s = f.scale;
    const col = f.def.look.prop === "katana" ? "#e8f6ff" : f.def.look.prop === "fan" ? "#ffd6e6" : "#ffffff";
    const big = !!f.move?.mp;
    this.parts.push({
      x: f.x + f.face * (kind === "rise" ? 8 : 12) * s,
      sy: this.sy(f) - (kind === "kick" ? 18 : 26) * s,
      vx: f.vx * 0.5,
      vy: kind === "rise" ? -1 : 0,
      g: 0,
      life: 9,
      max: 9,
      col,
      size: (big ? 22 : 15) * s,
      kind: kind === "rise" ? "arcUp" : "arc",
      face: f.face,
    });
  }

  nearItem(f: Fighter) {
    let best: Item | null = null;
    let bd = 20;
    for (const it of this.items) {
      if (it.holder || it.y > 2) continue;
      const d = Math.abs(it.x - f.x) + Math.abs(it.z - f.z) * 0.8;
      if (d < bd && Math.abs(it.z - f.z) < 12) {
        bd = d;
        best = it;
      }
    }
    return best;
  }

  pickUp(f: Fighter, it: Item) {
    f.state = "pick";
    f.timer = it.kind === "onigiri" || it.kind === "mochi" ? 26 : 12;
    f.t = 0;
    f.vx = 0;
    if (it.kind === "onigiri" || it.kind === "mochi") {
      it.dead = true;
      const h = Math.min(it.kind === "onigiri" ? 50 : 15, f.maxHp - f.hp);
      f.hp += h;
      f.mp = it.kind === "mochi" ? f.maxMp : Math.min(f.maxMp, f.mp + 20);
      sfx.eat();
      this.text(f.x, this.sy(f) - 54, it.kind === "onigiri" ? `ONIGIRI +${Math.round(h)}` : "MOCHI! KI PIENO", "#7dff9a", 7, 60);
      this.burst(f.x, this.sy(f) - 34, 8, it.kind === "onigiri" ? "#ffffff" : "#ffc2d6", 1.5, "crumb");
      this.burst(f.x, this.sy(f) - 40, 4, "#ff8fb5", 1, "heart");
      return;
    }
    it.holder = f;
    f.hold = it;
    if (it.kind === "bomba") it.fuse = 200;
    sfx.pick();
  }

  // ---------- colpi ----------
  moveHits(f: Fighter) {
    const m = f.move!;
    if (!m.hits) return;
    for (const hb of m.hits) {
      if (f.mf < hb.from || f.mf > hb.to) continue;
      const s = f.scale;
      const a = f.x + f.face * hb.x0 * s;
      const b = f.x + f.face * hb.x1 * s;
      const x0 = Math.min(a, b);
      const x1 = Math.max(a, b);
      for (const t of this.fighters) {
        if (t.team === f.team || !t.alive) continue;
        const last = f.hitLog.get(t);
        if (last !== undefined && (!hb.every || f.mf - last < hb.every)) continue;
        if (x1 < t.x - t.width || x0 > t.x + t.width) continue;
        if (Math.abs(t.z - f.z) > (hb.dz ?? 10) + (t.boss ? 12 : 0)) continue;
        const y0 = f.y + hb.y0 * s;
        const y1 = f.y + hb.y1 * s;
        if (y1 < t.y || y0 > t.y + t.height) continue;
        if (t.state === "fall" && t.y > 2 && !hb.every && !(hb.kby > 6)) continue;
        if (this.hit(f, f.team, t, hb, f.face, (Math.max(x0, t.x - t.width) + Math.min(x1, t.x + t.width)) / 2, (y0 + y1) / 2, f.power)) {
          f.hitLog.set(t, f.mf);
          f.moveHit = true;
        }
      }
    }
  }

  /** Applica un colpo. Torna true se è andato a segno (anche parato o contrattaccato). */
  hit(att: Fighter | null, team: number, t: Fighter, hb: HitBox, dir: number, cx: number, cy: number, power = 1): boolean {
    if (!t.alive || t.invul > 0 || t.state === "lying" || t.state === "getup" || t.state === "dead") return false;
    if (this.mode === "sfida" && this.roundOver > 0) return false;
    const sy = FLOOR + t.z - cy;
    // parata zen: il colpo si ferma e scatta il contrattacco
    const tm = t.move;
    if (t.state === "attack" && tm?.counter && t.mf >= tm.counter[0] && t.mf <= tm.counter[1] && tm.counterMove) {
      t.face = -dir;
      this.startMove(t, tm.counterMove);
      t.invul = 24;
      this.freeze = Math.max(this.freeze, 10);
      this.flashT = 6;
      this.flashCol = "#e8f6ff";
      sfx.counter();
      this.parts.push({ x: t.x, sy: this.sy(t) - 24, vx: 0, vy: 0, g: 0, life: 16, max: 16, col: "#bfe6ff", size: 40, kind: "ring" });
      this.burst(cx, sy, 12, "#bfe6ff", 3, "spark");
      return true;
    }
    const blocked = t.state === "defend" && t.face === -dir && !hb.dizzy;
    let dmg = hb.dmg * power;
    if (blocked) {
      dmg *= 0.12;
      t.hp = Math.max(1, t.hp - dmg);
      t.vx = dir * 1.6;
      t.mp = Math.min(t.maxMp, t.mp + 2);
      sfx.block();
      this.freeze = Math.max(this.freeze, 3);
      this.burst(cx, sy, 6, "#9fd8ff", 2, "spark");
      this.parts.push({ x: cx, sy, vx: 0, vy: 0, g: 0, life: 8, max: 8, col: "#9fd8ff", size: 12, kind: "ring" });
      return true;
    }
    t.hp -= dmg;
    t.flash = 8;
    t.lastHurt = this.frame;
    t.fallMeter += dmg * 3.5 + (hb.heavy ? 22 : 0);
    if (t.maxMp) t.mp = Math.min(t.maxMp, t.mp + 1.5);
    if (att && att.maxMp) att.mp = Math.min(att.maxMp, att.mp + (att.move?.mp ? 1 : 3.5));
    const heavy = !!hb.heavy || dmg >= 11;
    if (t.boss) {
      t.squash = Math.min(1, t.squash + (heavy ? 0.7 : 0.35));
      t.vx += dir * (heavy ? 1.2 : 0.4);
      if (t.hp <= 0) this.bossDie(t);
    } else {
      if (t.hold && (heavy || hb.fall)) this.dropHeld(t);
      const toFall = hb.fall || t.fallMeter >= 75 || t.y > 1 || t.hp <= 0 || t.state === "dizzy";
      if (t.state !== "attack" || !t.move?.invul) {
        t.move = null;
        if (toFall) {
          t.state = "fall";
          t.t = 0;
          t.bounced = false;
          t.vx = dir * Math.max(1.6, hb.kbx);
          t.vy = Math.max(hb.kby, 3.2);
          t.y = Math.max(t.y, 1);
          t.fallMeter = 0;
          t.face = -dir;
        } else if (hb.dizzy) {
          t.state = "dizzy";
          t.timer = 110;
          t.t = 0;
          t.vx = dir * 1;
        } else {
          t.state = "hurt";
          t.timer = hb.stun ?? 16;
          t.t = 0;
          t.hurtBack = t.face === dir;
          t.vx = dir * hb.kbx * 0.7;
        }
      }
    }
    // succo
    this.freeze = Math.max(this.freeze, heavy ? 7 : 4);
    this.shake = Math.max(this.shake, heavy ? 5 : 2);
    sfx.hit(heavy);
    this.parts.push({ x: cx, sy, vx: 0, vy: 0, g: 0, life: 8, max: 8, col: heavy ? "#fff3a0" : "#ffffff", size: heavy ? 15 : 10, kind: "impact", rot: rnd() * 3 });
    this.burst(cx, sy, heavy ? 12 : 7, heavy ? "#fff3a0" : "#ffffff", heavy ? 3.2 : 2.2, "spark");
    if (heavy) this.burst(cx, sy, 4, pick(PETALS), 2, "petal");
    if (heavy && rnd() < 0.7 && !this.texts.some((x) => x.max === 34 && x.life > 18 && Math.abs(x.x - cx) < 50)) this.text(cx, sy - 14, pick(ONOMA), pick(["#ffd23f", "#ff6b8a", "#7fdcff", "#ffffff"]), 10, 34);
    if (att && att.pad >= 0) this.scoreHit(att, dmg);
    else if (att && this.mode === "sfida") this.scoreHit(att, dmg);
    if (t.hp <= 0 && !t.boss) {
      t.hp = 0;
      if (t.pad < 0) sfx.ko();
      if (this.mode === "sagra" && t.team === 1 && !this.queue.length && !this.fighters.some((e) => e.team === 1 && e !== t && e.alive)) {
        this.slow = 48;
        this.flashT = 6;
        this.flashCol = "#ffffff";
      }
      if (this.mode === "sagra" && t.team === 1) this.score += (t.def.score ?? 100) * this.wave;
    }
    return true;
  }

  scoreHit(f: Fighter, dmg: number) {
    f.combo++;
    f.comboT = 75;
    f.bestCombo = Math.max(f.bestCombo, f.combo);
    if (this.mode === "sagra") this.score += Math.round(dmg * 10 * (1 + Math.min(f.combo, 20) * 0.1));
    const w = COMBO_WORDS[f.combo];
    if (w) {
      this.text(f.x, this.sy(f) - 70 * f.scale, w, "#ff8fb5", 9, 46);
      if (f.pad >= 0) sfx.combo(f.combo);
    }
  }

  endCombo(f: Fighter) {
    if (f.combo >= 3 && this.mode === "sagra") this.score += f.combo * f.combo * 10;
    f.combo = 0;
    f.comboT = 0;
  }

  // ---------- proiettili ----------
  spawn(f: Fighter, kind: string) {
    const s = f.scale;
    const dir = f.face;
    const team = f.team;
    const pw = f.power;
    const hb = (dmg: number, kbx: number, kby: number, extra: Partial<HitBox> = {}): HitBox => ({ from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: dmg * pw, kbx, kby, ...extra });
    const P = (k: string, dx: number, y: number, vx: number, vy: number, vz: number, grav: number, h: HitBox, o: Partial<Proj> = {}) =>
      this.projs.push(mkProj(k, f.x + dir * dx * s, f.y + y * s, f.z, vx * dir, vy, vz, team, f, h, { grav, ...o }));
    switch (kind) {
      case "release": {
        const it = f.hold;
        if (!it) return;
        if (it.kind === "shuriken") {
          P("shuriken", 10, 30, 6.8, 0, 0, 0, hb(8, 1.8, 2, { stun: 20 }), { r: 5, life: 70 });
          sfx.shuriken();
          if (--it.ammo > 0) return;
        } else {
          const run = Math.abs(f.vx) > 3;
          const dmg = it.kind === "vaso" ? 20 : 6;
          P("item", 10, 34, run ? 8 : 6.2, 1.6, 0, 0.16, hb(dmg, 3, 4, { fall: it.kind === "vaso", heavy: true, stun: 24 }), { item: it.kind, r: 6, fuse: it.fuse });
        }
        f.hold = null;
        it.holder = null;
        it.dead = true;
        break;
      }
      case "shuriken3":
        for (let i = 0; i < 3; i++) P("shuriken", 12, 26 + i * 3, 7, 0, (i - 1) * 0.25, 0, hb(7, 1.6, 2, { stun: 22 }), { r: 5, life: 70, delay: i * 5, dz: 11 });
        break;
      case "kunaiRain":
        for (let i = 0; i < 6; i++) {
          const p = mkProj("kunai", f.x + dir * (34 + i * 17), 130 + rnd() * 30, clamp(f.z + rint(-10, 10), 0, ZMAX), 0, -6, 0, team, f, hb(9, 1.4, 3, { stun: 26, heavy: true }), { grav: 0.1, delay: i * 3, r: 6, dz: 13, life: 90 });
          this.projs.push(p);
        }
        break;
      case "kunaiFan":
        for (const vz of [-0.9, 0, 0.9]) P("kunai", 10, 28, 6.6, 0, vz, 0, hb(8, 1.8, 2, { stun: 20 }), { r: 5, life: 70 });
        break;
      case "smokeBomb":
        P("smoke", 28, 0, 0, 0, 0, 0, hb(5, 1, 0, { dizzy: true }), { r: 54, area: true, pierce: true, life: 50, dz: 26 });
        this.poof(f.x + dir * 28 * s, this.sy(f) - 14, 22);
        break;
      case "windBlade":
        P("windBlade", 14, 22, 5.4, 0, 0, 0, hb(12, 3, 4, { stun: 28, heavy: true }), { r: 13, pierce: true, life: 70, dz: 16 });
        break;
      case "quake":
        P("quake", 0, 0, 0, 0, 0, 0, hb(16, 3.2, 6, { fall: true, heavy: true }), { r: 76, area: true, pierce: true, life: 26, dz: 30 });
        this.shake = 10;
        this.burst(f.x, this.sy(f), 16, "#a08a6a", 3, "chunk");
        this.dust(f.x, this.sy(f), 14);
        break;
      case "petals":
        P("petals", 14, 24, 3.6, 0, 0, 0, hb(9, 2.4, 3, { stun: 26, heavy: true }), { r: 15, pierce: true, life: 85, dz: 16 });
        break;
      case "bloom":
        P("bloom", 0, 0, 0, 0, 0, 0, hb(6, 3, 4, { fall: true }), { r: 46, area: true, pierce: true, life: 30, dz: 24 });
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          this.parts.push({ x: f.x, sy: this.sy(f) - 24, vx: Math.cos(a) * 2.6, vy: Math.sin(a) * 1.4 - 0.6, g: 0.02, life: 50, max: 50, col: pick(PETALS), size: 3, kind: "petal", rot: a, vr: 0.2 });
        }
        break;
      case "onibi":
        P("onibi", 12, 24, 3.4, 0, 0, 0, hb(14, 2.6, 4.5, { stun: 30, heavy: true }), { r: 8, life: 120 });
        break;
      case "slam":
        P("slam", 10, 0, 0, 0, 0, 0, hb(18, 3.4, 5.5, { fall: true, heavy: true }), { r: 58, area: true, pierce: true, life: 20, dz: 28 });
        this.shake = 10;
        this.dust(f.x + dir * 10, this.sy(f), 16);
        this.burst(f.x, this.sy(f), 10, "#a08a6a", 2.6, "chunk");
        break;
      case "thunder": {
        const tg = this.fighters
          .filter((t) => t.team !== team && t.alive && Math.abs(t.x - f.x) < 230 && Math.abs(t.z - f.z) < 60)
          .sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))
          .slice(0, 3);
        const spots = tg.map((t) => [t.x, t.z]);
        while (spots.length < 3) spots.push([f.x + dir * (50 + spots.length * 45), clamp(f.z + rint(-20, 20), 0, ZMAX)]);
        spots.forEach(([x, z], i) => this.projs.push(mkProj("bolt", x, 0, z, 0, 0, 0, team, f, hb(16, 1.4, 6, { fall: true, heavy: true }), { delay: 6 + i * 9, life: 18, r: 22, dz: 18, area: true, pierce: true })));
        this.text(f.x, this.sy(f) - 50 * f.scale, "DON DON!", "#ffd23f", 8, 34);
        break;
      }
      case "stoneBurst":
        P("stoneBurst", 0, 0, 0, 0, 0, 0, hb(15, 3.4, 5.5, { fall: true, heavy: true }), { r: 52, area: true, pierce: true, life: 20, dz: 26 });
        this.shake = 9;
        sfx.slam();
        this.burst(f.x, this.sy(f) - 18, 18, "#9a96a8", 3.4, "chunk");
        this.poof(f.x, this.sy(f) - 16, 10);
        this.burst(f.x, this.sy(f) - 30, 6, "#5cb85c", 2, "leaf");
        break;
      case "feather":
        P("feather", 10, 30, 4.6, 0, 0, 0, hb(7, 1.8, 2.5, { stun: 18 }), { r: 5 });
        break;
    }
  }

  updateProjs() {
    for (const p of this.projs) {
      if (p.delay && p.delay > 0) {
        p.delay--;
        if (p.delay === 0) {
          if (p.kind === "shuriken" || p.kind === "kunai") sfx.whoosh(1.6);
          if (p.kind === "bolt") {
            sfx.thunder();
            this.flashT = 3;
            this.flashCol = "#fff7c0";
            this.shake = Math.max(this.shake, 6);
          }
        }
        continue;
      }
      p.age++;
      p.vy -= p.grav;
      if (p.kind === "onibi" || p.kind === "bossfire") p.vy = Math.cos(p.age * 0.18) * 1.1;
      if (p.kind === "feather") p.vy = Math.cos(p.age * 0.25) * 0.6;
      p.x += p.vx;
      p.y += p.vy;
      p.z = clamp(p.z + p.vz, 0, ZMAX);
      if (--p.life <= 0) p.dead = true;
      // scie
      const sy = FLOOR + p.z - p.y;
      if ((p.kind === "onibi" || p.kind === "bossfire") && p.age % 2 === 0) this.burst(p.x - Math.sign(p.vx) * 4, sy, 1, p.kind === "onibi" ? "#8fd8ff" : "#ffb13c", 0.4, "ember");
      if (p.kind === "petals" && p.age % 2 === 0) this.burst(p.x, sy - 6 + (rnd() - 0.5) * 20, 1, pick(PETALS), 0.8, "petal");
      if (p.kind === "windBlade" && p.age % 3 === 0) this.burst(p.x, sy, 1, "#e8f6ff", 0.5, "wind");
      if (p.kind === "smoke" && p.age % 5 === 0 && p.age < 40) this.poof(p.x + (rnd() - 0.5) * p.r, sy - rnd() * 20, 1);
      if (p.kind === "bolt" && p.age === 1) {
        this.burst(p.x, FLOOR + p.z, 10, "#fff7c0", 3, "spark");
        this.dust(p.x, FLOOR + p.z, 6);
      }
      // contatto
      for (const t of this.fighters) {
        if (t.team === p.team || !t.alive || p.hitLog.has(t) || p.dead) continue;
        const dx = Math.abs(t.x - p.x);
        const dz = Math.abs(t.z - p.z);
        if (dx > p.r + t.width || dz > p.dz + (t.boss ? 12 : 0)) continue;
        if (!p.area && (p.y + p.r < t.y || p.y - p.r > t.y + t.height)) continue;
        if (t.state === "fall" && !p.area && t.y > 3) continue;
        const dir = p.vx !== 0 ? Math.sign(p.vx) : Math.sign(t.x - p.x) || 1;
        if (p.kind === "item" && p.item === "bomba") {
          this.explode(p, 40);
          p.dead = true;
          break;
        }
        if (this.hit(p.owner, p.team, t, p.hb, dir, p.x, p.area ? t.y + 20 : p.y)) {
          p.hitLog.add(t);
          if (!p.pierce) {
            p.dead = true;
            this.projBreak(p);
          }
        }
      }
      if (p.area && p.kind !== "smoke") p.hitLog = new Set(this.fighters);
      if (p.kind === "smoke" && p.age > 3) p.hitLog = new Set(this.fighters);
      if (!p.dead && p.grav > 0 && p.y <= 0) {
        p.dead = true;
        if (p.kind === "item" && p.item === "bomba") this.explode(p, 40);
        else this.projBreak(p);
      }
      if (p.kind === "item" && p.item === "bomba" && !p.dead && (p.fuse ?? 1) > 0 && --p.fuse! <= 0) {
        this.explode(p, 40);
        p.dead = true;
      }
      if (p.x < this.camX - 120 || p.x > this.camX + W + 120) p.dead = true;
    }
    this.projs = this.projs.filter((p) => !p.dead);
  }

  projBreak(p: Proj) {
    const sy = FLOOR + p.z - p.y;
    if (p.kind === "shuriken" || p.kind === "kunai") {
      sfx.tink();
      this.burst(p.x, sy, 6, "#dfe6f2", 2, "spark");
    } else if (p.kind === "feather") this.burst(p.x, sy, 5, "#30324a", 1.4, "leaf");
    else if (p.kind === "onibi" || p.kind === "bossfire") {
      this.burst(p.x, sy, 10, p.kind === "onibi" ? "#8fd8ff" : "#ffb13c", 2.2, "ember");
      this.poof(p.x, sy, 3);
    } else if (p.kind === "item" && p.item === "vaso") {
      sfx.glass();
      this.burst(p.x, sy, 14, pick(["#3f6fb0", "#f2ead8", "#3f6fb0"]), 2.6, "chunk");
    } else if (p.kind === "item") this.burst(p.x, sy, 6, "#c9955a", 2, "chunk");
  }

  explode(p: Proj, r: number) {
    const sy = FLOOR + p.z - Math.max(p.y, 4);
    sfx.boom();
    this.shake = Math.max(this.shake, 8);
    this.flashT = Math.max(this.flashT, 3);
    this.flashCol = "#fff3a0";
    this.burst(p.x, sy, 22, "#ffb13c", 3.4, "spark");
    this.poof(p.x, sy, 10);
    this.parts.push({ x: p.x, sy, vx: 0, vy: 0, g: 0, life: 14, max: 14, col: "#ffd23f", size: 44, kind: "ring" });
    const hb: HitBox = { ...p.hb, dmg: Math.max(p.hb.dmg, 18), fall: true, heavy: true, kbx: 3.4, kby: 5.5 };
    for (const t of this.fighters) {
      if (!t.alive) continue;
      if (t.team === p.team) continue;
      if (Math.abs(t.x - p.x) > r + t.width || Math.abs(t.z - p.z) > p.dz + 14) continue;
      this.hit(p.owner, p.team, t, hb, Math.sign(t.x - p.x) || 1, t.x, t.y + 20);
    }
  }

  firework(x: number, sy: number) {
    const col = pick(["#ff6b8a", "#ffd23f", "#7fdcff", "#7dff9a", "#ffb3cc"]);
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      const v = 2 + rnd() * 2.2;
      this.parts.push({ x, sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.04, life: 40 + rint(0, 20), max: 60, col: rnd() < 0.2 ? "#ffffff" : col, size: 3, kind: "spark2" });
    }
    sfx.boom();
  }

  updateItems() {
    for (const it of this.items) {
      if (it.holder) {
        const h = it.holder;
        it.x = h.x;
        it.z = h.z;
        it.y = h.y + 50 * h.scale;
        if (!h.alive || h.state === "fall" || h.state === "lying") this.dropHeld(h);
        if (it.kind === "bomba") {
          if (it.fuse % 6 === 0) this.burst(it.x + 3, FLOOR + it.z - it.y - 8, 1, "#ffd23f", 0.8, "ember");
          if (it.fuse % 20 === 0) sfx.fuse();
          if (--it.fuse <= 0) {
            it.dead = true;
            if (h.hold === it) h.hold = null;
            this.text(h.x, this.sy(h) - 64, "TROPPO TARDI!", "#ff6b6b", 7, 50);
            this.explode(mkProj("item", it.x, it.y - 20, it.z, 0, 0, 0, -1, null, { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 22, kbx: 3, kby: 5, fall: true, heavy: true }, { item: "bomba" }), 40);
          }
        }
        continue;
      }
      if (it.y > 0 || it.vy > 0) {
        it.vy -= GRAV;
        it.y += it.vy;
        it.x += it.vx;
        if (it.y <= 0) {
          it.y = 0;
          if (it.vy < -3) {
            it.vy = -it.vy * 0.3;
            sfx.land();
          } else it.vy = 0;
          it.vx *= 0.5;
        }
      }
      if (it.kind === "bomba" && it.fuse > 0) {
        if (--it.fuse <= 0) {
          it.dead = true;
          this.explode(mkProj("item", it.x, 4, it.z, 0, 0, 0, -1, null, { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 22, kbx: 3, kby: 5, fall: true, heavy: true }, { item: "bomba" }), 40);
        }
      }
      if (--it.life <= 0) it.dead = true;
    }
    this.items = this.items.filter((i) => !i.dead);
  }

  dropHeld(f: Fighter) {
    const it = f.hold;
    if (!it) return;
    f.hold = null;
    it.holder = null;
    it.vy = 3;
    it.vx = -f.face * 1.5;
  }

  onDeath(f: Fighter) {
    if (f.team === 1 && rnd() < 0.16) {
      const k: ItemKind = rnd() < 0.5 ? pick<ItemKind>(["onigiri", "onigiri", "mochi"]) : pick<ItemKind>(["shuriken", "bomba", "vaso"]);
      this.items.push({ kind: k, x: f.x, y: 10, z: f.z, vx: 0, vy: 3, vz: 0, holder: null, fuse: 0, life: 60 * 20, ammo: 3 });
    }
    if (f.hold) this.dropHeld(f);
  }

  // ---------- particelle ----------
  burst(x: number, sy: number, n: number, col: string, sp: number, kind: string) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const v = sp * (0.4 + rnd() * 0.8);
      const falls = kind === "chunk" || kind === "crumb" || kind === "petal" || kind === "leaf";
      const life = kind === "spark" ? 10 + rint(0, 6) : kind === "heart" ? 40 : kind === "petal" || kind === "leaf" ? 50 + rint(0, 20) : 22 + rint(0, 18);
      this.parts.push({
        x,
        sy,
        vx: Math.cos(a) * v,
        vy: kind === "heart" ? -0.8 : kind === "ember" ? -0.3 - rnd() * 0.3 : Math.sin(a) * v - (falls ? 1.5 : 0),
        g: kind === "chunk" || kind === "crumb" ? 0.18 : kind === "petal" || kind === "leaf" ? 0.05 : kind === "dust" ? -0.02 : 0,
        life,
        max: life,
        col,
        size: kind === "chunk" ? 2.2 : kind === "dust" ? 3.4 : kind === "star" ? 2.4 : kind === "petal" || kind === "leaf" ? 2.6 : 1.4,
        kind,
        rot: rnd() * 6,
        vr: (rnd() - 0.5) * 0.4,
      });
    }
    if (this.parts.length > 800) this.parts.splice(0, this.parts.length - 800);
  }
  dust(x: number, sy: number, n: number) {
    this.burst(x, sy - 1, n, "#efe4d2", 1, "dust");
  }
  poof(x: number, sy: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const v = 0.4 + rnd() * 1.4;
      this.parts.push({ x: x + Math.cos(a) * 4, sy: sy + Math.sin(a) * 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 0.2, g: -0.01, life: 30 + rint(0, 14), max: 44, col: rnd() < 0.5 ? "#e8e2f0" : "#c9c2d8", size: 5 + rnd() * 4, kind: "smoke" });
    }
  }
  text(x: number, sy: number, text: string, col: string, size: number, life: number) {
    this.texts.push({ x, sy: this.freeRow(x, sy), text, col, life, max: life, size, vy: -0.5 });
  }
  // impila le scritte vicine invece di sovrapporle
  freeRow(x: number, sy: number, vy = -0.5) {
    const end = (y: number, v: number) => y + v * 20;
    for (let k = 0; k < 8; k++) {
      const clash = this.texts.some((t) => {
        if (t.life <= 12 || Math.abs(t.x - x) >= 100) return false;
        const d = end(t.sy, t.vy) - end(sy, vy);
        return Math.abs(d) < 12;
      });
      if (!clash) break;
      sy -= 12;
    }
    return sy;
  }
  updateParts() {
    for (const p of this.parts) {
      p.x += p.vx;
      p.sy += p.vy;
      p.vy += p.g;
      if (p.vr) p.rot = (p.rot ?? 0) + p.vr;
      if (p.kind === "spark" || p.kind === "dust" || p.kind === "smoke" || p.kind === "wind") {
        p.vx *= 0.88;
        p.vy *= 0.88;
      }
      if (p.kind === "petal" || p.kind === "leaf") {
        p.vx *= 0.96;
        p.vy = Math.min(p.vy, 0.9);
        p.x += Math.sin((p.life + p.size * 10) * 0.12) * 0.3;
      }
      p.life--;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const t of this.texts) {
      t.sy += t.vy;
      t.vy *= 0.95;
      t.life--;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
  }

  // ---------- IA ----------
  assignEngagement() {
    const heroes = this.fighters.filter((f) => f.team === 0 && f.alive);
    const foes = this.fighters.filter((f) => f.team === 1 && f.alive && !f.boss);
    for (const e of foes) e.engaged = false;
    const maxEng = Math.min(2 + Math.floor(this.wave / 4), 4);
    for (const h of heroes) {
      const near = foes.filter((e) => !e.engaged).sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x));
      near.slice(0, maxEng).forEach((e) => (e.engaged = true));
    }
  }

  target(f: Fighter) {
    let best: Fighter | null = null;
    let bd = 1e9;
    for (const t of this.fighters) {
      if (t.team === f.team || !t.alive) continue;
      const d = Math.abs(t.x - f.x) + Math.abs(t.z - f.z) * 2;
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }

  aiCtrl(f: Fighter): Ctrl {
    const c = blankCtrl();
    if (f.boss || !f.alive) return c;
    const t = this.target(f);
    if (!t || this.over || (this.mode === "sfida" && this.roundOver > 0)) return c;
    const ai = f.ai;
    if (ai.cd > 0) ai.cd--;
    const dx = t.x - f.x;
    const dz = t.z - f.z;
    const adx = Math.abs(dx);
    const style = f.def.ai ?? "hero";
    const hero = this.mode === "sfida" || f.pad >= 0;
    const difficulty = hero ? 1 : Math.min(1, 0.45 + this.wave * 0.06);
    if (f.state === "attack") {
      if (ai.chain > 0 && f.mf >= (f.move?.act ?? 0)) {
        c.aP = true;
        ai.chain--;
      }
      return c;
    }
    if (ai.hold > 0) {
      ai.hold--;
      c.d = true;
      return c;
    }
    if (!["idle", "walk", "run", "defend", "jump"].includes(f.state)) return c;
    if (t.state === "attack" && adx < 46 && Math.abs(dz) < 14 && f.state !== "jump" && rnd() < (hero ? 0.035 : 0.025) * difficulty) {
      f.face = Math.sign(dx) || 1;
      ai.hold = 18;
      c.d = true;
      return c;
    }
    if (f.state === "jump") {
      if (adx < 30 && Math.abs(dz) < 12 && f.vy < 1) c.aP = true;
      return c;
    }
    // speciali (eroi guidati dalla CPU)
    if (hero && ai.cd <= 0 && rnd() < 0.05) {
      const sp = f.def.specials.filter((s) => f.mp >= (f.def.moves[s.move].mp ?? 0));
      if (sp.length) {
        const aligned = Math.abs(dz) < 10;
        const by = (tag: string) => sp.filter((s) => s.ai === tag);
        let choice: (typeof sp)[number] | null = null;
        if (f.hp < f.maxHp * 0.45 && by("heal").length && adx > 80) choice = by("heal")[0];
        else if (t.state === "attack" && adx < 60 && by("counter").length && rnd() < 0.5) choice = by("counter")[0];
        else if (aligned && adx > 70 && adx < 260 && by("ranged").length) choice = pick(by("ranged"));
        else if (aligned && adx > 40 && adx < 150 && by("dash").length) choice = pick(by("dash"));
        else if (adx > 60 && adx < 200 && by("far").length && rnd() < 0.4) choice = pick(by("far"));
        else if (adx < 50 && Math.abs(dz) < 16 && by("close").length) choice = pick(by("close"));
        if (choice) {
          f.face = Math.sign(dx) || 1;
          f.mp -= f.def.moves[choice.move].mp ?? 0;
          f.specShow = { seq: choice.seq, dirX: f.face, t: 60 };
          this.startMove(f, choice.move);
          ai.cd = 50;
          return c;
        }
      }
    }
    // oggetti a portata
    if (hero || style === "brawler") {
      if (f.hold && Math.abs(dz) < 10 && adx > 40 && adx < 200 && ai.cd <= 0) {
        f.face = Math.sign(dx) || 1;
        c.aP = true;
        ai.cd = 30;
        return c;
      }
      const it = this.nearItem(f);
      if (it && !f.hold && it.kind !== "bomba" && ai.cd <= 0 && rnd() < 0.3) {
        c.aP = true;
        return c;
      }
    }
    if (--ai.think <= 0) {
      ai.think = rint(8, 22);
      if (style === "thrower") {
        const want = 120 + f.slot * 50;
        ai.tx = clamp(t.x - Math.sign(dx || 1) * want, 24, STAGE_W - 24);
        ai.tz = t.z;
      } else if (f.engaged || hero) {
        ai.tx = t.x - Math.sign(dx || 1) * (16 + 6 * f.scale);
        ai.tz = t.z + (f.slot - 0.5) * 6;
      } else {
        const side = f.slot < 0.5 ? -1 : 1;
        ai.tx = clamp(t.x + side * (70 + f.slot * 60), 24, STAGE_W - 24);
        ai.tz = clamp(t.z + (f.slot - 0.5) * 60, 0, ZMAX);
      }
    }
    const inRange = adx < 24 + 6 * f.scale && Math.abs(dz) < 8;
    if (style === "thrower" && ai.cd <= 0 && Math.abs(dz) < 10 && adx > 60 && adx < 260) {
      f.face = Math.sign(dx) || 1;
      this.startMove(f, "feather");
      ai.cd = rint(70, 120) / difficulty;
      return c;
    }
    if (style === "charger" && ai.cd <= 0 && Math.abs(dz) < 6 && adx > 60 && adx < 200) {
      f.face = Math.sign(dx) || 1;
      this.startMove(f, "ram");
      ai.cd = rint(90, 150);
      return c;
    }
    if ((f.engaged || hero || style === "thrower") && inRange && ai.cd <= 0) {
      f.face = Math.sign(dx) || 1;
      c.aP = true;
      ai.chain = rnd() < 0.25 * difficulty + (hero ? 0.4 : 0) ? 2 : rnd() < 0.5 ? 1 : 0;
      ai.cd = (hero ? rint(20, 45) : rint(55, 110)) / difficulty;
      return c;
    }
    if (style === "fast" && f.engaged && adx < 70 && adx > 30 && Math.abs(dz) < 10 && ai.cd <= 0 && rnd() < 0.04) {
      f.face = Math.sign(dx) || 1;
      c.jP = true;
      c.x = Math.sign(dx);
      ai.cd = 60;
      return c;
    }
    const mx = ai.tx - f.x;
    const mz = ai.tz - f.z;
    c.x = Math.abs(mx) > 4 ? Math.sign(mx) : 0;
    c.z = Math.abs(mz) > 3 ? Math.sign(mz) : 0;
    c.run = hero && Math.abs(mx) > 140;
    if (!c.x && adx > 2) f.face = Math.sign(dx);
    if ((f.t + Math.floor(f.slot * 100)) % 140 < 18 && !hero) {
      c.x = 0;
      c.z = 0;
    }
    return c;
  }

  // ---------- il Darumone ----------
  updateBoss(f: Fighter) {
    f.t++;
    if (f.flash > 0) f.flash--;
    if (f.hpTrail > f.hp) f.hpTrail = Math.max(f.hp, f.hpTrail - 1.2);
    f.squash *= 0.9;
    if (f.state === "dead") {
      // cade, rotola via e va in pezzi
      f.deadT++;
      f.spinA += (f.face * -Math.PI * 0.5 - f.spinA) * 0.08;
      f.x -= f.face * 0.6;
      if (f.deadT % 4 === 0) this.dust(f.x, this.sy(f), 1);
      if (f.deadT === 90) {
        f.remove = true;
        sfx.shatter();
        this.shake = 12;
        this.firework(f.x, this.sy(f) - 50);
        this.burst(f.x, this.sy(f) - 30, 30, "#d83a34", 3.6, "chunk");
        this.burst(f.x, this.sy(f) - 30, 12, "#f4c542", 3, "chunk");
        this.burst(f.x, this.sy(f) - 40, 16, pick(PETALS), 2.4, "petal");
        for (let i = 0; i < 2; i++) this.items.push({ kind: i ? "onigiri" : pick<ItemKind>(["mochi", "bomba"]), x: clamp(f.x + (i ? 20 : -20), this.camX + 40, this.camX + W - 40), y: 30, z: rint(20, 90), vx: 0, vy: 3, vz: 0, holder: null, fuse: 0, life: 60 * 20, ammo: 3 });
      }
      return;
    }
    const t = this.target(f);
    const rage = f.hp < f.maxHp * 0.5;
    const speedK = 1 + (1 - f.hp / f.maxHp) * 0.8;
    if (!t) return;
    const dx = t.x - f.x;
    const dz = t.z - f.z;
    if (f.x < this.camX + 40 || f.x > this.camX + W - 40) {
      f.x += Math.sign(this.camX + W / 2 - f.x) * 1.2;
      f.face = Math.sign(dx) || 1;
      f.y = Math.abs(Math.sin(f.t * 0.12)) * 5;
      return;
    }
    f.spinA *= 0.85;
    switch (f.bossAct) {
      case "walk": {
        f.face = Math.sign(dx) || 1;
        const sp = f.def.speed * speedK;
        if (Math.abs(dx) > 40) f.x += Math.sign(dx) * sp;
        if (Math.abs(dz) > 4) f.z += Math.sign(dz) * sp * 0.6;
        f.y = Math.abs(Math.sin(f.t * 0.12)) * 5;
        if (f.y < 0.4 && f.t % 26 === 0) sfx.bounce();
        if (--f.bossCd <= 0) {
          const r = rnd();
          const close = Math.abs(dx) < 80 && Math.abs(dz) < 16;
          const minions = this.fighters.filter((e) => e.team === 1 && !e.boss && e.alive).length;
          if (f.hp < f.maxHp * 0.6 && minions < 2 && r < 0.18) f.bossAct = "summon";
          else if (close && r < 0.6) f.bossAct = "belly";
          else if (Math.abs(dz) < 14 && r < 0.55) f.bossAct = "blast";
          else f.bossAct = "jump";
          f.timer = 0;
          f.hitLog.clear();
        }
        break;
      }
      case "belly": {
        // si carica e rotola addosso
        f.timer++;
        f.y = 0;
        if (f.timer < 26) {
          f.squash = Math.min(1, f.timer / 22);
          f.x -= f.face * 0.3;
        } else if (f.timer < 56) {
          f.squash = -0.2;
          f.x += f.face * 5 * speedK;
          f.spinA = (f.spinA + f.face * 0.35) % (Math.PI * 2);
          if (f.timer === 26) sfx.roll();
          if (f.timer % 3 === 0) this.dust(f.x - f.face * 20, this.sy(f), 1);
          this.bossHit(f, { from: 0, to: 0, x0: -16, x1: 30, y0: 0, y1: 60, dmg: 16, kbx: 4.5, kby: 5, fall: true, heavy: true });
        } else if (f.timer > 80) this.bossRest(f, 70);
        break;
      }
      case "jump": {
        f.timer++;
        if (f.timer === 1) {
          f.ai.tx = t.x;
          f.ai.tz = t.z;
          sfx.bounce();
        }
        if (f.timer < 20) f.squash = f.timer / 20;
        else if (f.timer < 70) {
          const k = (f.timer - 20) / 50;
          f.y = Math.sin(k * Math.PI) * 120;
          f.x += (f.ai.tx - f.x) * 0.06;
          f.z += (f.ai.tz - f.z) * 0.06;
          f.squash = -0.4;
        } else if (f.timer === 70) {
          f.y = 0;
          f.squash = 1;
          sfx.slam();
          this.shake = 12;
          this.dust(f.x, this.sy(f), 20);
          this.burst(f.x, this.sy(f), 12, "#a08a6a", 3, "chunk");
          for (const h of this.fighters) {
            if (h.team === f.team || !h.alive || h.y > 6) continue;
            if (Math.abs(h.x - f.x) < 80 && Math.abs(h.z - f.z) < 34) this.hit(f, 1, h, { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 18, kbx: 3.5, kby: 5.5, fall: true, heavy: true }, Math.sign(h.x - f.x) || 1, h.x, 10, 1);
          }
          this.parts.push({ x: f.x, sy: this.sy(f), vx: 0, vy: 0, g: 0, life: 18, max: 18, col: "#efe4d2", size: 80, kind: "groundRing" });
        } else if (f.timer > 100) this.bossRest(f, 60);
        break;
      }
      case "blast": {
        f.timer++;
        f.face = Math.sign(dx) || 1;
        if (f.timer < 40) f.squash = -Math.min(0.4, f.timer / 70);
        const shots = rage ? [40, 52, 64] : [40];
        if (shots.includes(f.timer)) {
          sfx.fire();
          const vz = rage ? (f.timer - 52) / 40 : 0;
          this.projs.push(mkProj("bossfire", f.x + f.face * 34, 40, f.z, f.face * 3.4, 0, vz, 1, f, { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 10, kbx: 4, kby: 4, fall: true, heavy: true }, { r: 10, life: 120, dz: 14 }));
        }
        if (f.timer > 90) this.bossRest(f, 60);
        break;
      }
      case "summon": {
        f.timer++;
        f.squash = Math.sin(f.timer * 0.4) * 0.4;
        if (f.timer === 30) {
          this.text(f.x, this.sy(f) - 120, "SCAGNOZZI! A ME!", "#ffd23f", 8, 60);
          this.spawnEnemy("kappetto");
          this.spawnEnemy("kappetto");
        }
        if (f.timer > 60) this.bossRest(f, 50);
        break;
      }
    }
    f.x = clamp(f.x, 30, STAGE_W - 30);
    f.z = clamp(f.z, 6, ZMAX - 6);
  }

  bossRest(f: Fighter, cd: number) {
    f.bossAct = "walk";
    f.bossCd = Math.round(cd / (1 + (1 - f.hp / f.maxHp) * 0.6)) + rint(0, 30);
    f.y = 0;
  }

  bossHit(f: Fighter, hb: HitBox) {
    const s = f.scale;
    const a = f.x + f.face * hb.x0 * s;
    const b = f.x + f.face * hb.x1 * s;
    for (const t of this.fighters) {
      if (t.team === f.team || !t.alive || f.hitLog.has(t)) continue;
      if (t.x + t.width < Math.min(a, b) || t.x - t.width > Math.max(a, b)) continue;
      if (Math.abs(t.z - f.z) > 22) continue;
      if (this.hit(f, 1, t, hb, f.face, t.x, 30)) f.hitLog.set(t, 0);
    }
  }

  bossDie(f: Fighter) {
    f.hp = 0;
    f.state = "dead";
    f.deadT = 0;
    f.y = 0;
    this.slow = 50;
    sfx.deflate();
    const pts = (f.def.score ?? 2000) * Math.max(1, this.wave / 5);
    this.score += pts;
    this.setBanner("DARUMONE A PEZZI!", `+${pts} punti`, 140, "#ffd23f");
    this.bossRef = null;
    this.onEvent("bossdown");
  }
}

export function mkProj(kind: string, x: number, y: number, z: number, vx: number, vy: number, vz: number, team: number, owner: Fighter | null, hb: HitBox, o: Partial<Proj> = {}): Proj {
  const p: Proj = { kind, x, y, z, vx, vy, vz, grav: 0, team, owner, life: 120, max: 0, age: 0, r: 5, dz: 10, hb, pierce: false, hitLog: new Set(), ...o };
  p.max = p.life;
  return p;
}

export function poseOf(f: Fighter): Pose {
  const t = f.t;
  const P = POSES;
  const wave = (k: number) => (Math.sin(t * k) + 1) / 2;
  let p: Pose;
  switch (f.state) {
    case "idle":
      p = lerpPose(P.idle, P.idle2, wave(0.1));
      break;
    case "walk":
      p = lerpPose(P.walk1, P.walk2, wave(0.22));
      p.lift = Math.abs(Math.sin(t * 0.22)) * 1.4;
      break;
    case "run":
      p = lerpPose(P.run1, P.run2, wave(0.36));
      p.lift = Math.abs(Math.sin(t * 0.36)) * 2;
      break;
    case "jump":
      p = f.vy > 1 ? lerpPose(P.idle, P.jump, Math.min(1, t / 5)) : P.jump;
      break;
    case "defend":
      p = P.defend;
      break;
    case "hurt":
      p = f.hurtBack ? P.hurt2 : P.hurt;
      break;
    case "fall":
      p = { ...P.fallAir, rot: f.vy > 0 ? -30 - (1 - f.vy / 6) * 30 : -60 - Math.min(16, -f.vy * 6) };
      break;
    case "lying":
      p = f.hp <= 0 ? P.ko : P.lying;
      break;
    case "dead":
      p = P.ko;
      break;
    case "getup":
      p = lerpPose(P.getup, P.idle, 1 - f.timer / 18);
      break;
    case "dizzy":
      p = { ...P.dizzy, lean: Math.sin(t * 0.15) * 14, rot: Math.sin(t * 0.15) * 6 };
      break;
    case "pick":
      p = f.timer > 12 && f.t > 8 ? lerpPose(P.eat, { ...P.eat, aF: [120, 90] }, wave(0.5)) : P.pick;
      break;
    case "win":
      p = lerpPose(P.win, { ...P.win, aF: [140, 40], aB: [130, 40] }, wave(0.2));
      p.lift = Math.abs(Math.sin(t * 0.2)) * 5;
      break;
    case "attack": {
      const m = f.move!;
      const k = f.mf;
      const a = m.act;
      const base = P.idle;
      if (k <= a * 0.55) p = lerpPose(base, m.p0, Math.min(1, k / Math.max(1, a * 0.55)));
      else if (k <= a) p = lerpPose(m.p0, m.p1, (k - a * 0.55) / Math.max(1, a * 0.45));
      else if (k > m.dur - 6 && !m.air) p = lerpPose(m.p1, base, (k - (m.dur - 6)) / 6);
      else p = { ...m.p1 };
      if (m.flip) {
        const span = Math.max(1, m.dur - a - 10);
        p.rot += m.flip * 360 * clamp((k - a) / span, 0, 1);
      }
      if (m.statue && k > a) p = { ...m.p1, sq: Math.sin(k * 0.5) * 0.02 };
      break;
    }
    default:
      p = { ...P.idle };
  }
  if (f.hold && ["idle", "walk", "run", "jump", "defend"].includes(f.state)) p = { ...p, aF: P.hold.aF, aB: P.hold.aB };
  if (f.landT > 0) p = { ...p, sq: (p.sq ?? 0) + (f.landT / 8) * 0.16 };
  return p ?? POSE_IDLE;
}
