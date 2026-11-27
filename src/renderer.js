// 渲染层：240×480 软光栅。地图 7×7，格子 28px，居中。
// 世界坐标 == 屏幕坐标；特效层传 cam {x:120,y:240} 即无偏移。
import {
  W, H, fillRect, ditherRect, rectLine, pixel, pixelA, line, circleLine, disc,
  text, textC, drawSprite, drawShadow, addLight, shadeDarkness, panel, bar,
  hex, mix, clamp, newFrame, clearFrame, composite, CSS,
} from "./pixel.js";
import { SPR, MOB_SPRITE, treeFor } from "./sprites.js";


export const CELL = 30;
export const OX = 15;
export const OY = 78;
export const MAP_PX = CELL * 7;

const TAU = Math.PI * 2;
const hx = (s, a = 255) => (a === 255 ? hex(s) : (a << 24) | (hex(s) & 0xffffff));
const mixc = (a, b, t) => mix(a, b, t);
const hash = (x, y, k = 0) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const ease = (t) => 1 - (1 - t) * (1 - t);

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.ctx.imageSmoothingEnabled = false;
    if (!this.img) this.img = this.ctx.createImageData(W, H);
    this.frame = newFrame(W, H);
    this.t = 0;
    this.placement = null;   // {handIdx, card}
    this.hover = null;       // {x,y}
    this.shake = { x: 0, y: 0 };
    this.debug = false;
    this.particles = [];
    this.rainSeed = 1;
    this.hitFlash = 0;
  }

  /* ------------------------------- 坐标 ---------------------------------- */
  cellXY(x, y) { return { x: OX + x * CELL, y: OY + y * CELL }; }
  cellCenter(x, y) { return { x: OX + x * CELL + CELL / 2, y: OY + y * CELL + CELL / 2 }; }

  cellAtScreen(sx, sy) {
    const x = Math.floor((sx - OX) / CELL);
    const y = Math.floor((sy - OY) / CELL);
    if (x < 0 || y < 0 || x >= 7 || y >= 7) return null;
    return { x, y };
  }

  setPlacement(handIdx, card) { this.placement = handIdx == null ? null : { handIdx, card }; }

  /* ------------------------------- 主绘制 -------------------------------- */
  draw(game, fx, dt = 1 / 60) {
    this.dt = dt;
    this.t += dt;
    const f = this.frame;
    this.lights = [];
    clearFrame(f);
    const region = game.region;
    const sky = region.sky.map((c) => hex(c));
    const grass = region.grass.map((c) => hex(c));
    const dirt = region.dirt.map((c) => hex(c));
    const stone = region.stone.map((c) => hex(c));

    // 屏幕抖动
    const sh = game.battle ? game.battle.shake : 0;
    const amp = sh > 0 ? Math.min(3, sh * 8) : 0;
    this.shake.x = amp ? (hash(this.t * 91, 7, (this.t * 60) | 0) * 2 - 1) * amp : 0;
    this.shake.y = amp ? (hash(this.t * 57, 13, (this.t * 60) | 0) * 2 - 1) * amp : 0;

    // 脉冲衰减
    for (const c of game.cells) if (c.pulse > 0) c.pulse = Math.max(0, c.pulse - dt * 1.8);

    this.drawSky(game, sky, grass);
    this.drawFrameBg();

    const sx = this.shake.x, sy = this.shake.y;
    this.drawTiles(game, grass, dirt, stone, sx, sy);

    // 地面特效（远半边）
    if (fx) fx.draw(f, "back", { x: W / 2, y: H / 2 });

    this.drawWorld(game, sx, sy);

    if (fx) fx.draw(f, "front", { x: W / 2, y: H / 2 });

    this.drawWeather(game, dt);

    // 光照与暗化
    this.drawLight(game, region);
    // ambient 是“保留多少原色”，不是暗化强度；像素画白天要看清地形，所以给到 0.62。
    shadeDarkness(f, this.lights, game.night ? 0.56 : 0.78 + (region.fog || 0) * 0.1,
      game.night ? hex("#0b1020") : hex("#211a26"), 0.34 + (region.fog || 0) * 0.2);

    this.drawFloats(game);
    this.drawEdgeHint(game);
    if (this.debug) this.drawDebug(game);

    composite(f, this.img.data, null, 1);
    this.ctx.putImageData(this.img, 0, 0);
  }

  /* ------------------------------- 背景 ---------------------------------- */
  drawSky(game, sky, grass) {
    const f = this.frame;
    // 竖向渐变
    for (let y = 0; y < H; y += 4) {
      const t = y / H;
      const c = t < 0.5 ? mixc(sky[0], sky[1], t * 2) : mixc(sky[1], sky[2], (t - 0.5) * 2);
      fillRect(f, 0, y, W, 4, c);
    }
    // 天光雾
    ditherRect(f, 0, 66, W, 22, mixc(sky[2], hex("#8fa8b8"), 0.22), 0.2);
    ditherRect(f, 0, 296, W, 44, mixc(sky[2], hex("#000000"), 0.3), 0.3);
    // 星/尘埃
    const n = 26;
    for (let i = 0; i < n; i++) {
      const x = hash(i, 1, 11) * W;
      const y = 30 + hash(i, 2, 12) * 46;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(this.t * 0.9 + i));
      pixelA(f, x, y, hx("#cfd8e8"), 0.25 * tw);
    }
    // 地图两侧的地面
    fillRect(f, 0, 70, W, 224, mixc(grass[0], hex("#05070a"), 0.55));
    // 地图外草簇
    for (let i = 0; i < 40; i++) {
      const left = i % 2 === 0;
      const x = left ? 2 + hash(i, 3, 1) * 12 : 226 + hash(i, 4, 2) * 12;
      const y = 100 + hash(i, 5, 3) * 200;
      pixelA(f, x, y, mixc(grass[1], hex("#000000"), 0.15), 0.7);
      pixelA(f, x + 1, y - 1, mixc(grass[2], hex("#000000"), 0.1), 0.5);
    }
    // 远山剪影：给上方天空一点纵深
    for (let layer = 0; layer < 2; layer++) {
      const base = 66 - layer * 8;
      const col = mixc(mixc(sky[2], hex("#000000"), 0.55 - layer * 0.18), grass[0], 0.2);
      for (let x = 0; x < W; x++) {
        const hh = 6 + layer * 5 + Math.sin(x * 0.09 + layer * 2.3) * 3 + hash(x, layer, 21) * 4;
        const top = Math.round(base - hh);
        for (let y = top; y < base; y++) pixel(f, x, y, col);
      }
    }
  }

  drawFrameBg() {
    const f = this.frame;
    // 地图外框石台
    fillRect(f, 10, 70, 220, 224, hx("#1a1d24"));
    rectLine(f, 10, 70, 220, 224, hx("#3a4150"));
    fillRect(f, 12, 72, 216, 220, hx("#13161c"));
    rectLine(f, 12, 72, 216, 220, hx("#0a0b10"));
    // 四角铆钉
    for (const [cx, cy] of [[10, 70], [226, 70], [10, 290], [226, 290]]) {
      pixel(f, cx, cy, hx("#6a7280"));
      pixel(f, cx + 1, cy, hx("#2c313c"));
    }
    // 上下装饰线
    line(f, 14, 66, 226, 66, hx("#3a4150"), 0.7);
    line(f, 14, 294, 226, 294, hx("#3a4150"), 0.7);
    // 中央十字刻痕
    for (let i = 0; i < 5; i++) {
      pixel(f, 120 - i, 295, hx("#4a5260"));
      pixel(f, 120 + i, 295, hx("#4a5260"));
    }
  }

  /* ------------------------------- 地块 ---------------------------------- */
  drawTiles(game, grass, dirt, stone, sx, sy) {
    const f = this.frame;
    const night = game.night;
    for (const c of game.cells) {
      const { x, y } = this.cellXY(c.x, c.y);
      const px = x + sx, py = y + sy;
      let top, topHi, topLo;
      if (c.kind === "path") {
        top = dirt[1]; topHi = dirt[2]; topLo = dirt[0];
      } else if (c.kind === "inner") {
        top = stone[1]; topHi = stone[2]; topLo = stone[0];
      } else {
        top = grass[1]; topHi = grass[2]; topLo = grass[0];
      }
      if (c.card) {
        if (c.card.kind === "terrain") {
          const cc = hex(c.card.color);
          top = mixc(top, cc, 0.32); topHi = mixc(topHi, cc, 0.5); topLo = mixc(topLo, cc, 0.2);
        } else if (c.card.kind === "enemy") {
          top = mixc(top, hex(c.card.color), 0.25); topHi = mixc(topHi, hex(c.card.color), 0.4);
        } else if (c.card.kind === "building") {
          top = stone[1]; topHi = stone[2]; topLo = stone[0];
        }
      }
      // 顶面
      fillRect(f, px + 1, py + 1, CELL - 2, CELL - 2, top);
      // 高台边缘
      fillRect(f, px + 1, py + 1, CELL - 2, 2, topHi);
      fillRect(f, px + 1, py + CELL - 3, CELL - 2, 2, topLo);
      fillRect(f, px + 1, py + 1, 1, CELL - 2, mixc(topHi, top, 0.5));
      fillRect(f, px + CELL - 2, py + 1, 1, CELL - 2, mixc(topLo, top, 0.5));
      // 格子缝
      rectLine(f, px, py, CELL, CELL, hx("#0a0c10"));
      pixel(f, px + CELL - 1, py, hx("#0a0c10"));

      // 纹理
      this.tileTexture(c, px, py, top, topHi, topLo, night);

      // 路径格：一圈深色路缘，让"环路"在草地上读得出来
      if (c.kind === "path") {
        rectLine(f, px + 3, py + 3, CELL - 6, CELL - 6, mixc(topLo, hx("#15100a"), 0.6));
        rectLine(f, px + 4, py + 4, CELL - 8, CELL - 8, mixc(topHi, hx("#fff0d0"), 0.18));
      }

      // 卡牌效果
      if (c.card) {
        this.tileCard(c, px, py);
        // 已占用的格子描一圈卡牌色内框，让"哪里放了牌"一眼可辨
        const cc = hex(c.card.color);
        rectLine(f, px + 2, py + 2, CELL - 4, CELL - 4, mixc(top, cc, 0.7));
        pixel(f, px + 3, py + 3, mixc(cc, hx("#ffffff"), 0.25));
      }

      // 可放置高亮
      if (this.placement && game.canPlace(this.placement.handIdx, c.x, c.y).ok) {
        const ok = this.placement.card.kind;
        const col = ok === "building" ? hx("#9ad0ff") : ok === "enemy" ? hx("#ff8a6a") : hx("#8fe08f");
        const p = 0.35 + 0.3 * Math.sin(this.t * 4 + c.x + c.y);
        rectLine(f, px + 2, py + 2, CELL - 4, CELL - 4, col);
        for (const [ax, ay] of [[2, 2], [CELL - 5, 2], [2, CELL - 5], [CELL - 5, CELL - 5]]) {
          pixelA(f, px + ax, py + ay, col, p);
        }
      }
      if (c.pulse > 0) {
        const k = c.pulse;
        rectLine(f, px + 1, py + 1, CELL - 2, CELL - 2, mixc(hx("#ffffff"), top, 1 - k));
        for (let i = 0; i < 6; i++) {
          const a = hash(i, c.x, c.y) * TAU;
          pixelA(f, px + 14 + Math.cos(a) * 14, py + 14 + Math.sin(a) * 14, hx("#ffffff"), k);
        }
      }
      if (this.hover && this.hover.x === c.x && this.hover.y === c.y) {
        rectLine(f, px + 1, py + 1, CELL - 2, CELL - 2, hx("#ffffff"));
      }
    }

    // 路径箭头（流动）
    const pc = game.pathCells;
    for (let i = 0; i < pc.length; i++) {
      const a = pc[i];
      const b = pc[(i + 1) % pc.length];
      const c = this.cellCenter(a.x, a.y);
      const phase = ((this.t * 0.55 + i / pc.length) % 1);
      const k = Math.sin(phase * Math.PI);
      const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
      const ax = c.x + sx + dx * 3, ay = c.y + sy + 7 + dy * 3;
      const col = mixc(hx("#c8a878"), hx("#ffffff"), 0.25 + k * 0.5);
      if (k > 0.15) {
        pixelA(f, ax, ay, col, k);
        pixelA(f, ax - dx - dy, ay - dy + dx, col, k * 0.7);
        pixelA(f, ax - dx + dy, ay - dy - dx, col, k * 0.7);
      }
    }
  }

  tileTexture(c, px, py, top, topHi, topLo, night) {
    const f = this.frame;
    if (c.kind === "path") {
      for (let i = 0; i < 7; i++) {
        const x = px + 3 + hash(c.x, c.y, i) * 22;
        const y = py + 3 + hash(c.x, c.y, i + 9) * 22;
        pixelA(f, x, y, mixc(topLo, topHi, hash(i, c.x, 3)), 0.7);
      }
      // 车辙
      pixelA(f, px + 4, py + 13, topLo, 0.5);
      pixelA(f, px + 5, py + 14, topLo, 0.5);
    } else if (c.kind === "inner") {
      rectLine(f, px + 4, py + 4, CELL - 8, CELL - 8, topLo);
      pixelA(f, px + 9, py + 9, topHi, 0.6);
      pixelA(f, px + 18, py + 17, topLo, 0.6);
    } else {
      // 草
      for (let i = 0; i < 6; i++) {
        const x = px + 3 + hash(c.x, c.y, i + 1) * 22;
        const y = py + 3 + hash(c.x, c.y, i + 7) * 22;
        const h = 1 + ((hash(c.x, c.y, i + 11) * 2) | 0);
        pixelA(f, x, y, mixc(topHi, hx("#ffffff"), 0.15), 0.7);
        pixelA(f, x, y - h, mixc(topHi, hx("#ffffff"), 0.1), 0.5);
      }
    }
  }

  tileCard(c, px, py) {
    const f = this.frame;
    const card = c.card;
    if (card.kind === "terrain") {
      const col = hex(card.color);
      if (card.id === "forest") {
        // 树在 drawWorld 里画
      } else if (card.id === "rock") {
        // 岩石在 drawWorld
      } else if (card.id === "graveyard") {
        // 墓碑
      } else if (card.id === "river") {
        for (let i = 0; i < 4; i++) {
          const y = py + 6 + i * 5;
          ditherRect(f, px + 3, y, 22, 2, mixc(col, hx("#bfe0f0"), 0.5), 0.5);
        }
      } else if (card.id === "sand") {
        for (let i = 0; i < 10; i++) {
          const x = px + 3 + hash(c.x, c.y, i) * 22;
          const y = py + 4 + hash(c.x, c.y, i + 5) * 20;
          pixelA(f, x, y, mixc(col, hx("#fff0b0"), 0.4), 0.8);
        }
      } else if (card.id === "swamp") {
        disc(f, px + 14, py + 16, 6, mixc(col, hx("#22301e"), 0.4), 0.6);
        pixelA(f, px + 10, py + 14, mixc(col, hx("#8fce6a"), 0.4), 0.7);
        pixelA(f, px + 17, py + 18, mixc(col, hx("#8fce6a"), 0.3), 0.6);
      } else if (card.id === "grove") {
        for (let i = 0; i < 5; i++) {
          const x = px + 6 + hash(i, c.x, c.y) * 16;
          pixelA(f, x, py + 18 + hash(i, c.x, 2) * 5, mixc(col, hx("#ffffff"), 0.35), 0.85);
        }
      }
    } else if (card.kind === "enemy") {
      // 暗坑 + 骨
      disc(f, px + 14, py + 16, 8, hx("#0a0c10"), 0.85);
      circleLine(f, px + 14, py + 16, 8, mixc(hex(card.color), hx("#000000"), 0.4), 0.7);
      pixelA(f, px + 10, py + 17, hx("#d8d8d0"), 0.9);
      pixelA(f, px + 11, py + 16, hx("#d8d8d0"), 0.9);
      pixelA(f, px + 17, py + 18, hx("#d8d8d0"), 0.7);
    } else if (card.kind === "building") {
      // 石台
      fillRect(f, px + 3, py + 18, 22, 5, hx("#3a3d44"));
      fillRect(f, px + 3, py + 18, 22, 1, hx("#5a5f6a"));
      fillRect(f, px + 3, py + 23, 22, 1, hx("#22242a"));
    }
  }

  /* ------------------------------- 世界 ---------------------------------- */
  drawWorld(game, sx, sy) {
    const f = this.frame;
    const dd = [];
    const push = (y, fn) => dd.push({ y, fn });

    // 地形物体
    for (const c of game.cells) {
      if (!c.card) continue;
      if (c.card.kind === "terrain") {
        const { x, y } = this.cellXY(c.x, c.y);
        const cx = x + CELL / 2 + sx, foot = y + CELL - 3 + sy;
        if (c.card.id === "forest") {
          const spr = treeFor(game.phase, c.x, c.y);
          push(foot, () => this.drawProp(spr, cx, foot, 1 + cellHash(c) * 0.1, game));
        } else if (c.card.id === "rock") {
          push(foot, () => this.drawProp(SPR.rock, cx, foot, 1, game));
        } else if (c.card.id === "graveyard") {
          push(foot, () => this.drawProp(SPR.grave, cx, foot, 1, game));
        } else if (c.card.id === "grove") {
          push(foot, () => this.drawProp(SPR.grass, cx, foot, 1, game));
        } else if (c.card.id === "sand") {
          push(foot, () => this.drawProp(SPR.dune, cx, foot, 1, game));
        } else if (c.card.id === "river") {
          // 河面波光
          push(foot, () => {
            for (let i = 0; i < 3; i++) {
              const yy = foot - 20 + i * 6 + Math.sin(this.t * 2 + i) * 1;
              line(f, cx - 10, yy, cx + 10, yy, hx("#bfe0f0"), 0.18);
            }
          });
        }
      } else if (c.card.kind === "building") {
        const { x, y } = this.cellXY(c.x, c.y);
        const cx = x + CELL / 2 + sx, foot = y + CELL - 3 + sy;
        const spr = SPR["b-" + c.card.id] || SPR["b-camp"];
        push(foot, () => {
          this.drawProp(spr, cx, foot, 1, game);
          this.drawBuildingGlow(c, cx, foot, game);
        });
      } else if (c.card.kind === "enemy") {
        const { x, y } = this.cellXY(c.x, c.y);
        const cx = x + CELL / 2 + sx, foot = y + CELL - 4 + sy;
        push(foot, () => {
          this.drawProp(SPR.hole, cx, foot, 1, game, 0.7);
          // 巢穴的眼睛
          const on = Math.sin(this.t * 2.5 + c.x) > 0;
          if (on) {
            pixel(f, cx - 4, foot - 3, hx(c.card.color));
            pixel(f, cx + 4, foot - 3, hx(c.card.color));
          }
        });
      }
    }

    // 守卫敌人
    for (const c of game.pathCells) {
      if (!c.guard || (game.battle && game.battle.cell === c.pathIndex)) continue;
      const { x, y } = this.cellXY(c.x, c.y);
      const cx = x + CELL / 2 + sx, cy = y + CELL / 2 + sy;
      const guard = c.guard;
      const n = Math.min(3, guard.mobs.length);
      for (let i = 0; i < n; i++) {
        const m = guard.mobs[i];
        const spr = SPR[MOB_SPRITE[m.id]] || SPR.slime;
        const ox = (i - (n - 1) / 2) * 7;
        const oy = i % 2 === 0 ? 0 : -3;
        const foot = cy + 7 + oy;
        push(foot, () => {
          drawShadow(f, cx + ox, foot, 5, 2, 0.35);
          drawSprite(f, spr, cx + ox - spr.w / 2, foot - spr.h, { shadow: false });
        });
      }
    }

    // 战斗单位
    if (game.battle) {
      const B = game.battle;
      const { x, y } = this.cellXY(B.x, B.y);
      const cx = x + CELL / 2 + sx, cy = y + CELL / 2 + sy;
      const slots = [[10, 8], [-9, 4], [4, -6]];
      B.enemies.forEach((e, i) => {
        if (e.hp <= 0) return;
        const spr = SPR[MOB_SPRITE[e.id]] || SPR.slime;
        const s = slots[i % 3];
        const ex = cx + s[0], ey = cy + s[1];
        push(ey, () => this.drawEnemy(e, spr, ex, ey, game));
      });
      // 英雄
      const hx0 = cx - 2, hy0 = cy + 9;
      push(hy0, () => this.drawHero(game, hx0, hy0));
    } else {
      // 行走英雄
      const pos = game.posOf(game.hero.cell);
      const { x, y } = this.cellXY(pos.x, pos.y);
      const cx = x + CELL / 2 + sx, cy = y + CELL / 2 + sy;
      const bob = game.hero.walking ? Math.abs(Math.sin(game.hero.walkT * Math.PI * 3)) * 2 : 0;
      push(cy + 8, () => this.drawHero(game, cx, cy + 8 - bob));
    }

    dd.sort((a, b) => a.y - b.y);
    for (const d of dd) d.fn();
  }

  drawProp(spr, cx, foot, k, game, alpha = 1) {
    const f = this.frame;
    const x = Math.round(cx - spr.w / 2);
    const y = Math.round(foot - spr.h);
    drawShadow(f, cx, foot, spr.w * 0.42, 3, 0.38);
    drawSprite(f, spr, x, y, { alpha });
    if (game.night) {
      // 夜间轮廓微光
      pixelA(f, x + 1, y + 1, hx("#9ab0d0"), 0.12);
    }
  }

  drawBuildingGlow(c, cx, foot, game) {
    const f = this.frame;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 3 + c.x * 2);
    const col = hx(c.card.color);
    if (c.card.id === "camp") {
      // 火苗
      for (let i = 0; i < 3; i++) {
        const x = cx - 4 + i * 4 + Math.sin(this.t * 7 + i) * 1;
        const y = foot - 4 - Math.abs(Math.sin(this.t * 5 + i)) * 3;
        pixelA(f, x, y, mixc(col, hx("#ffe08a"), pulse), 0.9);
        pixelA(f, x, y + 1, col, 0.7);
      }
      this.lights.push({ x: cx, y: foot - 4, r: 30 + pulse * 4, color: hx("#ff9a40"), k: 0.5 });
    } else if (c.card.id === "altar" || c.card.id === "shrine") {
      for (let i = 0; i < 4; i++) {
        const a = this.t * 1.4 + i * 1.57;
        pixelA(f, cx + Math.cos(a) * 7, foot - 8 + Math.sin(a) * 3, hx("#ffffff"), 0.5 + pulse * 0.4);
      }
      this.lights.push({ x: cx, y: foot - 8, r: 20, color: hx("#b08ad0"), k: 0.35 });
    } else if (c.card.id === "forge") {
      pixelA(f, cx + 4, foot - 12 - pulse * 2, hx("#ffb060"), 0.7);
      this.lights.push({ x: cx + 4, y: foot - 12, r: 18, color: hx("#ff7a30"), k: 0.35 });
    } else if (c.card.id === "tower" || c.card.id === "watchtower") {
      pixelA(f, cx - 4, foot - 22, hx("#ffd76b"), 0.6 + pulse * 0.3);
      this.lights.push({ x: cx, y: foot - 20, r: 16, color: hx("#ffd76b"), k: 0.25 });
    }
  }

  drawEnemy(e, spr, cx, foot, game) {
    const f = this.frame;
    const flash = e.hitT > 0 ? Math.min(1, e.hitT * 5) : 0;
    drawShadow(f, cx, foot, spr.w * 0.45, 3, 0.4);
    drawSprite(f, spr, Math.round(cx - spr.w / 2), Math.round(foot - spr.h), { flash });
    // 血条
    const w = Math.max(14, spr.w + 4);
    const y = foot - spr.h - 5;
    bar(f, cx - w / 2, y, w, 3, e.hp / e.maxHp, e.boss ? hx("#e0a43a") : hx("#d4544a"), {
      bg: hx("#2a1418"), border: hx("#0a0a0e"),
    });
    if (e.boss) {
      textC(f, "BOSS", cx, y - 8, hx("#ffd76b"), { scale: 1 });
    } else if (e.elite) {
      pixel(f, cx - w / 2 - 2, y + 1, hx("#ffd76b"));
      pixel(f, cx + w / 2 + 1, y + 1, hx("#ffd76b"));
    }
  }

  drawHero(game, cx, foot) {
    const f = this.frame;
    const spr = SPR.hero;
    drawShadow(f, cx, foot, 5, 2.4, 0.45);
    // 技能生效期间：脚下一圈脉冲光环，让"技能正在生效"有持续可见的反馈
    const hb = game.hero;
    const buffOn = (hb.buffHaste || 0) > 0 || (hb.buffGuard || 0) > 0;
    if (buffOn) {
      const ph = (this.t * 1.6) % 1;
      const col = (hb.buffGuard || 0) > 0 ? "#ffd884" : "#9fe8ff";
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + this.t * 1.4;
        const rr = 7 + ph * 4;
        pixelA(f, Math.round(cx + Math.cos(a) * rr), Math.round(foot - 2 + Math.sin(a) * rr * 0.45), hx(col), 0.75 * (1 - ph));
      }
      addLight(f, cx, foot - 4, 16 + ph * 6, col, 0.28 * (1 - ph));
    }
    const bob = 0;
    drawSprite(f, spr, Math.round(cx - spr.w / 2), Math.round(foot - spr.h - bob), {
      flash: game.battle && game.battle.shake > 0.1 ? 0.15 : 0,
    });
    // 剑光在攻击时（由特效表现），这里画一个随战斗节奏闪的手持点
    if (game.battle) {
      const t = game.battle.heroCd || 0;
      if (t < 0.12) {
        const a = -0.9 + Math.sin(this.t * 20) * 0.2;
        const bx = cx + 6, by = foot - 9;
        for (let i = 0; i < 5; i++) {
          pixelA(f, bx + Math.cos(a) * i, by + Math.sin(a) * i, hx("#ffffff"), 0.9 - i * 0.12);
        }
      }
    }
  }

  drawFloats(game) {
    const f = this.frame;
    for (const fl of game.floats) {
      if (fl.t < 0) continue;
      const k = 1 - fl.t / fl.life;
      const { x, y } = this.cellCenter(fl.x, fl.y);
      const yy = y - 12 - fl.t * fl.vy;
      const alpha = k > 0.75 ? (1 - k) * 4 : Math.min(1, k * 2.5);
      const col = fl.color ? hex(fl.color) : hx("#ffffff");
      const cc = mixc(col, hx("#000000"), 1 - alpha);
      const sc = fl.crit ? 2 : 1;
      textC(f, fl.text, x + 1, yy + 1, hx("#000000"), { scale: sc });
      textC(f, fl.text, x, yy, cc, { scale: sc });
    }
  }

  drawLight(game, region) {
    const pos = game.battle
      ? this.cellCenter(game.battle.x, game.battle.y)
      : (() => {
        const p = game.posOf(game.hero.cell);
        return this.cellCenter(p.x, p.y);
      })();
    this.lights.push({ x: pos.x, y: pos.y, r: game.night ? 34 : 22, color: hx("#ffcf8a"), k: game.night ? 0.35 : 0.12 });
    if (game.battle) {
      for (const e of game.battle.enemies) {
        if (e.hp <= 0) continue;
        if (e.boss) this.lights.push({ x: pos.x, y: pos.y - 8, r: 46, color: hx("#e06040"), k: 0.45 });
      }
    }
    if (game.night) {
      // 地图边角冷光
      this.lights.push({ x: 20, y: 92, r: 40, color: hx("#4060a0"), k: 0.18 });
      this.lights.push({ x: 220, y: 300, r: 40, color: hx("#4060a0"), k: 0.18 });
    }
  }

  drawWeather(game, dt) {
    const f = this.frame;
    const r = game.region;
    if (r.weather === "rain") {
      for (let i = 0; i < 42; i++) {
        const sp = 120 + hash(i, 3, 1) * 90;
        const x = (hash(i, 1, 2) * (W + 60) - 30 + this.t * 18) % (W + 60) - 30;
        const y = (hash(i, 2, 3) * 260 + this.t * sp) % 230 + 100;
        const len = 4 + hash(i, 4, 4) * 5;
        line(f, x, y, x - 2, y + len, hx("#8fb8d8"), 0.16);
      }
      ditherRect(f, 0, 62, W, 26, hx("#0a1824"), 0.14);
    } else if (r.weather === "ash") {
      for (let i = 0; i < 46; i++) {
        const sp = 12 + hash(i, 3, 5) * 20;
        const x = (hash(i, 1, 6) * W + Math.sin(this.t * 1.2 + i) * 8) % W;
        const y = (hash(i, 2, 7) * 230 + this.t * sp) % 230 + 100;
        pixelA(f, x, y, hash(i, 5, 8) > 0.6 ? hx("#ffb070") : hx("#8a8078"), 0.42);
      }
      ditherRect(f, 0, 62, W, 26, hx("#2a120c"), 0.14);
    } else {
      // 翠野：飘浮孢子
      for (let i = 0; i < 24; i++) {
        const x = (hash(i, 1, 9) * W + Math.sin(this.t * 0.5 + i) * 10) % W;
        const y = 120 + (hash(i, 2, 10) * 190 + this.t * 6) % 190;
        pixelA(f, x, y, hx("#c8e8a0"), 0.3 + 0.3 * Math.sin(this.t + i));
      }
    }
  }

  drawEdgeHint(game) {
    const f = this.frame;
    // 地图下方：圈内进度轨，当前格高亮，首领路径格标红点
    const n = game.pathCells.length;
    const gap = n > 18 ? 1 : n > 14 ? 2 : 3;
    const cellW = Math.max(3, Math.min(9, Math.floor((206 - (n - 1) * gap) / n)));
    const total = n * cellW + (n - 1) * gap;
    const x0 = Math.round((W - total) / 2);
    const y = 298;
    const bossCell = game.boss && game.boss.cell;
    const hx0 = game.hero.cell;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (cellW + gap);
      const passed = i < hx0;
      const here = i === hx0;
      if (here) {
        fillRect(f, x - 1, y - 1, cellW + 2, 6, hx("#e0c060"));
        fillRect(f, x, y, cellW - 2, 4, hx("#fff0b0"));
      } else if (passed) {
        fillRect(f, x, y, cellW, 4, hx("#3d5a3a"));
      } else {
        fillRect(f, x, y, cellW, 4, hx("#23272f"));
      }
      if (i === bossCell) fillRect(f, x + 2, y + 5, cellW - 4, 2, hx("#c8503f"));
    }
    // 首领进度点
    const by = 316;
    const m = game.boss ? game.boss.needed : 4;
    for (let i = 0; i < m; i++) {
      const x = 120 - (m - 1) * 5 + i * 10;
      if (i < game.boss.progress) {
        fillRect(f, x - 1, by, 4, 3, hx("#e0a43a"));
      } else {
        rectLine(f, x - 1, by, 4, 3, hx("#3a404c"));
      }
    }
  }

  drawDebug(game) {
    const f = this.frame;
    for (const c of game.cells) {
      const { x, y } = this.cellXY(c.x, c.y);
      text(f, c.x + "," + c.y, x + 2, y + 2, hx("#ff00ff"), { scale: 1 });
    }
  }
}

function cellHash(c) { return hash(c.x, c.y, 99); }








