// 用 Prettier 把游戏代码分片（原版的游戏分片和后加的新分片）格式化成可读的代码。第三方库分片不动。
// 格式化只改排版，不改语义；跑完后用 `npm run verify` 确认。
// 用法：node tools/format-game.js
const fs = require('fs');
const path = require('path');
const prettier = require('prettier');
const { JS_DIR, FRAGMENTS } = require('./build');

const OPTIONS = {
  parser: 'babel',
  printWidth: 120,
  tabWidth: 2,
  semi: true,
  singleQuote: false,
  trailingComma: 'es5',
  arrowParens: 'always',
  endOfLine: 'lf',
};

(async () => {
  let totalLines = 0;
  for (const f of FRAGMENTS) {
    if (f.kind === 'vendor') continue;
    const file = path.join(JS_DIR, f.file);
    const text = fs.readFileSync(file, 'utf8');
    const nl = text.indexOf('\n');
    const banner = text.slice(0, nl + 1);
    const code = text.slice(nl + 1);
    const out = await prettier.format(code, OPTIONS);
    if (typeof out !== 'string') throw new Error('格式化结果不是文本：' + f.file);
    fs.writeFileSync(file, banner + out);
    const lines = out.split('\n').length;
    totalLines += lines;
    console.log(`${f.file.padEnd(34)} ${String(lines).padStart(5)} 行`);
  }
  console.log(`共 ${totalLines} 行`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
