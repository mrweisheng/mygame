// [游戏代码] 阶段 4 世界扩展：山地冰川 / 砂砾平原（细地形分块、信标与打卡点标记、世界边界、区域提示）
//
// 原版 050 的精细地形只覆盖冰原冻河；这里在两张新区域上按 16 m 网格流式生成与 heightAt 一致的细地形补丁，
// 并把 terrain.heightAt 在冰原外切到同一份高度函数（车辆/相机/粒子与网格如实贴合）。
// 不改 050：原版分片保持不变，靠 219 顶层覆盖实例/函数。

/* global getRoadData, BEACON_LAYOUT, SITE_LAYOUT, REGIONS, REGION_BOUNDS */
const worldChunkState = {
  chunks: new Map(),
  lastCheckAt: 0,
  heightReady: false,
  lastRegion: null,
  markersBuilt: false,
};

const WORLD_CELL = 16;
const WORLD_CHUNK = 256;
const WORLD_CHUNK_COLS = Math.ceil((WORLD_BOUNDS.x1 - WORLD_BOUNDS.x0) / WORLD_CHUNK); // 16
const WORLD_CHUNK_ROWS = Math.ceil((WORLD_BOUNDS.z1 - WORLD_BOUNDS.z0) / WORLD_CHUNK); // 20
const WORLD_VIEW_CHUNKS = 2; // 车周 5×5 块

// 与 050 的 _triHeight 同样的三角剖分与取样，只是固定用 16 m 格、世界原点对齐
function worldFineHeightAt(x, z) {
  const cs = WORLD_CELL;
  const ox = WORLD_BOUNDS.x0;
  const oz = WORLD_BOUNDS.z0;
  let s = (x - ox) / cs;
  let a = (z - oz) / cs;
  let l = Math.floor(s);
  let h = Math.floor(a);
  const cols = Math.round((WORLD_BOUNDS.x1 - WORLD_BOUNDS.x0) / cs);
  const rows = Math.round((WORLD_BOUNDS.z1 - WORLD_BOUNDS.z0) / cs);
  if (l < 0) (l = 0), (s = 0);
  if (h < 0) (h = 0), (a = 0);
  if (l >= cols) (l = cols - 1), (s = cols);
  if (h >= rows) (h = rows - 1), (a = rows);
  const d = Math.min(1, Math.max(0, s - l));
  const p = Math.min(1, Math.max(0, a - h));
  const u = ox + l * cs;
  const f = oz + h * cs;
  const X = u + cs;
  const Z = f + cs;
  const m = terrain.sampleRaw(u, f);
  const y = terrain.sampleRaw(X, f);
  const v = terrain.sampleRaw(u, Z);
  const w = terrain.sampleRaw(X, Z);
  return d + p <= 1 ? m + d * (y - m) + p * (v - m) : w + (1 - d) * (v - w) + (1 - p) * (y - w);
}

function worldRegionAt(x, z) {
  for (const r of REGIONS) {
    const b = REGION_BOUNDS[r.id];
    if (b && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return r.id;
  }
  return "tundra";
}

function worldChunkIsTundra(cx, cz) {
  const x = WORLD_BOUNDS.x0 + cx * WORLD_CHUNK;
  const z = WORLD_BOUNDS.z0 + cz * WORLD_CHUNK;
  return x >= TUNDRA_BOUNDS.x0 && x < TUNDRA_BOUNDS.x1 && z >= TUNDRA_BOUNDS.z0 && z < TUNDRA_BOUNDS.z1;
}

function worldBuildChunk(cx, cz) {
  const cs = WORLD_CELL;
  const cells = WORLD_CHUNK / cs;
  const ox = WORLD_BOUNDS.x0 + cx * WORLD_CHUNK;
  const oz = WORLD_BOUNDS.z0 + cz * WORLD_CHUNK;
  if (cx < 0 || cz < 0 || cx >= WORLD_CHUNK_COLS || cz >= WORLD_CHUNK_ROWS || worldChunkIsTundra(cx, cz)) return null;
  const verts = (cells + 1) * (cells + 1);
  const positions = new Float32Array(verts * 3);
  const normals = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices = new Uint32Array(cells * cells * 6);
  const d = Math.max(1.5, cs * 0.45);
  let vi = 0;
  let ni = 0;
  let ui = 0;
  let ii = 0;
  for (let vz = 0; vz <= cells; vz++) {
    for (let vx = 0; vx <= cells; vx++) {
      const x = ox + vx * cs;
      const z = oz + vz * cs;
      const y = terrain.sampleRaw(x, z);
      const wx = terrain.sampleRaw(x - d, z) - terrain.sampleRaw(x + d, z);
      const wz = terrain.sampleRaw(x, z - d) - terrain.sampleRaw(x, z + d);
      const inv = 1 / Math.hypot(wx, 2 * d, wz);
      positions[vi++] = x;
      positions[vi++] = y;
      positions[vi++] = z;
      normals[ni++] = wx * inv;
      normals[ni++] = 2 * d * inv;
      normals[ni++] = wz * inv;
      uvs[ui++] = x / 19;
      uvs[ui++] = z / 19;
    }
  }
  const stride = cells + 1;
  for (let z = 0; z < cells; z++) {
    for (let x = 0; x < cells; x++) {
      const b = z * stride + x;
      const s = b + 1;
      const m = b + stride;
      const w = m + 1;
      indices[ii++] = b;
      indices[ii++] = m;
      indices[ii++] = s;
      indices[ii++] = s;
      indices[ii++] = m;
      indices[ii++] = w;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  const mesh = new Mesh(geometry, terrain.material);
  mesh.name = `world-chunk-${cx}-${cz}`;
  mesh.position.y = 0.06; // 浮在粗网格上一点点，避免与原版粗地形 z-fighting
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = true;
  scene.add(mesh);
  return mesh;
}

function worldUpdateChunks(time, force = false) {
  if (!worldChunkState.heightReady || !vehicle) return;
  if (!force && time - worldChunkState.lastCheckAt < 350) return;
  worldChunkState.lastCheckAt = time;
  const ccx = Math.floor((vehicle.x - WORLD_BOUNDS.x0) / WORLD_CHUNK);
  const ccz = Math.floor((vehicle.z - WORLD_BOUNDS.z0) / WORLD_CHUNK);
  for (let dz = -WORLD_VIEW_CHUNKS; dz <= WORLD_VIEW_CHUNKS; dz++) {
    for (let dx = -WORLD_VIEW_CHUNKS; dx <= WORLD_VIEW_CHUNKS; dx++) {
      const cx = ccx + dx;
      const cz = ccz + dz;
      if (cx < 0 || cz < 0 || cx >= WORLD_CHUNK_COLS || cz >= WORLD_CHUNK_ROWS || worldChunkIsTundra(cx, cz)) continue;
      const key = `${cx},${cz}`;
      if (worldChunkState.chunks.has(key)) continue;
      const mesh = worldBuildChunk(cx, cz);
      if (mesh) worldChunkState.chunks.set(key, mesh);
    }
  }
  for (const [key, mesh] of worldChunkState.chunks) {
    const [cx, cz] = key.split(",").map(Number);
    if (Math.abs(cx - ccx) > WORLD_VIEW_CHUNKS + 1 || Math.abs(cz - ccz) > WORLD_VIEW_CHUNKS + 1) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      worldChunkState.chunks.delete(key);
    }
  }
}

function worldAddSiteMarkers() {
  if (worldChunkState.markersBuilt) return;
  worldChunkState.markersBuilt = true;
  // 新两区的点位还没有专属建模：先用”路标 + 物资堆 + 石堆“做清晰的到点地标（有些外观后续再精修）。
  const mats = {
    post: new MeshStandardMaterial({ color: 0x2a3034, roughness: 0.7, metalness: 0.3 }),
    scenic: new MeshStandardMaterial({ color: 0xffb37a, roughness: 0.62, metalness: 0.12 }),
    ruin: new MeshStandardMaterial({ color: 0x7f8a8f, roughness: 0.68, metalness: 0.24 }),
    challenge: new MeshStandardMaterial({ color: 0xb34d32, roughness: 0.66, metalness: 0.16 }),
    crate: new MeshStandardMaterial({ color: 0x6d7a80, roughness: 0.72, metalness: 0.2 }),
    snow: new MeshStandardMaterial({ color: 0xe8eff3, roughness: 0.86 }),
    rock: new MeshStandardMaterial({ color: 0x596066, roughness: 0.9 }),
  };
  for (const site of getMapSites()) {
    if (site.kind !== "point" || site.landmark || site.id === "lake" || site.id === "convoy") continue;
    const group = new Group();
    group.name = `site-${site.id}`;
    const b = new MeshBuilder();
    const flag = mats[site.pointType] || mats.ruin;
    b.cyl(0.11, 0.14, 7.2, mats.post, 0, 3.6, 0, { seg: 8 });
    b.box(1.5, 0.95, 0.08, flag, 0.8, 6.4, 0, { r: 0.03 });
    if (site.pointType === "ruin") {
      b.box(1.2, 0.9, 1.0, mats.crate, -1.3, 0.45, 0.5, { r: 0.06 });
      b.box(0.9, 0.7, 0.8, mats.crate, -2.4, 0.35, -0.4, { r: 0.05 });
      b.box(2.2, 0.22, 1.6, mats.snow, -1.7, 0.98, 0.1, { r: 0.08 });
    } else if (site.pointType === "challenge") {
      b.box(0.75, 3.2, 0.75, mats.rock, 1.6, 1.6, 1.2, { r: 0.1 });
      b.box(0.6, 1.8, 1.1, mats.rock, 2.35, 0.9, 0.3, { r: 0.12, rot: [0, 0.4, 0] });
      b.box(1.2, 0.5, 1.0, mats.rock, -1.6, 0.25, -1.0, { r: 0.14 });
    } else {
      // 风景点：三脚架与取景框小牌
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.4;
        b.cyl(0.035, 0.045, 1.7, mats.post, Math.cos(a) * 0.55, 0.8, Math.sin(a) * 0.55, { seg: 6 });
      }
      b.box(0.55, 0.38, 0.42, mats.post, 0, 1.72, 0, { r: 0.04 });
      b.box(0.4, 0.36, 0.1, flag, 0.5, 1.5, 0, { r: 0.02 });
    }
    b.finalize(group, { name: `site-marker-${site.id}`, castShadow: true, receiveShadow: true });
    const y = worldFineHeightAt(site.x, site.z);
    group.position.set(site.x, y, site.z);
    group.rotation.y = site.yaw || 0;
    scene.add(group);
  }
}

// 把 215 建在世界里的新区域信标/点位对到细地形高度上
function worldRefitSiteGroups() {
  for (const state of exploration.beacons.values()) {
    const site = state.site;
    if (site.x >= TUNDRA_BOUNDS.x0 && site.x <= TUNDRA_BOUNDS.x1 && site.z >= TUNDRA_BOUNDS.z0 && site.z <= TUNDRA_BOUNDS.z1) continue;
    const group = scene.getObjectByName(`site-${site.id}`);
    if (!group) continue;
    const y = terrain.heightAt(site.x, site.z);
    const delta = y - group.position.y;
    group.position.y = y;
    state.ground = y;
    if (state.top) state.top.y += delta;
  }
}

function worldInstallHeight() {
  if (worldChunkState.heightReady || typeof terrain === "undefined") return;
  worldChunkState.heightReady = true;
  const base = terrain.heightAt.bind(terrain);
  terrain.heightAt = function (x, z) {
    if (x >= TUNDRA_BOUNDS.x0 && x <= TUNDRA_BOUNDS.x1 && z >= TUNDRA_BOUNDS.z0 && z <= TUNDRA_BOUNDS.z1) return base(x, z);
    return worldFineHeightAt(x, z);
  };
}

// 世界边界：原先 215 用冰原区的四周把车挡回去；现在开放到整张 6×6 km 世界外缘。
getRegionGates = function (bounds = WORLD_BOUNDS, spacing = 40, radius = 70) {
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
};

const runFrameWithWorldBase = mainLoop;
mainLoop = function (time) {
  runFrameWithWorldBase(time);
  if (!exploreEnabled || !vehicle || !saveSystem.progress) return;
  worldUpdateChunks(time);
  const region = worldRegionAt(vehicle.x, vehicle.z);
  if (region !== worldChunkState.lastRegion) {
    const first = worldChunkState.lastRegion === null;
    worldChunkState.lastRegion = region;
    if (!first) {
      const info = REGIONS.find((r) => r.id === region);
      if (info) showToast(`进入 · ${info.cn}`, 3000);
    }
  }
};

const bootWithWorldBase = boot;
boot = async function () {
  await bootWithWorldBase();
  if (!exploreEnabled) return;
  worldInstallHeight();
  worldRefitSiteGroups();
  worldAddSiteMarkers();
  worldUpdateChunks(performance.now(), true);
  worldChunkState.lastRegion = worldRegionAt(vehicle.x, vehicle.z);
};

const createDebugApiWithWorld = createDebugApi;
createDebugApi = function () {
  const api = createDebugApiWithWorld();
  if (!exploreEnabled) return api;
  return Object.assign(api, {
    world: {
      region: () => (vehicle ? worldRegionAt(vehicle.x, vehicle.z) : "tundra"),
      chunks: () => worldChunkState.chunks.size,
      heightAt: (x, z) => terrain.heightAt(x, z),
      fineHeightAt: (x, z) => worldFineHeightAt(x, z),
    },
  });
};
