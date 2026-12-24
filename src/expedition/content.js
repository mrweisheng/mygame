// [Expedition] 内容包：白境冰原（8×8 km / 6 区）与独立地图包「金秋河谷」（4×4 km / 3 区）
(function () {
  const S = (id, cn, en, x, z, type, extra) => Object.assign({ id, cn, en, x, z, type }, extra || {});
  const B = (id, cn, x, z, region) => ({ id, cn, en: 'AURORA BEACON', x, z, region });
  const V = (x, z, y = 10) => ({ lookAt: [x, y, z], mood: 'sunset' });
  function regionAtOf(regions) {
    return (x, z) => {
      for (const r of regions) {
        const b = r.bounds;
        if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return r.id;
      }
      return regions[0].id;
    };
  }

  // ---------------- 地图包 1：白境冰原 ----------------
  const frostRegions = [
    { id: 'tundra', cn: '冻河雪原', en: 'FROZEN TUNDRA', bounds: { x0: -1366, x1: 1366, z0: -3072, z1: 1700 }, biome: 'tundra', gateBeacon: 'beacon-tundra', requires: null },
    { id: 'plains', cn: '风蚀砂原', en: 'WIND-EATEN SANDS', bounds: { x0: -4096, x1: -1366, z0: -3072, z1: 1024 }, biome: 'plains', gateBeacon: 'beacon-plains', requires: { beacon: 'beacon-tundra', relaysRegion: 'tundra', relays: 2 } },
    { id: 'geothermal', cn: '地热矿谷', en: 'GEOTHERMAL MINES', bounds: { x0: -4096, x1: -1366, z0: 1024, z1: 5120 }, biome: 'geothermal', gateBeacon: 'beacon-geothermal', requires: { beacon: 'beacon-plains', relaysRegion: 'plains', relays: 2 } },
    { id: 'glacier', cn: '冰川雪峰', en: 'GLACIER PEAKS', bounds: { x0: -1366, x1: 1366, z0: 1700, z1: 5120 }, biome: 'glacier', gateBeacon: 'beacon-glacier', requires: { beacon: 'beacon-geothermal', relaysRegion: 'geothermal', relays: 2 } },
    { id: 'fjord', cn: '冰峡湾·冻港', en: 'FROZEN FJORD', bounds: { x0: 1366, x1: 4096, z0: 1024, z1: 5120 }, biome: 'fjord', gateBeacon: 'beacon-fjord', requires: { beacon: 'beacon-glacier', relaysRegion: 'glacier', relays: 2 } },
    { id: 'lake', cn: '镜冰湖群', en: 'MIRROR ICE LAKES', bounds: { x0: 1366, x1: 4096, z0: -3072, z1: 1024 }, biome: 'lake', gateBeacon: 'beacon-lake', requires: { beacon: 'beacon-fjord', relaysRegion: 'fjord', relays: 2 } },
  ];

  const frost = {
    id: 'frost',
    art: 'tundra',
    startSeason: 'autumn',
    number: '01',
    cn: '白境冰原',
    en: 'FROZEN HORIZON',
    subtitle: '冻河雪原 · 风蚀砂原 · 地热矿谷 · 冰川雪峰 · 冰峡湾 · 镜冰湖群',
    bounds: { x0: -4096, x1: 4096, z0: -3072, z1: 5120 },
    spawn: { x: -2.6, z: -0.6, heading: 0.19 },
    seed: 20261223,
    regionOrder: frostRegions.map((r) => r.id),
    regions: frostRegions,
    regionAt: regionAtOf(frostRegions),
    sites: [
      // ---- 冻河雪原（10）----
      S('ridge', '风蚀冰脊', 'WIND RIDGE', -52, 185, 'ridge'),
      S('lake', '镜湖', 'MIRROR LAKE', -470, 210, 'lake', { vista: V(-520, 290, 6) }),
      S('blueice', '蓝冰', 'BLUE ICE', 116, 392, 'blueice'),
      S('convoy', '搁浅车队', 'STRANDED CONVOY', 520, 380, 'convoy', { relay: true }),
      S('wreck', '冻船', 'FROZEN WRECK', 236, 722, 'wreck', { relay: true }),
      S('camp', '极地营地', 'POLAR CAMP', 28, 1012, 'camp'),
      S('station', '观测站', 'WEATHER STATION', -236, 1282, 'station', { relay: true }),
      S('arch', '冰拱', 'ICE ARCH', -94, 1626, 'arch'),
      S('south-ridge', '南缘风脊', 'SOUTH RIDGE', -700, -1700, 'ridge'),
      S('ice-shelter', '冰下避风站', 'ICE SHELTER', 650, -2200, 'outpost'),

      // ---- 风蚀砂原（10）----
      S('braided-river', '辫状河道', 'BRAIDED RIVER', -2300, 220, 'river'),
      S('whale-bones', '鲸骨滩', 'WHALE BONES', -1700, 820, 'bones', { radius: 38, vista: V(-1660, 860, 8) }),
      S('ochre-mesa', '赭石台地', 'OCHRE MESA', -2650, -120, 'mesa', { vista: V(-2560, -80, 16) }),
      S('sunken-station', '沉降气象站', 'SUNKEN STATION', -1420, 780, 'station', { relay: true }),
      S('ancient-camp', '古营地', 'ANCIENT CAMP', -2460, 900, 'ancient-camp', { relay: true }),
      S('mine-cart', '废弃矿斗', 'MINE CART', -2880, 840, 'mine'),
      S('soft-dunes', '软砾沙丘', 'SOFT DUNES', -1950, 620, 'dunes'),
      S('dry-bed', '碎石干河床', 'DRY BED', -2850, 420, 'riverbed'),
      S('wind-gap', '风蚀隘口', 'WIND GAP', -2500, -1450, 'mesa', { vista: V(-2420, -1380, 14) }),
      S('dune-camp', '沙丘补给点', 'DUNE OUTPOST', -3450, -620, 'outpost', { relay: true }),

      // ---- 地热矿谷（10）----
      S('geyser-field', '间歇泉群', 'GEYSER FIELD', -1900, 2350, 'geyser', { vista: V(-1860, 2400, 6) }),
      S('hot-spring', '温泉营地', 'HOT SPRING', -2550, 2750, 'hotspring', { vista: V(-2500, 2790, 6) }),
      S('mine-town', '矿镇废墟', 'MINE TOWN', -2350, 3150, 'town', { relay: true }),
      S('headframe', '主矿井架', 'MAIN HEADFRAME', -3000, 3350, 'headframe', { relay: true }),
      S('slag-hill', '矿渣山', 'SLAG HILL', -3200, 2100, 'ridge'),
      S('steam-col', '蒸汽垭口', 'STEAM COL', -1700, 3500, 'col'),
      S('old-station', '地热观测站', 'GEOTHERMAL STATION', -3100, 4200, 'station', { relay: true }),
      S('quarry-lake', '矿坑积水湖', 'QUARRY POND', -1700, 4400, 'lake'),
      S('rust-ridge', '锈岩脊', 'RUST RIDGE', -3700, 3100, 'ridge'),
      S('boiler-camp', '锅炉营地', 'BOILER CAMP', -3750, 4700, 'camp'),

      // ---- 冰川雪峰（10）----
      S('glacier-lake', '冰川湖', 'GLACIER LAKE', -360, 3050, 'glacier-lake', { radius: 42, vista: V(-300, 3150, 12) }),
      S('ice-tongue', '冰舌', 'ICE TONGUE', 320, 3080, 'ice-tongue', { radius: 40 }),
      S('snow-col', '雪峰垭口', 'SNOW COL', 60, 3860, 'col', { vista: V(20, 3980, 20) }),
      S('cable-station', '废弃缆车站', 'CABLE STATION', 610, 3420, 'tower', { relay: true }),
      S('old-camp', '旧观测营地', 'OLD CAMP', -560, 4160, 'camp', { relay: true }),
      S('icefall', '冰瀑陡坡', 'ICEFALL', 180, 3540, 'icefall', { vista: V(180, 3640, 18) }),
      S('scree-ridge', '乱石刃脊', 'SCREE RIDGE', 420, 4260, 'ridge'),
      S('crevasses', '冰裂缝群', 'CREVASSES', -700, 3380, 'crevasses'),
      S('north-col', '北风垭口', 'NORTH COL', -350, 4700, 'col'),
      S('snow-station', '雪原中继站', 'SNOW RELAY', 520, 4620, 'outpost', { relay: true }),

      // ---- 冰峡湾·冻港（10）----
      S('lighthouse', '冻港灯塔', 'FROZEN LIGHTHOUSE', 2000, 2600, 'lighthouse', { vista: V(2040, 2700, 22) }),
      S('harbor', '封冻码头', 'FROZEN HARBOR', 2650, 2400, 'harbor', { relay: true }),
      S('icefloe-bay', '浮冰湾', 'FLOE BAY', 2200, 3200, 'icefloe', { vista: V(2260, 3270, 6) }),
      S('deep-wreck', '搁浅巨轮', 'BEACHED FREIGHTER', 3000, 3000, 'wreck', { relay: true }),
      S('fjord-camp', '峡湾营地', 'FJORD CAMP', 2900, 3550, 'camp', { relay: true }),
      S('cliff-col', '海崖垭口', 'SEA CLIFF COL', 1850, 3950, 'col'),
      S('whale-cove', '鲸歌湾', 'WHALE COVE', 3300, 4200, 'bones', { vista: V(3340, 4260, 8) }),
      S('north-pier', '北栈桥', 'NORTH PIER', 2900, 4650, 'harbor'),
      S('flare-ridge', '雾笛山脊', 'FOGHORN RIDGE', 3700, 2850, 'ridge'),
      S('tide-station', '潮汐观测站', 'TIDE STATION', 2050, 4750, 'tower'),

      // ---- 镜冰湖群（10）----
      S('mirror-basin', '镜冰盆地', 'MIRROR BASIN', 2050, -120, 'glacier-lake', { radius: 44, vista: V(2100, 20, 10) }),
      S('ice-tower', '蓝冰塔林', 'ICE TOWER FOREST', 2780, 260, 'ice-tower', { vista: V(2840, 320, 14) }),
      S('blue-spire', '蓝冰尖峰', 'BLUE SPIRES', 3000, -350, 'blueice'),
      S('frozen-falls', '冰瀑观景台', 'FROZEN FALLS', 1750, 640, 'icefall', { vista: V(1790, 700, 16) }),
      S('lake-camp', '镜湖营地', 'LAKE CAMP', 2200, 720, 'camp', { relay: true }),
      S('crevasse-belt', '裂冰带', 'CREVASSE BELT', 3250, 480, 'crevasses'),
      S('lake-station', '冰湖观测站', 'LAKE STATION', 2900, -1150, 'station', { relay: true }),
      S('south-basin', '南镜湖', 'SOUTH MIRROR', 2100, -1850, 'glacier-lake', { radius: 42, vista: V(2160, -1790, 10) }),
      S('ice-arch-lake', '冰拱群', 'ICE ARCHES', 3400, -2250, 'blueice'),
      S('lake-outpost', '湖群中继站', 'LAKE RELAY', 3000, -1950, 'outpost', { relay: true }),
    ],
    beacons: [
      B('beacon-tundra', '冻原信标', 0, 900, 'tundra'),
      B('beacon-plains', '砂原信标', -2400, -100, 'plains'),
      B('beacon-geothermal', '矿谷信标', -2200, 2600, 'geothermal'),
      B('beacon-glacier', '冰川信标', 0, 2950, 'glacier'),
      B('beacon-fjord', '冻港信标', 2350, 2650, 'fjord'),
      B('beacon-lake', '镜湖信标', 2400, 150, 'lake'),
    ],
    extraRoads: [
      [[-120, 2480], [-120, 2570]],
    ],
    bridges: [{ id: 'glacier-trestle', a: [-120, 2480], b: [-120, 2570], width: 9.5, style: 'truss', surface: 'packed', name: '冰川栈桥' }],
    rivers: [],
    ponds: [
      { x: -2430, z: 2760, rx: 90, rz: 65, kind: 'hot' },
      { x: -1550, z: 4400, rx: 110, rz: 80, kind: 'hot' },
    ],
    palette: {
      tundra: FHX.ART.biomes.tundra.palette,
      plains: FHX.ART.biomes.plains.palette,
      geothermal: FHX.ART.biomes.geothermal.palette,
      glacier: FHX.ART.biomes.glacier.palette,
      fjord: FHX.ART.biomes.fjord.palette,
      lake: FHX.ART.biomes.lake.palette,
    },
    env: FHX.ART.biomes.tundra.env,
    vistaEnv: FHX.ART.biomes.tundra.vistaEnv,
    terrain: FHX.ART.biomes.tundra.terrain,
  };

  // ---------------- 地图包 2：金秋河谷 ----------------
  const autumnRegions = [
    { id: 'birch', cn: '白桦林谷', en: 'BIRCH VALE', bounds: { x0: -2048, x1: 2048, z0: -2048, z1: -350 }, biome: 'autumn', gateBeacon: 'beacon-autumn', requires: null, field: { mountainAmp: 0.72, rollAmp: 14 } },
    { id: 'valley', cn: '明镜河谷', en: 'MIRROR VALLEY', bounds: { x0: -2048, x1: 2048, z0: -350, z1: 700 }, biome: 'autumn', gateBeacon: 'beacon-valley', requires: { beacon: 'beacon-autumn', relaysRegion: 'birch', relays: 2 }, field: { mountainAmp: 0.82, rollAmp: 16 } },
    { id: 'falls', cn: '瀑布红岩', en: 'FALLS & RED ROCK', bounds: { x0: -2048, x1: 2048, z0: 700, z1: 2048 }, biome: 'autumn', gateBeacon: 'beacon-falls', requires: { beacon: 'beacon-valley', relaysRegion: 'valley', relays: 2 }, field: { mountainAmp: 0.96, rollAmp: 20 } },
  ];
  const autumn = {
    id: 'autumn',
    art: 'autumn',
    startSeason: 'autumn',
    number: '02',
    cn: '金秋河谷',
    en: 'AUTUMN RIVER VALLEY',
    subtitle: '白桦林谷 · 明镜河谷 · 瀑布红岩 · 铁桥 · 营火瞭望塔',
    bounds: { x0: -2048, x1: 2048, z0: -2048, z1: 2048 },
    spawn: { x: 0, z: -560, heading: 0 },
    seed: 20260927,
    regionOrder: autumnRegions.map((r) => r.id),
    regions: autumnRegions,
    regionAt: regionAtOf(autumnRegions),
    sites: [
      // ---- 明镜河谷（9，保留原点位）----
      S('mirror-lake', '明镜湖', 'MIRROR LAKE', -330, -160, 'lake', { radius: 44, vista: V(-350, -250, 10) }),
      S('birch-grove', '白桦林', 'BIRCH GROVE', 250, -200, 'grove', { radius: 36, vista: V(300, -140, 8) }),
      S('riverside-camp', '河畔营地', 'RIVERSIDE CAMP', -230, 130, 'camp', { relay: true }),
      S('bridge-overlook', '铁桥观景位', 'IRON BRIDGE', 78, 70, 'bridge', { radius: 28, vista: V(0, 100, 4) }),
      S('aspen-ridge', '秋桦山脊', 'ASPEN RIDGE', -430, 470, 'ridge', { radius: 36, vista: V(-350, 540, 14) }),
      S('red-bank', '赤岩河湾', 'RED BANK', -660, 190, 'camp'),
      S('campfire-lookout', '营火瞭望塔', 'LOOKOUT CAMP', 360, 360, 'lookout', { radius: 38, vista: V(360, 440, 16), relay: true }),
      S('old-mill', '河畔磨坊', 'OLD MILL', 560, -80, 'mill', { radius: 34, relay: true }),
      S('waterfall-lake', '瀑布湖', 'WATERFALL LAKE', 380, 555, 'waterfall', { radius: 46, vista: V(380, 680, 20) }),

      // ---- 白桦林谷（7）----
      S('valley-gate', '河谷入口', 'VALLEY GATE', 150, -430, 'gate', { radius: 30, relay: true }),
      S('south-grove', '南坡白桦林', 'SOUTH BIRCH', 320, -980, 'grove', { radius: 36, vista: V(380, -920, 8) }),
      S('birch-camp', '白桦营地', 'BIRCH CAMP', -450, -1520, 'camp', { relay: true }),
      S('old-watch', '林间瞭望塔', 'WOODLAND LOOKOUT', 520, -1620, 'lookout', { radius: 36 }),
      S('frost-brook', '冰溪浅滩', 'FROST BROOK', -1350, -900, 'river'),
      S('relay-post', '谷口中继点', 'VALLEY RELAY', 950, -780, 'outpost', { relay: true }),
      S('old-barn', '旧林场', 'OLD TIMBER CAMP', -1150, -1750, 'mill', { radius: 34 }),

      // ---- 瀑布红岩（8）----
      S('falls-lake', '落霞湖', 'DUSK FALLS LAKE', 900, 1150, 'waterfall', { radius: 46, vista: V(900, 1270, 18) }),
      S('red-ridge', '赤岩脊', 'RED RIDGE', 600, 1650, 'ridge', { radius: 36, vista: V(660, 1720, 14) }),
      S('crimson-camp', '红岩营地', 'CRIMSON CAMP', 1500, 1800, 'camp', { relay: true }),
      S('north-outpost', '北岭中继点', 'NORTH RELAY', 1800, 1250, 'outpost', { relay: true }),
      S('red-mill', '北谷磨坊', 'NORTH MILL', -450, 1650, 'mill', { radius: 34, relay: true }),
      S('aspen-high', '高坡白桦', 'HIGH ASPEN', -950, 1150, 'grove', { radius: 36 }),
      S('falls-lookout', '瀑布瞭望塔', 'FALLS LOOKOUT', 300, 950, 'lookout', { radius: 36 }),
      S('crimson-lake', '赤枫池', 'CRIMSON POND', -250, 1950, 'lake', { radius: 40, vista: V(-280, 1900, 8) }),
    ],
    beacons: [
      B('beacon-autumn', '林谷信标', -650, -1250, 'birch'),
      B('beacon-valley', '河谷信标', -1400, 450, 'valley'),
      B('beacon-falls', '红岩信标', 1250, 1500, 'falls'),
    ],
    extraRoads: [
      [[0, -560], [0, 20]],
      [[0, 180], [0, 360]],
      [[0, 180], [180, 200], [360, 360]],
      [[0, 180], [220, 430], [380, 650]],
    ],
    bridges: [{ id: 'iron-river-bridge', a: [0, 20], b: [0, 180], width: 10, style: 'iron', surface: 'gravel', name: '河谷铁桥' }],
    rivers: [{ width: 24, depth: 2.8, points: [[-2048, 170], [-1400, 150], [-920, 150], [-640, 130], [-330, 105], [-120, 98], [0, 100], [180, 105], [400, 115], [660, 92], [920, 128], [1400, 140], [2048, 160]] }],
    ponds: [
      { x: -330, z: -290, rx: 150, rz: 110, y: 0.4, kind: 'lake' },
      { x: 380, z: 650, rx: 95, rz: 75, y: 1.0, kind: 'lake' },
      { x: 900, z: 1250, rx: 90, rz: 70, kind: 'lake' },
      { x: -120, z: 1950, rx: 80, rz: 55, kind: 'lake' },
    ],
    palette: {
      birch: { packed: [0.58, 0.5, 0.3], deep: [0.48, 0.41, 0.24], ice: [0.3, 0.5, 0.5], gravel: [0.7, 0.62, 0.46], rock: [0.52, 0.44, 0.36], mud: [0.34, 0.27, 0.18] },
      valley: FHX.ART.biomes.autumn.palette,
      falls: { packed: [0.5, 0.38, 0.2], deep: [0.4, 0.3, 0.16], ice: [0.26, 0.42, 0.44], gravel: [0.65, 0.46, 0.3], rock: [0.52, 0.3, 0.22], mud: [0.3, 0.2, 0.12] },
    },
    env: FHX.ART.biomes.autumn.env,
    vistaEnv: FHX.ART.biomes.autumn.vistaEnv,
    terrain: FHX.ART.biomes.autumn.terrain,
  };
  // 秋谷三区各自的区域环境（同 biome、不同气质）
  autumnRegions[0].env = { skyRot: 1.36, sunDir: [0.36, 0.18, 0.9], sunColor: 0xffe2b8, sunIntensity: 3.0, fog: 0xd6c2a2, fogDensity: 0.0008, exposure: 0.72, bg: 0.94, env: 0.58 };
  autumnRegions[2].env = { skyRot: 1.48, sunDir: [0.48, 0.19, 0.84], sunColor: 0xffd0a0, sunIntensity: 3.08, fog: 0xcc9a72, fogDensity: 0.00088, exposure: 0.68, bg: 0.9, env: 0.54 };

  FHX.registerPack(FHX.finalizePack(frost));
  FHX.registerPack(FHX.finalizePack(autumn));
  FHX.DEFAULT_PACK = 'frost';
})();
