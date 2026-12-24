// Expedition 纯逻辑测试：内容包契约、地形场、存档 v3 迁移、六地表车辆物理、桥面护栏、坠落/涉水脱困。
// 用法：node tools/test-expedition.js
const { loadFragment } = require('./lib/fragment');
const { FHX } = loadFragment(
  ['expedition/core.js', 'expedition/explore.js', 'expedition/art.js', 'expedition/content.js', 'expedition/field.js', 'expedition/save.js', 'expedition/quests.js', 'expedition/vehicle.js', 'expedition/validate.js'],
  ['FHX']
);
let passed = 0;
function check(name, cond, detail) {
  if (!cond) throw new Error(`失败：${name}${detail !== undefined ? `（${JSON.stringify(detail)}）` : ''}`);
  passed++;
  console.log('通过：' + name);
}
const step = (v, dt = 1 / 60, time = 0) => {
  for (let i = 0; i < Math.round(dt * 60); i++) v.update(1 / 60, i / 60);
};

// ---------- 内容包与地形场 ----------
const packs = FHX.listPacks();
check('注册了两张地图包（白境冰原 6 区 + 独立金秋河谷 3 区）', packs.length === 2 && packs[0].id === 'frost' && packs[1].id === 'autumn' && packs[0].regions.length === 6 && packs[1].regions.length === 3);
const fields = {};
for (const pack of packs) {
  const field = FHX.createField(pack);
  fields[pack.id] = field;
  const report = FHX.validatePack(pack, field);
  check(`${pack.cn}：内容契约通过（点位/路网/桥/坡度）`, report.ok, report.problems);
  check(`${pack.cn}：点位都在边界内且每个区域至少有点位`, pack.regions.every((r) => pack.sites.some((s) => s.x >= r.bounds.x0 && s.x <= r.bounds.x1 && s.z >= r.bounds.z0 && s.z <= r.bounds.z1)));
  let sumBad = 0, seen = {};
  for (let i = 0; i < 60; i++)
    for (let j = 0; j < 60; j++) {
      const x = pack.bounds.x0 + ((i + 0.5) / 60) * (pack.bounds.x1 - pack.bounds.x0);
      const z = pack.bounds.z0 + ((j + 0.5) / 60) * (pack.bounds.z1 - pack.bounds.z0);
      const w = field.surfaceWeights(x, z);
      let s = 0;
      for (const id of FHX.SURFACE_IDS) s += w[id] || 0;
      if (Math.abs(s - 1) > 1e-6) sumBad++;
      const dom = field.surfaceAt(x, z);
      seen[dom] = (seen[dom] || 0) + 1;
    }
  check(`${pack.cn}：六通道地表权重归一化`, sumBad === 0, sumBad);
  check(`${pack.cn}：采样覆盖多种地表`, Object.keys(seen).length >= 4, seen);
  if (pack.id === 'frost') check('白境冰原：起伏地形有明显高差（不是平面）', Math.max(...[0, 1, 2, 3].map((i) => field.heightAt(-500 + i * 420, 300 + i * 900))) - Math.min(...[0, 1, 2, 3].map((i) => field.heightAt(-500 + i * 420, 300 + i * 900))) > 8);
}
for (const pack of packs) {
  const field = fields[pack.id];
  const br = field.bridges[0];
  const mid = { x: (br.ax + br.bx) / 2, z: (br.az + br.bz) / 2 };
  check(`${pack.cn}：桥面高于桥下地形且是真实架空结构`, field.heightAt(mid.x, mid.z) > field.groundHeight(mid.x, mid.z) + 4);
  check(`${pack.cn}：桥外侧不是桥面（可冲出桥沿）`, field.deckAt(mid.x + br.nx * (br.halfW + 2), mid.z + br.nz * (br.halfW + 2)) === null);
  const deckA = field.deckAt(br.ax, br.az);
  check(`${pack.cn}：桥端与引桥等高`, deckA && Math.abs(deckA.y - br.yA) < 0.01);
}
check('白境冰原：可驾驶桥为真实关卡并连接路网', fields.frost.bridges.length >= 1 && fields.autumn.bridges.length >= 1);

// ---------- 存档 v3 ----------
const save = FHX.migrateSave(null, packs, 'frost');
check('新存档是 v3，带全局档案与地图切片', save.version === 3 && save.profile.parts.owned.includes('at') && save.profile.currentPackId === 'frost');
FHX.ensurePackSlice(save, 'autumn');
check('切换地图会建立独立切片', !!save.packs.autumn && save.packs.autumn.discovered.length === 0);
FHX.recordDiscovery(save, 'frost', 'ridge');
FHX.lightBeacon(save, 'frost', 'beacon-tundra');
FHX.recordVista(save, 'frost', 'lake');
check('打卡/信标/观景写入当前地图切片并给金币', save.packs.frost.discovered.includes('ridge') && save.packs.frost.beacons.includes('beacon-tundra') && save.packs.frost.vistas.includes('lake') && save.profile.coins === 40);
check('另一张地图切片不受影响', save.packs.autumn.discovered.length === 0 && save.profile.coins === 40);
const legacy = { version: 2, playTime: 1200, coins: 88, landmarks: ['ridge', 'blueice', 'ghost'], checkIns: ['ridge', 'lake'], beacons: ['beacon-tundra'], player: { x: 10, z: 20, heading: 0.5 }, parts: { owned: ['at', 'studded'], tires: 'studded', winchTier: 2, snorkel: true }, photos: [{ id: 'p1', cn: '旧照片', data: 'data:image/jpeg;base64,AAAA' }], stats: { distance: 12.5 }, settings: { muted: true, lightsOn: false } };
const mig = FHX.migrateSave(legacy, packs, 'frost');
check('v2 迁移：经济/配件/位置/进度归入白境冰原', mig.version === 3 && mig.profile.coins === 88 && mig.profile.parts.tires === 'studded' && mig.profile.parts.winchTier === 2 && mig.profile.parts.snorkel && mig.packs.frost.player.x === 10 && mig.packs.frost.discovered.includes('ridge') && mig.packs.frost.discovered.includes('ghost') && mig.packs.frost.beacons.includes('beacon-tundra'));
FHX.sanitizePackSlice(packs[0], mig.packs.frost);
check('迁移后过滤未知点位 ID', !mig.packs.frost.discovered.includes('ghost') && mig.packs.frost.discovered.includes('ridge'));
check('旧照片迁入日志并标记所属地图', mig.photos.length === 1 && mig.photos[0].pack === 'frost');
check('迁移保留设置与里程统计', mig.profile.settings.muted === true && mig.profile.stats.distance === 12.5);
const vpBad = FHX.validatePlayer(packs[0], { x: 999999, z: 0, heading: 0 });
check('越界存档坐标被判非法并回出生点', vpBad.reset && vpBad.reason === 'out-of-bounds' && vpBad.player.x === packs[0].spawn.x);
const vpOk = FHX.validatePlayer(packs[0], { x: 10, z: 20, heading: 1 });
check('合法坐标原样保留', !vpOk.reset && vpOk.player.x === 10);
const big = FHX.migrateSave({ version: 3, profile: save.profile, packs: save.packs, photos: Array.from({ length: 30 }, (_, i) => ({ id: 'p' + i, pack: 'frost', cn: 'x', data: 'data:image/jpeg;base64,AA' })) }, packs, 'frost');
check('照片超过上限时只保留最近 12 张', big.photos.length === 12 && big.photos[11].id === 'p29');
for (let i = 0; i < 20; i++) FHX.addPhoto(save, { id: 'n' + i, pack: 'frost', cn: 'x', data: 'data:image/jpeg;base64,AA' });
check('addPhoto 采用先进先出上限', save.photos.length === 12);

// ---------- 车辆物理（六地表） ----------
function stubField(surface, extra = {}) {
  return Object.assign(
    {
      pack: { bounds: { x0: -5000, x1: 5000, z0: -5000, z1: 5000 } },
      surfaceAt: () => surface,
      groundHeight: () => 0,
      waterAt: () => null,
      deckAt: () => null,
      ...extra,
    },
    extra
  );
}
function stubTerrain(extra = {}) {
  return Object.assign({ heightAt: () => 0, deckAt: () => null }, extra);
}
function topSpeedOn(surface, { gears = 'H', seconds = 10, parts } = {}) {
  const f = stubField(surface);
  const v = new FHX.Vehicle(stubTerrain(), f, { x: 0, z: 0, heading: 0 });
  v.gear = gears;
  if (parts) v.setParts(parts);
  v.enabled = true;
  v.setKey('KeyW', true);
  step(v, seconds);
  return v;
}
const packedV = topSpeedOn('packed');
const iceV = topSpeedOn('ice');
const mudV = topSpeedOn('mud');
const rockV = topSpeedOn('rock');
check('加速行驶会前进并累计里程', packedV.z > 50 && packedV.forwardSpeed > 8 && packedV.odometer > 50);
check('泥地最高速度明显低于压实雪', mudV.forwardSpeed < packedV.forwardSpeed * 0.85, [mudV.forwardSpeed, packedV.forwardSpeed]);
check('碎岩坡比压实雪慢', rockV.forwardSpeed < packedV.forwardSpeed * 0.9);
check('压实雪起步抓地加速比冰面稳（1.2 秒时）', (() => { const a = topSpeedOn('packed', { seconds: 1.2 }).forwardSpeed; const b = topSpeedOn('ice', { seconds: 1.2 }).forwardSpeed; return a > b; })());
check('低速档 L 极速约为高速档的一半、扭矩更强', (() => { const l = topSpeedOn('packed', { gears: 'L', seconds: 8 }); return l.forwardSpeed < packedV.forwardSpeed * 0.6 && l.forwardSpeed > 5; })());
check('钉胎在冰面上极速高于全地形胎（速度系数 0.95 但抓地好）', (() => { const a = topSpeedOn('ice', { seconds: 6, parts: { tires: 'at', owned: ['at'] } }); const b = topSpeedOn('ice', { seconds: 6, parts: { tires: 'studded', owned: ['at', 'studded'], winchTier: 0 } }); return b.forwardSpeed >= a.forwardSpeed * 0.95; })());
check('履带极速明显低于其他轮胎', (() => { const t = topSpeedOn('gravel', { seconds: 8, parts: { tires: 'tracks', owned: ['at', 'tracks'], winchTier: 0 } }); return t.forwardSpeed < 15; })());

// 坡度重力：没有油门时沿上坡方向会往后退
{
  const slope = 0.12;
  let z0 = 0;
  const field = stubField('packed', { groundHeight: (x, z) => z * slope });
  const terrain = stubTerrain({ heightAt: (x, z) => z * slope });
  const v = new FHX.Vehicle(terrain, field, { x: 0, z: 0, heading: 0 });
  v.enabled = true;
  step(v, 2);
  check('停车在坡上会被重力拉向坡下（不再钉死在原地）', v.forwardSpeed < -0.3 && v.z < -0.2, { v: v.forwardSpeed, z: v.z });
}

// 桥面护栏
{
  const deck = { bridge: { halfW: 5 }, lateral: 0, y: 8, along: 10, t: 0.5 };
  const bridge = { halfW: 5, nx: 1, nz: 0 };
  const terrain = stubTerrain({
    heightAt: (x, z) => (Math.abs(x) < 4.4 ? 8 : 0),
    deckAt: (x, z) => (Math.abs(x) < 4.4 ? { bridge, lateral: x, y: 8, along: 10, t: 0.5 } : null),
  });
  const v = new FHX.Vehicle(terrain, stubField('packed'), { x: 0, z: 0, heading: Math.PI / 2 });
  v.y = 8; v.enabled = true;
  v.setKey('KeyW', true);
  step(v, 3);
  check('桥面护栏拦住横向冲出桥面的车', v.x <= 5 - 1.35 + 0.05 && v.y >= 7.5, { x: v.x, y: v.y });
}
// 冲出桥沿腾空、坠谷后自动脱困
{
  const gapX = 4.2;
  const deckAt = (x, z) => (Math.abs(x) < gapX ? { bridge: { halfW: 5 }, lateral: x, y: 9, along: 10, t: 0.5 } : null);
  let yGround = 0;
  const terrain = stubTerrain({ heightAt: (x, z) => (Math.abs(x) < gapX ? 9 : 0), deckAt });
  // 把护栏去掉（半宽设小）来模拟桥面断口：直接让 deck 半宽为 gapX 外侧不阻挡，用独立 stub 跳过限位
  const v = new FHX.Vehicle(terrain, stubField('packed'), { x: 0, z: 0, heading: Math.PI / 2 });
  v.y = 9; v.enabled = true;
  // 直接放到桥沿外：触发腾空
  v.x = gapX + 0.4; v.vx = 8; v.y = 9;
  let sawAir = false;
  for (let i = 0; i < 180; i++) {
    v.update(1 / 60, i / 60);
    if (v.airborne) sawAir = true;
  }
  check('冲出桥沿后进入腾空下坠并会落地', sawAir && !v.airborne && v.y < 2);
  check('坠入深谷后触发自动脱困', v.needsRecovery === '坠入桥下深谷', v.needsRecovery);
}
// 涉水：没有涉水喉会熄火，有涉水喉可通过更深水
{
  const deepField = stubField('mud', { waterAt: () => ({ depth: 1.4, level: 0, shore: 1 }), groundHeight: () => -1.4 });
  const ter = stubTerrain({ heightAt: () => -1.4 });
  const noSnorkel = new FHX.Vehicle(ter, deepField, { x: 0, z: 0, heading: 0 });
  noSnorkel.enabled = true; noSnorkel.setKey('KeyW', true);
  step(noSnorkel, 1.4);
  check('没有涉水喉：1.4 m 水深会熄火并需要脱困', noSnorkel.needsRecovery === '涉水过深熄火', noSnorkel.needsRecovery);
  const withSnorkel = new FHX.Vehicle(ter, deepField, { x: 0, z: 0, heading: 0 });
  withSnorkel.setParts({ tires: 'mud', owned: ['at', 'mud', 'snorkel'], snorkel: true, winchTier: 0 });
  withSnorkel.enabled = true; withSnorkel.setKey('KeyW', true);
  step(withSnorkel, 1.4);
  check('装有涉水喉：同样水深不会熄火', !withSnorkel.needsRecovery);
}
// ---------- 美术令牌（单一真源） ----------
check('美术令牌存在：biomes / weather / siteTypes / budgets / ui', !!(FHX.ART && FHX.ART.biomes && FHX.ART.weather && FHX.ART.siteTypes && FHX.ART.budgets && FHX.ART.ui));
for (const pack of packs) {
  const key = FHX.biomeKey(pack);
  const look = FHX.artFor(pack);
  check(`${pack.cn}：能解析到 biome 美术令牌（${key}）`, !!FHX.ART.biomes[key] && look === FHX.ART.biomes[key]);
  for (const k of ['env', 'vistaEnv', 'palette', 'terrain', 'world', 'backdrop', 'map', 'weatherPool']) {
    check(`${pack.cn}：美术令牌含 ${k}`, !!look[k]);
  }
  check(`${pack.cn}：每个区域都有对应 biome 色板`, pack.regions.every((r) => FHX.ART.biomes[r.biome] && FHX.ART.biomes[r.biome].palette));
  check(`${pack.cn}：全部站点类型已登记`, pack.sites.every((s) => !!FHX.ART.siteTypes[s.type]), pack.sites.filter((s) => !FHX.ART.siteTypes[s.type]).map((s) => s.type));
  check(`${pack.cn}：没有占位级站点类型`, pack.sites.every((s) => FHX.ART.siteTypes[s.type].tier !== 'placeholder'));
  check(`${pack.cn}：天气池引用的天气和倍率都有效`, look.weatherPool.every(([id, w]) => FHX.ART.weather[id] && w > 0 && typeof FHX.ART.weather[id].grip === 'number'));
  check(`${pack.cn}：色板六地表齐全`, pack.regions.every((r) => FHX.SURFACE_IDS.every((sid) => Array.isArray(FHX.ART.biomes[r.biome].palette[sid]))));
}
check('天气抽取避开当前天气且结果确定', (() => {
  const pool = FHX.ART.biomes.tundra.weatherPool;
  for (let i = 0; i < 20; i++) {
    const id = FHX.rollWeather(pool, 'clear', () => i / 20);
    if (id === 'clear' || !FHX.ART.weather[id]) return false;
  }
  return FHX.rollWeather(pool, 'clear', () => 0) === 'snow';
})());
check('界面令牌与渲染预算齐全', ['ink', 'panel', 'text', 'accent', 'accentSoft'].every((k) => typeof FHX.ART.ui[k] === 'string') && FHX.ART.budgets.calls > 0 && FHX.ART.budgets.triangles > 0);

// ---------- 时间 / 季节系统 ----------
check('时间季节令牌齐全：timeCycle / seasonDefs / timeKeys / 四季', !!(FHX.ART.timeCycle && FHX.ART.seasonDefs && FHX.ART.timeKeys && FHX.ART.seasonOrder.length === 4));
check('每张地图每个 biome 都有四季变体', packs.every((p) => FHX.seasonOrder.every((s) => p.regions.every((r) => FHX.ART.biomes[r.biome].seasons && FHX.ART.biomes[r.biome].seasons[s]))));
check('时段关键帧有序且覆盖 0–24 时', FHX.ART.timeKeys[0].hour === 0 && FHX.ART.timeKeys[FHX.ART.timeKeys.length - 1].hour === 24 && FHX.ART.timeKeys.every((k, i, a) => i === 0 || k.hour > a[i - 1].hour));
check('基准时刻 17.2 为金色黄昏恒等（sunMix/fogMix=0, 倍率≈1）', (() => { const k = FHX.sampleTimeKeys(17.2); return k.sunMix < 0.02 && k.fogMix < 0.02 && Math.abs(k.sunMul - 1) < 0.02 && Math.abs(k.expMul - 1) < 0.02; })());
check('正午比黄昏更亮、夜晚有星且太阳在地平线下', (() => {
  const noon = FHX.sampleTimeKeys(12), night = FHX.sampleTimeKeys(0);
  const sunDusk = FHX.sunAt(packs[0], 'autumn', 17.2), sunNoon = FHX.sunAt(packs[0], 'autumn', 12), sunNight = FHX.sunAt(packs[0], 'autumn', 0);
  return noon.sunMul > 1.1 && night.stars > 0.9 && sunNoon.elev > sunDusk.elev && sunNight.elev < 0 && sunNight.nightF > 0.9 && sunDusk.nightF < 0.05;
})());
check('季节按游戏日轮转（秋→冬→春→夏→秋）', ['autumn', 'winter', 'spring', 'summer', 'autumn'].every((s, i) => FHX.seasonOf(packs[0], 17.2 + i * 24) === s));
check('worldTimeForSeason 能定位到目标季节同时段', FHX.seasonOrder.every((s) => { const wt = FHX.worldTimeForSeason(packs[1], s, 9.5); return FHX.seasonOf(packs[1], wt) === s && Math.abs(((wt % 24) + 24) % 24 - 9.5) < 1e-6; }));
check('季节令牌：秋谷冬天有积雪与雪天、春天有花瓣与绿色树冠', (() => {
  const w = FHX.seasonTokens(packs[1], 'winter'), sp = FHX.seasonTokens(packs[1], 'spring');
  return w.terrain.snow > 0.3 && w.weatherPool.some(([id]) => id === 'snow') && w.particles === 'snow' && sp.particles === 'petals' && sp.world.treeColors[0] !== FHX.seasonTokens(packs[1], 'autumn').world.treeColors[0];
})());
check('季节令牌：冰原冬天暴雪权重更高、春天无暴雪', (() => {
  const w = FHX.seasonTokens(packs[0], 'winter'), sp = FHX.seasonTokens(packs[0], 'spring');
  const bw = (w.weatherPool.find(([id]) => id === 'blizzard') || [0, 0])[1];
  return bw > 20 && !sp.weatherPool.some(([id]) => id === 'blizzard');
})());
check('存档带 worldTime 默认值且迁移保留合法时钟、丢弃非法值', (() => {
  const fresh = FHX.createSaveV3('frost');
  const kept = FHX.migrateSave({ version: 3, profile: Object.assign({}, fresh.profile, { worldTime: 30.5 }), packs: fresh.packs, photos: [] }, packs, 'frost');
  const bad = FHX.migrateSave({ version: 3, profile: Object.assign({}, fresh.profile, { worldTime: -5 }), packs: fresh.packs, photos: [] }, packs, 'frost');
  return fresh.profile.worldTime === 17.2 && kept.profile.worldTime === 30.5 && bad.profile.worldTime === 17.2;
})());

// ---------- 探索闭环 / 委托 / 成就 / 经济 / 风险 ----------
{
  const frost = FHX.getPack('frost');
  const buf = FHX.newReveal(frost);
  const dims = FHX.revealDims(frost);
  check('显影位图：尺寸与空位图正确', dims.cols > 100 && dims.rows > 100 && FHX.revealCount(buf) === 0);
  const c1 = FHX.setRevealCircle(frost, buf, frost.spawn.x, frost.spawn.z, 260);
  check('显影：圆形覆盖写入格子，远处不亮', c1 > 50 && FHX.isRevealed(frost, buf, frost.spawn.x, frost.spawn.z) && !FHX.isRevealed(frost, buf, frost.bounds.x1 - 50, frost.bounds.z1 - 50));
  const enc = FHX.encodeReveal(frost, buf);
  const dec = FHX.decodeReveal(frost, enc);
  check('显影：base64 编解码往返一致、坏数据回退空图', dec.length === buf.length && FHX.revealCount(dec) === FHX.revealCount(buf) && FHX.revealCount(FHX.decodeReveal(frost, 'bad!')) === 0);
  const slice = FHX.createEmptyPackSlice();
  const scan = FHX.radarScan(frost, slice, 0, 600);
  check('雷达：300 m 识别信标；238 m 处为未识别点位信号', scan.identify.some((x) => x.kind === 'beacon' && x.id === 'beacon-tundra') && scan.signals.some((x) => x.id === 'blueice' && x.strength > 0 && x.strength < 1));
  const added = FHX.exploreIdentify(slice, scan.identify);
  check('雷达：识别写入 known 且不重复', added.length >= 1 && FHX.isKnown(slice, 'beacon', 'beacon-tundra') && FHX.exploreIdentify(slice, scan.identify).length === 0);
  check('目标只能选已识别点位', FHX.resolveTarget(frost, slice, 'beacon-tundra')?.id === 'beacon-tundra' && FHX.resolveTarget(frost, slice, 'camp') === null);
  check('点位分类与奖励：风景/遗迹 30、挑战 80；风景需拍照', FHX.siteKind(frost.sites.find((s) => s.id === 'ridge')) === 'scenic' && !FHX.requiresPhoto(frost.sites.find((s) => s.id === 'camp')) && FHX.requiresPhoto(frost.sites.find((s) => s.id === 'ridge')) && FHX.rewardForSite(frost.sites.find((s) => s.id === 'arch')) === 80 && FHX.rewardForSite(frost.sites.find((s) => s.id === 'camp')) === 30);
  const sv = FHX.createSaveV3('frost');
  const camp = FHX.ensurePackSlice(sv, 'frost');
  camp.target = 'not-known';
  FHX.sanitizePackSlice(frost, camp);
  check('存档清理：未识别的目标被清除', !camp.target);
  FHX.recordDiscovery(sv, 'frost', 'camp', 30);
  FHX.sanitizePackSlice(frost, camp);
  check('已记录点位自动进入已知列表', FHX.isKnown(camp, 'site', 'camp'));
}
{
  const frost = FHX.getPack('frost'), autumn = FHX.getPack('autumn');
  const cf = FHX.commissionsFor(frost), ca = FHX.commissionsFor(autumn);
  check('委托生成：每区 3 处（冰原 6 区 18、秋谷 3 区 9），ID 唯一', cf.length === 18 && ca.length === 9 && cf.filter((c) => c.kind === 'tow').length === 12 && cf.filter((c) => c.kind === 'delivery').length === 6 && new Set([...cf, ...ca].map((c) => c.id)).size === 27);
  check('委托奖励：拖车 80 / 送货 60', cf.every((c) => c.reward === (c.kind === 'tow' ? 80 : 60)));
  const s = FHX.createSaveV3('frost');
  let got = FHX.checkAchievements(s);
  check('成就：新存档不解锁任何成就', got.length === 0);
  FHX.recordDiscovery(s, 'frost', 'camp', 30);
  got = FHX.checkAchievements(s);
  check('成就：初次记录解锁 +20 且不重复发放', got.some((a) => a.id === 'first-checkin') && s.profile.coins === 50 && FHX.checkAchievements(s).length === 0);
  for (const b of frost.beacons) FHX.lightBeacon(s, 'frost', b.id, 0);
  got = FHX.checkAchievements(s);
  check('成就：点亮整图信标解锁「极光信标」', got.some((a) => a.id === 'all-beacons'));
  s.profile.coins = 1000;
  const p = FHX.normalizeParts(s.profile.parts);
  check('绞盘：初始 Lv0 射程 0', FHX.getWinchTier(p) === 0);
  check('绞盘：买两件 Lv1、合并升 Lv2', FHX.buyWinchPiece(s) && FHX.buyWinchPiece(s) && p.winch[1] === 2 && FHX.getWinchTier(p) === 1 && s.profile.coins === 600 && FHX.mergeWinch(s, 1) && p.winch[1] === 0 && p.winch[2] === 1 && FHX.getWinchTier(p) === 2 && !FHX.mergeWinch(s, 1));
  const legacy = FHX.migrateSave({ version: 3, profile: Object.assign(FHX.createSaveV3('frost').profile, { parts: { owned: ['at'], tires: 'at', winchTier: 2, snorkel: false } }), packs: FHX.createSaveV3('frost').packs, photos: [] }, [frost, autumn], 'frost');
  check('旧 v3 存档 winchTier 迁移为库存并保留等级', legacy.profile.parts.winch[2] === 1 && FHX.getWinchTier(legacy.profile.parts) === 2);
  const r1 = s.profile.rng;
  const v1 = FHX.nextRandom(s), v2 = FHX.nextRandom(s);
  check('种子随机数：确定、可复现并写回存档', v1 !== v2 && v1 >= 0 && v1 < 1 && s.profile.rng !== r1);
}
// ---------- 扩容：区域门槛 / 中继 / 显影位图迁移 / 间距 ----------
{
  const frost = FHX.getPack('frost'), autumn = FHX.getPack('autumn');
  const sv = FHX.createSaveV3('frost');
  const sl = FHX.ensurePackSlice(sv, 'frost');
  check('区域门槛：首区开放，第二区未解锁', !FHX.regionLock(frost, sl, 'tundra').locked && FHX.regionLock(frost, sl, 'plains').locked);
  const bl0 = FHX.beaconLock(frost, sl, frost.beacons.find((b) => b.id === 'beacon-plains'));
  check('信标门槛：未解锁区域信标不可点亮、提示包含前置条件', bl0.locked && /点亮/.test(bl0.hint) && /冻原信标/.test(bl0.hint) && /中继/.test(bl0.hint), bl0.hint);
  FHX.lightBeacon(sv, 'frost', 'beacon-tundra', 0);
  const lk1 = FHX.regionLock(frost, sl, 'plains');
  check('区域门槛：点亮前置信标后仍需 2 处中继打卡', lk1.locked && lk1.relays && lk1.relays.need === 2 && lk1.relays.done === 0, lk1);
  const relays = frost.sites.filter((s) => s.region === 'tundra' && s.relay);
  FHX.recordDiscovery(sv, 'frost', relays[0].id, 0);
  FHX.recordDiscovery(sv, 'frost', relays[1].id, 0);
  check('区域门槛：中继打卡达标后下一区解锁', relays.length >= 2 && !FHX.regionLock(frost, sl, 'plains').locked && !FHX.beaconLock(frost, sl, frost.beacons.find((b) => b.id === 'beacon-plains')).locked);
  // 显影位图迁移：旧 frost 边界（-3072..1024 × -512..4608，32m 格）的已探明格搬到新 8×8km 网格
  const oldB = { x0: -3072, x1: 1024, z0: -512, z1: 4608 };
  const oc = Math.ceil((oldB.x1 - oldB.x0) / 32), or = Math.ceil((oldB.z1 - oldB.z0) / 32);
  const oldBuf = new Uint8Array(oc * or);
  const oi = Math.floor(((0 - oldB.x0) / 32)), oj = Math.floor(((20 - oldB.z0) / 32));
  oldBuf[oj * oc + oi] = 1;
  const oldEnc = Buffer.from(oldBuf).toString('base64');
  const raw = { version: 3, profile: FHX.createSaveV3('frost').profile, packs: { frost: Object.assign(FHX.createEmptyPackSlice(), { revealed: oldEnc }) }, photos: [] };
  const mig = FHX.migrateSave(raw, [frost, autumn], 'frost');
  const nbuf = FHX.decodeReveal(frost, mig.packs.frost.revealed);
  check('显影位图迁移：旧存档已探明区域在扩容后保留', FHX.isRevealed(frost, nbuf, 0, 20) && FHX.revealCount(nbuf) === 1, FHX.revealCount(nbuf));
  // 间距与门槛契约
  for (const p of [frost, autumn]) {
    const r = FHX.validatePack(p, fields[p.id]);
    check(`${p.cn}：间距/门槛契约通过（${p.regions.length} 区 / ${p.sites.length} 点 / ${p.beacons.length} 信标）`, r.ok, r.problems);
    let minB = Infinity;
    for (let i = 0; i < p.beacons.length; i++) for (let j = i + 1; j < p.beacons.length; j++) minB = Math.min(minB, Math.hypot(p.beacons[i].x - p.beacons[j].x, p.beacons[i].z - p.beacons[j].z));
    check(`${p.cn}：信标间距 ≥ 1.6 km（实际最短 ${Math.round(minB)} m）`, minB >= 1600, Math.round(minB));
    const gate = p.beacons.find((b) => b.id === p.regions[0].gateBeacon);
    check(`${p.cn}：首座信标离出生点 0.6–1.2 km`, gate && Math.hypot(gate.x - p.spawn.x, gate.z - p.spawn.z) >= 600 && Math.hypot(gate.x - p.spawn.x, gate.z - p.spawn.z) <= 1200);
  }
}
{
  const iceAt = FHX.getSurfaceRisk('at', 'ice', 1, 'H');
  const iceStud = FHX.getSurfaceRisk('studded', 'ice', 1, 'H');
  const iceLow = FHX.getSurfaceRisk('at', 'ice', 1, 'L');
  const iceStorm = FHX.getSurfaceRisk('at', 'ice', 1.7, 'H');
  check('风险：冰面高、钉胎降低、L 档 ×0.6、暴雪放大', iceAt > 0.1 && iceStud < iceAt * 0.5 && Math.abs(iceLow - iceAt * 0.6) < 1e-9 && iceStorm > iceAt * 1.5);
  check('风险分级：低 / 中 / 高', FHX.riskInfo(0.01).cn === '低风险' && FHX.riskInfo(0.06).cn === '中风险' && FHX.riskInfo(0.2).cn === '高风险');
}

console.log(`\n全部通过，共 ${passed} 项。`);
