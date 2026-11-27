// 界面层：HUD（DOM 中文）+ 地图（canvas）+ 手牌（DOM）+ 各种面板。
// 模拟层只吐事件，这里负责把事件翻译成音效、特效、提示。
import { Game } from "./game.js";
import { Renderer } from "./renderer.js";
import { Fx, preloadFx } from "./fx.js";
import { Save } from "./save.js";
import { CARDS, CAMP, RES_NAMES, REGIONS, BOSSES, CLASS_LIST, GUARDIAN_LIST } from "./content.js";
import { handleFx, ambientFx } from "./fxmap.js";
import { initAudio, resumeAudio, sfxEvent, uiSfx, tickAudio, setMuted, isMuted } from "./audio.js";

const $ = (id) => document.getElementById(id);
const stage = $("stage");
const cv = $("cv");

const KIND_CN = { terrain: "地形", enemy: "巢穴", building: "建筑" };
const RES_ORDER = ["wood", "stone", "metal", "soul"];
const RES_SHORT = { wood: "木", stone: "石", metal: "铁", soul: "魂" };
const SCREENS = {
  title: "scr-title", levelup: "scr-levelup", clear: "scr-clear",
  end: "scr-end", camp: "scr-camp", help: "scr-help", pause: "scr-pause",
};

const save = new Save();
const fx = new Fx();
const R = new Renderer(cv);

let game = new Game({ save, phase: 0 });
let uiState = "title";
let selCard = null;
let handSig = "";
let toastTimer = 0;
let bannerTimer = 0;
let campReturn = "title";
let audioBooted = false;

const qs = new URLSearchParams(location.search);
const FF = Math.max(1, Math.min(16, parseInt(qs.get("ff") || "1", 10) || 1));
const AUTO = qs.get("auto") === "1";
const START = qs.get("start") === "1";
if (qs.get("debug") === "1") R.debug = true;

/* ------------------------------- 尺寸/布局 ------------------------------- */
function resize() {
  const w = stage.clientWidth || 240;
  document.documentElement.style.setProperty("--u", w / 240 + "px");
}
window.addEventListener("resize", resize);
resize();

/* -------------------------------- 音频 ---------------------------------- */
function bootAudio() {
  if (audioBooted) return;
  audioBooted = true;
  initAudio();
  resumeAudio();
  setMuted(!!save.data.muted);
  $("btn-mute").textContent = isMuted() ? "×" : "♪";
}
window.addEventListener("pointerdown", bootAudio, { once: false });
window.addEventListener("keydown", bootAudio, { once: false });

/* -------------------------------- 面板 ---------------------------------- */
function setUI(s) {
  uiState = s;
  document.body.dataset.ui = s;
  for (const k in SCREENS) $(SCREENS[k]).classList.toggle("on", k === s);
  if (s !== "run") {
    selCard = null;
    R.setPlacement(null);
    hideCardOps();
  }
}

function toast(text, tone = "") {
  const el = $("toast");
  el.textContent = text;
  el.className = "on " + tone;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = tone; }, 2200);
}

function banner(text) {
  const el = $("banner");
  el.textContent = text;
  el.className = "on";
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.className = ""; }, 1300);
}

/* -------------------------------- HUD ----------------------------------- */
function refreshHud() {
  const g = game;
  const s = g.s;
  for (const k of RES_ORDER) $("r-" + k).textContent = g.res[k];
  $("r-potion").textContent = g.hero.potions;
  $("region").textContent = g.region.name + " · " + (g.phase + 1) + "/3" +
    (g.cls && g.cls.name ? " · " + g.cls.name : "");
  $("loopinfo").textContent = "第 " + (g.loop + 1) + " 圈 · " + (g.night ? "夜" : "昼");
  $("gearinfo").textContent = "攻 " + Math.round(s.atk) + " · 甲 " + Math.round(s.armor);

  const hp = Math.max(0, Math.round(g.hero.hp));
  $("hpfill").style.width = Math.max(0, Math.min(100, (hp / s.maxHp) * 100)) + "%";
  $("hptext").textContent = hp + " / " + s.maxHp;
  $("xpfill").style.width = Math.min(100, (g.hero.xp / g.hero.xpNext) * 100) + "%";

  const bb = $("bossbar");
  let boss = null;
  if (g.battle) for (const e of g.battle.enemies) if (e.boss && e.hp > 0) boss = e;
  if (boss) {
    bb.classList.remove("off");
    $("bossfill").style.width = Math.max(0, (boss.hp / boss.maxHp) * 100) + "%";
    $("bosstext").textContent = boss.name + "  " + Math.ceil(boss.hp) + " / " + boss.maxHp;
  } else if (g.boss.progress > 0 && !g.boss.defeated) {
    bb.classList.remove("off");
    $("bossfill").style.width = Math.min(100, (g.boss.progress / g.boss.needed) * 100) + "%";
    $("bosstext").textContent = "BOSS " + g.boss.progress + " / " + g.boss.needed;
  } else {
    bb.classList.add("off");
  }
  refreshSkill();
}

function refreshSkill() {
  const btn = $("skillbtn");
  if (!btn) return;
  const def = game.skillDef;
  if (!def) { btn.style.display = "none"; return; }
  const ready = game.hero.skillCd >= 1 && game.state === "run";
  btn.classList.toggle("ready", ready);
  $("sk-name").textContent = def.name;
  $("sk-icon").textContent = ready ? "»" : "·";
  $("sk-state").textContent = ready
    ? "READY"
    : "充能 " + Math.round(Math.min(1, game.hero.skillCd) * 100) + "%";
  document.body.dataset.skill = ready ? "1" : "0";
}

/* -------------------------------- 手牌 ---------------------------------- */
function renderHand() {
  const hand = game.pile.hand;
  const selIdx = selCard ? hand.indexOf(selCard) : -1;
  if (selCard && selIdx < 0) selCard = null;
  const sig = hand.map((c) => c.id).join("|") + "#" + selIdx + "/" + game.s.handMax;
  if (sig !== handSig) {
    handSig = sig;
    const box = $("hand");
    const keep = box.scrollLeft;
    box.innerHTML = "";
    hand.forEach((c, i) => {
      const el = document.createElement("div");
      el.className = "card" + (i === selIdx ? " sel" : "");
      el.style.setProperty("--cc", c.color || "#3a4150");
      el.dataset.i = i;
      el.innerHTML =
        '<div class="ct">' + (KIND_CN[c.kind] || "卡") + "</div>" +
        '<div class="cn">' + c.name + "</div>" +
        '<div class="cd">' + (c.desc || "") + "</div>" +
        '<div class="cg">' + (c.glyph || "") + "</div>";
      box.appendChild(el);
    });
    for (let i = hand.length; i < Math.min(game.s.handMax, 8); i++) {
      const el = document.createElement("div");
      el.className = "card empty";
      el.textContent = "空";
      box.appendChild(el);
    }
    box.scrollLeft = keep;
  }
  $("handhint").textContent = selCard
    ? "点地图上高亮的格子放下 · 再点卡牌取消"
    : "点卡牌，再点地图空位放置";
  R.setPlacement(selIdx >= 0 ? selIdx : null, selIdx >= 0 ? hand[selIdx] : null);
}

function selectCard(card) {
  if (!card) return;
  if (selCard === card) { selCard = null; uiSfx("click"); }
  else { selCard = card; uiSfx("pick"); }
  handSig = "";
  renderHand();
  if (selCard) showCardOps(); else hideCardOps();
}

function showCardOps() {
  $("cardops").classList.remove("off");
  document.body.dataset.sel = "1";
}
function hideCardOps() {
  $("cardops").classList.add("off");
  document.body.dataset.sel = "0";
}

/* -------------------------------- 事件 ---------------------------------- */
function onEvent(e) {
  sfxEvent(e);
  handleFx(fx, game, e);
  switch (e.t) {
    case "say":
      toast(e.text, e.tone);
      break;
    case "loop":
      banner("第 " + e.loop + " 圈 · " + (e.night ? "夜" : "昼"));
      break;
    case "phase":
      if (e.phase > 0) banner(REGIONS[e.phase].name);
      break;
    case "build":
      ambientFx(fx, game);
      break;
    default:
      break;
  }
}

/* -------------------------------- 流程 ---------------------------------- */
function newGame(phase) {
  fx.clear();
  if (fx._ambient) fx._ambient.clear();
  game = new Game({ save, phase: phase || 0 });
  selCard = null;
  handSig = "";
  R.setPlacement(null);
  hideCardOps();
  setUI("run");
  toast(game.region.intro, "");
}

function enterLevelUp() {
  const list = $("blesslist");
  list.innerHTML = "";
  const picks = game.pendingLevel || [];
  for (const b of picks) {
    const btn = document.createElement("button");
    btn.className = "bless";
    btn.innerHTML = "<b>" + b.name + "</b><span>" + b.desc + "</span>";
    btn.addEventListener("click", () => {
      uiSfx("pick");
      game.pickBlessing(b.id);
      setUI("run");
    });
    list.appendChild(btn);
  }
  setUI("levelup");
}

function enterClear() {
  const r = game.region;
  const next = REGIONS[game.phase + 1];
  $("cleartitle").textContent = r.name + " · 已肃清";
  $("cleartext").textContent = (next ? "前路是 " + next.name + "：" + next.intro : "三个区域都已走完。");
  const loot = $("clearloot");
  loot.innerHTML = "";
  for (const k of RES_ORDER) {
    const s = document.createElement("span");
    s.textContent = RES_SHORT[k] + " " + game.res[k];
    loot.appendChild(s);
  }
  const lv = document.createElement("span");
  lv.className = "up";
  lv.textContent = "等级 " + game.hero.level;
  loot.appendChild(lv);
  $("btn-next").textContent = next ? "踏入" + next.name : "完成远征";
  setUI("clear");
}

function enterEnd() {
  const res = game.result || {};
  const win = game.state === "win";
  $("endkicker").textContent = win ? "VICTORY" : "RUN OVER";
  $("endtitle").textContent = win ? "远征完成" : "远征结束";
  const stats = $("endstats");
  stats.innerHTML = "";
  const rows = [
    ["区域", (REGIONS[game.phase] || {}).name || "-"],
    ["圈数", game.loop],
    ["击杀", game.kills],
    ["等级", game.hero.level],
    ["用时", Math.floor(game.time / 60) + " 分 " + (Math.floor(game.time) % 60) + " 秒"],
    ["结局", win ? "通关" : "倒下"],
  ];
  for (const [k, v] of rows) {
    const d = document.createElement("div");
    d.innerHTML = "<span>" + k + "</span><b>" + v + "</b>";
    stats.appendChild(d);
  }
  const loot = $("endloot");
  loot.innerHTML = "";
  for (const k of RES_ORDER) {
    const s = document.createElement("span");
    s.textContent = RES_SHORT[k] + " " + ((res.res && res.res[k]) || 0);
    loot.appendChild(s);
  }
  if (res.guardian) {
    const gid = save.unlockGuardian(res.guardian);
    const def = GUARDIAN_LIST.find((x) => x.id === res.guardian);
    const row = document.createElement("span");
    row.className = "up";
    row.textContent = (gid ? "解锁守护者 " : "守护者 ") + (def ? def.name : res.guardian);
    loot.appendChild(row);
    if (gid) toast("解锁守护者 " + def.name, "good");
  }
  setUI("end");
}

function syncFromGame() {
  if (uiState === "title" || uiState === "camp" || uiState === "help" || uiState === "pause") return;
  const st = game.state;
  if (st === "levelup") { if (uiState !== "levelup") enterLevelUp(); }
  else if (st === "clear") { if (uiState !== "clear") enterClear(); }
  else if (st === "over" || st === "win") { if (uiState !== "end") enterEnd(); }
  else if (st === "run") { if (uiState !== "run") setUI("run"); }
}

/* -------------------------------- 营地 ---------------------------------- */
function renderCamp() {
  const res = $("campres");
  res.innerHTML = "";
  for (const k of RES_ORDER) {
    const s = document.createElement("span");
    s.textContent = RES_SHORT[k] + " " + (save.data.res[k] || 0);
    res.appendChild(s);
  }
  const list = $("camplist");
  list.innerHTML = "";
  for (const def of CAMP) {
    const lv = save.level(def.id);
    const cost = save.cost(def.id);
    const row = document.createElement("div");
    row.className = "camprow";
    const dots = "●".repeat(lv) + "○".repeat(def.levels.length - lv);
    const costText = cost
      ? Object.keys(cost).map((k) => RES_SHORT[k] + cost[k]).join(" ")
      : "满级";
    row.innerHTML =
      '<div><div class="cn">' + def.name + '</div><div class="clv">' + dots + "</div></div>" +
      '<div class="cd">' + def.desc + (cost ? "<br>下一级：" + def.levels[lv].text : "") + "</div>";
    const btn = document.createElement("button");
    btn.textContent = cost ? costText : "满级";
    if (!cost) btn.classList.add("max");
    else if (!save.canBuy(def.id)) btn.classList.add("cant");
    btn.addEventListener("click", () => {
      if (!cost) return;
      if (save.buy(def.id)) { uiSfx("pick"); renderCamp(); }
      else { uiSfx("deny"); toast("资源不够", "bad"); }
    });
    row.appendChild(btn);
    list.appendChild(row);
  }
  $("titlemeta").textContent =
    "远征 " + save.data.runs + " 次 · 通关 " + save.data.wins + " 次 · 最深 " +
    ((REGIONS[save.data.best.phase] || REGIONS[0]).name) + " 第 " + (save.data.best.loop + 1) + " 圈";
  renderClasses();
  renderGuardians();
}

/* -------------------------------- 职业 ---------------------------------- */
function renderClasses() {
  const row = $("clsrow");
  if (!row) return;
  row.innerHTML = "";
  for (const def of CLASS_LIST) {
    const owned = save.hasClass(def.id);
    const on = save.data.cls === def.id;
    const btn = document.createElement("button");
    btn.className = "clsbtn" + (on ? " on" : "") + (owned ? "" : " locked");
    const cost = save.classCost(def.id);
    btn.innerHTML =
      '<span class="cname">' + def.name + "</span>" +
      '<span class="cperk">' + def.perk + "</span>" +
      (owned ? "" : '<span class="ccost">魂 ' + cost + "</span>");
    btn.addEventListener("click", () => {
      bootAudio();
      if (owned) {
        if (save.pickClass(def.id)) { uiSfx("pick"); renderClasses(); }
        return;
      }
      if (save.unlockClass(def.id)) {
        uiSfx("level");
        toast("解锁 " + def.name, "good");
        renderClasses();
      } else {
        uiSfx("deny");
        toast("需要 " + cost + " 灵魂", "bad");
      }
    });
    row.appendChild(btn);
  }
}

/* -------------------------------- 守护者 -------------------------------- */
function renderGuardians() {
  const box = $("guardlist");
  if (!box) return;
  box.innerHTML = "";
  for (const def of GUARDIAN_LIST) {
    const owned = save.hasGuardian(def.id);
    const on = save.data.guardian === def.id;
    const row = document.createElement("div");
    row.className = "guardrow" + (on ? " on" : "") + (owned ? "" : " locked");
    row.innerHTML =
      '<div><div class="gn">' + def.name + "</div><div class=\"gd\">" + def.desc + "</div></div>";
    const btn = document.createElement("button");
    if (!owned) {
      const rg = REGIONS[def.region] || REGIONS[0];
      const bn = (BOSSES[rg.boss] && BOSSES[rg.boss].name) || rg.boss;
      btn.textContent = "击败" + bn + "后解锁";
      btn.disabled = true;
      btn.style.opacity = ".6";
    } else if (on) {
      btn.textContent = "已装备";
      btn.classList.add("max");
    } else {
      btn.textContent = "装备";
      btn.addEventListener("click", () => {
        bootAudio();
        save.pickGuardian(def.id);
        uiSfx("pick");
        renderGuardians();
        toast("装备 " + def.name, "good");
      });
    }
    row.appendChild(btn);
    box.appendChild(row);
  }
}

/* -------------------------------- 交互 ---------------------------------- */
function onMapPointer(e) {
  bootAudio();
  const r = cv.getBoundingClientRect();
  const sx = ((e.clientX - r.left) / r.width) * 240;
  const sy = ((e.clientY - r.top) / r.height) * 480;
  const cell = R.cellAtScreen(sx, sy);
  if (!cell) { selCard = null; handSig = ""; renderHand(); hideCardOps(); return; }
  if (!selCard) {
    const c = game.cellAt(cell.x, cell.y);
    if (c.card) toast(c.card.name + "：" + (c.card.desc || ""), "");
    return;
  }
  const idx = game.pile.hand.indexOf(selCard);
  if (idx < 0) { selCard = null; handSig = ""; renderHand(); hideCardOps(); return; }
  const chk = game.canPlace(idx, cell.x, cell.y);
  if (!chk.ok) { uiSfx("deny"); toast(chk.msg, "bad"); return; }
  const card = selCard;
  if (game.playCard(idx, cell.x, cell.y)) {
    uiSfx("drop");
    selCard = null;
    handSig = "";
    hideCardOps();
    renderHand();
    if (card.kind === "building") ambientFx(fx, game);
  }
}

function onMapMove(e) {
  const r = cv.getBoundingClientRect();
  const sx = ((e.clientX - r.left) / r.width) * 240;
  const sy = ((e.clientY - r.top) / r.height) * 480;
  R.hover = R.cellAtScreen(sx, sy);
}

cv.addEventListener("pointerdown", onMapPointer);
cv.addEventListener("pointermove", onMapMove);
cv.addEventListener("pointerleave", () => { R.hover = null; });

$("hand").addEventListener("click", (e) => {
  bootAudio();
  const el = e.target.closest(".card[data-i]");
  if (!el) return;
  selectCard(game.pile.hand[+el.dataset.i]);
});

$("op-cancel").addEventListener("click", () => {
  selCard = null;
  handSig = "";
  renderHand();
  hideCardOps();
  uiSfx("click");
});

$("op-discard").addEventListener("click", () => {
  if (!selCard) return;
  const idx = game.pile.hand.indexOf(selCard);
  if (idx < 0) return;
  game.discardCard(idx);
  selCard = null;
  handSig = "";
  renderHand();
  hideCardOps();
  uiSfx("click");
});

$("skillbtn").addEventListener("click", () => {
  bootAudio();
  if (!game.useSkill()) { uiSfx("deny"); return; }
  uiSfx("level");
  refreshSkill();
});

/* ------------------------------- 按钮绑定 -------------------------------- */
$("btn-start").addEventListener("click", () => {
  bootAudio();
  uiSfx("pick");
  newGame(0);
});
$("btn-camp").addEventListener("click", () => {
  bootAudio();
  campReturn = "title";
  renderCamp();
  setUI("camp");
});
$("btn-camp-close").addEventListener("click", () => {
  uiSfx("click");
  setUI(campReturn);
});
$("btn-help").addEventListener("click", () => { bootAudio(); setUI("help"); });
$("btn-help-close").addEventListener("click", () => setUI("title"));

$("btn-next").addEventListener("click", () => {
  uiSfx("pick");
  const next = Math.min(REGIONS.length - 1, game.phase + 1);
  game.startPhase(next, false);
  setUI("run");
});

$("btn-again").addEventListener("click", () => { uiSfx("pick"); newGame(0); });
$("btn-endcamp").addEventListener("click", () => {
  campReturn = "end";
  renderCamp();
  setUI("camp");
});

$("btn-mute").addEventListener("click", () => {
  bootAudio();
  save.data.muted = !save.data.muted;
  save.flush();
  setMuted(save.data.muted);
  $("btn-mute").textContent = isMuted() ? "×" : "♪";
  uiSfx("click");
});

$("btn-pause").addEventListener("click", () => {
  bootAudio();
  if (uiState === "run") setUI("pause");
});
$("btn-resume").addEventListener("click", () => {
  uiSfx("click");
  syncFromGame();
  if (game.state === "run") setUI("run");
});
$("btn-abandon").addEventListener("click", () => {
  game.endRun(false);
  campReturn = "end";
  syncFromGame();
});
$("btn-quit").addEventListener("click", () => {
  uiSfx("click");
  setUI("title");
  renderCamp(); // 顺便刷新标题统计
});

/* -------------------------------- 主循环 -------------------------------- */
let autoTimer = 0;

function autoPlay(dt) {
  autoTimer -= dt;
  if (autoTimer > 0) return;
  autoTimer = 1.1;
  const hand = game.pile.hand;
  const order = { enemy: 0, terrain: 1, building: 2 };
  const cards = hand.slice().sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));
  for (const card of cards) {
    const idx = hand.indexOf(card);
    for (const c of game.cells) {
      if (game.canPlace(idx, c.x, c.y).ok) {
        game.playCard(idx, c.x, c.y);
        selCard = null;
        handSig = "";
        return;
      }
    }
  }
}

let last = 0;
function frame(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  tickAudio();

  if (game && uiState === "run") {
    for (let i = 0; i < FF; i++) game.update(dt);
    if (AUTO) autoPlay(dt * FF);
  }
  if (AUTO && game) {
    // 开发用自动推进：自动选祝福、自动踏入下一区域，方便无头跑完整局
    if (game.state === "levelup" && game.pendingLevel && game.pendingLevel.length) {
      game.pickBlessing(game.pendingLevel[0].id);
    } else if (game.state === "clear") {
      game.startPhase(Math.min(REGIONS.length - 1, game.phase + 1), false);
    }
  }
  if (game) {
    if (game.events.length) {
      for (const e of game.events) onEvent(e);
      game.events.length = 0;
    }
    fx.update(dt * Math.min(FF, 3));
    R.draw(game, fx, dt);
    refreshHud();
    renderHand();
    if (uiState === "run" || uiState === "levelup" || uiState === "clear" || uiState === "end") {
      syncFromGame();
    }
  }
  requestAnimationFrame(frame);
}

/* -------------------------------- 启动 ---------------------------------- */
setUI("title");
renderCamp();
if (START) newGame(0);
const PANEL = qs.get("panel");
if (PANEL === "camp") { renderCamp(); setUI("camp"); }
else if (PANEL === "help") setUI("help");
preloadFx().then((n) => {
  if (n === 0) console.warn("pixelfx 未加载");
});
requestAnimationFrame(frame);
window.__loop = { get game() { return game; }, R, fx, save, setUI };
window.__game = window.__loop;

