// [游戏代码] 进度与存档：本地服务对接、自动保存、进度提示
//
// 进度数据结构和规则（打卡、金币、配件、成就）在 211-progression.js；这一片负责「存在哪、什么时候存、发生了事怎么提示」。
// 老代码一行不改，挂接全靠在外面重新赋值老函数：
//   - 启动（boot）完成之后读存档。有存档就直接接着上次的位置开，没有也是直接进入驾驶。
//   - 主循环（mainLoop）每帧调一次 saveTick：累计游玩时长，给自动保存计时，定期检查成就。
//   - 发现地标、切视角、开关灯、静音、进极夜之后标记「有改动」，两秒后存一次。
//   - 关闭或隐藏页面时存一次。
// 老函数都是顶层函数声明，会提升到整个 IIFE 的最前面，所以在这里重新赋值是安全的。
// 220 分片的最后一条语句才真正调用 boot()，那时拿到的已经是这里包装过的版本。
//
// 存档后端有三种：
//   - server：页面是从「启动游戏.bat」起的本地小服务打开的。存档写进项目文件夹 saves/slot-N.json。推荐。
//   - browser：直接双击 HTML 或用别的方式打开。只能先存在浏览器里（localStorage），进游戏后提示一次。
//   - off：地址带 skipintro（调试、截图、巡检）。不读也不写，免得污染存档，画面也和原版完全一致。

const AUTOSAVE_SECONDS = 30; // 行驶中每隔这么久自动存一次
const CHANGE_SAVE_DELAY = 2; // 有改动后过这么久存一次，把连续的改动合并掉
const ACHIEVEMENT_CHECK_SECONDS = 5; // 每隔这么久检查一次「里程」这类慢慢涨的成就
// 浏览器里的存档按存档位分开存。1 号位沿用最早的键，那时候只有它一个，老进度不用搬家。
function browserSaveKey(slot = saveSystem.slot) {
  return slot === 1 ? "frozen-horizon.save" : `frozen-horizon.save.${slot}`;
}
const CAMERA_IDS = cameraPresets.map((preset) => preset.id);

// 读进来的数据不可信：可能是旧版本、别的文件、手改坏的。
// 逐项校验：缺的补默认值，不认识的编号丢掉，负数归零。整体校验不过返回 null。
function migrateProgress(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const version = Number(raw.version);
  if (!(version >= 1)) return null;
  if (version > SAVE_VERSION) return null; // 比当前游戏还新的存档：不读，免得之后把它写坏
  const number = (value, fallback) => (Number.isFinite(value) ? value : fallback);
  const count = (value) => Math.max(0, number(value, 0));
  const idList = (value) => (Array.isArray(value) ? [...new Set(value.filter((id) => typeof id === "string"))] : []);
  const knownIds = (value, catalog) => idList(value).filter((id) => id in catalog);
  const object = (value) => (value && typeof value === "object" ? value : {});
  const parts = object(raw.parts);
  const settings = object(raw.settings);
  const stats = object(raw.stats);
  const player = object(raw.player);
  const progress = createProgress(number(raw.createdAt, Date.now()));
  progress.playTime = count(raw.playTime);
  progress.distance = count(raw.distance);
  progress.coins = Math.floor(count(raw.coins));
  progress.parts.owned = knownIds(parts.owned, PART_BY_ID);
  if (!progress.parts.owned.includes("at")) progress.parts.owned.unshift("at"); // 原厂胎永远有
  const tires = PART_BY_ID[parts.tires];
  progress.parts.tires = tires && tires.kind === "tires" && progress.parts.owned.includes(tires.id) ? tires.id : "at";
  progress.parts.snorkel = parts.snorkel === true && progress.parts.owned.includes("snorkel");
  const winch = object(parts.winch);
  progress.parts.winch = { 1: Math.floor(count(winch[1])), 2: Math.floor(count(winch[2])), 3: Math.floor(count(winch[3])) };
  progress.beacons = knownIds(raw.beacons, BEACON_BY_ID);
  progress.checkIns = knownIds(raw.checkIns, POINT_BY_ID);
  progress.regionsComplete = knownIds(raw.regionsComplete, REGION_BY_ID);
  progress.achievements = knownIds(raw.achievements, ACHIEVEMENT_BY_ID);
  progress.flags = idList(raw.flags);
  progress.stats = { rescues: count(stats.rescues), photos: count(stats.photos), commissions: count(stats.commissions) };
  const discoveries = object(raw.discoveries);
  const known = object(discoveries.known);
  progress.discoveries = {
    known: { checkins: knownIds(known.checkins, POINT_BY_ID), beacons: knownIds(known.beacons, BEACON_BY_ID) },
    revealed: typeof discoveries.revealed === "string" ? discoveries.revealed : "",
  };
  const tasks = object(raw.tasks);
  progress.tasks = {
    active: typeof tasks.active === "string" ? tasks.active : null,
    completed: idList(tasks.completed),
  };
  progress.rng = Number.isInteger(raw.rng) && raw.rng >= 0 && raw.rng <= 0xffffffff ? raw.rng : progress.rng;
  progress.landmarks = idList(raw.landmarks).filter((id) => landmarks.some((mark) => mark.id === id));
  progress.settings = {
    muted: settings.muted === true,
    lights: settings.lights !== false,
    camera: CAMERA_IDS.includes(settings.camera) ? settings.camera : "chase",
  };
  progress.player = [player.x, player.z, player.heading].every(Number.isFinite)
    ? { x: player.x, z: player.z, heading: player.heading }
    : null;
  progress.nightUnlocked = raw.nightUnlocked === true;
  progress.isNight = raw.isNight === true;
  progress.photos = (Array.isArray(raw.photos) ? raw.photos : [])
    .filter((p) => p && typeof p.image === "string" && p.image.startsWith("data:image/") && typeof p.id === "string")
    .slice(-40)
    .map((p) => ({
      id: p.id,
      cn: typeof p.cn === "string" ? p.cn : "",
      at: Number.isFinite(p.at) ? p.at : Date.now(),
      x: Number.isFinite(p.x) ? p.x : 0,
      z: Number.isFinite(p.z) ? p.z : 0,
      image: p.image,
    }));
  return progress;
}

const saveSystem = {
  backend: "off",
  slot: 1,
  progress: null, // 当前进度；启动读完存档后才有
  playTime: 0, // 累计游玩秒数（读档时的 + 本次的）
  distanceBase: 0, // 读档时的累计里程；本次的里程由 vehicle.odometer 提供
  autosaveIn: AUTOSAVE_SECONDS,
  changeSaveIn: 0, // 大于 0 表示有改动，倒计时到 0 就存
  achievementIn: ACHIEVEMENT_CHECK_SECONDS,
  saving: false,
  lastSavedAt: 0,
  lastError: null,
  browserHintIn: 0, // 大于 0 表示要提示「进度只存在浏览器里」，进游戏后倒计时再提示
  errorHinted: false,
};

async function detectSaveBackend() {
  if (searchParams.has("skipintro")) return "off";
  const slot = Number(searchParams.get("slot"));
  saveSystem.slot = slot >= 1 && slot <= 3 ? slot : 1;
  try {
    const response = await fetch("api/health", { cache: "no-store", signal: AbortSignal.timeout(2500) });
    const data = await response.json();
    if (response.ok && data?.app === "frozen-horizon") return "server";
  } catch {}
  return "browser";
}

async function readStoredProgress() {
  if (saveSystem.backend === "server") {
    const response = await fetch(`api/saves/${saveSystem.slot}`, { cache: "no-store" });
    if (!response.ok) return null; // 404：这个存档位还空着
    const data = await response.json();
    return data?.ok ? data.save : null;
  }
  try {
    return JSON.parse(localStorage.getItem(browserSaveKey()) || "null");
  } catch {
    return null;
  }
}

// keepalive：页面正在关闭时也能把这一份发出去（有 64 KB 的大小限制，日志照片以后要另走一条路）。
async function writeStoredProgress(progress, { keepalive = false } = {}) {
  if (saveSystem.backend === "server") {
    const response = await fetch(`api/saves/${saveSystem.slot}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(progress),
      keepalive,
    });
    if (!response.ok) throw new Error(`本地服务返回 ${response.status}`);
    return;
  }
  localStorage.setItem(browserSaveKey(), JSON.stringify(progress));
}

// 里程、时长这类「一直在涨」的字段同步到进度对象上。收集存档和检查成就之前都要先做这一步。
function syncLiveStats() {
  saveSystem.progress.playTime = saveSystem.playTime;
  saveSystem.progress.distance = saveSystem.distanceBase + (vehicle ? vehicle.odometer : 0);
}

// 把当前游戏状态收进进度数据。金币、配件、成就这些由 211 的规则维护的字段原样保留。
function collectProgress() {
  const progress = saveSystem.progress;
  progress.updatedAt = Date.now();
  syncLiveStats();
  progress.landmarks = [...discovered];
  progress.settings = { muted: muted, lights: lightsOn, camera: cameraRig?.modeInfo?.id ?? "chase" };
  if (vehicle) progress.player = { x: vehicle.x, z: vehicle.z, heading: vehicle.heading };
  progress.nightUnlocked = nightUnlocked;
  progress.isNight = isNight;
  return progress;
}

async function saveNow(reason = "auto", { keepalive = false } = {}) {
  const system = saveSystem;
  if (system.backend === "off" || !system.progress || gameState !== "drive" || system.saving) return false;
  system.saving = true;
  system.changeSaveIn = 0;
  try {
    await writeStoredProgress(collectProgress(), { keepalive });
    system.lastSavedAt = Date.now();
    system.lastError = null;
    system.autosaveIn = AUTOSAVE_SECONDS;
    if (reason === "manual") showToast("进度已保存");
    return true;
  } catch (err) {
    system.lastError = String(err?.message || err);
    if (!system.errorHinted) {
      system.errorHinted = true;
      showToast(`存档失败：${system.lastError}`, 5000);
    }
    return false;
  } finally {
    system.saving = false;
  }
}

function saveTick(dt) {
  const system = saveSystem;
  if (system.backend === "off" || !system.progress) return;
  if (gameState === "drive" && vehicle.enabled && !helpOpen && !finaleOpen) system.playTime += dt;
  if (gameState !== "drive") return;
  if (system.browserHintIn > 0) {
    system.browserHintIn -= dt;
    if (system.browserHintIn <= 0) showToast("进度暂存在浏览器里。用「启动游戏.bat」启动，存档会存进项目文件夹", 7000);
  }
  if (system.changeSaveIn > 0) {
    system.changeSaveIn -= dt;
    if (system.changeSaveIn <= 0) saveNow("change");
  }
  system.autosaveIn -= dt;
  if (system.autosaveIn <= 0) saveNow("auto");
  // 里程这类慢慢涨的条件靠定期检查来触发成就
  system.achievementIn -= dt;
  if (system.achievementIn <= 0) {
    system.achievementIn = ACHIEVEMENT_CHECK_SECONDS;
    syncLiveStats();
    announceProgressEvents(evaluateAchievements(system.progress));
  }
}

// 提示排队：一次打卡可能同时冒出金币、配件、成就好几条，一条一条来，不互相覆盖。
const toastQueue = [];
let toastBusy = false;
function queueToast(text, ms = 2600) {
  toastQueue.push({ text, ms });
  if (!toastBusy) showNextToast();
}
function showNextToast() {
  const item = toastQueue.shift();
  if (!item) {
    toastBusy = false;
    return;
  }
  toastBusy = true;
  showToast(item.text, item.ms);
  setTimeout(showNextToast, item.ms + 250);
}

// 成就反馈音排队：连续解锁时至少隔 1.2 秒
let achievementSoundAt = 0;
function queueAchievementSound(category) {
  if (typeof audio === "undefined") return;
  const now = performance.now();
  const at = Math.max(now + 60, achievementSoundAt);
  achievementSoundAt = at + 1200;
  setTimeout(() => audio?.achievement?.(category), at - now);
}

// 把进度事件变成提示。打卡仪式镜头、音效以后也加在这里。
function announceProgressEvents(events) {
  const texts = [];
  for (const event of events) {
    switch (event.type) {
      case "check-in":
        texts.push(`打卡 · ${event.cn}　+${POINT_TYPES[event.pointType].coins}`);
        break;
      case "beacon":
        texts.push(`极光信标已点亮 · ${event.cn}　+${BEACON_COINS}`);
        break;
      case "part":
        texts.push(`获得配件 · ${event.cn}`);
        break;
      case "achievement":
        texts.push(`成就 · ${event.cn}　+${event.coins}`);
        queueAchievementSound(event.category);
        break;
      case "region-complete":
        texts.push(`${event.cn} 的打卡点已集齐　+${REGION_COMPLETE_COINS}`);
        break;
      case "buy":
        texts.push(`已购买 · ${event.cn}　-${event.price}`);
        break;
      case "equip":
        texts.push(`已换上 · ${event.cn}`);
        break;
      case "commission":
        texts.push(`委托完成　+${event.reward} 金币`);
        break;
      case "merge":
        texts.push(`合成成功 · ${event.cn} Lv${event.fromTier}→Lv${event.toTier}`);
        break;
      case "coins":
        // 打卡、信标、成就、集齐、委托的金币已经写在各自的提示里了
        if (!["check-in", "beacon", "achievement", "region-complete", "commission"].includes(event.reason)) {
          texts.push(`+${event.amount} 金币`);
        }
        break;
    }
  }
  for (const text of texts) queueToast(text);
  if (events.length) markProgressChanged();
}

// 在当前进度上执行一条规则，然后提示、标记保存。调试接口和以后的界面都走这里。
function runProgress(rule) {
  if (!saveSystem.progress) return { error: "进度还没准备好" };
  const result = rule(saveSystem.progress);
  // 规则有的返回 { events }，有的（比如 evaluateAchievements）直接返回事件列表
  announceProgressEvents(Array.isArray(result) ? result : result.events || []);
  return result;
}

// 有改动：稍后自动保存。
function markProgressChanged() {
  if (saveSystem.backend !== "off" && saveSystem.progress) saveSystem.changeSaveIn = CHANGE_SAVE_DELAY;
}

// 把读到的进度套到游戏上。返回 true 表示玩家已经开过车，应该接着上次的位置开。
function applyProgress(progress) {
  saveSystem.progress = progress;
  saveSystem.playTime = progress.playTime;
  saveSystem.distanceBase = progress.distance;
  discovered = new Set(progress.landmarks);
  nightUnlocked = progress.nightUnlocked;
  muted = progress.settings.muted;
  document.body.classList.toggle("muted", muted);
  audio?.setMuted(muted);
  lightsOn = progress.settings.lights;
  vehicleModel?.setLights(lightsOn);
  updateLightsChip();
  const cameraIndex = cameraPresets.findIndex((preset) => preset.id === progress.settings.camera);
  cameraRig.modeIndex = cameraIndex >= 0 ? cameraIndex : 0;
  return !!progress.player;
}

function resumeFromProgress() {
  const { x, z, heading } = saveSystem.progress.player;
  teleportTo(x, z, heading);
  skipIntro();
  if (saveSystem.progress.isNight) {
    enterNight();
    finishNightFade();
  }
}

// 启动完成之后调用：判断存档后端，读档，接着上次的位置开；没有存档就直接从出发点开始。
async function onGameStarted() {
  saveSystem.backend = await detectSaveBackend();
  if (saveSystem.backend === "off") return;
  const stored = await readStoredProgress().catch(() => null);
  const progress = migrateProgress(stored);
  const resume = applyProgress(progress || createProgress());
  if (resume) resumeFromProgress();
  else {
    updateObjective();
    if (saveSystem.backend === "browser") saveSystem.browserHintIn = 6;
  }
}

// 导出 / 导入：给「不是从本地服务打开」的情况兜底。存档是一个 JSON 文件。
function exportProgress() {
  const blob = new Blob([JSON.stringify(collectProgress(), null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `白境存档-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "")}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function importProgress(file) {
  const progress = migrateProgress(JSON.parse(await file.text()));
  if (!progress) throw new Error("不是有效的存档文件");
  const resume = applyProgress(progress);
  if (resume && gameState === "drive") {
    const { x, z, heading } = progress.player;
    teleportTo(x, z, heading);
  }
  await saveNow("import");
  showToast("存档已导入");
}

// 删掉当前存档位，从头开始。
async function deleteProgress() {
  if (saveSystem.backend === "off") return;
  if (saveSystem.backend === "server") {
    const response = await fetch(`api/saves/${saveSystem.slot}`, { method: "DELETE" });
    if (!response.ok) throw new Error(`本地服务返回 ${response.status}`);
  } else {
    localStorage.removeItem(browserSaveKey());
  }
  location.reload();
}

// ---- 挂接：重新赋值老函数。新分片的顶层名字不能和老分片重复，校验脚本会查。 ----

// 原版 200-ui-and-input.js 的 initUi 仍会绑定这两个元素（老分片一字不改），
// 这里补不可见的空占位，让页面不再显示任何照片开场，同时老代码不报错。
function ensureOpeningStubs() {
  if (!byId("intro")) {
    const placeholder = document.createElement("div");
    placeholder.id = "intro";
    placeholder.hidden = true;
    placeholder.style.display = "none";
    document.body.appendChild(placeholder);
  }
  if (!byId("enterBtn")) {
    const placeholder = document.createElement("button");
    placeholder.id = "enterBtn";
    placeholder.type = "button";
    placeholder.hidden = true;
    placeholder.style.display = "none";
    document.body.appendChild(placeholder);
  }
}
ensureOpeningStubs();

// 加载时把状态文字里的「照片/底片」说法换成游戏说法。
const setProgressBase = setProgress;
setProgress = function (value, status) {
  const text =
    status === "底片冲洗完成" ? "加载完成 · 正在进入冰原" : status === "底片冲洗失败" ? "启动失败" : status;
  setProgressBase(value, text);
};

const startGame = boot;
boot = async function () {
  await startGame();
  // 不播任何照片开场：加载完成直接进入驾驶（有存档时 onGameStarted 会把车挪回上次的位置）。
  if (gameState === "intro") skipIntro();
  await onGameStarted();
};

const runFrame = mainLoop;
let lastFrameAt = 0;
mainLoop = function (time) {
  const dt = lastFrameAt ? clamp((time - lastFrameAt) / 1e3, 0, 0.1) : 0;
  lastFrameAt = time;
  saveTick(dt);
  runFrame(time);
};

const discoverLandmark = discover;
discover = function (landmark, announce = true) {
  const found = discoverLandmark(landmark, announce);
  markProgressChanged();
  return found;
};

const toggleMuteSetting = toggleMute;
toggleMute = function () {
  toggleMuteSetting();
  markProgressChanged();
};

const toggleLightsSetting = toggleLights;
toggleLights = function () {
  toggleLightsSetting();
  markProgressChanged();
};

const cycleCameraMode = cycleCamera;
cycleCamera = function () {
  cycleCameraMode();
  markProgressChanged();
};

const enterNightMode = enterNight;
enterNight = function () {
  enterNightMode();
  markProgressChanged();
};

// 调试接口上加几项，方便在控制台和巡检脚本里查看存档。
// 注意 Object.assign 只会拷贝取值后的结果，不会拷贝取值函数本身，所以「随时间变的」几项要用 defineProperties 定义。
const createBaseDebugApi = createDebugApi;
createDebugApi = function () {
  const api = createBaseDebugApi();
  Object.defineProperties(api, {
    saveBackend: { get: () => saveSystem.backend },
    saveInfo: {
      get: () => {
        const { backend, slot, lastSavedAt, lastError, changeSaveIn } = saveSystem;
        return { backend, slot, playTime: saveSystem.playTime, lastSavedAt, lastError, pending: changeSaveIn > 0 };
      },
    },
    progress: { get: () => (saveSystem.progress ? collectProgress() : null) },
  });
  return Object.assign(api, {
    save: () => saveNow("manual"),
    progression: {
      checkIn: (id, context) => runProgress((p) => checkIn(p, id, context)),
      lightBeacon: (id, context) => runProgress((p) => lightBeacon(p, id, context)),
      buyPart: (id) => runProgress((p) => buyPart(p, id)),
      equipPart: (id) => runProgress((p) => equipPart(p, id)),
      catalogs: { parts: PARTS, points: CHECK_POINTS, beacons: BEACONS, achievements: ACHIEVEMENTS, regions: REGIONS },
    },
    exportSave: exportProgress,
    importSave: importProgress,
    newGame: deleteProgress,
  });
};

window.addEventListener("pagehide", () => saveNow("leave", { keepalive: true }));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) saveNow("hidden", { keepalive: true });
});
