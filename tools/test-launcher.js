// 启动器与构建清单测试：构建指纹、单实例复用、陈旧锁回收、健康检查字段。不碰真实 saves/ 和真实锁。
const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const launcher = require("../server/launcher");
const buildInfo = require("../tools/build-info");

let passed = 0;
function check(name, condition, detail) {
  if (!condition) throw new Error(`失败：${name}${detail ? `（${detail}）` : ""}`);
  passed++;
  console.log("通过：" + name);
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

(async () => {
  // 1. 源码指纹与构建清单
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "fh-build-info-"));
  const tempDist = path.join(tempRoot, "dist");
  fs.mkdirSync(path.join(tempRoot, "src"), { recursive: true });
  fs.mkdirSync(path.join(tempRoot, "tools"), { recursive: true });
  fs.writeFileSync(path.join(tempRoot, "tools", "fragments.js"), "module.exports=[];");
  fs.writeFileSync(path.join(tempRoot, "tools", "build.js"), "// build");
  fs.writeFileSync(path.join(tempRoot, "src", "a.js"), "console.log(1);");
  const fp1 = buildInfo.computeSourceFingerprint(tempRoot);
  const fp1b = buildInfo.computeSourceFingerprint(tempRoot);
  check("同一份源码的指纹稳定", fp1 === fp1b && fp1.length === 64);
  fs.writeFileSync(path.join(tempRoot, "src", "a.js"), "console.log(2);");
  const fp2 = buildInfo.computeSourceFingerprint(tempRoot);
  check("源码变化后指纹变化", fp1 !== fp2);
  check("dist 缺失时构建过期", !buildInfo.isBuildFresh(tempDist, { root: tempRoot }));
  fs.mkdirSync(tempDist, { recursive: true });
  fs.writeFileSync(path.join(tempDist, "白境.html"), "<html></html>");
  buildInfo.writeBuildInfo(tempDist, { buildId: fp2.slice(0, 16), fingerprint: fp2, outputs: ["白境.html"] });
  check("入口页与清单齐全且指纹匹配时构建有效", buildInfo.isBuildFresh(tempDist, { root: tempRoot }));
  fs.writeFileSync(path.join(tempRoot, "src", "a.js"), "console.log(3);");
  check("源码再次改动后构建失效", !buildInfo.isBuildFresh(tempDist, { root: tempRoot }));
  buildInfo.writeBuildInfo(tempDist, { buildId: "x", fingerprint: buildInfo.computeSourceFingerprint(tempRoot), outputs: ["白境.html", "缺失.js"] });
  check("清单登记的输出文件缺失时构建无效", !buildInfo.isBuildFresh(tempDist, { root: tempRoot }));
  fs.rmSync(tempRoot, { recursive: true, force: true });

  // 2. 锁逻辑：复用、陈旧回收、存活但不响应
  const lockDir = fs.mkdtempSync(path.join(os.tmpdir(), "fh-launcher-lock-"));
  const lockFile = path.join(lockDir, "launcher.lock");

  // 陈旧锁：死进程 + 无服务
  launcher.createLock(lockFile, { pid: 2147480000, token: "dead-token", port: 1 });
  const got = await launcher.acquireLockOrReuse(lockFile, { token: "new-token", waitMs: 1500, pollMs: 30 });
  check("死进程留下的陈旧锁会被回收并重新持锁", got.acquired === true && launcher.readLock(lockFile).token === "new-token");
  launcher.releaseLock(lockFile, "new-token");
  check("释放后锁文件消失", !fs.existsSync(lockFile));

  // 存活但不应答的进程：不删锁，报告占用
  launcher.createLock(lockFile, { pid: process.pid, token: "busy-token", port: await freePort() });
  const busy = await launcher.acquireLockOrReuse(lockFile, { token: "other", waitMs: 250, pollMs: 30 });
  check("进程存活但健康检查不通时返回占用且不删锁", busy.busy === true && launcher.readLock(lockFile)?.token === "busy-token");
  fs.rmSync(lockDir, { recursive: true, force: true });

  // 3. 完整启动两个实例：第二个复用第一个，不重复占端口/存档
  const port = await freePort();
  const runLock = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fh-launcher-run-")), "launcher.lock");
  const logs = [];
  const first = await launcher.start(["--no-open", "--no-app", "--port", String(port)], {
    log: (...a) => logs.push(a.join(" ")),
    lockFile: runLock,
    build: false,
    watch: false,
  });
  check("第一次启动真正监听端口并写锁", first.reused === false && first.port === port && launcher.readLock(runLock)?.port === port);
  const health = await launcher.probeHealth(port);
  check("健康检查带 buildId / pid / instanceId", health && health.ok && health.app === "frozen-horizon" && health.pid === process.pid && health.buildId === first.instance.buildId && health.instanceId === first.token);
  check("健康检查与锁匹配", launcher.healthMatchesLock(health, launcher.readLock(runLock)));

  const second = await launcher.start(["--no-open", "--no-app", "--port", String(port)], { log: () => {}, lockFile: runLock, build: false, watch: false });
  check("第二次启动复用现有后台并直接返回", second.reused === true && second.port === port && second.url === first.url);
  check("复用后锁仍归第一个实例", launcher.readLock(runLock)?.token === first.token);

  await new Promise((resolve) => first.server.close(resolve));
  first.release();
  check("第一个实例退出后锁被释放", !fs.existsSync(runLock));
  fs.rmSync(path.dirname(runLock), { recursive: true, force: true });

  console.log(`\n全部通过，共 ${passed} 项。`);
})().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
