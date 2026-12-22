// 查名字：打印游戏代码分片（含新分片）里某些名字的所有出现位置（定义 + 使用），每处带所在行。
// 用法：node tools/usage.js 名字1 名字2 ...
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const { ROOT } = require('./lib/original');
const FRAGMENTS = require('./fragments');

const names = process.argv.slice(2);
if (!names.length) {
  console.error('用法：node tools/usage.js 名字1 名字2 ...');
  process.exit(1);
}

let total = 0;
for (const f of FRAGMENTS) {
  if (f.kind === 'vendor') continue; // 新分片也要查
  const file = path.join(ROOT, 'src', 'js', f.file);
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split('\n');
  const ast = parser.parse(text, { sourceType: 'script' });
  traverse(ast, {
    Identifier(p) {
      if (!names.includes(p.node.name)) return;
      // 排除对象属性的键、成员访问的属性名、标签
      const parent = p.parent;
      if (parent) {
        if ((parent.type === 'ObjectProperty' || parent.type === 'ObjectMethod') && parent.key === p.node && !parent.computed) return;
        if (parent.type === 'MemberExpression' && parent.property === p.node && !parent.computed) return;
        if (parent.type === 'ClassMethod' || parent.type === 'ClassProperty') if (parent.key === p.node && !parent.computed) return;
      }
      const line = p.node.loc.start.line;
      console.log(`${p.node.name.padEnd(5)} ${f.file.slice(0, 3)}:${String(line).padStart(4)}  ${lines[line - 1].trim().slice(0, 118)}`);
      total++;
    },
  });
}
console.log(`共 ${total} 处`);
