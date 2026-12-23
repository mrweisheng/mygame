// 帧率体检：在浏览器里量几处画面每秒能画多少帧，原版模式和探索模式各量一遍，看新加的东西吃掉了多少。
//
// 用法：
//   npm run check:fps               无界面浏览器（数字反映显卡的余量，不受屏幕刷新率限制时会偏高）
//   npm run check:fps -- --headed   显示窗口，数字更接近平时玩的时候
//   npm run check:fps -- --url http://127.0.0.1:8787/   用已经在跑的服务
//
// 量的四处：出发点（追尾镜头，朝北）、信标跟前、搁浅车队跟前、镜湖跟前。探索模式再加一处「开着地图」。
// 除了平均帧率，还看「95 分位帧时长」和「最慢的一帧」：平均 60 帧但偶尔卡一下 100 毫秒，玩起来照样顿。

import { withGame, readArgs, sleep } from "./lib/game-browser.mjs";

const { headed, baseUrl } = readArgs();
const SECONDS = 5;
const MODES = [
  ["skipintro", "原版模式"],
  ["skipintro&explore", "探索模式"],
];
const PLACES = [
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
  await new Promise((resolve) => setTimeout(resolve, 2500));
  return new Promise((resolve) => {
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
}`;

function stats(gaps) {
  const sorted = [...gaps].sort((a, b) => a - b);
  const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  return {
    frames: gaps.length,
    fps: 1000 / mean,
    median: at(0.5),
    p95: at(0.95),
    worst: sorted[sorted.length - 1],
  };
}

function pad(text, width, right = false) {
  return right ? String(text).padStart(width) : String(text).padEnd(width);
}

const rows = [];
for (const [query, label] of MODES) {
  await withGame({ query, headed, baseUrl, width: 1920, height: 1080 }, async (client, facts) => {
    rows.push({ head: `${label} · ${facts.viewport.join("×")} · ${facts.software ? "软件渲染" : facts.renderer ?? "显卡渲染"}` });
    for (const [name, x, z, heading] of PLACES) {
      const gaps = await client.evaluate(`(${SAMPLE})(${JSON.stringify([x, z, heading, SECONDS])})`);
      rows.push({ mode: label, place: name, ...stats(gaps) });
      await sleep(300);
    }
    if (query.includes("explore")) {
      // 开着地图：世界还在画，地图那层是隔着模糊背景显示的
      await client.evaluate(`(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "Tab", key: "Tab", bubbles: true, cancelable: true }));
        return true;
      })()`);
      await sleep(1200);
      await client.evaluate(`window.__icefield.teleport(-2.6, -0.6, 0.19)`);
      const gaps = await client.evaluate(`(${SAMPLE})(${JSON.stringify([-2.6, -0.6, 0.19, SECONDS])})`);
      rows.push({ mode: label, place: "出发点 · 开着地图", ...stats(gaps) });
    }
  });
}

console.log("\n帧率体检");
console.log(`  浏览器：${headed ? "显示窗口" : "无界面"} · 每处量 ${SECONDS} 秒`);
for (const row of rows) {
  if (row.head) {
    console.log(`\n  ${row.head}`);
    console.log(`  ${pad("位置", 18)}${pad("帧率", 8, true)}${pad("中位帧", 9, true)}${pad("95分位", 9, true)}${pad("最慢", 9, true)}`);
    continue;
  }
  console.log(
    `  ${pad(row.place, 18)}${pad(row.fps.toFixed(1), 8, true)}${pad(`${row.median.toFixed(1)} ms`, 9, true)}${pad(`${row.p95.toFixed(1)} ms`, 9, true)}${pad(`${row.worst.toFixed(0)} ms`, 9, true)}`
  );
}
console.log("");
