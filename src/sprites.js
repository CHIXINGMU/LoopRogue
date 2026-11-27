// 8-bit 精灵：全部手写字符画，makeSprite 生成带描边/翻转的位图。
import { makeSprite, recolorSprite, mix } from "./pixel.js";

// 共享调色板：单字符 → 颜色
const P = {
  k: "#0c0d12", w: "#f2f2ea", s: "#c8ccc8", m: "#8a928f", M: "#4a5150",
  g: "#5c9440", d: "#2c4a2a", l: "#8fce6a", n: "#4f8fb0", c: "#79c2bd",
  b: "#8a6238", B: "#4a3520", r: "#c05040", R: "#7a2a26", o: "#e0885a",
  y: "#e0c060", p: "#8a6ac0", P: "#4a3566", f: "#e0b48a", e: "#ffd76b",
  u: "#6b7280", U: "#2c3038",
};

const S = {};
function add(id, rows, pal = P) {
  S[id] = makeSprite(rows, { ...P, ...pal }, id);
  return S[id];
}

/* ------------------------------- 主角 ---------------------------------- */
add("hero", [
  "....kkkk....",
  "...kwwwwk...",
  "...kwkkwk...",
  "...kwwwwk...",
  "...kffffk...",
  "..kkbbbbkk..",
  ".kbbbbbbbbk.",
  ".kbbbyybbbk.",
  ".kbbbbbbbbk.",
  ".kbbbbbbbbk.",
  ".kbbbbbbbbk.",
  ".kbbbbbbbbk.",
  ".kbbbbbbbbk.",
  "..kbbbbbbk..",
  "..kbbbbbbk..",
  "..kk.kk.kk..",
  "..k...k..k..",
  "..kk..kk.kk.",
]);

// 剑：攻击时由 renderer 旋转绘制
add("blade", [
  "..k",
  ".kw",
  ".kw",
  ".kw",
  ".kw",
  ".kw",
  ".ks",
  "kys",
  ".k.",
], P);

/* ------------------------------- 小怪 ---------------------------------- */
add("slime", [
  "............",
  "...kkkkk....",
  "..kgggggk...",
  ".kgglggggk..",
  "kggwggwgggk.",
  "kgggggggggk.",
  "kgggggggggk.",
  ".kgmgggmgk..",
  "..kkkkkkk...",
]);

add("goblin", [
  "..kkkkkk....",
  ".kggggggk...",
  ".kgwggwgk...",
  ".kggggggk...",
  "..kggggk....",
  ".kkbbbbkk...",
  "kbbbbbbbbk..",
  "kbbbyybbbk..",
  ".kbbbbbbk...",
  ".kbbbbbbk...",
  "..kbbbbk....",
  "..kbbbk.....",
  "..kbkbk.....",
  "..k...k.....",
]);

add("skeleton", [
  "....kkkk....",
  "...kwwwwk...",
  "...kwkkwk...",
  "...kwkkwk...",
  "...kwwwwk...",
  "....kwwk....",
  "....kmmk....",
  "..kkkwwkkk..",
  "..kwkwwkwk..",
  "..kwkwwkwk..",
  "..kwkwwkwk..",
  "..kkkwwkkk..",
  "...kwwwwk...",
  "..kwk..kwk..",
  "..kwk..kwk..",
  "..kkk..kkk..",
]);

add("wolf", [
  "........kk......",
  ".......kbgk.....",
  "..kkkkkbggk.....",
  ".kbgggggggk.....",
  "kbgwgggggggkk...",
  "kbgggggggggggk..",
  ".kbbbbggbbbk....",
  "..kk..kk.kk.....",
]);

add("ghost", [
  "...kkkk.....",
  "..kcccck....",
  ".kcwcwcck...",
  ".kcccccck...",
  ".kcccccck...",
  ".kcccccck...",
  ".kcccccck...",
  ".kcccccck...",
  ".kcccccck...",
  ".kcccccck...",
  "..kcccck....",
  "..kckck.....",
  "...k.k......",
]);

add("gargoyle", [
  "....kkkkkk......",
  "...kmmmmmmk.....",
  "..kmmwmmwmmk....",
  "..kmmmmmmmmk....",
  "...kmmkkmmk.....",
  "..kkmmmmmmkk....",
  ".kmmmmmmmmmmk...",
  "kmmmmmmmmmmmmk..",
  "kmmmmmmmmmmmmk..",
  ".kmmmmmmmmmmk...",
  "..kmmmmmmmmk....",
  "..kmmkmmkmmk....",
  "..kmmkmmkmmk....",
  "..kmmkmmkmmk....",
  "..kkkkkkkkkk....",
]);

add("troll", [
  "....kkkkkkkk......",
  "...kbbbbbbbbk.....",
  "..kbbwbbbbwbbk....",
  "..kbbbkkkkbbbk....",
  "..kbbbbbbbbbbk....",
  "...kbbbbbbbbk.....",
  "..kkbbbbbbbbkk....",
  ".kbbbbbbbbbbbbk...",
  "kbbbbbbbbbbbbbbk..",
  "kbbbbbbbbbbbbbbk..",
  ".kbbbbbbbbbbbbk...",
  "..kbbbbbbbbbbk....",
  "..kbbbbbbbbbbk....",
  "..kbbkbbbbkbbk....",
  "..kbbkbbbbkbbk....",
  "..kbbk...kbbk.....",
  "..kbbk...kbbk.....",
  "..kbbk...kbbk.....",
  "..kkkk...kkkk.....",
]);

/* ------------------------------- Boss ---------------------------------- */
add("boss-warden", [
  "........kkkkk...........",
  "......kkddddddkk........",
  "....kkddgggggggddkk.....",
  "...kddgglggggglggddk....",
  "..kdgglggggggggglggdk...",
  "..kdgggggggggggggggdk...",
  ".kdggggglgggggglggggdk..",
  ".kdgggggggggggggggggdk..",
  ".kdgggggggggggggggggdk..",
  "..kdgggggggggggggggdk...",
  "...kkddggggggggggddkk...",
  ".....kkddbbbbbbddkk.....",
  ".......kbbbbbbbbk.......",
  ".......kbwbbbbwbk.......",
  ".......kbbbbbbbbk.......",
  ".......kbbbbbbbbk.......",
  ".......kbbbbbbbbk.......",
  "......kkbbbbbbbbkk......",
  ".....kbbbbbbbbbbbbk.....",
  ".....kbbbbbbbbbbbbk.....",
  ".....kbbbbbbbbbbbbk.....",
  ".....kbbkbbbbbbkbbk.....",
  ".....kbbkbbbbbbkbbk.....",
  ".....kbbk......kbbk.....",
  ".....kbbk......kbbk.....",
  ".....kbbk......kbbk.....",
  "....kkkkkk....kkkkkk....",
]);

add("boss-colossus", [
  "........kkkk............",
  "......kkcccckk..........",
  "....kkcccccccckk........",
  "...kcccccccccccck.......",
  "..kccccwccccwcccck......",
  "..kcccccccccccccck......",
  "..kcccccccccccccck......",
  ".kcccccccccccccccck.....",
  ".kccccccckkcccccccck....",
  "kccccccccccccccccccck...",
  "kccccccccccccccccccck...",
  ".kcccccccccccccccccck...",
  "..kcccccccccccccccck....",
  "..kcccccccccccccccck....",
  "..kcccccccccccccccck....",
  "...kcccccccccccccck.....",
  "...kcccccccccccccck.....",
  "...kcccckccccckccck.....",
  "...kcccckccccckccck.....",
  "...kcccck.....kccck.....",
  "...kcccck.....kccck.....",
  "...kcccck.....kccck.....",
  "..kkkkkkk....kkkkkkk....",
]);

add("boss-emberheart", [
  "..........kkkk..........",
  "........kkooookk........",
  "......kkooeeeeookk......",
  "....kkoeeeeeeeeookk.....",
  "...kkoeeeeeeeeeeeook....",
  "..kkoeeeeRRRReeeeook....",
  "..koeeeRRRRRRRReeeook...",
  ".koeeeRRRRRRRRRReeeook..",
  ".koeeRRRyyyyyyRRReeook..",
  "koeeeRRRyyyyyyRRReeeook.",
  "koeeRRRRyyyyyyRRRReeook.",
  "koeeRRRRRyyyyRRRRReeook.",
  ".koeeRRRRRRRRRRRRReook..",
  ".koeeeRRRRRRRRRRReeook..",
  "..koeeeeRRRRRRReeeook...",
  "..kkoeeeeeeeeeeeeook....",
  "...kkoeeeeeeeeeeook.....",
  "....kkoooooooooook......",
  "......kkxxxxxxkk........",
  "........kkkk............",
], { ...P, R: "#5a1d1a", x: "#2a1010" });

/* ------------------------------- 地形 ---------------------------------- */
add("tree", [
  ".....kkkk.....",
  "...kkddddkk...",
  "..kddggggddk..",
  ".kddgglgggddk.",
  ".kdgglllgggdk.",
  ".kdggggggggdk.",
  ".kdgggglgggdk.",
  "..kdggggggdk..",
  "...kdggggdk...",
  ".....kbbk.....",
  ".....kbbk.....",
  "....kkbbkk....",
  "....kbbbbk....",
  "...kbbbbbbk...",
]);

add("dead-tree", [
  ".....kkkk.....",
  "..kkkMMMMkkk..",
  "..kMMMkMMMk...",
  "...kMkkkMk....",
  "....kMMk......",
  "....kMMk......",
  "...kkMMkk.....",
  "...kMMMMk.....",
  "...kMMMMk.....",
  "....kMMk......",
  "....kMMk......",
  "....kMMk......",
  "...kkMMkk.....",
]);

add("rock", [
  "....kkkk......",
  "..kksssskk....",
  ".kssssssssk...",
  "kssssssssssk..",
  "kssssMsssssk..",
  ".ksssssssMsk..",
  "..kkkkkkkkkk..",
]);

add("grave", [
  "..kkkkk...",
  ".ksssssk..",
  "ksssssssk.",
  "ksskssssk.",
  "ksssksssk.",
  "ksssssssk.",
  "ksssssssk.",
  "ksssssssk.",
  ".kssssssk.",
  ".kkkkkkkk.",
  "..kbbbbk..",
]);

add("grass", [
  "...k...k..",
  "..kgk.kgk.",
  "..kggkkggk",
  ".kgdggggggk",
  ".kggggddggk",
]);

add("dune", [
  "...kkkkkk...",
  "..kyyyyyyk..",
  ".kyyeyyyyyk.",
  "kyyyyyyyeyyk",
  ".kkkkkkkkkk.",
]);

add("hole", [
  "..kkkkkkk...",
  ".kUUUUUUUk..",
  "kUUUUUUUUUk.",
  "kUUkUUUkUUk.",
  "kUUUUUUUUUk.",
  ".kUUUUUUUUk.",
  "..kkkkkkkk..",
]);

/* ------------------------------- 建筑 ---------------------------------- */
add("b-camp", [
  "..........kkkk......",
  ".........kyyyyk.....",
  "........kyyyyyyk....",
  ".......kybbbbbbyk...",
  "......kybbbbbbbbyk..",
  ".....kybbbbbbbbbbyk.",
  "....kybbbbbbbbbbbbyk",
  "...kybbbbbbbbbbbbbyk",
  "..kybbbbkbbbbbbbbbyk",
  "..kbbbbkkbbbbbbbbbk.",
  "..kbbbbbbbbbbbbbbbk.",
  "..kkkkkkkkkkkkkkkkk.",
  "....k....kk.........",
  "....kk..keeek.......",
  "....kk..keeek.......",
  "...k..k.keeek.......",
  "..k....k.kkk........",
]);

add("b-forge", [
  "...kkkkkkkkkk.....",
  "..kmmmmmmmmmmk....",
  "..kmkmmmmmmkmmk...",
  "..kmmmmmmmmmmmk...",
  "..kmmmmkmmmmmmk...",
  "..kmmmmmmmmmmmk...",
  "..kmmmmmmmmmmmk...",
  "..kmmmmmmmmmmmk...",
  "..kmmmmmmmmmmmk...",
  "..kmmmmmmmmmmmk...",
  "..kkkkkkkkkkkkk...",
  "...kbbbbbbbbbk....",
  "...kbbbbbbbbbk....",
  "...kkkkkkkkkkk....",
]);

add("b-library", [
  "...kkkkkkkkkkkk...",
  "..knnnnnnnnnnnnk..",
  "..knwwknnnnkwwknk.",
  "..knwwknnnnkwwknk.",
  "..knnnnnnnnnnnnk..",
  "..kkkkkkkkkkkkkk..",
  "..knwwknnnnkwwknk.",
  "..knwwknnnnkwwknk.",
  "..knnnnnnnnnnnnk..",
  "..kkkkkkkkkkkkkk..",
  "..knwwknnnnkwwknk.",
  "..knwwknnnnkwwknk.",
  "..knnnnnnnnnnnnk..",
  "..kkkkkkkkkkkkkk..",
  "..knnnnnnnnnnnnk..",
  "..kkkkkkkkkkkkkk..",
]);

add("b-tower", [
  ".....kkkkk....",
  "....kmmmmmk...",
  "...kmmmmmmmk..",
  "...kmmwmmwmk..",
  "...kmmmmmmmk..",
  "...kmmmmmmmk..",
  "...kkkkkkkkk..",
  "...kmmmmmmmk..",
  "...kmwmmmmmk..",
  "...kmmmmmwmk..",
  "...kmmmmmmmk..",
  "...kkkkkkkkk..",
  "...kmmmmmmmk..",
  "...kmmmmmmmk..",
  "...kmmmmmmmk..",
  "...kkkkkkkkk..",
  "...kbbbbbbbk..",
  "...kbbbbbbbk..",
  "...kkkkkkkkk..",
]);

add("b-altar", [
  "....kkkkkk....",
  "...kppppppk...",
  "..kpwwppwwpk..",
  "..kpppppppppk.",
  "..kpppppppppk.",
  "..kpwwppwwpk..",
  "..kppppppppk..",
  "..kkkkkkkkkk..",
  "...kmmmmmmk...",
  "...kmmmmmmk...",
  "...kmmmmmmk...",
  "..kkkkkkkkkk..",
]);

add("b-workshop", [
  "....kkkkkkkk....",
  "...kmmmmmmmmk...",
  "..kmwmmmmmmwmk..",
  "..kmmmmmmmmmmk..",
  "..kkkkkkkkkkkk..",
  "..kbbbbbbbbbbk..",
  "..kbwbbbbbbwbk..",
  "..kbbbbbbbbbbk..",
  "..kkkkkkkkkkkk..",
  "....k......k....",
  "....k......k....",
]);

add("b-shrine", [
  ".....kkkk.....",
  "....kyyyyk....",
  "...kyyyyyyk...",
  "...kywyywyk...",
  "...kyyyyyyk...",
  "....kyyyyk....",
  ".....kbbk.....",
  ".....kbbk.....",
  ".....kbbk.....",
  "....kkbbkk....",
  "....kbbbbk....",
  "....kkkkkk....",
]);

add("b-archer", [
  ".....kkkk.....",
  "....kmmmmk....",
  "...kmmmmmmk...",
  "...kmwmmwmk...",
  "...kmmmmmmk...",
  "....kmmmmk....",
  "....kmmmmk....",
  "....kmmmmk....",
  "....kmmmmk....",
  "....kkkkkk....",
  "...kbbbbbbk...",
  "...kbbbbbbk...",
  "..kkkkkkkkkk..",
]);

/* ------------------------------- 资源 ---------------------------------- */
add("coin", [
  "..kk..",
  ".kyyk.",
  "kywyyk",
  "kyyyyk",
  ".kyyk.",
  "..kk..",
]);

const TREES = {};
export function treeFor(regionIdx, x, y) {
  const k = (regionIdx * 7 + x * 3 + y * 5) % 4;
  if (!TREES[k]) TREES[k] = k === 3 ? S["dead-tree"] : S.tree;
  return TREES[k];
}

export { S as SPRITES, P as PALETTE };
export const SPR = S;

// 敌人 → 精灵
export const MOB_SPRITE = {
  slime: "slime", goblin: "goblin", skeleton: "skeleton", wolf: "wolf",
  ghost: "ghost", gargoyle: "gargoyle", troll: "troll",
  warden: "boss-warden", colossus: "boss-colossus", emberheart: "boss-emberheart",
};

export function tierSprite(spr, tint) {
  return tint ? recolorSprite(spr, tint) : spr;
}
