// 随机闭合环路：在 N×N 网格上找一条"不自交、不自我接触"的正交简单环。
// 纯函数 + 注入 rng，方便在 node 里批量跑形状分布。
//
// 约束（由 genRing 保证）：
//   - 环长 12~22 格
//   - 环围出的内部格（放建筑）≥ 6 格
//   - 环外的格子（放地形/巢穴）≥ 10 格
// 找不到就返回 null，由调用方回退到固定矩形环。

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const key = (size, x, y) => y * size + x;

export const MIN_LEN = 12;
export const MAX_LEN = 22;

/**
 * 把环拆成 路径 / 内部 / 外部 三类格子。
 * 内部 = 从地图边界走不到的非路径格（即被环围住的那块）。
 */
export function classifyRing(path, size) {
  const n = size * size;
  const isPath = new Uint8Array(n);
  for (const [x, y] of path) isPath[key(size, x, y)] = 1;

  const outside = new Uint8Array(n);
  const queue = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const k = key(size, x, y);
    if (isPath[k] || outside[k]) return;
    outside[k] = 1;
    queue.push(k);
  };
  for (let i = 0; i < size; i++) {
    push(i, 0); push(i, size - 1); push(0, i); push(size - 1, i);
  }
  while (queue.length) {
    const k = queue.pop();
    const x = k % size, y = (k / size) | 0;
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
  }

  const inner = [], outer = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = key(size, x, y);
      if (isPath[k]) continue;
      (outside[k] ? outer : inner).push([x, y]);
    }
  }
  return { inner, outer };
}

/** DFS 随机游走找简单环；新格必须只与当前格相邻，避免环碰到自己。 */
function walkRing(rng, size, minLen = MIN_LEN, maxLen = MAX_LEN) {
  const LIMIT = 8000;
  // 默认留一圈外缓冲（1..size-2），但允许少量格子贴到地图边界，
  // 形成"向外凸起"的异形环——否则所有形状都只是矩形切角。
  const lo = 1, hi = size - 2;
  const onEdge = (x, y) => x === 0 || y === 0 || x === size - 1 || y === size - 1;
  const MAX_EDGE = Math.max(2, Math.round(size * 0.45)); // 7×7 → 3
  const sx = lo + ((rng() * (hi - lo + 1)) | 0);
  const sy = lo + ((rng() * (hi - lo + 1)) | 0);
  const visited = new Set([key(size, sx, sy)]);
  const path = [[sx, sy]];
  let steps = 0;
  let edgeCount = 0;
  const edgeRun = [0]; // 每格"当前连续贴边数"，回溯时同步 pop

  while (steps++ < LIMIT) {
    const cur = path[path.length - 1];
    const cand = [];
    for (const [dx, dy] of DIRS) {
      const nx = cur[0] + dx, ny = cur[1] + dy;
      const e = onEdge(nx, ny);
      // 非贴边格仍限制在内圈里；贴边格额外放行
      if (!e && (nx < lo || ny < lo || nx > hi || ny > hi)) continue;
      if (e && (nx < 0 || ny < 0 || nx >= size || ny >= size)) continue;
      if (nx === sx && ny === sy) {
        // 回到起点：长度够就作为候选，让"提前闭合 / 再绕一圈"都有机会，
        // 否则环长会永远卡在包围盒周长上，形状单一。
        if (path.length >= minLen && path.length <= maxLen) cand.push([nx, ny]);
        continue;
      }
      const k = key(size, nx, ny);
      if (visited.has(k)) continue;
      if (path.length >= maxLen) continue;
      // 凸起规则：整环贴边格数量有限，且不允许连续 3 格贴边（避免看起来像漏画）
      if (e) {
        if (edgeCount >= MAX_EDGE) continue;
        if (edgeRun[edgeRun.length - 1] >= 2) continue;
      }
      // 新格只能和当前格相邻，否则环会在别处贴住自己；
      // 例外：贴住起点（那是闭环的入口），只允许再有一个额外邻接。
      let adj = 0, touchesStart = false;
      for (const [ex, ey] of DIRS) {
        const ax = nx + ex, ay = ny + ey;
        if (ax < 0 || ay < 0 || ax >= size || ay >= size) continue;
        if (visited.has(key(size, ax, ay))) {
          adj++;
          if (ax === sx && ay === sy) touchesStart = true;
        }
      }
      if (adj !== 1 && !(touchesStart && adj === 2)) continue;
      cand.push([nx, ny]);
    }
    if (cand.length) {
      const pick = cand[(rng() * cand.length) | 0];
      if (pick[0] === sx && pick[1] === sy) return path.slice();
      visited.add(key(size, pick[0], pick[1]));
      path.push(pick);
      if (onEdge(pick[0], pick[1])) {
        edgeCount++;
        edgeRun.push(edgeRun[edgeRun.length - 1] + 1);
      } else {
        edgeRun.push(0);
      }
    } else {
      const last = path.pop();
      visited.delete(key(size, last[0], last[1]));
      if (onEdge(last[0], last[1])) edgeCount--;
      edgeRun.pop();
      if (!path.length) return null;
    }
  }
  return null;
}

/** 生成一个可用的环；多次尝试仍失败则返回 null。 */
export function genRing(rng, size = 7, opts = {}) {
  const {
    minLen = MIN_LEN, maxLen = MAX_LEN, tries = 90,
    minInner = 6, minOuter = 10,
  } = opts;
  for (let t = 0; t < tries; t++) {
    const path = walkRing(rng, size, minLen, maxLen);
    if (!path) continue;
    const cls = classifyRing(path, size);
    if (cls.inner.length >= minInner && cls.outer.length >= minOuter) {
      return { path, inner: cls.inner, outer: cls.outer };
    }
  }
  return null;
}
