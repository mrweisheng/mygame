// [游戏代码] 地图数据：区域、道路、障碍、点位摆放
//
// 只有数据和纯函数，不碰画面也不碰存档，可以在 Node 里单独测：tools/test-map.js。
//
// 坐标和原版一致：+z 是北，−x 是东，单位是米。
//
// 内容：
//   - 区域范围。冰原冻河就是原版精细地形的范围；山地冰川、砂砾平原阶段 4 随地形一起做，先占位。
//   - 点位摆放：每处打卡点和信标的朝向和「到了」的范围。位置本身在 211 的表里。
//   - 老路：几条折线。沿路立电线杆，走路也最省事，是默认的低风险路线。
//   - 障碍：冰脊（一长排冰块，挡路）和石堆。位置由带种子的随机数算出来，同一个种子永远是同一片，
//     所以不用存进存档，Node 里和浏览器里算出来的也一模一样。
//   - 区域边界：出了范围就是别的区域，阶段 4 才开放，现在用一排碰撞体把车挡回来。

const MAP_CELL = 16; // 可通行网格的格距。冻河只有 10 到 25 米宽，格子再大一倍，紧挨着河的老路会整条被当成冰面
const TUNDRA_BOUNDS = { x0: -1024, x1: 1024, z0: -512, z1: 2048 };
const REGION_BOUNDS = {
  tundra: TUNDRA_BOUNDS,
  glacier: { x0: -1024, x1: 1024, z0: 2048, z1: 4608 },
  plains: { x0: -3072, x1: -1024, z0: -512, z1: 2048 },
};
const WORLD_BOUNDS = { x0: -3072, x1: 1024, z0: -512, z1: 4608 };

// 开局时地图上唯一显影的范围：出发点周围。
const START_ZONE = { x: -2.6, z: -0.6, radius: 240 };

// 雷达与交互距离（米）：普通打卡点 / 极光信标。改这里会同时影响探显、识别和触发提示。
const SITE_RADII = {
  point: { interact: 40, detect: 550, identify: 200 },
  beacon: { interact: 30, detect: 1000, identify: 400 },
};

// 阶段 2 新加的两处打卡点在世界里的样子。原版六处地标的朝向和范围沿用 landmarks 表。
const SITE_LAYOUT = {
  lake: { yaw: 0.6, radius: 60, desc: "风停的那一天，整片天空落进湖里，再没有起来。" },
  convoy: { yaw: -0.5, radius: 48, desc: "三辆卡车在暴雪里排成一列，等一个没有来的春天。" },
  // 山地冰川
  "glacier-lake": { yaw: 0.3, radius: 44, desc: "冰舌融水在冰斗里结了青灰色的湖，风一过就起细纹。" },
  "ice-tongue": { yaw: -0.8, radius: 44, desc: "冰川从垭口垂到谷底，断面上满是压了几千年的蓝。" },
  "snow-col": { yaw: 0.1, radius: 46, desc: "两侧雪峰之间的风口，翻过去就是另一片山。" },
  "cable-station": { yaw: 0.7, radius: 40, desc: "缆车停在半空，站房里的旧灯还偶尔亮一下。" },
  "old-camp": { yaw: -0.4, radius: 40, desc: "半埋进雪里的旧帐篷和观测箱，记录本已经冻在一起。" },
  icefall: { yaw: 0.5, radius: 42, desc: "冰瀑下的陡坡，冰爪不牢就只能看着它发亮。" },
  "scree-ridge": { yaw: -0.7, radius: 42, desc: "碎石一直铺到刀刃般的山脊，轮子很难找到咬合点。" },
  crevasses: { yaw: 0.2, radius: 42, desc: "被雪桥盖住的裂缝群，走错一步就得靠绞盘。" },
  // 砂砾平原
  "braided-river": { yaw: -0.2, radius: 46, desc: "融水在砾石上分出十几股细流，又在下游重新汇合。" },
  "whale-bones": { yaw: 0.8, radius: 44, desc: "一具鲸骨横在赭色滩地上，肋骨像一排风化的拱。" },
  "ochre-mesa": { yaw: 0.4, radius: 46, desc: "风把砂砾台地削成层叠的矮墙，夕阳下整片发红。" },
  "sunken-station": { yaw: -0.5, radius: 40, desc: "地基被融冻层一点一点吞没，只剩风向标还站着。" },
  "ancient-camp": { yaw: 0.3, radius: 40, desc: "石圈和旧木桩围着最后一点炭灰，像是很久没人回来过。" },
  "mine-cart": { yaw: -0.8, radius: 38, desc: "废弃的矿斗翻倒在干河床边，轮轴早被砂砾磨住。" },
  "soft-dunes": { yaw: 0.6, radius: 42, desc: "松软的砂砾丘看着平缓，油门一重就往下陷。" },
  "dry-bed": { yaw: -0.3, radius: 42, desc: "干涸的河床铺满拳头大的碎石，车一过就左右乱弹。" },
};
const BEACON_LAYOUT = {
  "beacon-tundra": { yaw: 0.2, radius: 34, desc: "灯阵亮起，一道光柱升上天空。这张测绘图上，第一次有了坐标。" },
  "beacon-glacier": { yaw: 0.1, radius: 34, desc: "冰川上的灯阵亮起，蓝白色的光柱穿过雪峰之间的风口。" },
  "beacon-plains": { yaw: -0.3, radius: 34, desc: "平原上的灯阵亮起，暖橙色光柱照在砾石与鲸骨之间。" },
};

let mapSitesCache = null;
// 世界里实际摆出来的点位：打卡点（kind "point"）和信标（kind "beacon"）。只算填了位置的。
function getMapSites() {
  if (mapSitesCache) return mapSitesCache;
  const sites = [];
  for (const point of CHECK_POINTS) {
    const layout = SITE_LAYOUT[point.id];
    const landmark = point.landmark ? landmarks.find((mark) => mark.id === point.landmark) : null;
    if (point.x === null || (!layout && !landmark)) continue;
    sites.push({
      id: point.id,
      kind: "point",
      pointType: point.type,
      region: point.region,
      cn: point.cn,
      en: point.en,
      x: point.x,
      z: point.z,
      yaw: landmark ? landmark.yaw : layout.yaw,
      radius: landmark ? landmark.radius : layout.radius,
      interactRadius: SITE_RADII.point.interact,
      detectRadius: SITE_RADII.point.detect,
      identifyRadius: SITE_RADII.point.identify,
      desc: landmark ? landmark.desc : layout.desc,
      landmark: point.landmark || null,
    });
  }
  for (const beacon of BEACONS) {
    const layout = BEACON_LAYOUT[beacon.id];
    if (beacon.x === null || !layout) continue;
    sites.push({
      id: beacon.id,
      kind: "beacon",
      region: beacon.region,
      cn: beacon.cn,
      en: beacon.en,
      x: beacon.x,
      z: beacon.z,
      yaw: layout.yaw,
      radius: layout.radius,
      interactRadius: SITE_RADII.beacon.interact,
      detectRadius: SITE_RADII.beacon.detect,
      identifyRadius: SITE_RADII.beacon.identify,
      desc: layout.desc,
      landmark: null,
    });
  }
  return (mapSitesCache = sites);
}

// 老路。每条是若干个点连成的折线，停在离目的地中心约 40 米的地方（景物占地 30 米以内，不挡路）。
// 信标是中枢：去哪儿的路都从它附近分出去。几条路共用同一个路口。
const ROADS = [
  {
    id: "start-beacon",
    points: [
      [-2.6, -0.6],
      [-20, 88],
      [-34, 150],
      [-16, 188],
      [-27, 216],
      [-38, 312],
      [-44, 412],
      [-40, 480],
    ],
  },
  {
    id: "beacon-blueice",
    points: [
      [-7, 493],
      [40, 560],
      [84, 490],
      [108, 432],
    ],
  },
  {
    id: "blueice-convoy",
    points: [
      [108, 432],
      [250, 412],
      [400, 392],
      [466, 390],
    ],
  },
  {
    id: "beacon-wreck",
    points: [
      [-6, 545],
      [60, 640],
      [150, 700],
      [214, 664],
    ],
  },
  {
    id: "wreck-camp",
    points: [
      [214, 664],
      [170, 700],
      [150, 800],
      [96, 918],
      [36, 970],
    ],
  },
  {
    id: "beacon-station",
    points: [
      [-50, 560],
      [-118, 800],
      [-196, 1046],
      [-228, 1240],
    ],
  },
  {
    id: "road-arch",
    points: [
      [-196, 1046],
      [-150, 1200],
      [-110, 1400],
      [-104, 1582],
    ],
  },
  {
    id: "ridge-lake",
    points: [
      [-27, 216],
      [-120, 244],
      [-280, 216],
      [-404, 208],
    ],
  },
  {
    id: "convoy-wreck",
    points: [
      [466, 390],
      [414, 540],
      [330, 648],
      [214, 664],
    ],
  },
];

// 沿路立电线杆的规则：间距、立在路的哪一侧多远、离点位和出发点多远以内不立、两根杆至少隔多远。
const POLE_RULES = { spacing: 64, side: 6.5, site: 14, start: 34, apart: 26 };

// 障碍怎么摆。距离都是「至少留这么远」。
const OBSTACLE_SEED = 20261223;
const OBSTACLE_RULES = {
  ridgeCount: 16,
  fieldCount: 22,
  site: 34, // 点位范围之外再留这么远
  road: 30, // 老路
  river: 46, // 冻河中心线：河面留作过河的通道
  start: 150, // 出发点
  spacing: 85, // 冰脊之间
  edge: 80, // 区域边界
};

// ---- 小工具 ----

// 带种子的随机数（mulberry32），返回 [0, 1)。
function makeMapRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 由坐标算出的一个 0 到 1 的数：同一个地方永远是同一个值，用来做细微的高低、倾斜变化。
function mapHash(x, z) {
  const value = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function inMapBounds(x, z, bounds, margin = 0) {
  return x >= bounds.x0 + margin && x <= bounds.x1 - margin && z >= bounds.z0 + margin && z <= bounds.z1 - margin;
}

// 点到线段的最短距离。
function pointSegmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / lengthSq)) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// 点到折线的最短距离。
function polylineDistance(px, pz, points) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    best = Math.min(best, pointSegmentDistance(px, pz, points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]));
  }
  return best;
}

// 点到最近一条老路的距离。
function roadDistance(px, pz) {
  let best = Infinity;
  for (const road of ROADS) best = Math.min(best, polylineDistance(px, pz, road.points));
  return best;
}

// 点到冻河中心线的距离。
function riverDistance(px, pz) {
  return Math.abs(px - channelCenter(pz));
}

// 沿折线往前走，按累计长度每隔一段取一个点（跨过拐角也不断开）。jitter 是步长的随机浮动。
// 返回的每个点带那里的前进方向 dirX、dirZ。
function walkPolyline(points, step, jitter = 0, rng = Math.random) {
  const out = [];
  const lengths = [0];
  for (let i = 0; i < points.length - 1; i++) {
    lengths.push(lengths[i] + Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]));
  }
  const total = lengths[lengths.length - 1];
  let segment = 0;
  for (let s = 0; s < total; s += step + (rng() - 0.5) * jitter) {
    while (segment < points.length - 2 && s > lengths[segment + 1]) segment++;
    const [ax, az] = points[segment];
    const [bx, bz] = points[segment + 1];
    const length = lengths[segment + 1] - lengths[segment];
    const dirX = length > 1e-6 ? (bx - ax) / length : 1;
    const dirZ = length > 1e-6 ? (bz - az) / length : 0;
    out.push({ x: ax + dirX * (s - lengths[segment]), z: az + dirZ * (s - lengths[segment]), dirX, dirZ, segment });
  }
  return out;
}

// ---- 电线杆 ----

let roadDataCache = null;
// 老路的派生数据：线段（寻路算离路多远用）、电线杆和杆与杆之间的电线、每处点位旁边的路口。
function getRoadData() {
  if (roadDataCache) return roadDataCache;
  const segments = [];
  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i++) {
      segments.push({
        ax: road.points[i][0],
        az: road.points[i][1],
        bx: road.points[i + 1][0],
        bz: road.points[i + 1][1],
        road: road.id,
      });
    }
  }

  // 电线杆立在路的右手边（右 = 前进方向转 90°：(dirZ, −dirX)）。
  // 原版从出发点到冰脊那一段，左边已经有一排小旗杆，所以右边的这一排从出发点 34 米以外才开始。
  const sites = getMapSites();
  const poles = [];
  const wires = [];
  for (const road of ROADS) {
    let previous = null; // 这条路上上一根杆；中间跳过一根就清空，电线断在那里（路口、点位旁边不拉线）
    for (const spot of walkPolyline(road.points, POLE_RULES.spacing)) {
      const x = spot.x + spot.dirZ * POLE_RULES.side;
      const z = spot.z - spot.dirX * POLE_RULES.side;
      const tooClose =
        Math.hypot(x - START_ZONE.x, z - START_ZONE.z) < POLE_RULES.start ||
        sites.some((site) => Math.hypot(x - site.x, z - site.z) < site.radius + POLE_RULES.site) ||
        poles.some((pole) => Math.hypot(pole.x - x, pole.z - z) < POLE_RULES.apart);
      if (tooClose) {
        previous = null;
        continue;
      }
      const pole = { x, z, yaw: Math.atan2(spot.dirX, spot.dirZ), height: 7.6 + mapHash(x, z) * 1.4, road: road.id };
      if (previous) wires.push({ ax: previous.x, az: previous.z, bx: x, bz: z });
      poles.push(pole);
      previous = pole;
    }
  }

  // 路口：离某处点位中心不远（范围外 45 米内）的道路端点。寻路的终点用路口，不用中心，中心的景物会挡路。
  // 几条路共用一个路口时只记一次。
  const approaches = {};
  for (const site of sites) {
    const list = [];
    const seen = new Set();
    for (const road of ROADS) {
      for (const end of [road.points[0], road.points[road.points.length - 1]]) {
        const distance = Math.hypot(end[0] - site.x, end[1] - site.z);
        const key = `${end[0]},${end[1]}`;
        if (distance < site.radius - 6 || distance > site.radius + 46 || seen.has(key)) continue;
        seen.add(key);
        list.push({ x: end[0], z: end[1] });
      }
    }
    approaches[site.id] = list.length ? list : [{ x: site.x, z: site.z }];
  }
  return (roadDataCache = { segments, poles, wires, approaches });
}

// ---- 障碍 ----

// 一条冰脊能不能放在这儿：沿它取样，每一处都要离边界、冻河、出发点、老路、点位、别的冰脊够远。
function ridgeFits(points, ridges, rules) {
  const sites = getMapSites();
  const spots = walkPolyline(points, 12).concat(points.map(([x, z]) => ({ x, z })));
  for (const spot of spots) {
    if (!inMapBounds(spot.x, spot.z, TUNDRA_BOUNDS, rules.edge)) return false;
    if (riverDistance(spot.x, spot.z) < rules.river) return false;
    if (Math.hypot(spot.x - START_ZONE.x, spot.z - START_ZONE.z) < rules.start) return false;
    if (roadDistance(spot.x, spot.z) < rules.road) return false;
    for (const site of sites) {
      if (Math.hypot(spot.x - site.x, spot.z - site.z) < site.radius + rules.site) return false;
    }
    for (const other of ridges) {
      if (polylineDistance(spot.x, spot.z, other.points) < rules.spacing) return false;
    }
  }
  return true;
}

// 一片石堆能不能放在这儿。
function fieldFits(field, ridges, fields, rules) {
  const { x, z, radius } = field;
  if (!inMapBounds(x, z, TUNDRA_BOUNDS, rules.edge + radius)) return false;
  if (riverDistance(x, z) < rules.river + radius) return false;
  if (Math.hypot(x - START_ZONE.x, z - START_ZONE.z) < rules.start + radius) return false;
  if (roadDistance(x, z) < rules.road + radius) return false;
  for (const site of getMapSites()) {
    if (Math.hypot(x - site.x, z - site.z) < site.radius + rules.site + radius) return false;
  }
  for (const ridge of ridges) {
    if (polylineDistance(x, z, ridge.points) < rules.spacing + radius) return false;
  }
  for (const other of fields) {
    if (Math.hypot(x - other.x, z - other.z) < radius + other.radius + 60) return false;
  }
  return true;
}

let obstacleLayoutCache = null;
// 冰脊和石堆摆在哪。结果只由 OBSTACLE_SEED 决定。
function getObstacleLayout() {
  if (obstacleLayoutCache) return obstacleLayoutCache;
  const rules = OBSTACLE_RULES;
  const rng = makeMapRng(OBSTACLE_SEED);
  const { x0, x1, z0, z1 } = TUNDRA_BOUNDS;
  const ridges = [];
  for (let attempt = 0; attempt < 600 && ridges.length < rules.ridgeCount; attempt++) {
    const length = 90 + rng() * 130;
    let dir = rng() * Math.PI;
    let x = x0 + rules.edge + rng() * (x1 - x0 - rules.edge * 2) - (Math.cos(dir) * length) / 2;
    let z = z0 + rules.edge + rng() * (z1 - z0 - rules.edge * 2) - (Math.sin(dir) * length) / 2;
    if (!inMapBounds(x, z, TUNDRA_BOUNDS, rules.edge)) continue;
    // 一条冰脊是三段略带弯折的折线
    const points = [[x, z]];
    for (let i = 0; i < 3; i++) {
      dir += (rng() - 0.5) * 0.5;
      x += (Math.cos(dir) * length) / 3;
      z += (Math.sin(dir) * length) / 3;
      points.push([x, z]);
    }
    if (!ridgeFits(points, ridges, rules)) continue;
    ridges.push({ points, width: 6 + rng() * 2.5, seed: Math.floor(rng() * 1e9) });
  }
  const fields = [];
  for (let attempt = 0; attempt < 900 && fields.length < rules.fieldCount; attempt++) {
    const field = {
      x: x0 + rules.edge + rng() * (x1 - x0 - rules.edge * 2),
      z: z0 + rules.edge + rng() * (z1 - z0 - rules.edge * 2),
      radius: 22 + rng() * 30,
      count: 6 + Math.floor(rng() * 8),
      seed: Math.floor(rng() * 1e9),
    };
    if (!fieldFits(field, ridges, fields, rules)) continue;
    fields.push(field);
  }
  return (obstacleLayoutCache = { ridges, fields });
}

// 沿一条冰脊撒冰块：中心线两侧、大小不一，偶尔一块大冰板。r 是碰撞半径。
function scatterRidge(ridge) {
  const rng = makeMapRng(ridge.seed);
  const rocks = [];
  for (const spot of walkPolyline(ridge.points, 2.3, 1.4, rng)) {
    const side = (rng() - 0.5) * ridge.width * 0.7;
    const slab = rng() < 0.12;
    const size = slab ? 1.7 + rng() * 1.3 : 0.55 + rng() * 0.95;
    const sx = size * (0.9 + rng() * 0.9);
    const sy = size * (slab ? 0.9 : 0.7 + rng() * 0.7);
    const sz = size * (0.9 + rng() * 0.9);
    rocks.push({
      x: spot.x + spot.dirZ * side,
      z: spot.z - spot.dirX * side,
      sx,
      sy,
      sz,
      r: Math.min(sx, sz) * 0.78,
      rx: (rng() - 0.5) * 0.7,
      ry: rng() * Math.PI * 2,
      rz: (rng() - 0.5) * 0.7,
      kind: "ice",
    });
  }
  return rocks;
}

// 一片石堆里的石头：散在圆里，彼此不叠在一起。
function scatterField(field) {
  const rng = makeMapRng(field.seed);
  const rocks = [];
  for (let tries = 0; rocks.length < field.count && tries < 300; tries++) {
    const angle = rng() * Math.PI * 2;
    const distance = Math.sqrt(rng()) * field.radius;
    const x = field.x + Math.cos(angle) * distance;
    const z = field.z + Math.sin(angle) * distance;
    if (rocks.some((rock) => Math.hypot(rock.x - x, rock.z - z) < 4.5)) continue;
    const size = 0.45 + rng() * rng() * 1.6;
    const sx = size * (0.9 + rng() * 0.8);
    const sy = size * (0.7 + rng() * 0.6);
    const sz = size * (0.9 + rng() * 0.8);
    rocks.push({
      x,
      z,
      sx,
      sy,
      sz,
      r: Math.min(sx, sz) * 0.8,
      rx: (rng() - 0.5) * 0.5,
      ry: rng() * Math.PI * 2,
      rz: (rng() - 0.5) * 0.5,
      kind: "rock",
    });
  }
  return rocks;
}

let obstacleRocksCache = null;
// 全部障碍物：每块冰、每块石头一页。画面、碰撞体、寻路都读这一份。
function getObstacleRocks() {
  if (obstacleRocksCache) return obstacleRocksCache;
  const layout = getObstacleLayout();
  const rocks = [];
  for (const ridge of layout.ridges) rocks.push(...scatterRidge(ridge));
  for (const field of layout.fields) rocks.push(...scatterField(field));
  return (obstacleRocksCache = rocks);
}

// ---- 区域边界 ----

// 把车挡在区域里的一排碰撞体：沿着边界线排一圈圆（间距 40 米，半径 70 米）。
// 车心离圆心不到「半径 + 1.45」就被推开，所以车最多开到边界线里侧十几米，再往外就出不去了。
function getRegionGates(bounds = TUNDRA_BOUNDS, spacing = 40, radius = 70) {
  const gates = [];
  const push = (x, z) => gates.push({ x, z, r: radius, gate: true });
  for (let x = bounds.x0; x <= bounds.x1 + 1; x += spacing) {
    push(x, bounds.z0);
    push(x, bounds.z1);
  }
  for (let z = bounds.z0 + spacing; z <= bounds.z1 - spacing + 1; z += spacing) {
    push(bounds.x0, z);
    push(bounds.x1, z);
  }
  return gates;
}
