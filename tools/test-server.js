// 本地小服务（server/server.js）的接口测试。用临时目录当存档目录，不碰 saves/ 里的真实存档。
// 用法：npm test   （会先打包一次，保证 dist/白境.html 存在）
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createServer } = require("../server/server");

const savesDir = fs.mkdtempSync(path.join(os.tmpdir(), "frozen-horizon-saves-"));
const server = createServer({ savesDir, instance: { info: () => ({ pid: process.pid, buildId: "test-build", instanceId: "test-instance" }) } });
let passed = 0;

function check(name, condition, detail) {
  if (!condition) throw new Error(`失败：${name}${detail ? `（${detail}）` : ""}`);
  passed++;
  console.log("通过：" + name);
}

// 发请求。rawPath：不经过 URL 规范化的路径，用来测路径穿越。
function request(method, rawPath, { body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port: server.address().port, method, path: rawPath, headers }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}
const json = async (method, rawPath, data, headers) => {
  const res = await request(method, rawPath, { body: data === undefined ? undefined : JSON.stringify(data), headers: { "Content-Type": "application/json", ...headers } });
  return { ...res, data: res.headers["content-type"]?.startsWith("application/json") ? JSON.parse(res.text) : null };
};
const save = (extra = {}) => ({ version: 1, updatedAt: 1, coins: 7, landmarks: ["ridge"], ...extra });

(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  // 健康检查：游戏靠它判断「是不是从本地服务打开的」
  const health = await json("GET", "/api/health");
  check("健康检查", health.status === 200 && health.data.ok && health.data.app === "frozen-horizon");
  check("健康检查带实例信息供单实例复用", health.data.version === 2 && health.data.pid === process.pid && health.data.buildId === "test-build" && health.data.instanceId === "test-instance");
  const build = await json("GET", "/api/build");
  check("构建号接口", build.status === 200 && build.data.buildId === "test-build");

  // 空存档位
  let res = await json("GET", "/api/saves");
  check("列出 3 个存档位，初始都为空", res.status === 200 && res.data.slots.length === 3 && res.data.slots.every((s) => !s.exists));
  res = await json("GET", "/api/saves/1");
  check("空的存档位返回 404", res.status === 404 && res.data.error === "这个存档位是空的");

  // 保存与读取
  res = await json("PUT", "/api/saves/1", save());
  check("保存到存档位 1", res.status === 200 && fs.existsSync(path.join(savesDir, "slot-1.json")));
  res = await json("GET", "/api/saves/1");
  check("读回来和存进去的一致", res.status === 200 && res.data.ok && res.data.save.coins === 7 && res.data.save.version === 1);

  // 备份：第一次覆盖留一份；紧接着再覆盖不留（间隔太短）
  const backups = () => fs.readdirSync(path.join(savesDir, "backups"));
  res = await json("PUT", "/api/saves/1", save({ coins: 8 }));
  const afterFirst = backups().filter((n) => n.startsWith("slot-1-")).length;
  res = await json("PUT", "/api/saves/1", save({ coins: 9, beacons: ["beacon-tundra"], checkIns: ["lake", "wreck"] }));
  const afterSecond = backups().filter((n) => n.startsWith("slot-1-")).length;
  check("覆盖前自动备份，间隔太短时不重复留", afterFirst === 1 && afterSecond === 1, `第一次 ${afterFirst} 份，第二次 ${afterSecond} 份`);
  const backupData = JSON.parse(fs.readFileSync(path.join(savesDir, "backups", backups().find((n) => n.startsWith("slot-1-"))), "utf8"));
  check("备份里是被覆盖之前的那一份", backupData.coins === 7);

  res = await json("GET", "/api/saves");
  check(
    "列表里能看到存档位 1 的摘要（金币、地标、信标、打卡）",
    res.data.slots[0].exists &&
      res.data.slots[0].summary.coins === 9 &&
      res.data.slots[0].summary.landmarks === 1 &&
      res.data.slots[0].summary.beacons === 1 &&
      res.data.slots[0].summary.checkIns === 2
  );

  // 拒绝不合法的请求
  res = await json("PUT", "/api/saves/1", save(), { "Content-Type": "text/plain" });
  check("拒绝非 JSON 的请求体", res.status === 415);
  res = await request("PUT", "/api/saves/1", { body: "{not json", headers: { "Content-Type": "application/json" } });
  check("拒绝坏的 JSON", res.status === 400);
  res = await json("PUT", "/api/saves/1", { noVersion: true });
  check("拒绝没有版本号的存档", res.status === 400);
  res = await json("PUT", "/api/saves/1", save(), { Origin: "http://evil.example" });
  check("拒绝别的网站发来的请求（Origin）", res.status === 403);
  res = await json("PUT", "/api/saves/1", save(), { "Sec-Fetch-Site": "cross-site" });
  check("拒绝跨站请求（Sec-Fetch-Site）", res.status === 403);
  res = await request("PUT", "/api/saves/1", { body: JSON.stringify(save()), headers: { "Content-Type": "application/json", Host: "evil.example:1234" } });
  check("拒绝 Host 不是本机的请求（防 DNS 重绑定）", res.status === 403);
  res = await json("PUT", "/api/saves/4", save());
  check("没有存档位 4", res.status === 404);
  res = await json("PUT", "/api/saves/0", save());
  check("没有存档位 0", res.status === 404);

  // 删除
  res = await json("DELETE", "/api/saves/1");
  res = await json("GET", "/api/saves/1");
  check("删除后存档位为空", res.status === 404);

  // 静态文件
  res = await request("GET", "/");
  check("首页就是游戏页面", res.status === 200 && res.headers["content-type"].startsWith("text/html") && res.text.includes("__FROZEN_ASSETS"));
  const again = await request("GET", "/", { headers: { "If-Modified-Since": res.headers["last-modified"] } });
  check("文件没变时返回 304", again.status === 304);
  res = await request("GET", "/..%2Fpackage.json");
  check("不能访问 dist 之外的文件", res.status === 403 || res.status === 404, `状态 ${res.status}`);
  res = await request("GET", "/no-such-file.png");
  check("不存在的文件返回 404", res.status === 404);

  console.log(`\n全部通过，共 ${passed} 项。`);
})()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => {
    server.close();
    fs.rmSync(savesDir, { recursive: true, force: true });
  });
