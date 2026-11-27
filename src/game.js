// 模拟层：不碰 DOM、不碰 canvas，可在 node 里整局跑。
// 地图 7×7：路径是随机闭合环（12~22 格），环外放地形/巢穴，环内放建筑。
import {
  REGIONS, CARDS, START_DECK, RARE_DECK, MOBS, BOSSES, GEAR, QUALITIES,
  BLESSINGS, CAMP, RES_NAMES, CLASSES, DEFAULT_CLASS, SKILLS, GUARDIANS,
} from "./content.js";
import { genRing, classifyRing } from "./mapgen.js";

export const MAP = 7;
// 随机生成失败时的兜底：5×5 矩形环
export const DEFAULT_PATH = (() => {
  const p = [];
  for (let x = 1; x <= 5; x++) p.push([x, 1]);
  for (let y = 2; y <= 5; y++) p.push([5, y]);
  for (let x = 4; x >= 1; x--) p.push([x, 5]);
  for (let y = 4; y >= 2; y--) p.push([1, y]);
  return p; // 16 格
})();
export const PATH = DEFAULT_PATH;


const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// 浮动数字只能画 ASCII（画布没有中文字模）
const RES_EN = { wood: "WOOD", stone: "STONE", metal: "METAL", soul: "SOUL" };
const round1 = (v) => Math.round(v * 10) / 10;

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class Game {
  constructor(opts = {}) {
    this.seed = opts.seed ?? ((Math.random() * 1e9) | 0);
    this.rng = mulberry32(this.seed);
    this.save = opts.save || null;
    this.camp = (this.save && this.save.data.camp) || {};
    this.meta = opts.meta || {};
    this.clsId = (opts.cls || (this.save && this.save.data.cls) || DEFAULT_CLASS);
    this.cls = CLASSES[this.clsId] || CLASSES[DEFAULT_CLASS];
    this.events = [];
    this.floats = [];
    this.state = "run";
    this.phase = opts.phase || 0;
    this.loop = 0;
    this.time = 0;
    this.kills = 0;
    this.maxPhase = 0;
    this.result = null;
    this.blessingOptions = 3 + (this.camp.shrine || 0);
    this.moveTime = 0.52;

    this.res = { wood: 0, stone: 0, metal: 0, soul: 0 };
    this.buildMap();
    this.setupHero();
    this.setupDeck();
    this.startPhase(this.phase, true);
  }

  /* -------------------------------- 初始化 -------------------------------- */

  buildMap(phase = 0) {
    this.cells = [];
    for (let y = 0; y < MAP; y++) {
      for (let x = 0; x < MAP; x++) {
        this.cells.push({
          x, y, kind: "outer", card: null, herd: null, guard: null, glow: 0, pulse: 0,
        });
      }
    }
    // 随机闭合环；偶尔生成失败就退回矩形环，保证一定能开局
    const ring = genRing(this.rng, MAP) ||
      { path: DEFAULT_PATH, ...classifyRing(DEFAULT_PATH, MAP) };
    this.ring = ring;
    for (const [x, y] of ring.inner) {
      const c = this.cellAt(x, y);
      if (c) c.kind = "inner";
    }
    this.pathCells = ring.path.map(([x, y], i) => {
      const c = this.cellAt(x, y);
      c.kind = "path";
      c.pathIndex = i;
      return c;
    });
    // 外圈格的相邻路径格（用于巢穴刷怪）
    for (const c of this.cells) {
      if (c.kind !== "outer") continue;
      c.adjPaths = [];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = this.cellAt(c.x + dx, c.y + dy);
        if (n && n.kind === "path") c.adjPaths.push(n.pathIndex);
      }
    }
  }

  cellAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP || y >= MAP) return null;
    return this.cells[y * MAP + x];
  }

  setupHero() {
    const c = this.camp;
    const cls = this.cls || {};
    const o = cls.hero || {};
    this.hero = {
      cell: 0, walkT: 0, walking: false, wait: 0.35, face: 1,
      hp: 0, potions: 2 + (c.garden || 0),
      level: 1, xp: 0, xpNext: 22,
      forgeAtk: 0, potionMax: 2 + (c.garden || 0),
      base: {
        maxHp: Math.max(24, 60 + (c.wall || 0) * 8 + (o.maxHp || 0)),
        atk: 6 + (c.forge || 0) * 2,
        armor: Math.max(0, (c.anvil || 0) * 2 + (o.armor || 0)),
        aspd: 1.1 * (o.aspd || 1),
        crit: Math.min(0.5, Math.max(0, 0.05 + (o.crit || 0))),
        regen: 0, lifesteal: 0, potionMax: 0,
        dmgTaken: 0, dropMul: 0, handMax: 5 + (c.library || 0),
      },
      gear: { weapon: null, armor: null, trinket: null },
      blessings: [],
      firstStrike: false,
      skillCd: 1, buffHaste: 0, buffGuard: 0,
    };
    this.hero.hp = this.stats.maxHp;
  }

  setupDeck() {
    const extra = ((this.cls && this.cls.deck && this.cls.deck.add) || []).map((id) => CARDS[id]).filter(Boolean);
    this.pile = {
      draw: shuffle([...START_DECK.map((id) => CARDS[id]), ...extra], this.rng),
      hand: [],
      discard: [],
    };
    this.draw(this.stats.handMax, true);
  }

  startPhase(phase, first) {
    this.phase = phase;
    this.region = REGIONS[phase];
    this.state = "run";
    this.settled = false;
    this.result = null;
    this.loop = 0;
    this.night = false;
    // 首领进度条按区域递增：后面两张图给玩家更多圈数成长，同时敌人也更强
    this.boss = { progress: 0, needed: 5 + phase, active: false, defeated: false, cell: -1 };
    this.battle = null;
    // 换区域会重新铺一张地图：把已铺的牌迁过去，放不下的回手牌
    const carried = first ? [] : this.cells.filter((c) => c.card).map((c) => c.card);
    this.buildMap(phase);
    this.hero.cell = 0;
    this.hero.walkT = 0;
    this.hero.walking = false;
    this.hero.wait = first ? 0.5 : 0.8;
    this.hero.face = 1;
    this.restoreCards(carried);
    this.recalc();
    // 换区域不再免费回满血：最多补到 45%，逼玩家带着残血规划下一段路
    this.hero.hp = first ? this.s.maxHp : Math.max(this.s.maxHp * 0.45, this.hero.hp);
    if (!first) {
      this.draw(2, true);
      this.res.soul += 6;
    }
    this.emit({ t: "phase", phase });
  }

  /** 把上一区域的牌重新投放到新地图：建筑优先占内圈，巢穴要有相邻路径，其余回手牌。 */
  restoreCards(cards) {
    if (!cards || !cards.length) return;
    const groups = { building: [], enemy: [], terrain: [] };
    for (const card of cards) (groups[card.kind] || groups.terrain).push(card);
    let back = 0;
    const handMax = this.stats.handMax;
    for (const kind of ["building", "enemy", "terrain"]) {
      for (const card of groups[kind]) {
        const spot = this.pickSpot(kind);
        if (spot) {
          spot.card = card;
          spot.pulse = 1;
          // 巢穴要重建刷新计时，否则换区后这格的 herd 为空、永远不刷怪
          if (kind === "enemy") spot.herd = { cd: Math.max(1, card.refresh || 1), level: 0 };
        } else if (this.pile.hand.length < handMax) this.pile.hand.push(card);
        else { this.res.soul += 2; back++; }
      }
    }
    if (back) this.say(`${back} 张牌没地方放，化成灵魂`, "warn");
  }

  pickSpot(kind) {
    const free = this.cells.filter((c) => {
      if (c.card) return false;
      if (kind === "building") return c.kind === "inner";
      if (kind === "enemy") return c.kind === "outer" && c.adjPaths && c.adjPaths.length > 0;
      return c.kind === "outer";
    });
    if (!free.length) return null;
    return free[(this.rng() * free.length) | 0];
  }

  /** 当前装备的守护者定义（没有就是 null）。 */
  guardianDef() {
    const id = this.save && this.save.data && this.save.data.guardian;
    return id ? GUARDIANS[id] || null : null;
  }

  /** 当前职业的主动技能定义。 */
  get skillDef() { return SKILLS[(this.cls && this.cls.skill) || "ranger"] || SKILLS.ranger; }

  /**
   * 释放主动技能。每走完一圈充能 1 层，最多存 1 层。
   * 返回是否真的放出去了（UI 用它决定要不要播按钮反馈）。
   */
  useSkill() {
    if (this.state !== "run") return false;
    const h = this.hero;
    if (h.skillCd <= 0) return false;
    const sk = this.skillDef;
    const B = this.battle;
    const spot = B ? B : this.pathCells[h.cell];
    h.skillCd = Math.max(0, h.skillCd - 1);
    if (sk.id === "ranger") {
      h.buffHaste = sk.dur;
      if (B) {
        for (const e of B.enemies) {
          if (e.hp <= 0) continue;
          const dmg = Math.max(1, Math.round(this.s.atk * 0.55));
          e.hp -= dmg;
          e.hitT = 0.22;
          this.float(B.x, B.y, String(dmg), "#9fe8ff", 1, false);
          if (e.hp <= 0) this.killEnemy(e, B);
        }
        this.emit({ t: "volley", x: B.x, y: B.y });
      }
    } else if (sk.id === "warrior") {
      h.buffGuard = sk.dur;
      this.heal(Math.max(2, Math.round(this.s.maxHp * 0.15)), true);
    } else {
      let total = 0;
      if (B) {
        for (const e of B.enemies) {
          if (e.hp <= 0) continue;
          const dmg = Math.max(2, Math.round(8 * h.level));
          e.hp -= dmg;
          e.hitT = 0.24;
          total += dmg;
          this.float(B.x, B.y, String(dmg), "#c9a2ff", 1.1, false);
          if (e.hp <= 0) this.killEnemy(e, B);
        }
      }
      const back = total ? Math.round(total * 0.4) : Math.round(this.s.maxHp * 0.2);
      this.heal(Math.max(2, back), true);
    }
    this.emit({ t: "skill", x: spot.x, y: spot.y, skill: sk.id });
    return true;
  }

  /* -------------------------------- 属性计算 ------------------------------ */

  get stats() { return this.recalc(); }

  recalc() {
    const b = this.hero.base;
    const s = {
      maxHp: b.maxHp, atk: b.atk, armor: b.armor, aspd: b.aspd, crit: b.crit,
      regen: b.regen, lifesteal: b.lifesteal, dmgTaken: b.dmgTaken,
      dropMul: b.dropMul, handMax: b.handMax, potionMax: this.hero.potionMax + (b.potionMax || 0),
      yield: { wood: 0, stone: 0, metal: 0, soul: 0 },
    };
    // 地形卡：属性 + 相邻协同
    for (const c of this.cells) {
      const card = c.card;
      if (!card || card.kind !== "terrain") continue;
      if (card.stat) for (const k in card.stat) s[k] += card.stat[k];
      if (card.link) {
        let n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const o = this.cellAt(c.x + dx, c.y + dy);
          if (o && o.card && o.card.id === card.id) n++;
        }
        for (const k in card.link) s.yield[k] += card.link[k] * n;
      }
    }
    // 建筑
    this.buildingFx = { regenPerLoop: 0, atkPerLoop: 0, atkCap: 0, drawPerLoop: 0, blessingOptions: 0, bossPerLoop: 0, firstStrike: false, cardChance: 0, yield: { wood: 0, stone: 0, metal: 0, soul: 0 }, potionMax: 0, potionEvery: 0, volley: 0 };
    for (const c of this.cells) {
      if (!c.card || c.card.kind !== "building") continue;
      const e = c.card.effect || {};
      if (e.regenPerLoop) this.buildingFx.regenPerLoop += e.regenPerLoop;
      if (e.atkPerLoop) { this.buildingFx.atkPerLoop += e.atkPerLoop; this.buildingFx.atkCap += e.atkCap || 99; }
      if (e.drawPerLoop) this.buildingFx.drawPerLoop += e.drawPerLoop;
      if (e.blessingOptions) this.buildingFx.blessingOptions += e.blessingOptions;
      if (e.bossPerLoop) this.buildingFx.bossPerLoop += e.bossPerLoop;
      if (e.firstStrike) this.buildingFx.firstStrike = true;
      if (e.cardChance) this.buildingFx.cardChance += e.cardChance;
      if (e.potionMax) this.buildingFx.potionMax += e.potionMax;
      if (e.potionEvery) this.buildingFx.potionEvery = Math.max(this.buildingFx.potionEvery, e.potionEvery);
      if (e.volley) this.buildingFx.volley += e.volley;
      if (e.yield) for (const k in e.yield) this.buildingFx.yield[k] += e.yield[k];
    }
    s.potionMax += this.buildingFx.potionMax;
    this.hero.firstStrike = this.buildingFx.firstStrike;
    // 装备
    for (const slot in this.hero.gear) {
      const g = this.hero.gear[slot];
      if (!g) continue;
      const st = g.stats || {};
      for (const k in st) {
        if (k === "yield") { for (const r in st.yield) s.yield[r] += st.yield[r]; }
        else s[k] = (s[k] || 0) + st[k];
      }
    }
    // 地形产出
    for (const c of this.cells) {
      if (c.card && c.card.kind === "terrain" && c.card.yield) {
        for (const k in c.card.yield) s.yield[k] += c.card.yield[k];
      }
    }
    // 建筑产出
    for (const k in s.yield) s.yield[k] += this.buildingFx.yield[k] || 0;
    // 守护者（局外只能带一个）
    const gd = this.guardianDef();
    if (gd && gd.bonus) {
      const bo = gd.bonus;
      for (const k of ["maxHp", "atk", "armor", "aspd", "crit", "regen", "lifesteal"]) {
        if (typeof bo[k] === "number") s[k] += bo[k];
      }
      if (typeof bo.dmgTaken === "number") s.dmgTaken += bo.dmgTaken;
      if (bo.yield) for (const k in bo.yield) s.yield[k] += bo.yield[k];
    }
    // 铁匠铺成长
    s.atk += this.hero.forgeAtk;
    s.aspd = clamp(s.aspd, 0.35, 3.2);
    s.crit = clamp(s.crit, 0, 0.85);
    s.dmgTaken = clamp(s.dmgTaken, -0.6, 0.6);
    s.maxHp = Math.max(20, Math.round(s.maxHp));
    // 生命值跟随上限
    const old = this._maxHp || s.maxHp;
    if (s.maxHp > old) this.hero.hp += s.maxHp - old;
    this.hero.hp = Math.min(this.hero.hp, s.maxHp);
    this._maxHp = s.maxHp;
    this.s = s;
    return s;
  }

  /* -------------------------------- 主循环 -------------------------------- */

  update(dt) {
    dt = Math.min(dt, 0.05);
    if (this.state !== "run") return;
    this.time += dt;
    this.updateFloats(dt);
    if (this.battle) { this.updateBattle(dt); return; }
    this.updateWalk(dt);
  }

  updateFloats(dt) {
    const h = this.hero;
    if (h.buffHaste > 0) h.buffHaste = Math.max(0, h.buffHaste - dt);
    if (h.buffGuard > 0) h.buffGuard = Math.max(0, h.buffGuard - dt);
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.t += dt;
      
      if (f.t >= f.life) this.floats.splice(i, 1);
    }
  }

  updateWalk(dt) {
    const h = this.hero;
    if (h.wait > 0) { h.wait -= dt; return; }
    if (!h.walking) {
      const node = this.pathCells[h.cell];
      if (node.guard) { this.startBattle(h.cell, node.guard); return; }
      h.walking = true;
      h.walkT = 0;
      const next = this.pathCells[(h.cell + 1) % this.pathCells.length];
      h.face = next.x > node.x ? 1 : next.x < node.x ? -1 : h.face;
      return;
    }
    h.walkT += dt / this.moveTime;
    if (h.walkT >= 1) {
      h.walkT = 0;
      h.walking = false;
      h.cell = (h.cell + 1) % this.pathCells.length;
      const node = this.pathCells[h.cell];
      if (h.cell === 0) this.finishLoop();
      if (node.guard) { this.startBattle(h.cell, node.guard); return; }
      h.wait = 0.06;
    }
  }

  posOf(cellIdx) {
    const h = this.hero;
    const a = this.pathCells[cellIdx];
    const b = this.pathCells[(cellIdx + 1) % this.pathCells.length];
    const t = h.walking && h.cell === cellIdx ? h.walkT : 0;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  /* -------------------------------- 圈结算 -------------------------------- */

  finishLoop() {
    this.loop++;
    this.night = this.loop % 2 === 0;
    // 主动技能充能：每圈一层，最多存一层
    this.hero.skillCd = Math.min(1, this.hero.skillCd + 1);
    const log = { wood: 0, stone: 0, metal: 0, soul: 0 };
    // 资源产出
    for (const k in log) {
      const v = Math.round((this.s.yield[k] || 0) * (this.night ? 1.2 : 1));
      log[k] = v;
      this.res[k] += v;
    }
    // 地形自损 / 回复
    let drain = 0;
    for (const c of this.cells) {
      if (c.card && c.card.kind === "terrain" && c.card.selfDrain) drain += c.card.selfDrain;
      if (c.card && c.card.kind === "terrain" && c.card.regen) this.heal(c.card.regen, false);
    }
    if (drain) this.hurt(drain, true);
    if (this.state !== "run") return;
    const regen = this.s.regen + this.buildingFx.regenPerLoop;
    if (regen) this.heal(regen, false);
    // 铁匠铺成长
    if (this.buildingFx.atkPerLoop) {
      this.hero.forgeAtk = Math.min(this.buildingFx.atkCap, this.hero.forgeAtk + this.buildingFx.atkPerLoop);
      this.recalc();
    }
    // 抽卡（职业被动：术士每圈多抽一张）
    this.draw(1 + this.buildingFx.drawPerLoop + (this.cls.drawBonus || 0), true);
    if (this.buildingFx.cardChance && this.rng() < this.buildingFx.cardChance) this.grantCard();
    // 巢穴刷新
    for (const c of this.cells) {
      if (!c.herd) continue;
      c.herd.cd--;
      if (c.herd.cd > 0) continue;
      if (this.spawnHerd(c)) c.herd.cd = c.card.refresh;
      else c.herd.cd = 1;
    }
    // 墓地 / 每圈刷怪地形
    for (const c of this.cells) {
      if (c.card && c.card.spawnEvery) {
        this.spawnExtra(c, c.card.spawnEvery.mob, c.card.spawnEvery.n);
      }
    }
    // 神龛补药
    if (this.buildingFx.potionEvery && this.loop % this.buildingFx.potionEvery === 0) {
      if (this.hero.potions < this.s.potionMax) {
        this.hero.potions++;
        this.emit({ t: "potion", x: 3, y: 3 });
        this.say("神龛补了一瓶药水", "good");
      }
    }
    // Boss 进度
    if (!this.boss.active && !this.boss.defeated) {
      this.boss.progress += 1 + this.buildingFx.bossPerLoop;
      if (this.boss.progress >= this.boss.needed) {
        this.boss.progress = this.boss.needed;
        this.summonBoss();
      }
    }
    this.emit({ t: "loop", loop: this.loop, night: this.night, log });
    this.say(`第 ${this.loop} 圈 · ${this.night ? "夜" : "昼"}`, this.night ? "night" : "");
  }

  summonBoss() {
    const bossDef = BOSSES[this.region.boss];
    let idx = 3;
    if (this.pathCells[idx].guard) {
      for (let i = 1; i < this.pathCells.length; i++) {
        if (!this.pathCells[i].guard) { idx = i; break; }
      }
    }
    this.boss.active = true;
    this.boss.cell = idx;
    this.pathCells[idx].guard = {
      boss: true, def: bossDef, mobs: [{ id: bossDef.id, level: 1 + this.phase * 2 }],
      loot: {}, host: null, x: this.pathCells[idx].x, y: this.pathCells[idx].y,
    };
    this.emit({ t: "boss", x: this.pathCells[idx].x, y: this.pathCells[idx].y, name: bossDef.name });
    this.say(`${bossDef.name} 出现在环路上！`, "bad");
  }

  /* -------------------------------- 巢穴/刷怪 ------------------------------ */

  spawnHerd(cell) {
    if (!cell.card || !cell.card.mobs) return false;
    const spots = cell.adjPaths.map((i) => this.pathCells[i]).filter((p) => !p.guard);
    if (!spots.length) return false;
    const spot = spots[(this.rng() * spots.length) | 0];
    const lvl = 1 + this.phase * 3 + Math.floor(this.loop / 3) + (cell.herd.level || 0);
    const mobs = [];
    for (const g of cell.card.mobs) for (let i = 0; i < g.n; i++) mobs.push({ id: g.id, level: lvl });
    spot.guard = {
      mobs, loot: { ...(cell.card.loot || {}) }, elite: !!cell.card.elite,
      host: { x: cell.x, y: cell.y }, x: spot.x, y: spot.y,
    };
    cell.herd.level = Math.min(3, (cell.herd.level || 0) + 1);
    spot.pulse = 1;
    this.emit({ t: "spawn", x: spot.x, y: spot.y });
    return true;
  }

  spawnExtra(cell, mobId, n) {
    const spots = cell.adjPaths.map((i) => this.pathCells[i]).filter((p) => !p.guard);
    if (!spots.length) return;
    const spot = spots[(this.rng() * spots.length) | 0];
    const lvl = 1 + this.phase * 3 + Math.floor(this.loop / 4);
    spot.guard = {
      mobs: Array.from({ length: n }, () => ({ id: mobId, level: lvl })),
      loot: { soul: 1 }, host: { x: cell.x, y: cell.y }, x: spot.x, y: spot.y,
    };
  }

  /* -------------------------------- 战斗 ---------------------------------- */

  startBattle(cellIdx, guard) {
    const node = this.pathCells[cellIdx];
    const enemies = guard.mobs.map((m, i) => {
      const base = guard.boss ? BOSSES[guard.def.id] : MOBS[m.id];
      if (!base) return null;
      const lvl = m.level || 1;
      const hpMul = guard.boss ? 1 : 1 + 0.14 * (lvl - 1);
      const atkMul = guard.boss ? 1 : 1 + 0.09 * (lvl - 1);
      const hp = Math.round(base.hp * hpMul);
      return {
        id: m.id, name: base.name, boss: !!guard.boss, elite: !!base.elite || !!guard.elite,
        maxHp: hp, hp, atk: base.atk * atkMul, armor: base.armor || 0,
        aspd: base.aspd, pierce: !!base.pierce, size: base.size || 14, color: base.color,
        xp: base.xp, level: lvl, cd: 0.7 + i * 0.22, hitT: 0, dead: false,
        slot: i, skills: base.skills || [], skillT: 3, summonCount: 0,
      };
    }).filter(Boolean);
    this.battle = {
      cell: cellIdx, x: node.x, y: node.y, enemies, t: 0, heroCd: 0.55,
      hitStop: 0, shake: 0, over: 0, target: 0,
    };
    // 首领战前补一口血、灌满药水，把"打不过"变成"打得艰难"
    if (guard.boss) {
      this.hero.hp = Math.min(this.s.maxHp, this.hero.hp + Math.round(this.s.maxHp * 0.15));
      this.hero.potions = this.s.potionMax;
      this.battle.heroCd = 0.3;
    }
    if (this.hero.firstStrike) {
      this.battle.heroCd = 0.05;
      for (const e of enemies) { e.hp -= 3; e.hitT = 0.2; }
      this.emit({ t: "volley", x: node.x, y: node.y });
    }
    this.emit({ t: "engage", x: node.x, y: node.y, boss: !!guard.boss });
    if (guard.boss) this.emit({ t: "bossstart", x: node.x, y: node.y });
  }

  updateBattle(dt) {
    const B = this.battle;
    B.t += dt;
    if (B.hitStop > 0) B.hitStop -= dt;
    if (B.shake > 0) B.shake = Math.max(0, B.shake - dt);
    for (const e of B.enemies) if (e.hitT > 0) e.hitT -= dt;
    if (B.over > 0) {
      B.over -= dt;
      if (B.over <= 0) this.endBattle();
      return;
    }
    let alive = B.enemies.filter((e) => e.hp > 0);
    if (!alive.length) {
      B.over = 0.55;
      return;
    }
    // 英雄攻击
    B.heroCd -= dt;
    if (B.heroCd <= 0) {
      const target = alive.reduce((a, b) => (b.hp < a.hp ? b : a), alive[0]);
      let dmg = this.s.atk * (0.9 + this.rng() * 0.2);
      const crit = this.rng() < this.s.crit;
      if (crit) dmg *= 2;
      dmg = Math.max(1, dmg - target.armor * 0.6);
      dmg = Math.round(dmg);
      target.hp -= dmg;
      target.hitT = 0.22;
      B.heroCd = 1 / Math.max(0.4, this.s.aspd * (this.hero.buffHaste > 0 ? 2 : 1));
      this.hero.face = 1;
      this.emit({ t: "hit", x: B.x, y: B.y, dmg, crit, who: "enemy", target: target.slot });
      if (this.s.lifesteal) this.heal(Math.max(1, Math.round(dmg * this.s.lifesteal)), true);
      this.float(B.x, B.y, String(dmg), crit ? "#ffd76a" : "#f4f4f0", crit ? 1.35 : 1, crit);
      if (target.hp <= 0) this.killEnemy(target, B);
      else this.emit({ t: "swing", x: B.x, y: B.y });
    }
    if (B.over > 0) return;
    // 敌人攻击
    for (const e of B.enemies) {
      if (e.hp <= 0) continue;
      e.cd -= dt;
      // Boss 技能
      if (e.boss && e.skills.length) {
        e.skillT -= dt;
        if (e.skillT <= 0) {
          const sk = e.skills[0];
          e.skillT = sk.every;
          this.useBossSkill(e, sk, B);
        }
      }
      if (e.cd <= 0) {
        e.cd = 1 / Math.max(0.4, e.aspd);
        let dmg = e.atk * (0.9 + this.rng() * 0.2);
        if (this.night) dmg *= 1.1;
        if (e.pierce) dmg = Math.max(1, dmg);
        else dmg = Math.max(1, dmg - this.s.armor);
        dmg *= 1 - this.s.dmgTaken;
        if (this.hero.buffGuard > 0) dmg *= 0.4;
        dmg = Math.round(dmg);
        this.hurt(dmg, false, B.x, B.y);
        if (this.state !== "run") return;
        B.shake = 0.18;
      }
    }
  }

  useBossSkill(e, sk, B) {
    if (sk.type === "heavy") {
      const dmg = Math.round(e.atk * sk.mul);
      this.hurt(dmg, false, B.x, B.y);
      this.emit({ t: "heavy", x: B.x, y: B.y });
      B.shake = 0.32;
      this.float(B.x, B.y, "SMASH", "#ff9a6a", 1.1, true);
    } else if (sk.type === "summon") {
      if (e.summonCount >= 2) return;
      e.summonCount++;
      const base = MOBS[sk.mob];
      const m = {
        id: sk.mob, name: base.name, boss: false, elite: false,
        maxHp: base.hp, hp: base.hp, atk: base.atk, armor: base.armor || 0,
        aspd: base.aspd, pierce: false, size: base.size, color: base.color,
        xp: base.xp, level: 1, cd: 1.4, hitT: 0, dead: false,
        slot: B.enemies.length, skills: [], skillT: 99, summonCount: 0,
      };
      B.enemies.push(m);
      this.emit({ t: "summon", x: B.x, y: B.y });
      this.say("巨灵召来一具骷髅", "bad");
    } else if (sk.type === "heal") {
      const amt = Math.round(e.maxHp * sk.pct);
      e.hp = Math.min(e.maxHp, e.hp + amt);
      this.float(B.x, B.y, "+" + amt, "#8fe08f", 0.9, false);
      this.emit({ t: "heal", x: B.x, y: B.y });
    }
  }

  killEnemy(e, B) {
    e.hp = 0;
    this.kills++;
    this.emit({ t: "kill", x: B.x, y: B.y, boss: e.boss, slot: e.slot });
    const guard = this.pathCells[B.cell].guard;
    const loot = guard && guard.loot ? guard.loot : {};
    const mul = 1 + this.s.dropMul;
    let any = false;
    for (const k in loot) {
      const n = Math.max(1, Math.round(loot[k] * mul * (this.night ? 1.2 : 1)));
      this.res[k] += n; any = true;
      this.float(B.x, B.y, "+" + n + " " + (RES_EN[k] || ""), "#e8d8a0", 0.9, false, 0.6);
    }
    if (any) this.emit({ t: "loot", x: B.x, y: B.y });
    // 击杀回血：让连续作战可持续，而不是被小怪慢慢磨死
    const healBy = e.boss ? 10 : e.elite ? 4 : 1;
    if (this.hero.hp < this.s.maxHp) this.heal(healBy, true);
    // 经验
    this.gainXp(e.xp);
    // 掉落装备/卡
    const elite = e.elite || e.boss;
    if (e.boss) {
      this.rollGear(true, 2);
      this.grantCard(RARE_DECK);
      for (const k in this.res) this.res[k] += 12;
      this.float(B.x, B.y, "+12 ALL", "#ffd76a", 1, false, 0.7);
    } else if (elite) {
      if (this.rng() < 0.85) this.rollGear(true, 1);
      if (this.rng() < 0.4) this.grantCard(RARE_DECK);
    } else {
      if (this.rng() < 0.05) this.rollGear(false, 0);
      if (this.rng() < 0.07) this.grantCard();
    }
    if (this.boss && e.boss) {
      this.boss.defeated = true;
      this.boss.active = false;
    }
  }

  endBattle() {
    const B = this.battle;
    const guard = this.pathCells[B.cell].guard;
    const wasBoss = !!(guard && guard.boss);
    this.pathCells[B.cell].guard = null;
    this.battle = null;
    this.hero.wait = 0.4;
    if (wasBoss) {
      this.pathCells.forEach((c) => { c.guard = null; });
      this.hero.hp = Math.min(this.s.maxHp, this.hero.hp + Math.round(this.s.maxHp * 0.15));
      this.emit({ t: "clear", phase: this.phase });
      this.state = "clear";
      this.result = this.makeResult(this.phase >= REGIONS.length - 1 ? "win" : "clear");
      if (this.phase >= REGIONS.length - 1) { this.state = "win"; this.result.win = true; }
      this.settle();
      return;
    }
    this.emit({ t: "battle-end", x: B.x, y: B.y });
  }

  /* -------------------------------- 伤害/治疗 ----------------------------- */

  hurt(dmg, silent, x, y) {
    if (this.state !== "run") return;
    dmg = Math.max(1, Math.round(dmg));
    this.hero.hp -= dmg;
    if (!silent && x !== undefined) {
      this.float(x, y, "-" + dmg, "#f06a6a", 1.1, false, 0.45);
      this.emit({ t: "hurt", x, y, dmg });
    }
    if (this.hero.hp <= 0) {
      if (this.hero.potions > 0) {
        this.hero.potions--;
        this.hero.hp = Math.round(this.s.maxHp * 0.35);
        this.emit({ t: "potion", x: this.battle ? this.battle.x : this.pathCells[this.hero.cell].x, y: this.battle ? this.battle.y : this.pathCells[this.hero.cell].y });
        this.float(this.battle ? this.battle.x : 3, this.battle ? this.battle.y : 3, "POTION", "#8fe0b0", 1, false);
        this.say("灌下药水，勉强站住", "good");
      } else {
        this.hero.hp = 0;
        this.die();
      }
    }
  }

  heal(n, inBattle) {
    if (this.state !== "run") return;
    const before = this.hero.hp;
    this.hero.hp = Math.min(this.s.maxHp, this.hero.hp + n);
    const got = this.hero.hp - before;
    if (got > 0 && inBattle) {
      const p = this.battle ? { x: this.battle.x, y: this.battle.y } : { x: 3, y: 3 };
      this.float(p.x, p.y, "+" + got, "#8fe08f", 0.9, false, 0.5);
      this.emit({ t: "heal", x: p.x, y: p.y });
    }
  }

  die() {
    this.state = "over";
    this.battle = null;
    this.result = this.makeResult("dead");
    this.emit({ t: "death", x: this.pathCells[this.hero.cell].x, y: this.pathCells[this.hero.cell].y });
    this.settle();
  }

  /* -------------------------------- 经验/卡牌 ----------------------------- */

  gainXp(n) {
    this.hero.xp += n;
    while (this.hero.xp >= this.hero.xpNext) {
      this.hero.xp -= this.hero.xpNext;
      this.hero.level++;
      this.hero.xpNext = 22 + (this.hero.level - 1) * 14;
      this.emit({ t: "levelup", x: this.battle ? this.battle.x : this.pathCells[this.hero.cell].x, y: this.battle ? this.battle.y : this.pathCells[this.hero.cell].y });
      this.hero.hp = Math.min(this.s.maxHp, this.hero.hp + 8);
      this.queueLevelUp();
    }
  }

  queueLevelUp() {
    const n = this.blessingOptions + this.buildingFx.blessingOptions;
    let pool = BLESSINGS.filter((b) => !this.hero.blessings.includes(b.id));
    if (!pool.length) pool = BLESSINGS;
    const picks = [];
    const used = new Set();
    while (picks.length < n && picks.length < pool.length) {
      const b = pool[(this.rng() * pool.length) | 0];
      if (used.has(b.id)) continue;
      used.add(b.id);
      picks.push(b);
    }
    this.pendingLevel = picks;
    if (this.state === "run") this.state = "levelup";
  }

  pickBlessing(id) {
    const b = BLESSINGS.find((x) => x.id === id);
    if (!b) return;
    this.hero.blessings.push(id);
    b.apply(this.hero, this);
    this.recalc();
    if (id === "potion") this.hero.potions = this.s.potionMax;
    this.hero.hp = Math.min(this.s.maxHp, this.hero.hp + 4);
    this.recalc();
    this.emit({ t: "blessing", id });
    this.state = "run";
    this.pendingLevel = null;
    this.hero.wait = 0.15;
  }

  draw(n, force) {
    for (let i = 0; i < n; i++) {
      if (this.pile.hand.length >= this.s.handMax) {
        this.res.soul += 2;
        this.emit({ t: "overflow" });
        this.say("手牌已满，溢出的卡化作 2 灵魂", "");
        continue;
      }
      if (!this.pile.draw.length) {
        if (!this.pile.discard.length) return;
        this.pile.draw = shuffle(this.pile.discard, this.rng);
        this.pile.discard = [];
      }
      this.pile.hand.push(this.pile.draw.pop());
    }
  }

  grantCard(pool) {
    if (this.pile.hand.length >= this.s.handMax) { this.res.soul += 2; return; }
    const ids = pool || RARE_DECK;
    const id = ids[(this.rng() * ids.length) | 0];
    const card = CARDS[id];
    if (card) {
      this.pile.hand.push(card);
      this.emit({ t: "card", card: id });
      this.say(`获得卡牌：${card.name}`, "good");
    }
  }

  /* -------------------------------- 出牌 ---------------------------------- */

  canPlace(handIdx, x, y) {
    const card = this.pile.hand[handIdx];
    if (!card) return { ok: false, msg: "没有这张卡" };
    const c = this.cellAt(x, y);
    if (!c) return { ok: false, msg: "超出地图" };
    if (c.card) return { ok: false, msg: "这块地已经有东西了" };
    if (card.kind === "building") {
      if (c.kind !== "inner") return { ok: false, msg: "建筑只能放在中央的石台上" };
    } else {
      if (c.kind !== "outer") return { ok: false, msg: "地形与巢穴只能放在外圈" };
      if (card.kind === "enemy" && !c.adjPaths.length) return { ok: false, msg: "巢穴必须挨着环路" };
    }
    return { ok: true };
  }

  playCard(handIdx, x, y) {
    const chk = this.canPlace(handIdx, x, y);
    if (!chk.ok) { this.say(chk.msg, "bad"); return false; }
    if (this.state !== "run") return false;
    const card = this.pile.hand.splice(handIdx, 1)[0];
    const c = this.cellAt(x, y);
    c.card = card;
    c.pulse = 1;
    this.pile.discard.push(card);
    this.recalc();
    if (card.kind === "enemy") {
      c.herd = { cd: card.refresh, level: 0 };
      this.spawnHerd(c);
      c.pulse = 1;
    }
    this.emit({ t: card.kind === "building" ? "build" : "place", x, y, card: card.id, kind: card.kind });
    this.say(`放置：${card.name}`, "good");
    return true;
  }

  discardCard(handIdx) {
    const card = this.pile.hand[handIdx];
    if (!card) return false;
    this.pile.hand.splice(handIdx, 1);
    this.pile.discard.push(card);
    this.res.soul += 1;
    this.emit({ t: "discard", card: card.id });
    this.say(`分解 ${card.name}，+1 灵魂`, "");
    return true;
  }

  /* -------------------------------- 装备 ---------------------------------- */

  rollGear(elite, bonusTier) {
    const slots = ["weapon", "armor", "trinket"];
    const slot = slots[(this.rng() * slots.length) | 0];
    const tierMax = clamp(1 + this.phase + (elite ? 1 : 0) + (bonusTier || 0), 1, 5);
    const arch = GEAR[slot][(this.rng() * tierMax) | 0];
    const qRoll = this.rng() + (elite ? 0.25 : 0) + (bonusTier ? 0.2 : 0);
    let qi = qRoll > 0.92 ? 3 : qRoll > 0.75 ? 2 : qRoll > 0.45 ? 1 : 0;
    if (this.phase === 2) qi = Math.min(3, qi + 1);
    const q = QUALITIES[qi];
    const stats = {};
    for (const k in arch) {
      if (k === "id" || k === "name") continue;
      if (k === "yield") stats.yield = { ...arch.yield };
      else if (typeof arch[k] === "number") {
        let v = arch[k] * q.mul;
        if (k === "aspd" || k === "crit" || k === "lifesteal" || k === "dmgTaken") v = round1(v * 100) / 100;
        else v = Math.max(1, Math.round(v));
        stats[k] = v;
      }
    }
    const gear = { slot, id: arch.id, name: q.name + arch.name, quality: qi, tier: tierMax, stats };
    const cur = this.hero.gear[slot];
    const score = (g) => {
      if (!g) return -1;
      const s = g.stats;
      return (s.atk || 0) * 2.2 + (s.armor || 0) * 2 + (s.maxHp || 0) * 0.4 +
        (s.aspd || 0) * 26 + (s.crit || 0) * 160 + (s.regen || 0) * 3 +
        (s.lifesteal || 0) * 130 + (s.dmgTaken || 0) * -120 + (s.yield ? 4 : 0);
    };
    const better = score(gear) > score(cur);
    if (better) {
      this.hero.gear[slot] = gear;
      if (cur) this.res[["wood", "stone", "metal", "soul"][cur.quality]] += QUALITIES[cur.quality].res;
      this.recalc();
      this.hero.hp = Math.min(this.s.maxHp, this.hero.hp);
      this.emit({ t: "gear", gear });
      this.say(`换上新${slot === "weapon" ? "武器" : slot === "armor" ? "护甲" : "饰品"}：${gear.name}`, "good");
    } else {
      this.res.soul += 1;
      this.emit({ t: "gear-junk" });
    }
    return gear;
  }

  /* -------------------------------- 结算 ---------------------------------- */

  makeResult(kind) {
    return {
      kind, win: false, phase: this.phase, phaseName: this.region.name,
      loop: this.loop, kills: this.kills, level: this.hero.level,
      res: { ...this.res }, time: Math.round(this.time),
      reached: this.phase,
      guardian: kind === "clear" || kind === "win" ? this.regionGuardianId() : null,
    };
  }

  /** 本区域对应的守护者 id（击败该区域首领后解锁）。 */
  regionGuardianId() {
    const g = Object.values(GUARDIANS).find((x) => x.region === this.phase);
    return g ? g.id : null;
  }

  settle() {
    if (this.settled) return;
    this.settled = true;
    if (this.save) this.save.settle(this.result || this.makeResult("dead"));
  }

  endRun(win) {
    if (this.state === "win" || this.state === "over") return;
    this.state = win ? "win" : "over";
    this.result = this.makeResult(win ? "win" : "dead");
    this.result.win = win;
    this.settle();
  }

  /* -------------------------------- 杂项 ---------------------------------- */

  float(x, y, text, color, scale, crit, delay) {
    this.floats.push({
      x, y, text, color, scale: scale || 1, t: -(delay || 0), life: 0.9, vy: crit ? 26 : 20, crit: !!crit,
    });
  }

  emit(e) { this.events.push(e); }

  say(text, tone) { this.emit({ t: "say", text, tone: tone || "" }); }

  cellCenter(x, y) { return { x, y }; }
}






