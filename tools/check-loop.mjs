import fs from "node:fs";
import path from "node:path";
import { withGame, pageErrors, sleep } from "./lib/game-browser.mjs";
const outDir = path.resolve("tools/_loop");
fs.mkdirSync(outDir, { recursive: true });
const shot = async (client, name) => {
  const r = await client.send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(outDir, name + ".png"), Buffer.from(r.data, "base64"));
};
const key = (client, code) => client.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{code:${JSON.stringify(code)},key:${JSON.stringify(code.replace('Key','').toLowerCase())},bubbles:true})); window.dispatchEvent(new KeyboardEvent('keyup',{code:${JSON.stringify(code)},bubbles:true}));`);
let failed = false;
const check = (name, ok, detail = "") => { if (!ok) failed = true; console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? " · " + detail : ""}`); };

await withGame({ query: "pack=frost", width: 1280, height: 720 }, async (client) => {
  await client.evaluate(`__icefield.setDynamicResolution(false); __icefield.expedition.setWeather("clear");`);
  const init = await client.evaluate(`__icefield.expedition.explore`);
  check("初始：有显影足迹、已知为空、无自动目标", init.revealed > 0 && init.known.sites.length === 0 && init.known.beacons.length === 0 && !init.target, JSON.stringify({ rev: init.revealed, known: init.known }));
  check("初始未自动指路", (await client.evaluate(`__icefield.expedition.env`)) && (await client.evaluate(`document.getElementById('objTitle').textContent`)) === "自由探索");

  // HUD：常驻驾驶按键条 + 车辆基础操作文案
  const ctrl = await client.evaluate(`(() => { const h = document.getElementById('controlHint'); const r = h.getBoundingClientRect(); const cs = getComputedStyle(h); return { text: h.innerText, display: cs.display, opacity: Number(cs.opacity), w: r.width, h: r.height, park: document.getElementById('hintPark')?.textContent || '', gear: document.getElementById('hintGear')?.textContent || '', chip: document.getElementById('chipPark')?.textContent || '' }; })()`);
  check("HUD 常驻显示车辆基础操作（前进/刹车倒车/转向/驻车/档位）", ctrl.display !== "none" && ctrl.opacity > 0.9 && ctrl.w > 200 && ctrl.h > 30 && /前进/.test(ctrl.text) && /刹车 \/ 倒车/.test(ctrl.text) && /转向/.test(ctrl.text) && /手刹 \/ 驻车/.test(ctrl.text) && /档位/.test(ctrl.text), `${Math.round(ctrl.w)}×${Math.round(ctrl.h)} ${ctrl.display}`);
  check("HUD 显示驻车状态与当前档位", /驻车/.test(ctrl.park) && /H · 高速|L · 低速/.test(ctrl.gear) && /驻车/.test(ctrl.chip), `${ctrl.park} · ${ctrl.gear} · ${ctrl.chip}`);
  check("HUD 按键条包含交互与救援按键提示", /交互 \/ 点亮/.test(ctrl.text) && /绞盘/.test(ctrl.text) && /呼救/.test(ctrl.text) && /航线图/.test(ctrl.text));

  // 雷达识别信标
  await client.evaluate(`__icefield.teleport(0, 600, 0)`);
  await sleep(1600);
  let ex = await client.evaluate(`__icefield.expedition.explore`);
  check("靠近信标 300 m 雷达识别（未点亮）", ex.known.beacons.includes("beacon-tundra"), JSON.stringify(ex.known));
  check("识别后仍不自动成为目标", (await client.evaluate(`document.getElementById('objTitle').textContent`)) === "自由探索");
  const setT = await client.evaluate(`__icefield.expedition.setTarget("beacon-tundra")`);
  await sleep(300);
  check("手动设目标后 HUD 显示信标", setT === "beacon-tundra" && (await client.evaluate(`document.getElementById('objTitle').textContent`)) === "冻原信标");

  // 接近信标：分阶段引导（远距离 → 塔下 30 m）
  await client.evaluate(`__icefield.teleport(0, 800, 0)`);
  await sleep(900);
  const guidePrompt = await client.evaluate(`document.getElementById('fhx-prompt').innerText`);
  check("接近信标（100 m）提示如何点亮", /接近信标/.test(guidePrompt) && /按 E 点亮/.test(guidePrompt) && /100 m/.test(guidePrompt), guidePrompt.replace(/\n/g, " / "));

  // 点亮信标（交互半径 46 m：在 30 m 处即可按 E）
  await client.evaluate(`__icefield.teleport(0, 870, 0)`);
  await sleep(700);
  const coins0 = await client.evaluate(`__icefield.progress.profile.coins`);
  const rev0 = await client.evaluate(`__icefield.expedition.explore.revealed`);
  const prompt0 = await client.evaluate(`document.getElementById('fhx-prompt').innerText`);
  await key(client, "KeyE");
  await sleep(800);
  const afterBeacon = await client.evaluate(`({ coins: __icefield.progress.profile.coins, slice: __icefield.progress.packs.frost, ex: __icefield.expedition.explore, ach: __icefield.expedition.achievements, prompt: document.getElementById('fhx-prompt').textContent })`);
  check("信标提示 + E 点亮：+100 金币、已知、显影扩大", /点亮信标/.test(prompt0) && /按 E/.test(prompt0) && /\+100 金币/.test(prompt0) && afterBeacon.slice.beacons.includes("beacon-tundra") && afterBeacon.coins >= coins0 + 100 && afterBeacon.ex.revealed > rev0, `${prompt0.replace(/\n/g, " / ")} / coins ${coins0}→${afterBeacon.coins} / rev ${rev0}→${afterBeacon.ex.revealed}`);
  check("成就：第一束光", afterBeacon.ach.includes("first-beacon"), afterBeacon.ach.join(","));
  await shot(client, "beacon-lit");

  // 遗迹自动打卡
  await client.evaluate(`__icefield.teleport(28, 1012, 0)`);
  await sleep(900);
  const ruin = await client.evaluate(`({ d: __icefield.progress.packs.frost.discovered, coins: __icefield.progress.profile.coins, ach: __icefield.expedition.achievements, ex: __icefield.expedition.explore })`);
  check("遗迹靠近自动打卡 +30 并记入已知", ruin.d.includes("camp") && ruin.ex.known.sites.includes("camp") && ruin.coins >= afterBeacon.coins + 30, `coins ${afterBeacon.coins}→${ruin.coins}`);
  check("成就：初次记录", ruin.ach.includes("first-checkin"));

  // 风景点需按 P 打卡
  await client.evaluate(`__icefield.teleport(-52, 185, 0)`);
  await sleep(1400);
  const beforeP = await client.evaluate(`({ d: __icefield.progress.packs.frost.discovered.slice(), prompt: document.getElementById('fhx-prompt').textContent, ex: __icefield.expedition.explore })`);
  check("风景点不自动打卡，提示按 P", !beforeP.d.includes("ridge") && /拍照打卡/.test(beforeP.prompt) && beforeP.ex.known.sites.includes("ridge"), `${beforeP.prompt}`);
  await shot(client, "photo-prompt");
  await key(client, "KeyP");
  await sleep(700);
  const afterP = await client.evaluate(`({ d: __icefield.progress.packs.frost.discovered, coins: __icefield.progress.profile.coins, photos: __icefield.progress.photos.length, vistas: __icefield.progress.packs.frost.vistas })`);
  check("按 P 拍照打卡风景点 +30", afterP.d.includes("ridge") && afterP.coins >= ruin.coins + 30 && afterP.photos >= 1, `coins ${ruin.coins}→${afterP.coins} photos ${afterP.photos}`);
  // 地图/日志/目标
  await key(client, "KeyJ");
  await sleep(300);
  await shot(client, "journal");
  await key(client, "Escape");
  await sleep(200);
  await key(client, "Tab");
  await sleep(500);
  await shot(client, "map");
  // 地图点击（用当前目标按钮在图上）
  const clickRes = await client.evaluate(`(() => { const cv = document.getElementById('fhx-map-canvas'); const r = cv.getBoundingClientRect(); const hit = __icefield.expedition; const pr = null; return { w: r.width, h: r.height }; })()`);
  await key(client, "Escape");
  await sleep(200);

  // 委托
  const comms = await client.evaluate(`__icefield.expedition.commissions`);
  check("委托表生成（冰原 6 区 18 处）", comms.length === 18, `count ${comms.length}`);
  const c0 = comms[0];
  await client.evaluate(`__icefield.teleport(${c0.x - 6}, ${c0.z}, 0)`);
  await sleep(700);
  const cPrompt = await client.evaluate(`document.getElementById('fhx-prompt').textContent`);
  check("靠近委托出现 E 接取提示", /接受委托/.test(cPrompt), cPrompt);
  const coinsB = await client.evaluate(`__icefield.progress.profile.coins`);
  await key(client, "KeyE");
  await sleep(600);
  check("E 接受委托", (await client.evaluate(`__icefield.expedition.task.active`)) === c0.id);
  await client.evaluate(`__icefield.teleport(${c0.tx}, ${c0.tz}, 0)`);
  await sleep(900);
  const doneTask = await client.evaluate(`({ t: __icefield.expedition.task, coins: __icefield.progress.profile.coins, ach: __icefield.expedition.achievements, st: __icefield.progress.profile.stats })`);
  check("到达目标完成委托 +80 并解锁成就", doneTask.t.completed.includes(c0.id) && doneTask.coins >= coinsB + c0.reward && doneTask.ach.includes("first-commission") && doneTask.st.commissions >= 1, `coins ${coinsB}→${doneTask.coins} reward ${c0.reward}`);

  // 绞盘：库存/射程/合成
  await client.evaluate(`__icefield.progress.profile.coins = 1000; __icefield.expedition.setPartsRaw({ winch: {1:0,2:0,3:0}, winchTier: 0 });`);
  const st0 = await client.evaluate(`__icefield.expedition.driveState`);
  check("初始绞盘 Lv0 射程 0", st0.winchTier === 0 && st0.winchRange === 0);
  await client.evaluate(`__icefield.expedition.buyWinchPiece(); __icefield.expedition.buyWinchPiece();`);
  const st1 = await client.evaluate(`({ st: __icefield.expedition.driveState, parts: __icefield.progress.profile.parts })`);
  check("买 2 件 Lv1 绞盘：可用 Lv1、射程 10 m、库存 2", st1.st.winchTier === 1 && st1.st.winchRange === 10 && st1.parts.winch[1] === 2, JSON.stringify(st1.parts.winch));
  await client.evaluate(`__icefield.expedition.mergeWinch(1)`);
  const st2 = await client.evaluate(`({ st: __icefield.expedition.driveState, parts: __icefield.progress.profile.parts })`);
  check("合成后升到 Lv2、射程 20 m", st2.st.winchTier === 2 && st2.st.winchRange === 20 && st2.parts.winch[2] === 1, JSON.stringify(st2.parts.winch));

  // 风险 + 陷车 + 绞盘收缆
  await client.evaluate(`__icefield.teleport(-2.6, -0.6, 0.19)`);
  await sleep(500);
  const ds = await client.evaluate(`__icefield.expedition.driveState`);
  check("风险等级随地表计算", ds.risk >= 0 && ds.riskInfo && ["低风险", "中风险", "高风险"].includes(ds.riskInfo.cn), `${ds.risk.toFixed(3)} ${ds.riskInfo?.cn}`);
  await client.evaluate(`__icefield.expedition.forceStuck(true)`);
  await sleep(300);
  const stuckState = await client.evaluate(`({ ds: __icefield.expedition.driveState, prompt: document.getElementById('fhx-prompt').textContent, chip: document.getElementById('chipSurface').textContent })`);
  check("陷车提示与状态条", stuckState.ds.stuck && /陷车/.test(stuckState.prompt || "") && /陷车/.test(stuckState.chip || ""), `${stuckState.prompt} / ${stuckState.chip}`);
  await shot(client, "stuck");
  // 靠近碰撞体用绞盘
  const anchor = await client.evaluate(`(() => { const cs = __icefield.expedition.world.colliders; return cs.slice(0, 6).map(c => ({x:c.x,z:c.z,r:c.r,y:c.y})); })()`);
  let winched = false;
  for (const a of anchor) {
    await client.evaluate(`__icefield.teleport(${a.x + 7}, ${a.z}, -Math.PI/2); __icefield.expedition.forceStuck(true); __icefield.setInput("winch", true);`);
    await sleep(900);
    const w = await client.evaluate(`__icefield.expedition.driveState`);
    if (w.winchActive) { winched = true; break; }
  }
  check("按住绞盘在射程内挂上锚点", winched);
  await key(client, "KeyG");
  await sleep(250);
  const afterG = await client.evaluate(`({ winch: __icefield.expedition.driveState.winchActive, input: __icefield.input.winch })`);
  check("G 断缆", !afterG.winch && !afterG.input);
  await client.evaluate(`__icefield.expedition.forceStuck(false); __icefield.setInput("winch", false);`);

    // 帮助 / 暂停设置 / 配乐
  await client.evaluate(`__icefield.teleport(-2.6, -0.6, 0.19); __icefield.snapCamera();`);
  await key(client, "KeyH");
  await sleep(350);
  const helpTxt = await client.evaluate(`document.getElementById("help")?.textContent || ""`);
  check("帮助面板包含新按键与探索说明", /绞盘/.test(helpTxt) && /拍照打卡/.test(helpTxt) && /G/.test(helpTxt) && /雷达/.test(helpTxt));
  await key(client, "KeyH");
  await sleep(250);
  await key(client, "Escape");
  await sleep(400);
  const pauseTxt = await client.evaluate(`document.getElementById("fhx-card")?.innerText || ""`);
  check("暂停面板包含存档位/设置", /存档位/.test(pauseTxt) && /主音量/.test(pauseTxt) && /画质档位/.test(pauseTxt) && /导入存档/.test(pauseTxt));
  await shot(client, "pause");
  // 设置：主音量 / 画质 / HUD
  await client.evaluate(`(() => { const el = document.querySelector('[data-setting="volume"]'); el.value = 0.5; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(250);
  const set1 = await client.evaluate(`({ s: __icefield.settings, vol: 0 }) `);
  check("设置：主音量写入存档", Math.abs(set1.s.volume - 0.5) < 1e-6);
  await client.evaluate(`(() => { const el = document.querySelector('[data-setting="quality"]'); el.value = 'low'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(500);
  const set2 = await client.evaluate(`({ s: __icefield.settings, q: __icefield.quality }) `);
  check("设置：切低画质立即生效", set2.s.quality === "low" && set2.q.tier === "low");
  await client.evaluate(`(() => { const el = document.querySelector('[data-setting="quality"]'); el.value = 'auto'; el.dispatchEvent(new Event('change', { bubbles: true })); const h = document.querySelector('[data-setting="hud"]'); h.checked = false; h.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(350);
  const set3 = await client.evaluate(`({ s: __icefield.settings, hud: document.getElementById("hud").style.display }) `);
  check("设置：隐藏 HUD 生效", set3.s.hud === false && set3.hud === "none");
  await client.evaluate(`(() => { const h = document.querySelector('[data-setting="hud"]'); h.checked = true; h.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await key(client, "Escape");
  await sleep(250);
  // 配乐：首次按键后启动
  await client.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true }));`);
  await sleep(1400);
  const a1 = await client.evaluate(`__icefield.audioState()`);
  await sleep(1500);
  const a2 = await client.evaluate(`__icefield.audioState()`);
  check("配乐随首次交互启动并推进", a1.started && a1.music && a2.bar >= a1.bar && ["explore", "approach", "night"].includes(a2.state), JSON.stringify(a2));

  console.log("  ERRORS", JSON.stringify(pageErrors(client)));
  if (pageErrors(client).length) failed = true;
  console.log(failed ? "\n未通过。" : "\n通过：探索闭环、委托、成就、经济与风险自救流程正常。");
});
process.exitCode = failed ? 1 : 0;
