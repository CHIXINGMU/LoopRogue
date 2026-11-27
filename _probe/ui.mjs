// 最小 DOM 桩：不依赖浏览器，把 main.js 真正跑起来，验证界面流程与交互。
// 用法：node _probe/ui.mjs
import fs from "node:fs";
import { encodePNG } from "./png.mjs";

let pendingRAF = null;
let now = 0;

class El {
  constructor(id = "", tag = "div") {
    this.id = id;
    this.tag = tag;
    this.children = [];
    this._cls = new Set();
    this._style = { setProperty() {} };
    this.dataset = {};
    this._text = "";
    this._html = "";
    this.listeners = {};
    this.scrollLeft = 0;
    this.clientWidth = id === "stage" ? 240 : 0;
    this.clientHeight = id === "stage" ? 480 : 0;
    this.parent = null;
    this._ctx = null;
    this._lastImg = null;
  }
  get style() { return this._style; }
  set style(v) { this._style = Object.assign(this._style || { setProperty() {} }, v); }
  get classList() {
    const s = this._cls;
    return {
      add: (...c) => c.forEach((x) => s.add(x)),
      remove: (...c) => c.forEach((x) => s.delete(x)),
      contains: (c) => s.has(c),
      toggle: (c, f) => { const on = f === undefined ? !s.has(c) : !!f; on ? s.add(c) : s.delete(c); return on; },
    };
  }
  get className() { return [...this._cls].join(" "); }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v); this.children = []; }
  appendChild(c) { this.children.push(c); c.parent = this; return c; }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  dispatch(t, ev = {}) { for (const fn of this.listeners[t] || []) fn({ target: this, preventDefault() {}, ...ev }); }
  click() { this.dispatch("click"); }
  closest(sel) { return this._cls.has("card") || this.dataset.i !== undefined ? this : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 480, right: 240, bottom: 480 }; }
  getContext() {
    if (!this._ctx) {
      const el = this;
      this._ctx = {
        imageSmoothingEnabled: true,
        createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
        putImageData(img) { el._lastImg = img; },
      };
    }
    return this._ctx;
  }
}

const els = new Map();
function el(id) { if (!els.has(id)) els.set(id, new El(id)); return els.get(id); }

globalThis.window = { addEventListener() {}, AudioContext: undefined, webkitAudioContext: undefined };
globalThis.document = {
  getElementById: el,
  createElement: (tag) => new El("", tag),
  body: el("body"),
  documentElement: { style: { setProperty() {} } },
};
globalThis.location = { search: "?start=1&ff=2", href: "http://localhost/" };
globalThis.requestAnimationFrame = (fn) => { pendingRAF = fn; };
globalThis.cancelAnimationFrame = () => { pendingRAF = null; };
globalThis.innerWidth = 390;
globalThis.innerHeight = 844;

const fails = [];
const errors = [];
process.on("uncaughtException", (e) => {
  console.error("UNCAUGHT:", (e && e.stack) || e);
  errors.push(e);
  fails.push("uncaught: " + e);
});

const { preloadFx } = await import("../src/fx.js");
await preloadFx().catch(() => {});

try {
  await import("../src/main.js");
} catch (e) {
  console.error("IMPORT FAIL:", (e && e.stack) || e);
  process.exit(1);
}

const loop = window.__loop;
if (!loop) throw new Error("window.__loop 未暴露");
const R = loop.R;
const G = () => loop.game;
const cv = el("cv");
const handEl = el("hand");

function tick(n) {
  for (let i = 0; i < n; i++) {
    const fn = pendingRAF;
    if (!fn) return false;
    pendingRAF = null;
    now += 1000 / 60;
    fn(now);
  }
  return true;
}
const ui = () => document.body.dataset.ui;
const realCards = () => handEl.children.filter((c) => c.dataset.i !== undefined && !c._cls.has("empty"));

function placeOneCard() {
  const g = G();
  if (!g || g.state !== "run") return false;
  const cards = realCards();
  if (!cards.length) return false;
  handEl.dispatch("click", { target: cards[0] });
  if (!R.placement) { fails.push("选中卡牌后没有进入放置态"); return false; }
  const idx = R.placement.handIdx;
  let cell = null;
  for (const c of g.cells) if (g.canPlace(idx, c.x, c.y).ok) { cell = c; break; }
  if (!cell) {
    const idx2 = R.placement.handIdx;
    // 这张卡真的没地方放（比如内圈已满的建筑卡）：分解掉，别卡死流程
    el("op-discard").click();
    tick(2);
    // 全分解空了就补抽一张，保证后续流程还能继续测
    if (!G().pile.hand.length) G().draw(1, true);
    return true;
  }
  const pt = R.cellCenter(cell.x, cell.y);
  const before = g.cells.filter((c) => c.card).length;
  cv.dispatch("pointerdown", { clientX: pt.x, clientY: pt.y });
  if (g.cells.filter((c) => c.card).length !== before + 1) { fails.push("点击地图后卡牌没有落位"); return false; }
  if (!cell.card) fails.push("目标格子没有卡牌");
  if (R.placement) fails.push("放牌后仍处于放置态");
  return true;
}

/* 1. 开局与放牌 */
tick(60);
let g = G();
if (!g) { fails.push("没有 game 实例"); }
if (ui() !== "run") fails.push("开局 UI 不是 run，而是 " + ui());
if (!placeOneCard()) fails.push("首张卡放置失败");
tick(30);
if (!placeOneCard()) fails.push("第二张卡放置失败");

/* 2. 暂停/继续 */
el("btn-pause").click();
if (ui() !== "pause") fails.push("暂停按钮无效: " + ui());
el("btn-resume").click();
if (ui() !== "run") fails.push("继续按钮无效: " + ui());

/* 3. 跑到升级面板（边跑边铺场，接近真实玩法） */
let sawLevelUp = false;
let maxFx = 0;
let battleFrames = 0;
let battleShot = false;
const saveShot = (name) => {
  const img = el("cv")._lastImg;
  if (!img) return false;
  fs.mkdirSync("_probe/out", { recursive: true });
  fs.writeFileSync("_probe/out/" + name, encodePNG(240, 480, new Uint8ClampedArray(img.data)));
  return true;
};
for (let i = 0; i < 60 * 150; i++) {
  tick(1);
  g = G();
  if (g.battle) {
    battleFrames++;
    maxFx = Math.max(maxFx, loop.fx.count);
    if (!battleShot && loop.fx.count > 0) battleShot = saveShot("ui-battle.png");
  }
  if (i % 50 === 0 && g.state === "run") placeOneCard();
  if (g.state === "levelup") { sawLevelUp = true; break; }
  if (g.state === "over" || g.state === "win") break;
}
if (sawLevelUp) {
  tick(2);
  if (ui() !== "levelup") fails.push("升级时 UI 不是 levelup: " + ui());
  const list = el("blesslist");
  if (list.children.length < 3) fails.push("祝福选项少于 3 个: " + list.children.length);
  const first = list.children[0];
  if (first) first.click();
  tick(2);
  if (G().state !== "run") fails.push("选完祝福没有回到 run: " + G().state);
  if (ui() !== "run") fails.push("选完祝福 UI 不是 run: " + ui());
}

/* 4. 跑到结束（同样持续铺场，升级时点第一个祝福） */
let sawEnd = false;
let levelUps = 0;
for (let i = 0; i < 60 * 200; i++) {
  tick(1);
  g = G();
  if (g.state === "levelup") {
    levelUps++;
    const f = el("blesslist").children[0];
    if (f) f.click();
    continue;
  }
  if (g.state === "clear") {
    const b = el("btn-next");
    if (b) b.click();
    continue;
  }
  if (i % 50 === 0 && g.state === "run") placeOneCard();
  if (g.state === "over" || g.state === "win") { sawEnd = true; break; }
}
tick(3);
if (sawEnd) {
  if (ui() !== "end") fails.push("结束时 UI 不是 end: " + ui());
  if (!el("endtitle").textContent) fails.push("结算面板没有标题");
  /* 5. 营地 */
  el("btn-endcamp").click();
  if (ui() !== "camp") fails.push("进营地失败: " + ui());
  if (el("camplist").children.length !== 6) fails.push("营地建筑数量不是 6: " + el("camplist").children.length);
  el("btn-camp-close").click();
  if (ui() !== "end") fails.push("关闭营地没有回到 end: " + ui());
  /* 6. 再来一局 */
  el("btn-again").click();
  tick(20);
  if (G().phase !== 0 || G().loop !== 0) fails.push("重开没有重置进度");
  if (ui() !== "run") fails.push("重开后 UI 不是 run: " + ui());
}

const shot = cv._lastImg;
fs.mkdirSync("_probe/out", { recursive: true });
if (shot) fs.writeFileSync("_probe/out/ui-final.png", encodePNG(240, 480, shot.data));

// 职业：标题页应有 3 个按钮，点击后 save.data.cls 跟着变
const clsRow = el("clsrow");
const clsBtns = clsRow.children;
if (clsBtns.length !== 3) fails.push("职业按钮数量不对：" + clsBtns.length);
loop.save.data.res.soul = 999;
for (const b of clsBtns) b.click();
const clsUnlocked = loop.save.data.unlocked.length;
if (!loop.save.data.cls) fails.push("点职业按钮后没有选中职业");
if (clsUnlocked < 3) fails.push("灵魂够时没能解锁全部职业：" + clsUnlocked);

const report = {
  ui: ui(),
  state: G().state,
  phase: G().phase,
  loop: G().loop,
  kills: G().kills,
  level: G().hero.level,
  hand: G().pile.hand.length,
  cardsOnMap: G().cells.filter((c) => c.card).length,
  sawLevelUp,
  sawEnd,
  battleFrames,
  maxFx,
  campRows: el("camplist").children.length,
  classButtons: clsBtns.length,
  clsUnlocked,
  fails,
};
console.log(JSON.stringify(report, null, 2));
if (battleFrames > 120 && maxFx === 0) fails.push("战斗中没有触发任何 pixelfx 特效");
if (fails.length) { console.error("FAIL:\n- " + fails.join("\n- ")); process.exit(1); }
console.log("OK ui");
