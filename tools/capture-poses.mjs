// 按 baseline/original/poses.json 里的机位拍一圈截图（直接从 WebGL 画布导出 JPEG，不含 HUD）。
//
// 这个文件由 ZCode 的浏览器控制工具加载使用，不是独立的 node 脚本：
//   const { capturePoses, captureHud, waitForGame } = await import("file:///D:/MyCode/mygame/tools/capture-poses.mjs");
//   await capturePoses({ tab, outDir, names });   // tab 是已经打开游戏页面（带 ?skipintro）的标签页
//
// 机位约定：
//   tp        [x, z, 朝向]   先把车传送过去；朝向 0 时车头朝 +Z，π 时朝 -Z
//   cam       追尾 / 低机位 / 航拍 三个预设之一，用游戏自己的切换视角功能切过去
//   free      { off, look, fov }  自由机位。off、look 都是「相对车」的坐标：[右, 上, 前]，
//             会按车的朝向旋转后加到车的位置上（高度以地面为 0）
//   night     极夜。极夜是单向的，所以带 night 的机位要放在最后；从第一个带 night 的机位开始，之后都在极夜里拍
//   飘雪、极光这类随时间变的效果每次都会不一样，比对时看整体。

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const FRAMES_TO_SETTLE = 10; // 摆好机位后等这么多帧再拍

export async function waitForGame(tab, maxTries = 30) {
  for (let i = 0; i < maxTries; i++) {
    const ready = await tab.playwright.evaluate(() => {
      const api = window.__icefield;
      return !!(api && api.pos && document.getElementById("webgl"));
    });
    if (ready) break;
    if (i === maxTries - 1) throw new Error("游戏一直没加载完（window.__icefield 没出现）");
    await tab.playwright.waitForTimeout(1500);
  }
  // 标签页的视口是在页面加载过程中才变成指定大小的，游戏可能还按旧尺寸在画。
  // 手动触发一次 resize，保证每次拍摄的画布尺寸都一样。返回画布尺寸。
  return tab.playwright.evaluate(
    () =>
      new Promise((resolve) => {
        window.dispatchEvent(new Event("resize"));
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const c = document.getElementById("webgl");
            resolve({ viewport: [innerWidth, innerHeight], dpr: devicePixelRatio, canvas: [c.width, c.height] });
          }),
        );
      }),
  );
}

// 在页面里执行：摆机位、等几帧、把画布导出成 JPEG
function poseShotInPage({ pose, framesToSettle }) {
  return new Promise((resolve) => {
    const api = window.__icefield;
    const toast = document.getElementById("toast");
    api.clearFreeView();
    if (pose.tp) api.teleport(pose.tp[0], pose.tp[1], pose.tp[2]);
    if (pose.cam) {
      // 切到要的预设，再把相机直接放到该预设的位置上（不然相机要慢慢滑几秒才到位，每次拍到的都不一样）
      for (let i = 0; i < 3 && !toast.textContent.toUpperCase().includes(pose.cam.toUpperCase()); i++) api.cycleCamera();
      api.snapCamera();
    }
    if (pose.free) {
      const p = api.pos;
      const [ox, oy, oz] = pose.free.off;
      const [lx, ly, lz] = pose.free.look;
      const s = Math.sin(p.heading);
      const c = Math.cos(p.heading);
      const toWorld = (right, up, forward) => [p.x + right * c + forward * s, p.y + up, p.z - right * s + forward * c];
      api.setFreeView(toWorld(ox, oy, oz), toWorld(lx, ly, lz), pose.free.fov);
    }
    let frames = 0;
    const tick = () => {
      if (++frames < framesToSettle) {
        requestAnimationFrame(tick);
        return;
      }
      resolve({
        image: document.getElementById("webgl").toDataURL("image/jpeg", 0.85),
        info: { pos: api.pos, camera: api.camera, mode: api.mode, night: api.night, toast: toast.textContent },
      });
    };
    requestAnimationFrame(tick);
  });
}

// 拍指定的机位并写成 <outDir>/<name>.jpg。names 省略时按 poses.json 的顺序全拍。
export async function capturePoses({ tab, outDir, names, posesFile }) {
  const { poses } = JSON.parse(readFileSync(posesFile ?? "D:/MyCode/mygame/baseline/original/poses.json", "utf8"));
  const wanted = poses.filter((p) => !names || names.includes(p.name));
  mkdirSync(outDir, { recursive: true });
  await waitForGame(tab);

  // 每次拍摄都从新加载的页面开始，白天机位在前、极夜机位在后
  const alreadyNight = await tab.playwright.evaluate(() => window.__icefield.night);
  if (alreadyNight) throw new Error("页面已经在极夜里，白天的机位拍不了。请重新加载页面再拍");

  const results = [];
  let nightEntered = false;
  for (const pose of wanted) {
    // 极夜是单向的：拍到第一个带 night 的机位时才切换，之后的机位都在极夜里拍。
    // 第一次开极夜要现场生成贴图和极光，单独用一次调用的时间。
    if (pose.night && !nightEntered) {
      await tab.playwright.evaluate(() => {
        const api = window.__icefield;
        if (!api.night) {
          api.enterNight();
          api.finishNightFade();
        }
      });
      nightEntered = true;
    }
    const { image, info } = await tab.playwright.evaluate(poseShotInPage, { pose, framesToSettle: FRAMES_TO_SETTLE });
    const file = join(outDir, pose.name + ".jpg");
    writeFileSync(file, Buffer.from(image.slice(image.indexOf(",") + 1), "base64"));
    results.push({ name: pose.name, file, ...info });
  }
  return results;
}

// 整页截图（含 HUD），存成 PNG
export async function captureHud({ tab, file }) {
  const bytes = await tab.screenshot();
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, bytes);
  return bytes;
}
