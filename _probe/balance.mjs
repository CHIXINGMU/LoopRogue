// 批量平衡采样：node _probe/balance.mjs [n]
// 用同一种自动出牌策略跑多个种子，看能走多远，判断前期压力是否过高。
import { Game } from "../src/game.js";
import { REGIONS } from "../src/content.js";

const N = parseInt(process.argv[2] || "24", 10);
const DT = 1 / 60;
const rows = [];

function autoPlay(g) {
  const order = { enemy: 0, terrain: 1, building: 2 };
  const cards = g.pile.hand.slice().sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));
  for (const card of cards) {
    const idx = g.pile.hand.indexOf(card);
    if (idx < 0) continue;
    for (const c of g.cells) {
      if (g.canPlace(idx, c.x, c.y).ok) { g.playCard(idx, c.x, c.y); return; }
    }
  }
}

for (let s = 1; s <= N; s++) {
  const g = new Game({ seed: s * 7919 });
  let loopAtDeath = 0, phase = 0, kills = 0, died = false, won = false;
  for (let i = 0; i < 60 * 600; i++) {
    if (g.state === "run") g.update(DT);
    g.events.length = 0;
    if (g.state === "levelup") g.pickBlessing(g.pendingLevel[0].id);
    if (g.state === "clear") g.startPhase(g.phase + 1, false);
    if (i % 60 === 0 && g.state === "run") autoPlay(g);
    if (g.state === "over") { died = true; break; }
    if (g.state === "win") { won = true; break; }
  }
  loopAtDeath = g.loop;
  phase = g.phase;
  kills = g.kills;
  rows.push({ seed: s, died, won, phase, loop: loopAtDeath, kills, lv: g.hero.level, hp: Math.round(g.hero.hp) });
}

const loops = rows.map((r) => r.loop).sort((a, b) => a - b);
const med = loops[Math.floor(loops.length / 2)];
const wins = rows.filter((r) => r.won).length;
const p1 = rows.filter((r) => r.phase === 0).length;
console.log(JSON.stringify({
  n: N,
  wins,
  diedInRegion1: p1,
  loop: { min: loops[0], median: med, max: loops[loops.length - 1], avg: +(loops.reduce((a, b) => a + b, 0) / N).toFixed(2) },
  avgKills: +(rows.reduce((a, r) => a + r.kills, 0) / N).toFixed(1),
  loopsHist: loops.reduce((m, v) => (m[v] = (m[v] || 0) + 1, m), {}),
  rows,
}, null, 2));
