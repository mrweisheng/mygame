// 本地小服务：托管游戏页面，并提供存档的读写。不依赖任何第三方包，Node 18 以上即可。
//
// 启动：双击「启动游戏.bat」，或 npm start。
// 参数：--no-open 不自动打开浏览器；--port 8787 指定端口（被占用时会自动往后找）。
//
// 存档是项目文件夹里的 saves/slot-N.json，一共 3 个存档位。每次覆盖之前，
// 会把旧文件复制到 saves/backups/ 里，每个存档位最多留 5 份，两份之间至少隔 10 分钟。
//
// 安全：只绑定 127.0.0.1；只接受 Host / Origin 是本机这次启动的端口的请求，
// 挡住「别的网页借着浏览器对本机端口发请求」和 DNS 重绑定。
const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const SAVES = process.env.FHX_SAVES_DIR ? path.resolve(process.env.FHX_SAVES_DIR) : path.join(ROOT, "saves");
const BACKUPS = path.join(SAVES, "backups");
const ENTRY = "白境.html";
const APP = "frozen-horizon";
const SLOT_COUNT = 3;
const BACKUP_KEEP = 5;
const BACKUP_MIN_GAP_MS = 10 * 60 * 1000;
const MAX_BODY_BYTES = 32 * 1024 * 1024;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".hdr": "application/octet-stream",
  ".map": "application/json; charset=utf-8",
};

// 本地时间，形如 20261222-215317，用在备份文件名里
function stamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      // 超限就断开，不再接收
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, "存档太大"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// 只接受本机页面发来的请求。
function isLocalRequest(req) {
  const port = req.socket.localPort;
  const allowedHosts = [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`];
  if (!allowedHosts.includes(req.headers.host)) return false;
  const allowedOrigins = allowedHosts.map((host) => `http://${host}`);
  if (req.headers.origin && !allowedOrigins.includes(req.headers.origin)) return false;
  // 浏览器会带上这个头；不是同源的请求一律拒绝
  const fetchSite = req.headers["sec-fetch-site"];
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return false;
  return true;
}

const slotFile = (savesDir, slot) => path.join(savesDir, `slot-${slot}.json`);

// 存档位列表：给以后的「选存档」界面用
function listSaves(savesDir) {
  const slots = [];
  for (let slot = 1; slot <= SLOT_COUNT; slot++) {
    const file = slotFile(savesDir, slot);
    if (!fs.existsSync(file)) {
      slots.push({ slot, exists: false });
      continue;
    }
    let summary = {};
    try {
      const save = JSON.parse(fs.readFileSync(file, "utf8"));
      const prof = save.profile || null;
      const packs = save.packs || null;
      const cur = prof && packs ? (packs[prof.currentPackId] || Object.values(packs)[0] || {}) : null;
      summary = {
        updatedAt: save.updatedAt ?? null,
        playTime: save.playTime ?? 0,
        distance: cur ? cur.distance ?? 0 : save.distance ?? 0,
        coins: prof ? prof.coins ?? 0 : save.coins ?? 0,
        landmarks: cur ? (Array.isArray(cur.discovered) ? cur.discovered.length : 0) : Array.isArray(save.landmarks) ? save.landmarks.length : 0,
        beacons: cur ? (Array.isArray(cur.beacons) ? cur.beacons.length : 0) : Array.isArray(save.beacons) ? save.beacons.length : 0,
        checkIns: cur ? (Array.isArray(cur.checkIns) ? cur.checkIns.length : 0) : Array.isArray(save.checkIns) ? save.checkIns.length : 0,
        worldTime: prof && Number.isFinite(prof.worldTime) ? prof.worldTime : null,
        achievements: prof && Array.isArray(prof.achievements) ? prof.achievements.length : 0,
      };
    } catch {}
    slots.push({ slot, exists: true, summary });
  }
  return slots;
}

// 覆盖之前把当前存档复制一份到 backups/，并清理太旧的
function rotateBackup(savesDir, slot) {
  const backupsDir = path.join(savesDir, "backups");
  const file = slotFile(savesDir, slot);
  if (!fs.existsSync(file)) return;
  fs.mkdirSync(backupsDir, { recursive: true });
  const prefix = `slot-${slot}-`;
  const existing = fs
    .readdirSync(backupsDir)
    .filter((name) => name.startsWith(prefix) && name.endsWith(".json"))
    .sort();
  const latest = existing.at(-1);
  // 最近一份备份还新，就不用再留（自动保存每 30 秒一次，不然备份很快就全被冲掉）
  if (latest && Date.now() - fs.statSync(path.join(backupsDir, latest)).mtimeMs < BACKUP_MIN_GAP_MS) return;
  fs.copyFileSync(file, path.join(backupsDir, `${prefix}${stamp()}.json`));
  for (const name of existing.slice(0, Math.max(0, existing.length + 1 - BACKUP_KEEP))) {
    fs.unlinkSync(path.join(backupsDir, name));
  }
}

function parseSave(body) {
  let save;
  try {
    save = JSON.parse(body.toString("utf8"));
  } catch {
    throw new HttpError(400, "存档不是合法的 JSON");
  }
  if (!save || typeof save !== "object" || Array.isArray(save) || typeof save.version !== "number") {
    throw new HttpError(400, "存档格式不对（需要带 version 的对象）");
  }
  return save;
}

// 先写到临时文件再改名：写一半断电也不会留下坏存档
function writeSaveAtomic(file, text) {
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, text);
  fs.renameSync(temp, file);
}

async function handleApi(req, res, pathname, savesDir, instance) {
  if (pathname === "/api/health") {
    const info = instance.info ? instance.info() : {};
    return sendJson(res, 200, { ok: true, app: APP, version: 2, ...info });
  }
  if (pathname === "/api/build") {
    const info = instance.info ? instance.info() : {};
    return sendJson(res, 200, { ok: true, buildId: info.buildId ?? null });
  }
  if (pathname === "/api/saves") return sendJson(res, 200, { ok: true, slots: listSaves(savesDir) });

  const match = /^\/api\/saves\/([1-9]\d*)$/.exec(pathname);
  if (!match || Number(match[1]) > SLOT_COUNT) return sendJson(res, 404, { ok: false, error: "没有这个存档位" });
  const slot = Number(match[1]);
  const file = slotFile(savesDir, slot);

  if (req.method === "GET") {
    if (!fs.existsSync(file)) return sendJson(res, 404, { ok: false, error: "这个存档位是空的" });
    let save;
    try {
      save = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      throw new HttpError(500, "存档文件损坏");
    }
    return sendJson(res, 200, { ok: true, save });
  }

  if (req.method === "PUT") {
    if (!String(req.headers["content-type"] || "").startsWith("application/json")) {
      throw new HttpError(415, "需要 application/json");
    }
    const save = parseSave(await readBody(req));
    fs.mkdirSync(savesDir, { recursive: true });
    rotateBackup(savesDir, slot);
    const text = JSON.stringify(save);
    writeSaveAtomic(file, text);
    console.log(`[${new Date().toLocaleTimeString()}] 存档位 ${slot} 已保存，${(Buffer.byteLength(text) / 1024).toFixed(1)} KB`);
    return sendJson(res, 200, { ok: true, updatedAt: save.updatedAt ?? null });
  }

  if (req.method === "DELETE") {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    console.log(`[${new Date().toLocaleTimeString()}] 存档位 ${slot} 已删除`);
    return sendJson(res, 200, { ok: true });
  }

  throw new HttpError(405, "不支持的请求方法");
}

const DEV_RELOAD_SNIPPET = (buildId) =>
  `<script>(()=>{let id=${JSON.stringify(buildId || "")};setInterval(()=>{fetch("/api/build").then(r=>r.json()).then(d=>{if(d&&d.buildId&&id&&d.buildId!==id)location.reload()}).catch(()=>{})},1500)})();</script>`;

function serveStatic(req, res, pathname, distDir, { devReloadId } = {}) {
  let relative = decodeURIComponent(pathname);
  if (relative === "/" || relative === "/index.html") relative = `/${ENTRY}`;
  const file = path.resolve(distDir, `.${relative}`);
  // 只允许访问 dist/ 里的文件
  if (file !== distDir && !file.startsWith(distDir + path.sep)) throw new HttpError(403, "禁止访问");
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    throw new HttpError(404, "文件不存在");
  }
  if (!stat.isFile()) throw new HttpError(404, "文件不存在");
  const isEntry = file === path.join(distDir, ENTRY);
  if (isEntry && devReloadId !== undefined) {
    // 开发模式：把最新 buildId 写进轮询脚本，重新构建后页面自动刷新
    const html = fs.readFileSync(file, "utf8").replace("</body>", `${DEV_RELOAD_SNIPPET(devReloadId)}</body>`);
    res.writeHead(200, { "Content-Type": MIME[".html"], "Cache-Control": "no-store", "Content-Length": Buffer.byteLength(html) });
    return res.end(html);
  }

  const headers = {
    "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
    "Last-Modified": stat.mtime.toUTCString(),
  };
  // 浏览器拿着上次的修改时间来问：没变就不必重发 36 MB
  const since = Date.parse(req.headers["if-modified-since"] || "");
  if (!Number.isNaN(since) && Math.floor(stat.mtimeMs / 1000) <= Math.floor(since / 1000)) {
    res.writeHead(304, headers);
    return res.end();
  }
  headers["Content-Length"] = stat.size;
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}

// 建一个服务实例。savesDir / distDir 可以换，测试时用临时目录。
// instance.info() 返回 { pid, buildId, instanceId, dev } 等，写进 /api/health。
function createServer({ savesDir = SAVES, distDir = DIST, instance = {} } = {}) {
  return http.createServer(async (req, res) => {
    try {
      if (!isLocalRequest(req)) throw new HttpError(403, "只接受本机页面的请求");
      const pathname = new URL(req.url, "http://localhost").pathname;
      const info = typeof instance.info === "function" ? instance.info() : {};
      if (pathname.startsWith("/api/")) await handleApi(req, res, pathname, savesDir, instance);
      else {
        if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "不支持的请求方法");
        serveStatic(req, res, pathname, distDir, info.dev ? { devReloadId: info.buildId } : {});
      }
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) console.error(err);
      if (!res.headersSent) sendJson(res, status, { ok: false, error: status === 500 ? "服务器出错" : err.message });
      else res.end();
    }
  });
}

// 没有打包好的游戏、或源码比 dist 新，就现场打一份（需要先 npm install 装好构建工具）
async function ensureGameBuilt({ force = false, distDir = DIST } = {}) {
  const buildInfo = require(path.join(ROOT, "tools", "build-info"));
  if (!force && buildInfo.isBuildFresh(distDir)) return buildInfo.readBuildInfo(distDir);
  console.log(force ? "正在重新打包……" : "没有找到最新打包，正在打包……");
  const { buildToDisk } = require(path.join(ROOT, "tools", "build"));
  const out = await buildToDisk({ minify: false, distDir });
  console.log(`打包完成（buildId ${out.buildId}）。`);
  return out;
}

function openBrowser(url) {
  const command = process.platform === "win32" ? "cmd" : process.platform === "darwin" ? "open" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  const child = spawn(command, args, { detached: true, stdio: "ignore" });
  child.on("error", () => console.log(`没能自动打开浏览器，请手动访问：${url}`));
  child.unref();
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.removeListener("error", reject);
      resolve(server.address().port);
    });
  });
}

async function start() {
  const args = process.argv.slice(2);
  const noOpen = args.includes("--no-open");
  const portFlag = args.indexOf("--port");
  const wantedPort = portFlag >= 0 ? Number(args[portFlag + 1]) : Number(process.env.PORT) || 8787;

  fs.mkdirSync(BACKUPS, { recursive: true });
  let built;
  await ensureGameBuilt().then((info) => (built = info)).catch((err) => {
    console.error("打包失败。请在项目目录运行 npm install 后重试。\n", err?.message || err);
    process.exit(1);
  });

  const instanceId = `${process.pid}-${Date.now()}`;
  const server = createServer({ instance: { info: () => ({ pid: process.pid, buildId: built?.buildId ?? null, instanceId }) } });
  let port = wantedPort;
  for (;;) {
    try {
      port = await listen(server, port);
      break;
    } catch (err) {
      if (err.code !== "EADDRINUSE" || port >= wantedPort + 20) throw err;
      port++;
    }
  }
  const url = `http://127.0.0.1:${port}/`;
  console.log("");
  console.log("  白境 · FROZEN HORIZON");
  console.log(`  地址：${url}`);
  console.log(`  配乐试听：${url}${encodeURIComponent("音乐试听.html")}`);
  console.log(`  存档：${SAVES}`);
  console.log("");
  console.log("  关闭这个窗口，游戏就停了。");
  console.log("");
  if (!noOpen) openBrowser(url);
}

module.exports = { createServer, listSaves, listen, ensureGameBuilt, openBrowser };

if (require.main === module) {
  start().catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}
