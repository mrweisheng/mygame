// [Expedition] 美术令牌：biome 配色/光照/天气池/地图色/站点类型/渲染预算（单一真源）
(function () {
  const ART = (FHX.ART = {
    version: 1,
    // 界面色（expedition/ui.js 注入样式与地图绘制共用）
    ui: {
      ink: '#071016', panel: '#0c151d', panel2: '#141f2a', text: '#eef4f8', textDim: '#9fb3c2',
      accent: '#e58a55', accentSoft: '#f1b48b', warm: '#ffb37a', ok: '#83cfad', mint: '#8fd9b5',
      paperWarm: '#f4f0e7', line: 'rgba(255,255,255,.14)', lineSoft: 'rgba(255,255,255,.08)',
      mapBg: '#0c151d', mapPaper: 'rgba(180,210,225,.06)',
    },
    // 天气：所有倍率叠加到 biome 的基础 env / 胶片 / 雪粒 / 抓地上
    weather: {
      clear: { id: 'clear', cn: '晴', en: 'CLEAR', fog: 1, sun: 1, exposure: 1, bloom: 1, bg: 1, env: 1, warmth: 0, snow: 1, grip: 1, risk: 1 },
      snow: { id: 'snow', cn: '小雪', en: 'LIGHT SNOW', fog: 1.45, sun: 0.8, exposure: 0.97, bloom: 0.9, bg: 0.96, env: 0.96, warmth: -0.02, snow: 1.35, grip: 0.94, risk: 1.2 },
      blizzard: { id: 'blizzard', cn: '暴雪', en: 'BLIZZARD', fog: 2.8, sun: 0.42, exposure: 0.9, bloom: 0.7, bg: 0.86, env: 0.86, warmth: -0.06, snow: 2.0, grip: 0.82, risk: 1.7 },
      mist: { id: 'mist', cn: '薄雾', en: 'MIST', fog: 1.32, sun: 0.84, exposure: 0.98, bloom: 0.92, bg: 0.96, env: 0.94, warmth: 0.02, snow: 0.2, grip: 0.97, risk: 1.1 },
      dust: { id: 'dust', cn: '扬沙', en: 'DUST', fog: 1.65, sun: 0.82, exposure: 0.95, bloom: 0.82, bg: 0.9, env: 0.9, warmth: 0.05, snow: 0.1, grip: 0.93, risk: 1.25 },
    },
    // 夜晚外观：极夜 + 极光状态
    night: {
      sunColor: 0xa7c6ff, sunIntensity: 0.42, fog: 0x081724, fogDensity: 0.00016, exposure: 0.9, bg: 1.15, env: 0.56,
      bloom: 0.26, bloomThreshold: 0.84, bloomRadius: 0.46, filmWarmth: 0.3, filmSaturation: 1.12, filmContrast: 1.06,
      vignette: 0.44, grain: 0.056, skyRot: 0.32, snow: 0.42, lightBoost: 1.9,
    },
    // biome：配色、光照、世界/远山/地图令牌、天气池
    biomes: {
      tundra: {
        art: 'tundra', field: 'frost', reuseOriginal: true, scatter: 'grass',
        palette: { packed: [0.87, 0.91, 0.98], deep: [0.82, 0.88, 0.97], ice: [0.34, 0.66, 0.88], gravel: [0.58, 0.58, 0.58], rock: [0.3, 0.33, 0.38], mud: [0.36, 0.36, 0.38] },
        env: { skyRot: -0.8826, sunDir: [0.02, 0.1158, 0.9933], sunColor: 0xfff0dd, sunIntensity: 2.85, fog: 0xb4c7d2, fogDensity: 0.00058, exposure: 0.68, bg: 0.86, env: 0.5 },
        vistaEnv: { sunDir: [-0.24, 0.075, 0.968], sunColor: 0xffb26a, sunIntensity: 2.35, fog: 0xd8b18c, fogDensity: 0.00072, exposure: 0.72, bg: 0.94, env: 0.52 },
        terrain: { mountainAmp: 1.0, treeKind: 'polar' },
        weatherPool: [['clear', 45], ['snow', 37], ['blizzard', 18]],        film: { warmth: 1.0, saturation: 1.08, contrast: 1.09, vignette: 0.36 },
        water: { deep: 0x123a44, shallow: 0x2e7080, skyTop: 0x5f93b5, skyHorizon: 0xf0d6b8 },

        world: { rock: 0x55514c, rockAlt: 0x5c6878, cliff: 0x363a40, iceLake: 0x9fd4ef, iceLakeRough: 0.08, iceLakeOn: true, tent: [0xe1622b], treeTrunk: 0xe7e0d2, treeColors: [0xd9772b, 0xe3a13a, 0xc65128, 0xe6c25c, 0xb54628, 0xd9903d], grassColors: [0x6f7252, 0x87805a, 0x5c6650, 0x94855e] },
        backdrop: { haze: 0xc3d6e2, snow: 0xf2f6fb, rock: 0x46586c, peak: 880, snowMix: 0.95 },
        map: { bg0: '#0e1a24', bg1: '#16242e', road: 'rgba(214,232,244,.6)', dot: '#8bd4c2', minimapBg: 'rgba(18,32,44,.92)' },
      },
      glacier: {
        art: 'glacier', field: 'frost', reuseOriginal: false, scatter: 'grass',
        palette: { packed: [0.84, 0.89, 0.97], deep: [0.8, 0.86, 0.96], ice: [0.28, 0.62, 0.9], gravel: [0.5, 0.52, 0.56], rock: [0.25, 0.29, 0.36], mud: [0.34, 0.36, 0.4] },
        env: { skyRot: -0.8826, sunDir: [0.04, 0.12, 0.99], sunColor: 0xe4f0ff, sunIntensity: 2.7, fog: 0xaec6d8, fogDensity: 0.00062, exposure: 0.7, bg: 0.88, env: 0.52 },
        vistaEnv: { sunDir: [-0.28, 0.075, 0.96], sunColor: 0xffc890, sunIntensity: 2.3, fog: 0xcdd9e6, fogDensity: 0.00078, exposure: 0.72, bg: 0.94, env: 0.53 },
        terrain: { mountainAmp: 1.0, treeKind: 'polar' },
        weatherPool: [['clear', 40], ['snow', 35], ['blizzard', 25]],        film: { warmth: 0.92, saturation: 1.02, contrast: 1.13, vignette: 0.38 },
        water: { deep: 0x123a44, shallow: 0x2e7080, skyTop: 0x5f93b5, skyHorizon: 0xdce6f0 },

        world: { rock: 0x55514c, rockAlt: 0x5c6878, cliff: 0x363a40, iceLake: 0x9fd4ef, iceLakeRough: 0.08, iceLakeOn: true, tent: [0xe1622b], treeTrunk: 0xe7e0d2, treeColors: [0xd9772b, 0xe3a13a, 0xc65128, 0xe6c25c, 0xb54628, 0xd9903d], grassColors: [0x6f7252, 0x87805a, 0x5c6650, 0x94855e] },
        backdrop: { haze: 0xc3d6e2, snow: 0xf2f6fb, rock: 0x46586c, peak: 880, snowMix: 0.95 },
        map: { bg0: '#0e1a24', bg1: '#16242e', road: 'rgba(190,222,244,.62)', dot: '#8bd4c2', minimapBg: 'rgba(18,32,44,.92)' },
      },
      plains: {
        art: 'plains', field: 'frost', reuseOriginal: false, scatter: 'grass',
        palette: { packed: [0.8, 0.73, 0.6], deep: [0.74, 0.68, 0.56], ice: [0.42, 0.63, 0.74], gravel: [0.65, 0.53, 0.37], rock: [0.5, 0.36, 0.25], mud: [0.4, 0.3, 0.21] },
        env: { skyRot: -0.8826, sunDir: [-0.04, 0.12, 0.99], sunColor: 0xffe4c4, sunIntensity: 2.95, fog: 0xc9b295, fogDensity: 0.00074, exposure: 0.72, bg: 0.92, env: 0.55 },
        vistaEnv: { sunDir: [-0.3, 0.075, 0.95], sunColor: 0xffb070, sunIntensity: 2.4, fog: 0xd9b58a, fogDensity: 0.00085, exposure: 0.74, bg: 0.97, env: 0.56 },
        terrain: { mountainAmp: 1.0, treeKind: 'polar' },
        weatherPool: [['clear', 50], ['mist', 25], ['dust', 25]],        film: { warmth: 1.08, saturation: 1.1, contrast: 1.0, vignette: 0.34 },
        water: { deep: 0x1a3d40, shallow: 0x3a7a74, skyTop: 0x6b95ad, skyHorizon: 0xe8c9a0 },

        world: { rock: 0x55514c, rockAlt: 0x5c6878, cliff: 0x363a40, iceLake: 0x9fd4ef, iceLakeRough: 0.08, iceLakeOn: true, tent: [0xe1622b], treeTrunk: 0xe7e0d2, treeColors: [0xd9772b, 0xe3a13a, 0xc65128, 0xe6c25c, 0xb54628, 0xd9903d], grassColors: [0x6f7252, 0x87805a, 0x5c6650, 0x94855e] },
        backdrop: { haze: 0xc3d6e2, snow: 0xf2f6fb, rock: 0x46586c, peak: 880, snowMix: 0.95 },
        map: { bg0: '#0e1a24', bg1: '#16242e', road: 'rgba(232,190,132,.6)', dot: '#8bd4c2', minimapBg: 'rgba(18,32,44,.92)' },
      },
      lake: {
        art: 'lake', field: 'frost', reuseOriginal: false, scatter: 'grass',
        palette: { packed: [0.82, 0.9, 0.98], deep: [0.76, 0.88, 0.99], ice: [0.22, 0.6, 0.95], gravel: [0.45, 0.52, 0.58], rock: [0.22, 0.3, 0.42], mud: [0.3, 0.36, 0.44] },
        env: { skyRot: -0.8826, sunDir: [0.05, 0.13, 0.99], sunColor: 0xeaf4ff, sunIntensity: 2.75, fog: 0xa9cbd8, fogDensity: 0.00062, exposure: 0.7, bg: 0.88, env: 0.52 },
        vistaEnv: { sunDir: [-0.3, 0.08, 0.95], sunColor: 0xffc890, sunIntensity: 2.3, fog: 0xc9d8e6, fogDensity: 0.00074, exposure: 0.72, bg: 0.94, env: 0.54 },
        terrain: { mountainAmp: 0.92, treeKind: 'polar' },
        weatherPool: [['clear', 42], ['snow', 33], ['mist', 25]], film: { warmth: 0.86, saturation: 1.02, contrast: 1.12, vignette: 0.38 },
        water: { deep: 0x123c56, shallow: 0x3a8aaa, skyTop: 0x5c95bc, skyHorizon: 0xd8e4ee },
        world: { rock: 0x4e5866, rockAlt: 0x5d7086, cliff: 0x33404f, iceLake: 0x8fd0f4, iceLakeRough: 0.06, iceLakeOn: true, tent: [0x3f6e95, 0xe1622b], treeTrunk: 0xe7e0d2, treeColors: [0xd9772b, 0xe3a13a, 0xc65128, 0xe6c25c, 0xb54628, 0xd9903d], grassColors: [0x6d7c7c, 0x7e8d8a, 0x5e6e70, 0x8c9a96] },
        backdrop: { haze: 0xbfd6e2, snow: 0xf0f8ff, rock: 0x3e5268, peak: 920, snowMix: 0.98 },
        map: { bg0: '#0d1b2a', bg1: '#142a3c', road: 'rgba(190,226,246,.6)', dot: '#7fd4e8', minimapBg: 'rgba(16,32,46,.92)' },
      },
      geothermal: {
        art: 'geothermal', field: 'frost', reuseOriginal: false, scatter: 'grass',
        palette: { packed: [0.62, 0.52, 0.42], deep: [0.55, 0.45, 0.36], ice: [0.45, 0.6, 0.62], gravel: [0.6, 0.46, 0.32], rock: [0.46, 0.28, 0.2], mud: [0.33, 0.23, 0.16] },
        env: { skyRot: -0.8826, sunDir: [-0.06, 0.12, 0.99], sunColor: 0xffe2c0, sunIntensity: 2.9, fog: 0xd0b49a, fogDensity: 0.0007, exposure: 0.72, bg: 0.92, env: 0.55 },
        vistaEnv: { sunDir: [-0.3, 0.075, 0.95], sunColor: 0xffa868, sunIntensity: 2.45, fog: 0xe0b28a, fogDensity: 0.00082, exposure: 0.74, bg: 0.98, env: 0.58 },
        terrain: { mountainAmp: 0.78, treeKind: 'polar' },
        weatherPool: [['clear', 46], ['mist', 34], ['dust', 20]], film: { warmth: 1.16, saturation: 1.14, contrast: 1.04, vignette: 0.34 },
        water: { deep: 0x1c4a44, shallow: 0x3f9a86, skyTop: 0x7aa6aa, skyHorizon: 0xe8d2b0 },
        world: { rock: 0x6b4a38, rockAlt: 0x7a5a44, cliff: 0x4f3224, iceLake: 0x6fb9ae, iceLakeRough: 0.18, iceLakeOn: false, tent: [0xb9573a, 0xc27a3a], treeTrunk: 0x8a6a50, treeColors: [0xb5632c, 0xc47a32, 0x9c4e26, 0xd0a04a, 0xa85028, 0xc88a3a], grassColors: [0x8a7a52, 0x9a8658, 0x7a6c4a, 0xa89462] },
        backdrop: { haze: 0xd4bba4, snow: 0xe6d8c8, rock: 0x6b4a38, peak: 720, snowMix: 0.35 },
        map: { bg0: '#1f1712', bg1: '#2b2018', road: 'rgba(236,196,148,.6)', dot: '#e9a15e', minimapBg: 'rgba(42,32,24,.92)' },
      },
      fjord: {
        art: 'fjord', field: 'frost', reuseOriginal: false, scatter: 'grass',
        palette: { packed: [0.8, 0.86, 0.9], deep: [0.74, 0.82, 0.88], ice: [0.3, 0.68, 0.85], gravel: [0.42, 0.46, 0.48], rock: [0.2, 0.26, 0.32], mud: [0.28, 0.3, 0.32] },
        env: { skyRot: -0.8826, sunDir: [0.08, 0.11, 0.99], sunColor: 0xe6f0f8, sunIntensity: 2.65, fog: 0xb2c8d2, fogDensity: 0.00072, exposure: 0.7, bg: 0.86, env: 0.5 },
        vistaEnv: { sunDir: [-0.24, 0.075, 0.97], sunColor: 0xffb878, sunIntensity: 2.25, fog: 0xd8c0aa, fogDensity: 0.00086, exposure: 0.72, bg: 0.92, env: 0.52 },
        terrain: { mountainAmp: 1.0, treeKind: 'polar' },
        weatherPool: [['clear', 28], ['snow', 30], ['blizzard', 14], ['mist', 28]], film: { warmth: 0.82, saturation: 0.98, contrast: 1.1, vignette: 0.4 },
        water: { deep: 0x0e3340, shallow: 0x2f7e8a, skyTop: 0x5a8fae, skyHorizon: 0xd9e0e2 },
        world: { rock: 0x414c56, rockAlt: 0x4d5c68, cliff: 0x2c3741, iceLake: 0x9fd4ef, iceLakeRough: 0.08, iceLakeOn: true, tent: [0x2f5d7a, 0xe1622b], treeTrunk: 0xe7e0d2, treeColors: [0xd9772b, 0xe3a13a, 0xc65128, 0xe6c25c, 0xb54628, 0xd9903d], grassColors: [0x627074, 0x728286, 0x546266, 0x829296] },
        backdrop: { haze: 0xbacbd5, snow: 0xeef4f8, rock: 0x3b4a58, peak: 760, snowMix: 0.8 },
        map: { bg0: '#0c1a22', bg1: '#142a34', road: 'rgba(198,224,236,.6)', dot: '#8fd4c8', minimapBg: 'rgba(16,32,40,.92)' },
      },
      autumn: {
        art: 'autumn', field: 'valley', reuseOriginal: false, scatter: 'trees',
        palette: { packed: [0.52, 0.45, 0.22], deep: [0.43, 0.36, 0.18], ice: [0.24, 0.45, 0.47], gravel: [0.68, 0.55, 0.36], rock: [0.5, 0.38, 0.29], mud: [0.32, 0.23, 0.14] },
        env: { skyRot: 1.42, sunDir: [0.42, 0.2, 0.88], sunColor: 0xffd3a0, sunIntensity: 3.05, fog: 0xc9a67c, fogDensity: 0.00085, exposure: 0.69, bg: 0.92, env: 0.56 },
        vistaEnv: { sunDir: [-0.5, 0.075, 0.86], sunColor: 0xff9f5c, sunIntensity: 2.5, fog: 0xe0ab7c, fogDensity: 0.00095, exposure: 0.74, bg: 1.0, env: 0.6 },
        terrain: { mountainAmp: 0.82, treeKind: 'autumn' },
        weatherPool: [['clear', 58], ['mist', 30], ['dust', 12]],        film: { warmth: 1.12, saturation: 1.15, contrast: 1.06, vignette: 0.37 },
        water: { deep: 0x0d3138, shallow: 0x2b7a80, skyTop: 0x5b8fb3, skyHorizon: 0xf2c48a },

        world: { rock: 0x8b5c3d, rockAlt: 0x6e5a48, cliff: 0x8b5c3d, iceLake: 0x3f7f91, iceLakeRough: 0.16, iceLakeOn: false, tent: [0xc27a3a, 0xb9573a], treeTrunk: 0xe7e0d2, treeColors: [0xd9772b, 0xe3a13a, 0xc65128, 0xe6c25c, 0xb54628, 0xd9903d], coniferColors: [0x3f5738, 0x4a6340, 0x566b3f], grassColors: [0x6f7252, 0x87805a, 0x5c6650, 0x94855e] },
        backdrop: { haze: 0xc9a67c, snow: 0xd6b896, rock: 0x7b6552, peak: 640, snowMix: 0.55 },
        map: { bg0: '#1a2320', bg1: '#223029', road: 'rgba(238,206,160,.6)', dot: '#f0b25c', minimapBg: 'rgba(36,44,36,.92)' },
      },
    },
    // 站点类型注册表：新地图只能使用这里登记过的 type；未登记的类型校验报错
    siteTypes: {
      ridge: { tier: 'kit' }, col: { tier: 'kit' }, blueice: { tier: 'kit' }, 'ice-tongue': { tier: 'kit' },
      crevasses: { tier: 'kit' }, icefall: { tier: 'kit' }, 'glacier-lake': { tier: 'kit' }, lake: { tier: 'kit' },
      camp: { tier: 'kit' }, 'old-camp': { tier: 'kit' }, 'ancient-camp': { tier: 'kit' }, 'riverside-camp': { tier: 'kit' },
      gate: { tier: 'kit' }, station: { tier: 'kit' }, tower: { tier: 'kit' }, 'cable-station': { tier: 'kit' },
      'sunken-station': { tier: 'kit' }, mesa: { tier: 'kit' }, bones: { tier: 'kit' }, mine: { tier: 'kit' },
      dunes: { tier: 'kit' }, riverbed: { tier: 'kit' }, river: { tier: 'kit' }, convoy: { tier: 'kit' },
      lookout: { tier: 'kit' }, waterfall: { tier: 'kit' }, mill: { tier: 'kit' }, grove: { tier: 'kit' }, bridge: { tier: 'kit' },
      wreck: { tier: 'hero' }, arch: { tier: 'hero' },
      lighthouse: { tier: 'hero' }, harbor: { tier: 'kit' }, icefloe: { tier: 'kit' }, 'ice-tower': { tier: 'kit' },
      headframe: { tier: 'hero' }, town: { tier: 'kit' }, geyser: { tier: 'kit' }, hotspring: { tier: 'kit' },
      outpost: { tier: 'kit' }, relay: { tier: 'kit' },
    },
    // 渲染预算：check:visual / check:scenic 使用
    budgets: {
      calls: 800, triangles: 1200000, geometries: 800, textures: 56,
    },
  });

  // ---------- 时间与季节（贯穿全项目的环境导演） ----------
  ART.timeCycle = { dayMinutes: 48, startHour: 17.2, seasonDays: 1 };
  ART.seasonOrder = ['autumn', 'winter', 'spring', 'summer'];
  ART.seasonDefs = {
    spring: { cn: '春', en: 'SPRING', sunrise: 6.0, sunset: 18.4, elevScale: 1.02, fogMul: 1.04, sunMul: 0.98, skyTint: 0xf2fff0, film: { warmth: 0.02, saturation: 1.02, contrast: 1.0 } },
    summer: { cn: '夏', en: 'SUMMER', sunrise: 4.8, sunset: 20.0, elevScale: 1.14, fogMul: 0.9, sunMul: 1.06, skyTint: 0xeaf6ff, film: { warmth: 0.04, saturation: 1.04, contrast: 1.02 } },
    autumn: { cn: '秋', en: 'AUTUMN', sunrise: 6.5, sunset: 18.0, elevScale: 1.0, fogMul: 1.0, sunMul: 1.0, skyTint: 0xfff0dc, film: { warmth: 0.0, saturation: 1.0, contrast: 1.0 } },
    winter: { cn: '冬', en: 'WINTER', sunrise: 7.6, sunset: 16.8, elevScale: 0.74, fogMul: 1.16, sunMul: 0.92, skyTint: 0xe6f0ff, film: { warmth: -0.04, saturation: 0.97, contrast: 1.05 } },
  };
  // 时段关键帧（以 17.2 时金色黄昏为基准）；0 与 24 相同，便于循环插值
  ART.timeKeys = [
    { hour: 0.0, sunMul: 0.16, fogMul: 1.2, expMul: 0.95, warmAdd: -0.04, satMul: 0.98, sunMix: 0.92, fogMix: 0.9, cloudCover: 0.22, stars: 1, zenith: 0x050b18, horizon: 0x0c1a2c, cloud: 0x162436, cloudShade: 0x080f1a, skySun: 0x8fb3e0 },
    { hour: 4.8, sunMul: 0.2, fogMul: 1.25, expMul: 0.96, warmAdd: -0.02, satMul: 0.98, sunMix: 0.85, fogMix: 0.85, cloudCover: 0.25, stars: 0.7, zenith: 0x0a1428, horizon: 0x2a2438, cloud: 0x2c2a44, cloudShade: 0x14162a, skySun: 0xb090c0 },
    { hour: 6.6, sunMul: 0.55, fogMul: 1.12, expMul: 0.94, warmAdd: 0.08, satMul: 1.04, sunMix: 0.72, fogMix: 0.65, cloudCover: 0.34, stars: 0.18, zenith: 0x2a4a78, horizon: 0xf0a070, cloud: 0xf2b292, cloudShade: 0x6f5a78, skySun: 0xffb070 },
    { hour: 9.0, sunMul: 1.02, fogMul: 1.0, expMul: 1.04, warmAdd: 0.02, satMul: 1.02, sunMix: 0.55, fogMix: 0.32, cloudCover: 0.42, stars: 0, zenith: 0x2a66a8, horizon: 0xaccbe6, cloud: 0xf2f5f8, cloudShade: 0x8f9eae, skySun: 0xfff2dd },
    { hour: 12.0, sunMul: 1.22, fogMul: 0.88, expMul: 1.06, warmAdd: -0.01, satMul: 1.03, sunMix: 0.6, fogMix: 0.34, cloudCover: 0.44, stars: 0, zenith: 0x2a6cc4, horizon: 0xb4d2ec, cloud: 0xffffff, cloudShade: 0x9aa9ba, skySun: 0xfffaf0 },
    { hour: 15.5, sunMul: 1.12, fogMul: 0.96, expMul: 1.02, warmAdd: 0.02, satMul: 1.02, sunMix: 0.45, fogMix: 0.3, cloudCover: 0.42, stars: 0, zenith: 0x2f66aa, horizon: 0xc8cdc8, cloud: 0xf6efe2, cloudShade: 0x9a9a9c, skySun: 0xfff0d2 },
    { hour: 17.2, sunMul: 1.0, fogMul: 1.0, expMul: 1.0, warmAdd: 0.0, satMul: 1.0, sunMix: 0.0, fogMix: 0.0, cloudCover: 0.36, stars: 0, zenith: 0x335f8f, horizon: 0xe8b98a, cloud: 0xf2d2ae, cloudShade: 0x8a8a98, skySun: 0xffd2a2 },
    { hour: 18.6, sunMul: 0.78, fogMul: 1.08, expMul: 0.98, warmAdd: 0.08, satMul: 1.06, sunMix: 0.55, fogMix: 0.45, cloudCover: 0.34, stars: 0.08, zenith: 0x2b3f6e, horizon: 0xe07a50, cloud: 0xd98a6a, cloudShade: 0x5c4d66, skySun: 0xff8a55 },
    { hour: 19.6, sunMul: 0.3, fogMul: 1.18, expMul: 0.96, warmAdd: 0.02, satMul: 1.02, sunMix: 0.82, fogMix: 0.72, cloudCover: 0.28, stars: 0.55, zenith: 0x14264a, horizon: 0x3a4a70, cloud: 0x4a5a7a, cloudShade: 0x1e2a44, skySun: 0xb0a0d0 },
    { hour: 21.4, sunMul: 0.16, fogMul: 1.2, expMul: 0.95, warmAdd: -0.04, satMul: 0.98, sunMix: 0.92, fogMix: 0.9, cloudCover: 0.22, stars: 1, zenith: 0x050b18, horizon: 0x0c1a2c, cloud: 0x162436, cloudShade: 0x080f1a, skySun: 0x8fb3e0 },
    { hour: 24.0, sunMul: 0.16, fogMul: 1.2, expMul: 0.95, warmAdd: -0.04, satMul: 0.98, sunMix: 0.92, fogMix: 0.9, cloudCover: 0.22, stars: 1, zenith: 0x050b18, horizon: 0x0c1a2c, cloud: 0x162436, cloudShade: 0x080f1a, skySun: 0x8fb3e0 },
  ];

  // 每图的四季变体：秋 = 当前基底外观（identity）；春/夏/冬在配色、植被、天气池、粒子、水面、胶片上覆盖
  const identitySeason = (extra) => Object.assign({ terrain: { tint: [1, 1, 1], mix: 0, snow: 0 }, film: {}, particles: 'none', weatherPool: null }, extra || {});
  const frostSeasons = {
    spring: { weatherPool: [['clear', 54], ['snow', 24], ['mist', 22]], particles: 'pollen', terrain: { tint: [0.94, 1.0, 0.9], mix: 0.22, snow: 0 }, film: { warmth: 0.04, saturation: 1.04, contrast: 1.0 }, sky: { zenith: 0x32699a, horizon: 0xdde2dd, cloud: 0xf4f6f4, cloudShade: 0x96a0aa }, foliage: { grass: [0x7c8a5a, 0x8a9a62, 0x6c7a50, 0x9aa86c] } },
    summer: { weatherPool: [['clear', 56], ['mist', 24], ['dust', 20]], particles: 'pollen', terrain: { tint: [0.88, 0.96, 0.86], mix: 0.3, snow: 0 }, film: { warmth: 0.04, saturation: 1.05, contrast: 1.02 }, sky: { zenith: 0x2c6cb6, horizon: 0xcfe0ec, cloud: 0xffffff, cloudShade: 0xa4b4c4 }, foliage: { grass: [0x6a7f4c, 0x7a8f56, 0x5c7244, 0x8a9c62] } },
    autumn: identitySeason({ weatherPool: [['clear', 48], ['snow', 32], ['mist', 20]], particles: 'diamond', sky: { zenith: 0x335f8f, horizon: 0xe2c6a2, cloud: 0xf0dcc0, cloudShade: 0x8a8e9c } }),
    winter: { weatherPool: [['snow', 40], ['clear', 28], ['blizzard', 32]], particles: 'diamond', terrain: { tint: [0.9, 0.96, 1.08], mix: 0.28, snow: 0.22 }, film: { warmth: -0.05, saturation: 0.96, contrast: 1.08 }, sky: { zenith: 0x3b5f88, horizon: 0xd2dbe6, cloud: 0xe8eef6, cloudShade: 0x8a96a4 }, foliage: { grass: [0x8e949a, 0x9aa0a6, 0x80868c, 0xa6acb2] } },
  };
  const autumnSeasons = {
    spring: { weatherPool: [['clear', 52], ['mist', 36], ['dust', 12]], particles: 'petals', terrain: { tint: [0.84, 1.08, 0.62], mix: 0.55, snow: 0 }, film: { warmth: 0.02, saturation: 1.06, contrast: 1.0 }, sky: { zenith: 0x2f6790, horizon: 0xe6d6c2, cloud: 0xf6f2ea, cloudShade: 0x8a95a2 }, water: { deep: 0x123f3c, shallow: 0x2f8a72, skyTop: 0x5f9fc0, skyHorizon: 0xd8e8dc }, foliage: { tree: [0x86b85a, 0xf2a7c0, 0xe98aa8, 0xa7cf6b, 0x6fa554, 0xe6c06a], conifer: [0x35553a, 0x3f6444, 0x4b7049], grass: [0x7f9a5a, 0x8fa862, 0x6d8a52, 0x9ab06a] } },
    summer: { weatherPool: [['clear', 64], ['mist', 22], ['dust', 14]], particles: 'pollen', terrain: { tint: [0.78, 1.04, 0.54], mix: 0.6, snow: 0 }, film: { warmth: 0.03, saturation: 1.06, contrast: 1.02 }, sky: { zenith: 0x2a6ab8, horizon: 0xcfe3f0, cloud: 0xffffff, cloudShade: 0xa8bccf }, water: { deep: 0x0f3d3a, shallow: 0x2e8a72, skyTop: 0x5598c2, skyHorizon: 0xe8e8c8 }, foliage: { tree: [0x4f8a3a, 0x5f9a44, 0x6faa4e, 0x86b85a, 0x3f7a34, 0x9ab85a], conifer: [0x2f4c34, 0x385a3d, 0x426648], grass: [0x6f8e4a, 0x7f9c52, 0x5f8244, 0x8aa65a] } },
    autumn: identitySeason({ weatherPool: [['clear', 58], ['mist', 30], ['dust', 12]], particles: 'leaves', sky: { zenith: 0x35678f, horizon: 0xf0bd85, cloud: 0xf6d6aa, cloudShade: 0x8f7f76 } }),
    winter: { weatherPool: [['snow', 46], ['clear', 30], ['blizzard', 24]], particles: 'snow', terrain: { tint: [0.92, 0.98, 1.14], mix: 0.35, snow: 0.92 }, film: { warmth: -0.04, saturation: 0.96, contrast: 1.05 }, sky: { zenith: 0x3d5f86, horizon: 0xd4dde6, cloud: 0xeef2f6, cloudShade: 0x8d98a6 }, water: { deep: 0x16303c, shallow: 0x3a6a7a, skyTop: 0x4f7fa8, skyHorizon: 0xdfe6ee }, foliage: { tree: [0xd0ccc2, 0xbdb8ae, 0xdedad0, 0xa8a298, 0xe6e2d8, 0x9c968e], conifer: [0x516b5a, 0x5c7664, 0x647d6a], grass: [0xb4b4a8, 0xc2c2b6, 0xa2a296, 0xcecec2] } },
  };
  const cloneSeasons = (base, over) => {
    const out = {};
    for (const s of ['spring', 'summer', 'autumn', 'winter']) out[s] = Object.assign({}, base[s], (over && over[s]) || {});
    return out;
  };
  const lakeSeasons = cloneSeasons(frostSeasons, {
    spring: { weatherPool: [['clear', 46], ['snow', 28], ['mist', 26]], particles: 'diamond', terrain: { tint: [0.88, 0.98, 1.08], mix: 0.18, snow: 0 }, foliage: { grass: [0x6f8a8a, 0x7e9896, 0x617c7e, 0x8ca6a2] } },
    summer: { weatherPool: [['clear', 52], ['mist', 26], ['snow', 22]], particles: 'none', terrain: { tint: [0.82, 0.95, 1.06], mix: 0.22, snow: 0 }, foliage: { grass: [0x5f7f82, 0x6e8d8e, 0x527276, 0x7c9a98] } },
    autumn: { weatherPool: [['clear', 42], ['snow', 33], ['mist', 25]], particles: 'diamond', terrain: { tint: [0.9, 0.98, 1.08], mix: 0.12, snow: 0.06 }, foliage: { grass: [0x6d7c7c, 0x7e8d8a, 0x5e6e70, 0x8c9a96] } },
    winter: { weatherPool: [['snow', 42], ['clear', 22], ['blizzard', 36]], particles: 'snow', terrain: { tint: [0.88, 0.96, 1.12], mix: 0.3, snow: 0.55 }, foliage: { grass: [0x9aa6ae, 0xa8b2ba, 0x8a96a0, 0xb4bec6] } },
  });
  const geothermalSeasons = cloneSeasons(frostSeasons, {
    spring: { weatherPool: [['clear', 44], ['mist', 40], ['dust', 16]], particles: 'pollen', terrain: { tint: [0.98, 0.94, 0.86], mix: 0.2, snow: 0 }, film: { warmth: 0.04, saturation: 1.05, contrast: 1.0 }, foliage: { grass: [0x8f7f55, 0x9e8a5c, 0x7e704c, 0xad9866] } },
    summer: { weatherPool: [['clear', 50], ['mist', 40], ['dust', 10]], particles: 'none', terrain: { tint: [1.0, 0.92, 0.8], mix: 0.26, snow: 0 }, film: { warmth: 0.05, saturation: 1.08, contrast: 1.02 }, foliage: { grass: [0x8a7448, 0x988250, 0x786440, 0xa6905c] } },
    autumn: { weatherPool: [['clear', 46], ['mist', 34], ['dust', 20]], particles: 'dust', terrain: { tint: [1.02, 0.94, 0.84], mix: 0.14, snow: 0 }, foliage: { grass: [0x8a7a52, 0x9a8658, 0x7a6c4a, 0xa89462] } },
    winter: { weatherPool: [['clear', 30], ['mist', 35], ['snow', 20], ['dust', 15]], particles: 'diamond', terrain: { tint: [0.94, 0.9, 0.9], mix: 0.22, snow: 0.24 }, foliage: { grass: [0x8a8276, 0x989082, 0x7c766c, 0xa49c8e] } },
  });
  const fjordSeasons = cloneSeasons(frostSeasons, {
    spring: { weatherPool: [['clear', 30], ['mist', 45], ['snow', 25]], particles: 'diamond', terrain: { tint: [0.88, 0.98, 1.04], mix: 0.2, snow: 0 }, foliage: { grass: [0x637478, 0x738488, 0x55666a, 0x839498] } },
    summer: { weatherPool: [['clear', 36], ['mist', 54], ['dust', 10]], particles: 'pollen', terrain: { tint: [0.84, 0.96, 1.02], mix: 0.24, snow: 0 }, foliage: { grass: [0x5b7270, 0x6b8280, 0x4e6464, 0x7a9290] } },
    autumn: { weatherPool: [['clear', 28], ['snow', 30], ['blizzard', 14], ['mist', 28]], particles: 'diamond', terrain: { tint: [0.88, 0.96, 1.04], mix: 0.16, snow: 0.1 }, foliage: { grass: [0x627074, 0x728286, 0x546266, 0x829296] } },
    winter: { weatherPool: [['snow', 40], ['clear', 10], ['blizzard', 30], ['mist', 20]], particles: 'snow', terrain: { tint: [0.86, 0.94, 1.1], mix: 0.32, snow: 0.68 }, foliage: { grass: [0x8e9aa2, 0x9ca8b0, 0x808c96, 0xaab6be] } },
  });
  ART.biomes.tundra.seasons = frostSeasons;
  ART.biomes.glacier.seasons = frostSeasons;
  ART.biomes.plains.seasons = frostSeasons;
  ART.biomes.lake.seasons = lakeSeasons;
  ART.biomes.geothermal.seasons = geothermalSeasons;
  ART.biomes.fjord.seasons = fjordSeasons;
  ART.biomes.autumn.seasons = autumnSeasons;
  ART.biomes.tundra.sky = { zenith: 0x335f8f, horizon: 0xe8b98a, cloud: 0xf2d2ae, cloudShade: 0x8a8a98 };
  ART.biomes.glacier.sky = { zenith: 0x305d90, horizon: 0xdfc7a8, cloud: 0xeedcc4, cloudShade: 0x8a8c98 };
  ART.biomes.plains.sky = { zenith: 0x35608a, horizon: 0xe2b98a, cloud: 0xf0d2b0, cloudShade: 0x8e8880 };
  ART.biomes.autumn.sky = { zenith: 0x35678f, horizon: 0xf0bd85, cloud: 0xf6d6aa, cloudShade: 0x8f7f76 };
  ART.biomes.lake.sky = { zenith: 0x2c5c8f, horizon: 0xcfe0ea, cloud: 0xeef4f8, cloudShade: 0x8a98a8 };
  ART.biomes.geothermal.sky = { zenith: 0x3d6484, horizon: 0xe4bf95, cloud: 0xf4e0c4, cloudShade: 0x978778 };
  ART.biomes.fjord.sky = { zenith: 0x2d567e, horizon: 0xd2d2ce, cloud: 0xe8ecee, cloudShade: 0x88929c };

  FHX.seasonOrder = ART.seasonOrder;
  FHX.timeCycle = ART.timeCycle;
  FHX.seasonDefs = ART.seasonDefs;
  FHX.hexRgb = function (hex) {
    return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  };
  FHX.mixRgb = function (a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  function fhxSmooth(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
  FHX.seasonOf = function (pack, worldTime) {
    const order = ART.seasonOrder;
    const baseKey = (pack && pack.startSeason) || 'autumn';
    const baseIdx = Math.max(0, order.indexOf(baseKey));
    const day = Math.floor((Number.isFinite(worldTime) ? worldTime : ART.timeCycle.startHour) / 24);
    const span = Math.max(1, ART.timeCycle.seasonDays || 1);
    return order[(baseIdx + Math.floor(day / span)) % order.length];
  };
  FHX.regionFor = function (pack, regionId) {
    if (!pack || !pack.regions) return null;
    return pack.regions.find((r) => r.id === regionId) || pack.regions[0] || null;
  };
  FHX.regionAt = function (pack, x, z) {
    if (!pack) return null;
    if (typeof pack.regionAt === 'function') {
      const id = pack.regionAt(x, z);
      const r = pack.regions && pack.regions.find((v) => v.id === id);
      if (r) return r;
    }
    if (pack.regions) {
      for (const r of pack.regions) {
        const b = r.bounds;
        if (b && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return r;
      }
      return pack.regions[0] || null;
    }
    return null;
  };
  FHX.seasonTokens = function (pack, season, biome) {
    const look = FHX.artFor(pack, biome || FHX.biomeKey(pack));
    const base = (look.seasons && look.seasons[season]) || {};
    const def = ART.seasonDefs[season] || ART.seasonDefs.autumn;
    const world = Object.assign({}, look.world);
    if (base.foliage) {
      if (base.foliage.tree) world.treeColors = base.foliage.tree;
      if (base.foliage.conifer) world.coniferColors = base.foliage.conifer;
      if (base.foliage.grass) world.grassColors = base.foliage.grass;
    }
    const sky = Object.assign({}, look.sky || {}, base.sky || {});
    return Object.assign(
      { id: season, def, world, sky, water: base.water || look.water || null, terrain: base.terrain || { tint: [1, 1, 1], mix: 0, snow: 0 }, film: base.film || {}, particles: base.particles || 'none', weatherPool: base.weatherPool || look.weatherPool },
      base
    );
  };
  FHX.worldTimeForSeason = function (pack, season, hour = ART.timeCycle.startHour, worldTime = ART.timeCycle.startHour) {
    const order = ART.seasonOrder;
    const baseIdx = Math.max(0, order.indexOf((pack && pack.startSeason) || 'autumn'));
    const targetIdx = Math.max(0, order.indexOf(season));
    const curDay = Math.floor(worldTime / 24);
    const curSeasonIdx = (baseIdx + curDay) % order.length;
    const delta = (targetIdx - curSeasonIdx + order.length) % order.length;
    return (curDay + delta) * 24 + ((hour % 24) + 24) % 24;
  };
  FHX.sunAt = function (pack, season, hour) {
    const look = FHX.artFor(pack);
    const def = ART.seasonDefs[season] || ART.seasonDefs.autumn;
    const refDir = look.env.sunDir;
    const refLen = Math.hypot(refDir[0], refDir[1], refDir[2]) || 1;
    const refElev = Math.asin(Math.max(-1, Math.min(1, refDir[1] / refLen)));
    const refAz = Math.atan2(refDir[0], refDir[2]);
    // 基准最大太阳高度：始终用「秋」的白昼区间反推，避免冬季黄昏早于参考时刻时算出异常大值
    const refDef = ART.seasonDefs.autumn;
    const refT = Math.max(0.03, Math.min(0.97, (ART.timeCycle.startHour - refDef.sunrise) / (refDef.sunset - refDef.sunrise)));
    const refMax = refElev / Math.sin(Math.PI * refT);
    const h = ((Number.isFinite(hour) ? hour : 12) % 24 + 24) % 24;
    const dayT = (h - def.sunrise) / (def.sunset - def.sunrise);
    let elev;
    if (dayT >= 0 && dayT <= 1) elev = Math.sin(Math.PI * dayT) * refMax * def.elevScale;
    else {
      const nightH = h < def.sunrise ? def.sunrise - h : h - def.sunset;
      elev = -Math.min(1, nightH / 4) * 0.32;
    }
    elev = Math.max(-0.6, Math.min(1.2, elev));
    const az = refAz + (h - ART.timeCycle.startHour) * (Math.PI / 12);
    const ce = Math.cos(elev);
    const dir = [ce * Math.sin(az), Math.sin(elev), ce * Math.cos(az)];
    const nightF = 1 - fhxSmooth(-0.07, 0.04, Math.sin(elev));
    return { dir, elev, az, nightF, sunrise: def.sunrise, sunset: def.sunset, refMax };
  };
  FHX.sampleTimeKeys = function (hour) {
    const keys = ART.timeKeys;
    const h = ((Number.isFinite(hour) ? hour : 12) % 24 + 24) % 24;
    let a = keys[0], b = keys[keys.length - 1];
    for (let i = 0; i < keys.length - 1; i++) {
      if (h >= keys[i].hour && h <= keys[i + 1].hour) { a = keys[i]; b = keys[i + 1]; break; }
    }
    const span = Math.max(1e-6, b.hour - a.hour);
    let t = Math.max(0, Math.min(1, (h - a.hour) / span));
    t = t * t * (3 - 2 * t);
    const num = (k) => a[k] + (b[k] - a[k]) * t;
    const col = (k) => FHX.mixRgb(FHX.hexRgb(a[k]), FHX.hexRgb(b[k]), t);
    return {
      hour: h, sunMul: num('sunMul'), fogMul: num('fogMul'), expMul: num('expMul'), warmAdd: num('warmAdd'), satMul: num('satMul'),
      sunMix: num('sunMix'), fogMix: num('fogMix'), cloudCover: num('cloudCover'), stars: num('stars'),
      zenith: col('zenith'), horizon: col('horizon'), cloud: col('cloud'), cloudShade: col('cloudShade'), skySun: col('skySun'),
    };
  };
  FHX.phaseLabel = function (hour, nightF) {
    if (nightF > 0.75) return { id: 'night', cn: '夜' };
    if (hour < 5) return { id: 'predawn', cn: '拂晓' };
    if (hour < 8.5) return { id: 'dawn', cn: '清晨' };
    if (hour < 11) return { id: 'morning', cn: '上午' };
    if (hour < 14) return { id: 'noon', cn: '正午' };
    if (hour < 16.5) return { id: 'afternoon', cn: '午后' };
    if (hour < 18.4) return { id: 'dusk', cn: '黄昏' };
    if (hour < 20.2) return { id: 'blue', cn: '暮蓝' };
    return { id: 'night', cn: '夜' };
  };

  FHX.biomeKey = function (pack) {
    if (!pack) return 'tundra';
    if (pack.art && ART.biomes[pack.art]) return pack.art;
    if (pack.regions && pack.regions[0] && ART.biomes[pack.regions[0].biome]) return pack.regions[0].biome;
    return 'tundra';
  };
  FHX.artFor = function (pack, biome) {
    const key = biome && ART.biomes[biome] ? biome : FHX.biomeKey(pack);
    return ART.biomes[key] || ART.biomes.tundra;
  };
  FHX.weatherPreset = function (id) {
    return ART.weather[id] || ART.weather.clear;
  };
  // 按天气池权重抽一个天气；尽量避开当前天气
  FHX.rollWeather = function (pool, current, rand = Math.random) {
    const list = (pool && pool.length ? pool : [['clear', 100]]).filter(([id]) => ART.weather[id]);
    if (!list.length) return 'clear';
    const cand = list.length > 1 ? list.filter(([id]) => id !== current) : list;
    const total = cand.reduce((s, [, w]) => s + w, 0);
    let roll = rand() * total;
    for (const [id, w] of cand) {
      roll -= w;
      if (roll <= 0) return id;
    }
    return cand[cand.length - 1][0];
  };
})();
