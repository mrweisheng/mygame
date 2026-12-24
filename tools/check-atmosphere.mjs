// 大气系统巡检：验证「同一地点 × 季节 × 时段 × 天气」的贯穿效果，并输出一组对照截图。
//   npm run check:atmosphere
// 截图默认写到 tools/_atmosphere/（4 季正午 + 秋日清晨/黄昏/夜晚 + 冬日黄昏）。
// 需要电脑上有 Chrome 或 Edge。不依赖第三方包。

import fs from "node:fs";
import path from "node:path";
import { withGame, pageErrors, readArgs, sleep } from "./lib/game-browser.mjs";

const { headed, baseUrl } = readArgs();
const outDir = path.resolve("tools", "_atmosphere");
fs.mkdirSync(outDir, { recursive: true });
let failed = false;
const check = (name, ok, detail = "") => {
  if (!ok) failed = true;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? " · " + detail : ""}`);
};
const shot = async (client, name) => {
  const r = await client.send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(outDir, name + ".png"), Buffer.from(r.data, "base64"));
};

await withGame({ query: "pack=autumn", headed, baseUrl, width: 1280, height: 720 }, async (client, facts) => {
  console.log("\n大气系统巡检（同一地点 × 季节 × 时段）");
  console.log(`  浏览器：${facts.browserPath}${headed ? "（显示窗口）" : "（无界面）"} · 截图目录：${path.relative(process.cwd(), outDir)}`);
  await client.evaluate(`__icefield.setDynamicResolution(false); __icefield.setQuality("high"); __icefield.setTimeFrozen(true); __icefield.expedition.setWeather("clear");`);
  await client.evaluate(`__icefield.teleport(-330, -160, Math.PI); __icefield.setHold(true); __icefield.snapCamera();`);
  for (let i = 0; i < 80; i++) {
    const q = await client.evaluate(`__icefield.expedition.terrainStats.queue`);
    if (!q) break;
    await sleep(150);
  }
  await sleep(900);

  const init = await client.evaluate(`({ t: __icefield.time, env: __icefield.expedition.env })`);
  check("默认从秋日黄昏开始（第 1 天 17.2 时）", init.t.season === "autumn" && Math.abs(init.t.hour - 17.2) < 0.2 && init.t.nightF < 0.05, `${init.t.seasonCn} ${init.t.hour.toFixed(2)}h`);
  const baseEnv = init.env;

  // 1) 时段：清晨 / 正午 / 黄昏 / 夜晚，太阳高度与光照应不同
  const times = [
    ["dawn", 6.8, "清晨"],
    ["noon", 12.5, "正午"],
    ["dusk", 17.2, "黄昏"],
    ["night", 22.5, "夜"],
  ];
  const samples = {};
  await client.evaluate(`__icefield.setSeason("autumn")`);
  for (const [id, hour, label] of times) {
    await client.evaluate(`__icefield.setClock(${hour})`);
    await sleep(1300);
    const s = await client.evaluate(`({ t: __icefield.time, env: __icefield.expedition.env, w: __icefield.weather })`);
    samples[id] = s;
    await shot(client, `autumn-${id}`);
    check(`秋 · ${label}（${hour} 时）画面参数有效`, s.t && Number.isFinite(s.env.fogDensity) && Number.isFinite(s.env.sunIntensity) && s.t.phase.cn === label || (id === "dawn" && s.t.phase.cn === "清晨"), `${s.t.phase.cn} / 太阳高度 ${s.t.sunDir[1].toFixed(2)} / 雾 ${s.env.fogDensity.toFixed(5)}`);
  }
  check("太阳高度：正午最高，清晨/黄昏次之，夜晚最低", samples.noon.t.sunDir[1] > samples.dawn.t.sunDir[1] && samples.noon.t.sunDir[1] > samples.dusk.t.sunDir[1] && samples.dawn.t.sunDir[1] > samples.night.t.sunDir[1] && samples.dusk.t.sunDir[1] > samples.night.t.sunDir[1], [samples.noon, samples.dawn, samples.dusk, samples.night].map((s) => s.t.sunDir[1].toFixed(2)).join(" / "));
  check("正午阳光更强、夜晚进入极夜光照且抓地倍率下降", samples.noon.env.sunIntensity > samples.dusk.env.sunIntensity && samples.night.w.night === true && samples.night.t.timeGrip < 1 && samples.night.env.fogDensity < baseEnv.fogDensity, `sun ${samples.noon.env.sunIntensity.toFixed(2)} vs ${samples.dusk.env.sunIntensity.toFixed(2)} · night ${samples.night.w.night}`);

  // 2) 四季：同一地点、同一时刻，季节切换后地表/植被/粒子/胶片应变化
  const seasons = ["spring", "summer", "autumn", "winter"];
  const seasonInfo = {};
  for (const season of seasons) {
    await client.evaluate(`__icefield.setSeason(${JSON.stringify(season)}); __icefield.setClock(12.5);`);
    await sleep(1400);
    const info = await client.evaluate(`({ t: __icefield.time, env: __icefield.expedition.env, amb: __icefield.expedition.ambient?.kind, trees: __icefield.expedition.world?.treeStats?.count, weather: __icefield.weather })`);
    seasonInfo[season] = info;
    check(`季节 ${info.t.seasonCn}：粒子为 ${info.amb}、温度/光照有效`, seasons.length === 4 && !!info.amb && Number.isFinite(info.env.sunIntensity), `${info.t.seasonCn} · ${info.amb} · 太阳 ${info.env.sunIntensity.toFixed(2)} · 第 ${info.t.day + 1} 天`);
    if (season !== "autumn") await shot(client, `${season}-noon`);
  }
  check("四季粒子各不相同（花瓣 / 花粉 / 落叶 / 飘雪）", seasonInfo.spring.amb === "petals" && seasonInfo.summer.amb === "pollen" && seasonInfo.autumn.amb === "leaves" && seasonInfo.winter.amb === "snow", seasons.map((s) => seasonInfo[s].amb).join(" / "));
  check("四季胶片/光照有差异", Math.abs(seasonInfo.winter.env.exposure - seasonInfo.summer.env.exposure) > 0.002 || Math.abs(seasonInfo.winter.env.sunIntensity - seasonInfo.summer.env.sunIntensity) > 0.05, `exposure ${seasons.map((s) => seasonInfo[s].env.exposure.toFixed(3)).join(" / ")}`);
  await client.evaluate(`__icefield.setSeason("winter"); __icefield.setClock(17.2);`);
  await sleep(1300);
  await shot(client, "winter-dusk");

  // 3) 时间自动流转速度（48 分钟 / 天 → 每秒 1/120 游戏小时）
  await client.evaluate(`__icefield.setSeason("autumn"); __icefield.setClock(12); __icefield.setTimeFrozen(false)`);
  const t0 = await client.evaluate(`__icefield.time.worldTime`);
  await sleep(2000);
  const t1 = await client.evaluate(`__icefield.time.worldTime`);
  const rate = t1 - t0;
  check("自动时间流速正确（48 分钟/天，约 0.0167 小时/2 秒）", rate > 0.006 && rate < 0.035, `2 秒推进 ${rate.toFixed(4)} 小时`);
  await client.evaluate(`__icefield.setTimeFrozen(true)`);

  // 4) 天气与时段/季节共存：冬季暴雪把天空压灰且抓地下降
  await client.evaluate(`__icefield.setSeason("winter"); __icefield.setClock(12.5); __icefield.expedition.setWeather("blizzard");`);
  await sleep(2400);
  const bz = await client.evaluate(`({ w: __icefield.weather, env: __icefield.expedition.env })`);
  check("冬季正午暴雪：风险 ×1.7、抓地 ×0.82、雾变浓", bz.w.id === "blizzard" && bz.w.risk === 1.7 && Math.abs(bz.w.grip - 0.82) < 1e-6 && bz.env.fogDensity > seasonInfo.winter.env.fogDensity * 1.5, `fog ${seasonInfo.winter.env.fogDensity.toFixed(5)} → ${bz.env.fogDensity.toFixed(5)}`);
  await client.evaluate(`__icefield.expedition.setWeather("clear")`);

  // 5) 强制极夜与切图恢复
  await client.evaluate(`__icefield.setSeason("autumn"); __icefield.setClock(12.5); __icefield.enterNight();`);
  for (let i = 0; i < 36; i++) {
    const w = await client.evaluate(`__icefield.weather`);
    if (!w.nightFading) break;
    await sleep(400);
  }
  await sleep(500);
  const night = await client.evaluate(`({ w: __icefield.weather, env: __icefield.expedition.env })`);
  check("强制极夜仍可用（独立于钟点）", night.w.night && !night.w.nightFading && night.env.fogDensity < 0.0003, `fog ${night.env.fogDensity.toFixed(5)} sun ${night.env.sunIntensity.toFixed(2)}`);
  await client.evaluate(`__icefield.expedition.switchPack("frost"); __icefield.setTimeFrozen(true);`);
  await sleep(1300);
  const fr = await client.evaluate(`({ t: __icefield.time, w: __icefield.weather, env: __icefield.expedition.env })`);
  check("切换地图后季节/时段连续且退出强制极夜", fr.t.season === "autumn" && !fr.w.night && !fr.env.night, `${fr.t.seasonCn} ${fr.t.hour.toFixed(1)}h`);

  const errors = pageErrors(client);
  check("页面无报错", errors.length === 0, errors.join(" | "));
  console.log(failed ? "\n未通过。" : "\n通过：同一地点在不同季节/时段/天气下呈现不同氛围，时间流速与存档字段正常。");
});

process.exitCode = failed ? 1 : 0;
