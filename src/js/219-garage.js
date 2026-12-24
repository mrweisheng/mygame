// [游戏代码] 阶段 3 车库 / 商店：购买配件、装备轮胎、绞盘重复件购买与合成升阶
//
// 规则全部走 211-progression.js（buyPart / equipPart / mergePart），存档与提示走 212。
// 入口：驾驶时按 K，或点 HUD 右上角的整备按钮。样式沿用 216 的地图面板与 injectStyle。

const garageUi = { open: false, overlay: null, listEl: null, coinEl: null, lastHtml: "" };

function garageProgress() {
  return typeof saveSystem !== "undefined" ? saveSystem.progress : null;
}

function renderGarage() {
  if (!garageUi.open || !garageProgress()) return;
  const progress = saveSystem.progress;
  const tier = getWinchTier(progress);
  const stock = progress.parts.winch || { 1: 0, 2: 0, 3: 0 };
  if (garageUi.coinEl) garageUi.coinEl.textContent = `◈ ${progress.coins} 金币`;
  let html = "";
  for (const part of PARTS) {
    const owned = progress.parts.owned.includes(part.id);
    const isWinch = part.kind === "winch";
    const equipped =
      part.kind === "tires"
        ? progress.parts.tires === part.id
        : part.kind === "snorkel"
          ? !!progress.parts.snorkel
          : isWinch && tier > 0;
    const price = part.price ? `${part.price} 金币` : "标配";
    let meta = isWinch
      ? tier > 0
        ? `已拥有 · Lv${tier}（射程 ${driveTuning.winchReach[tier]} m）`
        : "未拥有 · 射程 10 m 起步"
      : equipped
        ? "已装备"
        : owned
          ? "已拥有"
          : price;
    let buttons = "";
    if (isWinch) {
      if (tier < 3) buttons += `<button type="button" class="garage-btn" data-buy="${part.id}">购买一件 · ${part.price} 金币</button>`;
      for (const from of [1, 2]) {
        if (stock[from] >= 2 && !stock[3])
          buttons += `<button type="button" class="garage-btn primary" data-merge="${from}">合成 Lv${from}→Lv${from + 1}</button>`;
      }
      if (tier > 0)
        meta += ` · 库存 ${stock[1]} / ${stock[2]} / ${stock[3]}`;
    } else if (!owned) {
      buttons += `<button type="button" class="garage-btn" data-buy="${part.id}">购买 · ${part.price} 金币</button>`;
    } else if (!equipped) {
      buttons += `<button type="button" class="garage-btn primary" data-equip="${part.id}">装备</button>`;
    }
    html += `<div class="garage-row${equipped ? " active" : ""}">
      <div class="garage-main"><b>${part.cn}</b><span>${part.en} · ${price}</span><p>${part.desc}</p></div>
      <div class="garage-side"><em>${meta}</em><div class="garage-actions">${buttons}</div></div>
    </div>`;
  }
  if (garageUi.lastHtml !== html) {
    garageUi.listEl.innerHTML = html;
    garageUi.lastHtml = html;
    for (const button of garageUi.listEl.querySelectorAll("button")) {
      button.addEventListener("click", () => {
        audio?.click();
        if (button.dataset.buy) {
          const result = runProgress((p) => buyPart(p, button.dataset.buy));
          if (result.error) showToast(result.error);
        } else if (button.dataset.equip) {
          const result = runProgress((p) => equipPart(p, button.dataset.equip));
          if (result.error) showToast(result.error);
        } else if (button.dataset.merge) {
          const result = runProgress((p) => mergePart(p, "winch", Number(button.dataset.merge)));
          if (result.error) showToast(result.error);
          else showToast(`绞盘已升级 · Lv${getWinchTier(saveSystem.progress)}`);
        }
        renderGarage();
      });
    }
  }
}

function openGarage() {
  if (!garageUi.overlay || !garageProgress() || garageUi.open) return;
  garageUi.open = true;
  garageUi.lastHtml = "";
  vehicle?.clearInput();
  garageUi.overlay.classList.add("show");
  renderGarage();
}
function closeGarage() {
  if (!garageUi.open) return;
  garageUi.open = false;
  garageUi.overlay.classList.remove("show");
}
function toggleGarage() {
  if (garageUi.open) closeGarage();
  else openGarage();
}

function installGarage() {
  if (garageUi.overlay || !dom.hud) return;
  injectStyle(`
.garage-overlay { position: fixed; inset: 0; z-index: 72; display: flex; align-items: center; justify-content: center; padding: 24px; background: rgba(2,6,10,.66); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); opacity: 0; visibility: hidden; pointer-events: none; transition: opacity .35s ease, visibility 0s linear .35s; }
.garage-overlay.show { opacity: 1; visibility: visible; pointer-events: auto; transition: opacity .35s ease, visibility 0s; }
.garage-panel { width: min(760px, 92vw); max-height: 86vh; display: flex; flex-direction: column; padding: 24px 26px 18px; border: 1px solid rgba(255,255,255,.16); border-radius: 22px; background: linear-gradient(155deg, rgba(14,26,35,.97), rgba(7,13,19,.96)); box-shadow: 0 40px 100px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.08); }
.garage-head { display: flex; align-items: baseline; gap: 12px; }
.garage-head b { font-family: var(--serif); font-weight: 300; font-size: 26px; letter-spacing: .1em; color: #fffaf2; }
.garage-head span { font-size: 9.5px; font-weight: 600; letter-spacing: .22em; color: rgba(255,250,242,.45); }
.garage-coin { margin-left: auto; color: var(--warm); font-size: 12px; font-weight: 600; letter-spacing: .08em; }
.garage-list { margin-top: 14px; overflow: auto; border-top: 1px solid rgba(255,255,255,.08); }
.garage-row { display: flex; gap: 14px; align-items: flex-start; padding: 12px 4px; border-bottom: 1px solid rgba(255,255,255,.07); }
.garage-row.active { background: rgba(255,179,122,.06); }
.garage-main { flex: 1; min-width: 0; }
.garage-main b { font-family: var(--serif); font-weight: 500; font-size: 16px; letter-spacing: .06em; color: rgba(255,250,242,.94); }
.garage-main span { margin-left: 8px; font-size: 9px; font-weight: 600; letter-spacing: .16em; color: rgba(255,250,242,.4); }
.garage-main p { margin: 4px 0 0; font-size: 11px; line-height: 1.7; color: rgba(255,250,242,.56); }
.garage-side { flex: none; text-align: right; }
.garage-side em { display: block; font-style: normal; font-size: 10.5px; letter-spacing: .04em; color: rgba(255,250,242,.68); }
.garage-actions { margin-top: 7px; display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
.garage-btn { padding: 6px 11px; border: 1px solid rgba(255,255,255,.16); border-radius: 999px; background: rgba(255,255,255,.04); font-family: var(--sans); font-size: 10px; font-weight: 600; letter-spacing: .06em; color: rgba(255,250,242,.82); cursor: pointer; }
.garage-btn:hover { border-color: rgba(255,185,135,.58); background: rgba(255,179,122,.1); }
.garage-btn.primary { border-color: rgba(255,179,122,.55); color: var(--warm); }
.garage-foot { margin-top: 12px; font-size: 11px; letter-spacing: .06em; color: rgba(255,250,242,.45); }
.garage-foot kbd { margin: 0 3px; }
`);
  const overlay = document.createElement("div");
  overlay.id = "garage-overlay";
  overlay.className = "garage-overlay";
  overlay.innerHTML = `<div class="garage-panel" role="dialog" aria-modal="true" aria-label="车库">
    <div class="garage-head"><b>车库</b><span>GARAGE&nbsp;&nbsp;·&nbsp;&nbsp;整备单</span><span class="garage-coin" id="garage-coin"></span></div>
    <div class="garage-list" id="garage-list"></div>
    <div class="garage-foot"><kbd>K</kbd> / <kbd>Esc</kbd> 收起　·　重复配件可合成：2×Lv1→Lv2，2×Lv2→Lv3</div>
  </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) closeGarage();
  });
  garageUi.overlay = overlay;
  garageUi.listEl = overlay.querySelector("#garage-list");
  garageUi.coinEl = overlay.querySelector("#garage-coin");
  const actions = dom.hud.querySelector(".hud-actions");
  if (actions) {
    const button = document.createElement("button");
    button.id = "btnGarage";
    button.className = "icon-btn";
    button.type = "button";
    button.title = "车库 (K)";
    button.setAttribute("aria-label", "车库");
    button.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none"><path d="M4 14.5L6 8h12l2 6.5v4.5H4v-4.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M4 14.5h16M8 19v1.5M16 19v1.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="8.2" cy="16.8" r="1.1" fill="currentColor"/><circle cx="15.8" cy="16.8" r="1.1" fill="currentColor"/></svg><kbd>K</kbd>';
    button.addEventListener("click", (event) => (event.preventDefault(), audio?.start(), audio?.click(), toggleGarage()));
    actions.appendChild(button);
  }
  const helpCol = dom.help?.querySelector(".help-grid .help-col:last-child");
  if (helpCol)
    helpCol.insertAdjacentHTML(
      "beforeend",
      '<div class="keyrow"><div><kbd>K</kbd></div><span>车库：买配件、换胎、合成绞盘</span></div>'
    );
  else if (dom.help) {
    const grid = dom.help.querySelector(".help-grid");
    if (grid)
      grid.insertAdjacentHTML(
        "beforeend",
        '<div class="help-col"><h3>整备</h3><div class="keyrow"><div><kbd>K</kbd></div><span>车库：买配件、换胎、合成绞盘</span></div><div class="keyrow"><div><kbd>Q</kbd></div><span>低速 / 高速档</span></div><div class="keyrow"><div><kbd>F</kbd> / <kbd>G</kbd></div><span>绞盘收缆 / 断缆</span></div></div>'
      );
  }
}

const onKeyDownGarageBase = onKeyDown;
onKeyDown = function (event) {
  if (exploreEnabled && garageUi.open) {
    if (!event.repeat && (event.code === "Escape" || event.code === "KeyK")) {
      event.preventDefault();
      closeGarage();
    } else if (event.code !== "Escape") event.preventDefault();
    return;
  }
  if (
    exploreEnabled &&
    !event.repeat &&
    event.code === "KeyK" &&
    gameState === "drive" &&
    saveSystem.progress &&
    !helpOpen &&
    !finaleOpen &&
    !exploration.ceremony &&
    !(typeof mapOverlayOpen === "function" && mapOverlayOpen()) &&
    !(typeof saveMenu !== "undefined" && saveMenu.open)
  ) {
    event.preventDefault();
    audio?.click();
    toggleGarage();
    return;
  }
  onKeyDownGarageBase(event);
};

const runFrameWithGarageBase = mainLoop;
mainLoop = function (time) {
  if (garageUi.open && vehicle) vehicle.clearInput();
  runFrameWithGarageBase(time);
  if (garageUi.open) renderGarage();
};

const bootWithGarageBase = boot;
boot = async function () {
  await bootWithGarageBase();
  if (exploreEnabled) installGarage();
};

const createDebugApiWithGarage = createDebugApi;
createDebugApi = function () {
  const api = createDebugApiWithGarage();
  if (!exploreEnabled) return api;
  return Object.assign(api, {
    garage: {
      open: openGarage,
      close: closeGarage,
      isOpen: () => garageUi.open,
    },
  });
};

// 双击画面：镜头回到车后（方便逛风景后快速复位）。
canvas.addEventListener("dblclick", () => {
  if (gameState !== "drive" || !cameraRig) return;
  cameraRig.orbitYaw = 0;
  cameraRig.orbitPitch = 0;
  cameraRig.zoom = 1;
  cameraRig.orbitIdle = 0;
});

// ---- 途中委托（每区 3 个，初版只放冰原区的 3 个：2 拖车回营地 + 1 物资送达） ----
// 靠近 60 m 触发可选接受；接了不能放弃、不计时、可无限期搁置；同时最多 1 个进行中。
// 拖车：靠近抛锚车按 E 挂 8 m 拖绳，拖到目标点 15 m 内且停稳即完成；送货：取货后送到目标点按 E 卸货。

const encounterDefs = [
  { id: "enc-tow-supply", region: "tundra", kind: "tow", label: "拖车回营地", cn: "雪沟里的补给车", x: 18, z: 300, targetX: 0, targetZ: 34, reward: 80 },
  { id: "enc-delivery-battery", region: "tundra", kind: "delivery", label: "物资送达", cn: "遗失的气象电池", x: 72, z: 560, targetX: 16, targetZ: 648, reward: 60 },
  { id: "enc-tow-expedition", region: "tundra", kind: "tow", label: "拖车回营地", cn: "抛锚的勘探车", x: 24, z: 930, targetX: -30, targetZ: 480, reward: 80 },
  // 山地冰川
  { id: "enc-tow-glacier-1", region: "glacier", kind: "tow", label: "拖车回营地", cn: "冰裂缝边的勘探车", x: 260, z: 2880, targetX: 60, targetZ: 2790, reward: 80 },
  { id: "enc-delivery-glacier", region: "glacier", kind: "delivery", label: "物资送达", cn: "缆车站的备用齿轮", x: -320, z: 3360, targetX: 160, targetZ: 3420, reward: 60 },
  { id: "enc-tow-glacier-2", region: "glacier", kind: "tow", label: "拖车回营地", cn: "雪坡上的气象车", x: 480, z: 3720, targetX: 120, targetZ: 3860, reward: 80 },
  // 砂砾平原
  { id: "enc-tow-plains-1", region: "plains", kind: "tow", label: "拖车回营地", cn: "沙丘里陷车的补给车", x: -2100, z: 260, targetX: -2100, targetZ: 700, reward: 80 },
  { id: "enc-delivery-plains", region: "plains", kind: "delivery", label: "物资送达", cn: "古营地的蓄电池", x: -1680, z: 980, targetX: -2200, targetZ: 1120, reward: 60 },
  { id: "enc-tow-plains-2", region: "plains", kind: "tow", label: "拖车回营地", cn: "干河床上的矿斗车", x: -2720, z: 1560, targetX: -2760, targetZ: 1900, reward: 80 },
];
const encounterState = {
  active: null,
  offerId: null,
  ignored: new Set(),
  props: new Map(),
  markers: new Map(),
  rope: null,
  attached: false,
  cargo: false,
  offerEl: null,
  titleEl: null,
  descEl: null,
  statusEl: null,
  lastStatus: "",
  lastTickAt: 0,
};

function encounterProp(def) {
  let prop = encounterState.props.get(def.id);
  if (prop) return prop;
  const group = new Group();
  const b = new MeshBuilder();
  const body = new MeshStandardMaterial({ color: 0x8a4a3a, roughness: 0.56, metalness: 0.18 });
  const cab = new MeshStandardMaterial({ color: 0xc9d2d6, roughness: 0.45, metalness: 0.2 });
  const dark = new MeshStandardMaterial({ color: 0x1a1e22, roughness: 0.8 });
  const crate = new MeshStandardMaterial({ color: 0x7b8790, roughness: 0.66, metalness: 0.28 });
  const snow = new MeshStandardMaterial({ color: 0xe8eff3, roughness: 0.86 });
  if (def.kind === "tow") {
    // 一辆半埋在雪里的拖车：车身、驾驶室、货厢、雪堆
    b.box(4.2, 1.05, 1.9, body, 0, 1.0, 0, { r: 0.12 });
    b.box(1.55, 1.15, 1.75, cab, 1.65, 1.5, 0, { r: 0.14 });
    b.box(0.25, 0.4, 2.0, dark, 2.55, 0.72, 0, { r: 0.04 });
    b.box(1.9, 0.95, 1.85, body, -1.15, 1.45, 0, { r: 0.08 });
    for (const wx of [1.6, -1.4]) for (const wz of [-0.98, 0.98]) b.box(0.85, 0.85, 0.34, dark, wx, 0.48, wz, { r: 0.1 });
    b.box(3.6, 0.28, 1.6, snow, -0.1, 1.86, 0, { r: 0.1 });
  } else {
    // 货箱与一面小旗
    b.box(1.15, 0.85, 0.95, crate, 0, 0.45, 0, { r: 0.06 });
    b.box(0.96, 0.08, 0.8, dark, 0, 0.93, 0, { r: 0.02 });
    b.cyl(0.045, 0.045, 2.1, dark, 0.9, 1.05, 0, { seg: 6 });
    b.box(0.5, 0.3, 0.04, body, 1.16, 1.86, 0, { r: 0.02 });
  }
  b.finalize(group, { name: "encounter-" + def.id, castShadow: true, receiveShadow: true });
  group.position.set(def.x, terrain.heightAt(def.x, def.z), def.z);
  scene.add(group);
  encounterState.props.set(def.id, group);
  // 目标点的小旗标记
  const marker = new Group();
  const mb = new MeshBuilder();
  mb.cyl(0.07, 0.09, 3.2, dark, 0, 1.6, 0, { seg: 8 });
  mb.box(0.9, 0.12, 0.34, body, 0.45, 2.8, 0, { r: 0.02 });
  mb.finalize(marker, { name: "encounter-target-" + def.id, castShadow: true, receiveShadow: false });
  marker.position.set(def.targetX, terrain.heightAt(def.targetX, def.targetZ), def.targetZ);
  scene.add(marker);
  encounterState.markers.set(def.id, marker);
  return group;
}

function encounterInstallUi() {
  if (encounterState.offerEl || !dom.hud) return;
  injectStyle(`
#encounter-offer, #encounter-status { position: fixed; z-index: 30; font-family: var(--sans); opacity: 0; visibility: hidden; transition: opacity .3s ease, transform .35s var(--ease-out), visibility 0s linear .3s; }
#encounter-offer { left: 50%; bottom: clamp(146px, 18vh, 182px); transform: translate(-50%, 8px); display: flex; align-items: center; gap: 18px; max-width: min(680px, 90vw); padding: 12px 16px 12px 20px; border: 1px solid rgba(255,179,122,.5); border-radius: 16px; background: rgba(6,13,19,.82); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); color: rgba(255,250,242,.92); }
#encounter-offer.show { opacity: 1; visibility: visible; transform: translate(-50%, 0); transition: opacity .3s ease, transform .35s var(--ease-out), visibility 0s; }
.enc-main b { display: block; font-family: var(--serif); font-size: 16px; font-weight: 500; letter-spacing: .08em; color: #fffaf2; }
.enc-main span { display: block; margin-top: 3px; font-size: 10.5px; line-height: 1.6; letter-spacing: .04em; color: rgba(255,250,242,.6); }
.enc-actions { display: flex; gap: 8px; flex: none; }
.enc-btn { padding: 7px 13px; border: 1px solid rgba(255,255,255,.16); border-radius: 999px; background: rgba(255,255,255,.05); color: rgba(255,250,242,.86); font-family: var(--sans); font-size: 11px; font-weight: 600; letter-spacing: .06em; cursor: pointer; }
.enc-btn.primary { border-color: rgba(255,179,122,.62); color: var(--warm); }
.enc-btn kbd { margin-right: 3px; }
#encounter-status { left: 50%; top: clamp(84px, 11vh, 112px); transform: translate(-50%, -8px); max-width: min(620px, 86vw); padding: 7px 16px; border-radius: 999px; border: 1px solid rgba(255,255,255,.16); background: rgba(6,13,19,.7); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); font-size: 11px; letter-spacing: .07em; color: rgba(255,250,242,.8); text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#encounter-status.show { opacity: 1; visibility: visible; transform: translate(-50%, 0); transition: opacity .3s ease, transform .35s var(--ease-out), visibility 0s; }
#encounter-status b { color: var(--warm); font-weight: 600; }
`);
  const offer = document.createElement("div");
  offer.id = "encounter-offer";
  offer.innerHTML = `<div class="enc-main"><b id="enc-title"></b><span id="enc-desc"></span></div><div class="enc-actions"><button type="button" class="enc-btn primary" id="enc-accept"><kbd>E</kbd> 接受</button><button type="button" class="enc-btn" id="enc-ignore">先不管</button></div>`;
  document.body.appendChild(offer);
  const status = document.createElement("div");
  status.id = "encounter-status";
  document.body.appendChild(status);
  encounterState.offerEl = offer;
  encounterState.titleEl = offer.querySelector("#enc-title");
  encounterState.descEl = offer.querySelector("#enc-desc");
  encounterState.statusEl = status;
  offer.querySelector("#enc-accept").addEventListener("click", () => {
    if (encounterState.offerId) encounterAccept(encounterState.offerId);
  });
  offer.querySelector("#enc-ignore").addEventListener("click", () => {
    if (encounterState.offerId) encounterState.ignored.add(encounterState.offerId);
    encounterShowOffer(null);
  });
}

function encounterShowOffer(id) {
  if (encounterState.offerId === id) return;
  encounterState.offerId = id;
  if (!encounterState.offerEl) return;
  if (!id) {
    encounterState.offerEl.classList.remove("show");
    return;
  }
  const def = encounterDefs.find((d) => d.id === id);
  if (!def) return;
  encounterState.titleEl.textContent = `路旁遇险 · ${def.cn}`;
  encounterState.descEl.textContent = `${def.label} · 完成可得 ${def.reward} 金币（可选接受，接了不会计时）`;
  encounterState.offerEl.classList.add("show");
}

function encounterStatus(text) {
  if (!encounterState.statusEl || encounterState.lastStatus === text) return;
  encounterState.lastStatus = text;
  encounterState.statusEl.innerHTML = text || "";
  encounterState.statusEl.classList.toggle("show", !!text);
}

function encounterAccept(id) {
  const def = encounterDefs.find((d) => d.id === id);
  if (!def || !saveSystem.progress) return false;
  const result = runProgress((p) => acceptCommission(p, id));
  if (result.error) {
    showToast(result.error);
    return false;
  }
  encounterShowOffer(null);
  encounterSetActive(def);
  showToast(`已接受委托 · ${def.label}`, 2600);
  return true;
}

function encounterSetActive(def) {
  encounterState.active = def;
  encounterState.attached = false;
  encounterState.cargo = false;
  encounterState.lastStatus = "";
  if (def) {
    const prop = encounterProp(def);
    prop.visible = true;
    if (def.kind === "tow") {
      prop.position.set(def.x, terrain.heightAt(def.x, def.z), def.z);
    }
  }
  if (encounterState.rope) encounterState.rope.visible = false;
}

function encounterComplete(def) {
  const result = runProgress((p) => completeCommission(p, def.id, def.reward));
  if (result.error) {
    showToast(result.error);
    return;
  }
  encounterStatus("");
  encounterState.active = null;
  encounterState.attached = false;
  encounterState.cargo = false;
  if (encounterState.rope) encounterState.rope.visible = false;
  const prop = encounterState.props.get(def.id);
  if (prop) prop.visible = false;
}

function encounterEnsureRope() {
  if (encounterState.rope) return encounterState.rope;
  const mesh = new Mesh(
    new CylinderGeometry(0.035, 0.035, 1, 5, 1),
    new MeshBasicMaterial({ color: 0x2f3438 })
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  encounterState.rope = mesh;
  return mesh;
}

function encounterSetRope(ax, az, bx, bz) {
  const rope = encounterEnsureRope();
  const ay = terrain.heightAt(ax, az) + 0.9;
  const by = terrain.heightAt(bx, bz) + 1.05;
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.max(0.01, Math.hypot(dx, dy, dz));
  rope.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  rope.scale.set(1, len, 1);
  rope.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(dx / len, dy / len, dz / len));
  rope.visible = true;
}

function encounterStatusText(def) {
  const progress = saveSystem.progress;
  const targetDist = Math.round(Math.hypot(vehicle.x - def.targetX, vehicle.z - def.targetZ));
  if (def.kind === "tow") {
    const prop = encounterState.props.get(def.id);
    const carDist = prop ? Math.round(Math.hypot(vehicle.x - prop.position.x, vehicle.z - prop.position.z)) : 0;
    if (!encounterState.attached) return `委托 · ${def.cn}：靠近抛锚车 <b>${carDist} m</b>，按 <b>E</b> 挂拖绳`;
    return `委托 · 拖回营地：目标 <b>${targetDist} m</b>（停稳在旗杆 15 m 内完成）`;
  }
  if (!encounterState.cargo) {
    const prop = encounterState.props.get(def.id);
    const d = prop ? Math.round(Math.hypot(vehicle.x - prop.position.x, vehicle.z - prop.position.z)) : 0;
    return `委托 · ${def.cn}：靠近货箱 <b>${d} m</b>，按 <b>E</b> 装货`;
  }
  return `委托 · 物资送达：目标 <b>${targetDist} m</b>，到旗杆 15 m 内按 <b>E</b> 卸货`;
}

function encounterTick(time) {
  if (!exploreEnabled || !saveSystem.progress || !vehicle) return;
  if (time - encounterState.lastTickAt < 100) return;
  encounterState.lastTickAt = time;
  const progress = saveSystem.progress;
  const tasks = progress.tasks || {};
  // 读档/导入后同步进行中的委托
  if (tasks.active && (!encounterState.active || encounterState.active.id !== tasks.active)) {
    const def = encounterDefs.find((d) => d.id === tasks.active);
    if (def) encounterSetActive(def);
  } else if (!tasks.active && encounterState.active) {
    encounterSetActive(null);
  }
  if (garageUi.open || helpOpen || finaleOpen || exploration.ceremony || (typeof mapOverlayOpen === "function" && mapOverlayOpen())) {
    encounterShowOffer(null);
    return;
  }
  const def = encounterState.active;
  if (!def) {
    encounterStatus("");
    // 找附近可触发的委托（可选接受；忽略后离开再回来仍可接）
    let near = null;
    for (const item of encounterDefs) {
      if ((tasks.completed || []).includes(item.id) || encounterState.ignored.has(item.id)) continue;
      if (Math.hypot(vehicle.x - item.x, vehicle.z - item.z) <= 60) {
        near = item.id;
        break;
      }
    }
    if (!near) encounterState.ignored.clear();
    encounterShowOffer(gameState === "drive" ? near : null);
    return;
  }
  encounterShowOffer(null);
  if (gameState !== "drive") return;
  encounterStatus(encounterStatusText(def));
  if (def.kind === "tow") {
    const prop = encounterState.props.get(def.id);
    if (!prop) return;
    if (encounterState.attached) {
      const rearX = vehicle.x - Math.sin(vehicle.heading) * 2.7;
      const rearZ = vehicle.z - Math.cos(vehicle.heading) * 2.7;
      const dx = rearX - prop.position.x;
      const dz = rearZ - prop.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 8) {
        const pull = Math.min(dist - 8, 8 * 0.1 + Math.abs(vehicle.forwardSpeed) * 0.05);
        prop.position.x += (dx / dist) * pull;
        prop.position.z += (dz / dist) * pull;
        prop.position.y = terrain.heightAt(prop.position.x, prop.position.z);
        prop.rotation.y = Math.atan2(dx, dz);
      }
      encounterSetRope(rearX, rearZ, prop.position.x, prop.position.z);
      if (Math.hypot(prop.position.x - def.targetX, prop.position.z - def.targetZ) <= 15 && Math.abs(vehicle.forwardSpeed) < 2.5) {
        encounterComplete(def);
      }
    } else if (encounterState.rope) encounterState.rope.visible = false;
  } else if (encounterState.cargo) {
    if (Math.hypot(vehicle.x - def.targetX, vehicle.z - def.targetZ) <= 15) {
      encounterStatus(`委托 · 物资送达：到达目标，按 <b>E</b> 卸货`);
    }
  }
}

function encounterKeyAction(code) {
  if (code !== "KeyE" || gameState !== "drive" || !saveSystem.progress) return false;
  if (encounterState.offerId) return encounterAccept(encounterState.offerId);
  const def = encounterState.active;
  if (!def) return false;
  if (def.kind === "tow" && !encounterState.attached) {
    const prop = encounterState.props.get(def.id);
    if (prop && Math.hypot(vehicle.x - prop.position.x, vehicle.z - prop.position.z) <= 8) {
      encounterState.attached = true;
      prop.rotation.y = vehicle.heading;
      showToast("已挂上拖绳 · 拖到目标旗杆", 2400);
      return true;
    }
  } else if (def.kind === "delivery" && !encounterState.cargo) {
    const prop = encounterState.props.get(def.id);
    if (prop && Math.hypot(vehicle.x - prop.position.x, vehicle.z - prop.position.z) <= 7) {
      encounterState.cargo = true;
      prop.visible = false;
      showToast("已装货 · 送到目标点按 E 卸货", 2400);
      return true;
    }
  } else if (def.kind === "delivery" && encounterState.cargo) {
    if (Math.hypot(vehicle.x - def.targetX, vehicle.z - def.targetZ) <= 15) {
      encounterComplete(def);
      return true;
    }
  }
  return false;
}

const onKeyDownEncounterBase = onKeyDown;
onKeyDown = function (event) {
  if (!event.repeat && encounterKeyAction(event.code)) {
    event.preventDefault();
    return;
  }
  onKeyDownEncounterBase(event);
};

const runFrameWithEncounterBase = mainLoop;
mainLoop = function (time) {
  encounterTick(time);
  runFrameWithEncounterBase(time);
};

const bootWithEncounterBase = boot;
boot = async function () {
  await bootWithEncounterBase();
  if (!exploreEnabled) return;
  encounterInstallUi();
  encounterState.active = null;
  encounterState.offerId = null;
  const active = saveSystem.progress?.tasks?.active;
  if (active) {
    const def = encounterDefs.find((d) => d.id === active);
    if (def) encounterSetActive(def);
  }
};

const createDebugApiWithEncounter = createDebugApi;
createDebugApi = function () {
  const api = createDebugApiWithEncounter();
  if (!exploreEnabled) return api;
  return Object.assign(api, {
    encounters: {
      list: () => encounterDefs.map((d) => ({ ...d })),
      active: () => encounterState.active?.id || null,
      offer: () => encounterState.offerId,
      accept: (id) => encounterAccept(id),
      attached: () => encounterState.attached,
      cargo: () => encounterState.cargo,
      complete: (id) => {
        const def = encounterDefs.find((d) => d.id === id);
        if (def) encounterComplete(def);
      },
    },
  });
};

