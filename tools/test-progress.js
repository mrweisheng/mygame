// 进度规则（src/js/211-progression.js）的单元测试。不开浏览器，直接在 Node 里跑。
// 用法：npm run test:progress
const { loadFragment } = require('./lib/fragment');

const { createProgress, checkIn, lightBeacon, buyPart, mergePart, getWinchTier, equipPart, getRisk, evaluateAchievements, nextRandom, PARTS, PART_BY_ID, CHECK_POINTS, BEACONS } =
  loadFragment('211-progression.js', [
    'createProgress',
    'checkIn',
    'lightBeacon',
    'buyPart',
    'mergePart',
    'getWinchTier',
    'equipPart',
    'getRisk',
    'evaluateAchievements',
    'nextRandom',
    'PARTS',
    'PART_BY_ID',
    'CHECK_POINTS',
    'BEACONS',
  ]);

let passed = 0;
function check(name, condition, detail) {
  if (!condition) throw new Error(`失败：${name}${detail !== undefined ? `（${JSON.stringify(detail)}）` : ''}`);
  passed++;
  console.log('通过：' + name);
}
const types = (events) => events.map((e) => e.type);
const tundraPoints = CHECK_POINTS.filter((p) => p.region === 'tundra').map((p) => p.id);

// ---- 新进度 ----
const fresh = createProgress(1000);
check('新建进度：一穷二白，只有原厂胎', fresh.coins === 0 && fresh.parts.owned.join() === 'at' && fresh.parts.tires === 'at' && !fresh.parts.snorkel);
check('新建进度：随机数状态有值且是 32 位无符号整数', Number.isInteger(fresh.rng) && fresh.rng >= 0 && fresh.rng <= 0xffffffff);
check('随机数：同一个状态出来同一个数', nextRandom({ rng: 123 }) === nextRandom({ rng: 123 }));

// ---- 打卡 ----
let p = createProgress(1000);
let events = checkIn(p, 'ridge').events;
check('打卡风景点：+30 金币，有打卡事件', p.coins === 30 && types(events)[0] === 'check-in', types(events));
check('打卡之后记在 checkIns 里', p.checkIns.join() === 'ridge');
const coinsAfterFirst = p.coins;
check('同一个点重复打卡：什么都不发生', checkIn(p, 'ridge').events.length === 0 && p.coins === coinsAfterFirst);
check('不存在的打卡点：什么都不发生', checkIn(p, 'no-such-point').events.length === 0);
events = checkIn(p, 'arch').events;
check('挑战点基础奖励 +80', events.some((e) => e.type === 'coins' && e.reason === 'check-in' && e.amount === 80));

// ---- 随机解锁配件：同一个种子，序列一样 ----
const run = (seed, ids) => {
  const progress = createProgress(seed);
  let unlocked = 0;
  for (const id of ids) if (checkIn(progress, id).events.some((e) => e.type === 'part')) unlocked++;
  return { unlocked, rng: progress.rng, owned: progress.parts.owned.slice() };
};
const a = run(42, tundraPoints);
const b = run(42, tundraPoints);
check('配件解锁：同样的种子、同样的操作，结果一样', a.unlocked === b.unlocked && a.rng === b.rng && a.owned.join() === b.owned.join());
const stats = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seed) => run(seed, tundraPoints).unlocked);
check('配件解锁：20% 概率，10 个种子 × 8 次打卡，总数在合理范围内', stats.reduce((x, y) => x + y, 0) >= 5 && stats.reduce((x, y) => x + y, 0) <= 30, stats);
check('配件解锁：解锁的是原来没有的配件', a.owned.every((id, i, arr) => arr.indexOf(id) === i && id in PART_BY_ID) && a.owned.includes('at'));

// ---- 信标 ----
p = createProgress(1000);
events = lightBeacon(p, 'beacon-tundra').events;
check('点亮信标：+100 金币', events.some((e) => e.type === 'coins' && e.reason === 'beacon' && e.amount === 100) && p.coins === 140, p.coins);
check('点亮信标：必得一件配件', p.parts.owned.length === 2 && events.some((e) => e.type === 'part'));
check('点亮信标：拿到「第一束光」成就', p.achievements.includes('first-beacon'));
const coinsAfterBeacon = p.coins;
check('同一座信标重复点亮：什么都不发生', lightBeacon(p, 'beacon-tundra').events.length === 0 && p.coins === coinsAfterBeacon);

// ---- 区域集齐、成就联动 ----
p = createProgress(7);
const before = p.coins;
const ledger = [];
for (const id of tundraPoints) ledger.push(...checkIn(p, id).events);
check('冰原八个点打齐：区域集齐奖励 150', p.regionsComplete.join() === 'tundra' && ledger.some((e) => e.type === 'region-complete' && e.cn === '冰原冻河'));
check('冰原八个点打齐：拿到「冰原通」「废墟巡礼」「取景框里的北极」', ['region-tundra', 'ruin-3', 'scenic-3'].every((id) => p.achievements.includes(id)) && !p.achievements.includes('all-points'), p.achievements);
check('成就在打卡时就已结算，再查一遍没有新的', evaluateAchievements(p).length === 0);
const spent = ledger.filter((e) => e.type === 'buy').reduce((sum, e) => sum + e.price, 0);
const earned = ledger.filter((e) => e.type === 'coins').reduce((sum, e) => sum + e.amount, 0);
check('金币账算得清：金币变动 = 事件里记的每一笔', p.coins === before + earned - spent, { coins: p.coins, earned, before });
check('还没有打卡点的区域不会被当成「已集齐」', !p.regionsComplete.includes('glacier') && !p.achievements.includes('region-glacier'));

// ---- 旗标类成就 ----
p = createProgress(1000);
checkIn(p, 'arch', { stockTires: true });
check('默认胎完成挑战点 → 「原厂也行」', p.achievements.includes('stock-tires-challenge'));
p = createProgress(1000);
lightBeacon(p, 'beacon-glacier', { night: true });
check('极夜里点亮信标 → 「极光下的点火」', p.achievements.includes('night-beacon'));

// ---- 里程 ----
p = createProgress(1000);
p.distance = 9999;
check('9.999 公里：还没有「十公里」', evaluateAchievements(p).length === 0);
p.distance = 10000;
check('10 公里：拿到「十公里」，+20', evaluateAchievements(p).some((e) => e.type === 'achievement' && e.id === 'distance-10') && p.coins === 20);

// ---- 商店 ----
p = createProgress(1000);
check('金币不够买不了', buyPart(p, 'chains').error === '金币不够' && p.parts.owned.length === 1);
p.coins = 1000;
checkIn(p, 'ridge');
p.coins = 1000;
let shop = buyPart(p, 'chains');
check('买了防滑链：扣 160，加入拥有列表', !shop.error && p.coins === 840 && p.parts.owned.includes('chains'));
check('不能重复买', buyPart(p, 'chains').error === '已经拥有');
check('没有的配件买不了', buyPart(p, 'rocket').error === '没有这件配件');
check('没拥有的配件换不上', equipPart(p, 'tracks').error === '还没有这件配件');
check('换上防滑链', !equipPart(p, 'chains').error && p.parts.tires === 'chains');
p.coins = 5000;
for (const part of PARTS) buyPart(p, part.id);
check('买齐全部配件 → 「整备完毕」', p.parts.owned.length === PARTS.length && p.achievements.includes('all-parts'));
// 绞盘：再买 3 件 Lv1（共 4 件），两两合成到 Lv3；满级后不再能买，随机奖励转 40 金币。
check('绞盘可重复购买：4 件 Lv1', (() => {
  const before = p.coins;
  for (let i = 0; i < 3; i++) buyPart(p, 'winch');
  return p.parts.winch[1] === 4 && p.coins === before - 600 && getWinchTier(p) === 1;
})(), p.parts.winch);
check('绞盘合成：2×Lv1→Lv2，再 2×Lv1→Lv2，2×Lv2→Lv3', (() => {
  const a = mergePart(p, 'winch', 1);
  const b = mergePart(p, 'winch', 1);
  const c = mergePart(p, 'winch', 2);
  return !a.error && !b.error && !c.error && p.parts.winch[1] === 0 && p.parts.winch[2] === 0 && p.parts.winch[3] === 1 && getWinchTier(p) === 3;
})(), p.parts.winch);
check('合成材料不够会报错', mergePart(p, 'winch', 1).error === '同阶配件不够两件' && mergePart(p, 'winch', 3).error === '只能合成到三阶' && mergePart(p, 'chains', 1).error === '这件配件不能合成');
check('绞盘满级后不能再买', buyPart(p, 'winch').error === '绞盘已经满级');
check('配件全满之后，信标的随机奖励改成 40 金币', (() => {
  const before = p.coins;
  const events = lightBeacon(p, 'beacon-plains').events;
  const earned = events.filter((e) => e.type === 'coins').reduce((sum, e) => sum + e.amount, 0);
  return earned === 100 + 40 + 40 && p.coins === before + earned && events.some((e) => e.type === 'coins' && e.reason === 'parts-complete' && e.amount === 40);
})(), p.coins);
check('新进度：绞盘各阶库存从 0 开始、统计有 commissions', createProgress(1).parts.winch[1] === 0 && createProgress(1).stats.commissions === 0);

// ---- 风险表 ----
check('风险表：原厂胎上冰是高风险，钉胎上冰是低风险', getRisk('at', 'ice') === 3 && getRisk('studded', 'ice') === 1);
check('风险表：履带哪里都不高于中', Object.keys(PART_BY_ID.at.risk).every((s) => getRisk('tracks', s) <= 2));
check('风险表：没定义的按高算', getRisk('snorkel', 'ice') === 3 && getRisk('nope', 'ice') === 3);

// ---- 存档往返 ----
p = createProgress(99);
lightBeacon(p, 'beacon-tundra');
checkIn(p, 'wreck');
const restored = JSON.parse(JSON.stringify(p));
check('存档往返：金币、配件、打卡、随机数状态都不变', restored.coins === p.coins && restored.rng === p.rng && restored.parts.tires === p.parts.tires && restored.checkIns.join() === p.checkIns.join());
const r1 = nextRandom(restored);
const r2 = nextRandom(p);
check('存档往返：读档之后随机序列不变', r1 === r2 && restored.rng === p.rng);

// ---- 三座信标、全程零呼救 ----
p = createProgress(5);
for (const beacon of BEACONS) lightBeacon(p, beacon.id);
check('三座信标都点亮 → 「极夜三塔」「不需要救援」', p.achievements.includes('all-beacons') && p.achievements.includes('no-rescue'));
p = createProgress(5);
p.stats.rescues = 2;
for (const beacon of BEACONS) lightBeacon(p, beacon.id);
check('呼救过就没有「不需要救援」', !p.achievements.includes('no-rescue'));

console.log(`\n全部通过，共 ${passed} 项。`);
