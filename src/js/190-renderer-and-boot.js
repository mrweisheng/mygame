// [游戏代码] 渲染器初始化与启动加载
var byId = (r) => document.getElementById(r),
  canvas = byId("webgl"),
  searchParams = new URLSearchParams(location.search),
  debugLog = searchParams.has("debug"),
  loaderFill = byId("loaderFill"),
  loaderPct = byId("loaderPct"),
  loaderStatus = byId("loaderStatus"),
  progress = 0;
function setProgress(r, e) {
  ((progress = Math.max(progress, r)),
    (loaderFill.style.width = `${progress}%`),
    (loaderPct.textContent = String(Math.round(progress)).padStart(2, "0")),
    e && (loaderStatus.textContent = e));
}
var renderer;
try {
  renderer = new WebGLRenderer({
    canvas: canvas,
    antialias: !1,
    alpha: !1,
    stencil: !1,
    depth: !0,
    powerPreference: "high-performance",
    preserveDrawingBuffer: !0,
  });
} catch (r) {
  loaderStatus.textContent = "这台设备无法启动 WebGL2";
  let e = byId("loader")?.querySelector(".loader-title");
  throw (e && (e.textContent = "无法冲洗这张底片"), r);
}
renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.67;
renderer.shadowMap.enabled = !0;
renderer.shadowMap.type = PCFSoftShadowMap;
renderer.setClearColor(659993, 1);
var glContext = renderer.getContext(),
  debugRendererInfo = glContext.getExtension("WEBGL_debug_renderer_info"),
  rendererName = debugRendererInfo
    ? glContext.getParameter(debugRendererInfo.UNMASKED_RENDERER_WEBGL)
    : glContext.getParameter(glContext.RENDERER),
  isSoftware = /SwiftShader|Basic Render|llvmpipe|Software/i.test(String(rendererName)),
  isCoarsePointer = window.matchMedia("(pointer: coarse)").matches,
  maxPixelRatio = isSoftware ? 1 : isCoarsePointer ? 1.35 : 1.6,
  pixelRatio = Math.min(window.devicePixelRatio || 1, maxPixelRatio),
  scene = new Scene();
scene.background = new Color(659993);
var camera = new PerspectiveCamera(gameConfig.introCamera.fov, window.innerWidth / window.innerHeight, 0.12, 3e4),
  terrain,
  sunRig,
  vehicleModel,
  post,
  vehicle,
  cameraRig,
  snow,
  ruts,
  world,
  horizon,
  audio = null,
  nightKit = null,
  gameState = "loading",
  dom = {},
  transitionStart = 0,
  driveStartedAt = 0,
  lastFrameTime = 0,
  elapsedTime = 0,
  discovered = new Set(),
  targetLandmark = null,
  drivingClassAdded = !1,
  hintTimer = 0,
  helpOpen = !1,
  finaleOpen = !1,
  finaleScheduled = !1,
  discoveryTimer = 0,
  discoveryTimerUnused = 0,
  finaleTimer = 0,
  muted = !1,
  lightsOn = !0,
  nightUnlocked = !1,
  isNight = !1,
  nightFade = null,
  freeView = null,
  lastSurface = "",
  hudAccumulator = 0,
  toastMessage = "",
  toastTimer = 0;
async function boot() {
  setProgress(4, "正在架设相机");
  let r = new TextureLoader(),
    e = (h) => r.loadAsync(h),
    t = loadHeightmap(assetUrl.height).then((h) => (setProgress(26, "正在铺开冰面"), h)),
    n = Promise.all([
      e(assetUrl.snowDiffuse),
      e(assetUrl.snowNormal),
      e(assetUrl.snowRough),
      e(assetUrl.iceDiffuse),
      e(assetUrl.iceNormal),
      e(assetUrl.iceRough),
    ]).then((h) => {
      let [d, p, u, f, x, g] = h,
        m = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      for (let y of h) ((y.wrapS = y.wrapT = RepeatWrapping), (y.anisotropy = m));
      return (
        (d.colorSpace = SRGBColorSpace),
        (f.colorSpace = SRGBColorSpace),
        (p.colorSpace = NoColorSpace),
        (u.colorSpace = NoColorSpace),
        (x.colorSpace = NoColorSpace),
        (g.colorSpace = NoColorSpace),
        setProgress(46, "正在打磨雪粒"),
        {
          diffuse: d,
          normal: p,
          roughness: u,
          iceDiffuse: f,
          iceNormal: x,
          iceRough: g,
        }
      );
    }),
    i = loadSky(scene, renderer).then((h) => (setProgress(70, "正在等一场极地黄昏"), h)),
    s = (async () => {
      try {
        await Promise.all([
          document.fonts.load("700 152px Manrope"),
          document.fonts.load("600 20px Manrope"),
          document.fonts.load("500 20px Manrope"),
          document.fonts.load('300 100px "Noto Serif SC"'),
          document.fonts.ready,
        ]);
      } catch {}
    })(),
    [a, o, c] = await Promise.all([t, n, i]);
  (await s, (sunRig = c), setProgress(80, "正在组装六驱越野车"));
  let l = isSoftware || isCoarsePointer ? "medium" : "high";
  ((terrain = new Terrain(scene, a, o, {
    quality: l,
  })),
    (vehicleModel = new VehicleModel(scene, terrain, {
      quality: isSoftware ? "medium" : "high",
    })),
    vehicleModel.place(gameConfig.car.x, gameConfig.car.z, gameConfig.car.heading),
    (vehicle = new Vehicle(terrain, gameConfig.car)),
    (cameraRig = new CameraRig(camera, terrain)),
    cameraRig.setIntroPose(0, !0),
    (post = new PostPipeline(renderer, scene, camera, {
      quality: "high",
    })),
    (snow = new SnowSystem(scene, terrain)),
    (ruts = new Ruts(scene, terrain)),
    ruts.seed(gameConfig.car.x, gameConfig.car.z, gameConfig.car.heading, 130),
    setProgress(91, "正在冰原上安放六处地标"),
    (world = buildWorld(scene, terrain, o, {
      quality: isSoftware ? "medium" : "high",
    })),
    (vehicle.colliders = world.colliders),
    (horizon = buildHorizon(scene, {
      quality: isSoftware ? "medium" : "high",
    })),
    (audio = new AudioEngine()),
    (nightKit = createNightKit(scene, renderer)),
    sunRig.updateShadowFocus(
      gameConfig.car.x,
      terrain.heightAt(gameConfig.car.x, gameConfig.car.z) + 1.4,
      gameConfig.car.z
    ),
    initUi(),
    onResize(),
    window.addEventListener("resize", onResize),
    window.addEventListener("orientationchange", () => setTimeout(onResize, 180)),
    await renderer.compileAsync(scene, camera).catch(() => {}),
    setProgress(100, "底片冲洗完成"),
    await new Promise((h) => setTimeout(h, 420)),
    document.body.classList.remove("loading"),
    document.body.classList.add("ready"),
    (gameState = "intro"),
    resetClock(),
    requestAnimationFrame(mainLoop),
    searchParams.has("skipintro") && setTimeout(() => skipIntro(), 160),
    (window.__icefield = createDebugApi()));
}
