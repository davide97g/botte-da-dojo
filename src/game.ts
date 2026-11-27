// Il mondo: combattenti, proiettili, oggetti, particelle, ondate, boss, tombola.
// Tutto gira a passo fisso di 1/60 s; l'"hit-stop" congela il mondo per qualche frame a ogni colpo.
import { sfx } from "./audio";
import { FLOOR, GRAV, H, STAGE_W, W, ZMAX, clamp, lerp, pick, rint, rnd } from "./config";
import { type Ctrl, blankCtrl } from "./input";
import { POSE_IDLE, type Pose, lerpPose } from "./puppet";
import { BOSS, ENEMIES, type FighterDef, type HitBox, type Move, POSES, SMORFIA } from "./roster";

export type St = "idle" | "walk" | "run" | "jump" | "attack" | "defend" | "hurt" | "fall" | "lying" | "getup" | "dizzy" | "frozen" | "pick" | "dead" | "win";

export type Card = { nums: number[]; marked: boolean[]; rows: boolean[]; ready: boolean };

export type ItemKind = "panettone" | "torrone" | "petardo" | "pallina";
export type Item = { kind: ItemKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; holder: Fighter | null; fuse: number; life: number; dead?: boolean };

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
  age: number;
  r: number;
  dz: number;
  hb: HitBox;
  pierce: boolean;
  hitLog: Set<Fighter>;
  item?: ItemKind;
  delay?: number;
  dead?: boolean;
  area?: boolean; // colpisce tutto nel raggio una volta sola, poi sparisce
};

export type Part = { x: number; sy: number; vx: number; vy: number; g: number; life: number; max: number; col: string; size: number; kind?: string };
export type FText = { x: number; sy: number; text: string; col: string; life: number; max: number; size: number; vy: number; sub?: string };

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
  hold: Item | null = null;
  combo = 0;
  comboT = 0;
  bestCombo = 0;
  card: Card | null = null;
  lastHurt = -999;
  hurtBack = false;
  frozenPose: Pose = POSE_IDLE;
  scale: number;
  power: number;
  boss = false;
  puff = 1;
  squash = 0;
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
    this.maxMp = this.mp = def.mp;
    this.scale = def.scale * 1.2; // tutti un po' più grandi della misura base dello scheletro
    this.power = def.power;
    this.name = def.name;
    this.boss = def.ai === "boss";
  }
  get alive() {
    return this.hp > 0 && this.state !== "dead";
  }
  get airborne() {
    return this.y > 0.01;
  }
  get width() {
    return this.boss ? 22 * this.scale * this.puff : 7 * this.scale;
  }
  get height() {
    if (this.boss) return 62 * this.scale * this.puff;
    return this.state === "lying" || this.state === "fall" ? 14 : 40 * this.scale;
  }
}

const ONOMA = ["SBAM!", "PAF!", "TUNF!", "SDENG!", "CIAF!", "BONK!", "STOC!"];
const COMBO_WORDS: Record<number, string> = { 2: "AMBO", 3: "TERNO", 4: "QUATERNA", 5: "CINQUINA" };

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
  banner: { text: string; sub: string; t: number; col: string } | null = null;
  over = false;
  overT = 0;
  bossRef: Fighter | null = null;
  // sfida
  round = 1;
  wins = [0, 0];
  roundT = 0;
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
    public coop: boolean, // sagra a due / sfida contro P2
  ) {
    this.heroDefs = heroes;
    if (mode === "sagra") {
      heroes.forEach((d, i) => {
        const f = new Fighter(d, 0, i, 200 + i * 40, 50 + i * 30);
        f.card = newCard();
        this.fighters.push(f);
      });
      this.camX = 0;
      this.nextWave();
    } else {
      this.setupRound();
    }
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
    p1.card = newCard();
    if (this.coop) p2.card = newCard();
    this.fighters.push(p1, p2);
    this.camX = STAGE_W / 2 - W / 2;
    this.clock = 99 * 60;
    this.roundOver = 0;
    this.banner = { text: `ROUND ${this.round}`, sub: "RISSA!", t: 110, col: "#ffd23f" };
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
      for (let i = 0; i < Math.floor(n / 5); i++) q.push("elfo");
    } else {
      const count = 3 + n + Math.floor(n / 3);
      for (let i = 0; i < count; i++) {
        const pool = ["babbo", "babbo"];
        if (n >= 2) pool.push("elfo", "elfo");
        if (n >= 3) pool.push("monello");
        if (n >= 4) pool.push("renna");
        if (n >= 7) pool.push("renna", "monello");
        q.push(i === 0 ? "babbo" : pick(pool));
      }
    }
    this.queue = q;
    this.spawnT = 70;
    this.banner = boss
      ? { text: `ONDATA ${n}`, sub: "ARRIVA IL GONFIABILONE!", t: 150, col: "#ff5d5d" }
      : { text: `ONDATA ${n}`, sub: n === 1 ? "Difendi il mercatino!" : pick(["Altri abusivi in piazza!", "Non mollare!", "Il vin brulé aspetta!", "Ancora loro?!"]), t: 120, col: "#ffd23f" };
    if (boss) sfx.boss();
    else sfx.wave1();
    this.onEvent(boss ? "boss" : "wave");
    this.dropItem();
    if (rnd() < 0.4 || n % 3 === 0) this.dropItem("panettone");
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
    const k = kind ?? pick<ItemKind>(["torrone", "petardo", "pallina", "torrone", "pallina"]);
    this.items.push({ kind: k, x: this.camX + 60 + rnd() * (W - 120), y: 220, z: rint(15, ZMAX - 10), vx: 0, vy: 0, vz: 0, holder: null, fuse: 0, life: 60 * 25 });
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
    // in sfida tieni dentro tutti e due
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
      this.banner = { text: "K.O.", sub: "Il mercatino è perduto...", t: 9999, col: "#ff5d5d" };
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
      this.banner = { text: "ONDATA SUPERATA!", sub: `+${bonus} punti · +vita`, t: 120, col: "#7dff6a" };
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
      this.banner = {
        text: this.clock <= 0 ? "TEMPO!" : "K.O.!",
        sub: winF ? `Round a ${winF.def.name}` : "Pareggio",
        t: 170,
        col: "#ffd23f",
      };
      if (winF && winF.alive) {
        winF.state = "win";
        winF.timer = 0;
        winF.t = 0;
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
    if (m.vx !== undefined && !m.air) f.vx = f.face * m.vx;
    if (m.air && m.vx !== undefined) f.vx = f.face * m.vx;
    if (m.name) {
      this.text(f.x, this.sy(f) - 56 * f.scale, m.name, "#ffd23f", 9, 70);
      this.burst(f.x, this.sy(f) - 24 * f.scale, 10, "#fff3a0", 2.2, "star");
    }
    if (m.invul) f.invul = m.dur;
  }

  sy(f: { z: number; y: number }) {
    return FLOOR + f.z - f.y;
  }

  updateFighter(f: Fighter, c: Ctrl) {
    f.t++;
    if (f.invul > 0) f.invul--;
    if (f.flash > 0) f.flash--;
    if (f.comboT > 0 && --f.comboT === 0) this.endCombo(f);
    if (f.mp < f.maxMp && f.state !== "dead") f.mp = Math.min(f.maxMp, f.mp + 0.075);
    f.fallMeter = Math.max(0, f.fallMeter - 0.6);
    if (f.hpTrail > f.hp) f.hpTrail = Math.max(f.hp, f.hpTrail - 0.5);
    else f.hpTrail = f.hp;
    const d = f.def;
    const ground = ["idle", "walk", "run", "defend"].includes(f.state);

    // la tombolata funziona anche per liberarsi quando si è sotto pressione
    if (c.tombola && f.card?.ready && (ground || ["hurt", "dizzy", "jump", "pick"].includes(f.state))) {
      this.tombolata(f);
      return this.physics(f);
    }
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
      if (running && f.t % 12 === 0) this.dust(f.x - f.face * 6, this.sy(f), 1);
      return this.physics(f);
    }

    switch (f.state) {
      case "jump":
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
      case "frozen":
      case "pick":
        f.vx *= 0.82;
        f.vz *= 0.82;
        if (f.state === "frozen" && f.t % 8 === 0) this.burst(f.x, this.sy(f) - 20 * f.scale, 1, "#ffffff", 1, "sugar");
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
              // resta a terra fino al prossimo round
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
        if (f.pad < 0 && f.deadT > 50) f.remove = true;
        break;
      case "win":
        f.vx *= 0.8;
        // dopo la tombolata si torna a combattere (a fine round invece si resta a festeggiare)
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
    if (m?.lift) {
      const tgt = f.mf < m.dur - 8 ? m.lift : 0;
      f.y += (tgt - f.y) * 0.25;
      f.vy = 0;
      if (f.mf >= m.dur - 2) f.y = 0;
    } else if (f.y > 0 || f.vy > 0) {
      f.vy -= GRAV;
    }
    f.x += f.vx;
    f.z += f.vz;
    if (!m?.lift) f.y += f.vy;
    f.z = clamp(f.z, 0, ZMAX);
    // i nemici entrano da fuori scena, poi restano nella piazza come tutti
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
    if (m.spin && k > m.act && k < m.dur - 6 && k % m.spin === 0) f.face = -f.face;
    if (k === m.act) {
      if (m.sfx) (sfx as Record<string, (...a: unknown[]) => void>)[m.sfx]?.();
      if (m.spawn && !m.slam) this.spawn(f, m.spawn);
      if (m.heal) {
        const h = Math.min(m.heal, f.maxHp - f.hp);
        f.hp += h;
        this.text(f.x, this.sy(f) - 50, `+${Math.round(h)}`, "#7dff6a", 10, 60);
      }
    }
    if (m.spawn === "soup" && k > m.act && k % 6 === 0) this.burst(f.x + f.face * 8, this.sy(f) - 36, 1, "#e8eefc", 0.6, "steam");
    const lastHit = m.hits ? Math.max(...m.hits.map((h) => h.to)) : m.act;
    // una speciale può interrompere il recupero dei pugni normali
    if (c.special && !m.mp && !m.air && k > lastHit && this.trySpecial(f, c)) return;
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

  trySpecial(f: Fighter, c: Ctrl) {
    if (!c.special) return false;
    const sp = f.def.specials.find((s) => s.seq === c.special!.seq);
    if (!sp) return false;
    const m = f.def.moves[sp.move];
    if (f.mp < (m.mp ?? 0)) {
      if (f.pad >= 0) this.text(f.x, this.sy(f) - 50, "POCA ENERGIA", "#7fb6ff", 6, 40);
      return false;
    }
    if (c.special.dirX) f.face = c.special.dirX;
    f.mp -= m.mp ?? 0;
    this.startMove(f, sp.move);
    return true;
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
    f.timer = it.kind === "panettone" ? 24 : 12;
    f.t = 0;
    f.vx = 0;
    if (it.kind === "panettone") {
      it.dead = true;
      const h = Math.min(50, f.maxHp - f.hp);
      f.hp += h;
      f.mp = Math.min(f.maxMp, f.mp + 30);
      sfx.eat();
      this.text(f.x, this.sy(f) - 50, `PANETTONE +${Math.round(h)}`, "#7dff6a", 7, 60);
      this.burst(f.x, this.sy(f) - 30, 8, "#e8c070", 1.5, "crumb");
      return;
    }
    it.holder = f;
    f.hold = it;
    if (it.kind === "petardo") it.fuse = 200;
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
        if (t.state === "fall" && t.y > 2 && !hb.every) continue;
        if (this.hit(f, f.team, t, hb, f.face, (Math.max(x0, t.x - t.width) + Math.min(x1, t.x + t.width)) / 2, (y0 + y1) / 2, f.power)) {
          f.hitLog.set(t, f.mf);
          f.moveHit = true;
        }
      }
    }
  }

  /** Applica un colpo. Torna true se è andato a segno (anche parato). */
  hit(att: Fighter | null, team: number, t: Fighter, hb: HitBox, dir: number, cx: number, cy: number, power = 1): boolean {
    if (!t.alive || t.invul > 0 || t.state === "lying" || t.state === "getup" || t.state === "dead") return false;
    if (this.mode === "sfida" && this.roundOver > 0) return false;
    const sy = FLOOR + t.z - cy;
    const blocked = t.state === "defend" && t.face === -dir && !hb.dizzy;
    let dmg = hb.dmg * power;
    if (blocked) {
      dmg *= 0.12;
      t.hp = Math.max(1, t.hp - dmg);
      t.vx = dir * 1.6;
      sfx.block();
      this.freeze = Math.max(this.freeze, 3);
      this.burst(cx, sy, 6, "#9fd8ff", 2, "spark");
      return true;
    }
    t.hp -= dmg;
    t.flash = 8;
    t.lastHurt = this.frame;
    t.fallMeter += dmg * 3.5 + (hb.heavy ? 22 : 0);
    const heavy = !!hb.heavy || dmg >= 11;
    if (t.boss) {
      t.squash = Math.min(1, t.squash + (heavy ? 0.7 : 0.35));
      t.vx += dir * (heavy ? 1.2 : 0.4);
      t.puff = 0.55 + 0.45 * Math.max(0, t.hp / t.maxHp);
      if (t.hp <= 0) this.bossDie(t);
    } else {
      // il petardo in mano scappa
      if (t.hold && (heavy || hb.fall)) this.dropHeld(t);
      const toFall = hb.fall || t.fallMeter >= 75 || t.y > 1 || t.hp <= 0 || t.state === "dizzy" || t.state === "frozen";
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
        } else if (hb.kbx < 0) {
          // congelato dallo zucchero
          t.state = "frozen";
          t.timer = 90;
          t.t = 0;
          t.vx = 0;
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
    this.parts.push({ x: cx, sy, vx: 0, vy: 0, g: 0, life: 7, max: 7, col: heavy ? "#fff3a0" : "#ffffff", size: heavy ? 14 : 9, kind: "impact" });
    this.burst(cx, sy, heavy ? 12 : 7, heavy ? "#fff3a0" : "#ffffff", heavy ? 3.2 : 2.2, "spark");
    this.burst(cx, sy, heavy ? 6 : 3, "#e8eefc", 1.8, "snow");
    if (heavy && rnd() < 0.7) this.text(cx, sy - 14, pick(ONOMA), pick(["#ffd23f", "#ff5d5d", "#7fdcff", "#ffffff"]), 10, 34);
    if (att && att.pad >= 0) this.scoreHit(att, dmg);
    if (t.hp <= 0 && !t.boss) {
      t.hp = 0;
      if (t.pad < 0) sfx.ko();
      // ultimo nemico dell'ondata: rallentatore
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
    if (w) this.text(f.x, this.sy(f) - 62 * f.scale, w, "#ffd23f", 7, 40);
    if (f.card && !f.card.ready && rnd() < 0.55) this.markCard(f);
  }

  endCombo(f: Fighter) {
    if (f.combo >= 3 && this.mode === "sagra") this.score += f.combo * f.combo * 10;
    f.combo = 0;
    f.comboT = 0;
  }

  markCard(f: Fighter) {
    const c = f.card!;
    const free = c.marked.map((m, i) => (m ? -1 : i)).filter((i) => i >= 0);
    if (!free.length) return;
    const i = pick(free);
    c.marked[i] = true;
    const n = c.nums[i];
    this.texts.push({ x: f.x, sy: this.freeRow(f.x, this.sy(f) - 72 * f.scale, -0.35, true), text: String(n), sub: SMORFIA[n], col: "#ffffff", life: 70, max: 70, size: 8, vy: -0.35 });
    sfx.number();
    for (let r = 0; r < 3; r++) {
      if (c.rows[r]) continue;
      if (c.marked.slice(r * 5, r * 5 + 5).every(Boolean)) {
        c.rows[r] = true;
        f.mp = f.maxMp;
        if (this.mode === "sagra") this.score += 500;
        this.banner = { text: "CINQUINA!", sub: "Energia al massimo", t: 80, col: "#7fdcff" };
        sfx.cinquina();
      }
    }
    if (c.marked.every(Boolean)) {
      c.ready = true;
      this.banner = { text: "TOMBOLA!", sub: f.pad >= 0 ? "Premi DIFESA + SALTO insieme" : "", t: 140, col: "#ffd23f" };
      sfx.tombolaReady();
      this.onEvent("tombola");
    }
  }

  tombolata(f: Fighter) {
    f.card = newCard();
    f.state = "win";
    f.t = 0;
    f.timer = 50;
    f.invul = 90;
    f.vx = 0;
    this.flashT = 14;
    this.flashCol = "#fff3a0";
    if (this.mode === "sagra") this.score += 1000;
    this.banner = { text: "TOMBOLATA!", sub: "Botti per tutti!", t: 90, col: "#ffd23f" };
    sfx.firework();
    let k = 0;
    for (const t of this.fighters) {
      if (t.team === f.team || !t.alive) continue;
      this.projs.push(mkProj("firework", t.x + rint(-6, 6), 230, t.z, 0, -6, 0, f.team, f, { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: t.boss ? t.maxHp * 0.08 : 32, kbx: 2.5, kby: 6, fall: true, heavy: true }, { delay: 10 + k * 7, r: 30, dz: 22, pierce: true }));
      k++;
    }
    for (let i = 0; i < 5; i++) this.projs.push(mkProj("rocket", this.camX + 40 + rnd() * (W - 80), 0, rint(0, ZMAX), 0, 6 + rnd() * 2, 0, f.team, f, nullHb(), { delay: i * 9, life: 40 }));
  }

  // ---------- proiettili ----------
  spawn(f: Fighter, kind: string) {
    const s = f.scale;
    const dir = f.face;
    const team = f.team;
    const pw = f.power;
    const hb = (dmg: number, kbx: number, kby: number, extra: Partial<HitBox> = {}): HitBox => ({ from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: dmg * pw, kbx, kby, ...extra });
    const P = (k: string, dx: number, y: number, vx: number, vy: number, vz: number, grav: number, h: HitBox, o: Partial<Proj> = {}) =>
      this.projs.push(mkProj(k, f.x + dir * dx * s, f.y + y * s, f.z, vx * dir, vy, vz, team, f, h, o));
    switch (kind) {
      case "release": {
        const it = f.hold;
        if (!it) return;
        f.hold = null;
        it.holder = null;
        it.dead = true;
        const run = Math.abs(f.vx) > 3;
        const dmg = it.kind === "torrone" ? 20 : it.kind === "petardo" ? 6 : 12;
        P("item", 10, 34, run ? 8 : 6.2, 1.6, 0, 0.16, hb(dmg, 3, 4, { fall: it.kind === "torrone", heavy: true, stun: 24 }), { item: it.kind, r: 6, fuse: it.fuse } as Partial<Proj>);
        break;
      }
      case "coal":
        P("coal", 12, 30, 5.6, 0.6, 0, 0.04, hb(14, 2.6, 3, { stun: 26, heavy: true }), { r: 5 });
        break;
      case "wave":
        P("wave", 12, 26, 4.2, 0, 0, 0, hb(11, 3, 3.5, { stun: 30, heavy: true }), { r: 10, pierce: true, life: 70, dz: 14 });
        break;
      case "sour":
        P("sour", 0, 20, 0, 0, 0, 0, hb(7, 1, 0, { dizzy: true }), { r: 58, area: true, pierce: true, life: 14, dz: 26 });
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          this.parts.push({ x: f.x, sy: this.sy(f) - 28, vx: Math.cos(a) * 2.6, vy: Math.sin(a) * 1.4, g: 0, life: 40, max: 40, col: pick(["#ffd23f", "#ff8af0", "#7fdcff"]), size: 3, kind: "note" });
        }
        break;
      case "sheep":
        for (const dz of [-14, 0, 14]) {
          const p = mkProj("sheep", f.x + dir * (8 + Math.abs(dz)), 0, clamp(f.z + dz, 0, ZMAX), 3.6 * dir, 0, 0, team, f, hb(12, 3.2, 4.4, { fall: true, heavy: true }), { r: 9, pierce: true, life: 130, dz: 11 });
          this.projs.push(p);
        }
        break;
      case "pasta":
        for (const vz of [-0.9, 0, 0.9]) P("pasta", 10, 30, 5, 1.8, vz, 0.12, hb(8, 1.8, 2, { stun: 20 }), { r: 5 });
        break;
      case "slam":
        P("slam", 14, 0, 0, 0, 0, 0, hb(18, 3.4, 5.5, { fall: true, heavy: true }), { r: 56, area: true, pierce: true, life: 18, dz: 28 });
        this.shake = 9;
        this.dust(f.x + dir * 14, this.sy(f), 16);
        break;
      case "soup":
        sfx.heal();
        break;
      case "panettone":
        P("panettone", 10, 40, 3.8, 4.6, 0, 0.24, hb(18, 3.5, 5, { fall: true, heavy: true }), { r: 8 });
        break;
      case "sugar":
        P("sugar", 52, 0, 0, 0, 0, 0, hb(4, -1, 0), { r: 36, area: true, pierce: true, life: 90, dz: 22 });
        break;
      case "snowball":
        P("snowball", 10, 34, 4.6, 2.2, 0, 0.12, hb(7, 1.8, 2.5, { stun: 18 }), { r: 4 });
        break;
    }
  }

  updateProjs() {
    for (const p of this.projs) {
      if (p.delay && p.delay > 0) {
        p.delay--;
        continue;
      }
      p.age++;
      p.vy -= p.grav;
      p.x += p.vx;
      p.y += p.vy;
      p.z = clamp(p.z + p.vz, 0, ZMAX);
      if (--p.life <= 0) p.dead = true;
      // scie
      if (p.kind === "coal" && p.age % 2 === 0) this.burst(p.x, FLOOR + p.z - p.y, 1, "#ff9a3c", 0.5, "ember");
      if (p.kind === "firework" && p.age % 2 === 0) this.burst(p.x, FLOOR + p.z - p.y, 1, pick(["#ffd23f", "#ff5d5d", "#7fdcff"]), 0.6, "ember");
      if (p.kind === "rocket") {
        if (p.age % 2 === 0) this.burst(p.x, FLOOR + p.z - p.y, 1, "#ffd23f", 0.5, "ember");
        if (p.life === 1) this.firework(p.x, FLOOR + p.z - p.y);
        continue;
      }
      if (p.kind === "item" && p.item === "petardo") {
        (p as Proj & { fuse: number }).fuse--;
      }
      if (p.kind === "sugar" && p.age % 3 === 0) this.burst(p.x + (rnd() * 2 - 1) * p.r, FLOOR + p.z - rnd() * 40, 1, "#ffffff", 0.4, "sugar");
      if (p.kind === "wave" && p.age % 4 === 0) this.burst(p.x, FLOOR + p.z - p.y - 8, 1, pick(["#ffd23f", "#ff8af0"]), 0.5, "note");
      // contatto
      if (p.kind === "firework") {
        if (p.y <= 0) {
          this.explode(p, p.r);
          this.firework(p.x, FLOOR + p.z - 10);
          p.dead = true;
        }
        continue;
      }
      for (const t of this.fighters) {
        if (t.team === p.team || !t.alive || p.hitLog.has(t) || p.dead) continue;
        const dx = Math.abs(t.x - p.x);
        const dz = Math.abs(t.z - p.z);
        if (dx > p.r + t.width || dz > p.dz + (t.boss ? 12 : 0)) continue;
        if (!p.area && (p.y + p.r < t.y || p.y - p.r > t.y + t.height)) continue;
        if (t.state === "fall" && !p.area && t.y > 3) continue;
        const dir = p.vx !== 0 ? Math.sign(p.vx) : Math.sign(t.x - p.x) || 1;
        if (p.kind === "panettone" || (p.kind === "item" && p.item === "petardo")) {
          this.explode(p, 40);
          p.dead = true;
          break;
        }
        if (this.hit(p.owner, p.team, t, p.hb, dir, p.x, p.area ? t.y + 20 : p.y)) {
          p.hitLog.add(t);
          if (!p.pierce) {
            p.dead = true;
            this.projBreak(p);
            if (p.kind === "item" && p.item === "torrone") this.items.push({ kind: "torrone", x: p.x, y: p.y, z: p.z, vx: -p.vx * 0.2, vy: 3, vz: 0, holder: null, fuse: 0, life: 60 * 20 });
          }
        }
      }
      if (p.area && p.kind !== "sugar") {
        // l'area colpisce una volta sola: dopo il primo frame si limita a fare scena
        p.hitLog = new Set(this.fighters);
      }
      if (!p.dead && p.grav > 0 && p.y <= 0) {
        p.dead = true;
        if (p.kind === "panettone" || (p.kind === "item" && p.item === "petardo")) this.explode(p, 40);
        else if (p.kind === "item" && p.item === "torrone") this.items.push({ kind: "torrone", x: p.x, y: 0, z: p.z, vx: p.vx * 0.3, vy: 2, vz: 0, holder: null, fuse: 0, life: 60 * 20 });
        else this.projBreak(p);
      }
      if (p.kind === "item" && p.item === "petardo" && !p.dead && ((p as Proj & { fuse: number }).fuse ?? 1) <= 0) {
        this.explode(p, 40);
        p.dead = true;
      }
      if (p.x < this.camX - 120 || p.x > this.camX + W + 120) p.dead = true;
    }
    this.projs = this.projs.filter((p) => !p.dead);
  }

  projBreak(p: Proj) {
    const sy = FLOOR + p.z - p.y;
    if (p.kind === "coal") this.burst(p.x, sy, 8, "#2a2a30", 2, "chunk");
    else if (p.kind === "snowball") this.burst(p.x, sy, 10, "#f4f7ff", 2, "chunk");
    else if (p.kind === "pasta") this.burst(p.x, sy, 6, "#f2d488", 1.6, "chunk");
    else if (p.kind === "item" && p.item === "pallina") {
      sfx.glass();
      this.burst(p.x, sy, 14, pick(["#ff4d4d", "#3fd2ff", "#ffd23f"]), 2.6, "chunk");
    } else if (p.kind === "item") this.burst(p.x, sy, 6, "#c9955a", 2, "chunk");
  }

  explode(p: Proj, r: number) {
    const sy = FLOOR + p.z - Math.max(p.y, 4);
    sfx.boom();
    this.shake = Math.max(this.shake, 8);
    this.flashT = Math.max(this.flashT, 3);
    this.flashCol = "#fff3a0";
    this.burst(p.x, sy, 22, "#ffb13c", 3.4, "spark");
    this.burst(p.x, sy, 12, "#5a4a40", 2.4, "dust");
    if (p.kind === "panettone") this.burst(p.x, sy, 16, "#3a2218", 3, "chunk");
    const hb: HitBox = { ...p.hb, dmg: p.kind === "firework" ? p.hb.dmg : Math.max(p.hb.dmg, 18), fall: true, heavy: true, kbx: 3.4, kby: 5.5 };
    for (const t of this.fighters) {
      if (!t.alive) continue;
      // un petardo scoppiato in mano (squadra -1) colpisce tutti, chi lo teneva compreso
      if (t.team === p.team) continue;
      if (Math.abs(t.x - p.x) > r + t.width || Math.abs(t.z - p.z) > p.dz + 14) continue;
      this.hit(p.owner, p.team, t, hb, Math.sign(t.x - p.x) || 1, t.x, t.y + 20);
    }
  }

  firework(x: number, sy: number) {
    const col = pick(["#ff4d4d", "#ffd23f", "#3fd2ff", "#7dff6a", "#ff8af0"]);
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
        it.y = h.y + 48 * h.scale;
        if (!h.alive || h.state === "fall" || h.state === "lying") {
          this.dropHeld(h);
        }
        if (it.kind === "petardo") {
          if (it.fuse % 6 === 0) this.burst(it.x + 3, FLOOR + it.z - it.y - 6, 1, "#ffd23f", 0.8, "ember");
          if (it.fuse % 20 === 0) sfx.fuse();
          if (--it.fuse <= 0) {
            // scoppia in mano!
            it.dead = true;
            if (h.hold === it) h.hold = null;
            this.text(h.x, this.sy(h) - 60, "TROPPO TARDI!", "#ff5d5d", 7, 50);
            this.explode(mkProj("item", it.x, it.y - 20, it.z, 0, 0, 0, -1, null, { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 22, kbx: 3, kby: 5, fall: true, heavy: true }, { item: "petardo" }), 40);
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
      if (it.kind === "petardo" && it.fuse > 0) {
        if (--it.fuse <= 0) {
          it.dead = true;
          this.explode(mkProj("item", it.x, 4, it.z, 0, 0, 0, -1, null, { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 22, kbx: 3, kby: 5, fall: true, heavy: true }, { item: "petardo" }), 40);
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
      this.items.push({ kind: rnd() < 0.5 ? "panettone" : pick<ItemKind>(["torrone", "petardo", "pallina"]), x: f.x, y: 10, z: f.z, vx: 0, vy: 3, vz: 0, holder: null, fuse: 0, life: 60 * 20 });
    }
    if (f.hold) this.dropHeld(f);
  }

  // ---------- particelle ----------
  burst(x: number, sy: number, n: number, col: string, sp: number, kind: string) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const v = sp * (0.4 + rnd() * 0.8);
      const life = kind === "spark" ? 10 + rint(0, 6) : kind === "steam" ? 50 : kind === "note" ? 40 : 22 + rint(0, 18);
      this.parts.push({
        x,
        sy,
        vx: Math.cos(a) * v,
        vy: kind === "steam" || kind === "note" ? -0.6 - rnd() * 0.4 : kind === "ember" ? -0.3 : Math.sin(a) * v - (kind === "chunk" || kind === "snow" || kind === "crumb" ? 1.5 : 0),
        g: kind === "chunk" || kind === "snow" || kind === "crumb" ? 0.18 : kind === "dust" ? -0.02 : 0,
        life,
        max: life,
        col,
        size: kind === "chunk" ? 2 : kind === "dust" ? 3 : kind === "star" ? 2 : 1,
        kind,
      });
    }
    if (this.parts.length > 700) this.parts.splice(0, this.parts.length - 700);
  }
  dust(x: number, sy: number, n: number) {
    this.burst(x, sy - 1, n, "#cfd6ea", 1, "dust");
  }
  text(x: number, sy: number, text: string, col: string, size: number, life: number) {
    this.texts.push({ x, sy: this.freeRow(x, sy), text, col, life, max: life, size, vy: -0.5 });
  }
  // impila le scritte vicine invece di sovrapporle
  freeRow(x: number, sy: number, vy = -0.5, sub = false) {
    // confronta dove le scritte si fermeranno (salgono e rallentano: spostamento totale vy * 20)
    const end = (y: number, v: number) => y + v * 20;
    for (let k = 0; k < 8; k++) {
      const clash = this.texts.some((t) => {
        if (t.life <= 12 || Math.abs(t.x - x) >= 100) return false;
        const d = end(t.sy, t.vy) - end(sy, vy); // > 0: la vecchia sta sotto la nuova
        return d >= 0 ? d < (sub ? 21 : 11) : -d < (t.sub ? 21 : 11);
      });
      if (!clash) break;
      sy -= 11;
    }
    return sy;
  }
  updateParts() {
    for (const p of this.parts) {
      p.x += p.vx;
      p.sy += p.vy;
      p.vy += p.g;
      if (p.kind === "spark" || p.kind === "dust") {
        p.vx *= 0.88;
        p.vy *= 0.88;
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
    // continua la catena di pugni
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
    // parata quando l'avversario attacca da vicino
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
    // speciali (CPU in sfida)
    if (hero && ai.cd <= 0 && rnd() < 0.05) {
      const sp = f.def.specials.filter((s) => f.mp >= (f.def.moves[s.move].mp ?? 0));
      if (sp.length) {
        const aligned = Math.abs(dz) < 10;
        const ranged = sp.filter((s) => ["coal", "soundWave", "sheep", "pasta", "panettone", "broomFly", "whirl"].includes(s.move));
        const close = sp.filter((s) => ["broomSpin", "sour", "slam", "sugar"].includes(s.move));
        let pickS = null;
        if (f.hp < f.maxHp * 0.45 && sp.some((s) => s.move === "soup") && adx > 80) pickS = sp.find((s) => s.move === "soup")!;
        else if (aligned && adx > 70 && adx < 260 && ranged.length) pickS = pick(ranged);
        else if (adx < 50 && Math.abs(dz) < 16 && close.length) pickS = pick(close);
        if (pickS) {
          f.face = Math.sign(dx) || 1;
          f.mp -= f.def.moves[pickS.move].mp ?? 0;
          this.startMove(f, pickS.move);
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
        ai.cd = 40;
        return c;
      }
      const it = this.nearItem(f);
      if (it && !f.hold && it.kind !== "petardo" && ai.cd <= 0 && rnd() < 0.3) {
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
    // azioni per stile
    const inRange = adx < 24 + 6 * f.scale && Math.abs(dz) < 8;
    if (style === "thrower" && ai.cd <= 0 && Math.abs(dz) < 10 && adx > 60 && adx < 260) {
      f.face = Math.sign(dx) || 1;
      this.startMove(f, "snowball");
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
    // guarda sempre l'avversario quando è vicino
    if (!c.x && adx > 2) f.face = Math.sign(dx);
    if (c.x && adx < 40 && Math.sign(c.x) !== Math.sign(dx)) {
      // indietreggia guardando avanti
    }
    // un po' di esitazione, così non sembrano robot
    if ((f.t + Math.floor(f.slot * 100)) % 140 < 18 && !hero) {
      c.x = 0;
      c.z = 0;
    }
    return c;
  }

  // ---------- il Gonfiabilone ----------
  updateBoss(f: Fighter) {
    f.t++;
    if (f.flash > 0) f.flash--;
    if (f.hpTrail > f.hp) f.hpTrail = Math.max(f.hp, f.hpTrail - 1.2);
    f.squash *= 0.9;
    f.puff += (0.55 + 0.45 * Math.max(0, f.hp / f.maxHp) - f.puff) * 0.1;
    if (f.state === "dead") {
      // vola via sgonfiandosi
      f.deadT++;
      f.y += 1.6 + Math.sin(f.deadT * 0.3) * 1.5;
      f.x += Math.sin(f.deadT * 0.17) * 5;
      f.face = Math.sin(f.deadT * 0.4) > 0 ? 1 : -1;
      f.puff = Math.max(0.25, f.puff - 0.004);
      if (f.deadT % 3 === 0) this.burst(f.x, this.sy(f) - 20, 1, "#e8eefc", 1, "dust");
      if (f.deadT > 130) {
        f.remove = true;
        this.firework(f.x, Math.max(30, this.sy(f) - 40));
        for (let i = 0; i < 2; i++) this.items.push({ kind: i ? "panettone" : pick<ItemKind>(["torrone", "petardo"]), x: clamp(f.x, this.camX + 40, this.camX + W - 40), y: 200, z: rint(20, 90), vx: 0, vy: 0, vz: 0, holder: null, fuse: 0, life: 60 * 20 });
      }
      return;
    }
    const t = this.target(f);
    const speedK = 1 + (1 - f.hp / f.maxHp) * 0.8;
    if (!t) return;
    const dx = t.x - f.x;
    const dz = t.z - f.z;
    // entra in scena
    if (f.x < this.camX + 40 || f.x > this.camX + W - 40) {
      f.x += Math.sign(this.camX + W / 2 - f.x) * 1.2;
      f.face = Math.sign(dx) || 1;
      return;
    }
    switch (f.bossAct) {
      case "walk": {
        f.face = Math.sign(dx) || 1;
        const sp = f.def.speed * speedK;
        if (Math.abs(dx) > 40) f.x += Math.sign(dx) * sp;
        if (Math.abs(dz) > 4) f.z += Math.sign(dz) * sp * 0.6;
        // saltella
        f.y = Math.abs(Math.sin(f.t * 0.12)) * 4;
        if (--f.bossCd <= 0) {
          const r = rnd();
          const close = Math.abs(dx) < 70 && Math.abs(dz) < 16;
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
        f.timer++;
        if (f.timer < 26) {
          f.squash = Math.min(1, f.timer / 22);
          f.x -= f.face * 0.3;
        } else if (f.timer < 46) {
          f.squash = -0.3;
          f.x += f.face * 5 * speedK;
          if (f.timer === 26) sfx.bounce();
          this.bossHit(f, { from: 0, to: 0, x0: -10, x1: 30, y0: 0, y1: 60, dmg: 16, kbx: 4.5, kby: 5, fall: true, heavy: true });
        } else if (f.timer > 70) this.bossRest(f, 70);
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
          for (const h of this.fighters) {
            if (h.team === f.team || !h.alive || h.y > 6) continue;
            if (Math.abs(h.x - f.x) < 80 && Math.abs(h.z - f.z) < 34) this.hit(f, 1, h, { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 18, kbx: 3.5, kby: 5.5, fall: true, heavy: true }, Math.sign(h.x - f.x) || 1, h.x, 10, 1);
          }
          // anello d'urto
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * Math.PI * 2;
            this.parts.push({ x: f.x, sy: this.sy(f), vx: Math.cos(a) * 4, vy: Math.sin(a) * 1.2, g: 0, life: 18, max: 18, col: "#e8eefc", size: 3, kind: "dust" });
          }
        } else if (f.timer > 100) this.bossRest(f, 60);
        break;
      }
      case "blast": {
        f.timer++;
        f.face = Math.sign(dx) || 1;
        if (f.timer < 40) f.squash = -Math.min(0.5, f.timer / 60);
        if (f.timer === 40 || (f.hp < f.maxHp * 0.5 && f.timer === 60)) {
          sfx.air();
          this.projs.push(mkProj("air", f.x + f.face * 30, 24, f.z, f.face * 3.6, 0, 0, 1, f, { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 9, kbx: 6, kby: 3.5, fall: true, heavy: true }, { r: 14, pierce: true, life: 110, dz: 16 }));
        }
        if (f.timer > 80) this.bossRest(f, 60);
        break;
      }
      case "summon": {
        f.timer++;
        f.squash = Math.sin(f.timer * 0.4) * 0.4;
        if (f.timer === 30) {
          this.text(f.x, this.sy(f) - 120, "ELFI! A ME!", "#7dff6a", 8, 60);
          this.spawnEnemy("elfo");
          this.spawnEnemy("elfo");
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
    const s = f.scale * f.puff;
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
    this.slow = 50;
    sfx.deflate();
    this.score += (f.def.score ?? 2000) * Math.max(1, this.wave / 5);
    this.banner = { text: "SGONFIATO!", sub: `+${(f.def.score ?? 2000) * Math.max(1, this.wave / 5)} punti`, t: 140, col: "#ffd23f" };
    this.bossRef = null;
    this.onEvent("bossdown");
  }
}

function newCard(): Card {
  const pool = Object.keys(SMORFIA).map(Number);
  const nums: number[] = [];
  while (nums.length < 15) {
    const n = pick(pool);
    if (!nums.includes(n)) nums.push(n);
  }
  // tre righe da cinque, ordinate come su una cartella vera
  const rows = [0, 1, 2].map((r) => nums.slice(r * 5, r * 5 + 5).sort((a, b) => a - b));
  return { nums: rows.flat(), marked: Array(15).fill(false), rows: [false, false, false], ready: false };
}

function nullHb(): HitBox {
  return { from: 0, to: 0, x0: 0, x1: 0, y0: 0, y1: 0, dmg: 0, kbx: 0, kby: 0 };
}

function mkProj(kind: string, x: number, y: number, z: number, vx: number, vy: number, vz: number, team: number, owner: Fighter | null, hb: HitBox, o: Partial<Proj> & { fuse?: number } = {}): Proj {
  return { kind, x, y, z, vx, vy, vz, grav: 0, team, owner, life: 120, age: 0, r: 5, dz: 10, hb, pierce: false, hitLog: new Set(), ...o } as Proj;
}

export function poseOf(f: Fighter): Pose {
  const t = f.t;
  const P = POSES;
  const wave = (k: number) => (Math.sin(t * k) + 1) / 2;
  let p: Pose;
  switch (f.state) {
    case "idle":
      p = lerpPose(P.idle, P.idle2, wave(0.08));
      break;
    case "walk":
      p = lerpPose(P.walk1, P.walk2, wave(0.2));
      break;
    case "run":
      p = lerpPose(P.run1, P.run2, wave(0.36));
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
      p = { ...P.fallAir, rot: f.vy > 0 ? -30 - (1 - f.vy / 6) * 30 : -60 - Math.min(30, -f.vy * 8) };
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
    case "frozen":
      p = f.frozenPose;
      break;
    case "pick":
      p = P.pick;
      break;
    case "win":
      p = lerpPose(P.win, { ...P.win, aF: [140, 40], aB: [130, 40] }, wave(0.2));
      p.lift = Math.abs(Math.sin(t * 0.2)) * 4;
      break;
    case "attack": {
      const m = f.move!;
      const k = f.mf;
      const a = m.act;
      const base = P.idle;
      if (k <= a * 0.55) p = lerpPose(base, m.p0, Math.min(1, k / Math.max(1, a * 0.55)));
      else if (k <= a) p = lerpPose(m.p0, m.p1, (k - a * 0.55) / Math.max(1, a * 0.45));
      else if (k > m.dur - 6 && !m.air) p = lerpPose(m.p1, base, (k - (m.dur - 6)) / 6);
      else p = m.p1;
      break;
    }
    default:
      p = P.idle;
  }
  if (f.hold && ["idle", "walk", "run", "jump", "defend"].includes(f.state)) p = { ...p, aF: P.hold.aF, aB: P.hold.aB };
  if (f.state !== "frozen") f.frozenPose = p;
  return p;
}

export { H };
