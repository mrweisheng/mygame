// [Expedition] 核心：地图包注册、数学与噪声、路网生成、六地表定义
var FHX = {};
(function () {
  FHX.VERSION = 3;
  FHX.SURFACE_IDS = ['packed', 'deep', 'ice', 'mud', 'gravel', 'rock'];
  FHX.SURFACES = {
    packed: { id: 'packed', cn: '压实雪', f: [0.9, 0.93, 0.99], grip: 1.0, drag: 1.0, roll: 0.14, maxSpeed: 1.0, sink: 0.0, bump: 0.25, spray: 'snow' },
    deep: { id: 'deep', cn: '深雪', f: [0.86, 0.9, 0.98], grip: 0.78, drag: 1.28, roll: 0.2, maxSpeed: 0.8, sink: 0.16, bump: 0.5, spray: 'powder' },
    ice: { id: 'ice', cn: '蓝冰', f: [0.42, 0.7, 0.9], grip: 0.2, drag: 0.78, roll: 0.05, maxSpeed: 1.12, sink: 0.0, bump: 0.08, spray: 'frost' },
    mud: { id: 'mud', cn: '泥沼', f: [0.36, 0.27, 0.19], grip: 0.56, drag: 1.55, roll: 0.3, maxSpeed: 0.66, sink: 0.24, bump: 0.5, spray: 'mud' },
    gravel: { id: 'gravel', cn: '砂砾', f: [0.66, 0.55, 0.4], grip: 0.82, drag: 1.12, roll: 0.2, maxSpeed: 0.92, sink: 0.03, bump: 0.85, spray: 'dust' },
    rock: { id: 'rock', cn: '破碎岩坡', f: [0.42, 0.4, 0.37], grip: 0.88, drag: 1.38, roll: 0.26, maxSpeed: 0.7, sink: 0.05, bump: 1.2, spray: 'dust' },
  };
  FHX.PACKS = {};
  FHX.registerPack = function (def) {
    FHX.PACKS[def.id] = def;
    return def;
  };
  FHX.listPacks = function () {
    return Object.values(FHX.PACKS);
  };
  FHX.getPack = function (id) {
    return FHX.PACKS[id] || null;
  };

  // ---- 数学 ----
  FHX.clamp = function (v, lo = 0, hi = 1) {
    return Math.min(hi, Math.max(lo, v));
  };
  FHX.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };
  FHX.smoothstep = function (a, b, x) {
    const t = FHX.clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  FHX.damp = function (a, b, k, dt) {
    return a + (b - a) * (1 - Math.exp(-k * dt));
  };
  FHX.wrapAngle = function (a) {
    a = (a + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
  };
  FHX.rng = function (seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return ((s >>>= 0) / 4294967296);
    };
  };

  // 2D 值噪声：确定、无状态，CPU 网格、物理查询与 Node 校验共用同一套结果。
  function hash2(ix, iz, seed) {
    let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = Math.imul(h ^ (h >>> 16), 2246822519);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
  function vnoise(x, z, seed) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
    const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
    return (a + (b - a) * ux) * (1 - uz) + (c + (d - c) * ux) * uz;
  }
  FHX.hash2 = hash2;
  FHX.vnoise = vnoise;
  FHX.fbm = function (x, z, seed, oct = 4) {
    let sum = 0, amp = 0.5, norm = 0, px = x, pz = z;
    for (let i = 0; i < oct; i++) {
      sum += amp * vnoise(px, pz, seed + i * 101);
      norm += amp;
      const nx = px * 2.03 + pz * 0.31 + 17.3, nz = pz * 2.03 - px * 0.22 + 9.1;
      px = nx;
      pz = nz;
      amp *= 0.5;
    }
    return sum / norm;
  };
  // 山脊噪声：1 - |2n-1|，用来做远山与峡谷岩壁
  FHX.ridged = function (x, z, seed, oct = 4) {
    let sum = 0, amp = 0.5, norm = 0, px = x, pz = z;
    for (let i = 0; i < oct; i++) {
      const n = 1 - Math.abs(2 * vnoise(px, pz, seed + i * 137) - 1);
      sum += amp * n * n;
      norm += amp;
      const nx = px * 2.07 + pz * 0.41 + 5.2, nz = pz * 2.07 - px * 0.33 + 11.7;
      px = nx;
      pz = nz;
      amp *= 0.5;
    }
    return sum / norm;
  };

  FHX.pointSegment = function (px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz || 1e-9;
    const t = FHX.clamp(((px - ax) * dx + (pz - az) * dz) / len2);
    const qx = ax + dx * t, qz = az + dz * t;
    return { d: Math.hypot(px - qx, pz - qz), t, x: qx, z: qz };
  };

  // 用最小生成树把出发点、点位、信标连成一张始终连通的路网。
  // 额外道路（比如过桥连接线）由内容包自己给出。
  FHX.buildMstRoads = function (points) {
    if (points.length < 2) return [];
    const used = new Array(points.length).fill(false);
    const best = new Array(points.length).fill(Infinity);
    const from = new Array(points.length).fill(-1);
    used[0] = true;
    for (let j = 1; j < points.length; j++) {
      best[j] = Math.hypot(points[j].x - points[0].x, points[j].z - points[0].z);
      from[j] = 0;
    }
    const edges = [];
    for (let step = 1; step < points.length; step++) {
      let k = -1;
      for (let j = 0; j < points.length; j++) if (!used[j] && (k < 0 || best[j] < best[k])) k = j;
      if (k < 0) break;
      used[k] = true;
      edges.push({ a: [points[from[k]].x, points[from[k]].z], b: [points[k].x, points[k].z], from: from[k], to: k });
      for (let j = 0; j < points.length; j++) {
        if (used[j]) continue;
        const d = Math.hypot(points[j].x - points[k].x, points[j].z - points[k].z);
        if (d < best[j]) {
          best[j] = d;
          from[j] = k;
        }
      }
    }
    return edges;
  };

  // 把内容包定义补全成运行时 / 测试共用的数据：区域归类、路网、桥端点高度等由 Field 再补。
  FHX.finalizePack = function (def) {
    const pack = Object.assign({}, def);
    pack.sites = (def.sites || []).map((s, i) => Object.assign({ region: null, radius: 34, en: '', vista: null, kit: s.type || 'camp' }, s, { index: i + 1 }));
    pack.beacons = (def.beacons || []).map((b, i) => Object.assign({ en: 'BEACON', radius: 46, lit: false }, b, { index: i + 1 }));
    for (const s of pack.sites) if (!s.region) s.region = def.regionAt ? def.regionAt(s.x, s.z) : 'tundra';
    for (const b of pack.beacons) if (!b.region) b.region = def.regionAt ? def.regionAt(b.x, b.z) : 'tundra';
    const points = [{ x: pack.spawn.x, z: pack.spawn.z }].concat(pack.sites, pack.beacons);
    const mst = FHX.buildMstRoads(points);
    pack.roads = mst.map((e) => ({ a: e.a, b: e.b }));
    for (const road of def.extraRoads || []) {
      for (let i = 0; i + 1 < road.length; i++) pack.roads.push({ a: road[i], b: road[i + 1], extra: true });
    }
    pack.bridges = (def.bridges || []).map((b, i) => Object.assign({ id: b.id || `${pack.id}-bridge-${i}`, width: 9, surface: 'packed', style: 'truss' }, b));
    pack.rivers = def.rivers || [];
    pack.ponds = def.ponds || [];
    return pack;
  };
})();
