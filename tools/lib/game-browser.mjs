// 给巡检脚本用的「开一个浏览器，把游戏加载起来」。
//
// 这些工具要自己驱动一个浏览器（Chrome 或 Edge），不依赖任何第三方包：用浏览器自带的调试协议发命令、取结果。
// 用法：
//   import { withGame } from "./lib/game-browser.mjs";
//   await withGame({ pageUrl: "…?skipintro&explore", headed: false }, async (client, facts) => { … await client.evaluate(…) … });
//
// withGame 会：按需起一个本地服务（除非给了 --url）、开浏览器、等游戏加载完，最后把浏览器、服务和临时配置文件夹都收走。
// 加载过程中页面里的报错收在 client.errors 里。

import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import net from "node:net";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const LOAD_TIMEOUT_MS = 180_000;

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 命令行参数：--headed 显示窗口；--url 用已经在跑的服务
export function readArgs(argv = process.argv.slice(2)) {
  const at = argv.indexOf("--url");
  const url = at >= 0 ? argv[at + 1] : null;
  return { headed: argv.includes("--headed"), baseUrl: url ? new URL(url).href : null };
}

export function findBrowser() {
  const candidates = [
    process.env.BROWSER_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter(Boolean);
  return candidates.find((file) => existsSync(file));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

export function stopProcess(child) {
  if (!child || child.exitCode !== null) return;
  // Windows 上连带把子进程一起结束，不然浏览器会剩几个后台进程
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {
      child.kill();
    }
  } else child.kill("SIGTERM");
}

// 起本地服务，等它响应。第一次可能要先打包，多等一会儿。
// 巡检用临时存档目录，不碰玩家项目里的 saves/。
async function startServer() {
  const port = await freePort();
  const savesDir = mkdtempSync(join(tmpdir(), "frozen-horizon-check-saves-"));
  const child = spawn(process.execPath, [join(ROOT, "server", "server.js"), "--no-open", "--port", String(port)], {
    cwd: ROOT,
    env: { ...process.env, FHX_SAVES_DIR: savesDir },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let log = "";
  child.stdout.on("data", (chunk) => (log += chunk));
  child.stderr.on("data", (chunk) => (log += chunk));
  child.on("exit", () => (log += "\n（服务已退出）"));
  const url = `http://127.0.0.1:${port}/`;
  for (const deadline = Date.now() + 120_000; Date.now() < deadline; ) {
    if (child.exitCode !== null) throw new Error(`本地服务没起来：\n${log}`);
    try {
      const response = await fetch(url, { method: "HEAD" });
      if (response.ok) return { child, url, savesDir };
    } catch {
      // 还没起来，接着等
    }
    await sleep(500);
  }
  stopProcess(child);
  throw new Error(`本地服务两分钟都没响应：\n${log}`);
}

// 极简的调试协议客户端：发一条命令，等它的结果；顺手把页面里的报错收起来
class CdpClient {
  constructor(url) {
    this.nextId = 1;
    this.pending = new Map();
    this.errors = [];
    this.socket = new WebSocket(url);
    this.opened = new Promise((resolve, reject) => {
      this.socket.onopen = resolve;
      this.socket.onerror = () => reject(new Error("连不上浏览器的调试端口"));
    });
    this.socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const waiter = this.pending.get(message.id);
        if (!waiter) return;
        (this.pending.delete(message.id), message.error ? waiter.reject(new Error(message.error.message)) : waiter.resolve(message.result));
      } else if (message.method === "Runtime.exceptionThrown") {
        const detail = message.params.exceptionDetails;
        this.errors.push(detail.exception?.description ?? detail.text ?? "页面里有一处报错");
      } else if (message.method === "Log.entryAdded" && message.params.entry.level === "error")
        this.errors.push(message.params.entry.text);
    };
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      (this.pending.set(id, { resolve, reject }), this.socket.send(JSON.stringify({ id, method, params })));
    });
  }
  // 在页面里执行一段代码，拿回结果。可以返回一个 Promise，会等它。
  async evaluate(expression) {
    const { result, exceptionDetails } = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }
  close() {
    this.socket.close();
  }
}

// 等浏览器开放调试端口，找到游戏页面，接上去
async function connectPage(port, pageUrl) {
  for (const deadline = Date.now() + 30_000; Date.now() < deadline; ) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = targets.find((target) => target.type === "page" && target.url.startsWith(pageUrl.origin));
      if (page) return new CdpClient(page.webSocketDebuggerUrl);
    } catch {
      // 浏览器还没起来
    }
    await sleep(300);
  }
  throw new Error("浏览器的调试端口半分钟都没开");
}

// 等游戏把世界搭好、车能开了
export async function waitForGame(client) {
  let lastState = null;
  for (const deadline = Date.now() + LOAD_TIMEOUT_MS; Date.now() < deadline; ) {
    const state = await client.evaluate(`(() => {
      const api = window.__icefield;
      if (!api) return { ready: false, status: document.getElementById("loaderStatus")?.textContent || "" };
      return { ready: api.state === "drive", error: document.querySelector(".error, #fatal")?.textContent ?? null, status: document.getElementById("loaderStatus")?.textContent || "" };
    })()`);
    lastState = state;
    if (state.error) throw new Error(`游戏没加载起来：${state.error}`);
    if (state.ready) return;
    await sleep(1000);
  }
  throw new Error(`游戏三分钟都没加载完${lastState && lastState.status ? `（${lastState.status}）` : ""}${client.errors && client.errors.length ? "：\n" + [...new Set(client.errors)].slice(-8).join("\n") : ""}`);
}

// 整个流程：起服务（需要的话）→ 开浏览器 → 等游戏 → 做事 → 收拾。
// options：{ query: "?skipintro&explore", headed: false, baseUrl: null, width: 1280, height: 720 }
export async function withGame(options, work) {
  const browserPath = findBrowser();
  if (!browserPath) throw new Error("没找到 Chrome 或 Edge。装一个，或者用环境变量 BROWSER_PATH 指出浏览器的位置");
  const server = options.baseUrl ? null : await startServer();
  const base = options.baseUrl ?? server.url;
  const pageUrl = `${base}${base.includes("?") ? "&" : "?"}${(options.query ?? "skipintro&explore").replace(/^\?/, "")}`;
  const debugPort = await freePort();
  const profile = mkdtempSync(join(tmpdir(), "frozen-horizon-tools-"));
  const browser = spawn(
    browserPath,
    [
      ...(options.headed ? [] : ["--headless=new"]),
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--enable-unsafe-swiftshader", // 没有显卡的无界面浏览器用软件渲染画 WebGL
      `--window-size=${options.width ?? 1280},${options.height ?? 720}`,
      "--autoplay-policy=no-user-gesture-required",
      pageUrl,
    ],
    { stdio: "ignore", windowsHide: true }
  );
  let client = null;
  try {
    client = await connectPage(debugPort, new URL(pageUrl));
    await client.opened;
    (await client.send("Runtime.enable"), await client.send("Log.enable"));
    await waitForGame(client);
    const facts = await client.evaluate(`(() => {
      const api = window.__icefield;
      const canvas = document.getElementById("webgl");
      const info = api.renderer;
      return {
        software: !!api.isSoftware,
        renderer: typeof info === "string" ? info : info?.renderer ?? info?.name ?? null,
        viewport: [innerWidth, innerHeight],
        canvas: canvas ? [canvas.width, canvas.height] : null,
      };
    })()`);
    return await work(client, { ...facts, pageUrl, browserPath });
  } finally {
    client?.close();
    stopProcess(browser);
    if (server) {
      stopProcess(server.child);
      try {
        rmSync(server.savesDir, { recursive: true, force: true });
      } catch {}
    }
    // 浏览器退出后才会放开它的配置文件夹，稍等一下再删
    for (let i = 0; i < 10; i++) {
      try {
        rmSync(profile, { recursive: true, force: true });
        break;
      } catch {
        await sleep(500);
      }
    }
  }
}

// 页面里的报错，去掉浏览器自己找网站图标那种无关的
export function pageErrors(client) {
  return [...new Set(client.errors)].filter((text) => !/favicon/i.test(text)).map((text) => text.split("\n")[0]);
}
