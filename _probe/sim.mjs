// 无头整局：node _probe/sim.mjs [seed]
// 断言：不抛异常、状态机自洽、资源/手牌不越界、能推进到后面区域。
import { Game } from "../src/game.js";
import { REGIONS } from "../src/content.js";

const seed = parseInt(process.argv[2] || "12345", 10);
const g = new Game({ seed });
const DT = 1 / 60;
const MAX = 60 * 12 * 60; // 12 分钟游戏时间
let played = 0;
let picks = 0;
let phases = 0;
const log = [];

for (let i = 0; i < MAX; i++) {
  g.update(DT);
  g.events.length = 0;

  if (g.state === "levelup") {
    const p = g.pendingLevel || [];
    if (!p.length) throw new Error("levelup 但没有祝福选项");
    g.pickBlessing(p[0].id);
    picks++;
  } else if (g.state === "clear") {
    if (g.phase >= REGIONS.length - 1) throw new Error("clear 却已是最后区域");
    g.startPhase(g.phase + 1, false);
    phases++;
  } else if (g.state === "over" || g.state === "win") {
    break;
  }

  if (i % 75 === 0) {
    const hand = g.pile.hand.slice();
    for (const card of hand) {
      const idx = g.pile.hand.indexOf(card);
      if (idx < 0) continue;
      let placed = false;
      for (const c of g.cells) {
        if (g.canPlace(idx, c.x, c.y).ok) {
          g.playCard(idx, c.x, c.y);
          played++;
          placed = true;
          break;
        }
      }
      if (!placed) break;
    }
  }

  // 自洽断言
  if (g.hero.hp > g.s.maxHp + 0.001) throw new Error("hp 超过上限");
  if (g.hero.hp < 0) throw new Error("hp 为负");
  for (const k in g.res) if (g.res[k] < 0) throw new Error("资源为负: " + k);
  if (g.pile.hand.length > g.s.handMax) throw new Error("手牌超上限");
  if (g.cells.length !== 49) throw new Error("格子数错误");
  if (g.pathCells.length < 12 || g.pathCells.length > 24) throw new Error("路径格数越界");
  if (i % 3600 === 0) log.push({ i, state: g.state, phase: g.phase, loop: g.loop, kills: g.kills, lv: g.hero.level });
}

const round = (v) => Math.round(v * 100) / 100;
const out = {
  seed,
  state: g.state,
  phase: g.phase,
  phaseName: g.region.name,
  loop: g.loop,
  kills: g.kills,
  level: g.hero.level,
  played,
  picks,
  phases,
  timedOut: g.state === "run",
  res: { ...g.res },
  hp: round(g.hero.hp),
  maxHp: g.s.maxHp,
  atk: round(g.s.atk),
  hand: g.pile.hand.length,
  cardsPlaced: g.cells.filter((c) => c.card).length,
  log,
};
console.log(JSON.stringify(out, null, 2));

if (g.state === "run") {
  console.error("FAIL: 12 分钟没有结束/推进（可能卡死）");
  process.exit(1);
}
console.log("OK sim");
