// 全图连通性巡检：开一个浏览器，把游戏按探索模式加载起来，用游戏里真实的碰撞体把所有路线算一遍。
//
// 和 tools/test-map.js 的区别：Node 测试里没有地标景物的碰撞体（那些只有游戏里才有），这里连景物一起算。
//
// 用法：
//   npm run check:map                         自己起一个本地服务和一个独立的浏览器配置，不碰你的存档
//   npm run check:map -- --url http://127.0.0.1:8787/   用已经在跑的服务
//   npm run check:map -- --headed             把浏览器窗口显示出来（出错时看看卡在哪）
//
// 需要电脑上有 Chrome 或 Edge（Windows 10 自带 Edge）。不依赖任何第三方包。
// 巡检做三件事：加载过程中页面有没有报错；从出发点和信标到每个点位有没有路；路线的终点有没有落进打卡范围。

import { withGame, pageErrors, readArgs } from "./lib/game-browser.mjs";

const { headed, baseUrl } = readArgs();
const TIRES = [
  ["at", "普通胎"],
  ["studded", "钉胎"],
];

function pad(text, width, right = false) {
  const chars = [...String(text)];
  // 中文按两个字符宽算
  const shown = chars.reduce((sum, ch) => sum + (ch.charCodeAt(0) > 0xff ? 2 : 1), 0);
  const gap = " ".repeat(Math.max(1, width - shown));
  return right ? gap + chars.join("") : chars.join("") + gap;
}

function formatReport(label, report) {
  const lines = [`\n${label}`];
  lines.push(`${pad("从 → 到", 26)}${pad("长度", 8, true)}${pad("直线", 8, true)}${pad("绕路", 7, true)}${pad("冰面", 7, true)}  拐弯`);
  for (const route of report.routes) {
    const name = `${route.from} → ${route.to}`;
    lines.push(
      route.ok === false
        ? `${pad(name, 26)}  没有路`
        : `${pad(name, 26)}${pad(`${route.length} m`, 8, true)}${pad(`${route.straight} m`, 8, true)}${pad(route.detour.toFixed(2), 7, true)}${pad(`${route.ice} m`, 7, true)}  ${route.turns}`
    );
  }
  return lines;
}

let failed = !1;
await withGame({ query: "skipintro&explore", headed, baseUrl }, async (client, facts) => {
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

  console.log("\n全图连通性巡检");
  console.log(`  浏览器：${facts.browserPath}${headed ? "（显示窗口）" : "（无界面）"}`);
  console.log(`  画面：${facts.software ? "软件渲染（不影响路线计算）" : `显卡渲染（${facts.renderer ?? "未知显卡"}）`}`);
  console.log(`  碰撞体：${result.colliders} 个（含地标景物的）· 点位和信标：${result.sites} 处`);
  for (const [tires, name] of TIRES) {
    const { ms, report } = result.reports[tires];
    console.log(formatReport(`【${name}】从出发点和信标到每个点位（算完用了 ${ms} 毫秒）`, report).join("\n"));
    if (!report.ok) {
      failed = !0;
      console.log("  问题：");
      for (const problem of report.problems) console.log(`    - ${problem}`);
    }
  }
  const errors = pageErrors(client);
  if (errors.length) {
    failed = !0;
    console.log("\n页面报错：");
    for (const text of errors) console.log(`  - ${text}`);
  }
  console.log(failed ? "\n未通过。" : "\n通过：每处都到得了，路线终点都在打卡范围里，页面没有报错。");
});

process.exitCode = failed ? 1 : 0;
