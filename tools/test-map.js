// 地图数据（src/js/213-map-data.js）和寻路（src/js/214-pathfinding.js）的单元测试。不开浏览器，直接在 Node 里跑。
// 用法：npm run test:map
// 景物的碰撞体只有游戏里才有，这里用几组假的数据代替；真实世界的连通性巡检见 tools/check-map.mjs。
const { loadFragment } = require('./lib/fragment');

const SMOOTHSTEP = 'const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));\nconst smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };';
const {
  landmarks,
  channelCenter,
  iceFactor,
  CHECK_POINTS,
  getMapSites,
  getRoadData,
  getObstacleLayout,
  getObstacleRocks,
  getRegionGates,
  TUNDRA_BOUNDS,
  ROADS,
  OBSTACLE_RULES,
  POLE_RULES,
  walkPolyline,
  pointSegmentDistance,
  roadDistance,
  polylineDistance,
  buildRegionNav,
  findRoute,
  validateRegion,
  isRiverIce,
  forEachCellOnSegment,
  segmentTravelCost,
  locateOnRoute,
  measureRoute,
  cellAt,
  nearestOpenCell,
  createNavGrid,
  markDisc,
  NAV_RULES,
  MAP_CELL,
  tidyNavPath,
} = loadFragment(
  ['050-config-and-terrain.js', '211-progression.js', '213-map-data.js', '214-pathfinding.js'],
  [
    'landmarks',
    'channelCenter',
    'iceFactor',
    'CHECK_POINTS',
    'getMapSites',
    'getRoadData',
    'getObstacleLayout',
    'getObstacleRocks',
    'getRegionGates',
    'TUNDRA_BOUNDS',
    'ROADS',
    'OBSTACLE_RULES',
    'POLE_RULES',
    'walkPolyline',
    'pointSegmentDistance',
    'roadDistance',
    'polylineDistance',
    'buildRegionNav',
    'findRoute',
    'validateRegion',
    'isRiverIce',
    'forEachCellOnSegment',
    'segmentTravelCost',
    'locateOnRoute',
    'measureRoute',
    'cellAt',
    'nearestOpenCell',
    'createNavGrid',
    'markDisc',
    'NAV_RULES',
    'MAP_CELL',
    'tidyNavPath',
  ],
  { prologue: SMOOTHSTEP }
);

let passed = 0;
function check(name, condition, detail) {
  if (!condition) throw new Error(`失败：${name}${detail !== undefined ? `（${JSON.stringify(detail)}）` : ''}`);
  passed++;
  console.log('通过：' + name);
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const inBounds = (x, z, margin = 0) =>
  x >= TUNDRA_BOUNDS.x0 + margin && x <= TUNDRA_BOUNDS.x1 - margin && z >= TUNDRA_BOUNDS.z0 + margin && z <= TUNDRA_BOUNDS.z1 - margin;

// ---- 小工具 ----
{
  const points = [
    [0, 0],
    [30, 40],
    [30, 140],
  ];
  const walked = walkPolyline(points, 25);
  // 全长 150 米，每 25 米一个点：0、25、50（正好在拐角上）、75、100、125
  const gaps = walked.slice(1).map((spot, i) => distance(spot, walked[i]));
  check('沿折线取样：跨过拐角也按累计长度走，每 25 米一个点', walked.length === 6 && gaps.every((gap) => Math.abs(gap - 25) < 1e-6), walked);
  check('沿折线取样：每个点带那里自己的前进方向', Math.abs(walked[1].dirX - 0.6) < 1e-9 && walked[3].dirX === 0 && walked[3].dirZ === 1);
  check('点到线段的距离：垂足在线段外时按端点算', pointSegmentDistance(50, 50, 0, 0, 10, 0) === Math.hypot(40, 50));
}
{
  let mismatch = 0;
  for (let z = -512; z < 2048; z += 7) {
    for (let x = -60; x < 60; x += 0.5) if (isRiverIce(x, z) !== iceFactor(x, z) > 0.55) mismatch++;
  }
  check('冰面判断和原版的 iceFactor 完全一致', mismatch === 0, mismatch);
}

// ---- 点位 ----
const allSites = getMapSites();
// 下面的老测试只针对冰原区；全图规模另加一条断言。
const sites = allSites.filter((site) => site.region === "tundra");
const points = sites.filter((site) => site.kind === 'point');
const beacons = sites.filter((site) => site.kind === "beacon");
check('全图有 24 个打卡点和 3 座信标（每区 8 + 1）', allSites.filter((s) => s.kind === "point").length === 24 && allSites.filter((s) => s.kind === "beacon").length === 3);
check('冰原区放了 8 个打卡点和 1 座信标', points.length === 8 && beacons.length === 1, sites.map((site) => site.id));
check('打卡点的编号和 211 的表对得上', points.every((site) => CHECK_POINTS.some((point) => point.id === site.id && point.x === site.x && point.z === site.z)));
check('所有点位都在冰原区范围内', sites.every((site) => inBounds(site.x, site.z, 60)));
check('原版六处地标的朝向、范围、简介和 landmarks 表一致', points
  .filter((site) => site.landmark)
  .every((site) => {
    const mark = landmarks.find((landmark) => landmark.id === site.landmark);
    return mark && mark.yaw === site.yaw && mark.radius === site.radius && mark.desc === site.desc;
  }));
check('新加的两处点位有自己的简介', ['lake', 'convoy'].every((id) => sites.find((site) => site.id === id).desc.length > 8));
check('点位彼此不挨着（范围不重叠）', sites.every((a, i) => sites.every((b, j) => i <= j || distance(a, b) > a.radius + b.radius + 20)));

// ---- 老路 ----
const roads = getRoadData();
check('每条路都从出发点或某个路口出发，停在一处点位旁边', roads.segments.length > 20 && Object.values(roads.approaches).every((list) => list.length >= 1));
check('信标是中枢：至少三条路停在它旁边', roads.approaches['beacon-tundra'].length >= 3, roads.approaches['beacon-tundra']);
check('路口离点位中心 30 到 95 米：景物占地之外，又不至于太远', sites.every((site) =>
  roads.approaches[site.id].every((approach) => {
    const d = distance(approach, site);
    return d >= site.radius - 6 && d <= site.radius + 46;
  })
));
{
  const offenders = [];
  for (const segment of roads.segments) {
    for (const site of sites) {
      // 线段上取样，找离点位中心最近的地方
      let closest = Infinity;
      for (let i = 0; i <= 40; i++) closest = Math.min(closest, distance({ x: segment.ax + ((segment.bx - segment.ax) * i) / 40, z: segment.az + ((segment.bz - segment.az) * i) / 40 }, site));
      if (closest < site.radius - 7) offenders.push(`${segment.road} 离 ${site.id} ${closest.toFixed(1)} 米`);
    }
  }
  check('老路不穿进任何一处点位的景物占地', offenders.length === 0, offenders);
  check('老路都在区域范围内', ROADS.every((road) => road.points.every(([x, z]) => inBounds(x, z, 40))));
}
{
  // 老路连成一片：把每条路的顶点当路口（坐标相同的是同一个），路是边，从出发点出发能走到每个路口
  const nodes = [];
  const index = new Map();
  const nodeAt = (x, z) => {
    const key = `${x},${z}`;
    if (!index.has(key)) {
      index.set(key, nodes.length);
      nodes.push({ x, z, links: [] });
    }
    return index.get(key);
  };
  const link = (a, b) => (nodes[a].links.push(b), nodes[b].links.push(a));
  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i++) link(nodeAt(...road.points[i]), nodeAt(...road.points[i + 1]));
  }
  // 不同道路的顶点挨得很近（共用一个路口）也算连着
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) if (distance(nodes[i], nodes[j]) < 60) link(i, j);
  const reached = new Set([nodeAt(-2.6, -0.6)]);
  const queue = [...reached];
  while (queue.length) for (const next of nodes[queue.shift()].links) if (!reached.has(next)) (reached.add(next), queue.push(next));
  check('老路连成一片：从出发点沿路能走到每个路口', reached.size === nodes.length, `${reached.size}/${nodes.length}`);
}

// ---- 电线杆 ----
{
  const { poles, wires } = roads;
  check('电线杆离点位中心至少「范围 + 14 米」', poles.every((pole) => sites.every((site) => distance(pole, site) >= site.radius + POLE_RULES.site)));
  check('电线杆离出发点 34 米以外（原版在左边已经有一排小旗杆）', poles.every((pole) => Math.hypot(pole.x + 2.6, pole.z + 0.6) >= POLE_RULES.start));
  let closest = Infinity;
  for (let i = 0; i < poles.length; i++) for (let j = i + 1; j < poles.length; j++) closest = Math.min(closest, distance(poles[i], poles[j]));
  check('两根电线杆至少隔 26 米', closest >= POLE_RULES.apart - 1e-6, closest);
  check('每根电线连着同一条路上相邻的两根杆', wires.every((wire) => Math.hypot(wire.bx - wire.ax, wire.bz - wire.az) <= POLE_RULES.spacing * 1.3 && poles.some((pole) => pole.x === wire.ax && pole.z === wire.az) && poles.some((pole) => pole.x === wire.bx && pole.z === wire.bz)));
  check('电线杆沿着老路：每根杆离自己那条路 4 到 9 米', poles.every((pole) => {
    const own = polylineDistance(pole.x, pole.z, ROADS.find((road) => road.id === pole.road).points);
    return own >= 4 && own <= 9;
  }));
}

// ---- 障碍 ----
const layout = getObstacleLayout();
const rocks = getObstacleRocks();
check('障碍摆放是确定的：同一个种子永远是同一片', JSON.stringify(getObstacleLayout()) === JSON.stringify(layout) && JSON.stringify(getObstacleRocks()) === JSON.stringify(rocks));
check(`冰脊 ${OBSTACLE_RULES.ridgeCount} 条、石堆 ${OBSTACLE_RULES.fieldCount} 片都摆下了`, layout.ridges.length === OBSTACLE_RULES.ridgeCount && layout.fields.length === OBSTACLE_RULES.fieldCount, [layout.ridges.length, layout.fields.length]);
check('每块冰、每块石头都有位置、大小、碰撞半径', rocks.length > 800 && rocks.every((rock) => [rock.x, rock.z, rock.sx, rock.sy, rock.sz, rock.r, rock.ry].every(Number.isFinite) && rock.r > 0.3 && rock.r <= Math.min(rock.sx, rock.sz)));
check('冰块都贴着自己那条冰脊的中心线（半宽 1.5 米以内）', (() => {
  const ice = rocks.filter((rock) => rock.kind === 'ice');
  return ice.length > 800 && ice.every((rock) => layout.ridges.some((ridge) => {
    let closest = Infinity;
    for (let k = 0; k < ridge.points.length - 1; k++) closest = Math.min(closest, pointSegmentDistance(rock.x, rock.z, ridge.points[k][0], ridge.points[k][1], ridge.points[k + 1][0], ridge.points[k + 1][1]));
    return closest <= ridge.width / 2 + 1.5;
  }));
})());
check('石头都在自己那片石堆的圆里', (() => {
  const boulders = rocks.filter((rock) => rock.kind === 'rock');
  return boulders.length > 150 && boulders.every((rock) => layout.fields.some((field) => Math.hypot(rock.x - field.x, rock.z - field.z) <= field.radius));
})());
{
  const rules = OBSTACLE_RULES;
  const problems = [];
  for (const rock of rocks) {
    if (!inBounds(rock.x, rock.z, rules.edge - 10)) problems.push('出界');
    if (roadDistance(rock.x, rock.z) < rules.road - rock.r) problems.push('压到老路');
    if (Math.abs(rock.x - channelCenter(rock.z)) < rules.river - rock.r) problems.push('占了河面');
    if (Math.hypot(rock.x + 2.6, rock.z + 0.6) < rules.start - rock.r) problems.push('离出发点太近');
    for (const site of sites) if (distance(rock, site) < site.radius + rules.site - rock.r) problems.push(`压到 ${site.id}`);
    if (problems.length > 3) break;
  }
  check('障碍物都离老路、河面、出发点、点位够远', problems.length === 0, problems);
}
{
  let closest = Infinity;
  for (let i = 0; i < layout.ridges.length; i++) {
    for (let j = i + 1; j < layout.ridges.length; j++) {
      const other = layout.ridges[j].points;
      // 沿这一条每 10 米取一点，量到另一条折线的距离
      for (const spot of walkPolyline(layout.ridges[i].points, 10)) {
        for (let k = 0; k < other.length - 1; k++) closest = Math.min(closest, pointSegmentDistance(spot.x, spot.z, other[k][0], other[k][1], other[k + 1][0], other[k + 1][1]));
      }
    }
  }
  check('冰脊之间至少隔 75 米，中间留得出路', closest >= 75, closest);
}

// ---- 区域边界 ----
{
  const gates = getRegionGates();
  check('区域边界的碰撞体沿着边界线排，间距 40 米', gates.length > 200 && gates.every((gate) => {
    const onEdge = (v, lo, hi) => Math.abs(v - lo) < 1e-6 || Math.abs(v - hi) < 1e-6;
    return onEdge(gate.x, TUNDRA_BOUNDS.x0, TUNDRA_BOUNDS.x1) || onEdge(gate.z, TUNDRA_BOUNDS.z0, TUNDRA_BOUNDS.z1);
  }), gates.length);
  // 边界上每隔 10 米取一点，都应该落在某个碰撞体的挡停范围内
  let covered = true;
  const probe = (x, z) => gates.some((gate) => Math.hypot(x - gate.x, z - gate.z) < gate.r + 1.45);
  for (let x = TUNDRA_BOUNDS.x0; x <= TUNDRA_BOUNDS.x1 && covered; x += 10) covered = probe(x, TUNDRA_BOUNDS.z0) && probe(x, TUNDRA_BOUNDS.z1);
  for (let z = TUNDRA_BOUNDS.z0; z <= TUNDRA_BOUNDS.z1 && covered; z += 10) covered = probe(TUNDRA_BOUNDS.x0, z) && probe(TUNDRA_BOUNDS.x1, z);
  check('边界线上每一点都在碰撞体的挡停范围内，车开不出去', covered);
}

// ---- 网格 ----
{
  const grid = createNavGrid(TUNDRA_BOUNDS);
  check('冰原区的网格是 128 × 160 格，每格 16 米', grid.cols === 128 && grid.rows === 160 && MAP_CELL === 16);
  markDisc(grid, grid.blocked, TUNDRA_BOUNDS.x0 + 64, TUNDRA_BOUNDS.z0 + 64, 5);
  const touched = [];
  grid.blocked.forEach((value, index) => value && touched.push(index));
  check('圆碰到的格子都标上：半径 5 米的圆在格子角上，标了 4 格', touched.length === 4, touched.length);
}
{
  const visited = [];
  const c = MAP_CELL;
  const grid = createNavGrid({ x0: 0, x1: 10 * c, z0: 0, z1: 10 * c });
  grid.cost.fill(1); // 新网格的代价还没定，这里当平地
  const from = { x: c / 2, z: c / 2 };
  const to = { x: 3.5 * c, z: 3.5 * c };
  forEachCellOnSegment(grid, from, to, (index) => visited.push(index));
  // 正好穿过三个格角：对角线上的 4 格，加上每个角两侧各 2 格，一共 10 格
  check('直线经过的格子：擦到角的格子也算', visited.length === 10 && new Set(visited).size === 10, visited);
  const cost = segmentTravelCost(grid, from, to);
  check('直线走过代价 = 长度 × 每米代价', Math.abs(cost - 3 * Math.SQRT2) < 1e-9, cost);
}

// ---- 寻路 ----
const nav = buildRegionNav([]);
const start = { id: 'start', x: -2.6, z: -0.6 };
const stops = sites.map((site) => ({ id: site.id, x: site.x, z: site.z, radius: site.radius, challenge: site.pointType === 'challenge', targets: roads.approaches[site.id] }));
check('网格上有封死的格子（障碍和冰脊），也有老路和冰面', nav.grid.blocked.some(Boolean) && nav.grid.road.some(Boolean) && nav.grid.ice.some(Boolean));
check('冻河在网格上是一条连续的带：每一行都有冰面格子', Array.from({ length: nav.grid.rows }, (_, row) => nav.grid.ice.slice(row * nav.grid.cols, (row + 1) * nav.grid.cols).some(Boolean)).every(Boolean));
{
  const report = validateRegion(nav, stops, [start, beacons[0]]);
  check('连通性（不含地标景物）：从出发点和信标到每个点位都有路', report.ok, report.problems);
  check('路线都在冰面外缘 40 米以内的冰只出现在过河时', report.routes.every((route) => route.ice <= 40), report.routes.filter((route) => route.ice > 40));
  check('路线绕路不超过 1.25 倍（绕远只为躲开冰面）', report.routes.every((route) => route.detour <= 1.25), report.routes.filter((route) => route.detour > 1.25));
}
{
  // 用假碰撞体从东到西砌一堵墙（横在 z = 1000），北边的点位就都到不了了
  const wall = [];
  for (let x = TUNDRA_BOUNDS.x0 - 20; x <= TUNDRA_BOUNDS.x1 + 20; x += 30) wall.push({ x, z: 1000, r: 30 });
  const walled = buildRegionNav(wall);
  const report = validateRegion(walled, [stops.find((stop) => stop.id === 'arch'), stops.find((stop) => stop.id === 'blueice')], [start]);
  check('路被堵死时巡检报「没有路」，堵不到的照常有路', !report.ok && report.problems.length === 1 && report.problems[0].includes('arch') && report.problems[0].includes('没有路') && report.routes.find((route) => route.to === 'blueice').ok, report.problems);
  check('目标格被封死时，路线停在不远处的空地上', (() => {
    const capped = buildRegionNav([{ x: roads.approaches.camp[0].x, z: roads.approaches.camp[0].z, r: 36 }]);
    const route = findRoute(capped, start, roads.approaches.camp);
    return route && distance(route.points[route.points.length - 1], roads.approaches.camp[0]) < 120;
  })());
}
{
  const camp = sites.find((site) => site.id === 'camp');
  const route = findRoute(nav, { x: -2.6, z: -0.6 }, roads.approaches.camp, 'at', camp);
  check('一条路线：从出发点到极地营地，拉直后不超过 6 个点', route && route.points.length <= 6, route && route.points.length);
  check('路线的落脚点就是那个路口', route && distance(route.target, roads.approaches.camp[0]) < 1e-9);
  check(
    '路线开头在车上；结尾从路口往里挪进了营地的打卡范围',
    route &&
      distance(route.points[0], { x: -2.6, z: -0.6 }) < 1e-9 &&
      distance(route.points[route.points.length - 1], camp) < camp.radius - 3 &&
      distance(route.points[route.points.length - 1], roads.approaches.camp[0]) < 16,
    route && route.points[route.points.length - 1]
  );
  check('路线长度等于各段相加，且不比直线短', route && Math.abs(route.length - route.points.slice(1).reduce((sum, point, i) => sum + distance(point, route.points[i]), 0)) < 1e-6 && route.length >= 970);
  // 在第一段的中点旁边 3 米（垂直于这一段）取一个点
  const first = { x: route.points[1].x - route.points[0].x, z: route.points[1].z - route.points[0].z };
  const firstLength = Math.hypot(first.x, first.z);
  const side = { x: -first.z / firstLength, z: first.x / firstLength };
  const located = locateOnRoute(
    route.points,
    (route.points[0].x + route.points[1].x) / 2 + side.x * 3,
    (route.points[0].z + route.points[1].z) / 2 + side.z * 3
  );
  check('车偏离路线 3 米：量出来是 3 米，位置在第 1 段', Math.abs(located.distance - 3) < 1e-6 && located.index === 0, located);
  check('换钉胎之后冰面不加价，路线可以更短', (() => {
    const studded = findRoute(nav, { x: -2.6, z: -0.6 }, roads.approaches.blueice, 'studded');
    return studded && studded.length <= findRoute(nav, { x: -2.6, z: -0.6 }, roads.approaches.blueice, 'at').length + 1e-6;
  })());
  check('没有落脚点就没有路线', findRoute(nav, start, []) === null);
}
{
  // 收尾去小碎步：车停在冰面格子的角上，A* 的第一步是回到格子中心（在车的斜后方），多出来的两步都在 25 米以内
  const tidy = tidyNavPath(nav, [
    { x: -3, z: -1 },
    { x: -8, z: -8 },
    { x: -24, z: 8 },
    { x: -40, z: 360 },
    { x: -40, z: 480 },
  ]);
  check(
    '收尾：倒半步的小碎步和几乎在一条直线上的点都抹掉',
    tidy.length === 3 && distance(tidy[1], { x: -24, z: 8 }) < 1e-9 && distance(tidy[2], { x: -40, z: 480 }) < 1e-9,
    tidy
  );
  const kept = tidyNavPath(nav, [
    { x: -3, z: -1 },
    { x: -112, z: 176 },
    { x: -40, z: 480 },
  ]);
  check('收尾：绕开障碍的大拐弯原样保留', kept.length === 3, kept);
  // 从出发点去的每条路线，第一步都朝前走，不倒车
  const backwards = sites
    .filter((site) => roads.approaches[site.id])
    .map((site) => findRoute(nav, { x: -2.6, z: -0.6 }, roads.approaches[site.id]))
    .filter((route) => {
      const firstSegment = { x: route.points[1].x - route.points[0].x, z: route.points[1].z - route.points[0].z };
      const last = route.points[route.points.length - 1];
      return firstSegment.x * (last.x - route.points[0].x) + firstSegment.z * (last.z - route.points[0].z) <= 0;
    });
  check('路线开头不倒车：第一步朝前走', backwards.length === 0, backwards.map((route) => route.points.slice(0, 3)));
}
{
  // 冰面的加价按「实际在冰上走了多长」算，不按格算。nav 现在是普通轮胎（冰面上高风险，5 倍）。
  const grid = nav.grid;
  const iceCost = grid.iceCost;
  const extra = (a, b) => {
    const withIce = segmentTravelCost(grid, a, b);
    grid.iceCost = 1;
    const withoutIce = segmentTravelCost(grid, a, b);
    grid.iceCost = iceCost;
    return { withIce, withoutIce };
  };
  // 出发点往北的老路贴着冻河走，路面在雪地上
  const road = extra({ x: -27, z: 104 }, { x: -31, z: 136 });
  check('紧挨着冻河的老路不加冰面的价', road.withIce === road.withoutIce && road.withIce > 0, road);
  const across = extra({ x: -60, z: 120 }, { x: 40, z: 120 });
  check(
    '横穿冻河要加价：十几米冰面，加的价抵得上三四格雪地',
    across.withIce - across.withoutIce > 2.5 && across.withIce - across.withoutIce < 5,
    across
  );
  const slanted = extra({ x: -40, z: 80 }, { x: 40, z: 160 });
  check(
    '斜着过河在冰上走得长，比垂直过河贵',
    slanted.withIce - slanted.withoutIce > (across.withIce - across.withoutIce) * 1.15,
    [across, slanted]
  );
  const home = findRoute(nav, { x: -2.6, z: -0.6 }, roads.approaches['beacon-tundra'], 'at');
  check(
    '从出发点去信标：普通轮胎也顺着河边的老路走，不为了躲冰面绕远',
    home && home.points.length <= 4 && home.length < 500 && home.points.every((point) => point.x > -60),
    home && home.points
  );
}
{
  // 车停在封死的格子里（挨着障碍）：从最近能走的格子开始算
  const grid = nav.grid;
  let blockedCell = null;
  for (let row = 1; row < grid.rows - 1 && !blockedCell; row++) {
    for (let col = 1; col < grid.cols - 1 && !blockedCell; col++) {
      if (grid.blocked[row * grid.cols + col]) blockedCell = { col, row };
    }
  }
  const open = nearestOpenCell(grid, blockedCell);
  check('车在封死的格子里时，从最近能走的格子开始算', open && !grid.blocked[open.row * grid.cols + open.col] && Math.max(Math.abs(open.col - blockedCell.col), Math.abs(open.row - blockedCell.row)) <= 2, open);
  check('出了范围的坐标没有格子', cellAt(grid, 5000, 0) === null && nearestOpenCell(grid, null) === null);
}
check('走过代价的单位是「一格」：一格雪地 = 1', (() => {
  const grid = createNavGrid({ x0: 0, x1: 320, z0: 0, z1: 320 });
  grid.cost.fill(1);
  return Math.abs(segmentTravelCost(grid, { x: 0, z: MAP_CELL / 2 }, { x: MAP_CELL, z: MAP_CELL / 2 }) - 1) < 1e-9;
})());
check('寻路参数：抄近路的余量不大，路线才会守住 A* 的选择', NAV_RULES.shortcutSlack <= 0.1 && NAV_RULES.riskCost[3] >= 4);

console.log(`\n全部通过，共 ${passed} 项。`);
