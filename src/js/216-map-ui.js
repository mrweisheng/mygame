// [游戏代码] 地图与导航界面：全屏地图、雷达、目标卡、金币
//
// 世界里的东西和触发在 215-exploration.js，这里只管「画出来」和「点哪里」。
//
// 老代码照例不改，挂接全靠在外面重新赋值老函数：
//   - updateObjective：目标卡只显示当前选中的已知目标；没有目标时显示「探索中」。
//   - drawMinimap：替换原版小地图为雷达（不调用原版，避免画出全部地标和虚线路径）。
//   - drawCompass：在原版罗盘上叠一层雷达探测到的未知信号波纹。
//   - mainLoop：地图开着的时候车不动；地图要重画的时候重画。
//   - onKeyDown：Tab 开关地图；地图开着时别的键不传给驾驶。
// 样式从代码里加，因为原版的 styles.css 要保持一字不差。用的都是原版的颜色、字体变量。

const MAP_SHEET = { width: 1024, height: 1280 }; // 地图内部分辨率。全图 4096 × 5120 米，0.25 像素一米
const RADAR_RANGE = 150; // 雷达近场半径（米）：只看脚下的地形和障碍
const BEACON_DETAIL_RADIUS = 900; // 点亮信标后周围完全显影的半径

const mapUi = {
  open: !1,
  pinnedId: null, // 玩家在地图上点选的目标
  overlay: null,
  canvas: null,
  ctx: null,
  listEl: null,
  hintEl: null,
  hintFor: null,
  paper: null, // 画好的图纸底纹
  darkPaper: null, // 没显影的相纸
  sheetCanvas: null, // 离屏地图画布（用于按显影位图裁切）
  sheetCtx: null,
  maskCanvas: null, // 显影位图生成的小画布
  maskCtx: null,
  lastDrawAt: 0,
  coins: -1,
  navText: "",
  opened: !1,
};

function mapOverlayOpen() {
  return mapUi.open;
}

// 纸面坐标：北在上，东在右（东是 −x）。
function mapScale() {
  return MAP_SHEET.width / (WORLD_BOUNDS.x1 - WORLD_BOUNDS.x0);
}
function toSheet(x, z) {
  const s = mapScale();
  return [(WORLD_BOUNDS.x1 - x) * s, (WORLD_BOUNDS.z1 - z) * s];
}
function fromSheet(px, py) {
  const s = mapScale();
  return { x: WORLD_BOUNDS.x1 - px / s, z: WORLD_BOUNDS.z1 - py / s };
}

function isSiteDone(site) {
  const progress = saveSystem.progress;
  return site.kind === "beacon" ? progress.beacons.includes(site.id) : progress.checkIns.includes(site.id);
}

// 明细（老路、障碍）只在出发点周围和点亮后的信标 900 m 内画出来；其他区域靠行驶足迹显影底图。
function* detailZones() {
  yield { x: START_ZONE.x, z: START_ZONE.z, r: START_ZONE.radius };
  for (const site of getMapSites()) {
    if (site.kind === "beacon" && isSiteDone(site)) yield { x: site.x, z: site.z, r: BEACON_DETAIL_RADIUS };
  }
}
function isDetailRevealed(x, z) {
  for (const zone of detailZones()) if (Math.hypot(x - zone.x, z - zone.z) <= zone.r) return !0;
  return !1;
}

// ---- 样式与结构 ----

function installMapUi() {
  if (mapUi.overlay || !dom.hud) return;
  injectStyle(`
.map-overlay {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(18px, 2.4vw, 36px);
  padding: 28px;
  background: rgba(2, 6, 10, 0.64);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.4s ease, visibility 0s linear 0.4s;
}
.map-overlay.show { opacity: 1; visibility: visible; pointer-events: auto; transition: opacity 0.4s ease, visibility 0s; }
.map-sheet {
  position: relative;
  height: min(88vh, 116vw);
  aspect-ratio: 4 / 5;
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 40px 100px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(255, 255, 255, 0.08);
  transform: translateY(16px) scale(0.985);
  transition: transform 0.55s var(--ease-out);
  cursor: crosshair;
}
.map-overlay.show .map-sheet { transform: none; }
#map-canvas { display: block; width: 100%; height: 100%; }
.map-panel {
  width: min(340px, 32vw);
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  padding: 26px 26px 22px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 22px;
  background: linear-gradient(155deg, rgba(14, 26, 35, 0.96), rgba(7, 13, 19, 0.94));
  box-shadow: 0 40px 100px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transform: translateX(14px);
  transition: transform 0.55s var(--ease-out) 0.05s;
}
.map-overlay.show .map-panel { transform: none; }
.map-kicker { font-size: 10px; font-weight: 600; letter-spacing: 0.26em; color: var(--warm); }
.map-title { display: flex; align-items: baseline; gap: 10px; margin-top: 10px; }
.map-title b { font-family: var(--serif); font-weight: 300; font-size: 26px; letter-spacing: 0.1em; color: #fffaf2; }
.map-title span { font-size: 9.5px; font-weight: 600; letter-spacing: 0.22em; color: rgba(255, 250, 242, 0.45); }
.map-sub { margin-top: 8px; font-size: 12px; line-height: 1.7; letter-spacing: 0.04em; color: rgba(255, 250, 242, 0.58); }
.map-list { margin-top: 18px; overflow: auto; border-top: 1px solid rgba(255, 255, 255, 0.08); }
.map-row { display: flex; align-items: center; gap: 11px; width: 100%; min-height: 46px; padding: 7px 6px; border-bottom: 1px solid rgba(255, 255, 255, 0.07); text-align: left; color: rgba(255, 250, 242, 0.8); transition: background 0.2s ease; }
.map-row:hover { background: rgba(255, 255, 255, 0.06); }
.map-row.target { background: rgba(255, 179, 122, 0.1); }
.map-row canvas { flex: none; width: 22px; height: 22px; }
.map-row .name { flex: 1; min-width: 0; }
.map-row .name b { display: block; font-family: var(--serif); font-weight: 500; font-size: 15px; letter-spacing: 0.06em; color: rgba(255, 250, 242, 0.92); }
.map-row .name span { display: block; margin-top: 2px; font-size: 9px; font-weight: 600; letter-spacing: 0.13em; color: rgba(255, 250, 242, 0.4); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.map-row .meta { flex: none; text-align: right; font-size: 10.5px; font-weight: 500; letter-spacing: 0.06em; color: rgba(255, 250, 242, 0.42); font-variant-numeric: tabular-nums; }
.map-row.done .meta { color: var(--warm); }
.map-foot { margin-top: 18px; font-size: 11px; line-height: 1.8; letter-spacing: 0.06em; color: rgba(255, 250, 242, 0.42); }
.map-foot kbd { margin: 0 3px; }
.map-hint { margin-top: 10px; padding: 9px 12px; border-left: 2px solid var(--warm); background: rgba(255, 179, 122, 0.07); font-family: var(--serif); font-size: 12.5px; line-height: 1.7; letter-spacing: 0.04em; color: rgba(255, 248, 238, 0.72); }
.chip.coins i { background: var(--warm); box-shadow: 0 0 8px rgba(255, 179, 122, 0.75); }
.nav-turn { position: absolute; left: 0; right: 0; top: -26px; text-align: center; font-size: 9.5px; font-weight: 600; letter-spacing: 0.16em; color: rgba(255, 250, 242, 0.55); white-space: nowrap; }
.nav-turn b { color: var(--warm); font-weight: 600; }
@media (max-width: 900px) { .map-panel { display: none; } }
`);

  // 地图
  const overlay = document.createElement("div");
  ((overlay.id = "map-overlay"),
    (overlay.className = "map-overlay"),
    (overlay.innerHTML = `
    <div class="map-sheet"><canvas id="map-canvas" width="${MAP_SHEET.width}" height="${MAP_SHEET.height}"></canvas></div>
    <aside class="map-panel">
      <div class="map-kicker">ICE CHART&nbsp;&nbsp;·&nbsp;&nbsp;极地测绘图</div>
      <div class="map-title"><b>极地测绘图</b><span>POLAR CHART&nbsp;&nbsp;·&nbsp;&nbsp;3 REGIONS</span></div>
      <div class="map-sub" id="map-sub"></div>
      <div class="map-list" id="map-list"></div>
      <div class="map-foot"><kbd>Tab</kbd> / <kbd>Esc</kbd> 收起地图　·　点一处打卡点，把它设为目标</div>
      <div class="map-hint" id="map-hint"></div>
    </aside>`));
  document.body.appendChild(overlay);
  mapUi.overlay = overlay;
  mapUi.canvas = overlay.querySelector("#map-canvas");
  mapUi.ctx = mapUi.canvas.getContext("2d");
  mapUi.listEl = overlay.querySelector("#map-list");
  mapUi.hintEl = overlay.querySelector("#map-hint");
  overlay.querySelector(".map-sheet").addEventListener("click", (event) => onMapClick(event));
  mapUi.paper = makeMapPaper("#dce5ea", "#c6d2da");
  mapUi.darkPaper = makeMapPaper("#12181d", "#0c1115");
  const sheet = makeCanvas(MAP_SHEET.width, MAP_SHEET.height);
  mapUi.sheetCanvas = sheet.canvas;
  mapUi.sheetCtx = sheet.ctx;
  const mask = makeCanvas(REVEAL_COLS, REVEAL_ROWS);
  mapUi.maskCanvas = mask.canvas;
  mapUi.maskCtx = mask.ctx;

  // HUD：地图按钮、金币、雷达上方的转向提示
  const actions = dom.hud.querySelector(".hud-actions");
  if (actions) {
    const button = document.createElement("button");
    ((button.id = "btnMap"),
      (button.className = "icon-btn"),
      (button.type = "button"),
      (button.title = "地图 (Tab)"),
      button.setAttribute("aria-label", "地图"));
    button.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none"><path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2v-13z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 4.5v13M15 6.5v13" stroke="currentColor" stroke-width="1.3"/><circle cx="12" cy="11.5" r="1.6" fill="currentColor"/></svg><kbd>Tab</kbd>';
    button.addEventListener(
      "click",
      (event) => (event.preventDefault(), audio?.start(), audio?.click(), toggleMapOverlay())
    );
    actions.insertBefore(button, actions.firstChild);
  }
  const chips = dom.hud.querySelector(".status-chips");
  if (chips) {
    const chip = document.createElement("span");
    ((chip.id = "chipCoins"), (chip.className = "chip active coins"), chips.appendChild(chip));
  }
  const minimapWrap = dom.hud.querySelector(".minimap-wrap");
  if (minimapWrap) {
    const nav = document.createElement("div");
    ((nav.className = "nav-turn"), (nav.id = "nav-turn"), minimapWrap.appendChild(nav));
  }
  // 操作指南里补一栏
  const grid = dom.help?.querySelector(".help-grid");
  if (grid) {
    const col = document.createElement("div");
    ((col.className = "help-col"),
      (col.innerHTML = `<h3>探索</h3>${[
        ["Tab", "地图 · 点亮信标后展开"],
        ["E", "点亮极光信标"],
        ["P", "在风景点拍一张，完成打卡"],
      ]
        .map(([key, text]) => `<div class="keyrow"><div><kbd>${key}</kbd></div><span>${text}</span></div>`)
        .join("")}`));
    grid.appendChild(col);
  }
  refreshObjective();
}

// 两张底纹：一张冷色的测绘图纸，一张没显影的相纸。撒一层细点，免得大片纯色。
function makeMapPaper(base, edge) {
  const { canvas, ctx } = makeCanvas(MAP_SHEET.width, MAP_SHEET.height);
  const rng = makeRng(4242);
  ((ctx.fillStyle = base), ctx.fillRect(0, 0, canvas.width, canvas.height));
  const vignette = ctx.createRadialGradient(
    canvas.width / 2,
    canvas.height / 2,
    200,
    canvas.width / 2,
    canvas.height / 2,
    900
  );
  (vignette.addColorStop(0, "rgba(0,0,0,0)"),
    vignette.addColorStop(1, edge),
    (ctx.fillStyle = vignette),
    ctx.fillRect(0, 0, canvas.width, canvas.height));
  for (let i = 0; i < 14000; i++) {
    const x = rng() * canvas.width;
    const y = rng() * canvas.height;
    ((ctx.fillStyle = rng() > 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.045)"), ctx.fillRect(x, y, 1.2, 1.2));
  }
  return canvas;
}

// ---- 目标卡 ----

// 不做自动目标：只有玩家在地图上点选了「已知且未完成」的点位/信标，才成为当前目标。
// 没有目标时罗盘不画箭头，目标卡显示「探索中」。
function currentTarget() {
  if (!mapUi.pinnedId) return null;
  const site = getMapSites().find((s) => s.id === mapUi.pinnedId);
  return site && siteIsKnown(site) && !isSiteDone(site) ? site : null;
}

function refreshObjective() {
  const progress = saveSystem.progress;
  if (!exploreEnabled || !progress) return;
  const sites = getMapSites();
  const target = currentTarget();
  if (mapUi.pinnedId && !target) mapUi.pinnedId = null;
  setRouteTarget(target ? target.id : null);
  // 罗盘和距离读的是 targetLandmark。原版的地标直接用它自己，别的点位造一个同样子的小对象。
  targetLandmark = target
    ? target.landmark
      ? landmarks.find((mark) => mark.id === target.landmark) || null
      : { id: target.id, x: target.x, z: target.z, cn: target.cn, en: target.en, index: 0 }
    : null;
  if (!dom.objIndex) return;
  const knownPoints = sites.filter(
    (site) => site.kind === "point" && (siteIsKnown(site) || progress.checkIns.includes(site.id))
  );
  const kicker = document.querySelector("#hud .obj-kicker");
  const total = dom.objIndex.parentElement.querySelector("em");
  if (!target) {
    ((dom.objIndex.textContent = "—"),
      (dom.objTitle.textContent = "探索中"),
      (dom.objTitleEn.textContent = "EXPLORING"),
      (dom.objDist.textContent = "—"),
      (dom.objBearing.textContent = "无目标"));
    if (kicker) kicker.textContent = "尚未选定目标 · EXPLORING";
  } else {
    ((dom.objIndex.textContent = target.kind === "beacon" ? "◆" : "●"),
      (dom.objTitle.textContent = target.cn),
      (dom.objTitleEn.textContent = target.en || ""));
    if (kicker)
      kicker.textContent =
        target.kind === "beacon" ? "已选目标 · 极光信标" : "已选目标 · 打卡点";
  }
  if (total) total.textContent = "";
  // 进度格子只画已经识别或打卡过的点，不提前泄露总数。
  if (dom.objPips && dom.objPips.children.length !== knownPoints.length) {
    dom.objPips.innerHTML = "";
    for (let i = 0; i < knownPoints.length; i++) {
      const pip = document.createElement("i");
      ((pip.className = "pip"), dom.objPips.appendChild(pip));
    }
  }
  [...(dom.objPips?.children || [])].forEach((pip, i) => {
    const site = knownPoints[i];
    pip.classList.toggle("done", !!site && progress.checkIns.includes(site.id));
    pip.classList.toggle("active", !!target && target.kind === "point" && target.id === site?.id);
  });
  const donePoints = sites.filter((site) => site.kind === "point" && progress.checkIns.includes(site.id)).length;
  const foot = dom.foundCount?.nextElementSibling;
  if (dom.foundCount) dom.foundCount.textContent = String(donePoints);
  if (foot) foot.textContent = "处已打卡";
}

// ---- 雷达 ----

// 图标：信标是四角星，风景点菱形，遗迹点方形，挑战点三角。画在 (0, 0)，大小 s。
function drawSiteGlyph(ctx, site, s, style) {
  ctx.beginPath();
  if (site.kind === "beacon") {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - Math.PI / 2;
      const r = i % 2 ? s * 0.42 : s;
      i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  } else if (site.pointType === "scenic") {
    (ctx.moveTo(0, -s), ctx.lineTo(s, 0), ctx.lineTo(0, s), ctx.lineTo(-s, 0), ctx.closePath());
  } else if (site.pointType === "ruin") {
    ctx.rect(-s * 0.82, -s * 0.82, s * 1.64, s * 1.64);
  } else {
    (ctx.moveTo(0, -s), ctx.lineTo(s * 0.95, s * 0.78), ctx.lineTo(-s * 0.95, s * 0.78), ctx.closePath());
  }
  ((ctx.fillStyle = style.fill), (ctx.strokeStyle = style.stroke), (ctx.lineWidth = style.width));
  if (style.fill) ctx.fill();
  if (style.stroke) ctx.stroke();
}

const WARM = "#ffb37a";
const PAPER = "#f4f0e7";
const TEAL = "#8fe8d0";
const DIM = "rgba(255,255,255,.45)";

// 目标用的样式：做完了实心暖色，没做的空心，当前目标加一圈。
function siteStyle(site, { done, target, unknown, scale = 1 }) {
  if (unknown) return { fill: "rgba(7,17,24,.85)", stroke: "rgba(255,179,122,.75)", width: 2 * scale };
  if (site.kind === "beacon")
    return { fill: done ? TEAL : "rgba(255,179,122,.28)", stroke: done ? "#eafff8" : WARM, width: 2 * scale };
  return { fill: done ? WARM : "rgba(7,17,24,.9)", stroke: done ? WARM : PAPER, width: 2 * scale };
}

// 车在路线上走到了哪儿：离车最近的一段，和车在这一段上的垂足。
function routeFoot(route) {
  const points = route.points;
  let index = 0;
  let foot = points[0];
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const t =
      length > 0
        ? clamp(((vehicle.x - a.x) * (b.x - a.x) + (vehicle.z - a.z) * (b.z - a.z)) / (length * length), 0, 1)
        : 0;
    const candidate = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    const distance = Math.hypot(vehicle.x - candidate.x, vehicle.z - candidate.z);
    if (distance < best) ((best = distance), (index = i), (foot = candidate));
  }
  return { index, foot };
}

// 路线导引：从车在路线上的位置往后，下一个转弯在多远、往哪边（一路直线就是 null）；
// 以及沿路线走到头还剩多少米。按左键航向增大，在朝北的图上就是逆时针，所以航向差为正是左转。
function routeGuidance(route) {
  const points = route.points;
  if (points.length < 2) return { turn: null, remaining: 0 };
  const { index, foot } = routeFoot(route);
  let ahead = Math.hypot(points[index + 1].x - foot.x, points[index + 1].z - foot.z);
  let remaining = ahead;
  for (let i = index + 2; i < points.length; i++)
    remaining += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  let turn = null;
  for (let i = Math.max(1, index + 1); i < points.length - 1 && !turn; i++) {
    const turnBy = wrapAngle(
      Math.atan2(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z) -
        Math.atan2(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z)
    );
    if (Math.abs(turnBy) > 0.45)
      turn = { at: points[i], index: i, distance: ahead, direction: turnBy > 0 ? "left" : "right" };
    ahead += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
  }
  return { turn, remaining };
}

// 雷达：不调用原版 drawMinimap；只看车周围 150 m 的地形/障碍、探测范围内的未知信号、以及已识别目标。
function drawRadarOverlay() {
  const ctx = minimapCtx;
  const progress = saveSystem.progress;
  if (!ctx || !progress || !vehicle) return;
  const size = 420;
  const center = size / 2;
  const radius = center - 9;
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, TAU);
  ctx.clip();
  // 圆盘底
  const bg = ctx.createRadialGradient(center - 35, center - 45, 12, center, center, radius);
  bg.addColorStop(0, "rgba(87,138,160,.34)");
  bg.addColorStop(0.55, "rgba(20,48,64,.36)");
  bg.addColorStop(1, "rgba(4,11,17,.74)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  // 同心环与刻度
  ctx.strokeStyle = "rgba(196,226,240,.2)";
  ctx.lineWidth = 2.5;
  for (const c of [0.34, 0.66, 1]) {
    ctx.beginPath();
    ctx.arc(center, center, radius * c, 0, TAU);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(196,226,240,.1)";
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(center + Math.cos(a) * radius * 0.2, center + Math.sin(a) * radius * 0.2);
    ctx.lineTo(center + Math.cos(a) * radius, center + Math.sin(a) * radius);
    ctx.stroke();
  }
  // 近场 150 m：世界坐标 → 北朝上的雷达坐标（与地图一致：东是 −x）
  const scale = (radius - 12) / RADAR_RANGE;
  const toRadar = (x, z) => [center - (x - vehicle.x) * scale, center - (z - vehicle.z) * scale];
  // 近场冻河冰带：很淡的一层，给地形参照
  const z0 = Math.max(WORLD_BOUNDS.z0, vehicle.z - RADAR_RANGE);
  const z1 = Math.min(WORLD_BOUNDS.z1, vehicle.z + RADAR_RANGE);
  if (z1 > z0) {
    ctx.fillStyle = "rgba(120,190,220,.12)";
    ctx.beginPath();
    let first = true;
    for (let z = z0; z <= z1 + 0.01; z += 10) {
      const x = channelCenter(z) + channelWidth(z);
      const [px, py] = toRadar(x, z);
      if (first) (ctx.moveTo(px, py), (first = false));
      else ctx.lineTo(px, py);
    }
    for (let z = z1; z >= z0 - 0.01; z -= 10) {
      const x = channelCenter(z) - channelWidth(z);
      const [px, py] = toRadar(x, z);
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  // 扫描线
  const sweep = ((performance.now() / 4200) % 1) * TAU;
  ctx.strokeStyle = "rgba(255,179,122,.32)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(center, center);
  ctx.lineTo(center + Math.cos(sweep) * radius, center + Math.sin(sweep) * radius);
  ctx.stroke();
  // 近场障碍（石头、冰块、电线杆、残骸等碰撞体）
  if (world?.colliders) {
    for (const c of world.colliders) {
      if (!Number.isFinite(c.x) || !Number.isFinite(c.z) || c.r > 40) continue;
      const dx = c.x - vehicle.x;
      const dz = c.z - vehicle.z;
      const d = Math.hypot(dx, dz);
      if (d > RADAR_RANGE) continue;
      const [px, py] = toRadar(c.x, c.z);
      const alpha = 0.16 + 0.34 * (1 - d / RADAR_RANGE);
      ctx.fillStyle = `rgba(210,232,242,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.4, Math.min(5, c.r * scale * 0.5)), 0, TAU);
      ctx.fill();
    }
  }
  // 已识别点位（只画已知的；未识别的只能以雷达信号出现）
  for (const site of getMapSites()) {
    if (!siteIsKnown(site)) continue;
    const [x, y] = toRadar(site.x, site.z);
    const dx = x - center;
    const dy = y - center;
    const dist = Math.hypot(dx, dy) || 1;
    const limit = radius - 16;
    const clamped = dist > limit;
    const px = clamped ? center + (dx / dist) * limit : x;
    const py = clamped ? center + (dy / dist) * limit : y;
    const isTarget = exploration.routeTargetId === site.id;
    if (isTarget) {
      const pulse = 9 + Math.sin(performance.now() / 260) * 1.6;
      ctx.strokeStyle = "rgba(255,179,122,.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, pulse + 3, 0, TAU);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(px, py);
    ctx.globalAlpha = clamped ? 0.6 : 1;
    drawSiteGlyph(
      ctx,
      site,
      site.kind === "beacon" ? 8 : 5.5,
      siteStyle(site, { done: isSiteDone(site), target: isTarget, unknown: false, scale: 1.1 })
    );
    ctx.restore();
  }
  // 雷达探测到的未知信号：只在探测范围里出现，只给方位和强度（光点 / 波纹）
  for (const signal of exploration.signals || []) {
    const ang = Math.atan2(-signal.dz, -signal.dx);
    const rim = radius - 24;
    const px = center + Math.cos(ang) * rim;
    const py = center + Math.sin(ang) * rim;
    const pulse = (Math.sin(performance.now() / 320 + signal.dx * 0.01) + 1) / 2;
    const alpha = 0.28 + 0.5 * signal.strength;
    ctx.strokeStyle = `rgba(255,179,122,${alpha.toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(px, py, 4 + 7 * signal.strength + pulse * 2, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,210,160,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, 1.6 + 2.2 * signal.strength, 0, TAU);
    ctx.fill();
  }
  // 中心车辆箭头
  ctx.save();
  ctx.translate(center, center);
  ctx.rotate(-vehicle.heading);
  ctx.fillStyle = "rgba(255,248,236,.18)";
  ctx.beginPath();
  ctx.arc(0, 0, 23, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,179,122,.7)";
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = "#fff8ee";
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(10, 12);
  ctx.lineTo(0, 7);
  ctx.lineTo(-10, 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore(); // clip
  // 外圈
  ctx.strokeStyle = "rgba(196,226,240,.26)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const len = i % 6 === 0 ? 15 : i % 2 === 0 ? 8 : 4;
    ctx.beginPath();
    ctx.moveTo(center + Math.cos(a) * (radius - len), center + Math.sin(a) * (radius - len));
    ctx.lineTo(center + Math.cos(a) * radius, center + Math.sin(a) * radius);
    ctx.stroke();
  }
  ctx.restore();
  // 旧的转向提示不再使用，清空文字
  const navEl = dom.hud?.querySelector("#nav-turn");
  if (navEl && navEl.textContent) navEl.textContent = "";
}

// 一条折线的总长。
function routeLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++)
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  return total;
}

// ---- 全屏地图 ----

function toggleMapOverlay(force) {
  const next = force ?? !mapUi.open;
  if (next === mapUi.open) return;
  mapUi.open = next;
  if (!mapUi.overlay) return;
  (mapUi.overlay.classList.toggle("show", next),
    next && (vehicle?.clearInput(), (mapUi.opened = !0), drawMapOverlay()));
}

function openMapOverlay() {
  toggleMapOverlay(!0);
}

function closeMapOverlay() {
  toggleMapOverlay(!1);
}

// 点地图：只允许点「已识别且还没完成」的点位，或已点亮之外已识别的信标；点中设为目标。
function onMapClick(event) {
  const rect = mapUi.canvas.getBoundingClientRect();
  const px = ((event.clientX - rect.left) / rect.width) * MAP_SHEET.width;
  const py = ((event.clientY - rect.top) / rect.height) * MAP_SHEET.height;
  let best = null;
  for (const site of getMapSites()) {
    if (!siteIsKnown(site) || isSiteDone(site)) continue;
    const [x, y] = toSheet(site.x, site.z);
    const distance = Math.hypot(x - px, y - py);
    if (distance < 30 && (!best || distance < best.distance)) best = { site, distance };
  }
  if (!best) return;
  (audio?.click(), (mapUi.pinnedId = mapUi.pinnedId === best.site.id ? null : best.site.id), refreshObjective(), drawMapOverlay());
}

// 画整张地图：没显影的盖深色底，已显影的按 32 m 位图软化蒙版挖出来。
function drawMapOverlay() {
  const ctx = mapUi.ctx;
  const progress = saveSystem.progress;
  if (!ctx || !progress || !vehicle || !exploration.revealBytes) return;
  mapUi.lastDrawAt = performance.now();
  ctx.clearRect(0, 0, MAP_SHEET.width, MAP_SHEET.height);
  ctx.drawImage(mapUi.darkPaper, 0, 0);
  // 把显影位图写成 64×80 的透明度蒙版，再放大到图纸尺寸（线性插值得到柔和边缘）。
  const maskCtx = mapUi.maskCtx;
  const maskImage = maskCtx.createImageData(REVEAL_COLS, REVEAL_ROWS);
  const bytes = exploration.revealBytes;
  for (let i = 0; i < REVEAL_COLS * REVEAL_ROWS; i++) {
    const offset = i * 4;
    maskImage.data[offset] = 255;
    maskImage.data[offset + 1] = 255;
    maskImage.data[offset + 2] = 255;
    maskImage.data[offset + 3] = (bytes[i >> 3] & (1 << (i & 7))) !== 0 ? 255 : 0;
  }
  maskCtx.putImageData(maskImage, 0, 0);
  // 离屏画好整张图纸，再用蒙版裁切。
  const sheetCtx = mapUi.sheetCtx;
  sheetCtx.save();
  sheetCtx.globalCompositeOperation = "source-over";
  sheetCtx.clearRect(0, 0, MAP_SHEET.width, MAP_SHEET.height);
  drawMapSheet(sheetCtx);
  sheetCtx.globalCompositeOperation = "destination-in";
  sheetCtx.imageSmoothingEnabled = true;
  sheetCtx.drawImage(mapUi.maskCanvas, 0, 0, MAP_SHEET.width, MAP_SHEET.height);
  sheetCtx.restore();
  ctx.drawImage(mapUi.sheetCanvas, 0, 0);
  // 地图上还没有任何已知目标时，给一句探索提示。
  if (!getMapSites().some((site) => siteIsKnown(site) && !isSiteDone(site))) {
    const mid = MAP_SHEET.height * 0.58;
    ctx.fillStyle = "rgba(244,240,231,.55)";
    ctx.font = '300 34px "Noto Serif SC", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("尚未探明", MAP_SHEET.width / 2, mid);
    ctx.font = "600 13px Manrope, sans-serif";
    ctx.fillStyle = "rgba(244,240,231,.38)";
    ctx.fillText("EXPLORE TO REVEAL", MAP_SHEET.width / 2, mid + 40);
  }
  drawMapChrome(ctx);
  drawMapPanel();
}

// 图纸上的内容：网格、冻河、老路、障碍、区域边框、已识别点位、车。
function drawMapSheet(ctx) {
  const s = mapScale();
  const now = performance.now();
  ctx.drawImage(mapUi.paper, 0, 0);
  // 经纬网格：每 256 米一格
  ctx.strokeStyle = "rgba(40,70,90,.2)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  const gridStep = Math.max(32, 256 * s);
  for (let gx = 0; gx <= MAP_SHEET.width; gx += gridStep) {
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, MAP_SHEET.height);
  }
  for (let gy = 0; gy <= MAP_SHEET.height; gy += gridStep) {
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(MAP_SHEET.width, gy + 0.5);
  }
  ctx.stroke();
  // 冻河：西岸画下去，东岸画回来，围成一条带子
  ctx.fillStyle = "rgba(70,130,160,.42)";
  ctx.beginPath();
  for (let z = WORLD_BOUNDS.z0; z <= WORLD_BOUNDS.z1 + 0.01; z += 16) {
    const [x, y] = toSheet(channelCenter(z) + channelWidth(z), z);
    if (z === WORLD_BOUNDS.z0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let z = WORLD_BOUNDS.z1; z >= WORLD_BOUNDS.z0 - 0.01; z -= 16)
    ctx.lineTo(...toSheet(channelCenter(z) - channelWidth(z), z));
  ctx.closePath();
  ctx.fill();
  // 老路：只在显了明细的地方画。一小段一小段地画，没显影的那部分自然就空着。
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(120,84,50,.55)";
  ctx.lineWidth = 2;
  for (const road of ROADS) {
    for (const spot of walkPolyline(road.points, 32)) {
      const next = { x: spot.x + spot.dirX * 32, z: spot.z + spot.dirZ * 32 };
      if (!isDetailRevealed(spot.x, spot.z) || !isDetailRevealed(next.x, next.z)) continue;
      ctx.beginPath();
      ctx.moveTo(...toSheet(spot.x, spot.z));
      ctx.lineTo(...toSheet(next.x, next.z));
      ctx.stroke();
    }
  }
  // 障碍：冰脊是一道道蓝线，石头是点。也只在显了明细的地方画。
  const layout = getObstacleLayout();
  ctx.strokeStyle = "rgba(60,120,170,.5)";
  ctx.lineWidth = 4;
  for (const ridge of layout.ridges) {
    for (let i = 0; i < ridge.points.length - 1; i++) {
      const [ax, az] = ridge.points[i];
      const [bx, bz] = ridge.points[i + 1];
      if (!isDetailRevealed((ax + bx) / 2, (az + bz) / 2)) continue;
      ctx.beginPath();
      ctx.moveTo(...toSheet(ax, az));
      ctx.lineTo(...toSheet(bx, bz));
      ctx.stroke();
    }
  }
  ctx.fillStyle = "rgba(50,60,66,.6)";
  for (const rock of getObstacleRocks()) {
    if (rock.kind !== "rock" || !isDetailRevealed(rock.x, rock.z)) continue;
    const [x, y] = toSheet(rock.x, rock.z);
    ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  }
  // 区域边框与名称
  ctx.strokeStyle = "rgba(20,40,55,.55)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, MAP_SHEET.width - 2, MAP_SHEET.height - 2);
  if (typeof REGION_BOUNDS === "object" && typeof REGIONS === "object") {
    for (const region of REGIONS) {
      const b = REGION_BOUNDS[region.id];
      if (!b) continue;
      const [x0, y0] = toSheet(b.x1, b.z1);
      const [x1, y1] = toSheet(b.x0, b.z0);
      ctx.save();
      ctx.setLineDash([7, 9]);
      ctx.strokeStyle = "rgba(40,70,90,.38)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      ctx.restore();
      ctx.save();
      ctx.font = '500 16px "Noto Serif SC", serif';
      ctx.fillStyle = "rgba(40,70,90,.34)";
      ctx.fillText(region.cn, x0 + 12, y0 + 24);
      ctx.restore();
    }
  }
  // 点位与信标：只画已识别（或被直接发现/点亮）的，未识别的什么都不画
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (const site of getMapSites()) {
    if (!siteIsKnown(site)) continue;
    const [x, y] = toSheet(site.x, site.z);
    const done = isSiteDone(site);
    const isTarget = exploration.routeTargetId === site.id;
    if (isTarget) {
      ctx.strokeStyle = "rgba(255,120,60,.75)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 20 + Math.sin(now / 300) * 2, 0, TAU);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(x, y);
    drawSiteGlyph(
      ctx,
      site,
      site.kind === "beacon" ? 19 : 12,
      siteStyle(site, { done, target: isTarget, unknown: !1, scale: 2 })
    );
    ctx.restore();
    ctx.font = '500 23px "Noto Serif SC", serif';
    let label = ctx.measureText(site.cn).width;
    ctx.font = "600 12.5px Manrope, sans-serif";
    label = Math.max(label, ctx.measureText(site.en || "").width);
    ctx.font = '500 23px "Noto Serif SC", serif';
    ctx.fillStyle = "rgba(18,34,46,.96)";
    ctx.fillText(site.cn, x + 26, y + 1);
    ctx.font = "600 12.5px Manrope, sans-serif";
    ctx.fillStyle = "rgba(40,56,68,.8)";
    ctx.fillText(site.en || "", x + 26, y + 22);
    // 打卡过的点，名字后面盖一个红章
    if (done && site.kind === "point") {
      ctx.save();
      ctx.translate(x + 40 + label, y + 1);
      ctx.rotate(-0.2);
      ctx.strokeStyle = "rgba(214,96,60,.85)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5.5, 0.5);
      ctx.lineTo(-1.5, 5);
      ctx.lineTo(6, -4.5);
      ctx.stroke();
      ctx.restore();
    }
  }
  // 车：暖色的箭头，外面一圈慢慢散开的波纹
  const [vx, vy] = toSheet(vehicle.x, vehicle.z);
  const wave = (now / 1400) % 1;
  ctx.strokeStyle = `rgba(255,120,60,${(0.6 * (1 - wave)).toFixed(3)})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(vx, vy, 12 + wave * 26, 0, TAU);
  ctx.stroke();
  ctx.save();
  ctx.translate(vx, vy);
  ctx.rotate(-vehicle.heading);
  ctx.fillStyle = "#ff7a3d";
  ctx.strokeStyle = "#fff8ee";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9, 10);
  ctx.lineTo(0, 5);
  ctx.lineTo(-9, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // 比例尺：500 米
  const barX = 36;
  const barY = MAP_SHEET.height - 44;
  ctx.fillStyle = "rgba(40,56,68,.8)";
  ctx.font = "600 13px Manrope, sans-serif";
  ctx.fillRect(barX, barY, 500 * s, 3);
  for (const offset of [0, 250 * s, 500 * s]) ctx.fillRect(barX + offset - (offset ? 3 : 0), barY, 3, 9);
  ctx.fillText("0", barX, barY - 8);
  ctx.fillText("250 m", barX + 250 * s - 14, barY - 8);
  ctx.fillText("500 m", barX + 500 * s - 22, barY - 8);
}

// 图纸外的装饰：指北针、图名。
function drawMapChrome(ctx) {
  const ink = "rgba(40,56,68,";
  // 指北针
  const cx = MAP_SHEET.width - 74;
  const cy = 86;
  ctx.strokeStyle = `${ink}.5)`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 27, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = `${ink}.75)`;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 24);
  ctx.lineTo(cx + 7, cy + 4);
  ctx.lineTo(cx, cy - 2);
  ctx.lineTo(cx - 7, cy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = WARM;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 24);
  ctx.lineTo(cx + 3.5, cy + 1);
  ctx.lineTo(cx, cy - 2);
  ctx.closePath();
  ctx.fill();
  ctx.font = "600 15px Manrope, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = `${ink}.8)`;
  ctx.fillText("N", cx, cy - 50);
  // 图名
  ctx.textAlign = "left";
  ctx.fillStyle = `${ink}.92)`;
  ctx.font = '300 42px "Noto Serif SC", serif';
  ctx.fillText("极地测绘图", 36, 78);
  ctx.font = "600 13.5px Manrope, sans-serif";
  ctx.fillStyle = `${ink}.62)`;
  ctx.fillText("FROZEN HORIZON   ·   POLAR CHART No. 01   ·   78°13′N 15°39′E", 38, 108);
  ctx.fillText("已识别的点位会标在图上；开到附近，雷达才探测得到未知信号。", 38, 132);
  ctx.font = '300 19px "Noto Serif SC", serif';
  ctx.fillStyle = `${ink}.55)`;
  ctx.fillText("图上每格 256 米。开过的地方留下显影足迹；点亮信标显影周围 900 米。", 38, 166);
}

// 右边的面板：已识别点位清单。点一行把该点位设为目标，再点一行取消。
function drawMapPanel() {
  const sites = getMapSites().filter((site) => siteIsKnown(site));
  const sub = mapUi.overlay.querySelector("#map-sub");
  if (sub)
    sub.textContent =
      "未探明的区域盖着暗色显影层。开车走过会点亮足迹；点亮信标显影周围 900 米；雷达靠近后能识别点位。";
  let html = "";
  for (const site of sites) {
    const done = isSiteDone(site);
    const isTarget = exploration.routeTargetId === site.id;
    const type = site.kind === "beacon" ? "极光信标" : POINT_TYPES[site.pointType].cn;
    const distance = Math.round(Math.hypot(site.x - vehicle.x, site.z - vehicle.z));
    const meta = done ? (site.kind === "beacon" ? "已点亮" : "已打卡") : `${(distance / 1e3).toFixed(2)} km`;
    html += `<button type="button" class="map-row${isTarget ? " target" : ""}${done ? " done" : ""}" data-site="${site.id}"><canvas width="44" height="44"></canvas><span class="name"><b>${site.cn}</b><span>${site.en || ""}&nbsp;&nbsp;·&nbsp;&nbsp;${type}</span></span><span class="meta">${meta}</span></button>`;
  }
  if (mapUi.listEl.innerHTML !== html) {
    mapUi.listEl.innerHTML = html;
    for (const row of mapUi.listEl.querySelectorAll(".map-row")) {
      const site = sites.find((s) => s.id === row.dataset.site);
      if (!site) continue;
      const icon = row.querySelector("canvas").getContext("2d");
      (icon.translate(22, 22),
        drawSiteGlyph(
          icon,
          site,
          site.kind === "beacon" ? 13 : 9,
          siteStyle(site, { done: isSiteDone(site), target: !1, unknown: !1, scale: 2.4 })
        ));
      row.addEventListener("click", () => {
        audio?.click();
        mapUi.pinnedId = mapUi.pinnedId === site.id ? null : site.id;
        refreshObjective();
        drawMapOverlay();
      });
    }
  }
  if (mapUi.hintEl) {
    mapUi.hintEl.textContent = "点一处已发现且未完成的点位，把它设为当前目标；再点一次取消。";
  }
}

// 金币：变了才改一次界面。
function updateCoinsChip() {
  const coins = saveSystem.progress?.coins ?? 0;
  if (coins === mapUi.coins) return;
  mapUi.coins = coins;
  const chip = dom.hud?.querySelector("#chipCoins");
  if (chip) chip.innerHTML = `<i></i>◈ ${coins} 金币`;
}

// ---- 挂接：重新赋值老函数和 215 里的函数 ----

const updateObjectiveBase = updateObjective;
updateObjective = function () {
  if (!exploreEnabled || !saveSystem.progress) return updateObjectiveBase();
  refreshObjective();
};

const drawMinimapBase = drawMinimap;
drawMinimap = function () {
  if (!exploreEnabled) return drawMinimapBase();
  drawRadarOverlay();
};

const drawCompassBase = drawCompass;
drawCompass = function (heading) {
  drawCompassBase(heading);
  if (!exploreEnabled || !compassCtx || !exploration.signals?.length) return;
  // 未知信号只在罗盘上画一道淡淡的波纹刻度（不是箭头，不显示名字和距离）
  const ctx = compassCtx;
  ctx.save();
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const center = 210;
  const scale = 195;
  for (const signal of exploration.signals) {
    const rel = wrapAngle(Math.atan2(-signal.dx, signal.dz) + heading);
    const x = center + rel * scale;
    if (x < 16 || x > 404) continue;
    const alpha = (0.2 + 0.55 * signal.strength).toFixed(3);
    ctx.strokeStyle = `rgba(255,179,122,${alpha})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, 45, 2.5 + 3.5 * signal.strength, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x, 38);
    ctx.stroke();
  }
  ctx.restore();
};

const markRouteStaleBase = markRouteStale;
markRouteStale = function () {
  markRouteStaleBase();
  refreshObjective();
};

const bootWithExplore = boot;
boot = async function () {
  await bootWithExplore();
  if (exploreEnabled) installMapUi();
};

const runFrameWithExplore = mainLoop;
mainLoop = function (time) {
  if (mapUi.open && vehicle) vehicle.clearInput();
  runFrameWithExplore(time);
  if (mapUi.open && saveSystem.progress && time - mapUi.lastDrawAt > 400) drawMapOverlay();
  if (exploreEnabled) updateCoinsChip();
};

const onKeyDownWithExplore = onKeyDown;
onKeyDown = function (event) {
  if (exploreEnabled && mapUi.open) {
    if (event.repeat) return;
    if (event.code === "Tab" || event.code === "Escape") (event.preventDefault(), closeMapOverlay());
    return; // 地图开着：别的键不传给驾驶
  }
  if (
    exploreEnabled &&
    !event.repeat &&
    event.code === "Tab" &&
    gameState === "drive" &&
    !helpOpen &&
    !finaleOpen &&
    !exploration.ceremony
  ) {
    (event.preventDefault(), toggleMapOverlay());
    return;
  }
  onKeyDownWithExplore(event);
};

// 不自动算路线：目标只用于罗盘/地图/雷达上的高亮。
const setRouteTargetBase = setRouteTarget;
setRouteTarget = function (siteId) {
  setRouteTargetBase(siteId);
};
