// 一次性拆分：原版 HTML → 源码模板、样式、代码分片、资源文件。
// 可以重复运行，每次都从原版重新生成，不会改动原版。
// 用法：npm run extract
const fs = require('fs');
const path = require('path');
const { ROOT, readOriginal, parseOriginal, parseToplevel } = require('./lib/original');
const FRAGMENTS = require('./fragments');
const { JS_DIR, readFragment } = require('./build');

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

const html = readOriginal();
const { css, assetJson, script, shell } = parseOriginal(html);
const { body, bodyEnd } = parseToplevel(script);

// 只重写原版分片；后加的新分片（没有语句范围的）保持不动。
const ranged = FRAGMENTS.filter(FRAGMENTS.isOriginal);
let expect = 0;
for (const f of ranged) {
  if (f.from !== expect) throw new Error(`分片 ${f.file} 的起点是 ${f.from}，应为 ${expect}`);
  expect = f.to;
}
if (expect !== body.length) throw new Error(`分片终点是 ${expect}，顶层语句共 ${body.length}`);

// 1. 资源文件
const assets = JSON.parse(assetJson);
let assetCount = 0;
for (const [key, uri] of Object.entries(assets)) {
  const m = /^data:([^;,]*)(;[^,]*)?,(.*)$/s.exec(uri);
  if (!m || !/;base64/.test(m[2])) throw new Error('资源不是 base64：' + key);
  write(path.join(ROOT, 'assets', key.replace(/^\.\/assets\//, '')), Buffer.from(m[3], 'base64'));
  assetCount++;
}

// 2. 字体：从样式里的 data URI 取出成文件
const fonts = [];
const cssOut = css.replace(/@font-face\s*\{([^}]*)\}/g, (block, inner) => {
  const family = /font-family:\s*["']([^"']+)["']/.exec(inner)[1];
  const weight = /font-weight:\s*([^;]+);/.exec(inner)[1].trim().replace(/\s+/g, '-');
  const dm = /url\(["']data:font\/woff2;base64,([^"']+)["']\)/.exec(inner);
  if (!dm) throw new Error('字体不是内嵌的 woff2：' + family);
  const name = `${family.toLowerCase().replace(/\s+/g, '-')}-${weight}.woff2`;
  write(path.join(ROOT, 'assets', 'fonts', name), Buffer.from(dm[1], 'base64'));
  fonts.push(name);
  return block.replace(dm[0], `url("../assets/fonts/${name}")`);
});

// 3. 代码分片：每片从自己第一条语句的开头，切到下一片第一条语句的开头
for (const f of ranged) {  const text = script.slice(body[f.from].start, f.to < body.length ? body[f.to].start : bodyEnd);
  const banner =
    f.kind === 'vendor'
      ? `// [第三方库] ${f.title}。由原版原样提取；tools/rename.js 会把用到的顶层名字换成官方名字，其余不要手改。\n`
      : `// [游戏代码] ${f.title}\n`;
  write(path.join(JS_DIR, f.file), banner + text);
}

// 4. 模板与样式
write(path.join(ROOT, 'src', 'index.html'), shell);
write(path.join(ROOT, 'src', 'styles.css'), cssOut);

// 5. 自检：只比较原版分片
const originalBody = script.slice(body[0].start, bodyEnd);
const rebuilt = ranged.map((f) => readFragment(f)).join('');
if (rebuilt !== originalBody) {
  let i = 0;
  while (rebuilt[i] === originalBody[i]) i++;
  throw new Error(`分片拼接结果与原版不一致，首次不同在偏移 ${i}`);
}
const parser = require('@babel/parser');
for (const f of ranged) {
  parser.parse(fs.readFileSync(path.join(JS_DIR, f.file), 'utf8'), { sourceType: 'script' });
}

const gameBytes = FRAGMENTS.filter((f) => f.kind === 'game')
  .map((f) => fs.statSync(path.join(JS_DIR, f.file)).size).reduce((a, b) => a + b, 0);
console.log(`资源 ${assetCount} 个，字体 ${fonts.length} 个，代码分片 ${ranged.length} 个`);
console.log(`游戏代码分片合计 ${(gameBytes / 1024).toFixed(0)} KB（未格式化）`);
console.log('自检通过：分片逐字符拼接等于原版脚本，每个分片都能独立解析');
