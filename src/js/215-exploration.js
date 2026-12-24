// [游戏代码] 探索：信标、新打卡点的景物、电线杆、障碍、打卡触发、点亮仪式
//
// 数据在 213，寻路在 214，进度规则在 211，提示和保存在 212。这一片负责「世界里的东西」和「什么时候触发」。
// 画面这一半照原版的做法写：MeshBuilder 拼零件，按材质合并，用的也是原版那套材质。
//
// 老代码照例一行不改，挂接全靠在外面重新赋值老函数：
//   - buildWorld：原版建完世界之后，往里加信标、镜湖、搁浅车队、电线杆、冰脊和石堆，碰撞体追加到同一个数组里。
//   - boot：世界建好、存档读进来之后，按进度把信标设成点亮或熄灭，再建寻路网格。
//   - applyProgress：读档、导入存档之后，重新对一遍信标的状态。
//   - mainLoop：每帧查一次触发：到了点位没有、能不能点亮信标、仪式镜头走到哪了、路线要不要重算。
//   - discover：原版发现地标的瞬间，遗迹点和挑战点在这里打卡。
//   - capturePhoto：拍下照片的瞬间，人要是站在风景点范围里就打卡。
//   - onKeyDown：仪式进行中按任意键跳过；按 E 点亮信标。
//   - createDebugApi：加上 map、nav、validate 几项，巡检脚本用。
//
// 地址带 skipintro、且不带 explore 时是「原版模式」：什么都不加，画面和原版一模一样，留给基线截图用。
// skipintro 加上 explore：新东西都在，但进度只放在内存里，不读也不写存档，测试用。

const exploreEnabled = !searchParams.has("skipintro") || searchParams.has("explore");

// 把一段样式加进页面。原版的 styles.css 要保持和原版一字不差，所以新界面的样式都从代码里加。
let exploreStyleSheet = null;
function injectStyle(css) {
  if (!exploreEnabled) return;
  if (!exploreStyleSheet) {
    exploreStyleSheet = document.createElement("style");
    exploreStyleSheet.id = "explore-styles";
    document.head.appendChild(exploreStyleSheet);
  }
  exploreStyleSheet.textContent += "\n" + css;
}

// 运行时的状态。216-map-ui.js 的地图和雷达从这里读。
const exploration = {
  nav: null, // 寻路用的全套数据（214），boot 之后才有（只用于离线巡检和以后可选提示）
  beacons: new Map(), // 信标编号 → { site, lit, setLit, top }
  route: null, // 已停用自动寻路，始终为 null（保留字段给旧调试接口）
  routeTargetId: null, // 当前选中的已知目标（编号），只用于界面高亮
  routeAt: 0,
  prompt: null, // 屏幕下方的提示 { type: "beacon" | "photo", site }
  ceremony: null, // 进行中的点亮仪式
  boundaryHintAt: -1e9, // 上一次提示「到边界了」的时刻
  signals: [], // 当前雷达探测到的未识别信号（不存档）：{ id, dx, dz, dist, strength, kind }
  revealBytes: new Uint8Array(1), // 显影位图（32 m 一格），revealLoad 后有效
  trailX: 0,
  trailZ: 0,
  trailStamped: false,
  lastSignalScanAt: 0,
};

// ---- 显影位图（32 m 一格，按 WORLD_BOUNDS 切） ----

const REVEAL_CELL = 32;
const REVEAL_COLS = Math.ceil((WORLD_BOUNDS.x1 - WORLD_BOUNDS.x0) / REVEAL_CELL);
const REVEAL_ROWS = Math.ceil((WORLD_BOUNDS.z1 - WORLD_BOUNDS.z0) / REVEAL_CELL);
const REVEAL_BYTES = Math.ceil((REVEAL_COLS * REVEAL_ROWS) / 8);

function revealDecode(text) {
  const bytes = new Uint8Array(REVEAL_BYTES);
  if (!text) return bytes;
  try {
    const raw = atob(text);
    // 版本升级（位图从 64×80 变为 128×160）后旧数据长度不符：丢弃，从出发点周围重新显影。
    if (raw.length !== REVEAL_BYTES) return bytes;
    for (let i = 0; i < REVEAL_BYTES; i++) bytes[i] = raw.charCodeAt(i);
  } catch {}
  return bytes;
}
function revealEncode(bytes) {
  let raw = "";
  for (let i = 0; i < bytes.length; i++) raw += String.fromCharCode(bytes[i]);
  return btoa(raw);
}
function revealBit(x, z) {
  const col = Math.floor((x - WORLD_BOUNDS.x0) / REVEAL_CELL);
  const row = Math.floor((z - WORLD_BOUNDS.z0) / REVEAL_CELL);
  if (col < 0 || row < 0 || col >= REVEAL_COLS || row >= REVEAL_ROWS) return -1;
  return row * REVEAL_COLS + col;
}
function isRevealedAt(x, z) {
  const bit = revealBit(x, z);
  if (bit < 0) return false;
  return (exploration.revealBytes[bit >> 3] & (1 << (bit & 7))) !== 0;
}
function revealStamp(x, z, radius) {
  const bytes = exploration.revealBytes;
  const c0 = Math.max(0, Math.floor((x - radius - WORLD_BOUNDS.x0) / REVEAL_CELL));
  const c1 = Math.min(REVEAL_COLS - 1, Math.floor((x + radius - WORLD_BOUNDS.x0) / REVEAL_CELL));
  const r0 = Math.max(0, Math.floor((z - radius - WORLD_BOUNDS.z0) / REVEAL_CELL));
  const r1 = Math.min(REVEAL_ROWS - 1, Math.floor((z + radius - WORLD_BOUNDS.z0) / REVEAL_CELL));
  let changed = false;
  for (let row = r0; row <= r1; row++) {
    const wz = WORLD_BOUNDS.z0 + (row + 0.5) * REVEAL_CELL;
    for (let col = c0; col <= c1; col++) {
      const wx = WORLD_BOUNDS.x0 + (col + 0.5) * REVEAL_CELL;
      if (Math.hypot(wx - x, wz - z) > radius + REVEAL_CELL * 0.5) continue;
      const bit = row * REVEAL_COLS + col;
      const mask = 1 << (bit & 7);
      if (!(bytes[bit >> 3] & mask)) {
        bytes[bit >> 3] |= mask;
        changed = true;
      }
    }
  }
  return changed;
}
function saveRevealed() {
  const progress = saveSystem.progress;
  if (!progress) return;
  progress.discoveries = progress.discoveries || { known: { checkins: [], beacons: [] }, revealed: "" };
  progress.discoveries.revealed = revealEncode(exploration.revealBytes);
}
function revealLoad() {
  const progress = saveSystem.progress;
  if (!progress) return;
  const stored = progress.discoveries?.revealed || "";
  exploration.revealBytes = revealDecode(stored);
  if (!stored) {
    revealStamp(START_ZONE.x, START_ZONE.z, START_ZONE.radius);
    saveRevealed();
  }
  exploration.trailStamped = false;
}
function revealTrail() {
  if (!saveSystem.progress || !vehicle) return;
  if (
    exploration.trailStamped &&
    Math.hypot(vehicle.x - exploration.trailX, vehicle.z - exploration.trailZ) < 2
  )
    return;
  exploration.trailStamped = true;
  exploration.trailX = vehicle.x;
  exploration.trailZ = vehicle.z;
  if (revealStamp(vehicle.x, vehicle.z, 100)) saveRevealed();
}

// ---- 已知点位与雷达信号 ----

function siteIsDone(site) {
  const progress = saveSystem.progress;
  if (!progress) return false;
  return site.kind === "beacon" ? progress.beacons.includes(site.id) : progress.checkIns.includes(site.id);
}
function siteIsKnown(site) {
  const progress = saveSystem.progress;
  if (!progress) return false;
  if (siteIsDone(site)) return true;
  const known = progress.discoveries?.known;
  if (!known) return false;
  return site.kind === "beacon" ? known.beacons.includes(site.id) : known.checkins.includes(site.id);
}
function markSiteKnown(site, announce = true) {
  const progress = saveSystem.progress;
  if (!progress || siteIsKnown(site)) return false;
  progress.discoveries = progress.discoveries || { known: { checkins: [], beacons: [] }, revealed: "" };
  const list = site.kind === "beacon" ? progress.discoveries.known.beacons : progress.discoveries.known.checkins;
  if (!list.includes(site.id)) list.push(site.id);
  if (announce) showToast(`已识别信号 · ${site.cn}`, 3200);
  markProgressChanged();
  if (typeof updateObjective === "function") updateObjective();
  return true;
}
function scanSignals(now) {
  if (now - exploration.lastSignalScanAt < 200) return;
  exploration.lastSignalScanAt = now;
  if (!saveSystem.progress || !vehicle) return;
  const signals = [];
  for (const site of getMapSites()) {
    if (siteIsDone(site) || siteIsKnown(site)) continue;
    const dx = site.x - vehicle.x;
    const dz = site.z - vehicle.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= site.identifyRadius) {
      markSiteKnown(site, true);
      continue;
    }
    if (dist <= site.detectRadius) {
      signals.push({ id: site.id, dx, dz, dist, strength: Math.max(0.08, 1 - dist / site.detectRadius), kind: site.kind });
    }
  }
  exploration.signals = signals;
}

// ---- 极光信标 ----

const BEACON_HEIGHT = 30; // 塔高
const BEACON_COLUMN_HEIGHT = 240; // 光柱高度
const BEACON_LAMP_OFF = new MeshStandardMaterial({
  name: "beacon-lamp-off",
  color: 0x23282c,
  roughness: 0.3,
  metalness: 0.2,
});
const BEACON_LAMP_ON = new MeshStandardMaterial({
  name: "beacon-lamp-on",
  color: 0xfff1d6,
  emissive: 0xffc27a,
  emissiveIntensity: 4,
  roughness: 0.3,
});
// 塔脚、小屋、油桶、锚墩、旗杆的碰撞体（信标的局部坐标）
const BEACON_COLLIDERS = [
  { x: 3.2, z: 3.2, r: 0.5 },
  { x: 3.2, z: -3.2, r: 0.5 },
  { x: -3.2, z: -3.2, r: 0.5 },
  { x: -3.2, z: 3.2, r: 0.5 },
  { x: 7.5, z: 1.5, r: 2.4 },
  { x: 6.5, z: -2.6, r: 1.0 },
  { x: Math.cos(1.25) * 17, z: Math.sin(1.25) * 17, r: 0.6 },
  { x: Math.cos(2.9) * 17, z: Math.sin(2.9) * 17, r: 0.6 },
  { x: Math.cos(4.6) * 17, z: Math.sin(4.6) * 17, r: 0.6 },
  { x: -6.5, z: -5, r: 0.25 },
];

// 光柱的贴图：从下到上由实到虚。
function makeBeaconColumnTexture() {
  const { canvas, ctx } = makeCanvas(16, 256);
  const gradient = ctx.createLinearGradient(0, 256, 0, 0);
  (gradient.addColorStop(0, "rgba(255,255,255,1)"),
    gradient.addColorStop(0.25, "rgba(255,255,255,.72)"),
    gradient.addColorStop(0.6, "rgba(255,255,255,.26)"),
    gradient.addColorStop(1, "rgba(255,255,255,0)"),
    (ctx.fillStyle = gradient),
    ctx.fillRect(0, 0, 16, 256));
  return canvasTexture(canvas, { srgb: !1 });
}
const BEACON_COLUMN_TEXTURE = exploreEnabled ? makeBeaconColumnTexture() : null;
// 光柱分两层：里层是淡色的柱身，外层是加色的光晕。都不受雾影响，远处也看得见。
// 着色器做一件事：正对镜头的面实、侧过去的面虚。不然圆柱看上去是一条边缘很硬的带子，不像一团光。
const BEACON_COLUMN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-viewPosition.xyz);
    gl_Position = projectionMatrix * viewPosition;
  }
`;
const BEACON_COLUMN_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    float facing = abs(dot(normalize(vNormalView), normalize(vViewDir)));
    float alpha = texture2D(uMap, vUv).a * pow(facing, 1.8) * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
function makeBeaconColumnMaterial(name, color, opacity, additive) {
  return new ShaderMaterial({
    name,
    uniforms: {
      uMap: { value: BEACON_COLUMN_TEXTURE },
      uColor: { value: new Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: BEACON_COLUMN_VERTEX,
    fragmentShader: BEACON_COLUMN_FRAGMENT,
    transparent: !0,
    depthWrite: !1,
    side: DoubleSide,
    blending: additive ? AdditiveBlending : NormalBlending,
    fog: !1,
  });
}
const BEACON_COLUMN_CORE = exploreEnabled ? makeBeaconColumnMaterial("beacon-column-core", 0xdcfff2, 0.55, !1) : null;
const BEACON_COLUMN_GLOW = exploreEnabled ? makeBeaconColumnMaterial("beacon-column-glow", 0x74ffc4, 0.42, !0) : null;

// 极光信标：一座 30 米高的四脚桁架塔，顶上是灯阵和桅杆，三根拉索，塔下有设备小屋和油桶。
// 没点亮时塔是暗的，只有桅杆顶上一盏红灯慢慢闪；点亮后灯阵亮起，升起一道光柱。
function buildAuroraBeacon(ctx, site, group) {
  const { M } = ctx;
  const frame = new MeshBuilder();
  const lamps = new MeshBuilder();
  const levels = 8;
  const baseHalf = 3.2;
  const topHalf = 1.1;
  const levelHeight = BEACON_HEIGHT / levels;
  const corners = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ];
  for (let level = 0; level < levels; level++) {
    const y0 = levelHeight * level;
    const y1 = levelHeight * (level + 1);
    const s0 = baseHalf + ((topHalf - baseHalf) * level) / levels;
    const s1 = baseHalf + ((topHalf - baseHalf) * (level + 1)) / levels;
    corners.forEach(([cx, cz], i) => {
      const [nx, nz] = corners[(i + 1) % 4];
      // 腿、横撑、两面交叉的斜撑
      frame.tube([cx * s0, y0, cz * s0], [cx * s1, y1, cz * s1], 0.13, M.metalGalv, 6);
      frame.tube([cx * s1, y1, cz * s1], [nx * s1, y1, nz * s1], 0.07, M.metalWhite, 5);
      frame.tube([cx * s0, y0, cz * s0], [nx * s1, y1, nz * s1], 0.045, M.metalGalv, 4);
      frame.tube([nx * s0, y0, nz * s0], [cx * s1, y1, cz * s1], 0.045, M.metalGalv, 4);
    });
  }
  // 四个脚座和脚边的雪
  for (const [cx, cz] of corners) {
    frame.box(1.2, 0.5, 1.2, M.rock, cx * baseHalf, 0.25, cz * baseHalf, { r: 0.04 });
    addSnowDrift(frame, M, cx * baseHalf + 0.6, cz * baseHalf + 0.3, 1.3, 1.3, 0.3, 1, 0, M.snowBlue);
  }
  // 顶上的平台、围栏、桅杆
  const top = BEACON_HEIGHT;
  (frame.cyl(2.1, 1.5, 0.3, M.metalGalv, 0, top + 0.15, 0, { seg: 16 }),
    frame.cyl(2.2, 2.25, 0.08, M.metalWhite, 0, top + 0.34, 0, { seg: 16 }));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const b = ((i + 1) / 10) * TAU;
    const x = Math.cos(a) * 1.95;
    const z = Math.sin(a) * 1.95;
    frame.tube([x, top + 0.38, z], [x, top + 1.25, z], 0.025, M.metalWhite, 4);
    frame.tube([x, top + 1.25, z], [Math.cos(b) * 1.95, top + 1.25, Math.sin(b) * 1.95], 0.025, M.metalWhite, 4);
  }
  frame.cyl(0.07, 0.11, 5.4, M.metalWhite, 0, top + 3.0, 0, { seg: 8 });
  // 灯阵：平台上一圈 8 盏，桅杆顶上 1 盏
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    lamps.sphere(0.17, BEACON_LAMP_OFF, Math.cos(a) * 1.45, top + 0.62, Math.sin(a) * 1.45, { wSeg: 8, hSeg: 6 });
    frame.cyl(0.05, 0.07, 0.22, M.metalGalv, Math.cos(a) * 1.45, top + 0.47, Math.sin(a) * 1.45, { seg: 6 });
  }
  lamps.sphere(0.24, BEACON_LAMP_OFF, 0, top + 5.85, 0, { wSeg: 10, hSeg: 8 });
  // 三根拉索和锚墩（避开小屋那一侧）
  for (const a of [1.25, 2.9, 4.6]) {
    const ax = Math.cos(a) * 17;
    const az = Math.sin(a) * 17;
    (frame.tube([0, 21, 0], [ax, 0.5, az], 0.02, M.black, 3),
      frame.box(0.9, 0.6, 0.9, M.rock, ax, 0.3, az, { r: 0.03 }));
  }
  // 设备小屋：门朝塔，窗子亮着
  (frame.box(3.4, 2.5, 2.7, M.hut, 7.5, 1.25, 1.5, { r: 0.08 }),
    frame.box(3.7, 0.16, 3.0, M.hutRoof, 7.5, 2.6, 1.5, { r: 0.04 }),
    frame.box(0.08, 1.8, 0.9, M.black, 5.78, 0.9, 1.5),
    frame.box(0.06, 0.6, 0.8, M.lampWarm, 5.78, 1.6, 2.35),
    addSnowDrift(frame, M, 7.5, 1.5, 2.2, 1.25, 0.18, 0.95, 2.66, M.snowBlue));
  // 油桶、板条箱、旗杆
  for (const [x, z, mat] of [
    [6.2, -2.2, M.metalRed],
    [6.9, -2.5, M.shipSteel],
    [6.5, -3.1, M.metalRed],
  ]) {
    (frame.cyl(0.3, 0.3, 0.9, mat, x, 0.45, z, { seg: 12 }),
      frame.cyl(0.31, 0.31, 0.05, M.black, x, 0.62, z, { seg: 12 }));
  }
  frame.box(1.1, 0.7, 0.8, M.canvas, 5.4, 0.35, 3.9, { r: 0.04, rot: [0, 0.4, 0] });
  addFlagpole(frame, M, -6.5, -5, 5.2, 0, "long", M.shipOrange, M.metalWhite, 0.4);

  frame.finalize(group, { name: "beacon-frame", castShadow: !0, receiveShadow: !0 });
  const lampMesh = lamps.finalize(group, { name: "beacon-lamps", castShadow: !1, receiveShadow: !1 });
  ctx.addPennant(group, -6.5, 5.26, -5, 1.6, 0.5, 0.3, M.shipOrange);

  // 光柱：一个可缩放的组，从平台上方长出来
  const columnGroup = new Group();
  ((columnGroup.name = "beacon-column"), (columnGroup.position.y = top + 0.4));
  const core = new Mesh(new CylinderGeometry(0.9, 2.4, BEACON_COLUMN_HEIGHT, 20, 1, !0), BEACON_COLUMN_CORE);
  const glow = new Mesh(new CylinderGeometry(2.2, 5.5, BEACON_COLUMN_HEIGHT, 20, 1, !0), BEACON_COLUMN_GLOW);
  for (const mesh of [core, glow])
    ((mesh.position.y = BEACON_COLUMN_HEIGHT / 2), (mesh.renderOrder = 6), columnGroup.add(mesh));
  ((columnGroup.scale.y = 0.001), (columnGroup.visible = !1), group.add(columnGroup));
  // 亮起后的两团光晕：灯阵和桅杆顶
  const haloLow = glowSprite(ctx.glowTex, 0xcfffe9, 18, 0);
  const haloTop = glowSprite(ctx.glowTex, 0xcfffe9, 9, 0);
  (haloLow.position.set(0, top + 0.6, 0), haloTop.position.set(0, top + 5.9, 0), group.add(haloLow, haloTop));
  // 没点亮时桅杆顶上的红灯
  const redLamp = glowSprite(ctx.glowTex, 0xff4a32, 2.4, 0.8);
  (redLamp.position.set(0, top + 5.85, 0), group.add(redLamp));
  const light = new PointLight(0xffc890, 0, 90, 2);
  (light.position.set(0, top + 2, 0), group.add(light));

  const state = {
    site,
    ground: group.position.y,
    lit: !1,
    level: 0, // 光柱升起的进度 0 到 1
    target: 0,
    setLit(lit, animate = !0) {
      if (state.lit === lit) return;
      ((state.lit = lit), (state.target = lit ? 1 : 0));
      if (!animate) state.level = state.target;
      lampMesh.material = lit ? BEACON_LAMP_ON : BEACON_LAMP_OFF;
      redLamp.visible = !lit;
      columnGroup.visible = lit;
    },
    top: new Vector3(site.x, group.position.y + top + 5.9, site.z),
    visuals: { columnGroup, haloLow, haloTop, redLamp, light },
  };
  exploration.beacons.set(site.id, state);
  return state;
}

// 光柱、光晕、红灯的逐帧变化。level 朝 target 平滑地走。
function updateBeaconVisuals(state, dt, time) {
  const { columnGroup, haloLow, haloTop, redLamp, light } = state.visuals;
  state.level += (state.target - state.level) * (1 - Math.exp(-dt * 1.5));
  if (Math.abs(state.target - state.level) < 0.002) state.level = state.target;
  const level = smootherstep(state.level);
  ((columnGroup.scale.y = Math.max(0.001, level)), (columnGroup.visible = state.level > 0.001));
  ((haloLow.material.opacity = 0.7 * level), (haloTop.material.opacity = 0.8 * level));
  light.intensity = 90 * level * (isNight ? 1.9 : 1);
  if (!state.lit) redLamp.material.opacity = 0.12 + 0.88 * Math.pow(Math.sin(time * 2.1) * 0.5 + 0.5, 10);
}

// ---- 镜湖 ----

// 镜湖：一大片冻住的湖面，岸边有石堆、雪堆、几块搁浅的大冰块，和一架对着湖面的相机——取景位。
function buildMirrorLake(ctx, site, group) {
  const { M, terrain } = ctx;
  addIcePool(group, terrain, site, ctx, { radius: 42, texScale: 4.2, seed: 11, groupY: group.position.y });
  const b = new MeshBuilder();
  const rng = makeRng(515);
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * TAU + rng() * 0.35;
    const dist = 43 + rng() * 8;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (rng() > 0.4) addRockCluster(b, M, x, z, 0.9 + rng() * 0.9, rng() * 0.3);
    addSnowDrift(b, M, x + 1.4, z + 0.7, 1.8 + rng() * 1.8, 1.4, 0.24 + rng() * 0.1, 0.9, 0, M.snowBlue);
  }
  for (let i = 0; i < 6; i++) {
    const angle = 0.8 + i * 0.9 + rng() * 0.4;
    const dist = 45 + rng() * 9;
    const h = 0.9 + rng() * 1.6;
    addRock(
      b,
      rng() > 0.5 ? M.iceChunk : M.iceLight,
      Math.cos(angle) * dist,
      Math.sin(angle) * dist,
      h * (0.8 + rng() * 0.6),
      h * (0.5 + rng() * 0.5),
      h * (0.8 + rng() * 0.6),
      (rng() - 0.5) * 0.6,
      rng() * TAU,
      (rng() - 0.5) * 0.6,
      rng() * 0.2
    );
  }
  // 取景位：三脚架上的相机（镜头朝湖），旁边一堆垒起来的石头和一面小旗
  const vx = -47;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    b.tube([vx, 1.5, 0], [vx + Math.cos(a) * 0.6, 0.05, Math.sin(a) * 0.6], 0.028, M.black, 6);
  }
  (b.box(0.42, 0.3, 0.34, M.black, vx, 1.62, 0, { r: 0.04 }),
    b.cyl(0.1, 0.1, 0.2, M.pipe, vx + 0.3, 1.62, 0, { rot: [0, 0, Math.PI / 2], seg: 14 }),
    b.cyl(0.075, 0.075, 0.21, M.iceLight, vx + 0.3, 1.62, 0, { rot: [0, 0, Math.PI / 2], seg: 14 }),
    b.box(0.5, 0.34, 0.36, M.hut, vx - 1.2, 0.18, 0.5, { r: 0.04 }));
  addRock(b, M.rock, vx - 1.6, 1.8, 0.55, 0.42, 0.5, 0.1, 0.4, 0.1, 0);
  addRock(b, M.rock, vx - 1.6, 1.8, 0.4, 0.34, 0.38, 0.2, 1.3, 0.1, 0.34);
  addRock(b, M.rock, vx - 1.6, 1.8, 0.27, 0.24, 0.26, 0.1, 2.4, 0.2, 0.62);
  addFlagpole(b, M, vx + 1.4, -2.4, 4.4, 0, "small", M.shipOrange, M.metalWhite, 0.9);
  b.finalize(group, { name: "mirror-lake", castShadow: !0, receiveShadow: !0 });
  ctx.addPennant(group, vx + 1.4, 4.32, -2.4, 1.1, 0.36, 1.0, M.shipOrange);
  return {
    colliders: [
      { x: vx, z: 0, r: 0.8 },
      { x: vx - 1.6, z: 1.8, r: 0.9 },
    ],
  };
}

// ---- 搁浅车队 ----

// 一辆搁浅的卡车，车头朝 +x，长 5.8 米、宽 2.3 米。轮子半埋在雪里，车顶积着雪。
function buildTruck(builder, M, truck) {
  const { x, z, yaw, roll, pitch, cargo, cab, sink } = truck;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  // 车子自己的局部坐标 → 这处景物的坐标（和原版 offsetByYaw 同一个转法）
  const at = (px, py, pz) => [x + cos * px + sin * pz, py - sink, z - sin * px + cos * pz];
  const rot = [roll, yaw, pitch];
  // 大梁、保险杠
  builder.box(5.6, 0.34, 1.5, M.shipSteel, ...at(0, 0.78, 0), { rot });
  builder.box(0.2, 0.35, 2.3, M.metalGalv, ...at(2.9, 0.7, 0), { rot });
  // 驾驶室（车头在 +x）、车窗
  builder.box(1.75, 1.55, 2.25, cab, ...at(1.95, 1.62, 0), { r: 0.14, rot });
  builder.box(1.3, 0.6, 2.29, M.black, ...at(1.98, 2.0, 0), { r: 0.06, rot });
  // 货厢
  builder.box(3.3, 1.95, 2.3, cargo, ...at(-1.0, 1.9, 0), { r: 0.08, rot });
  // 车顶的雪
  const roof = at(-1.0, 2.9, 0);
  addSnowDrift(builder, M, roof[0], roof[2], 1.7, 1.25, 0.2, 0.75, roof[1] - 0.06, M.snowBlue);
  const cabRoof = at(1.95, 2.4, 0);
  addSnowDrift(builder, M, cabRoof[0], cabRoof[2], 0.95, 1.0, 0.18, 0.9, cabRoof[1] - 0.04, M.snowBlue);
  // 六个轮子：轮轴沿着车子的横向。MeshBuilder 的旋转是固定顺序的欧拉角，这里直接给四元数。
  const wheelQuat = new Quaternion()
    .setFromAxisAngle(UP, yaw)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2));
  const lampQuat = new Quaternion()
    .setFromAxisAngle(UP, yaw)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2));
  for (const px of [1.75, -0.55, -1.95]) {
    for (const pz of [-1.05, 1.05]) {
      builder.cyl(0.52, 0.52, 0.4, M.black, ...at(px, 0.5, pz), { quat: wheelQuat, seg: 14 });
      builder.cyl(0.2, 0.2, 0.42, M.metalGalv, ...at(px, 0.5, pz), { quat: wheelQuat, seg: 10 });
    }
  }
  // 车灯、排气管、后视镜
  for (const pz of [-0.75, 0.75])
    builder.cyl(0.13, 0.13, 0.06, M.lampAmber, ...at(2.84, 1.25, pz), { quat: lampQuat, seg: 10 });
  (builder.cyl(0.05, 0.05, 1.6, M.black, ...at(0.95, 2.6, 1.0), { seg: 6 }),
    builder.box(0.1, 0.3, 0.2, M.black, ...at(2.6, 2.15, 1.3), { rot }),
    builder.box(0.1, 0.3, 0.2, M.black, ...at(2.6, 2.15, -1.3), { rot }));
  // 背风一侧堆起来的雪
  for (const [px, pz, r] of [
    [0.4, 1.7, 2.6],
    [-1.8, -1.7, 2.2],
  ]) {
    const drift = at(px, 0, pz);
    addSnowDrift(builder, M, drift[0], drift[2], r, 1.3, 0.3, 0.8, 0, M.snowBlue);
  }
}

// 搁浅车队：三辆卡车在雪里排成一列，头一辆歪着，车旁边散着板条箱和油桶。
function buildStrandedConvoy(ctx, site, group) {
  const { M } = ctx;
  const b = new MeshBuilder();
  const rng = makeRng(616);
  const trucks = [
    { x: -12, z: 1.5, yaw: 0.1, roll: 0.05, pitch: 0.02, cargo: M.container, cab: M.hullRed, sink: 0.16 },
    { x: 0, z: -0.5, yaw: -0.06, roll: -0.03, pitch: 0, cargo: M.canvas, cab: M.shipOrange, sink: 0.12 },
    { x: 12.5, z: 2.2, yaw: 0.26, roll: 0.1, pitch: 0.05, cargo: M.containerRed, cab: M.shipCream, sink: 0.2 },
  ];
  for (const truck of trucks) buildTruck(b, M, truck);
  // 车队旁边的东西：板条箱、油桶、倒下的木箱
  const crates = [
    [-6.2, 4.6, 1.2, 0.7, 0.8, 0.5],
    [-5.2, 5.4, 0.9, 0.6, 0.7, 1.4],
    [6.4, -4.2, 1.1, 0.65, 0.8, 0.2],
    [17.5, 5.2, 1.0, 0.6, 0.75, 2.1],
  ];
  for (const [x, z, w, h, d, yaw] of crates)
    b.box(w, h, d, M.canvas, x, h / 2 - 0.05, z, { r: 0.045, rot: [0, yaw, 0] });
  for (const [x, z, mat] of [
    [-8.6, -4.4, M.metalRed],
    [-8.0, -5.0, M.shipSteel],
    [7.4, 4.9, M.metalRed],
    [8.0, 4.3, M.container],
  ]) {
    (b.cyl(0.3, 0.3, 0.9, mat, x, 0.45, z, { seg: 12 }), b.cyl(0.31, 0.31, 0.05, M.black, x, 0.62, z, { seg: 12 }));
  }
  // 一根倒下的电线杆和散落的石头
  b.tube([19, 0.22, -3.5], [27.5, 0.22, -5.2], 0.11, M.wood, 7);
  for (let i = 0; i < 9; i++) {
    const angle = rng() * TAU;
    const dist = 20 + rng() * 16;
    addRockCluster(b, M, Math.cos(angle) * dist, Math.sin(angle) * dist, 0.7 + rng() * 0.8, rng() * 0.3);
  }
  for (let i = 0; i < 10; i++) {
    const angle = rng() * TAU;
    const dist = 8 + rng() * 22;
    addSnowDrift(
      b,
      M,
      Math.cos(angle) * dist,
      Math.sin(angle) * dist,
      1.6 + rng() * 2.2,
      1.4,
      0.22 + rng() * 0.1,
      0.9,
      0,
      M.snowBlue
    );
  }
  addFlagpole(b, M, -17.5, -5.5, 5, 0, "long", M.shipOrange, M.metalWhite, 0.2);
  b.finalize(group, { name: "stranded-convoy", castShadow: !0, receiveShadow: !0 });
  ctx.addPennant(group, -17.5, 5.06, -5.5, 1.6, 0.5, 0.4, M.shipOrange);
  const colliders = [];
  for (const truck of trucks) {
    for (const offset of [1.6, -1.6]) {
      const world = offsetByYaw({ x: truck.x, z: truck.z, yaw: truck.yaw }, offset, 0);
      colliders.push({ x: world.x, z: world.z, r: 1.9 });
    }
  }
  colliders.push(
    { x: -5.7, z: 5.0, r: 1.5 },
    { x: 17.5, z: 5.2, r: 1.2 },
    { x: -8.3, z: -4.7, r: 1.0 },
    { x: 7.7, z: 4.6, r: 1.0 }
  );
  return { colliders };
}

// ---- 电线杆 ----

// 沿老路立电线杆，杆与杆之间拉着下垂的电线。每根杆的高度、倾斜都不一样，但同一个地方永远一样。
function buildRoadPoles(ctx, scene, terrain) {
  const { M } = ctx;
  const b = new MeshBuilder();
  const { poles, wires } = getRoadData();
  const tops = new Map();
  for (const pole of poles) {
    const ground = terrain.heightAt(pole.x, pole.z) - 0.05;
    const lean = mapHash(pole.x * 1.7, pole.z * 0.9) * 0.1;
    const leanDir = mapHash(pole.z, pole.x) * TAU;
    const top = [
      pole.x + Math.sin(lean) * Math.cos(leanDir) * pole.height,
      ground + Math.cos(lean) * pole.height,
      pole.z + Math.sin(lean) * Math.sin(leanDir) * pole.height,
    ];
    // 杆子、横担、两个绝缘子
    b.tube([pole.x, ground, pole.z], top, 0.11, M.wood, 7);
    const lateral = [Math.cos(pole.yaw), -Math.sin(pole.yaw)];
    const armY = top[1] - 0.35;
    b.box(1.8, 0.1, 0.1, M.wood, top[0], armY, top[2], { rot: [0, pole.yaw, 0] });
    const attach = [];
    for (const side of [-0.75, 0.75]) {
      const x = top[0] + lateral[0] * side;
      const z = top[2] + lateral[1] * side;
      (b.cyl(0.04, 0.05, 0.14, M.metalGalv, x, armY + 0.12, z, { seg: 6 }), attach.push([x, armY + 0.2, z]));
    }
    tops.set(`${pole.x},${pole.z}`, attach);
    addSnowDrift(b, M, pole.x + 0.3, pole.z + 0.2, 0.6, 1.2, 0.3, 1, ground - 0.02, M.snowBlue);
  }
  // 电线：每档分 5 段，按抛物线下垂
  for (const wire of wires) {
    const from = tops.get(`${wire.ax},${wire.az}`);
    const to = tops.get(`${wire.bx},${wire.bz}`);
    if (!from || !to) continue;
    const span = Math.hypot(wire.bx - wire.ax, wire.bz - wire.az);
    const sag = span * 0.045;
    for (let side = 0; side < 2; side++) {
      let previous = from[side];
      for (let k = 1; k <= 5; k++) {
        const t = k / 5;
        const point = [
          from[side][0] + (to[side][0] - from[side][0]) * t,
          from[side][1] + (to[side][1] - from[side][1]) * t - sag * 4 * t * (1 - t),
          from[side][2] + (to[side][2] - from[side][2]) * t,
        ];
        (b.tube(previous, point, 0.016, M.black, 3), (previous = point));
      }
    }
  }
  const group = new Group();
  ((group.name = "road-poles"), scene.add(group));
  b.finalize(group, { name: "road-poles-mesh", castShadow: !0, receiveShadow: !0 });
  return group;
}

// ---- 障碍 ----

// 冰脊和石堆。每块冰、每块石头一页数据（213），这里只管画出来，再加一点雪。
function buildObstacles(ctx, scene, terrain) {
  const { M } = ctx;
  const ice = new MeshBuilder();
  const stone = new MeshBuilder();
  const snow = new MeshBuilder();
  const iceMaterials = [M.iceChunk, M.ice, M.iceLight];
  const rocks = getObstacleRocks();
  rocks.forEach((rock, index) => {
    const ground = terrain.heightAt(rock.x, rock.z);
    const material =
      rock.kind === "ice"
        ? iceMaterials[Math.floor(mapHash(rock.x, rock.z) * iceMaterials.length) % iceMaterials.length]
        : M.rock;
    addRock(
      rock.kind === "ice" ? ice : stone,
      material,
      rock.x,
      rock.z,
      rock.sx,
      rock.sy,
      rock.sz,
      rock.rx,
      rock.ry,
      rock.rz,
      ground - 0.1
    );
    if (index % 7 === 0)
      addSnowDrift(snow, M, rock.x + 0.8, rock.z + 0.4, rock.sx * 1.6 + 0.6, 1.4, 0.28, 1, ground - 0.03, M.snowBlue);
  });
  const group = new Group();
  ((group.name = "obstacles"), scene.add(group));
  (ice.finalize(group, { name: "pressure-ridges", castShadow: !0, receiveShadow: !0 }),
    stone.finalize(group, { name: "boulders", castShadow: !0, receiveShadow: !0 }),
    snow.finalize(group, { name: "obstacle-snow", castShadow: !0, receiveShadow: !0 }));
  return group;
}

// ---- 组装 ----

// 原版建完世界之后调用：把新东西加进去。碰撞体追加到 world.colliders，车和寻路都用同一个数组。
function addExplorationWorld(scene, terrain, result) {
  const ctx = result.ctx;
  const builders = { lake: buildMirrorLake, convoy: buildStrandedConvoy };
  for (const site of getMapSites()) {
    const group = new Group();
    ((group.name = `site-${site.id}`),
      group.position.set(site.x, terrain.heightAt(site.x, site.z), site.z),
      (group.rotation.y = site.yaw));
    scene.add(group);
    if (site.kind === "beacon") {
      const state = buildAuroraBeacon(ctx, site, group);
      ctx.updaters.push((dt, time) => updateBeaconVisuals(state, dt, time));
      for (const collider of BEACON_COLLIDERS)
        result.colliders.push({ ...offsetByYaw(site, collider.x, collider.z), r: collider.r, site: site.id });
      continue;
    }
    // 原版六处地标的景物原版已经建好了，这里只管新加的
    const build = builders[site.id];
    if (!build) continue;
    const built = build(ctx, site, group) || {};
    for (const collider of built.colliders || [])
      result.colliders.push({ ...offsetByYaw(site, collider.x, collider.z), r: collider.r, site: site.id });
  }
  buildRoadPoles(ctx, scene, terrain);
  buildObstacles(ctx, scene, terrain);
  // 区域边界：出了冰原冻河就是别的区域，阶段 4 才开放
  for (const gate of getRegionGates()) result.colliders.push(gate);
}

// ---- 屏幕下方的提示 ----

let explorePromptEl = null;
function installExploreHud() {
  if (explorePromptEl || !dom.hud) return;
  injectStyle(`
#explore-prompt {
  position: absolute;
  left: 50%;
  bottom: clamp(132px, 16vh, 164px);
  transform: translate(-50%, 8px);
  padding: 10px 18px 10px 14px;
  border-radius: 999px;
  border: 1px solid rgba(255, 179, 122, 0.5);
  background: rgba(6, 13, 19, 0.74);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  font-size: 11px;
  letter-spacing: 0.12em;
  color: rgba(255, 250, 242, 0.92);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.3s ease, transform 0.4s var(--ease-out), visibility 0s linear 0.3s;
  z-index: 12;
  white-space: nowrap;
}
#explore-prompt.show {
  opacity: 1;
  visibility: visible;
  transform: translate(-50%, 0);
  transition: opacity 0.3s ease, transform 0.4s var(--ease-out), visibility 0s;
}
#explore-prompt kbd {
  height: 22px;
  min-width: 22px;
  margin-right: 9px;
  border-color: rgba(255, 179, 122, 0.65);
  color: #ffb37a;
  font-size: 10px;
}
`);
  explorePromptEl = document.createElement("div");
  ((explorePromptEl.id = "explore-prompt"),
    (explorePromptEl.className = "explore-prompt"),
    dom.hud.appendChild(explorePromptEl));
}

function setExplorePrompt(prompt) {
  if (!explorePromptEl) return;
  const current = exploration.prompt;
  if (prompt?.type === current?.type && prompt?.site === current?.site) return;
  exploration.prompt = prompt;
  if (!prompt) {
    explorePromptEl.classList.remove("show");
    return;
  }
  const key = prompt.type === "beacon" ? "E" : "P";
  const text = prompt.type === "beacon" ? "点亮极光信标" : "在取景位拍一张，完成打卡";
  explorePromptEl.innerHTML = `<kbd>${key}</kbd><span>${text}</span>`;
  explorePromptEl.classList.add("show");
}

// ---- 打卡 ----

// 新点位到访时的卡片：样式沿用原版的地标卡片，只是抬头换一个。
function showSiteCard(site, kicker) {
  if (!dom.discovery) return;
  ((dom.discIndex.textContent = kicker),
    (dom.discTitle.textContent = site.cn),
    (dom.discTitleEn.textContent = site.en),
    (dom.discDesc.textContent = site.desc),
    clearTimeout(discoveryTimer),
    clearTimeout(discoveryTimerUnused),
    dom.discovery.classList.add("show"),
    (discoveryTimer = setTimeout(() => dom.discovery.classList.remove("show"), 5600)));
}

// 在某个点位打卡（走 211 的规则，提示和保存由 212 负责）。
function doCheckIn(site, { card = !1, sound = !1 } = {}) {
  if (!exploreEnabled || !saveSystem.progress) return { events: [] };
  const progress = saveSystem.progress;
  const result = runProgress((p) => checkIn(p, site.id, { stockTires: p.parts.tires === "at" }));
  if (result.events.length) {
    const total = getMapSites().filter((s) => s.kind === "point").length;
    if (card)
      showSiteCard(
        site,
        `CHECK-IN ${String(progress.checkIns.length).padStart(2, "0")} / ${String(total).padStart(2, "0")} · 已收入冰原日志`
      );
    if (sound) audio?.discovery();
    // 日志接触印样：把刚打卡的画面缩成 320×180 的 JPEG 存进进度（最多 40 张，读档保留）
    try {
      const thumb = document.createElement("canvas");
      thumb.width = 320;
      thumb.height = 180;
      const tctx = thumb.getContext("2d");
      tctx.drawImage(canvas, 0, 0, 320, 180);
      progress.photos = progress.photos || [];
      progress.photos.push({
        id: site.id,
        cn: site.cn,
        at: Date.now(),
        x: Math.round(site.x),
        z: Math.round(site.z),
        image: thumb.toDataURL("image/jpeg", 0.55),
      });
      if (progress.photos.length > 40) progress.photos.splice(0, progress.photos.length - 40);
    } catch {}
    markRouteStale();
  }
  return result;
}

// 按进度把每座信标设成点亮或熄灭（读档、导入存档之后）。
function syncBeaconsWithProgress() {
  const progress = saveSystem.progress;
  for (const state of exploration.beacons.values())
    state.setLit(progress ? progress.beacons.includes(state.site.id) : !1, !1);
}

// ---- 点亮仪式 ----

const CEREMONY_SPANS = [1.1, 2.4, 1.3]; // 三段的秒数：飞向塔 → 环绕 → 回到车后

// 点亮信标：走规则、点亮画面、放一声钟、开始仪式镜头。
function lightBeaconNow(site) {
  const state = exploration.beacons.get(site.id);
  if (!state || state.lit || !saveSystem.progress) return !1;
  const result = runProgress((p) => lightBeacon(p, site.id, { night: isNight }));
  if (!result.events.length) return !1;
  (state.setLit(!0), audio?.finale());
  // 信标本身就是已知目标，并把周围 900 m 的明细显影出来。
  if (saveSystem.progress) {
    saveSystem.progress.discoveries = saveSystem.progress.discoveries || { known: { checkins: [], beacons: [] }, revealed: "" };
    if (!saveSystem.progress.discoveries.known.beacons.includes(site.id))
      saveSystem.progress.discoveries.known.beacons.push(site.id);
  }
  revealStamp(site.x, site.z, 900);
  saveRevealed();
  // 放进世界里的信标有几座（另两个区的信标阶段 4 才放）
  const total = exploration.beacons.size;
  showSiteCard(
    site,
    `AURORA BEACON ${String(saveSystem.progress.beacons.length).padStart(2, "0")} / ${String(total).padStart(2, "0")} · 已点亮`
  );
  markRouteStale();
  setExplorePrompt(null);
  if (cameraRig.reducedMotion) {
    // 尊重系统的「减少动态效果」：不环绕，直接展开地图
    if (typeof openMapOverlay === "function") openMapOverlay({ reveal: !0 });
    return !0;
  }
  const { x, z } = site;
  const ground = state.ground;
  const chase = cameraRig._desiredDrive(vehicle, 0.016);
  const bearing = Math.atan2(chase.pos.x - x, chase.pos.z - z);
  const k0 = { pos: camera.position.clone(), look: cameraRig.look.clone(), fov: cameraRig.fov };
  const k3 = { pos: chase.pos.clone(), look: chase.look.clone(), fov: chase.fov };
  // 环绕的两头用「方位角 + 半径 + 高度」记，中间才不会从塔里穿过去
  const orbit = (angle, radius, height) =>
    Math.max(ground + height, terrain.heightAt(x + Math.sin(angle) * radius, z + Math.cos(angle) * radius) + 2);
  const k1 = { angle: bearing - 1.7, radius: 64, height: orbit(bearing - 1.7, 64, 15), lookHeight: 17, fov: 50 };
  const k2 = { angle: bearing, radius: 48, height: orbit(bearing, 48, 33), lookHeight: 29, fov: 50 };
  exploration.ceremony = { state, t: 0, k0, k1, k2, k3, x, z, ground };
  vehicle.clearInput();
  return !0;
}

function orbitPose(ceremony, key) {
  return {
    pos: new Vector3(
      ceremony.x + Math.sin(key.angle) * key.radius,
      key.height,
      ceremony.z + Math.cos(key.angle) * key.radius
    ),
    look: new Vector3(ceremony.x, ceremony.ground + key.lookHeight, ceremony.z),
    fov: key.fov,
  };
}

function updateBeaconCeremony(dt) {
  const c = exploration.ceremony;
  c.t += dt;
  const total = CEREMONY_SPANS[0] + CEREMONY_SPANS[1] + CEREMONY_SPANS[2];
  if (c.t >= total) {
    endBeaconCeremony();
    return;
  }
  // 三段：飞向塔（k0 → k1）、环绕（k1 → k2）、回到车后（k2 → k3）
  const segment = c.t < CEREMONY_SPANS[0] ? 0 : c.t < CEREMONY_SPANS[0] + CEREMONY_SPANS[1] ? 1 : 2;
  const started = segment === 0 ? 0 : segment === 1 ? CEREMONY_SPANS[0] : CEREMONY_SPANS[0] + CEREMONY_SPANS[1];
  const t = smootherstep(clamp((c.t - started) / CEREMONY_SPANS[segment], 0, 1));
  const from = segment === 0 ? c.k0 : orbitPose(c, segment === 1 ? c.k1 : c.k2);
  const to = segment === 2 ? c.k3 : orbitPose(c, segment === 0 ? c.k1 : c.k2);
  let pos;
  if (segment === 1) {
    // 环绕这一段按角度插值，走的才是圆弧
    const angle = c.k1.angle + (c.k2.angle - c.k1.angle) * t;
    const radius = c.k1.radius + (c.k2.radius - c.k1.radius) * t;
    pos = new Vector3(
      c.x + Math.sin(angle) * radius,
      c.k1.height + (c.k2.height - c.k1.height) * t,
      c.z + Math.cos(angle) * radius
    );
  } else pos = from.pos.clone().lerp(to.pos, t);
  const look = from.look.clone().lerp(to.look, t);
  pos.y = Math.max(pos.y, terrain.heightAt(pos.x, pos.z) + 1.6);
  freeView = { pos: [pos.x, pos.y, pos.z], target: [look.x, look.y, look.z], fov: lerp(from.fov, to.fov, t) };
}

function endBeaconCeremony() {
  const c = exploration.ceremony;
  if (!c) return;
  ((exploration.ceremony = null), (freeView = null));
  // 让追尾镜头从仪式结束的地方接上，不跳
  cameraRig.pos.copy(c.k3.pos);
  (cameraRig.look.copy(c.k3.look), (cameraRig.fov = c.k3.fov));
  if (typeof openMapOverlay === "function") openMapOverlay({ reveal: !0 });
}

// ---- 导航路线（已停用自动指路） ----
// 按 2026-12-23 设计：游玩中不做自动 A* 路线和转向提示，探索自己找路。
// 214 的寻路保留给离线连通性巡检（npm run check:map）和以后可选的「已知道路」提示。

function markRouteStale() {
  // 不再自动重算路线
}
function setRouteTarget(siteId) {
  exploration.routeTargetId = siteId || null;
  exploration.route = null;
}
function updateRoute() {
  exploration.route = null;
}

// ---- 每帧 ----

let lastExploreFrameAt = 0;

// 到了区域边界附近提醒一句，25 秒内不重复。
function hintAtBoundary() {
  const now = performance.now();
  if (now - exploration.boundaryHintAt < 25e3) return;
  const margin = 90;
  const near =
    vehicle.x < WORLD_BOUNDS.x0 + margin ||
    vehicle.x > WORLD_BOUNDS.x1 - margin ||
    vehicle.z < WORLD_BOUNDS.z0 + margin ||
    vehicle.z > WORLD_BOUNDS.z1 - margin;
  if (!near) return;
  ((exploration.boundaryHintAt = now), showToast("前方是极地测绘图的边界 · 再往外还没有测绘", 4200));
}

function explorationTick(time) {
  if (!exploreEnabled || !saveSystem.progress) return;
  const dt = lastExploreFrameAt ? clamp((time - lastExploreFrameAt) / 1e3, 0, 0.1) : 0.016;
  lastExploreFrameAt = time;
  if (exploration.ceremony) {
    // 仪式期间车不动，镜头由仪式接管
    vehicle.clearInput();
    updateBeaconCeremony(dt);
    return;
  }
  // 216-map-ui.js 的地图界面（没加载时当作没打开）
  if (gameState !== "drive" || helpOpen || finaleOpen || (typeof mapOverlayOpen === "function" && mapOverlayOpen())) {
    setExplorePrompt(null);
    return;
  }
  const progress = saveSystem.progress;
  revealTrail();
  scanSignals(time);
  let prompt = null;
  // 没点亮的信标：走近了提示按 E（车停稳才亮）
  for (const state of exploration.beacons.values()) {
    if (state.lit || Math.hypot(vehicle.x - state.site.x, vehicle.z - state.site.z) >= state.site.interactRadius) continue;
    if (Math.abs(vehicle.forwardSpeed) < 2.5) prompt = { type: "beacon", site: state.site };
    break;
  }
  // 新加的点位（原版六处地标由原版的 discover 负责）
  if (!prompt) {
    for (const site of getMapSites()) {
      if (site.kind !== "point" || site.landmark || progress.checkIns.includes(site.id)) continue;
      if (Math.hypot(vehicle.x - site.x, vehicle.z - site.z) >= site.interactRadius) continue;
      if (site.pointType === "scenic") prompt = { type: "photo", site };
      else doCheckIn(site, { card: !0, sound: !0 });
      break;
    }
  }
  // 原版地标里的风景点：到了范围里就提示拍照
  if (!prompt) {
    for (const site of getMapSites()) {
      if (site.kind !== "point" || !site.landmark || site.pointType !== "scenic" || progress.checkIns.includes(site.id))
        continue;
      if (Math.hypot(vehicle.x - site.x, vehicle.z - site.z) < site.interactRadius) prompt = { type: "photo", site };
    }
  }
  setExplorePrompt(prompt);
  hintAtBoundary();
}

// ---- 挂接：重新赋值老函数 ----

const buildBaseWorld = buildWorld;
buildWorld = function (scene, terrain, textures, options) {
  const result = buildBaseWorld(scene, terrain, textures, options);
  if (exploreEnabled) addExplorationWorld(scene, terrain, result);
  return result;
};

const applyProgressBase = applyProgress;
applyProgress = function (progress) {
  const resume = applyProgressBase(progress);
  if (exploreEnabled) {
    syncBeaconsWithProgress();
    exploration.route = null;
    exploration.signals = [];
    revealLoad();
  }
  return resume;
};

const bootWithProgress = boot;
boot = async function () {
  await bootWithProgress();
  if (!exploreEnabled) return;
  // skipintro 加 explore 时没有存档后端，进度只放在内存里
  if (!saveSystem.progress) applyProgress(createProgress());
  installExploreHud();
  syncBeaconsWithProgress();
  revealLoad();
  exploration.nav = buildRegionNav(world.colliders);
};

const runFrameWithSave = mainLoop;
mainLoop = function (time) {
  explorationTick(time);
  runFrameWithSave(time);
};

const discoverWithSave = discover;
discover = function (landmark, announce = !0) {
  discoverWithSave(landmark, announce);
  if (!exploreEnabled || !saveSystem.progress) return;
  // 遗迹点和挑战点：进入范围就算打卡。卡片和提示音原版刚放过，这里不重复。
  const site = getMapSites().find((s) => s.landmark === landmark.id);
  if (site && site.pointType !== "scenic" && !saveSystem.progress.checkIns.includes(site.id)) doCheckIn(site);
};

const captureBasePhoto = capturePhoto;
capturePhoto = function () {
  captureBasePhoto();
  if (!exploreEnabled || !saveSystem.progress || gameState !== "drive") return;
  const progress = saveSystem.progress;
  progress.stats.photos++;
  markProgressChanged();
  // 人站在哪个风景点的范围里，而且镜头大致朝着它，这张照片就算打卡
  const forward = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  for (const site of getMapSites()) {
    if (site.kind !== "point" || site.pointType !== "scenic" || progress.checkIns.includes(site.id)) continue;
    const dx = site.x - vehicle.x;
    const dz = site.z - vehicle.z;
    const distance = Math.hypot(dx, dz);
    if (distance > site.interactRadius || (forward.x * dx + forward.z * dz) / distance < 0.1) continue;
    const result = doCheckIn(site);
    if (result?.events?.length) audio?.discovery?.();
    break;
  }
};

const onKeyDownBase = onKeyDown;
onKeyDown = function (event) {
  if (exploreEnabled && exploration.ceremony && !event.repeat) {
    // 仪式进行中：按任意键跳过
    (event.preventDefault(), endBeaconCeremony());
    return;
  }
  if (exploreEnabled && !event.repeat && event.code === "KeyE" && exploration.prompt?.type === "beacon") {
    (event.preventDefault(), lightBeaconNow(exploration.prompt.site));
    return;
  }
  onKeyDownBase(event);
};

// 调试接口：巡检脚本和截图脚本用。
const createSaveDebugApi = createDebugApi;
createDebugApi = function () {
  const api = createSaveDebugApi();
  if (!exploreEnabled) return api;
  return Object.assign(api, {
    map: {
      sites: getMapSites(),
      beacons: () =>
        [...exploration.beacons.values()].map((state) => ({
          id: state.site.id,
          lit: state.lit,
          top: state.top.toArray(),
        })),
      nav: () => exploration.nav,
      route: () => exploration.route,
      routeTo: (siteId) => (setRouteTarget(siteId), updateRoute(), exploration.route),
      // tires：按哪种轮胎算。默认是车现在装的那种
      validate: (tires = saveSystem.progress?.parts.tires ?? "at") =>
        validateRegion(
          exploration.nav,
          getMapSites().map((site) => ({
            id: site.id,
            x: site.x,
            z: site.z,
            challenge: site.pointType === "challenge",
            radius: site.radius,
            targets: getRoadData().approaches[site.id],
          })),
          [
            { id: "start", x: gameConfig.car.x, z: gameConfig.car.z },
            ...[...exploration.beacons.values()].map((state) => ({
              id: state.site.id,
              x: state.site.x,
              z: state.site.z,
            })),
          ],
          { tires }
        ),
      colliders: () => world.colliders.map(({ x, z, r, gate }) => ({ x, z, r, gate: !!gate })),
      checkIn: (siteId) => doCheckIn(getMapSites().find((site) => site.id === siteId)),
      lightBeacon: (siteId) => lightBeaconNow(getMapSites().find((site) => site.id === siteId)),
      skipCeremony: endBeaconCeremony,
      teleportToSite: (siteId, distance = 60) => {
        const site = getMapSites().find((s) => s.id === siteId);
        if (site) teleportTo(site.x + distance * 0.35, site.z - distance, Math.atan2(-distance * 0.35, distance));
      },
    },
  });
};
