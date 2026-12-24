// 风景成片巡检：把每张地图包的观景位、地标和可驾驶大桥逐一处传送过去截图，
// 确认画面不是白屏/黑屏，观景模式（按 V）能在浏览器里正常触发并恢复。
//
// 用法：
//   npm run check:scenic                 截图写到 tools/_scenic/，控制台打印每个机位的画面统计
//   npm run check:scenic -- --headed     显示窗口
//   npm run check:scenic -- --pack autumn 只检查金秋河谷
//   npm run check:scenic -- --out some/dir
//
// 需要电脑上有 Chrome 或 Edge。不依赖任何第三方包。

import fs from "node:fs";
import path from "node:path";
import { withGame, pageErrors, readArgs, sleep } from "./lib/game-browser.mjs";

const { headed, baseUrl } = readArgs();
const arg = (name) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : null;
};
const onlyPack = arg("--pack");
const outDir = path.resolve(arg("--out") ?? path.join(process.cwd(), "tools", "_scenic"));
fs.mkdirSync(outDir, { recursive: true });

const SHOTS = {
  frost: {
    sites: ["glacier-lake", "snow-col", "ice-tongue", "whale-bones", "ochre-mesa", "camp"],
    bridge: true,
  },
  autumn: {
    sites: ["mirror-lake", "waterfall-lake", "campfire-lookout", "old-mill", "birch-grove", "aspen-ridge"],
    bridge: true,
  },
};

const PACK_IDS = onlyPack ? [onlyPack] : ["frost", "autumn"];
let failed = false;

async function waitTerrain(client) {
  for (let i = 0; i < 80; i++) {
    const q = await client.evaluate(`(() => { const s = window.__icefield.expedition.terrainStats; return s ? s.queue : 0; })()`);
    if (!q) break;
    await sleep(200);
  }
  await sleep(900);
}

await withGame({ query: "pack=frost", headed, baseUrl, width: 1440, height: 810 }, async (client, facts) => {
  console.log("\n风景成片巡检");
  console.log(`  浏览器：${facts.browserPath}${headed ? "（显示窗口）" : "（无界面）"} · 分辨率 1440×810`);
  console.log(`  截图目录：${outDir}`);
  let current = "frost";
  await client.evaluate(`window.__icefield.expedition.switchPack(${JSON.stringify(current)})`);
  await sleep(600);
  for (const packId of PACK_IDS) {
    if (packId !== current) {
      await client.evaluate(`window.__icefield.expedition.switchPack(${JSON.stringify(packId)})`);
      await sleep(900);
      current = packId;
    }
    const plan = SHOTS[packId];
    const packInfo = await client.evaluate(`(() => {
      const e = window.__icefield.expedition;
      const p = e.pack;
      return { id: p.id, cn: p.cn, sites: p.sites.map((s) => ({ id: s.id, cn: s.cn, x: s.x, z: s.z, type: s.type, radius: s.radius, vista: s.vista || null })), bridges: e.field.bridges.map((b) => ({ id: b.id, name: b.name, ax: b.ax, az: b.az, bx: b.bx, bz: b.bz, ux: b.ux, uz: b.uz })) };
    })()`);
    console.log(`\n【${packInfo.id} · ${packInfo.cn}】`);
    const shots = [];
    for (const siteId of plan.sites) {
      const site = packInfo.sites.find((s) => s.id === siteId);
      if (!site) {
        failed = true;
        console.log(`  ! 点位不存在：${siteId}`);
        continue;
      }
      // 车停在点位后方 10 米，朝观景方向（有观景目标朝目标，没有则朝北）
      const heading = site.vista && site.vista.lookAt ? Math.atan2(site.vista.lookAt[0] - site.x, site.vista.lookAt[2] - site.z) : 0;
      const px = site.x - Math.sin(heading) * 10;
      const pz = site.z - Math.cos(heading) * 10;
      await client.evaluate(`(() => { const a = window.__icefield; a.teleport(${px}, ${pz}, ${heading}); a.snapCamera(); })()`);
      await waitTerrain(client);
      const shot = await client.send("Page.captureScreenshot", { format: "png" });
      const file = path.join(outDir, `${packId}-${siteId}.png`);
      fs.writeFileSync(file, Buffer.from(shot.data, "base64"));
      const info = await client.evaluate(`JSON.stringify({ render: window.__icefield.expedition.renderInfo, pos: window.__icefield.pos, env: window.__icefield.expedition.env })`);
      const parsed = JSON.parse(info);
      const ok = shot.data.length > 25000;
      if (!ok) failed = true;
      shots.push({ site, ok, size: Math.round((shot.data.length * 3) / 4) });
      console.log(
        `  ${ok ? "✓" : "✗"} ${(site.cn + " ").padEnd(10, "　")} ${String(Math.round((shot.data.length * 3) / 4 / 1024)).padStart(4, " ")} KB · ${parsed.render.calls} calls / ${parsed.render.triangles} tris · 地表 ${parsed.pos?.surface ?? "—"} · 高度 ${Number(parsed.pos?.y ?? 0).toFixed(1)} m`
      );
    }
    for (const br of packInfo.bridges) {
      if (!plan.bridge) continue;
      const mx = (br.ax + br.bx) / 2, mz = (br.az + br.bz) / 2;
      const heading = Math.atan2(br.ux, br.uz);
      await client.evaluate(`(() => { const a = window.__icefield; a.teleport(${mx}, ${mz}, ${heading}); a.snapCamera(); })()`);
      await waitTerrain(client);
      const shot = await client.send("Page.captureScreenshot", { format: "png" });
      const file = path.join(outDir, `${packId}-bridge-${br.id}.png`);
      fs.writeFileSync(file, Buffer.from(shot.data, "base64"));
      const info = await client.evaluate(`JSON.stringify({ render: window.__icefield.expedition.renderInfo, pos: window.__icefield.pos })`);
      const parsed = JSON.parse(info);
      const ok = shot.data.length > 25000;
      if (!ok) failed = true;
      console.log(
        `  ${ok ? "✓" : "✗"} ${(br.name + " ").padEnd(10, "　")} ${String(Math.round((shot.data.length * 3) / 4 / 1024)).padStart(4, " ")} KB · ${parsed.render.calls} calls / ${parsed.render.triangles} tris · 桥面高 ${Number(parsed.pos?.y ?? 0).toFixed(1)} m`
      );
    }
    // 观景模式：在第一个观景点按 V，确认环境光色切换；再按一次恢复
    const vista = packInfo.sites.find((s) => s.vista);
    if (vista) {
      const before = await client.evaluate(`window.__icefield.expedition.env`);
      await client.evaluate(`(() => { const a = window.__icefield; a.teleport(${vista.x - 4}, ${vista.z - 4}, 0); a.snapCamera(); })()`);
      await sleep(400);
      await client.evaluate(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", key: "v", bubbles: true }))`);
      await sleep(1200);
      const during = await client.evaluate(`window.__icefield.expedition.env`);
      await client.evaluate(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", key: "v", bubbles: true }))`);
      await sleep(1600);
      const after = await client.evaluate(`window.__icefield.expedition.env`);
      const ok = !!during.vista && during.activeVista === vista.id && !after.vista;
      if (!ok) failed = true;
      console.log(`  ${ok ? "✓" : "✗"} 观景模式 V（${vista.cn}）：进入 ${during.vista ? "是" : "否"}（${during.activeVista ?? "—"}，雾 ${before.fogDensity.toFixed(4)} → ${during.fogDensity.toFixed(4)}）· 恢复 ${after.vista ? "否" : "是"}`);
    }
  }
  const errors = pageErrors(client);
  if (errors.length) {
    failed = true;
    console.log("\n页面报错：");
    for (const text of errors) console.log(`  - ${text}`);
  }
  console.log(failed ? "\n未通过。" : "\n通过：各地标与大桥都拍出了有效画面，观景模式切换与恢复正常，页面没有报错。");
});

process.exitCode = failed ? 1 : 0;
