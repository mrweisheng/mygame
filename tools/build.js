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

function readFragment(f) {
  const text = fs.readFileSync(path.join(JS_DIR, f.file), 'utf8');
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

async function build({ minify = false } = {}) {
  const template = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  let script = wrapIife(assembleBody());
  if (minify) script = await minifyScript(script);
  const html = template
    .replace('/*__STYLES__*/', () => buildCss())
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

module.exports = { ROOT, SRC, JS_DIR, ASSETS, DIST, OUTPUT_NAME, FRAGMENTS, PAGES, readFragment, assembleBody, wrapIife, minifyScript, buildAssets, buildCss, build, buildPage };

if (require.main === module) {
  const minify = process.argv.includes('--minify');
  build({ minify })
    .then(({ html }) => {
      fs.mkdirSync(DIST, { recursive: true });
      const size = (text) => `${(Buffer.byteLength(text) / 1048576).toFixed(1)} MB`;
      const out = path.join(DIST, OUTPUT_NAME);
      fs.writeFileSync(out, html);
      console.log(`已生成 ${out}（${minify ? '压缩版' : '开发版'}，${size(html)}）`);
      for (const page of PAGES) {
        const pageOut = path.join(DIST, page.out);
        fs.writeFileSync(pageOut, buildPage(page));
        console.log(`已生成 ${pageOut}`);
      }
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
