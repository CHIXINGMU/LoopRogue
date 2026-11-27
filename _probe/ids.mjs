// 检查 index.html 的 id 与 main.js 的引用是否对齐。
import fs from "node:fs";

const html = fs.readFileSync("index.html", "utf8");
const ids = new Set([...html.matchAll(/id="([a-z0-9-]+)"/g)].map((m) => m[1]));
const js = fs.readFileSync("src/main.js", "utf8");
const refs = new Set([...js.matchAll(/\$\("([a-z0-9-]+)"\)/g)].map((m) => m[1]));
for (const k of ["wood", "stone", "metal", "soul"]) refs.add("r-" + k);
for (const s of ["title", "levelup", "clear", "end", "camp", "help", "pause"]) refs.add("scr-" + s);

const missing = [...refs].filter((r) => !ids.has(r));
const unused = [...ids].filter((i) => !refs.has(i));
console.log("html ids:", ids.size, "| main refs:", refs.size);
console.log("missing in html:", missing);
console.log("declared but unreferenced:", unused);
if (missing.length) process.exit(1);
