// 全图连通性巡检：
//   - 默认（Expedition 模式）：把每张地图包都加载一遍，检查路网是否连通、桥与坡度是否达标，
//     并用游戏里真实的碰撞体确认每个点位/信标的打卡范围里确实有一块车能停进去的空地。
//   - --legacy：走旧版 `?skipintro&explore` 链路，用旧地图的 A* 连通性巡检（保留做基线对照）。
//
// 用法：
//   npm run check:map                         自己起一个本地服务和一个独立的浏览器配置，不碰你的存档
//   npm run check:map -- --url http://127.0.0.1:8787/   用已经在跑的服务
//   npm run check:map -- --headed             把浏览器窗口显示出来（出错时看看卡在哪）
//
// 需要电脑上有 Chrome 或 Edge（Windows 10 自带 Edge）。不依赖任何第三方包。

import { withGame, pageErrors, readArgs } from "./lib/game-browser.mjs";

const { headed, baseUrl } = readArgs();
const legacy = process.argv.includes("--legacy");

function pad(text, width, right = false) {
  const chars = [...String(text)];
  // 中文按两个字符宽算
  const shown = chars.reduce((sum, ch) => sum + (ch.charCodeAt(0) > 0xff ? 2 : 1), 0);
  const gap = " ".repeat(Math.max(1, width - shown));
  return right ? gap + chars.join("") : chars.join("") + gap;
}

let failed = false;

if (legacy) {
  await withGame({ query: "skipintro&explore", headed, baseUrl }, async (client, facts) => {
    const TIRES = [
      ["at", "普通胎"],
      ["studded", "钉胎"],
    ];
    const result = await client.evaluate(`(() => {
      const api = window.__icefield;
      const out = { colliders: api.map.colliders().length, sites: api.map.sites.length, reports: {} };
      for (const [tires] of ${JSON.stringify(TIRES)}) {
        const started = performance.now();
        const report = api.map.validate(tires);
        out.reports[tires] = { ms: Math.round(performance.now() - started), report };
      }
      return out;
    })()`);
    console.log("\n全图连通性巡检（旧版链路）");
    console.log(`  浏览器：${facts.browserPath}${headed ? "（显示窗口）" : "（无界面）"}`);
    console.log(`  碰撞体：${result.colliders} 个 · 点位和信标：${result.sites} 处`);
    for (const [tires, name] of TIRES) {
      const { ms, report } = result.reports[tires];
      console.log(`\n【${name}】${report.routes.length} 条路线（算完用了 ${ms} 毫秒）`);
      if (!report.ok) {
        failed = true;
        for (const problem of report.problems) console.log(`    - ${problem}`);
      }
    }
    const errors = pageErrors(client);
    if (errors.length) {
      failed = true;
      console.log("\n页面报错：");
      for (const text of errors) console.log(`  - ${text}`);
    }
    console.log(failed ? "\n未通过。" : "\n通过。");
  });
} else {
  await withGame({ query: "", headed, baseUrl }, async (client, facts) => {
    const result = await client.evaluate(`(async () => {
      const api = window.__icefield;
      const exp = api.expedition;
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const segPoint = (px, pz, ax, az, bx, bz) => {
        const dx = bx - ax, dz = bz - az;
        const len2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
        const x = ax + dx * t, z = az + dz * t;
        return { x, z, d: Math.hypot(px - x, pz - z) };
      };
      const out = [];
      for (const brief of exp.packs()) {
        const ok = await exp.switchPack(brief.id);
        await sleep(350);
        const pack = exp.pack;
        const field = exp.field;
        const colliders = (exp.world && exp.world.colliders) || [];
        const val = exp.validate();
        const obstacles = colliders.filter((c) => c && Number.isFinite(c.x) && Number.isFinite(c.z));
        // 路网由 pack.roads 的直线段组成（端点坐标 a/b）
        const roadDist = (x, z) => {
          let best = Infinity;
          for (const r of pack.roads) {
            const p = segPoint(x, z, r.a[0], r.a[1], r.b[0], r.b[1]);
            if (p.d < best) best = p.d;
          }
          return best;
        };
        const clearance = (x, z, y) => {
          let best = Infinity;
          for (let i = 0; i < obstacles.length; i++) {
            const e = obstacles[i];
            if (Number.isFinite(e.y) && Math.abs(e.y - y) > (e.h || 4)) continue;
            const d = Math.hypot(x - e.x, z - e.z) - (e.r || 1) - 1.55;
            if (d < best) best = d;
          }
          return best;
        };
        const points = pack.sites.map((s) => Object.assign({ kind: 'site' }, s)).concat(pack.beacons.map((b) => Object.assign({ kind: 'beacon' }, b)));
        const stops = [];
        for (const p of points) {
          const radius = p.radius || 34;
          const need = (p.kind === 'site' ? radius * 0.86 : 17) - 0.8;
          let reach = null;
          // 在打卡范围内按 2 米网格找最靠路、且车停得下的点
          for (let dz = -need; dz <= need; dz += 2) {
            for (let dx = -need; dx <= need; dx += 2) {
              const rr = Math.hypot(dx, dz);
              if (rr > need) continue;
              const x = p.x + dx, z = p.z + dz;
              const w = field.waterAt(x, z);
              if (w && w.depth > 1.0) continue;
              const y = field.heightAt(x, z);
              const cl = clearance(x, z, y);
              if (cl < 0.35) continue;
              const rd = roadDist(x, z);
              if (!reach || rd < reach.road - 0.01) reach = { x, z, road: rd, clear: cl, fromCenter: rr };
            }
          }
          const centerRoad = roadDist(p.x, p.z);
          stops.push({
            id: p.id, cn: p.cn, kind: p.kind, x: Math.round(p.x), z: Math.round(p.z),
            centerRoad: Math.round(centerRoad),
            reach: reach ? { road: Math.round(reach.road), clear: Math.round(reach.clear * 10) / 10 } : null,
          });
        }
        out.push({
          id: brief.id, cn: brief.cn, ok,
          stats: val.stats, valid: val.ok, problems: val.problems,
          colliders: colliders.length,
          stops,
          world: { trees: exp.world?.treeStats?.count ?? 0, bridges: exp.world?.bridgeObjs?.size ?? 0, beacons: exp.world?.beaconObjs?.size ?? 0 },
        });
      }
      return out;
    })()`);

    console.log("\n全图连通性巡检 · Expedition 地图包");
    console.log(`  浏览器：${facts.browserPath}${headed ? "（显示窗口）" : "（无界面）"}`);
    console.log(`  画面：${facts.software ? "软件渲染" : `显卡渲染（${facts.renderer ?? "未知显卡"}）`}`);
    for (const pack of result) {
      console.log(`\n【${pack.id} · ${pack.cn}】`);
      console.log(
        `  点位 ${pack.stats.sites} · 信标 ${pack.stats.beacons} · 道路 ${pack.stats.roads} · 桥 ${pack.stats.bridges} · 最大纵坡 ${(pack.stats.maxGrade * 100).toFixed(1)}% · 碰撞体 ${pack.colliders} 个`
      );
      console.log(`  世界：树/植被 ${pack.world.trees} · 桥模型 ${pack.world.bridges} · 信标 ${pack.world.beacons}`);
      console.log(`  ${pad("位置", 16)}${pad("类型", 8)}${pad("离最近路", 10, true)}${pad("可停点离路", 12, true)}${pad("余量", 8, true)}  结果`);
      let packFailed = !pack.valid || false;
      for (const p of pack.stops) {
        const ok = !!p.reach;
        if (!ok) packFailed = true;
        console.log(
          `  ${pad(p.cn || p.id, 16)}${pad(p.kind === 'site' ? '点位' : '信标', 8)}${pad(`${p.centerRoad} m`, 10, true)}${pad(p.reach ? `${p.reach.road} m` : '—', 12, true)}${pad(p.reach ? `${p.reach.clear} m` : '—', 8, true)}  ${ok ? '可到达' : '打卡范围被挡住'}${
            ok && p.reach.road > 40 ? `（离路 ${p.reach.road} m 偏远）` : ''
          }`
        );
        if (ok && p.reach.road > 60) packFailed = true;
        if (!ok) packFailed = true;
      }
      for (const problem of pack.problems) {
        packFailed = true;
        console.log(`  ! ${problem}`);
      }
      if (packFailed) failed = true;
      console.log(packFailed ? '  → 未通过' : '  → 通过');
    }
    const errors = pageErrors(client);
    if (errors.length) {
      failed = true;
      console.log("\n页面报错：");
      for (const text of errors) console.log(`  - ${text}`);
    }
    console.log(failed ? "\n未通过。" : "\n通过：每张地图路网连通、坡度与桥梁达标，每处点位和信标的打卡范围里都有车能停进去的空地，页面没有报错。");
  });
}

process.exitCode = failed ? 1 : 0;
