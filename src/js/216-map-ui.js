// [游戏代码] 地图与导航界面：全屏地图、雷达、目标卡、金币
//
// 世界里的东西和触发在 215-exploration.js，这里只管「画出来」和「点哪里」。
//
// 老代码照例不改，挂接全靠在外面重新赋值老函数：
//   - updateObjective：目标卡改成「下一处打卡点」或「寻找信标」，进度格子换成冰原区的打卡点。
//   - drawMinimap：原版画完之后，在雷达上叠路线、障碍、点位和信标。
//   - mainLoop：地图开着的时候车不动；地图要重画的时候重画。
//   - onKeyDown：Tab 开关地图；地图开着时别的键不传给驾驶。
// 样式从代码里加，因为原版的 styles.css 要保持一字不差。用的都是原版的颜色、字体变量。
//
// 三个工具各管一件事：
//   - 罗盘（原版）：目标在哪个方向、多远。目标换了，罗盘自然跟着换。
//   - 雷达（右下角）：接下来往哪走。路线、下一个转弯、附近的障碍、附近的点位信号。
//   - 地图（Tab）：我在世界哪里，还有什么没去。点亮信标后像显影一样展开。

const MAP_SHEET = { width: 1024, height: 1280 }; // 地图的内部分辨率。冰原区 2048 × 2560 米，正好 0.5 像素一米
const MAP_REVEAL_SECONDS = 2.6; // 显影动画的时长
const DETAIL_RADIUS = { start: 240, beacon: 320, point: 500 }; // 这些地方周围多少米内的明细（老路、障碍）画得上地图

const mapUi = {
  open: !1,
  reveal: 1, // 显影进度 0 到 1
  revealFrom: null, // 从哪个点开始显影（信标的位置）
  revealStartedAt: 0,
  pinnedId: null, // 玩家在地图上点选的目标
  overlay: null,
  canvas: null,
  ctx: null,
  listEl: null,
  hintEl: null,
  hintFor: null, // 面板下面那句提示是按哪个显影状态写的
  paper: null, // 画好的图纸底纹
  darkPaper: null, // 没显影的相纸
  lastDrawAt: 0,
  coins: -1,
  navText: "",
  opened: !1, // 这次游戏里打开过地图没有
};

function mapOverlayOpen() {
  return mapUi.open;
}

// 纸面坐标：北在上，东在右（东是 −x）。
function mapScale() {
  return MAP_SHEET.width / (TUNDRA_BOUNDS.x1 - TUNDRA_BOUNDS.x0);
}
function toSheet(x, z) {
  const s = mapScale();
  return [(TUNDRA_BOUNDS.x1 - x) * s, (TUNDRA_BOUNDS.z1 - z) * s];
}
function fromSheet(px, py) {
  const s = mapScale();
  return { x: TUNDRA_BOUNDS.x1 - px / s, z: TUNDRA_BOUNDS.z1 - py / s };
}

// 一个区域展开没有：它的信标点亮了就展开。
function isRegionRevealed(regionId) {
  return !!saveSystem.progress?.beacons.some((id) => BEACON_BY_ID[id]?.region === regionId);
}
function isSiteDone(site) {
  const progress = saveSystem.progress;
  return site.kind === "beacon" ? progress.beacons.includes(site.id) : progress.checkIns.includes(site.id);
}

// 明细画得上地图的范围：出发点、点亮了的信标、打卡过的点位周围。
function* detailZones() {
  yield { x: START_ZONE.x, z: START_ZONE.z, r: DETAIL_RADIUS.start };
  for (const site of getMapSites()) {
    if (!isSiteDone(site)) continue;
    yield { x: site.x, z: site.z, r: site.kind === "beacon" ? DETAIL_RADIUS.beacon : DETAIL_RADIUS.point };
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
      <div class="map-title"><b>冰原冻河</b><span>FROZEN TUNDRA</span></div>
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

// 默认目标：有区域展开了吗？有 → 展开的区域里最近的没打卡的点；没有 → 最近的没点亮的信标。都齐了就是自由探索。
function pickAutoTarget() {
  const progress = saveSystem.progress;
  const sites = getMapSites();
  let candidates = sites.filter(
    (site) => site.kind === "point" && isRegionRevealed(site.region) && !progress.checkIns.includes(site.id)
  );
  if (!candidates.length)
    candidates = sites.filter((site) => site.kind === "beacon" && !progress.beacons.includes(site.id));
  if (!candidates.length) return null;
  return candidates.reduce((best, site) =>
    Math.hypot(site.x - vehicle.x, site.z - vehicle.z) < Math.hypot(best.x - vehicle.x, best.z - vehicle.z)
      ? site
      : best
  );
}

// 重新决定目标，写进目标卡，并让路线跟着换。
function refreshObjective() {
  const progress = saveSystem.progress;
  if (!exploreEnabled || !progress) return;
  const sites = getMapSites();
  if (mapUi.pinnedId && !sites.some((site) => site.id === mapUi.pinnedId && !isSiteDone(site))) mapUi.pinnedId = null;
  const target = mapUi.pinnedId ? sites.find((site) => site.id === mapUi.pinnedId) : pickAutoTarget();
  setRouteTarget(target ? target.id : null);
  // 罗盘和距离读的是 targetLandmark。原版的地标直接用它自己，别的点位造一个同样子的小对象。
  targetLandmark = target
    ? target.landmark
      ? landmarks.find((mark) => mark.id === target.landmark) || null
      : { id: target.id, x: target.x, z: target.z, cn: target.cn, en: target.en, index: 0 }
    : null;
  if (!dom.objIndex) return;
  const points = sites.filter((site) => site.kind === "point");
  const beacons = sites.filter((site) => site.kind === "beacon");
  const kicker = document.querySelector("#hud .obj-kicker");
  const total = dom.objIndex.parentElement.querySelector("em");
  const ordinal = (list, site) => String(list.indexOf(site) + 1).padStart(2, "0");
  if (!target) {
    ((dom.objIndex.textContent = "—"),
      (dom.objTitle.textContent = "自由探索"),
      (dom.objTitleEn.textContent = "FREE ROAM"),
      (dom.objDist.textContent = "—"),
      (dom.objBearing.textContent = "自由"));
    if (kicker) kicker.textContent = "冰原冻河已全部走遍 · FREE ROAM";
  } else if (target.kind === "beacon") {
    ((dom.objIndex.textContent = ordinal(beacons, target)),
      (dom.objTitle.textContent = target.cn),
      (dom.objTitleEn.textContent = target.en));
    if (kicker) kicker.textContent = "寻找极光信标 · FIND THE BEACON";
  } else {
    ((dom.objIndex.textContent = ordinal(points, target)),
      (dom.objTitle.textContent = target.cn),
      (dom.objTitleEn.textContent = target.en));
    if (kicker) kicker.textContent = "下一处打卡点 · NEXT CHECK-IN";
  }
  if (total)
    total.textContent = `/ ${String(target?.kind === "beacon" ? beacons.length : points.length).padStart(2, "0")}`;
  // 进度格子：冰原区的打卡点
  if (dom.objPips && dom.objPips.children.length !== points.length) {
    dom.objPips.innerHTML = "";
    for (const site of points) {
      const pip = document.createElement("i");
      ((pip.className = "pip"), dom.objPips.appendChild(pip));
    }
  }
  [...(dom.objPips?.children || [])].forEach(
    (pip, i) => (
      pip.classList.toggle("done", progress.checkIns.includes(points[i].id)),
      pip.classList.toggle("active", !!target && target.kind === "point" && target.id === points[i].id)
    )
  );
  const foot = dom.foundCount?.nextElementSibling;
  if (dom.foundCount) dom.foundCount.textContent = String(progress.checkIns.length);
  if (foot) foot.textContent = `/${points.length} 已打卡`;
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

// 原版画完雷达之后叠上去的：区域边界、老路、障碍、路线、点位、信标。
function drawRadarOverlay() {
  const ctx = minimapCtx;
  const progress = saveSystem.progress;
  if (!ctx || !progress || !vehicle) return;
  const center = 210;
  const radius = 201;
  const scale = 191 / 760; // 原版的比例：半径 191 像素对应 760 米
  const toRadar = (x, z) => [center - (x - vehicle.x) * scale, center - (z - vehicle.z) * scale];
  const revealed = isRegionRevealed("tundra");
  const route = exploration.route;
  const guidance = route && route.points.length > 1 ? routeGuidance(route) : null;
  ctx.save();
  (ctx.beginPath(), ctx.arc(center, center, radius, 0, TAU), ctx.clip());
  // 没展开的区域压暗一点：雷达只知道自己的范围
  if (!revealed) {
    ctx.fillStyle = "rgba(4,11,17,.25)";
    ctx.fillRect(0, 0, 420, 420);
  }
  // 区域边界
  const corners = [
    [TUNDRA_BOUNDS.x0, TUNDRA_BOUNDS.z0],
    [TUNDRA_BOUNDS.x1, TUNDRA_BOUNDS.z0],
    [TUNDRA_BOUNDS.x1, TUNDRA_BOUNDS.z1],
    [TUNDRA_BOUNDS.x0, TUNDRA_BOUNDS.z1],
  ];
  ctx.beginPath();
  corners.forEach(([x, z], i) => (i ? ctx.lineTo(...toRadar(x, z)) : ctx.moveTo(...toRadar(x, z))));
  ctx.closePath();
  ctx.setLineDash([6, 8]);
  ((ctx.strokeStyle = "rgba(255,255,255,.28)"), (ctx.lineWidth = 1.5), ctx.stroke(), ctx.setLineDash([]));
  // 老路（展开之后）
  if (revealed) {
    ((ctx.strokeStyle = "rgba(255,255,255,.16)"), (ctx.lineWidth = 2), ctx.beginPath());
    for (const segment of getRoadData().segments)
      (ctx.moveTo(...toRadar(segment.ax, segment.az)), ctx.lineTo(...toRadar(segment.bx, segment.bz)));
    ctx.stroke();
  }
  // 附近的障碍：雷达范围内的石块和冰块画成小点
  if (exploration.nav) {
    ctx.fillStyle = "rgba(255,255,255,.38)";
    for (const circle of exploration.nav.circles) {
      const dx = circle.x - vehicle.x;
      const dz = circle.z - vehicle.z;
      if (dx * dx + dz * dz > 260 * 260 || circle.r < 0.5) continue;
      ctx.fillRect(...toRadar(circle.x, circle.z), 2.2, 2.2);
    }
  }
  // 路线：细的亮线加一层暖色
  if (route && route.points.length > 1) {
    for (const [color, width] of [
      ["rgba(255,179,122,.28)", 7],
      [WARM, 2.6],
    ]) {
      ((ctx.strokeStyle = color), (ctx.lineWidth = width), (ctx.lineJoin = "round"), ctx.beginPath());
      route.points.forEach((point, i) =>
        i ? ctx.lineTo(...toRadar(point.x, point.z)) : ctx.moveTo(...toRadar(point.x, point.z))
      );
      ctx.stroke();
    }
    const turn = guidance.turn;
    if (turn) {
      const [x, y] = toRadar(turn.at.x, turn.at.z);
      ((ctx.strokeStyle = PAPER), (ctx.lineWidth = 2), ctx.beginPath());
      (ctx.arc(x, y, 7, 0, TAU), ctx.stroke());
    }
  }
  // 点位与信标
  for (const site of getMapSites()) {
    const done = isSiteDone(site);
    if (!revealed && site.kind !== "beacon") continue; // 区域没展开：点位还看不见，只有信标有信号
    const [x, y] = toRadar(site.x, site.z);
    const dx = x - center;
    const dy = y - center;
    const distance = Math.hypot(dx, dy);
    const limit = radius - 14;
    const clamped = distance > limit;
    const px = clamped ? center + (dx / distance) * limit : x;
    const py = clamped ? center + (dy / distance) * limit : y;
    const isTarget = exploration.routeTargetId === site.id;
    if (isTarget) {
      const pulse = 9 + Math.sin(performance.now() / 260) * 1.6;
      ((ctx.strokeStyle = "rgba(255,179,122,.55)"),
        (ctx.lineWidth = 2),
        ctx.beginPath(),
        ctx.arc(px, py, pulse + 3, 0, TAU),
        ctx.stroke());
    }
    ctx.save();
    (ctx.translate(px, py),
      drawSiteGlyph(
        ctx,
        site,
        site.kind === "beacon" ? 8 : 5.5,
        siteStyle(site, { done, target: isTarget, unknown: !1, scale: 1.1 })
      ));
    ctx.restore();
    // 没点亮的信标：一个一闪一闪的信号
    if (site.kind === "beacon" && !done) {
      const pulse = (Math.sin(performance.now() / 380) + 1) / 2;
      ((ctx.strokeStyle = `rgba(255,120,80,${0.55 - pulse * 0.45})`),
        (ctx.lineWidth = 2),
        ctx.beginPath(),
        ctx.arc(px, py, 9 + pulse * 11, 0, TAU),
        ctx.stroke());
    }
  }
  ctx.restore();
  // 雷达上方的一行：下一个转弯，或者直达。路程都从车在路线上的位置算起。
  const turn = guidance?.turn;
  const remaining = guidance ? guidance.remaining : 0;
  const text = route
    ? turn
      ? `NAV&nbsp;&nbsp;<b>${Math.round(turn.distance)} m</b>&nbsp;后${turn.direction === "left" ? "左" : "右"}转&nbsp;&nbsp;·&nbsp;&nbsp;剩余 ${(remaining / 1e3).toFixed(2)} km`
      : `NAV&nbsp;&nbsp;直达&nbsp;&nbsp;·&nbsp;&nbsp;剩余 <b>${(remaining / 1e3).toFixed(2)} km</b>`
    : "";
  if (text !== mapUi.navText && dom.hud) {
    const el = dom.hud.querySelector("#nav-turn");
    if (el) ((el.innerHTML = text), (mapUi.navText = text));
  }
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

function openMapOverlay({ reveal = !1 } = {}) {
  if (reveal && saveSystem.progress) {
    const lit = getMapSites().find((site) => site.kind === "beacon" && isSiteDone(site));
    ((mapUi.reveal = 0), (mapUi.revealFrom = lit ? [lit.x, lit.z] : null), (mapUi.revealStartedAt = performance.now()));
  } else mapUi.reveal = 1;
  toggleMapOverlay(!0);
}

function closeMapOverlay() {
  toggleMapOverlay(!1);
}

// 点地图：点在一处点位 26 像素以内，就把它设成目标。
function onMapClick(event) {
  const rect = mapUi.canvas.getBoundingClientRect();
  const px = ((event.clientX - rect.left) / rect.width) * MAP_SHEET.width;
  const py = ((event.clientY - rect.top) / rect.height) * MAP_SHEET.height;
  const revealed = isRegionRevealed("tundra");
  let best = null;
  for (const site of getMapSites()) {
    if (!revealed && site.kind !== "beacon") continue;
    const [x, y] = toSheet(site.x, site.z);
    const distance = Math.hypot(x - px, y - py);
    if (distance < 30 && (!best || distance < best.distance)) best = { site, distance };
  }
  if (!best) return;
  (audio?.click(), (mapUi.pinnedId = best.site.id), refreshObjective(), updateRoute(), drawMapOverlay());
}

// 画整张地图。展开的地方是图纸，没展开的是相纸；显影从信标那儿一圈圈往外扩。
function drawMapOverlay() {
  const ctx = mapUi.ctx;
  const progress = saveSystem.progress;
  if (!ctx || !progress || !vehicle) return;
  mapUi.lastDrawAt = performance.now();
  const now = mapUi.lastDrawAt;
  if (mapUi.reveal < 1) {
    mapUi.reveal = Math.min(1, (now - mapUi.revealStartedAt) / (MAP_REVEAL_SECONDS * 1e3));
  }
  const revealed = isRegionRevealed("tundra");
  const reveal = smootherstep(mapUi.reveal);
  ctx.clearRect(0, 0, MAP_SHEET.width, MAP_SHEET.height);
  ctx.drawImage(mapUi.darkPaper, 0, 0);
  // 已经显影的范围：信标展开 → 整张图；没信标 → 只有出发点周围
  const startPx = toSheet(START_ZONE.x, START_ZONE.z);
  ctx.save();
  ctx.beginPath();
  if (revealed) {
    const from = mapUi.revealFrom ? toSheet(mapUi.revealFrom[0], mapUi.revealFrom[1]) : startPx;
    ctx.arc(from[0], from[1], reveal * 1700, 0, TAU);
  } else ctx.arc(startPx[0], startPx[1], START_ZONE.radius * mapScale(), 0, TAU);
  ctx.clip();
  drawMapSheet(ctx, revealed);
  ctx.restore();
  // 没展开的部分写一行字
  if (!revealed) {
    const beacon = getMapSites().find((site) => site.kind === "beacon");
    const [bx, by] = beacon ? toSheet(beacon.x, beacon.z) : [MAP_SHEET.width / 2, 0];
    const angle = Math.atan2(by - startPx[1], bx - startPx[0]);
    const edge = [
      startPx[0] + Math.cos(angle) * START_ZONE.radius * mapScale(),
      startPx[1] + Math.sin(angle) * START_ZONE.radius * mapScale(),
    ];
    // 从车指向信标的虚线，到显影的边缘为止
    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = "rgba(255,179,122,.6)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(...toSheet(vehicle.x, vehicle.z));
    ctx.lineTo(...edge);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = WARM;
    ctx.font = "700 20px Manrope, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("?", edge[0] + Math.cos(angle) * 20, edge[1] + Math.sin(angle) * 20);
    const mid = MAP_SHEET.height * 0.58;
    ctx.fillStyle = "rgba(244,240,231,.72)";
    ctx.font = '300 42px "Noto Serif SC", serif';
    ctx.fillText("尚未显影", MAP_SHEET.width / 2, mid);
    ctx.fillStyle = "rgba(244,240,231,.46)";
    ctx.font = "600 14px Manrope, sans-serif";
    ctx.fillText("U N D E V E L O P E D", MAP_SHEET.width / 2, mid + 44);
    ctx.fillStyle = "rgba(244,240,231,.6)";
    ctx.font = '300 21px "Noto Serif SC", serif';
    ctx.fillText("雷达上那个一闪一闪的信号，就是极光信标。", MAP_SHEET.width / 2, mid + 92);
  }
  drawMapChrome(ctx, revealed);
  drawMapPanel(revealed);
}

// 图纸上的内容：网格、冻河、老路、障碍、区域边框、点位、路线、车。
function drawMapSheet(ctx, revealed) {
  const s = mapScale();
  const now = performance.now();
  ctx.drawImage(mapUi.paper, 0, 0);
  // 经纬网格：每 256 米一格
  ctx.strokeStyle = "rgba(40,70,90,.2)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = 0; gx <= MAP_SHEET.width; gx += 128) {
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, MAP_SHEET.height);
  }
  for (let gy = 0; gy <= MAP_SHEET.height; gy += 128) {
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(MAP_SHEET.width, gy + 0.5);
  }
  ctx.stroke();
  // 冻河：西岸画下去，东岸画回来，围成一条带子
  ctx.fillStyle = "rgba(70,130,160,.42)";
  ctx.beginPath();
  for (let z = TUNDRA_BOUNDS.z0; z <= TUNDRA_BOUNDS.z1 + 0.01; z += 16) {
    const [x, y] = toSheet(channelCenter(z) + channelWidth(z), z);
    if (z === TUNDRA_BOUNDS.z0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let z = TUNDRA_BOUNDS.z1; z >= TUNDRA_BOUNDS.z0 - 0.01; z -= 16)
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
  // 区域边框
  ctx.strokeStyle = "rgba(20,40,55,.55)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, MAP_SHEET.width - 2, MAP_SHEET.height - 2);
  // 路线：一层宽的淡光加一条实线
  const route = exploration.route;
  if (route && route.points.length > 1) {
    for (const [color, width] of [
      ["rgba(255,140,70,.25)", 10],
      [WARM, 3.4],
    ]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      route.points.forEach((point, i) =>
        i ? ctx.lineTo(...toSheet(point.x, point.z)) : ctx.moveTo(...toSheet(point.x, point.z))
      );
      ctx.stroke();
    }
  }
  // 点位与信标
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (const site of getMapSites()) {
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
    // 只显影了出发点周围一小圈的时候，名字会被显影的边缘截断：写不全的就先不写
    ctx.font = '500 23px "Noto Serif SC", serif';
    let label = ctx.measureText(site.cn).width;
    ctx.font = "600 12.5px Manrope, sans-serif";
    label = Math.max(label, ctx.measureText(site.en).width);
    const [startX, startY] = toSheet(START_ZONE.x, START_ZONE.z);
    if (revealed || Math.hypot(x + 30 + label - startX, y - startY) <= START_ZONE.radius * mapScale()) {
      ctx.font = '500 23px "Noto Serif SC", serif';
      ctx.fillStyle = "rgba(18,34,46,.96)";
      ctx.fillText(site.cn, x + 26, y + 1);
      ctx.font = "600 12.5px Manrope, sans-serif";
      ctx.fillStyle = "rgba(40,56,68,.8)";
      ctx.fillText(site.en, x + 26, y + 22);
    }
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

// 图纸外的装饰：指北针、图名。展开前后都有。
function drawMapChrome(ctx, revealed) {
  const ink = revealed ? "rgba(40,56,68," : "rgba(244,240,231,";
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
  ctx.fillText("冰原冻河", 36, 78);
  ctx.font = "600 13.5px Manrope, sans-serif";
  ctx.fillStyle = `${ink}.62)`;
  ctx.fillText("FROZEN TUNDRA   ·   ICE CHART No. 01   ·   78°13′N 15°39′E", 38, 108);
  ctx.fillText(revealed ? "极光信标已点亮 · 区域已展开" : "只有出发点附近显影 · 点亮极光信标，展开这片区域", 38, 132);
  ctx.font = '300 19px "Noto Serif SC", serif';
  ctx.fillStyle = `${ink}.55)`;
  ctx.fillText("图上每格 256 米。带橙色的那条线，是雷达给你算的路线。", 38, 166);
}

// 右边的面板：点位清单。点一行就把那处点位设成目标。
function drawMapPanel(revealed) {
  const sites = getMapSites();
  const sub = mapUi.overlay.querySelector("#map-sub");
  const progress = saveSystem.progress;
  if (sub)
    sub.textContent = revealed
      ? "点亮信标后，这片区域的轮廓和打卡点都显影了。打卡过的点，周围 500 米的老路和障碍也画了上来。"
      : "这张图还没显影。雷达上那个一闪一闪的信号，就是极光信标。开过去，点亮它。";
  let html = "";
  for (const site of sites) {
    const done = isSiteDone(site);
    if (!revealed && site.kind !== "beacon") continue;
    const isTarget = exploration.routeTargetId === site.id;
    const type = site.kind === "beacon" ? "极光信标" : POINT_TYPES[site.pointType].cn;
    const distance = Math.round(Math.hypot(site.x - vehicle.x, site.z - vehicle.z));
    const meta = done ? (site.kind === "beacon" ? "已点亮" : "已打卡") : `${(distance / 1e3).toFixed(2)} km`;
    html += `<button type="button" class="map-row${isTarget ? " target" : ""}${done ? " done" : ""}" data-site="${site.id}"><canvas width="44" height="44"></canvas><span class="name"><b>${site.cn}</b><span>${site.en}&nbsp;&nbsp;·&nbsp;&nbsp;${type}</span></span><span class="meta">${meta}</span></button>`;
  }
  if (mapUi.listEl.innerHTML !== html) {
    mapUi.listEl.innerHTML = html;
    for (const row of mapUi.listEl.querySelectorAll(".map-row")) {
      const site = sites.find((s) => s.id === row.dataset.site);
      const icon = row.querySelector("canvas").getContext("2d");
      (icon.translate(22, 22),
        drawSiteGlyph(
          icon,
          site,
          site.kind === "beacon" ? 13 : 9,
          siteStyle(site, { done: isSiteDone(site), target: !1, unknown: !1, scale: 2.4 })
        ));
      row.addEventListener(
        "click",
        () => (audio?.click(), (mapUi.pinnedId = site.id), refreshObjective(), updateRoute(), drawMapOverlay())
      );
    }
  }
  // 面板下面那句提示，跟着显影状态换
  if (mapUi.hintEl && mapUi.hintFor !== revealed) {
    ((mapUi.hintFor = revealed),
      (mapUi.hintEl.textContent = revealed
        ? "点一处打卡点，罗盘和雷达就把它当成目标。"
        : "开着车，看着罗盘上的暖色箭头走。信标的塔很远就能看见。"));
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
  drawMinimapBase();
  if (exploreEnabled) drawRadarOverlay();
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
  if (mapUi.open && saveSystem.progress) {
    // 显影过程中、或者隔一会儿，重画一次（车会动）
    if (mapUi.reveal < 1 || time - mapUi.lastDrawAt > 400) drawMapOverlay();
  }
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

// 目标一换就马上算一遍路线（只要一毫秒），地图开着的时候也画得出来。
const setRouteTargetBase = setRouteTarget;
setRouteTarget = function (siteId) {
  const before = exploration.routeTargetId;
  setRouteTargetBase(siteId);
  if (before !== siteId && exploration.nav && vehicle) updateRoute();
};
