// 局外存档：营地重建 + 资源 + 战绩。纯 localStorage，读写异常一律吞掉。
import { CAMP, CLASSES, DEFAULT_CLASS, GUARDIANS } from "./content.js";

const KEY = "looprogue.save.v1";

const blankRes = () => ({ wood: 0, stone: 0, metal: 0, soul: 0 });

function blank() {
  return {
    res: blankRes(),
    camp: { forge: 0, wall: 0, anvil: 0, garden: 0, library: 0, shrine: 0 },
    best: { phase: 0, loop: 0 },
    cls: DEFAULT_CLASS,
    unlocked: [DEFAULT_CLASS],
    guardians: [],
    guardian: null,
    runs: 0,
    wins: 0,
    kills: 0,
    seen: [],
    muted: false,
  };
}

export class Save {
  constructor() {
    this.data = blank();
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const o = JSON.parse(raw);
      const d = this.data;
      if (o.res) Object.assign(d.res, o.res);
      if (o.camp) Object.assign(d.camp, o.camp);
      if (o.best) Object.assign(d.best, o.best);
      for (const k of ["runs", "wins", "kills"]) if (typeof o[k] === "number") d[k] = o[k];
      if (Array.isArray(o.seen)) d.seen = o.seen.slice();
      d.muted = !!o.muted;
      if (typeof o.cls === "string" && CLASSES[o.cls]) d.cls = o.cls;
      if (Array.isArray(o.unlocked)) d.unlocked = o.unlocked.filter((id) => CLASSES[id]);
      if (!d.unlocked.includes(DEFAULT_CLASS)) d.unlocked.push(DEFAULT_CLASS);
      if (!d.unlocked.includes(d.cls)) d.cls = DEFAULT_CLASS;
      if (Array.isArray(o.guardians)) d.guardians = o.guardians.filter((id) => GUARDIANS[id]);
      if (typeof o.guardian === "string" && d.guardians.includes(o.guardian)) d.guardian = o.guardian;
      else if (d.guardian && !d.guardians.includes(d.guardian)) d.guardian = null;
    } catch (e) { /* 存档坏了就当新档 */ }
  }

  flush() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* 隐私模式 */ }
  }

  /** 一局结束：把局内资源存进营地，刷新最好成绩。 */
  settle(res) {
    const d = this.data;
    d.runs++;
    if (res.win || res.kind === "win") d.wins++;
    d.kills += res.kills || 0;
    for (const k of Object.keys(d.res)) {
      d.res[k] += (res.res && res.res[k]) || 0;
    }
    const bp = res.phase || 0, bl = res.loop || 0;
    if (bp > d.best.phase || (bp === d.best.phase && bl > d.best.loop)) {
      d.best.phase = bp;
      d.best.loop = bl;
    }
    for (const id of res.seen || []) if (!d.seen.includes(id)) d.seen.push(id);
    this.flush();
  }

  /* ------------------------------ 营地建筑 ------------------------------ */
  level(id) { return this.data.camp[id] || 0; }

  /** 下一级费用；满级返回 null。 */
  cost(id) {
    const def = CAMP.find((c) => c.id === id);
    if (!def) return null;
    const lv = this.level(id);
    const next = def.levels[lv];
    return next ? next.cost : null;
  }

  maxed(id) { return this.cost(id) === null; }

  canBuy(id) {
    const cost = this.cost(id);
    if (!cost) return false;
    for (const k in cost) if ((this.data.res[k] || 0) < cost[k]) return false;
    return true;
  }

  buy(id) {
    const cost = this.cost(id);
    if (!cost || !this.canBuy(id)) return false;
    for (const k in cost) this.data.res[k] -= cost[k];
    this.data.camp[id] = this.level(id) + 1;
    this.flush();
    return true;
  }

  addRes(pack) {
    for (const k in pack) this.data.res[k] = (this.data.res[k] || 0) + pack[k];
    this.flush();
  }

  /* -------------------------------- 职业 -------------------------------- */
  hasClass(id) { return this.data.unlocked.includes(id); }

  classCost(id) {
    const def = CLASSES[id];
    if (!def) return null;
    return def.cost || 0;
  }

  canUnlockClass(id) {
    if (this.hasClass(id)) return false;
    return (this.data.res.soul || 0) >= this.classCost(id);
  }

  unlockClass(id) {
    if (!this.canUnlockClass(id)) return false;
    this.data.res.soul -= this.classCost(id);
    this.data.unlocked.push(id);
    this.data.cls = id;
    this.flush();
    return true;
  }

  pickClass(id) {
    if (!this.hasClass(id)) return false;
    this.data.cls = id;
    this.flush();
    return true;
  }

  /* -------------------------------- 守护者 ------------------------------ */
  hasGuardian(id) { return this.data.guardians.includes(id); }

  /** 击败某区域首领后解锁对应守护者，返回新解锁的 id（已解锁则 null）。 */
  unlockGuardian(id) {
    if (!GUARDIANS[id] || this.hasGuardian(id)) return null;
    this.data.guardians.push(id);
    if (!this.data.guardian) this.data.guardian = id;
    this.flush();
    return id;
  }

  pickGuardian(id) {
    if (id && !this.hasGuardian(id)) return false;
    this.data.guardian = id || null;
    this.flush();
    return true;
  }

  /** 已见过的卡牌（图鉴/掉落权重可用）。 */
  hasSeen(id) { return this.data.seen.includes(id); }

  markSeen(id) {
    if (!this.data.seen.includes(id)) {
      this.data.seen.push(id);
      this.flush();
    }
  }

  reset() {
    this.data = blank();
    this.flush();
  }
}

