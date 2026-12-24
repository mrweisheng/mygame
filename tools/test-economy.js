// 金币经济与点位配比（211-progression.js）的单元测试。不开浏览器：npm run test:economy
const { loadFragment } = require('./lib/fragment');

const {
  createProgress,
  PARTS,
  PART_BY_ID,
  POINT_TYPES,
  CHECK_POINTS,
  BEACONS,
  ACHIEVEMENTS,
  REGIONS,
  buyPart,
  mergePart,
  getWinchTier,
  acceptCommission,
  completeCommission,
} = loadFragment('211-progression.js', [
  'createProgress',
  'PARTS',
  'PART_BY_ID',
  'POINT_TYPES',
  'CHECK_POINTS',
  'BEACONS',
  'ACHIEVEMENTS',
  'REGIONS',
  'buyPart',
  'mergePart',
  'getWinchTier',
  'acceptCommission',
  'completeCommission',
]);

let passed = 0;
function check(name, condition, detail) {
  if (!condition) throw new Error(`失败：${name}${detail !== undefined ? `（${JSON.stringify(detail)}）` : ''}`);
  passed++;
  console.log('通过：' + name);
}

// ---- 点位配比（决策 29） ----
check('全图 3 区、24 个打卡点、3 座信标', REGIONS.length === 3 && CHECK_POINTS.length === 24 && BEACONS.length === 3);
for (const region of REGIONS) {
  const points = CHECK_POINTS.filter((p) => p.region === region.id);
  const by = (type) => points.filter((p) => p.type === type).length;
  const expect = { tundra: [3, 4, 1], glacier: [3, 2, 3], plains: [3, 3, 2] }[region.id];
  check(`${region.cn} 8 个点（风景 ${expect[0]} / 遗迹 ${expect[1]} / 挑战 ${expect[2]}）`, points.length === 8 && by('scenic') === expect[0] && by('ruin') === expect[1] && by('challenge') === expect[2], { len: points.length, scenic: by('scenic'), ruin: by('ruin'), challenge: by('challenge') });
}
check('每座信标都在自己的区域并有坐标', BEACONS.every((b) => b.region && b.x !== null && b.z !== null));

// ---- 金币来源与售价总账（5.10） ----
const pointsCoins = CHECK_POINTS.reduce((sum, p) => sum + POINT_TYPES[p.type].coins, 0);
const achievementCoins = ACHIEVEMENTS.reduce((sum, a) => sum + a.coins, 0);
check('打卡点金币合计 1,020', pointsCoins === 1020, pointsCoins);
check('成就 19 条，金币合计 1,190', ACHIEVEMENTS.length === 19 && achievementCoins === 1190, { n: ACHIEVEMENTS.length, achievementCoins });
// 一次性来源：3 信标×100 + 打卡 1,020 + 3 区×150 + 成就 1,190 + 9 委托（6×80 + 3×60）
const faucet = 3 * 100 + pointsCoins + 3 * 150 + achievementCoins + (6 * 80 + 3 * 60);
check('一次性金币总来源 = 3,620', faucet === 3620, faucet);
const prices = Object.fromEntries(PARTS.map((p) => [p.id, p.price]));
check('部件售价与 5.10 一致（含绞盘 200）', prices.at === 0 && prices.studded === 220 && prices.mud === 220 && prices.paddle === 240 && prices.chains === 160 && prices.tracks === 600 && prices.snorkel === 300 && prices.winch === 200, prices);
const oneEach = PARTS.reduce((sum, p) => sum + p.price, 0);
const sink = oneEach + 3 * PART_BY_ID.winch.price; // 升满绞盘共 4 件 = 1 + 3
check('买齐全部配件并把绞盘升满 = 2,540', oneEach === 1940 && sink === 2540, { oneEach, sink });
check('盈余约 1,080（买齐占来源约 70%）', faucet - sink === 1080);

// ---- 绞盘库存/合成/购买与委托规则 ----
const p = createProgress(123);
p.coins = 1000;
for (let i = 0; i < 4; i++) buyPart(p, 'winch');
check('买 4 件绞盘：花 800，库存 4 件 Lv1', p.coins === 200 && p.parts.winch[1] === 4 && getWinchTier(p) === 1);
mergePart(p, 'winch', 1);
mergePart(p, 'winch', 1);
mergePart(p, 'winch', 2);
check('合成链 2×Lv1→Lv2，2×Lv1→Lv2，2×Lv2→Lv3', p.parts.winch[1] === 0 && p.parts.winch[2] === 0 && p.parts.winch[3] === 1 && getWinchTier(p) === 3);
check('满级后不能再买、也不能用 Lv1 合成', buyPart(p, 'winch').error === '绞盘已经满级' && mergePart(p, 'winch', 1).error === '同阶配件不够两件');

const q = createProgress(456);
q.coins = 0;
check('接委托：同时最多 1 个', !acceptCommission(q, 'c1').error && acceptCommission(q, 'c2').error === '先完成手头的委托');
const done = completeCommission(q, 'c1', 80);
check('完成委托：+80 报酬 + 40 首单成就、commissions=1', !done.error && q.coins === 120 && q.stats.commissions === 1 && q.achievements.includes('first-commission'), q);
check('未进行中的委托不能完成', completeCommission(q, 'c2', 80).error === '没有这个进行中的委托');

console.log(`\n全部通过，共 ${passed} 项。`);
