// 环路形状抽查：node _probe/ring.mjs [数量]
import { mulberry32 } from "../src/game.js";
import { genRing } from "../src/mapgen.js";

const N = parseInt(process.argv[2] || "12", 10);
const BASE = parseInt(process.argv[3] || "7919", 10);
const S = 7;
let fail = 0;
const lens = [];
for (let i = 0; i < N; i++) {
  const seed = BASE === 7919 ? (i + 1) * 7919 : BASE + i;
  const ring = genRing(mulberry32(seed), S);
  if (!ring) { fail++; console.log(`seed ${seed}: FAIL`); continue; }
  const ps = new Set(ring.path.map(([x, y]) => y * S + x));
  const ins = new Set(ring.inner.map(([x, y]) => y * S + x));
  lens.push(ring.path.length);
  const rows = [];
  for (let y = 0; y < S; y++) {
    let row = "";
    for (let x = 0; x < S; x++) {
      const k = y * S + x;
      row += ps.has(k) ? "#" : ins.has(k) ? "B" : ".";
    }
    rows.push(row);
  }
  console.log(`seed ${seed}  len=${ring.path.length} inner=${ring.inner.length} outer=${ring.outer.length}`);
  console.log(rows.join("\n"));
}
lens.sort((a, b) => a - b);
console.log(`\nfail=${fail}  len min/med/max = ${lens[0]}/${lens[(lens.length / 2) | 0]}/${lens[lens.length - 1]}`);
