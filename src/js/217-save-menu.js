// [游戏代码] 存档菜单：三个存档位、导入导出、重新开始
//
// 存读写的逻辑都在 212-save-system.js，这里只管界面：什么时候弹出来、每个存档位显示什么、按钮按下去调谁。
//
// 两个入口：
//   - 驾驶时按 Esc，或者点 HUD 右上角的存档按钮。
//   - 开场画面的右下角（只有空存档位才看得到开场画面：有进度的存档位一进来就直接接着开）。
//
// 样式从代码里加，因为原版的 styles.css 要保持一字不差。面板的底子沿用 216 里地图面板的那一套（.map-panel），
// 这里只写存档菜单自己要的几条。
//
// 换存档位 = 先存一次，再带着 ?slot=N 重新打开页面。读档发生在启动的时候，这样最省事，内存里也永远只有一份进度。

const SAVE_SLOT_COUNT = 3;
const SAVE_SLOT_NAMES = ["存档位一", "存档位二", "存档位三"];
const CONFIRM_SECONDS = 5; // 「再点一次确认」等这么久，过了就恢复成原来的按钮

const saveMenu = {
  open: !1,
  overlay: null,
  subEl: null,
  slotsEl: null,
  fileEl: null,
  slots: null, // 三个存档位现在各是什么样
  armed: null, // 正等着「再点一次确认」的按钮
  disarmAt: 0,
};

// ---- 显示用的文字 ----

function formatPlayTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return "不到 1 分钟";
  if (minutes < 60) return `${minutes} 分钟`;
  return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`;
}

function formatStamp(ms) {
  if (!ms) return "";
  const date = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDistance(meters) {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}

// 一份存档的摘要。和本地服务 /api/saves 给的形状一样。
function summarizeSave(raw) {
  return {
    updatedAt: raw.updatedAt ?? 0,
    playTime: raw.playTime ?? 0,
    distance: raw.distance ?? 0,
    coins: raw.coins ?? 0,
    beacons: Array.isArray(raw.beacons) ? raw.beacons.length : 0,
    checkIns: Array.isArray(raw.checkIns) ? raw.checkIns.length : 0,
  };
}

// ---- 数据 ----

// 三个存档位现在各是什么样。当前这个用内存里的进度（最准，刚打卡的也算）；有没有存过盘听本地服务的，或者看浏览器存储。
async function loadSlots() {
  const backend = saveSystem.backend;
  const live = saveSystem.progress ? summarizeSave(collectProgress()) : null;
  const fresh = !live || (live.distance < 1 && !live.coins && !live.beacons && !live.checkIns);
  let stored = [];
  if (backend === "server") {
    try {
      const response = await fetch("api/saves", { cache: "no-store" });
      const data = await response.json();
      stored = response.ok && data?.ok ? data.slots : [];
    } catch {}
  } else if (backend === "browser") {
    stored = Array.from({ length: SAVE_SLOT_COUNT }, (_, index) => index + 1).map((slot) => {
      try {
        const raw = JSON.parse(localStorage.getItem(browserSaveKey(slot)) || "null");
        return { slot, exists: !!raw && !!raw.player, summary: raw ? summarizeSave(raw) : null };
      } catch {
        return { slot, exists: !1, summary: null };
      }
    });
  }
  const slots = [];
  for (let slot = 1; slot <= SAVE_SLOT_COUNT; slot++) {
    const current = slot === saveSystem.slot;
    const onDisk = stored.find((entry) => entry.slot === slot);
    const summary = current ? live : (onDisk?.summary ?? null);
    // 「存过盘」：盘上有文件；或者当前这一局已经开动了（还没到第一次自动保存）
    const exists = backend === "off" ? !1 : current ? !!onDisk?.exists || !fresh : !!onDisk?.exists;
    slots.push({ slot, current, exists, summary: exists || (current && !fresh) ? summary : null });
  }
  saveMenu.slots = slots;
}

// ---- 画出来 ----

function renderSaveMenu() {
  const backend = saveSystem.backend;
  const canSwitch = backend !== "off";
  saveMenu.subEl.textContent =
    backend === "server"
      ? "存档是项目文件夹里 saves/ 下的三个文件。换存档位会先存一次，再重新打开游戏。"
      : backend === "browser"
        ? "进度只存在这个浏览器里，换电脑、换浏览器之前先导出。用「启动游戏.bat」启动，存档会存进项目文件夹。"
        : "调试模式（地址里有 skipintro）：进度只在内存里，不读也不写存档。导出和导入还能用。";
  let html = "";
  for (const info of saveMenu.slots || []) {
    const summary = info.summary;
    html += `<div class="save-slot${info.current ? " current" : ""}${summary ? "" : " empty"}" data-slot="${info.slot}">`;
    html += `<div class="save-slot-head"><b>${SAVE_SLOT_NAMES[info.slot - 1]}</b><span>SLOT ${String(info.slot).padStart(2, "0")}</span>${
      info.current ? "<em>当前 · CURRENT</em>" : ""
    }</div>`;
    if (summary) {
      html += `<div class="save-slot-line">信标 <b>${summary.beacons}</b> 座 · 打卡 <b>${summary.checkIns}</b> 处 · <b>◈ ${summary.coins}</b> 金币</div>`;
      html += `<div class="save-slot-meta">${formatDistance(summary.distance)} · ${formatPlayTime(summary.playTime)}${
        summary.updatedAt ? ` · 上次 ${formatStamp(summary.updatedAt)}` : ""
      }</div>`;
    } else html += '<div class="save-slot-line dim">空存档位 · 还没出发</div>';
    html += '<div class="save-slot-actions">';
    if (info.current) {
      html += '<button type="button" class="save-btn" data-act="resume">接着开</button>';
      html += '<button type="button" class="save-btn" data-act="export">导出</button>';
      html += '<button type="button" class="save-btn" data-act="import">导入</button>';
      if (info.exists) html += '<button type="button" class="save-btn danger" data-act="restart">重新开始</button>';
    } else if (canSwitch) {
      html += `<button type="button" class="save-btn${summary ? "" : " primary"}" data-act="switch">${
        summary ? "换到这里" : "在这里新开一局"
      }</button>`;
    }
    html += "</div></div>";
  }
  if (saveMenu.slotsEl.innerHTML !== html) saveMenu.slotsEl.innerHTML = html;
}

async function refreshSaveMenu() {
  await loadSlots();
  if (saveMenu.open) renderSaveMenu();
}

function openSaveMenu() {
  if (saveMenu.open || !saveMenu.overlay || !saveSystem.progress) return;
  ((saveMenu.open = !0),
    saveMenu.overlay.classList.add("show"),
    document.activeElement?.blur?.(),
    vehicle?.clearInput());
  refreshSaveMenu();
}

function closeSaveMenu() {
  if (!saveMenu.open) return;
  ((saveMenu.open = !1), disarm(), document.activeElement?.blur?.(), saveMenu.overlay.classList.remove("show"));
}

// ---- 按钮 ----

// 会覆盖、清空存档的按钮：先问一句。按第一次按钮变成「再点一次」，几秒内再按才真的做。
function needsConfirm(button, warning, action) {
  const wasArmed = button === saveMenu.armed;
  disarm();
  if (!wasArmed) {
    ((saveMenu.armed = button),
      (button.dataset.label = button.textContent),
      button.classList.add("armed"),
      (button.textContent = `${warning} · 再点一次`),
      (saveMenu.disarmAt = performance.now() + CONFIRM_SECONDS * 1e3));
    return;
  }
  action();
}

function disarm() {
  const button = saveMenu.armed;
  if (!button) return;
  ((saveMenu.armed = null), button.classList.remove("armed"), (button.textContent = button.dataset.label));
}

// 换存档位：先把现在这一局存好，再带着 ?slot=N 重新打开。存不上就不换，免得丢进度。
async function switchSlot(slot) {
  if (saveSystem.backend !== "off" && saveSystem.progress) {
    await saveNow("switch");
    if (saveSystem.lastError) return showToast(`没换成存档位：现在这局存不上（${saveSystem.lastError}）`, 6000);
  }
  const url = new URL(location.href);
  if (slot === 1) url.searchParams.delete("slot");
  else url.searchParams.set("slot", String(slot));
  location.href = url.href;
}

async function importPicked(file) {
  try {
    await importProgress(file);
  } catch (err) {
    showToast(`导入失败：${err?.message || err}`, 5000);
  }
  await refreshSaveMenu();
}

function onSlotClick(event) {
  const button = event.target.closest("button[data-act]");
  if (!button) return;
  const slot = Number(button.closest(".save-slot").dataset.slot);
  const busy = saveMenu.slots.find((info) => info.slot === slot)?.summary;
  audio?.click();
  switch (button.dataset.act) {
    case "resume":
      closeSaveMenu();
      break;
    case "export":
      exportProgress();
      break;
    case "switch":
      switchSlot(slot);
      break;
    case "import":
      // 当前存档位里有进度时才需要确认
      if (busy) needsConfirm(button, "会覆盖这个存档位", () => saveMenu.fileEl.click());
      else saveMenu.fileEl.click();
      break;
    case "restart":
      needsConfirm(button, "会清空这个存档位", () => deleteProgress());
      break;
  }
}

// ---- 样式与结构 ----

function installSaveMenu() {
  if (saveMenu.overlay) return;
  injectStyle(`
.save-panel { width: min(460px, 92vw); }
.save-slots { margin-top: 18px; overflow: auto; border-top: 1px solid rgba(255, 255, 255, 0.08); }
.save-slot { padding: 14px 10px 12px; border-bottom: 1px solid rgba(255, 255, 255, 0.07); border-radius: 14px; }
.save-slot.current { background: rgba(255, 179, 122, 0.07); }
.save-slot-head { display: flex; align-items: baseline; gap: 10px; }
.save-slot-head b { font-family: var(--serif); font-weight: 500; font-size: 17px; letter-spacing: 0.08em; color: rgba(255, 250, 242, 0.94); }
.save-slot-head span { font-size: 9.5px; font-weight: 600; letter-spacing: 0.2em; color: rgba(255, 250, 242, 0.42); }
.save-slot-head em { margin-left: auto; font-style: normal; font-size: 9px; font-weight: 600; letter-spacing: 0.16em; color: var(--warm); }
.save-slot-line { margin-top: 8px; font-size: 12px; letter-spacing: 0.04em; color: rgba(255, 250, 242, 0.78); }
.save-slot-line b { color: #fffaf2; font-weight: 600; }
.save-slot-line.dim { color: rgba(255, 250, 242, 0.4); }
.save-slot-meta { margin-top: 3px; font-size: 10px; letter-spacing: 0.06em; color: rgba(255, 250, 242, 0.42); font-variant-numeric: tabular-nums; }
.save-slot-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.save-btn { padding: 7px 14px; border: 1px solid rgba(255, 255, 255, 0.16); border-radius: 999px; background: rgba(255, 255, 255, 0.04); font-family: var(--sans); font-size: 11px; font-weight: 600; letter-spacing: 0.08em; color: rgba(255, 250, 242, 0.82); cursor: pointer; transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease; }
.save-btn:hover { border-color: rgba(255, 185, 135, 0.58); background: rgba(255, 179, 122, 0.1); }
.save-btn.primary { border-color: rgba(255, 179, 122, 0.55); color: var(--warm); }
.save-btn.danger { color: rgba(255, 150, 130, 0.9); }
.save-btn.armed { border-color: rgba(255, 120, 100, 0.8); background: rgba(255, 90, 70, 0.16); color: #ffd9d2; }
.intro-saves { position: absolute; z-index: 3; right: clamp(26px, 4.2vw, 66px); bottom: 78px; display: flex; align-items: baseline; gap: 10px; padding: 9px 16px; border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 999px; background: rgba(8, 16, 22, 0.42); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); cursor: pointer; transition: border-color 0.25s ease, background 0.25s ease, opacity 0.5s ease; }
.intro-saves b { font-family: var(--serif); font-weight: 500; font-size: 14px; letter-spacing: 0.14em; color: rgba(255, 250, 242, 0.92); }
.intro-saves span { font-size: 8.5px; font-weight: 600; letter-spacing: 0.18em; color: rgba(255, 250, 242, 0.5); }
.intro-saves:hover { border-color: rgba(255, 185, 135, 0.6); background: rgba(20, 30, 38, 0.6); }
body.leaving .intro-saves, body.driving .intro-saves { opacity: 0; pointer-events: none; }
@media (max-width: 900px) { .save-panel { display: flex; width: min(92vw, 460px); } }
`);

  const overlay = document.createElement("div");
  ((overlay.id = "save-overlay"), (overlay.className = "map-overlay save-overlay"));
  overlay.innerHTML = `
    <aside class="map-panel save-panel" role="dialog" aria-modal="true" aria-label="存档">
      <div class="map-kicker">EXPEDITION LOG&nbsp;&nbsp;&middot;&nbsp;&nbsp;旅程存档</div>
      <div class="map-title"><b>存档</b><span>SAVES</span></div>
      <div class="map-sub" id="save-sub"></div>
      <div class="save-slots" id="save-slots"></div>
      <div class="map-foot"><kbd>Esc</kbd> 收起&nbsp;&nbsp;&middot;&nbsp;&nbsp;行驶中每 30 秒自动存一次</div>
    </aside>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) closeSaveMenu(); // 点在面板外面：收起
  });
  const file = document.createElement("input");
  ((file.type = "file"), (file.accept = ".json,application/json"), (file.hidden = !0));
  file.addEventListener("change", () => {
    const picked = file.files?.[0];
    file.value = "";
    if (picked) importPicked(picked);
  });
  overlay.appendChild(file);
  saveMenu.overlay = overlay;
  saveMenu.subEl = overlay.querySelector("#save-sub");
  saveMenu.slotsEl = overlay.querySelector("#save-slots");
  saveMenu.fileEl = file;
  saveMenu.slotsEl.addEventListener("click", onSlotClick);

  // HUD 右上角的按钮，放在地图按钮旁边
  const actions = dom.hud?.querySelector(".hud-actions");
  if (actions) {
    const button = document.createElement("button");
    ((button.id = "btnSaves"),
      (button.className = "icon-btn"),
      (button.type = "button"),
      (button.title = "存档 (Esc)"),
      button.setAttribute("aria-label", "存档"));
    button.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none"><path d="M5 4.5h11l3.5 3.5v11a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8.5 4.5v4.5h6V4.5M8 19.5v-5.5h8v5.5" stroke="currentColor" stroke-width="1.3"/></svg><kbd>Esc</kbd>';
    button.addEventListener(
      "click",
      (event) => (event.preventDefault(), audio?.start(), audio?.click(), openSaveMenu())
    );
    const mapButton = actions.querySelector("#btnMap");
    if (mapButton) actions.insertBefore(button, mapButton.nextSibling);
    else actions.insertBefore(button, actions.firstChild);
  }

  // 开场画面右下角的入口
  if (dom.intro) {
    const button = document.createElement("button");
    ((button.id = "btnSavesIntro"), (button.type = "button"), (button.className = "intro-saves"));
    button.innerHTML = "<b>存档</b><span>SAVES&nbsp;&nbsp;&middot;&nbsp;&nbsp;存档位 / 导入导出</span>";
    button.addEventListener("click", (event) => {
      // 开场画面上点哪儿都会进游戏，这个按钮只开菜单
      (event.stopPropagation(), event.preventDefault(), audio?.start(), audio?.click(), openSaveMenu());
    });
    dom.intro.appendChild(button);
  }

  // 操作指南的「探索」一栏补一行
  const column = dom.help?.querySelector(".help-grid .help-col:last-child");
  if (column)
    column.insertAdjacentHTML(
      "beforeend",
      '<div class="keyrow"><div><kbd>Esc</kbd></div><span>存档：存档位、导入导出</span></div>'
    );
}

// ---- 挂接：重新赋值 216 里的函数 ----

const onKeyDownWithMap = onKeyDown;
onKeyDown = function (event) {
  if (!exploreEnabled) return onKeyDownWithMap(event);
  if (saveMenu.open) {
    // 菜单开着：Esc 收起，别的键不往下传（开场画面上按回车也不会进游戏）
    if (!event.repeat && event.code === "Escape") (event.preventDefault(), closeSaveMenu());
    return;
  }
  if (
    !event.repeat &&
    event.code === "Escape" &&
    (gameState === "drive" || gameState === "intro") &&
    !mapOverlayOpen() &&
    !helpOpen &&
    !finaleOpen &&
    !exploration.ceremony
  ) {
    (event.preventDefault(), openSaveMenu());
    return;
  }
  onKeyDownWithMap(event);
};

const runFrameWithMap = mainLoop;
mainLoop = function (time) {
  if (saveMenu.open && vehicle) vehicle.clearInput(); // 菜单开着的时候车不动
  if (saveMenu.armed && time > saveMenu.disarmAt) disarm();
  runFrameWithMap(time);
};

const bootWithMap = boot;
boot = async function () {
  await bootWithMap();
  if (exploreEnabled) installSaveMenu();
};

const createDebugApiWithMap = createDebugApi;
createDebugApi = function () {
  const api = createDebugApiWithMap();
  return Object.assign(api, {
    saves: {
      open: openSaveMenu,
      close: closeSaveMenu,
      isOpen: () => saveMenu.open,
      current: () => saveSystem.slot,
      list: () => saveMenu.slots,
    },
  });
};
