// [游戏代码] 可通行网格与 A* 寻路
//
// 纯计算，不碰画面。数据来自 213-map-data.js。在 Node 里和它一起测：tools/test-map.js；
// 全图连通性巡检：tools/check-map.mjs（要开浏览器，因为地标的碰撞体只有游戏里才有）。
//
// 做法：
//   - 把一个区域切成 MAP_CELL 米见方的格子，每格记一个「走这儿的代价」：0 是走不了，数字越大越难走。
//   - 标「走不了」：景物的碰撞体（圆）和障碍物碰到的格子；冰脊（折线）两侧碰到的格子全部封死，不留缝。
//   - 代价：压实雪 1，老路上 0.7，贴着障碍的格子贵一点，让路线离障碍远些。
//   - 冻河冰面按轮胎在冰上的风险加价。河只有 10 到 25 米宽，比格子还窄，按格算的话紧挨着河的老路会整条被当成冰面，
//     所以冰面不按格算：一段路实际在冰上走了多长，就按多长加价。
//   - A* 在格子上找最省的路，再把格子中心连成的折线「拉直」：能直着走到的两格之间，中间的格子都省掉。
//   - 最后收个尾：几米长的小碎步、十几度的小拐角抹平，路线看起来才像一条路。
//     拉直之前要查这条直线两边够不够宽（离障碍物至少留 clearance）。
// 路线只是建议，不限制车怎么开。

const NAV_RULES = {
  blockMargin: 3, // 障碍物之外再留这么宽，碰到的格子才封（车的半宽加一点余量）
  clearance: 6, // 拉直后的路线离障碍物至少这么远
  startTolerance: 14, // 路线开头离车这么远以内不查障碍：车已经在那儿了
  shortcutSlack: 0.06, // 抄近路时，近路的走过代价最多比原路线贵这么多个百分点
  shortcutFree: 0.24, // 另加这么多的「免罚」（单位是「一格」，约等于 4 米雪地）：省掉很短的绕路不算作弊
  tidyAngle: 0.2, // 收尾去小碎步：拐角不到这么大的点可以省掉
  tidyDetour: 10, // 多绕的路不到这么长的点也可以省掉
  tidyIce: 4, // 省掉之后，冰面最多只许多走这么长
  arriveMargin: 4, // 路线终点落在点位范围里，离外沿至少这么远
  roadRadius: 20, // 格子中心离老路这么近就算「在路上」
  roadCost: 0.7,
  edgeCost: 1.25,
  riskCost: { 1: 1, 2: 2, 3: 5 }, // 在冰上：低风险不加价，中风险 2 倍，高风险 5 倍。倍数要大，路线才会为了躲开冰面多绕一段
  sampleStep: 4, // 沿线取样的间隔
  iceStep: 4, // 量「这段路在冰上走了多长」的取样间隔
};

// ---- 网格 ----

function createNavGrid(bounds, cell = MAP_CELL) {
  const cols = Math.ceil((bounds.x1 - bounds.x0) / cell);
  const rows = Math.ceil((bounds.z1 - bounds.z0) / cell);
  const size = cols * rows;
  return {
    bounds,
    cell,
    cols,
    rows,
    blocked: new Uint8Array(size),
    ice: new Uint8Array(size),
    road: new Uint8Array(size),
    edge: new Uint8Array(size),
    cost: new Float32Array(size),
  };
}

function cellCenter(grid, col, row) {
  return { x: grid.bounds.x0 + (col + 0.5) * grid.cell, z: grid.bounds.z0 + (row + 0.5) * grid.cell };
}

// 世界坐标落在哪一格。出了范围返回 null。
function cellAt(grid, x, z) {
  const col = Math.floor((x - grid.bounds.x0) / grid.cell);
  const row = Math.floor((z - grid.bounds.z0) / grid.cell);
  return col >= 0 && col < grid.cols && row >= 0 && row < grid.rows ? { col, row } : null;
}

// 圆碰到的格子全部标 1：圆和格子方块有交集就算。target 是 blocked、road 或 ice。
function markDisc(grid, target, x, z, radius) {
  const { bounds, cell } = grid;
  const half = cell / 2;
  const col0 = Math.max(0, Math.floor((x - radius - bounds.x0) / cell));
  const col1 = Math.min(grid.cols - 1, Math.floor((x + radius - bounds.x0) / cell));
  const row0 = Math.max(0, Math.floor((z - radius - bounds.z0) / cell));
  const row1 = Math.min(grid.rows - 1, Math.floor((z + radius - bounds.z0) / cell));
  for (let row = row0; row <= row1; row++) {
    const dz = Math.max(0, Math.abs(z - (bounds.z0 + (row + 0.5) * cell)) - half);
    for (let col = col0; col <= col1; col++) {
      const dx = Math.max(0, Math.abs(x - (bounds.x0 + (col + 0.5) * cell)) - half);
      if (dx * dx + dz * dz <= radius * radius) target[row * grid.cols + col] = 1;
    }
  }
}

// 一条折线两侧 radius 以内碰到的格子全部标 1。沿线每 2 米取一个点，冰脊这种细长障碍就不会漏格。
function markBand(grid, target, points, radius) {
  for (const spot of walkPolyline(points, 2)) markDisc(grid, target, spot.x, spot.z, radius);
}

// 贴着封死格子的格子标成 edge。
function markEdges(grid) {
  const { cols, rows, blocked, edge } = grid;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const index = row * cols + col;
      if (blocked[index]) continue;
      let near = 0;
      for (let dr = -1; dr <= 1 && !near; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const c = col + dc;
          const r = row + dr;
          if ((dc || dr) && c >= 0 && c < cols && r >= 0 && r < rows && blocked[r * cols + c]) {
            near = 1;
            break;
          }
        }
      }
      edge[index] = near;
    }
  }
}

// 冻河冰面的左右边界。原版的 iceFactor（050 分片）大于 0.55 算冰面，化简后就是「离河中心线不到 河宽 + 0.57 米」。
// 这里不用 iceFactor 本身，是因为它用到的 smoothstep 在 Node 里测的时候拿不到。
// 边界那个数是解方程 smoothstep(t) = 0.45 得来的，这里直接二分算出来，免得手抄的位数不够准。
const RIVER_ICE_EDGE = (() => {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (mid * mid * (3 - 2 * mid) < 0.45) low = mid;
    else high = mid;
  }
  return 5.5 * low - 2;
})();
function riverIceBand(z) {
  const center = channelCenter(z);
  const half = channelWidth(z) + RIVER_ICE_EDGE;
  return [center - half, center + half];
}
function isRiverIce(x, z) {
  const [x0, x1] = riverIceBand(z);
  return x > x0 && x < x1;
}

// 把冻河标到网格上：河碰到的格子标成「挨着冻河」。冰面只可能出现在这些格子里，冰面加价也只在这里按实际长度算。
// 按格子中心标不行：河只有 10 到 25 米宽，格子有 16 米大，标出来会断成一串格子，路线就能从缝里「免费」过河。
function markIceBand(grid) {
  const { bounds, cell, cols, rows } = grid;
  for (let row = 0; row < rows; row++) {
    const z0 = bounds.z0 + row * cell;
    for (let col = 0; col < cols; col++) {
      const x0 = bounds.x0 + col * cell;
      let ice = 0;
      for (let z = z0; z <= z0 + cell + 0.01 && !ice; z += 2) {
        const [band0, band1] = riverIceBand(z);
        if (band1 >= x0 && band0 <= x0 + cell) ice = 1;
      }
      grid.ice[row * cols + col] = ice;
    }
  }
}

// 按当前轮胎给每格定个基础价：压实雪 1，老路 0.7，贴着障碍 1.25，封死 0。tires 是配件编号。
// 冰面的加价（iceCost）单独存着，不并进格子：见文件开头的说明。
function weightNavGrid(grid, tires = "at") {
  const iceCost = NAV_RULES.riskCost[getRisk(tires, "ice")] ?? NAV_RULES.riskCost[3];
  for (let i = 0; i < grid.cost.length; i++) {
    if (grid.blocked[i]) {
      grid.cost[i] = 0;
      continue;
    }
    grid.cost[i] = (grid.road[i] ? NAV_RULES.roadCost : 1) * (grid.edge[i] ? NAV_RULES.edgeCost : 1);
  }
  ((grid.iceCost = iceCost), (grid.tires = tires));
}

// ---- A* ----

// 最小堆：按 f 从小到大弹出格子编号。
const NavHeap = class {
  constructor() {
    this.items = [];
    this.keys = [];
  }
  get size() {
    return this.items.length;
  }
  push(item, key) {
    const items = this.items;
    const keys = this.keys;
    let i = items.length;
    (items.push(item), keys.push(key));
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (keys[parent] <= key) break;
      ((items[i] = items[parent]), (keys[i] = keys[parent]));
      i = parent;
    }
    ((items[i] = item), (keys[i] = key));
  }
  pop() {
    const items = this.items;
    const keys = this.keys;
    const top = items[0];
    const lastItem = items.pop();
    const lastKey = keys.pop();
    if (items.length) {
      let i = 0;
      const n = items.length;
      while (true) {
        let child = i * 2 + 1;
        if (child >= n) break;
        if (child + 1 < n && keys[child + 1] < keys[child]) child++;
        if (keys[child] >= lastKey) break;
        ((items[i] = items[child]), (keys[i] = keys[child]));
        i = child;
      }
      ((items[i] = lastItem), (keys[i] = lastKey));
    }
    return top;
  }
};

// 离某一格最近的能走的格子（先找它自己，再一圈圈往外）。
function nearestOpenCell(grid, cell) {
  if (!cell) return null;
  const { cols, rows, cost } = grid;
  const isOpen = (col, row) => col >= 0 && col < cols && row >= 0 && row < rows && cost[row * cols + col] > 0;
  if (isOpen(cell.col, cell.row)) return cell;
  for (let radius = 1; radius <= 8; radius++) {
    let best = null;
    let bestDistance = Infinity;
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== radius || !isOpen(cell.col + dc, cell.row + dr)) continue;
        const distance = dc * dc + dr * dr;
        if (distance < bestDistance) {
          best = { col: cell.col + dc, row: cell.row + dr };
          bestDistance = distance;
        }
      }
    }
    if (best) return best;
  }
  return null;
}

// 在格子上找一条从 start 到 goal 最省的路，返回经过的格子（含头尾）。找不到返回 null。
function findGridPath(grid, start, goal) {
  const { cols, rows, cost, ice, bounds, cell } = grid;
  const iceCost = grid.iceCost ?? 1;
  const size = cols * rows;
  const startIndex = start.row * cols + start.col;
  const goalIndex = goal.row * cols + goal.col;
  const minCost = NAV_RULES.roadCost;
  const heuristic = (col, row) => {
    const dx = Math.abs(col - goal.col);
    const dz = Math.abs(row - goal.row);
    return (Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz)) * minCost;
  };
  const gScore = new Float64Array(size).fill(Infinity);
  const parent = new Int32Array(size).fill(-1);
  const done = new Uint8Array(size);
  const heap = new NavHeap();
  (heap.push(startIndex, heuristic(start.col, start.row)), (gScore[startIndex] = 0));
  while (heap.size) {
    const index = heap.pop();
    if (done[index]) continue;
    done[index] = 1;
    if (index === goalIndex) {
      const cells = [];
      for (let at = index; at !== -1; at = parent[at]) cells.push({ col: at % cols, row: Math.floor(at / cols) });
      return cells.reverse();
    }
    const col = index % cols;
    const row = Math.floor(index / cols);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
        const next = r * cols + c;
        if (done[next] || cost[next] === 0) continue;
        // 斜着走不许切角：两边的正交格子都得能走
        if (dc && dr && (cost[row * cols + c] === 0 || cost[r * cols + col] === 0)) continue;
        // 代价 = 长度 × 这一格的基础价。两头有一头挨着冻河的话，再加上实际在冰上走过那一段的加价
        let score = gScore[index] + cost[next] * (dc && dr ? Math.SQRT2 : 1);
        if (iceCost > 1 && (ice[index] || ice[next]))
          score += iceExtra(
            grid,
            bounds.x0 + (col + 0.5) * cell,
            bounds.z0 + (row + 0.5) * cell,
            bounds.x0 + (c + 0.5) * cell,
            bounds.z0 + (r + 0.5) * cell
          );
        if (score < gScore[next]) {
          ((gScore[next] = score), (parent[next] = index));
          heap.push(next, score + heuristic(c, r));
        }
      }
    }
  }
  return null;
}

// ---- 障碍物查询与「这条直线够不够宽」----

// 把圆按位置分桶，查「这点附近有哪些圆」不用把所有圆都过一遍。
function createObstacleIndex(circles, bucket = 64) {
  const buckets = new Map();
  const add = (key, index) => {
    const list = buckets.get(key);
    if (list) list.push(index);
    else buckets.set(key, [index]);
  };
  circles.forEach((circle, index) => {
    const reach = circle.r + 40; // 查询时只需要知道 40 米以内的圆
    const c0 = Math.floor((circle.x - reach) / bucket);
    const c1 = Math.floor((circle.x + reach) / bucket);
    const r0 = Math.floor((circle.z - reach) / bucket);
    const r1 = Math.floor((circle.z + reach) / bucket);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) add(`${c},${r}`, index);
  });
  return {
    circles,
    bucket,
    // 离 (x, z) 不超过 reach 的圆的编号
    query(x, z, reach, out) {
      out.length = 0;
      const c0 = Math.floor((x - reach) / bucket);
      const c1 = Math.floor((x + reach) / bucket);
      const r0 = Math.floor((z - reach) / bucket);
      const r1 = Math.floor((z + reach) / bucket);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const list = buckets.get(`${c},${r}`);
          if (list) for (const index of list) if (!out.includes(index)) out.push(index);
        }
      }
      return out;
    },
  };
}

// 造一个函数：某个点周围 clearance 米内有没有障碍物（圆和冰脊）。没有返回 true。
function createClearanceTest(circles, ridges) {
  const index = createObstacleIndex(circles);
  const scratch = [];
  const ridgeSegments = [];
  for (const ridge of ridges) {
    for (let i = 0; i < ridge.points.length - 1; i++) {
      ridgeSegments.push({
        ax: ridge.points[i][0],
        az: ridge.points[i][1],
        bx: ridge.points[i + 1][0],
        bz: ridge.points[i + 1][1],
        reach: ridge.width / 2,
      });
    }
  }
  const bounds = TUNDRA_BOUNDS;
  return function isPointClear(x, z, clearance = NAV_RULES.clearance) {
    if (!inMapBounds(x, z, bounds)) return false;
    for (const segment of ridgeSegments) {
      if (pointSegmentDistance(x, z, segment.ax, segment.az, segment.bx, segment.bz) < segment.reach + clearance)
        return false;
    }
    index.query(x, z, clearance + 40, scratch);
    for (const i of scratch) {
      const circle = circles[i];
      if (Math.hypot(x - circle.x, z - circle.z) < circle.r + clearance) return false;
    }
    return true;
  };
}

// 直线 a→b 经过的所有格子（擦到角的两个格子都算），每格调用一次 visit(编号)。出了范围的格子跳过。
function forEachCellOnSegment(grid, a, b, visit) {
  const { bounds, cell, cols, rows } = grid;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) {
    const col = Math.floor((a.x - bounds.x0) / cell);
    const row = Math.floor((a.z - bounds.z0) / cell);
    if (col >= 0 && col < cols && row >= 0 && row < rows) visit(row * cols + col);
    return;
  }
  const ux = dx / length;
  const uz = dz / length;
  let col = Math.floor((a.x - bounds.x0) / cell);
  let row = Math.floor((a.z - bounds.z0) / cell);
  const stepCol = ux > 0 ? 1 : -1;
  const stepRow = uz > 0 ? 1 : -1;
  // 沿直线走多远碰到下一条竖格线、横格线；之后每走 tDelta 那么远再碰到一条
  let tMaxX = ux !== 0 ? (bounds.x0 + (ux > 0 ? col + 1 : col) * cell - a.x) / ux : Infinity;
  let tMaxZ = uz !== 0 ? (bounds.z0 + (uz > 0 ? row + 1 : row) * cell - a.z) / uz : Infinity;
  const tDeltaX = ux !== 0 ? cell / Math.abs(ux) : Infinity;
  const tDeltaZ = uz !== 0 ? cell / Math.abs(uz) : Infinity;
  const inRange = (c, r) => c >= 0 && c < cols && r >= 0 && r < rows;
  let t = 0;
  while (t <= length) {
    // 这一步在当前格子里走了多远
    const next = Math.min(tMaxX, tMaxZ, length);
    if (inRange(col, row)) visit(row * cols + col, next - t);
    if (tMaxX < tMaxZ) {
      if (tMaxX > length) break;
      ((col += stepCol), (t = tMaxX), (tMaxX += tDeltaX));
    } else if (tMaxZ < tMaxX) {
      if (tMaxZ > length) break;
      ((row += stepRow), (t = tMaxZ), (tMaxZ += tDeltaZ));
    } else {
      if (tMaxX > length) break;
      // 正好穿过格角：两侧的格子也都算经过（长度算 0）
      if (inRange(col + stepCol, row)) visit(row * cols + col + stepCol, 0);
      if (inRange(col, row + stepRow)) visit((row + stepRow) * cols + col, 0);
      ((col += stepCol), (row += stepRow), (t = tMaxX), (tMaxX += tDeltaX), (tMaxZ += tDeltaZ));
    }
  }
}

// 从 (ax, az) 走到 (bx, bz) 这一段，冰面要多付的代价：沿线每隔 iceStep 取一个点，真在冰上的那几点，各算一小段长度 × 那里的基础价。
// 单位和 segmentTravelCost 一样是「格」。没定过轮胎（没有 iceCost）或者冰面不加价时是 0。
function iceExtra(grid, ax, az, bx, bz) {
  const iceCost = grid.iceCost ?? 1;
  if (iceCost <= 1) return 0;
  const dx = bx - ax;
  const dz = bz - az;
  const length = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(length / NAV_RULES.iceStep));
  let extra = 0;
  for (let k = 0; k < steps; k++) {
    const t = (k + 0.5) / steps;
    const x = ax + dx * t;
    const z = az + dz * t;
    const cell = cellAt(grid, x, z);
    if (!cell) continue;
    const index = cell.row * grid.cols + cell.col;
    // 不挨着冻河的格子不可能是冰面，不用再问
    if (grid.ice[index] && isRiverIce(x, z)) extra += (length / steps / grid.cell) * grid.cost[index];
  }
  return extra * (iceCost - 1);
}

// 走过一条直线的代价：在每格里走了多长 × 那一格的基础价，再加冰面上实际走过的那一截的加价。封死的格子算无穷。
// 代价的单位是「格」，所以先按格距折算，这样不同长度的线段可以互相比较。
function segmentTravelCost(grid, a, b) {
  if (Math.hypot(b.x - a.x, b.z - a.z) < 1e-9) return 0; // 原地不动不算钱
  let total = 0;
  let nearIce = !1;
  forEachCellOnSegment(grid, a, b, (index, lengthInCell) => {
    if (grid.blocked[index]) {
      if (lengthInCell > 0) total = Infinity;
    } else total += grid.cost[index] * lengthInCell;
    if (grid.ice[index]) nearIce = !0;
  });
  total /= grid.cell;
  return nearIce ? total + iceExtra(grid, a.x, a.z, b.x, b.z) : total;
}

// 从 a 到 b 的直线够不够宽。skipStart：开头这么长一段不查（车停的地方本来就挨着障碍）。
function createSegmentTest(isPointClear) {
  return function isSegmentClear(a, b, skipStart = 0) {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < 1e-9) return isPointClear(a.x, a.z); // 原地不动
    const steps = Math.max(1, Math.ceil(length / NAV_RULES.sampleStep));
    for (let i = 0; i <= steps; i++) {
      const s = (i / steps) * length;
      if (s < skipStart) continue;
      if (!isPointClear(a.x + ((b.x - a.x) * s) / length, a.z + ((b.z - a.z) * s) / length)) return false;
    }
    return true;
  };
}

// 拉直：从当前点出发，找最远的、能直线开到的点，中间的都省掉。
// 能不能直线开到有两个条件：直线两边够宽；直线的走过代价不比原来那段路贵过 shortcutSlack（另加一小段免罚）。
// 第二个条件是为了让路线守住 A* 的选择：老路照走、冰面能不碰就不碰，不然开阔地上全成了抄直线的捷径。
function smoothNavPath(nav, points) {
  if (points.length <= 2) return points.slice();
  const { grid, isSegmentClear } = nav;
  // 走到第 k 个点的代价 = 原路线一小段一小段实际走过的代价加起来。车正停在冰上时，脚下那几米冰面照样算钱
  const stepCosts = new Float64Array(points.length);
  for (let k = 1; k < points.length; k++) stepCosts[k] = segmentTravelCost(grid, points[k - 1], points[k]);
  const prefix = new Float64Array(points.length);
  for (let k = 1; k < points.length; k++) prefix[k] = prefix[k - 1] + stepCosts[k];
  const out = [points[0]];
  let i = 0;
  while (i < points.length - 1) {
    let j = points.length - 1;
    while (j > i + 1) {
      const budget = (prefix[j] - prefix[i]) * (1 + NAV_RULES.shortcutSlack) + NAV_RULES.shortcutFree;
      if (
        segmentTravelCost(grid, points[i], points[j]) <= budget &&
        isSegmentClear(points[i], points[j], i === 0 ? NAV_RULES.startTolerance : 0)
      )
        break;
      j--;
    }
    out.push(points[j]);
    i = j;
  }
  return out;
}

// 收尾：去掉路线上的小碎步。A* 在格子上一步一步走，会留下「先倒半步再拐」「到路口前多拐一个几米的小弯」这种小抖动。
// 只去掉两种点：拐角不到 tidyAngle 的，和多绕的路不到 tidyDetour 的。去掉之后离障碍还是要够远，冰面也不能多走上 tidyIce。
// 大的拐弯一个不动：那是 A* 绕障碍、躲冰面的决定。
function tidyNavPath(nav, points) {
  const out = [];
  for (const point of points) {
    const previous = out[out.length - 1];
    if (!previous || Math.hypot(point.x - previous.x, point.z - previous.z) > 1e-9) out.push(point);
  }
  for (let i = 1; i < out.length - 1;) {
    const a = out[i - 1];
    const v = out[i];
    const b = out[i + 1];
    const inX = v.x - a.x;
    const inZ = v.z - a.z;
    const outX = b.x - v.x;
    const outZ = b.z - v.z;
    const turn = Math.abs(Math.atan2(inX * outZ - inZ * outX, inX * outX + inZ * outZ));
    const detour = Math.hypot(inX, inZ) + Math.hypot(outX, outZ) - Math.hypot(b.x - a.x, b.z - a.z);
    const skippable = turn < NAV_RULES.tidyAngle || detour < NAV_RULES.tidyDetour;
    const iceAdded = measureRoute([a, b]).iceLength - measureRoute([a, v, b]).iceLength;
    if (skippable && iceAdded <= NAV_RULES.tidyIce && nav.isSegmentClear(a, b, i === 1 ? NAV_RULES.startTolerance : 0))
      out.splice(i, 1);
    else i++;
  }
  return out;
}

// 折线总长，以及其中在冻河冰面上的长度。
function measureRoute(points, isIce = isRiverIce) {
  let length = 0;
  let iceLength = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const segmentLength = Math.hypot(b.x - a.x, b.z - a.z);
    length += segmentLength;
    const steps = Math.max(1, Math.ceil(segmentLength / NAV_RULES.sampleStep));
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      if (isIce(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) iceLength += segmentLength / steps;
    }
  }
  return { length, iceLength };
}

// 车到路线的距离，以及车已经走过路线的哪一段（用来把走过的部分剪掉）。clip 用来省内存。
function locateOnRoute(points, x, z) {
  let best = Infinity;
  let bestIndex = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const distance = pointSegmentDistance(x, z, points[i].x, points[i].z, points[i + 1].x, points[i + 1].z);
    if (distance < best) {
      best = distance;
      bestIndex = i;
    }
  }
  return { distance: best, index: bestIndex };
}

// ---- 组装 ----

// 给一个区域造寻路用的全套数据。colliders 是景物的碰撞体（{ x, z, r }）。
function buildRegionNav(colliders, { bounds = TUNDRA_BOUNDS, tires = "at" } = {}) {
  const grid = createNavGrid(bounds);
  const layout = getObstacleLayout();
  const circles = [];
  for (const collider of colliders) if (!collider.gate) circles.push(collider);
  for (const rock of getObstacleRocks()) circles.push(rock);
  for (const circle of circles) markDisc(grid, grid.blocked, circle.x, circle.z, circle.r + NAV_RULES.blockMargin);
  for (const ridge of layout.ridges)
    markBand(grid, grid.blocked, ridge.points, ridge.width / 2 + NAV_RULES.blockMargin);
  // 老路：格子中心离路够近就算在路上。中心落在冻河冰面上的格子不算：贴着河走的老路，便宜的是河岸上那一段，
  // 不然换了钉胎（冰面不加价）之后，路线会掉到河面上去「走老路」。
  for (let row = 0; row < grid.rows; row++) {
    const z = bounds.z0 + (row + 0.5) * grid.cell;
    for (let col = 0; col < grid.cols; col++) {
      const x = bounds.x0 + (col + 0.5) * grid.cell;
      if (roadDistance(x, z) <= NAV_RULES.roadRadius && !isRiverIce(x, z)) grid.road[row * grid.cols + col] = 1;
    }
  }
  markIceBand(grid);
  markEdges(grid);
  weightNavGrid(grid, tires);
  const isPointClear = createClearanceTest(circles, layout.ridges);
  return {
    grid,
    circles,
    isPointClear,
    isSegmentClear: createSegmentTest(isPointClear),
    tires,
  };
}

// 从 from 开到某个目标去的一条路线。targets 是候选的落脚点（比如一处点位的几个路口），由近到远挨个试。
// 返回 { points, length, iceLength, target }，找不到路返回 null。
function findRoute(nav, from, targets, tires = "at", site = null) {
  if (!targets.length) return null;
  if (nav.grid.tires !== tires) weightNavGrid(nav.grid, tires);
  const start = nearestOpenCell(nav.grid, cellAt(nav.grid, from.x, from.z));
  if (!start) return null;
  const ordered = targets
    .map((target) => ({ target, distance: Math.hypot(target.x - from.x, target.z - from.z) }))
    .sort((a, b) => a.distance - b.distance);
  for (const { target } of ordered) {
    const goal = nearestOpenCell(nav.grid, cellAt(nav.grid, target.x, target.z));
    if (!goal) continue;
    const cells = findGridPath(nav.grid, start, goal);
    if (!cells) continue;
    // 路线的点是格子中心。头一个换成车的确切位置，最后一个换成落脚点的确切位置——都还在原来那格里，不会因此碰上封死的格子；
    // 也不会冒出「先退回格子中心再出发」这种半步。车或落脚点所在的那格封死了，才把确切位置接在两头。
    let raw;
    if (cells.length === 1)
      raw = [
        { x: from.x, z: from.z },
        { x: target.x, z: target.z },
      ];
    else {
      raw = cells.map((cell) => cellCenter(nav.grid, cell.col, cell.row));
      const same = (a, b) => a && b && a.col === b.col && a.row === b.row;
      if (same(cellAt(nav.grid, from.x, from.z), cells[0])) raw[0] = { x: from.x, z: from.z };
      else raw.unshift({ x: from.x, z: from.z });
      const last = raw[raw.length - 1];
      if (same(cellAt(nav.grid, target.x, target.z), cells[cells.length - 1]))
        raw[raw.length - 1] = { x: target.x, z: target.z };
      else if (Math.hypot(last.x - target.x, last.z - target.z) > 1) raw.push({ x: target.x, z: target.z });
    }
    const points = enterSite(nav, tidyNavPath(nav, smoothNavPath(nav, raw)), site);
    return { points, ...measureRoute(points), target };
  }
  return null;
}

// 老路到点位跟前就停了，路口在打卡范围的外沿上。能直着开进去的话，把终点往里挪到范围之内：
// 不然雷达上说「到了」，打卡却还没触发。门口被景物挡着就保持原样，罗盘会指最后那几米。
function enterSite(nav, points, site) {
  if (!site) return points;
  const last = points[points.length - 1];
  const gap = Math.hypot(last.x - site.x, last.z - site.z);
  const depth = site.radius - NAV_RULES.arriveMargin;
  if (!(gap > depth)) return points;
  const k = depth / gap;
  const end = { x: site.x + (last.x - site.x) * k, z: site.z + (last.z - site.z) * k };
  return nav.isSegmentClear(last, end) ? [...points.slice(0, -1), end] : points;
}

// 连通性巡检：从每处起点到每个目标都要有路；普通点位还要「低风险」——冰面只出现在过河那一小段。
// stops：[{ id, x, z, challenge, targets }]；origins：[{ id, x, z }]。起点到自己不算。返回报告，ok 为 false 时 problems 里写了原因。
function validateRegion(nav, stops, origins, { maxIce = 60, maxDetour = 1.6, tires = "at" } = {}) {
  const iceRisky = getRisk(tires, "ice") > 1; // 钉胎在冰面上是低风险，冰面长短不用管
  const report = { ok: true, routes: [], problems: [] };
  for (const origin of origins) {
    for (const stop of stops) {
      if (origin.id === stop.id) continue;
      const targets = stop.targets || [{ x: stop.x, z: stop.z }];
      const route = findRoute(nav, origin, targets, tires, stop);
      // 直线距离按最近的落脚点算：落脚点在点位边上，比中心近
      const straight = Math.min(...targets.map((target) => Math.hypot(target.x - origin.x, target.z - origin.z)));
      if (!route) {
        ((report.ok = false), report.problems.push(`${origin.id} → ${stop.id}：没有路`));
        report.routes.push({ from: origin.id, to: stop.id, ok: false });
        continue;
      }
      const detour = route.length / Math.max(1, straight);
      const problems = [];
      if (iceRisky && !stop.challenge && route.iceLength > maxIce)
        problems.push(`冰面 ${route.iceLength.toFixed(0)} 米，超过 ${maxIce}`);
      if (detour > maxDetour) problems.push(`绕路 ${detour.toFixed(2)} 倍`);
      // 点位的入口被景物挡住了，路线到不了打卡范围里
      const last = route.points[route.points.length - 1];
      if (stop.radius && Math.hypot(last.x - stop.x, last.z - stop.z) > stop.radius)
        problems.push(
          `终点离点位 ${Math.hypot(last.x - stop.x, last.z - stop.z).toFixed(0)} 米，在范围（${stop.radius} 米）外`
        );
      if (problems.length)
        ((report.ok = false), report.problems.push(`${origin.id} → ${stop.id}：${problems.join("；")}`));
      report.routes.push({
        from: origin.id,
        to: stop.id,
        ok: problems.length === 0,
        length: Math.round(route.length),
        straight: Math.round(straight),
        detour: Math.round(detour * 100) / 100,
        ice: Math.round(route.iceLength),
        turns: route.points.length - 2,
      });
    }
  }
  return report;
}
