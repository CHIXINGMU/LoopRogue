// 内容表：卡牌、怪物、Boss、装备、祝福、营地、区域。
// 全部是纯数据 + 少量 apply 函数；game.js 只读这里，不反向依赖 UI。

export const RES_NAMES = { wood: "木材", stone: "石料", metal: "金属", soul: "灵魂" };
export const RES_COLOR = { wood: "#8a6b3f", stone: "#9aa0a8", metal: "#6fa8c8", soul: "#b58ad8" };

/* ---------------------------------- 区域 ---------------------------------- */

export const REGIONS = [
  {
    id: "verdant",
    name: "翠野",
    sub: "VERDANT LOOP",
    sky: ["#0e1a14", "#16281c", "#1d3324"],
    grass: ["#2c4a2a", "#355a30", "#3f6a37"],
    dirt: ["#6b5232", "#7c6039", "#8b6d42"],
    stone: ["#5a5f58", "#6b7067", "#7d8278"],
    accent: "#8fce6a",
    fog: 0.18,
    weather: null,
    mobs: ["slime", "goblin", "wolf"],
    boss: "warden",
    intro: "苔痕爬满旧石，英雄踏上第一圈。",
  },
  {
    id: "fen",
    name: "灰沼",
    sub: "GREY FEN",
    sky: ["#0b1418", "#122128", "#1a2c33"],
    grass: ["#253b36", "#2c4842", "#34544c"],
    dirt: ["#4c4436", "#5a5140", "#6a5f4a"],
    stone: ["#4a5457", "#596366", "#687274"],
    accent: "#79c2bd",
    fog: 0.3,
    weather: "rain",
    mobs: ["skeleton", "ghost", "slime"],
    boss: "colossus",
    intro: "雨水泡软了路面，雾里有东西在动。",
  },
  {
    id: "ember",
    name: "烬原",
    sub: "EMBER WASTE",
    sky: ["#170d0b", "#241310", "#301a14"],
    grass: ["#3a2a20", "#463225", "#523c2c"],
    dirt: ["#5c3a26", "#6d4630", "#7d5238"],
    stone: ["#4a3d3d", "#5b4a48", "#6c5754"],
    accent: "#e0885a",
    fog: 0.26,
    weather: "ash",
    mobs: ["goblin", "gargoyle", "ghost"],
    boss: "emberheart",
    intro: "灰烬落在肩上，王座在火里等着。",
  },
];

/* ---------------------------------- 卡牌 ---------------------------------- */

// kind: terrain | enemy | building
// 地形卡：yield 每圈产出；stat 放置时立即加；link 与同类相邻时每邻居追加
// 敌人卡：mobs 巢穴每次刷新生成；refresh 冷却圈数；loot 击杀掉落
// 建筑卡：内圈 3×3；effect 由 game 读取
export const CARDS = {
  grove: {
    id: "grove", name: "草地", kind: "terrain", tag: "土地", glyph: "草",
    color: "#7fae4e", desc: "每圈 +1 木材；英雄每圈回复 1 生命",
    yield: { wood: 1 }, regen: 1, link: { wood: 1 },
  },
  forest: {
    id: "forest", name: "森林", kind: "terrain", tag: "土地", glyph: "林",
    color: "#5c9440", desc: "+6 最大生命；每圈 +1 木材，相邻森林每片再 +1",
    yield: { wood: 1 }, stat: { maxHp: 6 }, link: { wood: 1 },
  },
  rock: {
    id: "rock", name: "岩石", kind: "terrain", tag: "土地", glyph: "岩",
    color: "#9aa0a8", desc: "+1 护甲；每圈 +1 石料，相邻岩石每块再 +1",
    yield: { stone: 1 }, stat: { armor: 1 }, link: { stone: 1 },
  },
  river: {
    id: "river", name: "河流", kind: "terrain", tag: "土地", glyph: "水",
    color: "#4f8fb0", desc: "+6% 攻速；每圈 +1 灵魂，相邻河流每道再 +1",
    yield: { soul: 1 }, stat: { aspd: 0.06 }, link: { soul: 1 },
  },
  sand: {
    id: "sand", name: "沙地", kind: "terrain", tag: "土地", glyph: "沙",
    color: "#c7a45e", desc: "+3% 暴击；每圈 +1 金属",
    yield: { metal: 1 }, stat: { crit: 0.03 }, link: { metal: 1 },
  },
  swamp: {
    id: "swamp", name: "沼泽", kind: "terrain", tag: "土地", glyph: "沼",
    color: "#5f6b46", desc: "+4 攻击；每圈 +2 灵魂，但英雄每圈 -2 生命",
    yield: { soul: 2 }, stat: { atk: 4 }, selfDrain: 2, link: { soul: 1 },
  },
  graveyard: {
    id: "graveyard", name: "墓地", kind: "terrain", tag: "土地", glyph: "墓",
    color: "#7f7f8f", desc: "每圈 +2 灵魂；每圈额外引来 1 只骷髅",
    yield: { soul: 2 }, spawnEvery: { mob: "skeleton", n: 1 }, link: { soul: 1 },
  },
  slimecard: {
    id: "slimecard", name: "史莱姆", kind: "enemy", tag: "巢穴", glyph: "史",
    color: "#6fae6a", desc: "放下后每 2 圈涌出 2 只史莱姆（木材）",
    mobs: [{ id: "slime", n: 2 }], refresh: 2, loot: { wood: 2 },
  },
  goblincard: {
    id: "goblincard", name: "哥布林", kind: "enemy", tag: "巢穴", glyph: "哥",
    color: "#b08a4a", desc: "放下后每 2 圈涌出 2 只哥布林（金属）",
    mobs: [{ id: "goblin", n: 2 }], refresh: 2, loot: { metal: 2 },
  },
  skeletoncard: {
    id: "skeletoncard", name: "骷髅兵", kind: "enemy", tag: "巢穴", glyph: "骷",
    color: "#c8c8c0", desc: "放下后每 3 圈涌出 2 只骷髅（灵魂）",
    mobs: [{ id: "skeleton", n: 2 }], refresh: 3, loot: { soul: 2 },
  },
  wolfcard: {
    id: "wolfcard", name: "狼群", kind: "enemy", tag: "巢穴", glyph: "狼",
    color: "#8a7a6a", desc: "放下后每 2 圈涌出 3 只狼，快而凶（木材）",
    mobs: [{ id: "wolf", n: 3 }], refresh: 2, loot: { wood: 3 },
  },
  ghostcard: {
    id: "ghostcard", name: "幽魂", kind: "enemy", tag: "巢穴", glyph: "幽",
    color: "#9ad0d8", desc: "放下后每 3 圈涌出 2 只幽魂，无视护甲（灵魂）",
    mobs: [{ id: "ghost", n: 2 }], refresh: 3, loot: { soul: 3 },
  },
  gargoylecard: {
    id: "gargoylecard", name: "石像鬼", kind: "enemy", tag: "精英", glyph: "鬼",
    color: "#8f98a8", desc: "精英巢穴：每 4 圈出现石像鬼与史莱姆，必掉装备",
    mobs: [{ id: "gargoyle", n: 1 }, { id: "slime", n: 1 }], refresh: 4,
    loot: { stone: 4 }, elite: true,
  },
  trollcard: {
    id: "trollcard", name: "巨魔", kind: "enemy", tag: "精英", glyph: "魔",
    color: "#a87a5a", desc: "精英巢穴：每 5 圈出现巨魔，重击与厚甲，必掉装备",
    mobs: [{ id: "troll", n: 1 }], refresh: 5, loot: { stone: 3, metal: 3 }, elite: true,
  },
  camp: {
    id: "camp", name: "营地", kind: "building", tag: "建筑", glyph: "营",
    color: "#d8a85a", desc: "每圈结束回复 4 生命；篝火照亮夜色",
    effect: { regenPerLoop: 4 },
  },
  forge: {
    id: "forge", name: "铁匠铺", kind: "building", tag: "建筑", glyph: "锻",
    color: "#d07a4a", desc: "每圈 +1 攻击（最多 +8），装备强化",
    effect: { atkPerLoop: 1, atkCap: 8 },
  },
  library: {
    id: "library", name: "图书馆", kind: "building", tag: "建筑", glyph: "书",
    color: "#7f9ad0", desc: "每圈额外抽 1 张卡；升级时 4 选 1",
    effect: { drawPerLoop: 1, blessingOptions: 1 },
  },
  watchtower: {
    id: "watchtower", name: "瞭望塔", kind: "building", tag: "建筑", glyph: "望",
    color: "#9ab0a0", desc: "Boss 进度每圈 +1；战斗开始先手一击",
    effect: { bossPerLoop: 1, firstStrike: true },
  },
  altar: {
    id: "altar", name: "祭坛", kind: "building", tag: "建筑", glyph: "祭",
    color: "#b08ad0", desc: "每圈 +2 灵魂；35% 概率额外获得 1 张卡",
    effect: { yield: { soul: 2 }, cardChance: 0.35 },
  },
  workshop: {
    id: "workshop", name: "工坊", kind: "building", tag: "建筑", glyph: "工",
    color: "#a08a60", desc: "每圈 +1 木材、石料、金属",
    effect: { yield: { wood: 1, stone: 1, metal: 1 } },
  },
  shrine: {
    id: "shrine", name: "神龛", kind: "building", tag: "建筑", glyph: "龛",
    color: "#d0c08a", desc: "药水上限 +1；每 3 圈补 1 瓶药水",
    effect: { potionMax: 1, potionEvery: 3 },
  },
  tower: {
    id: "tower", name: "箭塔", kind: "building", tag: "建筑", glyph: "箭",
    color: "#8ab08a", desc: "每场战斗开始时，每个敌人受到 3 点伤害",
    effect: { volley: 3 },
  },
};

export const CARD_LIST = Object.values(CARDS);

// 玩家初始牌库
export const START_DECK = [
  "forest", "forest", "rock", "rock", "grove", "river", "sand", "swamp", "graveyard",
  "slimecard", "goblincard", "skeletoncard", "wolfcard",
  "camp", "forge", "library",
];

// 精英/宝箱/祭坛掉落卡池
export const RARE_DECK = [
  "ghostcard", "gargoylecard", "trollcard",
  "altar", "workshop", "shrine", "tower",
];

/* ---------------------------------- 怪物 ---------------------------------- */

export const MOBS = {
  slime: { id: "slime", name: "史莱姆", hp: 10, atk: 3, aspd: 0.55, armor: 0, xp: 5, color: "#6fae6a", size: 12 },
  goblin: { id: "goblin", name: "哥布林", hp: 14, atk: 4, aspd: 0.7, armor: 0, xp: 7, color: "#b08a4a", size: 14 },
  skeleton: { id: "skeleton", name: "骷髅兵", hp: 16, atk: 4, aspd: 0.65, armor: 1, xp: 9, color: "#d8d8d0", size: 14 },
  wolf: { id: "wolf", name: "狼", hp: 12, atk: 5, aspd: 0.95, armor: 0, xp: 8, color: "#8a7a6a", size: 14 },
  ghost: { id: "ghost", name: "幽魂", hp: 14, atk: 5, aspd: 0.7, armor: 0, pierce: true, xp: 10, color: "#9ad0d8", size: 14 },
  gargoyle: { id: "gargoyle", name: "石像鬼", hp: 30, atk: 6, aspd: 0.5, armor: 4, xp: 16, color: "#8f98a8", size: 18, elite: true },
  troll: { id: "troll", name: "巨魔", hp: 50, atk: 9, aspd: 0.45, armor: 3, xp: 26, color: "#a87a5a", size: 20, elite: true },
};

/* ---------------------------------- Boss ---------------------------------- */

export const BOSSES = {
  warden: {
    id: "warden", name: "树心守卫", hp: 176, atk: 9.4, aspd: 0.85, armor: 3, xp: 60,
    color: "#7fae4e", size: 26,
    skills: [{ every: 5, type: "heavy", mul: 1.9 }],
    desc: "每 5 秒蓄力重击",
  },
  colossus: {
    id: "colossus", name: "沼泽巨灵", hp: 318, atk: 13.6, aspd: 0.8, armor: 4, xp: 100,
    color: "#79c2bd", size: 28,
    skills: [{ every: 4, type: "summon", mob: "skeleton" }, { every: 7, type: "heavy", mul: 1.7 }],
    desc: "每 4 秒召唤骷髅，每 7 秒重击",
  },
  emberheart: {
    id: "emberheart", name: "熔火之心", hp: 506, atk: 17.2, aspd: 0.9, armor: 6, xp: 160,
    color: "#e0885a", size: 30,
    skills: [{ every: 6, type: "heal", pct: 0.03 }, { every: 4, type: "heavy", mul: 2.1 }],
    desc: "每 4 秒重击，每 6 秒自愈",
  },
};

/* ---------------------------------- 装备 ---------------------------------- */

export const QUALITIES = [
  { id: "common", name: "普通", mul: 1.0, color: "#c8c8c0", res: 1 },
  { id: "fine", name: "精良", mul: 1.22, color: "#7fd07f", res: 2 },
  { id: "rare", name: "稀有", mul: 1.5, color: "#6fa8e0", res: 4 },
  { id: "epic", name: "史诗", mul: 1.85, color: "#c08ae0", res: 7 },
];

// tier 1..5：越往后基础值越高；掉落时按区域与精英决定 tier
export const GEAR = {
  weapon: [
    { id: "rustsword", name: "锈剑", atk: 4 },
    { id: "ironsword", name: "铁剑", atk: 8 },
    { id: "waraxe", name: "战斧", atk: 13, aspd: -0.06 },
    { id: "silverlance", name: "银枪", atk: 16, crit: 0.06 },
    { id: "runeblade", name: "符文剑", atk: 20, crit: 0.08, lifesteal: 0.06 },
  ],
  armor: [
    { id: "cloth", name: "布衣", armor: 3 },
    { id: "leather", name: "皮甲", armor: 6, maxHp: 10 },
    { id: "chain", name: "锁甲", armor: 10, aspd: -0.04 },
    { id: "plate", name: "板甲", armor: 15, maxHp: 20 },
    { id: "dragonmail", name: "龙鳞甲", armor: 20, maxHp: 30, dmgTaken: -0.05 },
  ],
  trinket: [
    { id: "amulet", name: "护符", maxHp: 20 },
    { id: "ring", name: "戒指", crit: 0.1 },
    { id: "boots", name: "靴子", aspd: 0.15 },
    { id: "lantern", name: "灯笼", regen: 2, yield: { soul: 1 } },
    { id: "bonecharm", name: "骨符", lifesteal: 0.1, atk: 2 },
  ],
};

export const SLOT_NAMES = { weapon: "武器", armor: "护甲", trinket: "饰品" };

/* ---------------------------------- 祝福 ---------------------------------- */

export const BLESSINGS = [
  { id: "blade", name: "锋刃", desc: "+3 攻击", apply: (h) => { h.base.atk += 3; } },
  { id: "wall", name: "铁壁", desc: "+3 护甲", apply: (h) => { h.base.armor += 3; } },
  { id: "vigor", name: "强健", desc: "+14 最大生命并回复等量", apply: (h) => { h.base.maxHp += 14; } },
  { id: "swift", name: "疾风", desc: "+15% 攻速", apply: (h) => { h.base.aspd += 0.15; } },
  { id: "keen", name: "锐眼", desc: "+8% 暴击", apply: (h) => { h.base.crit += 0.08; } },
  { id: "leech", name: "汲血", desc: "+8% 吸血", apply: (h) => { h.base.lifesteal += 0.08; } },
  { id: "regen", name: "再生", desc: "每圈 +4 生命", apply: (h) => { h.base.regen += 4; } },
  { id: "potion", name: "药囊", desc: "药水上限 +1，并补满", apply: (h) => { h.base.potionMax += 1; h.potions = h.base.potionMax; } },
  { id: "scav", name: "拾荒", desc: "敌人资源掉落 +50%", apply: (h) => { h.base.dropMul += 0.5; } },
  { id: "hand", name: "巧手", desc: "手牌上限 +1", apply: (h) => { h.base.handMax += 1; } },
  { id: "insight", name: "顿悟", desc: "立即抽 2 张卡", apply: (h, g) => { g.draw(2, true); } },
  { id: "guard", name: "坚守", desc: "受到伤害 -10%", apply: (h) => { h.base.dmgTaken -= 0.1; } },
];

/* ---------------------------------- 营地 ---------------------------------- */

// 局外升级；cost 按等级递增，资源键见 RES_NAMES
export const CAMP = [
  {
    id: "forge", name: "熔炉", desc: "初始攻击 +2/级",
    levels: [
      { cost: { wood: 20, stone: 15 }, text: "攻击 +2" },
      { cost: { wood: 45, stone: 30, metal: 8 }, text: "攻击 +4" },
      { cost: { wood: 80, stone: 55, metal: 20 }, text: "攻击 +6" },
    ],
  },
  {
    id: "wall", name: "城墙", desc: "初始最大生命 +8/级",
    levels: [
      { cost: { wood: 15, stone: 25 }, text: "生命 +8" },
      { cost: { wood: 35, stone: 55 }, text: "生命 +16" },
      { cost: { stone: 90, metal: 20 }, text: "生命 +24" },
    ],
  },
  {
    id: "anvil", name: "铁砧", desc: "初始护甲 +2/级",
    levels: [
      { cost: { stone: 20, metal: 10 }, text: "护甲 +2" },
      { cost: { stone: 40, metal: 25 }, text: "护甲 +4" },
    ],
  },
  {
    id: "garden", name: "药圃", desc: "初始药水 +1/级",
    levels: [
      { cost: { wood: 25, soul: 15 }, text: "药水 +1" },
      { cost: { wood: 40, soul: 30 }, text: "药水 +2" },
    ],
  },
  {
    id: "library", name: "图书室", desc: "初始手牌上限 +1/级",
    levels: [
      { cost: { wood: 30, stone: 30 }, text: "手牌 +1" },
      { cost: { wood: 50, stone: 50, soul: 20 }, text: "手牌 +2" },
    ],
  },
  {
    id: "shrine", name: "祭坛", desc: "升级祝福选项 +1/级",
    levels: [
      { cost: { soul: 40 }, text: "祝福 4 选 1" },
      { cost: { soul: 80, metal: 30 }, text: "祝福 5 选 1" },
    ],
  },
];

/* ---------------------------------- 职业 ---------------------------------- */

// 三个职业只在"开局手感"上分化：属性偏移 + 起始牌 + 一条被动。
// 解锁用灵魂（soul），先打完两局基本就够游侠之外的第一个。
export const CLASSES = {
  ranger: {
    id: "ranger", name: "游侠", en: "RANGER", cost: 0,
    desc: "出手快、暴击高，血薄。适合靠攻速滚雪球。",
    perk: "暴击 +3%",
    hero: { maxHp: -8, aspd: 1.14, crit: 0.03 },
    deck: { add: ["forest"] },
    skill: "ranger",
  },
  warrior: {
    id: "warrior", name: "战士", en: "WARRIOR", cost: 25,
    desc: "血厚、自带护甲，攻速偏慢。挨得住首领的第一轮。",
    perk: "开局护甲 +2",
    hero: { maxHp: 14, armor: 2, aspd: 0.9, crit: -0.01 },
    deck: { add: ["rock"] },
    skill: "warrior",
  },
  warlock: {
    id: "warlock", name: "术士", en: "WARLOCK", cost: 60,
    desc: "血最少、护甲为零，但每圈多抽一张牌。靠铺场翻盘。",
    perk: "每圈 +1 抽牌",
    hero: { maxHp: -14, armor: -2, crit: 0.02 },
    deck: { add: ["graveyard"] },
    drawBonus: 1,
    skill: "warlock",
  },
};

export const CLASS_LIST = Object.values(CLASSES);
export const DEFAULT_CLASS = "ranger";

/* ---------------------------------- 主动技能 ------------------------------ */

// 每走完一圈充能一次（最多 1 层），随时可放。技能是"这一圈的爆发点"，
// 让玩家在自动战斗里也有一个需要看时机按的键。
export const SKILLS = {
  ranger: {
    id: "ranger", name: "疾风连射", en: "VOLLEY", icon: "»",
    desc: "6 秒内攻速翻倍，立刻向每个敌人射出三箭。",
    dur: 6, cd: 1,
  },
  warrior: {
    id: "warrior", name: "铁壁", en: "BULWARK", icon: "█",
    desc: "6 秒内受到的伤害减少 60%，并立刻回复 15% 生命。",
    dur: 6, cd: 1,
  },
  warlock: {
    id: "warlock", name: "灵魂虹吸", en: "DRAIN", icon: "☠",
    desc: "对场上所有敌人造成 8×等级的真实伤害，并回复造成伤害的 40%。",
    dur: 0, cd: 1,
  },
};

/* ---------------------------------- 守护者 -------------------------------- */

// 局外第二条养成线：打完某区域的首领解锁该区域的守护者，同时只能带一个。
export const GUARDIANS = {
  warden: {
    id: "warden", name: "林间守望", en: "WARDEN", region: 0,
    desc: "翠野的化身。每圈多产 2 木材，生命上限 +6。",
    bonus: { yield: { wood: 2 }, maxHp: 6 },
  },
  bogwitch: {
    id: "bogwitch", name: "沼泽巫祝", en: "BOGWITCH", region: 1,
    desc: "灰沼的化身。每圈多产 1 灵魂，受到伤害 -8%。",
    bonus: { yield: { soul: 1 }, dmgTaken: -0.08 },
  },
  emberheart: {
    id: "emberheart", name: "熔火之心", en: "EMBERHEART", region: 2,
    desc: "烬原的化身。攻击 +4、护甲 +2，但生命上限 -6。",
    bonus: { atk: 4, armor: 2, maxHp: -6 },
  },
};

export const GUARDIAN_LIST = Object.values(GUARDIANS);

/* ---------------------------------- 牌库工具 ------------------------------ */

export function cardById(id) { return CARDS[id]; }

export function deckFrom(ids) {
  return ids.map((id) => CARDS[id]).filter(Boolean);
}




