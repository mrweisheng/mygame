// [游戏代码] 进度规则：打卡、信标、金币、配件、成就
//
// 这一片只有数据和规则，不碰画面，也不碰存档：所有函数都只读写传进来的进度对象，改动直接作用在它上面，
// 返回「发生了什么」的事件列表。提示、音效、保存由 212-save-system.js 和以后的界面负责。
// 因为不依赖任何游戏里的东西，可以在 Node 里单独测：tools/test-progress.js。
//
// 数值都标了「待调」，先按开发档案 5.1 / 5.5 里的初版数字来。

const RISK = { low: 1, mid: 2, high: 3 };
const RISK_LABELS = { 1: "低", 2: "中", 3: "高" };

// 地表。初版冰原只有前三种，后面三种给山地和平原。
const SURFACES = [
  { id: "packed", cn: "压实雪" },
  { id: "deep", cn: "深雪" },
  { id: "ice", cn: "冰" },
  { id: "mud", cn: "泥" },
  { id: "gravel", cn: "软砂砾" },
  { id: "rock", cn: "破碎岩坡" },
];

// 配件。risk 是「在这种地表上打滑的风险」：1 低、2 中、3 高。speed 是极速倍率。
const PARTS = [
  {
    id: "at",
    cn: "全地形胎",
    en: "ALL-TERRAIN",
    kind: "tires",
    price: 0,
    speed: 1,
    risk: { packed: 1, deep: 2, ice: 3, mud: 3, gravel: 2, rock: 2 },
    desc: "出厂标配。什么都不擅长，也什么都不太差。",
  },
  {
    id: "studded",
    cn: "钉胎",
    en: "STUDDED",
    kind: "tires",
    price: 220,
    speed: 0.95,
    risk: { packed: 1, deep: 2, ice: 1, mud: 2, gravel: 2, rock: 2 },
    desc: "冰面上稳如平地。砂砾上略滑，胎噪大。",
  },
  {
    id: "mud",
    cn: "泥地胎",
    en: "MUD-TERRAIN",
    kind: "tires",
    price: 220,
    speed: 0.95,
    risk: { packed: 1, deep: 1, ice: 3, mud: 1, gravel: 1, rock: 1 },
    desc: "深雪和泥地的好手。上冰要格外小心。",
  },
  {
    id: "paddle",
    cn: "桨胎",
    en: "PADDLE",
    kind: "tires",
    price: 240,
    speed: 1,
    risk: { packed: 2, deep: 1, ice: 3, mud: 2, gravel: 1, rock: 3 },
    desc: "专治深雪和软砂砾。冰面和岩坡很差。",
  },
  {
    id: "chains",
    cn: "防滑链",
    en: "CHAINS",
    kind: "tires",
    price: 160,
    speed: 0.8,
    risk: { packed: 1, deep: 2, ice: 1, mud: 3, gravel: 3, rock: 2 },
    desc: "便宜的冰雪方案。泥里和砂砾里反而碍事，极速八成。",
  },
  {
    id: "tracks",
    cn: "履带",
    en: "TRACKS",
    kind: "tires",
    price: 600,
    speed: 0.6,
    risk: { packed: 1, deep: 1, ice: 2, mud: 1, gravel: 1, rock: 1 },
    desc: "几乎哪里都能走，就是慢，转向迟钝。",
  },
  {
    id: "snorkel",
    cn: "涉水喉",
    en: "SNORKEL",
    kind: "snorkel",
    price: 300,
    speed: 1,
    risk: {},
    desc: "A 柱上的进气管。能过深一点的浅滩。",
  },
  {
    id: "winch",
    cn: "绞盘",
    en: "WINCH",
    kind: "winch",
    price: 200,
    speed: 1,
    risk: {},
    desc: "前保险杠绞索盘。两件同阶可合成下一阶：10 m → 20 m → 30 m。",
  },
];
const PART_BY_ID = Object.fromEntries(PARTS.map((part) => [part.id, part]));

// 打卡点三类。coins 是首次打卡的金币（待调）。
const POINT_TYPES = {
  scenic: { cn: "风景点", en: "SCENIC", coins: 30, desc: "到点后，在取景位按快门" },
  ruin: { cn: "遗迹点", en: "RUIN", coins: 30, desc: "进入范围即打卡" },
  challenge: { cn: "挑战点", en: "CHALLENGE", coins: 80, desc: "路上打滑风险高，通常要换对配件" },
};

// 三个区域，每区一座极光信标。另两个区的信标等阶段 4 随地形一起放。
const REGIONS = [
  { id: "tundra", cn: "冰原冻河", en: "FROZEN TUNDRA" },
  { id: "glacier", cn: "山地冰川", en: "GLACIER" },
  { id: "plains", cn: "砂砾平原", en: "GRAVEL PLAINS" },
];
const REGION_BY_ID = Object.fromEntries(REGIONS.map((region) => [region.id, region]));

const BEACONS = [
  { id: "beacon-tundra", region: "tundra", cn: "冰原信标", en: "TUNDRA BEACON", x: -40, z: 520 },
  { id: "beacon-glacier", region: "glacier", cn: "冰川信标", en: "GLACIER BEACON", x: 0, z: 2700 },
  { id: "beacon-plains", region: "plains", cn: "平原信标", en: "GRAVEL PLAINS BEACON", x: -2100, z: 560 },
];
const BEACON_BY_ID = Object.fromEntries(BEACONS.map((beacon) => [beacon.id, beacon]));

// 打卡点。坐标：+z 北、−x 东。
// landmark：对应的原版地标编号，朝向和「到了」的范围沿用原版的 landmarks 表；没有的是阶段 2 新加的，摆在 213 里。
const CHECK_POINTS = [
  {
    id: "ridge",
    region: "tundra",
    type: "scenic",
    cn: "风蚀冰脊",
    en: "WIND RIDGE",
    landmark: "ridge",
    x: -52,
    z: 185,
  },
  { id: "lake", region: "tundra", type: "scenic", cn: "镜湖", en: "MIRROR LAKE", landmark: null, x: -470, z: 210 },
  { id: "blueice", region: "tundra", type: "scenic", cn: "蓝冰", en: "BLUE ICE", landmark: "blueice", x: 116, z: 392 },
  {
    id: "convoy",
    region: "tundra",
    type: "ruin",
    cn: "搁浅车队",
    en: "STRANDED CONVOY",
    landmark: null,
    x: 520,
    z: 380,
  },
  { id: "wreck", region: "tundra", type: "ruin", cn: "冻船", en: "THE WRECK", landmark: "wreck", x: 236, z: 722 },
  { id: "camp", region: "tundra", type: "ruin", cn: "极地营地", en: "BASE CAMP", landmark: "camp", x: 28, z: 1012 },
  {
    id: "station",
    region: "tundra",
    type: "ruin",
    cn: "观测站",
    en: "WEATHER STATION",
    landmark: "station",
    x: -236,
    z: 1282,
  },
  { id: "arch", region: "tundra", type: "challenge", cn: "冰拱", en: "ICE ARCH", landmark: "arch", x: -94, z: 1626 },
  // ---- 山地冰川：3 风景 / 2 遗迹 / 3 挑战 ----
  { id: "glacier-lake", region: "glacier", type: "scenic", cn: "冰川湖", en: "GLACIER LAKE", landmark: null, x: -360, z: 3050 },
  { id: "ice-tongue", region: "glacier", type: "scenic", cn: "冰舌", en: "ICE TONGUE", landmark: null, x: 320, z: 3080 },
  { id: "snow-col", region: "glacier", type: "scenic", cn: "雪峰垭口", en: "SNOW COL", landmark: null, x: 60, z: 3860 },
  { id: "cable-station", region: "glacier", type: "ruin", cn: "废弃缆车站", en: "CABLE STATION", landmark: null, x: 610, z: 3420 },
  { id: "old-camp", region: "glacier", type: "ruin", cn: "旧观测营地", en: "OLD CAMP", landmark: null, x: -560, z: 4160 },
  { id: "icefall", region: "glacier", type: "challenge", cn: "冰瀑陡坡", en: "ICEFALL SLOPE", landmark: null, x: 180, z: 3540 },
  { id: "scree-ridge", region: "glacier", type: "challenge", cn: "乱石刃脊", en: "SCREE RIDGE", landmark: null, x: 420, z: 4260 },
  { id: "crevasses", region: "glacier", type: "challenge", cn: "冰裂缝群", en: "CREVASSES", landmark: null, x: -700, z: 3380 },
  // ---- 砂砾平原：3 风景 / 3 遗迹 / 2 挑战 ----
  { id: "braided-river", region: "plains", type: "scenic", cn: "辫状河道", en: "BRAIDED RIVER", landmark: null, x: -2300, z: 220 },
  { id: "whale-bones", region: "plains", type: "scenic", cn: "鲸骨滩", en: "WHALE BONES", landmark: null, x: -1650, z: 1220 },
  { id: "ochre-mesa", region: "plains", type: "scenic", cn: "赭石台地", en: "OCHRE MESA", landmark: null, x: -2650, z: -120 },
  { id: "sunken-station", region: "plains", type: "ruin", cn: "沉降气象站", en: "SUNKEN STATION", landmark: null, x: -1420, z: 780 },
  { id: "ancient-camp", region: "plains", type: "ruin", cn: "古营地", en: "ANCIENT CAMP", landmark: null, x: -2460, z: 1640 },
  { id: "mine-cart", region: "plains", type: "ruin", cn: "废弃矿斗", en: "MINE CART", landmark: null, x: -2880, z: 840 },
  { id: "soft-dunes", region: "plains", type: "challenge", cn: "软砾沙丘", en: "SOFT DUNES", landmark: null, x: -1950, z: 1960 },
  { id: "dry-bed", region: "plains", type: "challenge", cn: "碎石干河床", en: "DRY BED", landmark: null, x: -2760, z: 1880 },
];
const POINT_BY_ID = Object.fromEntries(CHECK_POINTS.map((point) => [point.id, point]));

const SAVE_VERSION = 2; // 存档版本。改结构时加一，并在 212 的 migrateProgress 里补上迁移

// 数值（待调）
const BEACON_COINS = 100;
const REGION_COMPLETE_COINS = 150;
const PART_UNLOCK_CHANCE = 0.2; // 打卡点随机解锁配件的概率
const PARTS_COMPLETE_COINS = 40; // 配件已集齐时，随机奖励改成金币

// 成就：一条成就是一条数据。when(progress) 为真即达成。category：explore 探索、collect 收集、challenge 挑战。
const countChecked = (progress, filter) =>
  CHECK_POINTS.filter((p) => progress.checkIns.includes(p.id) && filter(p)).length;
const hasFlag = (progress, flag) => progress.flags.includes(flag);
const ACHIEVEMENTS = [
  {
    id: "first-beacon",
    cn: "第一束光",
    desc: "点亮第一座极光信标",
    category: "explore",
    coins: 40,
    when: (p) => p.beacons.length >= 1,
  },
  {
    id: "all-beacons",
    cn: "极夜三塔",
    desc: "点亮全部三座极光信标",
    category: "explore",
    coins: 100,
    when: (p) => p.beacons.length >= BEACONS.length,
  },
  {
    id: "region-tundra",
    cn: "冰原通",
    desc: "集齐冰原冻河的全部打卡点",
    category: "collect",
    coins: 60,
    when: (p) => isRegionComplete(p, "tundra"),
  },
  {
    id: "region-glacier",
    cn: "冰川通",
    desc: "集齐山地冰川的全部打卡点",
    category: "collect",
    coins: 60,
    when: (p) => isRegionComplete(p, "glacier"),
  },
  {
    id: "region-plains",
    cn: "平原通",
    desc: "集齐砂砾平原的全部打卡点",
    category: "collect",
    coins: 60,
    when: (p) => isRegionComplete(p, "plains"),
  },
  {
    id: "all-points",
    cn: "无处不到",
    desc: "集齐全图全部打卡点",
    category: "collect",
    coins: 150,
    when: (p) => CHECK_POINTS.every((point) => p.checkIns.includes(point.id)),
  },
  {
    id: "scenic-3",
    cn: "取景框里的北极",
    desc: "完成 3 个风景点",
    category: "collect",
    coins: 30,
    when: (p) => countChecked(p, (x) => x.type === "scenic") >= 3,
  },
  {
    id: "ruin-3",
    cn: "废墟巡礼",
    desc: "完成 3 个遗迹点",
    category: "collect",
    coins: 30,
    when: (p) => countChecked(p, (x) => x.type === "ruin") >= 3,
  },
  {
    id: "challenge-2",
    cn: "迎难而上",
    desc: "完成 2 个挑战点",
    category: "challenge",
    coins: 50,
    when: (p) => countChecked(p, (x) => x.type === "challenge") >= 2,
  },
  {
    id: "distance-10",
    cn: "十公里",
    desc: "累计行驶 10 公里",
    category: "explore",
    coins: 20,
    when: (p) => p.distance >= 1e4,
  },
  {
    id: "distance-50",
    cn: "五十公里",
    desc: "累计行驶 50 公里",
    category: "explore",
    coins: 40,
    when: (p) => p.distance >= 5e4,
  },
  {
    id: "distance-100",
    cn: "一百公里",
    desc: "累计行驶 100 公里",
    category: "explore",
    coins: 80,
    when: (p) => p.distance >= 1e5,
  },
  {
    id: "night-beacon",
    cn: "极光下的点火",
    desc: "在极夜里点亮一座信标",
    category: "challenge",
    coins: 60,
    when: (p) => hasFlag(p, "night-beacon"),
  },
  {
    id: "stock-tires-challenge",
    cn: "原厂也行",
    desc: "用默认轮胎完成一个挑战点",
    category: "challenge",
    coins: 60,
    when: (p) => hasFlag(p, "stock-tires-challenge"),
  },
  {
    id: "blizzard-check-in",
    cn: "风雪无阻",
    desc: "在暴雪里完成一次打卡",
    category: "challenge",
    coins: 50,
    when: (p) => hasFlag(p, "blizzard-check-in"),
  },
  {
    id: "no-rescue",
    cn: "不需要救援",
    desc: "点亮全部信标，而且从未呼救",
    category: "challenge",
    coins: 80,
    when: (p) => p.beacons.length >= BEACONS.length && p.stats.rescues === 0,
  },
  {
    id: "all-parts",
    cn: "整备完毕",
    desc: "集齐全部配件",
    category: "collect",
    coins: 100,
    when: (p) => p.parts.owned.length >= PARTS.length,
  },
  {
    id: "first-commission",
    cn: "路见不平",
    desc: "完成第 1 个途中委托",
    category: "collect",
    coins: 40,
    when: (p) => (p.stats.commissions || 0) >= 1,
  },
  {
    id: "five-commissions",
    cn: "一路同行",
    desc: "完成 5 个途中委托",
    category: "collect",
    coins: 80,
    when: (p) => (p.stats.commissions || 0) >= 5,
  },
];
const ACHIEVEMENT_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((achievement) => [achievement.id, achievement]));

// 进度数据。字段只增不改；要改结构时升 SAVE_VERSION，并在 migrateProgress 里补上旧版本的迁移。
function createProgress(now = Date.now()) {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    updatedAt: now,
    playTime: 0, // 累计游玩秒数
    distance: 0, // 累计里程，米
    coins: 0,
    parts: { owned: ["at"], tires: "at", snorkel: false, winch: { 1: 0, 2: 0, 3: 0 } },
    discoveries: {
      known: { checkins: [], beacons: [] }, // 已被雷达识别（或在点亮信标时一起标记）的点位与信标
      revealed: "", // 显影位图 base64：冰原区按 32 m 一格
    },
    tasks: { active: null, completed: [] }, // 途中委托：同时最多 1 个进行中
    beacons: [], // 已点亮的极光信标编号
    checkIns: [], // 已打卡的打卡点编号
    regionsComplete: [], // 打卡点已集齐的区域
    achievements: [], // 已达成的成就编号
    flags: [], // 一次性标记，给成就用
    stats: { rescues: 0, photos: 0, commissions: 0 }, // rescues 只记 R 键呼救；commissions 是完成的途中委托数
    rng: (now ^ (now >>> 32)) >>> 0, // 随机数状态：打滑、配件解锁都从这里取，读档后序列不变
    landmarks: [], // 原版六处地标里已经发现的
    settings: { muted: false, lights: true, camera: "chase" },
    player: null, // 上次停车的位置 { x, z, heading }
    nightUnlocked: false,
    isNight: false,
    photos: [], // 日志接触印样：{ id, cn, at, x, z, image(JPEG data URL) }
  };
}

// 带种子的随机数（mulberry32），返回 [0, 1)。状态存在进度里。
function nextRandom(progress) {
  let state = (progress.rng = (progress.rng + 0x6d2b79f5) >>> 0);
  state = Math.imul(state ^ (state >>> 15), state | 1);
  state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
  return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
}

function setFlag(progress, flag) {
  if (!progress.flags.includes(flag)) progress.flags.push(flag);
}

function gainCoins(progress, events, amount, reason) {
  progress.coins += amount;
  events.push({ type: "coins", amount, reason, total: progress.coins });
}

function ensureWinchStock(progress) {
  const parts = progress.parts || (progress.parts = {});
  if (!parts.winch || typeof parts.winch !== "object") parts.winch = { 1: 0, 2: 0, 3: 0 };
  for (const tier of [1, 2, 3]) if (!Number.isFinite(parts.winch[tier])) parts.winch[tier] = 0;
  return parts.winch;
}
function getWinchTier(progress) {
  const winch = progress?.parts?.winch || {};
  if (winch[3] > 0) return 3;
  if (winch[2] > 0) return 2;
  if (winch[1] > 0) return 1;
  return 0;
}
// 按 chance 的概率给一次配件奖励：优先未拥有配件；都可以升级件（目前是绞盘）重复件；全满后改成金币。
function unlockRandomPart(progress, events, chance, source) {
  if (nextRandom(progress) >= chance) return null;
  const stock = ensureWinchStock(progress);
  const owned = progress.parts.owned;
  const missing = PARTS.filter((part) => !owned.includes(part.id));
  const winchMaxed = stock[3] > 0;
  const pool = [...missing];
  if (owned.includes("winch") && !winchMaxed) pool.push(PART_BY_ID.winch);
  if (!pool.length) {
    gainCoins(progress, events, PARTS_COMPLETE_COINS, "parts-complete");
    return null;
  }
  const part = pool[Math.floor(nextRandom(progress) * pool.length)];
  if (!owned.includes(part.id)) owned.push(part.id);
  if (part.kind === "winch") stock[1]++;
  events.push({ type: "part", id: part.id, cn: part.cn, desc: part.desc, source });
  return part.id;
}

function unlockAchievement(progress, events, id) {
  const achievement = ACHIEVEMENT_BY_ID[id];
  if (!achievement || progress.achievements.includes(id)) return false;
  progress.achievements.push(id);
  gainCoins(progress, events, achievement.coins, "achievement");
  events.push({
    type: "achievement",
    id,
    cn: achievement.cn,
    desc: achievement.desc,
    category: achievement.category,
    coins: achievement.coins,
  });
  return true;
}

// 把所有「条件已满足」的成就解锁掉。里程这类慢慢涨的条件靠定期调用它来触发。
function evaluateAchievements(progress) {
  const events = [];
  for (const achievement of ACHIEVEMENTS) {
    if (!progress.achievements.includes(achievement.id) && achievement.when(progress)) {
      unlockAchievement(progress, events, achievement.id);
    }
  }
  return events;
}

const pointsInRegion = (regionId) => CHECK_POINTS.filter((point) => point.region === regionId);
// 一个打卡点都没放的区域不算「集齐」（空数组上的 every 永远为真，这里要挡住）。
function isRegionComplete(progress, regionId) {
  const points = pointsInRegion(regionId);
  return points.length > 0 && points.every((point) => progress.checkIns.includes(point.id));
}

// 一个区域集齐时发一次奖励。
function rewardRegionComplete(progress, events, regionId) {
  const region = REGION_BY_ID[regionId];
  if (!region || progress.regionsComplete.includes(regionId) || !isRegionComplete(progress, regionId)) return;
  progress.regionsComplete.push(regionId);
  gainCoins(progress, events, REGION_COMPLETE_COINS, "region-complete");
  events.push({ type: "region-complete", region: regionId, cn: region.cn });
}

// 打卡。context：{ stockTires 用的是默认轮胎, blizzard 当时是暴雪 }。已经打过卡就什么都不发生。
// 所有会改动进度的规则都返回 { events }：这次改动产生了哪些事件（金币、配件、成就……），界面和音效靠它反应。
function checkIn(progress, pointId, context = {}) {
  const events = [];
  const point = POINT_BY_ID[pointId];
  if (!point || progress.checkIns.includes(pointId)) return { events };
  progress.checkIns.push(pointId);
  events.push({ type: "check-in", id: pointId, cn: point.cn, pointType: point.type, region: point.region });
  gainCoins(progress, events, POINT_TYPES[point.type].coins, "check-in");
  if (point.type === "challenge" && context.stockTires) setFlag(progress, "stock-tires-challenge");
  if (context.blizzard) setFlag(progress, "blizzard-check-in");
  unlockRandomPart(progress, events, PART_UNLOCK_CHANCE, "check-in");
  rewardRegionComplete(progress, events, point.region);
  events.push(...evaluateAchievements(progress));
  return { events };
}

// 点亮信标：必得一件配件。context：{ night 当时是极夜 }。
function lightBeacon(progress, beaconId, context = {}) {
  const events = [];
  const beacon = BEACON_BY_ID[beaconId];
  if (!beacon || progress.beacons.includes(beaconId)) return { events };
  progress.beacons.push(beaconId);
  events.push({ type: "beacon", id: beaconId, cn: beacon.cn, region: beacon.region });
  gainCoins(progress, events, BEACON_COINS, "beacon");
  if (context.night) setFlag(progress, "night-beacon");
  unlockRandomPart(progress, events, 1, "beacon");
  events.push(...evaluateAchievements(progress));
  return { events };
}

// 用金币买配件。返回 { events } 或 { error }。绞盘可以重复买（合成材料），满级后不可再买。
function buyPart(progress, partId) {
  const part = PART_BY_ID[partId];
  if (!part) return { error: "没有这件配件" };
  const stock = ensureWinchStock(progress);
  if (part.kind === "winch") {
    if (stock[3] > 0) return { error: "绞盘已经满级" };
    if (progress.coins < part.price) return { error: "金币不够" };
    const events = [];
    progress.coins -= part.price;
    if (!progress.parts.owned.includes(partId)) progress.parts.owned.push(partId);
    stock[1]++;
    events.push({ type: "buy", id: partId, cn: part.cn, price: part.price });
    events.push(...evaluateAchievements(progress));
    return { events };
  }
  if (progress.parts.owned.includes(partId)) return { error: "已经拥有" };
  if (progress.coins < part.price) return { error: "金币不够" };
  const events = [];
  progress.coins -= part.price;
  progress.parts.owned.push(partId);
  events.push({ type: "buy", id: partId, cn: part.cn, price: part.price });
  events.push(...evaluateAchievements(progress));
  return { events };
}

// 两件同阶同种配件合成一件下一阶（初版只有绞盘可升级）。必成，不花金币。
function mergePart(progress, partId, fromTier) {
  const part = PART_BY_ID[partId];
  if (!part) return { error: "没有这件配件" };
  if (part.kind !== "winch") return { error: "这件配件不能合成" };
  const tier = Number(fromTier) || 1;
  if (tier < 1 || tier >= 3) return { error: "只能合成到三阶" };
  const stock = ensureWinchStock(progress);
  if (stock[tier] < 2) return { error: "同阶配件不够两件" };
  const events = [];
  stock[tier] -= 2;
  stock[tier + 1] += 1;
  events.push({ type: "merge", id: partId, cn: part.cn, fromTier: tier, toTier: tier + 1 });
  return { events };
}

// 途中委托：接取（同时只能 1 个进行中，接后不能放弃）与完成（发金币、计数、成就）。
function acceptCommission(progress, encounterId) {
  const tasks = progress.tasks || (progress.tasks = { active: null, completed: [] });
  if (tasks.active) return { error: "先完成手头的委托" };
  if (tasks.completed.includes(encounterId)) return { error: "这个委托已经完成" };
  tasks.active = encounterId;
  return { events: [{ type: "commission-accept", id: encounterId }] };
}
function completeCommission(progress, encounterId, reward = 80) {
  const tasks = progress.tasks || (progress.tasks = { active: null, completed: [] });
  if (tasks.active !== encounterId) return { error: "没有这个进行中的委托" };
  tasks.active = null;
  if (!tasks.completed.includes(encounterId)) tasks.completed.push(encounterId);
  progress.stats.commissions = (progress.stats.commissions || 0) + 1;
  const events = [{ type: "commission", id: encounterId, reward }];
  gainCoins(progress, events, reward, "commission");
  events.push(...evaluateAchievements(progress));
  return { events };
}

// 换上配件。只能换已经拥有的。绞盘为自动装备（有库存即启用最高阶）。
function equipPart(progress, partId) {
  const part = PART_BY_ID[partId];
  if (!part || !progress.parts.owned.includes(partId)) return { error: "还没有这件配件" };
  if (part.kind === "tires") progress.parts.tires = partId;
  else if (part.kind === "snorkel") progress.parts.snorkel = true;
  return { events: [{ type: "equip", id: partId, cn: part.cn }] };
}

// 某件配件在某种地表上的打滑风险：1 低、2 中、3 高。没有定义的按高算。
function getRisk(partId, surfaceId) {
  return PART_BY_ID[partId]?.risk[surfaceId] ?? RISK.high;
}
