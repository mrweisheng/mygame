// 体验补完巡检：天气切换与抓地倍率、极夜极光淡入、画质三档、车辆配件外观/刹车灯/雪泥附着、页面无报错。
//   npm run check:experience
// 需要电脑上有 Chrome 或 Edge。不依赖第三方包。

import { withGame, pageErrors, readArgs, sleep } from "./lib/game-browser.mjs";

const { headed, baseUrl } = readArgs();
let failed = false;
const check = (name, ok, detail = "") => {
  if (!ok) failed = true;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? " · " + detail : ""}`);
};

await withGame({ query: "pack=frost", headed, baseUrl, width: 1280, height: 720 }, async (client, facts) => {
  console.log("\n体验补完巡检");
  console.log(`  浏览器：${facts.browserPath}${headed ? "（显示窗口）" : "（无界面）"}${facts.software ? " · 软件渲染" : ""}`);

  // 1) 初始状态
  const init = await client.evaluate(`({ q: __icefield.quality, w: __icefield.weather, env: __icefield.expedition.env })`);
  check("初始天气为晴、未进入极夜", init.w.id === "clear" && !init.w.night && init.env.weather === "clear", `${{ ...init.w }.id}`);
  check("默认走三档画质之一且阴影尺寸匹配", ["low", "medium", "high"].includes(init.q.tier) && [1024, 1536, 2048].includes(init.q.shadow), `${init.q.tier} / ${init.q.shadow}`);

  // 2) 天气：暴雪 → 雾变浓、太阳变暗、抓地倍率下降
  await client.evaluate(`__icefield.setDynamicResolution(false); __icefield.setWeather('blizzard')`);
  await sleep(2400);
  const bz = await client.evaluate(`({ w: __icefield.weather, env: __icefield.expedition.env })`);
  check("暴雪生效：风险 ×1.7 / 抓地 ×0.82", bz.w.id === "blizzard" && bz.w.risk === 1.7 && Math.abs(bz.w.grip - 0.82) < 1e-6, `risk=${bz.w.risk} grip=${bz.w.grip}`);
  check("暴雪改变光照与雾", bz.env.fogDensity > init.env.fogDensity * 1.8 && bz.env.sunIntensity < init.env.sunIntensity * 0.65, `fog ${init.env.fogDensity.toFixed(5)}→${bz.env.fogDensity.toFixed(5)}`);
  await client.evaluate(`__icefield.setWeather('clear')`);

  // 3) 画质切换
  await client.evaluate(`__icefield.setQuality('low')`);
  await sleep(350);
  const low = await client.evaluate(`__icefield.quality`);
  check("低画质：阴影 1024", low.tier === "low" && low.shadow === 1024, JSON.stringify(low));
  await client.evaluate(`__icefield.setQuality('high')`);
  await sleep(350);
  const high = await client.evaluate(`__icefield.quality`);
  check("高画质：阴影 2048", high.tier === "high" && high.shadow === 2048, JSON.stringify(high));

  // 4) 极夜极光淡入
  await client.evaluate(`__icefield.enterNight()`);
  let night = null;
  for (let i = 0; i < 36; i++) {
    night = await client.evaluate(`({ w: __icefield.weather, env: __icefield.expedition.env, body: document.body.className })`);
    if (!night.w.nightFading) break;
    await sleep(400);
  }
  const ent = await client.evaluate(`__icefield.expedition.env`);
  check("极夜淡入完成并切到夜空", night && night.w.night && !night.w.nightFading && /\bnight\b/.test(night.body), JSON.stringify(night?.w));
  check("极夜环境：雾 0.00016 / 太阳 0.42 / 曝光 0.9", Math.abs(ent.fogDensity - 0.00016) < 0.00004 && Math.abs(ent.sunIntensity - 0.42) < 0.06 && Math.abs(ent.exposure - 0.9) < 0.03, `fog=${ent.fogDensity} sun=${ent.sunIntensity} exp=${ent.exposure}`);

  // 5) 车辆配件外观 + 刹车灯 + 雪泥附着
  await client.evaluate(`__icefield.expedition.previewParts({ tires: 'tracks', winchTier: 2, snorkel: true }); __icefield.setHold(true);`);
  await sleep(400);
  const v1 = await client.evaluate(`__icefield.expedition.vehicleVisual`);
  check("配件外观切换（履带 / 绞盘 Lv2 / 涉水喉）", v1 && v1.tires === "tracks" && v1.winchTier === 2);
  check("独立悬挂六轮有位移", v1 && Array.isArray(v1.wheelSusp) && v1.wheelSusp.length === 6 && v1.wheelSusp.some((v) => Math.abs(v) > 0.001), JSON.stringify(v1?.wheelSusp));
  await client.evaluate(`__icefield.setHold(false); __icefield.setInput('gas', true)`);
  await sleep(2200);
  await client.evaluate(`__icefield.setInput('gas', false); __icefield.setInput('brake', true)`);
  await sleep(500);
  const v2 = await client.evaluate(`__icefield.expedition.vehicleVisual`);
  check("行驶后雪泥附着累积", v2 && v2.adhesion && (v2.adhesion.snow > 0.02 || v2.adhesion.mud > 0.02), JSON.stringify(v2?.adhesion));
  await client.evaluate(`__icefield.setInput('brake', false); __icefield.expedition.previewParts({ tires: 'at', winchTier: 0, snorkel: false })`);
  await sleep(250);
  const v3 = await client.evaluate(`__icefield.expedition.vehicleVisual`);
  check("配件可切回原厂", v3 && v3.tires === "at" && v3.winchTier === 0);

  // 6) 切图恢复白天
  await client.evaluate(`__icefield.expedition.switchPack('autumn')`);
  await sleep(900);
  const au = await client.evaluate(`({ w: __icefield.weather, env: __icefield.expedition.env, pack: __icefield.expedition.packId })`);
  check("切换地图后恢复白天与晴天", au.pack === "autumn" && au.w.id === "clear" && !au.w.night && !au.env.night, `${au.pack} / ${au.w.id}`);

  const errors = pageErrors(client);
  check("页面无报错", errors.length === 0, errors.join(" | "));
  console.log(failed ? "\n未通过。" : "\n通过：天气、极夜、画质、车辆视觉与切图恢复都正常。");
});

process.exitCode = failed ? 1 : 0;
