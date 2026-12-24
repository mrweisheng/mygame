// 单实例启动器：npm start / 双击「启动游戏.bat」都走这里。
//
// 流程：
//   1. 源码有改动或 dist 缺失时先重建（稳定游玩直接用最新构建；--watch 时持续监听并自动刷新页面）。
//   2. 用项目级锁文件（.runtime/launcher.lock，原子创建）保证同时只有一个后台。
//      已有本游戏后台在跑 → 探测 /api/health 确认后直接复用它并打开页面，当前进程退出。
//      锁里进程已死或健康检查不通 → 安全回收陈旧锁。
//   3. 选定端口并启动服务，锁里写入端口 / token / buildId，尽量用 Chrome/Edge --app 应用窗口打开。
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const RUNTIME = path.join(ROOT, ".runtime");
const LOCK = path.join(RUNTIME, "launcher.lock");
const APP = "frozen-horizon";
const DEFAULT_PORT = 8787;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}

function readLock(lockFile = LOCK) {
  try {
    return JSON.parse(fs.readFileSync(lockFile, "utf8"));
  } catch {
    return null;
  }
}

function writeLockFile(lockFile, data) {
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  const temp = `${lockFile}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2) + "\n");
  fs.renameSync(temp, lockFile);
}

// 原子创建锁：已存在时抛 EEXIST，不覆盖别人的锁。
function createLock(lockFile, data) {
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  const fd = fs.openSync(lockFile, "wx");
  try {
    fs.writeSync(fd, JSON.stringify(data) + "\n");
  } finally {
    fs.closeSync(fd);
  }
}

function updateLock(lockFile, token, patch) {
  const cur = readLock(lockFile);
  if (!cur || cur.token !== token) return false;
  writeLockFile(lockFile, { ...cur, ...patch, updatedAt: Date.now() });
  return true;
}

// 只删属于自己 token 的锁，避免误删后来者的锁。
function releaseLock(lockFile, token) {
  const cur = readLock(lockFile);
  if (cur && token && cur.token !== token) return false;
  try {
    fs.unlinkSync(lockFile);
    return true;
  } catch {
    return false;
  }
}

function probeHealth(port, timeoutMs = 900) {
  return new Promise((resolve) => {
    if (!Number.isInteger(port) || port <= 0) return resolve(null);
    const req = http.get(
      { host: "127.0.0.1", port, path: "/api/health", timeout: timeoutMs, headers: { Accept: "application/json" } },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          try {
            const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            resolve(res.statusCode === 200 && data && data.ok ? data : null);
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on("timeout", () => (req.destroy(), resolve(null)));
    req.on("error", () => resolve(null));
  });
}

function healthMatchesLock(health, lock) {
  return !!(
    health &&
    health.ok &&
    health.app === APP &&
    lock &&
    Number.isInteger(lock.pid) &&
    health.pid === lock.pid &&
    (!lock.token || health.instanceId === lock.token)
  );
}

// 尝试复用现有实例；拿不到锁就回收陈旧锁。返回 { reused, lock } 或自己持有锁 { acquired: true, token }。
async function acquireLockOrReuse(
  lockFile,
  { token, probe = probeHealth, alive = isPidAlive, waitMs = 12000, pollMs = 200, lockOwnerPid = process.pid } = {}
) {
  const deadline = Date.now() + waitMs;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      createLock(lockFile, { pid: lockOwnerPid, token, port: null, createdAt: Date.now() });
      return { acquired: true, token };
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
    }
    const lock = readLock(lockFile);
    if (!lock) {
      // 锁文件可能正在被写入或已损坏：稍等再读，过旧才删
      let mtime = 0;
      try {
        mtime = fs.statSync(lockFile).mtimeMs;
      } catch {
        continue;
      }
      if (Date.now() - mtime > 2000) {
        try {
          fs.unlinkSync(lockFile);
        } catch {}
        continue;
      }
      await sleep(pollMs);
      attempt--;
      if (Date.now() > deadline) break;
      continue;
    }
    const health = lock.port ? await probe(lock.port) : null;
    if (healthMatchesLock(health, lock)) return { reused: true, lock, health };
    if (alive(lock.pid)) {
      // 对方可能正在启动：轮询锁文件和健康检查，直到它写出端口并响应
      while (Date.now() < deadline) {
        await sleep(pollMs);
        const latest = readLock(lockFile);
        if (!latest) break; // 锁没了，回到外层重新抢
        const h = latest.port ? await probe(latest.port) : null;
        if (healthMatchesLock(h, latest)) return { reused: true, lock: latest, health: h };
        if (!alive(latest.pid)) break;
      }
      const latest = readLock(lockFile);
      if (latest) {
        const h = latest.port ? await probe(latest.port) : null;
        if (healthMatchesLock(h, latest)) return { reused: true, lock: latest, health: h };
      }
      // 进程仍然活着但健康检查一直不通：不贸然删锁，报告占用。
      if (latest && alive(latest.pid)) return { busy: true, lock: latest };
      continue;
    }
    // 进程已死：再确认一次健康检查确实不通，才回收陈旧锁
    if (lock.port) {
      const h = await probe(lock.port);
      if (healthMatchesLock(h, lock)) return { reused: true, lock, health: h };
    }
    try {
      fs.unlinkSync(lockFile);
    } catch {}
  }
  throw new Error("启动器锁竞争超时，请稍后再试。");
}

function browserCandidates() {
  return [
    process.env.BROWSER_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter(Boolean);
}

function findBrowserApp() {
  return browserCandidates().find((file) => fs.existsSync(file)) || null;
}

// 优先用 Chrome/Edge 的应用窗口（没有地址栏，更像独立游戏）；失败退回默认浏览器标签页。
function openBrowser(url, { preferApp = true, browserPath = findBrowserApp() } = {}) {
  if (preferApp && browserPath) {
    try {
      const child = spawn(browserPath, [`--app=${url}`], { detached: true, stdio: "ignore" });
      child.on("error", () => openBrowser(url, { preferApp: false }));
      child.unref();
      return "app";
    } catch {}
  }
  const command = process.platform === "win32" ? "cmd" : process.platform === "darwin" ? "open" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  try {
    const child = spawn(command, args, { detached: true, stdio: "ignore" });
    child.on("error", () => console.log(`没能自动打开浏览器，请手动访问：${url}`));
    child.unref();
  } catch {
    console.log(`没能自动打开浏览器，请手动访问：${url}`);
  }
  return "tab";
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener("error", onError);
      resolve(server.address().port);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, "127.0.0.1");
  });
}

function parseArgs(argv) {
  const out = { noOpen: false, preferApp: true, watch: false, port: null, minify: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--no-open") out.noOpen = true;
    else if (a === "--no-app") out.preferApp = false;
    else if (a === "--watch" || a === "--dev" || a === "--dev-watch") out.watch = true;
    else if (a === "--minify") out.minify = true;
    else if (a === "--port") out.port = Number(argv[++i]);
  }
  return out;
}

function startWatch(instance, log) {
  const { buildToDisk } = require(path.join(ROOT, "tools", "build"));
  let timer = null;
  let building = false;
  let pending = false;
  const rebuild = async () => {
    if (building) {
      pending = true;
      return;
    }
    building = true;
    try {
      const info = await buildToDisk({ minify: instance.minify });
      instance.buildId = info.buildId;
      log(`检测到改动，已重新构建（buildId ${info.buildId}），页面将自动刷新。`);
    } catch (err) {
      log(`重新构建失败：${err?.message || err}`);
    } finally {
      building = false;
      if (pending) {
        pending = false;
        schedule();
      }
    }
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(rebuild, 220);
  };
  let watcher = null;
  try {
    watcher = fs.watch(path.join(ROOT, "src"), { recursive: true }, schedule);
    fs.watch(path.join(ROOT, "tools", "fragments.js"), schedule);
  } catch (err) {
    log(`无法监听源码改动：${err?.message || err}`);
  }
  return {
    close() {
      clearTimeout(timer);
      try {
        watcher && watcher.close();
      } catch {}
    },
  };
}

async function start(argv = process.argv.slice(2), deps = {}) {
  const args = { ...parseArgs(argv), ...deps };
  const log = deps.log || ((...a) => console.log(...a));
  const lockFile = deps.lockFile || LOCK;
  const { createServer, openBrowser: openTab } = require("./server");
  const { buildToDisk } = require(path.join(ROOT, "tools", "build"));
  const buildInfo = require(path.join(ROOT, "tools", "build-info"));

  // 1. 构建：先于抢锁完成，减少并发双击时第二个进程等待健康检查的时间。
  let info;
  try {
    if (deps.build === false) {
      info = buildInfo.readBuildInfo(DIST) || { buildId: "existing" };
    } else if (deps.forceBuild || !buildInfo.isBuildFresh(DIST)) {
      log("正在打包最新源码……");
      info = await buildToDisk({ minify: !!args.minify });
      log(`打包完成（buildId ${info.buildId}）。`);
    } else {
      info = buildInfo.readBuildInfo(DIST);
    }
  } catch (err) {
    throw new Error(`打包失败。请在项目目录运行 npm install 后重试。\n${err?.message || err}`);
  }

  // 2. 单实例锁
  const token = crypto.randomUUID();
  const got = await acquireLockOrReuse(lockFile, {
    token,
    waitMs: deps.waitMs,
    pollMs: deps.pollMs,
    lockOwnerPid: deps.lockOwnerPid || process.pid,
  });
  if (got.reused) {
    const port = got.lock.port;
    const url = `http://127.0.0.1:${port}/`;
    log("");
    log("  白境 · FROZEN HORIZON 已经在运行，直接复用现有后台。");
    log(`  地址：${url}`);
    log("");
    if (!args.noOpen) openBrowser(url, { preferApp: args.preferApp, browserPath: deps.browserPath });
    return { reused: true, port, url, lock: got.lock };
  }
  if (got.busy) {
    throw new Error(`已有白境后台占用启动器（pid ${got.lock.pid}），但健康检查没有响应。请关闭对应的命令行窗口后重试。`);
  }

  // 3. 起服务
  const instance = {
    pid: process.pid,
    buildId: info.buildId,
    instanceId: token,
    dev: !!args.watch,
    minify: !!args.minify,
  };
  const server = createServer({ instance: { info: () => ({ ...instance, startedAt: instance.startedAt }) } });
  const wantedPort = Number.isInteger(args.port) && args.port > 0 ? args.port : Number(process.env.PORT) || DEFAULT_PORT;
  let port = wantedPort;
  let lastErr = null;
  for (let p = wantedPort; p <= wantedPort + 20; p++) {
    try {
      port = await listen(server, p);
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      if (err.code !== "EADDRINUSE") break;
    }
  }
  if (lastErr) {
    releaseLock(lockFile, token);
    throw lastErr;
  }
  instance.startedAt = Date.now();
  fs.mkdirSync(path.join(ROOT, "saves", "backups"), { recursive: true });
  updateLock(lockFile, token, { port, buildId: instance.buildId });

  let watcher = null;
  if (args.watch && deps.watch !== false) watcher = startWatch(instance, log);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    try {
      watcher && watcher.close();
    } catch {}
    releaseLock(lockFile, token);
  };
  process.once("exit", release);
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    try {
      process.once(sig, () => {
        release();
        try {
          server.close(() => process.exit(0));
        } catch {
          process.exit(0);
        }
        setTimeout(() => process.exit(0), 500).unref();
      });
    } catch {}
  }

  const url = `http://127.0.0.1:${port}/`;
  log("");
  log("  白境 · FROZEN HORIZON");
  log(`  地址：${url}`);
  log(`  构建：${instance.buildId}${args.watch ? "（监听源码改动，保存后自动重建并刷新页面）" : ""}`);
  log(`  配乐试听：${url}${encodeURIComponent("音乐试听.html")}`);
  log(`  存档：${path.join(ROOT, "saves")}`);
  log("");
  log("  关闭这个窗口（或按 Ctrl+C），游戏就停了。再次双击会直接复用当前后台。");
  log("");
  if (!args.noOpen) openBrowser(url, { preferApp: args.preferApp, browserPath: deps.browserPath });

  return { reused: false, server, port, url, instance, token, lockFile, release, watcher };
}

module.exports = {
  ROOT,
  DIST,
  RUNTIME,
  LOCK,
  APP,
  DEFAULT_PORT,
  isPidAlive,
  readLock,
  writeLockFile,
  createLock,
  updateLock,
  releaseLock,
  probeHealth,
  healthMatchesLock,
  acquireLockOrReuse,
  findBrowserApp,
  openBrowser,
  startWatch,
  parseArgs,
  listen,
  start,
};

if (require.main === module) {
  start().catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}
