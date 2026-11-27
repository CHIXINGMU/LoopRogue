// 无头截图：node _probe/shot.mjs [out] [seed] [秒]
// 假 canvas 只实现 Renderer 用到的 4 个成员，把帧缓冲直接写成 PNG。
import fs from "node:fs";
import { Game } from "../src/game.js";
import { Renderer } from "../src/renderer.js";
import { encodePNG } from "./png.mjs";

const out = process.argv[2] || "_probe/out/shot.png";
const seed = parseInt(process.argv[3] || "20260501", 10);
const secs = parseFloat(process.argv[4] || "45");

let last = null;
const canvas = {
  width: 240,
  height: 480,
  getContext() {
    return {
      imageSmoothingEnabled: true,
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData(img) { last = img; },
    };
  },
};

const g = new Game({ seed });
const R = new Renderer(canvas);
const DT = 1 / 60;

function bot() {
  const hand = g.pile.hand.slice();
  const order = { enemy: 0, terrain: 1, building: 2 };
  hand.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));
  for (const card of hand) {
    const idx = g.pile.hand.indexOf(card);
    if (idx < 0) continue;
    for (const c of g.cells) {
      if (g.canPlace(idx, c.x, c.y).ok) { g.playCard(idx, c.x, c.y); return; }
    }
  }
}

let t = 0;
for (let i = 0; i < Math.round(secs * 60); i++) {
  if (g.state === "run") g.update(DT);
  g.events.length = 0;
  if (g.state === "levelup") g.pickBlessing(g.pendingLevel[0].id);
  if (i % 60 === 0) bot();
  t += DT;
  if (g.state === "over" || g.state === "win") break;
}
// 让英雄处于战斗或行走中，画面更有信息
for (let i = 0; i < 30; i++) { if (g.state === "run") g.update(DT); }

R.draw(g, null, DT);
fs.mkdirSync("_probe/out", { recursive: true });
fs.writeFileSync(out, encodePNG(240, 480, last.data));
console.log(JSON.stringify({ out, state: g.state, phase: g.phase, loop: g.loop, kills: g.kills, level: g.hero.level, cells: g.cells.filter((c) => c.card).length }, null, 2));
