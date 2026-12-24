// [游戏代码] 阶段 4 氛围第一批：基础天气（晴/小雪/暴雪）与观景位「等日落」光色
//
// 只改现有灯光/雾/曝光/泛光/胶片参数与雪粒子透明度，不新增后期 pass。
// 天气每 2–4 分钟按概率切换并平滑过渡；观景位（风景点/信标附近）停稳按 V 在「当前」与「日落」间切换。
// 原版模式（?skipintro）下 exploreEnabled=false，本片不改动任何视觉参数，保证基线一致。

const atmosphereBase = {
  sunColor: 0xffd2a2,
  sunIntensity: 2.9,
  sunDir: [0, 0.1158, 0.9933],
  fogColor: 0xaebbc5,
  fogDensity: 1.3e-4,
  exposure: 0.67,
  bloom: 0.15,
  envIntensity: 0.46,
  bgIntensity: 0.8,
  filmWarmth: 1,
  filmSaturation: 1.09,
  filmContrast: 1.075,
  filmVignette: 0.36,
  snowOpacity: 1,
};
// 天气只做倍率/色偏叠加，便于与日落叠加
const weatherPresets = {
  clear: { label: "晴", snowOpacity: 1, fog: 1, sun: 1, exposure: 1, bloom: 1, risk: 1, warm: 0, toast: "天气 · 晴" },
  snow: { label: "小雪", snowOpacity: 1.35, fog: 1.45, sun: 0.8, exposure: 0.97, bloom: 0.9, risk: 1.2, warm: 0.04, toast: "天气 · 小雪" },
  blizzard: { label: "暴雪", snowOpacity: 2.0, fog: 2.8, sun: 0.42, exposure: 0.9, bloom: 0.7, risk: 1.7, warm: -0.04, toast: "天气 · 暴雪 路滑注意" },
};
const sunsetLook = {
  sunColor: 0xffa66a,
  sunIntensity: 2.35,
  sunDir: [0.08, 0.062, 0.992],
  fogColor: 0xd0a98a,
  fogDensity: 1.05e-4,
  exposure: 0.74,
  bloom: 0.22,
  envIntensity: 0.5,
  bgIntensity: 0.88,
  filmWarmth: 1.38,
  filmSaturation: 1.14,
  filmContrast: 1.055,
  filmVignette: 0.4,
};
const vistaPoints = [
  { id: "vista-ridge", cn: "风蚀冰脊", x: -52, z: 185, r: 46 },
  { id: "vista-blueice", cn: "蓝冰", x: 116, z: 392, r: 48 },
  { id: "vista-lake", cn: "镜湖", x: -470, z: 210, r: 64 },
  { id: "vista-arch", cn: "冰拱", x: -94, z: 1626, r: 48 },
  { id: "vista-beacon", cn: "冰原信标", x: -40, z: 520, r: 40 },
  // 山地冰川
  { id: "vista-glacier-lake", cn: "冰川湖", x: -360, z: 3050, r: 54 },
  { id: "vista-snow-col", cn: "雪峰垭口", x: 60, z: 3860, r: 54 },
  { id: "vista-glacier-beacon", cn: "冰川信标", x: 0, z: 2700, r: 44 },
  // 砂砾平原
  { id: "vista-braided-river", cn: "辫状河道", x: -2300, z: 220, r: 54 },
  { id: "vista-whale-bones", cn: "鲸骨滩", x: -1650, z: 1220, r: 54 },
  { id: "vista-ochre-mesa", cn: "赭石台地", x: -2650, z: -120, r: 54 },
  { id: "vista-plains-beacon", cn: "平原信标", x: -2100, z: 560, r: 44 },
];
// 区域调色：只覆盖需要的字段；观景位日落时优先用 sunsetLook。
const regionLooks = {
  tundra: {},
  glacier: {
    sunColor: 0xffe7d5,
    sunIntensity: 2.55,
    fogColor: 0xc4d9e2,
    fogDensity: 1.25e-4,
    exposure: 0.65,
    bloom: 0.17,
    envIntensity: 0.52,
    bgIntensity: 0.82,
    filmWarmth: 0.84,
    filmSaturation: 1.03,
    filmContrast: 1.13,
    filmVignette: 0.38,
  },
  plains: {
    sunColor: 0xffd4a4,
    sunIntensity: 3.1,
    fogColor: 0xd7bf9f,
    fogDensity: 1.9e-4,
    exposure: 0.7,
    bloom: 0.13,
    envIntensity: 0.4,
    bgIntensity: 0.8,
    filmWarmth: 1.14,
    filmSaturation: 1.13,
    filmContrast: 0.98,
    filmVignette: 0.33,
  },
};
const atmosphere = {
  weather: "clear",
  weatherTimer: 150 + Math.random() * 120,
  vistaActive: false,
  nearVista: null,
  current: null, // 当前平滑值（用数值形式）
  promptEl: null,
  promptKey: "",
  lastPromptAt: 0,
  lastHudWeather: "",
  optics: { sundog: 0, frost: 0 },
  opticsEls: null,
  sunTmp: null,
};

function atmosphereWeatherRisk() {
  if (!exploreEnabled || isNight) return 1;
  return weatherPresets[atmosphere.weather]?.risk || 1;
}

function atmosphereTargets() {
  const w = weatherPresets[atmosphere.weather] || weatherPresets.clear;
  const region =
    typeof vehicle !== "undefined" && vehicle && typeof worldRegionAt === "function"
      ? worldRegionAt(vehicle.x, vehicle.z)
      : "tundra";
  const regionLook = { ...atmosphereBase, ...(regionLooks[region] || {}) };
  const look = atmosphere.vistaActive ? sunsetLook : regionLook;
  return {
    sunColor: look.sunColor,
    sunIntensity: look.sunIntensity * w.sun,
    sunDir: look.sunDir.slice(),
    fogColor: look.fogColor,
    fogDensity: (look.fogDensity || atmosphereBase.fogDensity) * w.fog,
    exposure: look.exposure * w.exposure,
    bloom: look.bloom * w.bloom,
    envIntensity: look.envIntensity,
    bgIntensity: look.bgIntensity ?? atmosphereBase.bgIntensity,
    filmWarmth: look.filmWarmth + w.warm,
    filmSaturation: look.filmSaturation,
    filmContrast: look.filmContrast,
    filmVignette: look.filmVignette,
    snowOpacity: w.snowOpacity,
  };
}

function atmosphereNumericInitial() {
  return {
    sunColor: [1, 0.824, 0.635],
    sunIntensity: atmosphereBase.sunIntensity,
    sunDir: atmosphereBase.sunDir.slice(),
    fogColor: [0.6823529411764706, 0.7333333333333333, 0.7725490196078432],
    fogDensity: atmosphereBase.fogDensity,
    exposure: atmosphereBase.exposure,
    bloom: atmosphereBase.bloom,
    envIntensity: atmosphereBase.envIntensity,
    bgIntensity: atmosphereBase.bgIntensity,
    filmWarmth: atmosphereBase.filmWarmth,
    filmSaturation: atmosphereBase.filmSaturation,
    filmContrast: atmosphereBase.filmContrast,
    filmVignette: atmosphereBase.filmVignette,
    snowOpacity: 1,
  };
}

function atmosphereHexToRgb(hex) {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

function atmosphereApplyFromScene() {
  if (typeof renderer === "undefined" || !post || !scene || !sunRig) return;
  const cur = atmosphere.current || atmosphereNumericInitial();
  const fogLerp = 1;
  sunRig.sun.color.setRGB(cur.sunColor[0], cur.sunColor[1], cur.sunColor[2]);
  sunRig.sun.intensity = cur.sunIntensity;
  sunRig.sunDir.set(cur.sunDir[0], cur.sunDir[1], cur.sunDir[2]).normalize();
  scene.fog.color.setRGB(cur.fogColor[0], cur.fogColor[1], cur.fogColor[2]);
  scene.fog.density = cur.fogDensity;
  renderer.toneMappingExposure = cur.exposure;
  renderer.environmentIntensity = cur.envIntensity;
  renderer.backgroundIntensity = cur.bgIntensity;
  if (post.bloom) post.bloom.strength = cur.bloom;
  if (post.film) {
    post.film.uWarmth.value = cur.filmWarmth;
    post.film.uSaturation.value = cur.filmSaturation;
    post.film.uContrast.value = cur.filmContrast;
    post.film.uVignette.value = cur.filmVignette;
  }
  if (typeof snow !== "undefined" && snow?.ambient) {
    snow.ambient.material.uniforms.uOpacity.value = cur.snowOpacity;
  }
}

function atmosphereUpdate(dt) {
  if (!exploreEnabled) return;
  if (isNight) {
    if (atmosphere.opticsEls) {
      atmosphere.opticsEls.sun1.style.opacity = "0";
      atmosphere.opticsEls.sun2.style.opacity = "0";
      atmosphere.opticsEls.frost.style.opacity = "0";
    }
    return;
  }
  const target = atmosphereTargets();
  const cur = atmosphere.current || (atmosphere.current = atmosphereNumericInitial());
  const k = 1 - Math.exp(-dt * 0.45);
  const lerpArr = (arr, to) => {
    arr[0] += (to[0] - arr[0]) * k;
    arr[1] += (to[1] - arr[1]) * k;
    arr[2] += (to[2] - arr[2]) * k;
  };
  const sunRgb = atmosphereHexToRgb(target.sunColor);
  const fogRgb = atmosphereHexToRgb(target.fogColor);
  lerpArr(cur.sunColor, sunRgb);
  lerpArr(cur.fogColor, fogRgb);
  lerpArr(cur.sunDir, target.sunDir);
  for (const key of ["sunIntensity", "fogDensity", "exposure", "bloom", "envIntensity", "bgIntensity", "filmWarmth", "filmSaturation", "filmContrast", "filmVignette", "snowOpacity"]) {
    cur[key] += (target[key] - cur[key]) * k;
  }
  atmosphereApplyFromScene();
  // 天气切换计时
  atmosphere.weatherTimer -= dt;
  if (atmosphere.weatherTimer <= 0) {
    const r = Math.random();
    const next = r < 0.45 ? "clear" : r < 0.82 ? "snow" : "blizzard";
    if (next !== atmosphere.weather) {
      atmosphere.weather = next;
      showToast(weatherPresets[next].toast, 3600);
    }
    atmosphere.weatherTimer = 120 + Math.random() * 140;
  }
  atmosphereUpdateHud();
  atmosphereUpdateOptics(dt);
}

// 极地光现象（阶段 4 美术）：幻日两团亮斑跟随太阳投影；暴雪时画面四角结霜（纯 DOM 叠加，零后期 pass）。
function atmosphereUpdateOptics(dt) {
  if (!atmosphere.opticsEls) return;
  const w = atmosphere.weather;
  const k = 1 - Math.exp(-dt * 1.2);
  const wantSundog = !isNight && (w === "clear" ? 0.8 : w === "snow" ? 0.28 : 0);
  const wantFrost = isNight ? 0 : w === "blizzard" ? 0.85 : w === "snow" ? 0.22 : 0;
  atmosphere.optics.sundog += (wantSundog - atmosphere.optics.sundog) * k;
  atmosphere.optics.frost += (wantFrost - atmosphere.optics.frost) * k;
  const { sun1, sun2, frost } = atmosphere.opticsEls;
  // 太阳投影到屏幕（相机前 1500 m 处）
  let x = 0.5;
  let y = 0.35;
  let visible = false;
  if (typeof camera !== "undefined" && camera && sunRig) {
    if (!atmosphere.sunTmp) atmosphere.sunTmp = new Vector3();
    atmosphere.sunTmp.copy(camera.position).addScaledVector(sunRig.sunDir, 1500).project(camera);
    x = (atmosphere.sunTmp.x + 1) / 2;
    y = (1 - atmosphere.sunTmp.y) / 2;
    visible = atmosphere.sunTmp.z < 1 && x > -0.08 && x < 1.08 && y > -0.08 && y < 1.08;
  }
  const vis = visible ? 1 : 0;
  const op = atmosphere.optics.sundog * vis;
  for (const [el, dx] of [
    [sun1, -0.065],
    [sun2, 0.065],
  ]) {
    el.style.left = `${(x + dx) * 100}%`;
    el.style.top = `${y * 100}%`;
    el.style.opacity = op.toFixed(3);
  }
  frost.style.opacity = atmosphere.optics.frost.toFixed(3);
}

function atmosphereInstallUi() {
  if (atmosphere.promptEl || !dom.hud) return;
  injectStyle(`
#vista-prompt { position: fixed; left: 50%; bottom: clamp(132px, 16vh, 164px); transform: translate(-50%, 8px); padding: 9px 17px; border-radius: 999px; border: 1px solid rgba(255,179,122,.45); background: rgba(6,13,19,.72); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); font-size: 11px; letter-spacing: .12em; color: rgba(255,250,242,.9); opacity: 0; visibility: hidden; pointer-events: none; transition: opacity .3s ease, transform .35s var(--ease-out), visibility 0s linear .3s; z-index: 25; white-space: nowrap; }
#vista-prompt.show { opacity: 1; visibility: visible; transform: translate(-50%, 0); transition: opacity .3s ease, transform .35s var(--ease-out), visibility 0s; }
#vista-prompt kbd { height: 21px; min-width: 21px; margin-right: 8px; border-color: rgba(255,179,122,.6); color: #ffb37a; font-size: 10px; }
.sundog { position: fixed; width: 96px; height: 96px; margin: -48px 0 0 -48px; border-radius: 50%; pointer-events: none; z-index: 2; mix-blend-mode: screen; background: radial-gradient(circle, rgba(255,244,208,.85) 0%, rgba(255,196,120,.32) 44%, rgba(255,170,90,0) 72%); filter: blur(3px); opacity: 0; will-change: left, top, opacity; }
.lens-frost { position: fixed; inset: 0; pointer-events: none; z-index: 5; opacity: 0; mix-blend-mode: screen; background:
  radial-gradient(ellipse 32% 26% at 0% 0%, rgba(214,236,248,.6), transparent 70%),
  radial-gradient(ellipse 28% 30% at 100% 0%, rgba(214,236,248,.55), transparent 72%),
  radial-gradient(ellipse 34% 26% at 0% 100%, rgba(208,232,245,.5), transparent 70%),
  radial-gradient(ellipse 30% 30% at 100% 100%, rgba(214,236,248,.56), transparent 72%);
  filter: blur(2px); will-change: opacity; }
`);
  for (const cls of ["sundog", "lens-frost"]) {
    const node = document.createElement("div");
    node.className = cls;
    if (cls === "sundog") node.setAttribute("aria-hidden", "true");
    document.body.appendChild(node);
    if (cls === "sundog") {
      if (!atmosphere.opticsEls) atmosphere.opticsEls = {};
      if (!atmosphere.opticsEls.sun1) atmosphere.opticsEls.sun1 = node;
      else atmosphere.opticsEls.sun2 = node;
    } else {
      if (!atmosphere.opticsEls) atmosphere.opticsEls = {};
      atmosphere.opticsEls.frost = node;
    }
  }
  if (atmosphere.opticsEls && !atmosphere.opticsEls.sun2) {
    const s2 = document.createElement("div");
    s2.className = "sundog";
    s2.setAttribute("aria-hidden", "true");
    document.body.appendChild(s2);
    atmosphere.opticsEls.sun2 = s2;
  }
  const el = document.createElement("div");
  el.id = "vista-prompt";
  document.body.appendChild(el);
  atmosphere.promptEl = el;
  const chips = dom.hud.querySelector(".status-chips");
  if (chips) {
    const chip = document.createElement("span");
    chip.id = "chipWeather";
    chip.className = "chip active";
    chip.innerHTML = '<i></i>晴';
    chips.appendChild(chip);
  }
}
function atmosphereSetPrompt(text) {
  if (!atmosphere.promptEl || atmosphere.promptKey === text) return;
  atmosphere.promptKey = text;
  if (!text) {
    atmosphere.promptEl.classList.remove("show");
    return;
  }
  atmosphere.promptEl.innerHTML = text;
  atmosphere.promptEl.classList.add("show");
}
function atmosphereUpdateHud() {
  const label = weatherPresets[atmosphere.weather]?.label || "晴";
  if (label !== atmosphere.lastHudWeather) {
    atmosphere.lastHudWeather = label;
    const chip = dom.hud?.querySelector("#chipWeather");
    if (chip) chip.innerHTML = `<i></i>${label}`;
  }
}
function atmosphereTick(time) {
  if (!exploreEnabled || !saveSystem.progress || !vehicle) return;
  if (time - atmosphere.lastPromptAt < 180) return;
  atmosphere.lastPromptAt = time;
  let near = null;
  for (const p of vistaPoints) if (Math.hypot(vehicle.x - p.x, vehicle.z - p.z) <= p.r) near = p;
  atmosphere.nearVista = near;
  if (atmosphere.vistaActive) {
    const active = vistaPoints.find((p) => p.id === atmosphere.activePoint);
    if (!active || Math.hypot(vehicle.x - active.x, vehicle.z - active.z) > active.r + 24) {
      atmosphere.vistaActive = false;
      showToast("已离开观景位 · 光色恢复", 2400);
    }
  }
  if (gameState !== "drive" || helpOpen || finaleOpen || garageUi.open || (typeof mapOverlayOpen === "function" && mapOverlayOpen())) {
    atmosphereSetPrompt("");
    return;
  }
  if (near && Math.abs(vehicle.forwardSpeed) < 2.5) {
    if (atmosphere.vistaActive) atmosphereSetPrompt('<kbd>V</kbd>结束日落 · 回到当前天气');
    else atmosphereSetPrompt(`<kbd>V</kbd>${near.cn} · 等一场日落`);
  } else atmosphereSetPrompt("");
}

function atmosphereToggleVista() {
  if (!exploreEnabled || !atmosphere.nearVista) return false;
  if (isNight) {
    showToast("极夜里已是极光时间", 2200);
    return false;
  }
  atmosphere.vistaActive = !atmosphere.vistaActive;
  atmosphere.activePoint = atmosphere.vistaActive ? atmosphere.nearVista.id : null;
  showToast(atmosphere.vistaActive ? `在${atmosphere.nearVista.cn}等到了日落` : "已结束观景 · 恢复当前天气", 2600);
  audio?.click?.();
  return true;
}

function atmosphereSetWeather(name) {
  if (!weatherPresets[name]) return false;
  atmosphere.weather = name;
  atmosphere.weatherTimer = 120 + Math.random() * 140;
  atmosphere.lastHudWeather = "";
  atmosphereUpdateHud();
  showToast(weatherPresets[name].toast, 3000);
  return true;
}

const onKeyDownAtmosphereBase = onKeyDown;
onKeyDown = function (event) {
  if (
    exploreEnabled &&
    !event.repeat &&
    event.code === "KeyV" &&
    gameState === "drive" &&
    !helpOpen &&
    !finaleOpen &&
    !garageUi.open &&
    !(typeof mapOverlayOpen === "function" && mapOverlayOpen()) &&
    !(typeof saveMenu !== "undefined" && saveMenu.open) &&
    !exploration.ceremony
  ) {
    if (atmosphere.nearVista) {
      event.preventDefault();
      atmosphereToggleVista();
      return;
    }
  }
  onKeyDownAtmosphereBase(event);
};

const runFrameWithAtmosphereBase = mainLoop;
let atmosphereLastAt = 0;
mainLoop = function (time) {
  const dt = atmosphereLastAt ? clamp((time - atmosphereLastAt) / 1000, 0, 0.1) : 0.016;
  atmosphereLastAt = time;
  if (exploreEnabled && vehicle && saveSystem.progress) {
    atmosphereTick(time);
    atmosphereUpdate(dt);
  }
  runFrameWithAtmosphereBase(time);
};

const bootWithAtmosphereBase = boot;
boot = async function () {
  await bootWithAtmosphereBase();
  if (!exploreEnabled) return;
  atmosphere.current = atmosphereNumericInitial();
  atmosphereInstallUi();
  atmosphereApplyFromScene();
};

const createDebugApiWithAtmosphere = createDebugApi;
createDebugApi = function () {
  const api = createDebugApiWithAtmosphere();
  if (!exploreEnabled) return api;
  return Object.assign(api, {
    weather: {
      get: () => atmosphere.weather,
      set: (name) => atmosphereSetWeather(name),
      vista: () => atmosphere.vistaActive,
      toggleVista: () => atmosphereToggleVista(),
      nearVista: () => atmosphere.nearVista?.id || null,
      risk: () => atmosphereWeatherRisk(),
      timer: () => atmosphere.weatherTimer,
    },
  });
};
