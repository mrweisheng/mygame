// 扩容巡检：区域门槛 / 中继打卡 / 信标解锁 / 地图缩放与传送 / 区域环境切换
//   npm run check:expansion
import { withGame, sleep } from "./lib/game-browser.mjs";

const key = (client, code) =>
  client.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{code:${JSON.stringify(code)},key:${JSON.stringify(code.replace("Key", "").toLowerCase())},bubbles:true})); window.dispatchEvent(new KeyboardEvent('keyup',{code:${JSON.stringify(code)},bubbles:true}));`);

let failed = false;
async function settle(client, extra = 450) {
  await sleep(650);
  for (let i = 0; i < 160; i++) {
    const q = await client.evaluate(`__icefield.expedition.terrainStats?.queue || 0`);
    if (!q) break;
    await sleep(120);
  }
  await sleep(extra);
}
const check = (name, ok, detail = "") => {
  if (!ok) failed = true;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? " · " + detail : ""}`);
};

await withGame({ query: "pack=frost", width: 1280, height: 720 }, async (client) => {
  console.log("\n扩容巡检（8×8 km 冰原 / 4×4 km 秋谷 · 区域门槛 · 传送 · 区域环境）");
  await client.evaluate(`__icefield.expedition.setWeather('clear'); __icefield.setDynamicResolution(false);`);

  const v0 = await client.evaluate(`({ p: __icefield.expedition.pack, reg: __icefield.expedition.region, env: __icefield.expedition.env, val: __icefield.expedition.validate().stats })`);
  check("冰原扩容：6 区 / 60 点 / 6 信标 / 区间距契约通过", v0.val.sites === 60 && v0.val.beacons === 6 && v0.val.regions === 6 && v0.val.relays === 18, JSON.stringify(v0.val));
  check("初始位于首区冻河雪原且已开放", v0.reg.cn === "冻河雪原" && !v0.reg.lock.locked && v0.env.region === "tundra", `${v0.reg.cn} / ${v0.env.biome}`);

  // 未解锁的第二区信标
  await client.evaluate(`__icefield.teleport(-2400, -92, 0)`);
  await settle(client, 700);
  const lockPrompt = await client.evaluate(`document.getElementById('fhx-prompt').textContent`);
  await key(client, "KeyE");
  await sleep(450);
  const lockedState = await client.evaluate(`({ b: __icefield.progress.packs.frost.beacons.slice(), lock: __icefield.expedition.regionLock('plains') })`);
  check("第二区信标未解锁：提示前置条件且按 E 不点亮", /未解锁/.test(lockPrompt) && /点亮/.test(lockPrompt) && /中继/.test(lockPrompt) && !lockedState.b.includes("beacon-plains") && lockedState.lock.locked, lockPrompt);
  check("未解锁信标也能被雷达识别并标记为已知", await client.evaluate(`__icefield.expedition.explore.known.beacons.includes('beacon-plains')`));

  // 本区中继打卡（冻船 + 搁浅车队）
  for (const [x, z] of [[236, 722], [520, 380]]) {
    await client.evaluate(`__icefield.teleport(${x}, ${z}, 0)`);
    await settle(client, 900);
  }
  const relays = await client.evaluate(`({ d: __icefield.progress.packs.frost.discovered, lock: __icefield.expedition.regionLock('plains') })`);
  check("本区 2 处中继打卡完成：门槛只剩前置信标条件", relays.lock.locked && relays.lock.relays && relays.lock.relays.done === 2 && relays.lock.relays.missing === 0 && relays.d.includes("wreck") && relays.d.includes("convoy") && /点亮/.test(relays.lock.hint), relays.lock.hint);

  // 点亮首区信标 → 揭示扩大
  await client.evaluate(`__icefield.teleport(0, 905, 0)`);
  await settle(client, 450);
  const rev0 = await client.evaluate(`__icefield.expedition.explore.revealed`);
  const tPrompt = await client.evaluate(`document.getElementById('fhx-prompt').textContent`);
  await key(client, "KeyE");
  await sleep(750);
  const tState = await client.evaluate(`({ b: __icefield.progress.packs.frost.beacons.slice(), rev: __icefield.expedition.explore.revealed, lock: __icefield.expedition.regionLock('plains'), bl: __icefield.expedition.regionLock('plains') })`);
  check("点亮首区信标：+100 金币、扩大显影并解锁下一区", /点亮/.test(tPrompt) && tState.b.includes("beacon-tundra") && tState.rev > rev0 + 500 && !tState.lock.locked, `rev ${rev0}→${tState.rev}`);

  // 点亮第二区信标
  await client.evaluate(`__icefield.teleport(-2400, -92, 0)`);
  await settle(client, 450);
  const p2 = await client.evaluate(`document.getElementById('fhx-prompt').textContent`);
  await key(client, "KeyE");
  await sleep(650);
  const b2 = await client.evaluate(`__icefield.progress.packs.frost.beacons.slice()`);
  check("解锁后第二区信标可点亮", /点亮/.test(p2) && b2.includes("beacon-plains"), p2);

  // 地图缩放 + 信标传送
  await key(client, "Tab");
  await sleep(550);
  const mapInfo = await client.evaluate(`(() => { const cv = document.getElementById('fhx-map-canvas'); return { has: !!cv, tp: document.querySelectorAll('[data-tp]').length, zoom: document.getElementById('fhx-map-zoom')?.textContent, hint: document.querySelector('.fhx-side')?.innerText || '' }; })()`);
  check("航线图：已点亮信标出现传送按钮、区域与解锁状态可见", mapInfo.has && mapInfo.tp >= 2 && /冻原信标/.test(mapInfo.hint) && /砂原信标/.test(mapInfo.hint) && /已开放/.test(mapInfo.hint) && /未解锁/.test(mapInfo.hint), `tp ${mapInfo.tp}`);
  await client.evaluate(`document.querySelector('[data-mapzoom="in"]').click()`);
  await sleep(200);
  const zoom1 = await client.evaluate(`document.getElementById('fhx-map-zoom').textContent`);
  await client.evaluate(`(() => { const cv = document.getElementById('fhx-map-canvas'); cv.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true })); })()`);
  await sleep(200);
  const zoom2 = await client.evaluate(`document.getElementById('fhx-map-zoom').textContent`);
  await client.evaluate(`document.querySelector('[data-mapzoom="reset"]').click()`);
  await sleep(200);
  const zoom3 = await client.evaluate(`document.getElementById('fhx-map-zoom').textContent`);
  check("航线图缩放：按钮与滚轮放大、居中复原", parseFloat(zoom1) > 1.2 && parseFloat(zoom2) > parseFloat(zoom1) && parseFloat(zoom3) === 1, `${zoom1} → ${zoom2} → ${zoom3}`);
  await client.evaluate(`document.querySelector('[data-tp="beacon-tundra"]').click()`);
  await settle(client, 450);
  const tp = await client.evaluate(`({ pos: __icefield.pos, closed: !document.querySelector('.fhx-overlay.show'), region: __icefield.expedition.region.id })`);
  check("信标传送：点击已点亮信标回到信标旁并关闭地图", tp.closed && Math.abs(tp.pos.x) < 3 && Math.abs(tp.pos.z - 908) < 4 && tp.region === "tundra", `(${tp.pos.x.toFixed(1)}, ${tp.pos.z.toFixed(1)})`);

  // 区域环境切换：地热矿谷
  await client.evaluate(`__icefield.teleport(-2480, 2670, 0)`);
  await settle(client, 1500);
  const geo = await client.evaluate(`({ env: __icefield.expedition.env, lock: __icefield.expedition.region.lock })`);
  check("区域环境：进入地热矿谷后切换为暖色雾/日照（fog 0.0007/sun 2.9）", geo.env.region === "geothermal" && geo.env.biome === "geothermal" && geo.env.fogDensity > 0.00064 && geo.env.fogDensity < 0.00082 && geo.env.sunIntensity > 2.82, `fog ${geo.env.fogDensity.toFixed(5)} sun ${geo.env.sunIntensity.toFixed(2)}`);
  check("矿谷仍受门槛保护（需砂原信标 + 2 中继）", geo.lock.locked && /风蚀砂原/.test(geo.lock.hint), geo.lock.hint);

  // 秋谷：3 区 / 24 点 / 首区白桦林谷环境
  await client.evaluate(`__icefield.expedition.switchPack('autumn')`);
  await sleep(1600);
  const au = await client.evaluate(`({ pack: __icefield.expedition.pack.id, reg: __icefield.expedition.region, env: __icefield.expedition.env, val: __icefield.expedition.validate().stats, vlock: __icefield.expedition.regionLock('valley') })`);
  check("秋谷扩容：3 区 / 24 点 / 3 信标 / 区间距契约通过", au.pack === "autumn" && au.val.sites === 24 && au.val.beacons === 3 && au.val.regions === 3 && au.val.relays === 9, JSON.stringify(au.val));
  check("秋谷首区白桦林谷开放、明镜河谷锁定", au.reg.id === "birch" && !au.reg.lock.locked && au.vlock.locked && /河谷信标|beacon-valley/.test(au.vlock.hint) === false && /点亮/.test(au.vlock.hint), au.reg.cn);
  check("秋谷白桦林谷拥有独立区域环境", au.env.region === "birch" && au.env.fogDensity > 0.00075 && au.env.fogDensity < 0.00086, `fog ${au.env.fogDensity.toFixed(5)}`);

  const errs = await client.evaluate(`(window.__errors || []).slice()`);
  console.log(`  ERRORS ${JSON.stringify(errs)}`);
  if (errs.length) failed = true;
  console.log(failed ? "\n未通过。" : "\n通过：扩容后的区域门槛、传送、地图缩放与区域环境切换正常。");
});
process.exit(failed ? 1 : 0);
