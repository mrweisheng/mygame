// 构建共用：读分片、内联资源。
const fs = require('fs');
const path = require('path');
const { ROOT, mimeFor } = require('./lib/original');
const FRAGMENTS = require('./fragments');

const SRC = path.join(ROOT, 'src');
const JS_DIR = path.join(SRC, 'js');
const ASSETS = path.join(ROOT, 'assets');
const DIST = path.join(ROOT, 'dist');
const OUTPUT_NAME = '白境.html';

function fragmentPath(f) {
  return f.base === 'src' ? path.join(SRC, f.file) : path.join(JS_DIR, f.file);
}

function readFragment(f) {
  const text = fs.readFileSync(fragmentPath(f), 'utf8');
  // 每个分片第一行是说明注释，拼接时去掉。
  const nl = text.indexOf('\n');
  return text.slice(nl + 1);
}

// 按顺序拼接 IIFE 内部代码，并包回 IIFE。
// originalOnly：只拼原版分片，用于等价校验（新分片不在原版里）。
function assembleBody({ originalOnly = false } = {}) {
  return FRAGMENTS.filter((f) => !originalOnly || FRAGMENTS.isOriginal(f)).map((f) => readFragment(f)).join('');
}

function wrapIife(body) {
  return `(()=>{${body}})();`;
}

// toplevel: 连顶层名字也一起压缩。用于等价校验：游戏代码改过名字之后，这样两边才可比。
async function minifyScript(script, { toplevel = false } = {}) {
  const { minify } = require('terser');
  const result = await minify(script, {
    compress: toplevel ? { toplevel: true, passes: 3, reduce_vars: true } : true,
    mangle: toplevel ? { toplevel: true } : true,
    format: { comments: false },
  });
  if (result.error) throw result.error;
  return result.code;
}

// 资源表：键是 ./assets/... 形式的虚拟路径，值是 data URI。
function buildAssets() {
  const out = {};
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (!ent.name.endsWith('.woff2')) {
        const rel = path.relative(ASSETS, full).split(path.sep).join('/');
        out[`./assets/${rel}`] = `data:${mimeFor(full)};base64,${fs.readFileSync(full).toString('base64')}`;
      }
    }
  };
  walk(ASSETS);
  return out;
}

// 把样式里指向本地文件的 url() 换成 data URI。
function buildCss() {
  let css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
  return css.replace(/url\((["']?)([^)"']+)\1\)/g, (whole, quote, ref) => {
    // 只内联指向本地图片、字体文件的引用；SVG 里的 url(#id) 之类保持原样。
    if (ref.startsWith('data:') || !/\.(woff2?|png|jpe?g|webp|hdr)$/i.test(ref)) return whole;
    const file = path.resolve(SRC, ref);
    return `url("data:${mimeFor(file)};base64,${fs.readFileSync(file).toString('base64')}")`;
  });
}

// 新功能样式单独放在 styles-new.css，追加在原版样式之后；原版样式仍单独参与等价校验。
function buildNewCss() {
  const file = path.join(SRC, 'styles-new.css');
  return fs.existsSync(file) ? `\n${fs.readFileSync(file, 'utf8')}` : '';
}

async function build({ minify = false } = {}) {
  const template = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  let script = wrapIife(assembleBody());
  if (minify) script = await minifyScript(script);
  const html = template
    .replace('/*__STYLES__*/', () => buildCss() + buildNewCss())
    .replace('/*__ASSETS__*/', () => `window.__FROZEN_ASSETS=${JSON.stringify(buildAssets())};`)
    .replace('/*__SCRIPT__*/', () => script);
  return { html, script };
}

// 游戏之外的独立页面。模板里用相对路径引用同目录的 css / js，打包时内联成一个文件，由本地小服务一起托管。
const PAGES = [{ template: 'src/audition/index.html', out: '音乐试听.html' }];

function buildPage(page) {
  const dir = path.dirname(path.join(ROOT, page.template));
  const read = (file) => fs.readFileSync(path.join(dir, file), 'utf8');
  return fs
    .readFileSync(path.join(ROOT, page.template), 'utf8')
    .replace(/<link rel="stylesheet" href="\.\/([^"]+)"\s*\/?>/g, (whole, file) => `<style>\n${read(file)}\n</style>`)
    .replace(/<script src="\.\/([^"]+)"><\/script>/g, (whole, file) => `<script>\n${read(file)}\n</script>`);
}

// 把构建结果写到 dist/，并写构建清单。返回 buildId 与体积，给启动器 / 测试用。
async function buildToDisk({ minify = false, distDir = DIST, root = ROOT } = {}) {
  const { html, script } = await build({ minify });
  fs.mkdirSync(distDir, { recursive: true });
  const outputs = [];
  const entry = path.join(distDir, OUTPUT_NAME);
  fs.writeFileSync(entry, html);
  outputs.push(OUTPUT_NAME);
  for (const page of PAGES) {
    const pageOut = path.join(distDir, page.out);
    fs.writeFileSync(pageOut, buildPage(page));
    outputs.push(page.out);
  }
  const auditionSamples = path.join(root, 'src', 'audition', 'samples');
  if (fs.existsSync(auditionSamples)) {
    fs.cpSync(auditionSamples, path.join(distDir, 'audition-samples'), { recursive: true });
  }
  const info = require('./build-info');
  const fingerprint = info.computeSourceFingerprint(root);
  const buildInfo = {
    buildId: fingerprint.slice(0, 16),
    fingerprint,
    builtAt: new Date().toISOString(),
    minify: !!minify,
    scriptBytes: Buffer.byteLength(script),
    htmlBytes: Buffer.byteLength(html),
    outputs,
  };
  info.writeBuildInfo(distDir, buildInfo);
  return { buildId: buildInfo.buildId, ...buildInfo };
}

module.exports = { ROOT, SRC, JS_DIR, ASSETS, DIST, OUTPUT_NAME, FRAGMENTS, PAGES, fragmentPath, readFragment, assembleBody, wrapIife, minifyScript, buildAssets, buildCss, build, buildPage, buildToDisk };

if (require.main === module) {
  const minify = process.argv.includes('--minify');
  buildToDisk({ minify })
    .then((out) => {
      const size = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
      console.log(`已生成 ${path.join(DIST, OUTPUT_NAME)}（${minify ? '压缩版' : '开发版'}，${size(out.htmlBytes)}，buildId ${out.buildId}）`);
      for (const rel of out.outputs.slice(1)) console.log(`已生成 ${path.join(DIST, rel)}`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
