// 视觉回归 + 渲染预算巡检（两张开图、固定机位、画布 PNG）：
//   npm run check:visual                  与 baseline/expedition/ 基线比对，并检查渲染预算
//   npm run check:visual -- --update      把当前画面写为基线（需先人工过目）
//   npm run check:visual -- --pack autumn 只检查一张图
//   npm run check:visual -- --out dir     额外导出本次截图到指定目录
//
// 判定口径沿用 baseline/README.md：画面平均通道差 + 差值 > 24 的像素占比。
// 游戏画面会动（飘雪、旗帜、水面），所以阈值是宽松的：均值 ≤ 7 且高差像素 ≤ 6% 视为通过。
// 不依赖任何第三方包：PNG 解码用 node:zlib，比对在 Node 内完成。

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { withGame, pageErrors, readArgs, sleep } from "./lib/game-browser.mjs";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const { headed, baseUrl } = readArgs();
const arg = (name) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : null;
};
const UPDATE = process.argv.includes("--update");
const onlyPack = arg("--pack");
const extraOut = arg("--out");
const BASE_DIR = path.join(ROOT, "baseline", "expedition");
const MAX_MEAN_DIFF = 7;
const MAX_HIGH_RATIO = 0.06;
const HIGH_DELTA = 24;

const POSES = {
  frost: [
    { name: "01-spawn", tp: [-2.6, -0.6, 0.19] },
    { name: "02-ridge", tp: [-52, 185, 0.52] },
    { name: "03-lake", tp: [-470, 210, -0.4] },
    { name: "04-bridge", bridge: true },
    { name: "05-glacier-lake", tp: [-360, 3050, 0] },
    { name: "06-mesa", tp: [-2650, -120, 0] },
    { name: "07-geothermal-hotspring", tp: [-2480, 2670, -0.72] },
    { name: "08-geothermal-mine", tp: [-2260, 3060, -0.91] },
    { name: "09-fjord-lighthouse", tp: [1940, 2540, 0.7] },
    { name: "10-fjord-icefloe", tp: [2140, 3140, 0.785] },
    { name: "11-lake-basin", tp: [2050, -40, Math.PI] },
    { name: "12-lake-tower", tp: [2710, 190, 0.785] },
  ],
  autumn: [
    { name: "01-spawn", tp: [0, -560, 0] },
    { name: "02-mirror-lake", tp: [-330, -160, Math.PI] },
    { name: "03-bridge", bridge: true },
    { name: "04-waterfall-lake", tp: [380, 555, 0] },
    { name: "05-birch-grove", tp: [250, -200, 0.6] },
    { name: "06-lookout", tp: [360, 360, 0.7] },
    { name: "07-birch-camp", tp: [-520, -1440, 2.42] },
    { name: "08-falls-lake", tp: [900, 1060, 0] },
  ],
};

// ---------- 极简 PNG 解码（8-bit RGB/RGBA，非隔行；浏览器 canvas 导出均为此格式） ----------
function decodePng(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) if (buf[i] !== sig[i]) throw new Error("不是 PNG 文件");
  let off = 8;
  let width = 0, height = 0, colorType = 0, bitDepth = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (data[12] !== 0) throw new Error("不支持隔行 PNG");
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) throw new Error(`不支持的 PNG 格式（colorType=${colorType}, bitDepth=${bitDepth}）`);
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * bpp);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    const row = raw.subarray(pos, pos + stride);
    pos += stride;
    const prev = y > 0 ? out.subarray((y - 1) * width * bpp, y * width * bpp) : null;
    const cur = out.subarray(y * width * bpp, (y + 1) * width * bpp);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev ? prev[i] : 0;
      const c = prev && i >= bpp ? prev[i - bpp] : 0;
      let v = row[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[i] = v & 255;
    }
  }
  return { width, height, bpp, data: out };
}

function comparePng(bufA, bufB) {
  const A = decodePng(bufA), B = decodePng(bufB);
  if (A.width !== B.width || A.height !== B.height) {
    return { mismatch: true, detail: `尺寸不同：${A.width}×${A.height} vs ${B.width}×${B.height}` };
  }
  const n = A.width * A.height;
  let sum = 0, high = 0;
  const step = A.bpp;
  for (let i = 0, p = 0; i < n; i++, p += step) {
    const dr = Math.abs(A.data[p] - B.data[p]);
    const dg = Math.abs(A.data[p + 1] - B.data[p + 1]);
    const db = Math.abs(A.data[p + 2] - B.data[p + 2]);
    sum += dr + dg + db;
    if (dr > HIGH_DELTA || dg > HIGH_DELTA || db > HIGH_DELTA) high++;
  }
  return { mean: sum / (n * 3), highRatio: high / n, width: A.width, height: A.height };
}

async function waitTerrain(client) {
  // 传送后地形要等下一帧主循环才会把新块排进队列：先等几帧，再要求队列连续 4 次为空
  await sleep(220);
  let clean = 0;
  for (let i = 0; i < 140; i++) {
    const q = await client.evaluate(`(() => { const s = window.__icefield.expedition?.terrainStats; return s ? s.queue : 0; })()`);
    if (!q) {
      if (++clean >= 4) break;
    } else clean = 0;
    await sleep(150);
  }
  await sleep(700);
  await client.evaluate(`new Promise((r) => { let n = 0; const tick = () => (++n >= 16 ? r() : requestAnimationFrame(tick)); requestAnimationFrame(tick); })`);
}

async function capturePose(client, packId, pose) {
  if (packId === "autumn") {
    await client.evaluate(`window.__icefield.expedition.switchPack("autumn")`);
    await sleep(900);
  }
  const setup = await client.evaluate(`(() => {
    const api = window.__icefield;
    const exp = api.expedition;
    api.setWeather?.("clear");
    api.setSeason?.("autumn");
    api.setClock?.(17.2);
    api.setTimeFrozen?.(true);
    exp.setDynamicResolution?.(false);
    exp.setQuality?.("high");
    let x = ${pose.tp ? pose.tp[0] : 0}, z = ${pose.tp ? pose.tp[1] : 0}, h = ${pose.tp ? pose.tp[2] : 0};
    ${pose.bridge ? `const b = exp.field.bridges[0]; x = (b.ax + b.bx) / 2; z = (b.az + b.bz) / 2; h = Math.atan2(b.ux, b.uz);` : ""}
    api.teleport(x, z, h);
    api.setHold?.(true);
    api.snapCamera();
    return { x, z, h };
  })()`);
  await waitTerrain(client);
  const info = await client.evaluate(`(() => {
    const api = window.__icefield;
    const exp = api.expedition;
    exp.forceRender?.();
    return { image: document.getElementById("webgl").toDataURL("image/png"), render: exp.renderInfo, pos: api.pos };
  })()`);
  return { ...info, setup };
}

function budgetCheck(render, budgets) {
  const issues = [];
  if (render.calls > budgets.calls) issues.push(`draw calls ${render.calls} > ${budgets.calls}`);
  if (render.triangles > budgets.triangles) issues.push(`triangles ${render.triangles} > ${budgets.triangles}`);
  if (render.geometries > budgets.geometries) issues.push(`geometries ${render.geometries} > ${budgets.geometries}`);
  if (render.textures > budgets.textures) issues.push(`textures ${render.textures} > ${budgets.textures}`);
  return issues;
}

const packList = onlyPack ? [onlyPack] : ["frost", "autumn"];
let failed = false;
let compared = 0;
const totals = {};

await withGame({ query: "pack=frost", headed, baseUrl, width: 1280, height: 720 }, async (client, facts) => {
  console.log("\n视觉回归 + 渲染预算巡检");
  console.log(`  浏览器：${facts.browserPath}${headed ? "（显示窗口）" : "（无界面）"}${facts.software ? " · 软件渲染" : ""} · ${facts.viewport.join("×")} · 画布 ${facts.canvas.join("×")}`);
  console.log(`  模式：${UPDATE ? "更新基线" : "与基线比对"} · 基线目录：${path.relative(process.cwd(), BASE_DIR)}`);
  const budgets = await client.evaluate(`window.__icefield.expedition?.artBudgets || null`);
  const budget = budgets || { calls: 600, triangles: 1200000, geometries: 560, textures: 56 };

  for (const packId of packList) {
    const poses = POSES[packId];
    if (!poses) {
      failed = true;
      console.log(`  ! 未定义机位：${packId}`);
      continue;
    }
    await client.evaluate(`window.__icefield.expedition.switchPack(${JSON.stringify(packId)})`);
    await sleep(1000);
    const dir = path.join(BASE_DIR, packId);
    if (UPDATE) fs.mkdirSync(dir, { recursive: true });
    if (extraOut) fs.mkdirSync(path.join(extraOut, packId), { recursive: true });
    console.log(`\n【${packId}】`);
    totals[packId] = { shots: 0, fail: 0 };
    for (const pose of poses) {
      const shot = await capturePose(client, packId, pose);
      const buf = Buffer.from(shot.image.slice(shot.image.indexOf(",") + 1), "base64");
      if (extraOut) fs.writeFileSync(path.join(extraOut, packId, pose.name + ".png"), buf);
      const file = path.join(dir, pose.name + ".png");
      const bIssues = budgetCheck(shot.render, budget);
      let line = `  ${pose.name.padEnd(18, " ")} ${String(Math.round(buf.length / 1024)).padStart(4)} KB · ${shot.render.calls} calls / ${shot.render.triangles} tris / ${shot.render.textures} tex · ${shot.render.geometries} geo`;
      if (bIssues.length) {
        failed = true;
        totals[packId].fail++;
        line += `\n      ✗ 预算超支：${bIssues.join("，")}`;
      }
      if (UPDATE) {
        fs.writeFileSync(file, buf);
        console.log(`${line}\n      ↳ 已写入基线 ${path.relative(process.cwd(), file)}`);
        totals[packId].shots++;
        continue;
      }
      if (!fs.existsSync(file)) {
        failed = true;
        totals[packId].fail++;
        console.log(`${line}\n      ✗ 基线缺失，先运行：npm run check:visual -- --update`);
        continue;
      }
      const diff = comparePng(fs.readFileSync(file), buf);
      if (diff.mismatch) {
        failed = true;
        totals[packId].fail++;
        console.log(`${line}\n      ✗ ${diff.detail}`);
        continue;
      }
      const ratio = diff.highRatio * 100;
      const pass = diff.mean <= MAX_MEAN_DIFF && diff.highRatio <= MAX_HIGH_RATIO;
      if (!pass) {
        failed = true;
        totals[packId].fail++;
      }
      compared++;
      totals[packId].shots++;
      console.log(`${line}\n      ${pass ? "✓" : "✗"} 平均差 ${diff.mean.toFixed(2)}（≤${MAX_MEAN_DIFF}） · 高差像素 ${ratio.toFixed(2)}%（≤${MAX_HIGH_RATIO * 100}%）`);
    }
  }
  const errors = pageErrors(client);
  if (errors.length) {
    failed = true;
    console.log("\n页面报错：");
    for (const text of errors) console.log(`  - ${text}`);
  }
  if (UPDATE) console.log(`\n已更新 ${packList.length} 张地图的基线。`);
  else console.log(`\n${failed ? "未通过" : "通过"}：比对 ${compared} 个机位${failed ? "，请检查上面标 ✗ 的项" : "，均在阈值与预算内"}。`);
});

process.exitCode = failed ? 1 : 0;
