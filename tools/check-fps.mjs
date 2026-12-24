// 帧率体检：在浏览器里量几处画面每秒能画多少帧。
//   - 默认（Expedition 模式）：白境冰原与金秋河谷两张地图各量几处代表位置，再加一处「开着地图」。
//   - --legacy：旧版基线对照（原版模式 vs 旧探索模式）。
//
// 用法：
//   npm run check:fps               无界面浏览器（数字反映显卡的余量，不受屏幕刷新率限制时会偏高）
//   npm run check:fps -- --headed   显示窗口，数字更接近平时玩的时候
//   npm run check:fps -- --url http://127.0.0.1:8787/   用已经在跑的服务
//   npm run check:fps -- --assert   设性能门槛：非软件渲染下平均帧率 ≥ 30 且 95 分位帧时长 ≤ 50 ms，不达标退出码 1
//
// 除了平均帧率，还看「95 分位帧时长」和「最慢的一帧」：平均 60 帧但偶尔卡一下 100 毫秒，玩起来照样顿。

import { withGame, pageErrors, readArgs, sleep } from "./lib/game-browser.mjs";

const { headed, baseUrl } = readArgs();
const ASSERT = process.argv.includes("--assert");
const LEGACY = process.argv.includes("--legacy");
const SECONDS = 5;

// 新版两张地图包的代表性机位：[名字, x, z, 朝向]
const PACKS = [
  {
    query: "pack=frost",
    label: "白境冰原 · Expedition",
    places: [
      ["出发点", -2.6, -0.6, 0.19],
      ["冰川栈桥中段", -120, 2525, 0],
      ["搁浅车队跟前", 466, 390, Math.atan2(54, -10)],
      ["镜湖跟前", -404, 208, Math.atan2(-66, 2)],
    ],
  },
  {
    query: "pack=autumn",
    label: "金秋河谷 · Expedition",
    places: [
      ["河谷出发点", 0, -560, 0],
      ["明镜湖畔", -300, -140, Math.PI],
      ["河谷铁桥中段", 0, 100, 0],
      ["瀑布湖观景位", 380, 520, 0],
      ["营火瞭望塔", 330, 330, 0.7],
    ],
  },
];
const LEGACY_MODES = [
  ["skipintro", "原版模式"],
  ["skipintro&explore", "旧探索模式"],
];
const LEGACY_PLACES = [
  ["出发点", -2.6, -0.6, 0.19],
  ["信标跟前", -40, 455, 0],
  ["搁浅车队跟前", 466, 390, Math.atan2(54, -10)],
  ["镜湖跟前", -404, 208, Math.atan2(-66, 2)],
];

// 在页面里：把车放到一处、镜头立刻到位、等画面稳下来，再记 SECONDS 秒里每一帧用了多久
const SAMPLE = `async ([x, z, heading, seconds]) => {
  const api = window.__icefield;
  api.teleport(x, z, heading);
  api.snapCamera();
  // 等分块地形全部生成完（传送后要现建周围的块），再多等一小会儿让相机和雪粒稳定
  for (let i = 0; i < 80; i++) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const stats = api.expedition && api.expedition.terrainStats;
    if (!stats || stats.queue === 0) break;
  }
  await new Promise((resolve) => setTimeout(resolve, 900));
  const exp = api.expedition || null;
  const info = exp ? { render: exp.renderInfo, terrain: exp.terrainStats, surface: api.pos ? api.pos.surface : null } : null;
  const gaps = await new Promise((resolve) => {
    const gaps = [];
    let last = performance.now();
    const end = last + seconds * 1000;
    const tick = (now) => {
      (gaps.push(now - last), (last = now));
      if (now < end) requestAnimationFrame(tick);
      else resolve(gaps.slice(1));
    };
    requestAnimationFrame(tick);
  });
  return { gaps, info };
}`;

function stats(gaps) {
  const sorted = [...gaps].sort((a, b) => a - b);
  const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  return { frames: gaps.length, fps: 1000 / mean, median: at(0.5), p95: at(0.95), worst: sorted[sorted.length - 1] };
}

function pad(text, width, right = false) {
  return right ? String(text).padStart(width) : String(text).padEnd(width);
}

const rows = [];
let problems = [];
const only = (() => {
  const at = process.argv.indexOf("--pack");
  return at >= 0 ? process.argv[at + 1] : null;
})();
const modes = LEGACY
  ? LEGACY_MODES.map(([query, label]) => ({
      query,
      label,
      places: LEGACY_PLACES,
      mapSample: query.includes("explore"),
      mapPlace: "出发点 · 开着地图",
    }))
  : PACKS.filter((p) => !only || p.query === `pack=${only}` || p.label.includes(only)).map((p) => ({
      ...p,
      mapSample: true,
      mapPlace: "出发点 · 开着地图",
    }));

for (const mode of modes) {
  await withGame({ query: mode.query, headed, baseUrl, width: 1920, height: 1080 }, async (client, facts) => {
    rows.push({ head: `${mode.label} · ${facts.viewport.join("×")} · ${facts.software ? "软件渲染" : facts.renderer ?? "显卡渲染"}` });
    for (const [name, x, z, heading] of mode.places) {
      const { gaps, info } = await client.evaluate(`(${SAMPLE})(${JSON.stringify([x, z, heading, SECONDS])})`);
      const row = { mode: mode.label, place: name, ...stats(gaps), info };
      rows.push(row);
      if (ASSERT && !facts.software && (row.fps < 30 || row.p95 > 50)) problems.push(`${mode.label} / ${name}：平均 ${row.fps.toFixed(1)} 帧，95 分位 ${row.p95.toFixed(1)} ms`);
      await sleep(300);
    }
    if (mode.mapSample) {
      // 开着地图：世界还在画，地图那层是隔着模糊背景显示的
      await client.evaluate(`(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "Tab", key: "Tab", bubbles: true, cancelable: true }));
        return true;
      })()`);
      await sleep(1200);
      const [name, x, z, heading] = mode.places[0];
      const { gaps, info } = await client.evaluate(`(${SAMPLE})(${JSON.stringify([x, z, heading, SECONDS])})`);
      const row = { mode: mode.label, place: mode.mapPlace, ...stats(gaps), info };
      rows.push(row);
      if (ASSERT && !facts.software && (row.fps < 30 || row.p95 > 50)) problems.push(`${mode.label} / ${mode.mapPlace}：平均 ${row.fps.toFixed(1)} 帧，95 分位 ${row.p95.toFixed(1)} ms`);
    }
    const errors = pageErrors(client);
    if (errors.length) {
      problems.push(`${mode.label} 页面报错：${errors.join("；")}`);
      for (const e of errors) console.log(`  [页面报错] ${e}`);
    }
  });
}

console.log("\n帧率体检");
console.log(`  浏览器：${headed ? "显示窗口" : "无界面"} · 每处量 ${SECONDS} 秒`);
for (const row of rows) {
  if (row.head) {
    console.log(`\n  ${row.head}`);
    console.log(`  ${pad("位置", 20)}${pad("帧率", 8, true)}${pad("中位帧", 9, true)}${pad("95分位", 9, true)}${pad("最慢", 9, true)}${row.info ? "  draw calls / triangles" : ""}`);
    continue;
  }
  const extra = row.info && row.info.render ? `  ${row.info.render.calls} / ${row.info.render.triangles}${row.info.surface ? ` · ${row.info.surface}` : ""}` : "";
  console.log(
    `  ${pad(row.place, 20)}${pad(row.fps.toFixed(1), 8, true)}${pad(`${row.median.toFixed(1)} ms`, 9, true)}${pad(`${row.p95.toFixed(1)} ms`, 9, true)}${pad(`${row.worst.toFixed(0)} ms`, 9, true)}${extra}`
  );
}
if (ASSERT) {
  if (problems.length) {
    console.log("\n性能门槛未通过：");
    for (const p of problems) console.log(`  - ${p}`);
  } else console.log("\n性能门槛通过（软件渲染机器会自动跳过数值门槛）。");
}
console.log("");
process.exitCode = ASSERT && problems.length ? 1 : 0;
