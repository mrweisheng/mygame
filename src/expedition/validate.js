// [Expedition] 内容包契约校验：ID、边界、路网连通、桥与道路衔接、坡度、地表覆盖
(function () {
  FHX.validatePack = function (pack, field) {
    const problems = [];
    const ids = new Set();
    for (const s of pack.sites) {
      if (!s.id || ids.has(s.id)) problems.push(`点位 ID 为空或重复：${s.id}`);
      ids.add(s.id);
    }
    for (const b of pack.beacons) {
      if (!b.id || ids.has(b.id)) problems.push(`信标 ID 为空或重复：${b.id}`);
      ids.add(b.id);
    }
    const b = pack.bounds;
    const inBounds = (p) => p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1;
    if (!inBounds(pack.spawn)) problems.push('出发点不在边界内');
    for (const p of pack.sites.concat(pack.beacons)) if (!inBounds(p)) problems.push(`点位越界：${p.id} (${p.x}, ${p.z})`);
    for (const br of pack.bridges) {
      for (const k of ['a', 'b']) {
        const p = { x: br[k][0], z: br[k][1] };
        if (!inBounds(p)) problems.push(`桥端点越界：${br.id}.${k}`);
      }
    }
    // 路网连通性：出发点与所有点位、信标必须在同一连通分量
    const nodes = [{ x: pack.spawn.x, z: pack.spawn.z, id: '__spawn' }, ...pack.sites, ...pack.beacons];
    const parent = nodes.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const union = (i, j) => {
      parent[find(i)] = find(j);
    };
    const nodeIndex = (pt, tol = 1.5) => nodes.findIndex((n) => Math.hypot(n.x - pt[0], n.z - pt[1]) < tol);
    for (const r of pack.roads) {
      let i = nodeIndex(r.a), j = nodeIndex(r.b);
      if (i >= 0 && j >= 0) union(i, j);
    }
    for (let i = 1; i < nodes.length; i++) if (find(i) !== find(0)) problems.push(`路网未连到出发点：${nodes[i].id}`);
    // 坡度过大
    const grade = field.maxRoadGrade();
    if (grade.max > 0.24) problems.push(`道路最大纵坡 ${(grade.max * 100).toFixed(1)}% 过大 @ ${grade.worst?.x?.toFixed(0)},${grade.worst?.z?.toFixed(0)}`);
    // 桥：端点接地、长度合理、有道路衔接
    for (const br of field.bridges) {
      if (br.len <= (br.width || 9) * 1.5) problems.push(`桥太短：${br.id}`);
      // 引桥衔接：桥端外侧 2m 的地面应回到桥面端点高度
      for (const end of [{ x: br.ax - br.ux * 2, z: br.az - br.uz * 2, y: br.yA }, { x: br.bx + br.ux * 2, z: br.bz + br.uz * 2, y: br.yB }]) {
        const sd = field.deckAt(end.x, end.z);
        if (sd) continue;
        const gy = field.groundHeight(end.x, end.z);
        if (Math.abs(gy - end.y) > 0.6) problems.push(`桥端与引桥地面不衔接：${br.id} 高差 ${(gy - end.y).toFixed(2)}`);
      }
      for (const end of [{ x: br.ax, z: br.az, y: br.yA }, { x: br.bx, z: br.bz, y: br.yB }]) {
        const dy = Math.abs(field.heightAt(end.x, end.z) - end.y);
        if (dy > 0.05) problems.push(`桥端与桥面不衔接：${br.id} 高差 ${dy.toFixed(2)}`);
        const linked = pack.roads.some((r) => Math.hypot(r.a[0] - end.x, r.a[1] - end.z) < 8 || Math.hypot(r.b[0] - end.x, r.b[1] - end.z) < 8);
        if (!linked) problems.push(`桥端没有道路衔接：${br.id}`);
      }
      const mid = { x: (br.ax + br.bx) / 2, z: (br.az + br.bz) / 2 };
      if (br.yA - field.groundHeight(mid.x, mid.z) < 3) problems.push(`桥下净空不足：${br.id}`);
      const deckMid = field.heightAt(mid.x, mid.z);
      if (!(deckMid > field.groundHeight(mid.x, mid.z) + 3)) problems.push(`桥面层没有生效：${br.id}`);
    }
    // 间距与节奏：信标彼此拉开，打卡点不过度扎堆，首座信标离出生点有一段路程
    const sp = Object.assign({ beaconMin: 1600, siteMin: 180, firstBeaconMin: 600 }, pack.spacing || {});
    for (let i = 0; i < pack.beacons.length; i++) {
      for (let j = i + 1; j < pack.beacons.length; j++) {
        const d = Math.hypot(pack.beacons[i].x - pack.beacons[j].x, pack.beacons[i].z - pack.beacons[j].z);
        if (d < sp.beaconMin) problems.push(`信标间距过近：${pack.beacons[i].id} ↔ ${pack.beacons[j].id} ${Math.round(d)} m`);
      }
    }
    const firstGate = pack.regions.find((r) => !r.requires && r.gateBeacon);
    if (firstGate) {
      const fb = pack.beacons.find((b) => b.id === firstGate.gateBeacon);
      if (fb) {
        const d = Math.hypot(fb.x - pack.spawn.x, fb.z - pack.spawn.z);
        if (d < sp.firstBeaconMin) problems.push(`首座信标离出生点太近：${Math.round(d)} m`);
      }
    }
    for (let i = 0; i < pack.sites.length; i++) {
      for (let j = i + 1; j < pack.sites.length; j++) {
        const d = Math.hypot(pack.sites[i].x - pack.sites[j].x, pack.sites[i].z - pack.sites[j].z);
        if (d < sp.siteMin) problems.push(`点位过近：${pack.sites[i].id} ↔ ${pack.sites[j].id} ${Math.round(d)} m`);
      }
    }
    // 区域门槛：前置信标 / 中继点必须真实存在
    for (const region of pack.regions) {
      if (region.gateBeacon && !pack.beacons.some((b) => b.id === region.gateBeacon)) problems.push(`区域门槛信标不存在：${region.id} / ${region.gateBeacon}`);
      const req = region.requires;
      if (!req) continue;
      if (req.beacon && !pack.beacons.some((b) => b.id === req.beacon)) problems.push(`区域前置信标不存在：${region.id} / ${req.beacon}`);
      if (req.relaysRegion) {
        const before = pack.regions.find((r) => r.id === req.relaysRegion);
        if (!before) problems.push(`区域前置中继区不存在：${region.id} / ${req.relaysRegion}`);
        else {
          const relays = pack.sites.filter((s) => s.region === req.relaysRegion && s.relay);
          if (relays.length < (req.relays || 0)) problems.push(`区域中继点不足：${req.relaysRegion} 需要 ${req.relays}，实际 ${relays.length}`);
        }
      }
    }
    // 每个大区域至少要有可驾驶的路和点位
    for (const region of pack.regions) {
      const rb = region.bounds;
      const n = pack.sites.filter((s) => s.x >= rb.x0 && s.x <= rb.x1 && s.z >= rb.z0 && s.z <= rb.z1).length;
      if (!n) problems.push(`区域没有点位：${region.id}`);
      if (!FHX.ART || !FHX.ART.biomes || !FHX.ART.biomes[region.biome]) problems.push(`区域缺少美术令牌：${region.id} / ${region.biome}`);
    }
    // 美术令牌：地图必须能解析到 biome，且每个站点类型都在注册表里
    const artKey = FHX.biomeKey ? FHX.biomeKey(pack) : null;
    if (!artKey || !FHX.ART || !FHX.ART.biomes[artKey]) problems.push(`地图缺少美术令牌：${pack.id}`);
    else {
      const look = FHX.ART.biomes[artKey];
      for (const k of ['env', 'vistaEnv', 'palette', 'terrain', 'world', 'backdrop', 'map', 'weatherPool']) {
        if (!look[k]) problems.push(`美术令牌缺字段：${artKey}.${k}`);
      }
      for (const [id] of look.weatherPool || []) if (!FHX.ART.weather[id]) problems.push(`天气池引用了未定义天气：${artKey} / ${id}`);
    }
    const placeholder = [];
    const unknownTypes = [];
    for (const s of pack.sites) {
      const t = FHX.ART && FHX.ART.siteTypes && FHX.ART.siteTypes[s.type];
      if (!t) { unknownTypes.push(s.type); problems.push(`未登记的站点类型：${s.id} / ${s.type}`); }
      else if (t.tier === 'placeholder') placeholder.push(s.id);
    }
    return { ok: problems.length === 0, problems, stats: { sites: pack.sites.length, beacons: pack.beacons.length, regions: pack.regions.length, relays: pack.sites.filter((s) => s.relay).length, roads: pack.roads.length, bridges: pack.bridges.length, maxGrade: grade.max, biome: artKey, placeholder: placeholder.length, unknownTypes: unknownTypes.length } };
  };
})();
