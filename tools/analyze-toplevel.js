// 列出游戏脚本 IIFE 内的顶层语句，用来决定分片边界。
// 用法：node tools/analyze-toplevel.js [起始偏移] [结束偏移]
const { readOriginal, parseOriginal, parseToplevel, definedNames, fingerprints } = require('./lib/original');

const [fromArg, toArg] = process.argv.slice(2);
const from = Number.isFinite(+fromArg) ? +fromArg : 0;
const to = Number.isFinite(+toArg) ? +toArg : Infinity;

const { script } = parseOriginal(readOriginal());
const { body } = parseToplevel(script);

console.log(`脚本长度 ${script.length}，顶层语句 ${body.length} 条`);
const threeEnd = script.indexOf('window.__THREE__="169");');
console.log(`Three.js 核心结束于偏移 ${threeEnd}`);

for (let i = 0; i < body.length; i++) {
  const s = body[i];
  if (s.end < from || s.start > to) continue;
  const text = script.slice(s.start, s.end);
  const names = definedNames(s).join(',');
  const fp = fingerprints(text);
  const marks = fp.isMarks.length ? ' is:' + fp.isMarks.slice(0, 4).join('/') : '';
  const msgs = fp.threeMsgs.length ? ' msg:' + fp.threeMsgs.slice(0, 2).join(' | ') : '';
  console.log(
    `${String(i).padStart(4)} @${String(s.start).padStart(6)} len ${String(text.length).padStart(6)} ` +
    `${s.type.padEnd(22)} ${names.slice(0, 28).padEnd(28)} ${JSON.stringify(text.slice(0, 46))}${marks}${msgs}`,
  );
}
