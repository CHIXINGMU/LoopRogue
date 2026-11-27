// 事件 → pixelfx 特效。main 每帧把 game.events 依次扔进来。
import { OX, OY, CELL } from "./renderer.js";

const SLOT_X = [10, -9, 4];
const SLOT_Y = [8, 4, -6];
const CELL_C = CELL / 2;

const at = (e) => ({ x: OX + e.x * CELL + CELL_C, y: OY + e.y * CELL + CELL_C });

function heroAnchor(game) {
  if (game.battle) {
    const p = at(game.battle);
    return { x: p.x - 2, y: p.y + 9 };
  }
  const pos = game.posOf(game.hero.cell);
  return { x: OX + pos.x * CELL + CELL_C, y: OY + pos.y * CELL + CELL_C + 8 };
}

function enemyAnchor(e) {
  const p = at(e);
  const i = e.target || 0;
  return { x: p.x + (SLOT_X[i] || 0), y: p.y + (SLOT_Y[i] || 0) + 6 };
}

export function handleFx(fx, game, e) {
  if (!fx) return;
  const p = e.x != null ? at(e) : null;
  switch (e.t) {
    case "hit": {
      const q = enemyAnchor(e);
      fx.spawn(e.crit ? "crit" : "hit", q.x, q.y, { flip: false });
      break;
    }
    case "swing": {
      const q = heroAnchor(game);
      fx.spawn("slash", q.x, q.y, { flip: false });
      break;
    }
    case "hurt": {
      const q = heroAnchor(game);
      fx.spawn("blunt", q.x, q.y - 4, { flip: true });
      break;
    }
    case "heavy": {
      const q = p || heroAnchor(game);
      fx.spawn("boom", q.x, q.y + 6);
      fx.spawn("zap", q.x, q.y + 4);
      break;
    }
    case "summon": {
      const q = p || heroAnchor(game);
      fx.spawn("sigil", q.x, q.y + 8);
      break;
    }
    case "heal": {
      const q = p || heroAnchor(game);
      fx.spawn("heal", q.x, q.y + 6, { scale: 0.26 });
      break;
    }
    case "kill": {
      const q = enemyAnchor(e);
      fx.spawn("poof", q.x, q.y + 2, { scale: e.boss ? 0.5 : 0.3 });
      if (e.boss) {
        fx.spawn("necro", q.x, q.y + 4, { scale: 0.4 });
        fx.spawn("boom", q.x, q.y + 6, { scale: 0.18 });
      }
      break;
    }
    case "loot": {
      const q = p || heroAnchor(game);
      fx.spawn("coin", q.x + 4, q.y + 8);
      break;
    }
    case "bossstart": {
      const q = p || heroAnchor(game);
      fx.spawn("bossring", q.x, q.y + 10);
      fx.spawn("portal", q.x, q.y + 6, { scale: 0.26 });
      break;
    }
    case "boss": {
      const q = p || heroAnchor(game);
      fx.spawn("portal", q.x, q.y + 8, { scale: 0.26 });
      break;
    }
    case "spawn": {
      const q = p || heroAnchor(game);
      fx.spawn("hands", q.x, q.y + 10);
      break;
    }
    case "levelup": {
      const q = p || heroAnchor(game);
      fx.spawn("levelup", q.x, q.y + 4, { scale: 0.26 });
      break;
    }
    case "death": {
      const q = p || heroAnchor(game);
      fx.spawn("necro", q.x, q.y + 4, { scale: 0.42 });
      fx.spawn("boom", q.x, q.y + 6, { scale: 0.16 });
      break;
    }
    case "clear": {
      const q = heroAnchor(game);
      fx.spawn("portal", q.x, q.y, { scale: 0.3 });
      break;
    }
    case "build": {
      const q = p || heroAnchor(game);
      fx.spawn("bloom", q.x, q.y + 8, { scale: 0.26 });
      break;
    }
    case "place": {
      const q = p || heroAnchor(game);
      fx.spawn("poof", q.x, q.y + 8, { scale: 0.22 });
      break;
    }
    case "discard":
    case "overflow": {
      const q = heroAnchor(game);
      fx.spawn("poof", q.x, q.y - 6, { scale: 0.16 });
      break;
    }
    case "gear": {
      const q = heroAnchor(game);
      fx.spawn("coin", q.x, q.y - 4, { scale: 0.2 });
      break;
    }
    case "gear-junk": {
      const q = heroAnchor(game);
      fx.spawn("hit", q.x, q.y - 6, { scale: 0.18 });
      break;
    }
    case "volley": {
      const q = p || heroAnchor(game);
      fx.spawn("arrow", q.x - 8, q.y + 2, { flip: false });
      fx.spawn("arrow", q.x + 6, q.y + 4, { flip: false, scale: 0.24 });
      break;
    }
    case "phase": {
      const q = heroAnchor(game);
      fx.spawn("portal", q.x, q.y, { scale: 0.26 });
      break;
    }
    case "potion": {
      const q = p || heroAnchor(game);
      fx.spawn("heal", q.x, q.y + 6, { scale: 0.24 });
      break;
    }
    case "skill": {
      // 技能是一圈一次的演出：放大一点，保证 30px 的格子里看得见
      const q = p ? { x: p.x, y: p.y } : heroAnchor(game);
      if (e.skill === "ranger") {
        fx.spawn("ring", q.x, q.y + 7, { scale: 1.0 });
        fx.spawn("arrow", q.x - 9, q.y - 1);
        fx.spawn("arrow", q.x + 9, q.y - 1, { flip: true });
      } else if (e.skill === "warrior") {
        fx.spawn("shield", q.x, q.y + 3, { scale: 0.8 });
        fx.spawn("heal", q.x, q.y - 2, { scale: 0.45 });
      } else {
        fx.spawn("necro", q.x, q.y - 2, { scale: 0.7 });
        fx.spawn("sigil", q.x, q.y + 8, { scale: 1.1 });
      }
      break;
    }
    default:
      break;
  }
}

/** 长驻特效：营地篝火（建筑卡 camp 存在时）。幂等，可反复调用。 */
export function ambientFx(fx, game) {
  if (!fx) return;
  if (!fx._ambient) fx._ambient = new Set();
  for (const c of game.cells) {
    if (!c.card || c.card.id !== "camp") continue;
    const key = c.x + "," + c.y;
    if (fx._ambient.has(key)) continue;
    const x = OX + c.x * CELL + CELL_C;
    const y = OY + c.y * CELL + CELL_C + 8;
    const inst = fx.spawn("camp", x, y, { persist: true });
    if (inst) fx._ambient.add(key);
  }
}
