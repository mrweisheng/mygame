// 等价校验：确认原版的部分没有被改坏。四项都通过才算过。
//   1. 样式和资源表与原版一致。
//   2. 第三方库分片不允许有手工改动：必须正好等于「原版对应片段 + tools/rename.js 的机械改名」。
//   3. 原版分片拼起来的脚本和原版脚本结构等价：所有变量按作用域统一重新编号后，打印结果逐字节相同。
//      不能用「压缩后比对」，因为压缩器会根据变量名长短决定要不要内联常量，改过名字之后结果必然不同。
//      规范化时还会拆掉 if/循环体上多余的单语句块：Babel 打印 `if(a) if(b) x; else y; else z;`
//      会自动补大括号，语义不变，不算差异。另有一项自检，确认比对确实能发现真正的改动。
//   4. 新分片：能解析，第一行是说明注释，顶层声明的名字不和原版分片、其它新分片重复。
//      新分片只允许「重新赋值」老函数来挂接（见 212-save-system.js），不允许重新声明。
// 老分片真的要改时（比如阶段 2 换地形），把它从「原版分片」里移出来：去掉 from/to，kind 改成 new，
// 之后它由基线截图比对来保证（见 baseline/README.md）。
// 用法：npm run verify
const parser = require('@babel/parser');
const fs = require('fs');
const path = require('path');
const t = require('@babel/types');
const { readOriginal, parseOriginal, parseToplevel } = require('./lib/original');
const { FRAGMENTS, JS_DIR, readFragment, assembleBody, wrapIife, buildCss, buildAssets } = require('./build');
const { applyRenames, VENDOR_NAMES, VENDOR_FORMAT } = require('./rename');
const { canonicalize } = require('./canonicalize');

function firstDiff(a, b) {
  let i = 0;
  while (a[i] === b[i]) i++;
  return i;
}

// 顶层语句里声明的名字
function declaredNames(statements) {
  const names = new Set();
  for (const s of statements) {
    if (t.isVariableDeclaration(s)) {
      for (const d of s.declarations) for (const id of Object.values(t.getBindingIdentifiers(d.id))) names.add(id.name);
    } else if ((t.isClassDeclaration(s) || t.isFunctionDeclaration(s)) && s.id) {
      names.add(s.id.name);
    }
  }
  return names;
}

// 自检：故意把原版里的一个数值改掉，比对必须能发现。只改内存里的副本，不碰任何文件。
function selfCheck(original) {
  const needle = 'toneMappingExposure=.67';
  if (!original.includes(needle)) throw new Error('自检用的代码片段没找到：' + needle);
  const mutated = original.replace(needle, 'toneMappingExposure=.68');
  const detected = canonicalize(mutated).code !== canonicalize(original).code;
  if (!detected) throw new Error('自检失败：数值被改动了，比对却没发现');
  console.log('通过：自检——故意改一个数值，比对能发现');
}

function checkShellParts({ css, assetJson }) {
  const problems = [];
  if (buildCss() !== css) problems.push(`样式首次不同在第 ${firstDiff(buildCss(), css)} 个字符`);
  const a = JSON.parse(assetJson);
  const b = buildAssets();
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[k] !== b[k]) problems.push('资源不一致：' + k);
  return problems;
}

// 第三方库分片不允许有手工改动：必须正好等于「原版对应片段 + tools/rename.js 的机械改名」。
async function checkVendorFragments(original) {
  const { body, bodyEnd } = parseToplevel(original);
  const problems = [];
  for (const f of FRAGMENTS.filter((x) => x.kind === 'vendor')) {
    const slice = original.slice(body[f.from].start, f.to < body.length ? body[f.to].start : bodyEnd);
    const expected = await applyRenames(slice, VENDOR_NAMES, VENDOR_FORMAT, f.file);
    if (readFragment(f) !== expected.code) problems.push('第三方库分片有改名之外的改动：' + f.file);
  }
  return problems;
}

function checkNewFragments() {
  const problems = [];
  const added = FRAGMENTS.filter((f) => !FRAGMENTS.isOriginal(f));
  if (!added.length) return problems;
  // 原版分片在 IIFE 里声明的顶层名字
  const originalPart = parser.parse(wrapIife(assembleBody({ originalOnly: true })), { sourceType: 'script' });
  const taken = declaredNames(originalPart.program.body[0].expression.callee.body.body);
  const owners = new Map();
  for (const f of added) {
    const raw = fs.readFileSync(path.join(JS_DIR, f.file), 'utf8');
    if (!raw.startsWith('//')) problems.push('新分片第一行必须是说明注释：' + f.file);
    const ast = parser.parse(raw.slice(raw.indexOf('\n') + 1), { sourceType: 'script' });
    for (const name of declaredNames(ast.program.body)) {
      if (taken.has(name)) problems.push(`${f.file} 重新声明了已经存在的名字 ${name}（挂接老函数请用重新赋值）`);
      if (owners.has(name)) problems.push(`${f.file} 和 ${owners.get(name)} 都声明了 ${name}`);
      owners.set(name, f.file);
      taken.add(name);
    }
  }
  return problems;
}

(async () => {
  const parsed = parseOriginal(readOriginal());
  const fail = (lines) => {
    console.error('不通过：\n' + lines.map((l) => '  - ' + l).join('\n'));
    process.exit(1);
  };

  const shellProblems = checkShellParts(parsed);
  if (shellProblems.length) fail(shellProblems);
  console.log('通过：样式与资源表和原版一致');

  const vendorProblems = await checkVendorFragments(parsed.script);
  if (vendorProblems.length) fail(vendorProblems);
  console.log('通过：第三方库分片与原版对应片段只差名字和打印时自动补的大括号');

  const newProblems = checkNewFragments();
  if (newProblems.length) fail(newProblems);
  const added = FRAGMENTS.filter((f) => !FRAGMENTS.isOriginal(f));
  console.log(added.length ? `通过：${added.length} 个新分片能解析，顶层名字没有和原版重复` : '通过：没有新分片');

  const original = parsed.script;
  const rebuilt = wrapIife(assembleBody({ originalOnly: true }));
  if (original === rebuilt) {
    console.log('通过：原版分片拼出的脚本与原版逐字符相同');
    return;
  }
  selfCheck(original);
  // 规范化会统一编号变量，并拆掉 if/循环体上多余的单语句块（Babel 打印时会自动补这种括号，语义不变）。
  const t0 = Date.now();
  const a = canonicalize(original);
  const b = canonicalize(rebuilt);
  const ms = Date.now() - t0;
  console.log(`规范化：原版 ${a.bindings} 个绑定、拆掉 ${a.unwrapped} 处多余括号；重编 ${b.bindings} 个绑定、拆掉 ${b.unwrapped} 处（用时 ${ms} ms）`);
  if (a.code === b.code) {
    console.log(`通过：原版分片拼出的脚本与原版结构等价，变量统一重新编号后逐字节相同（${(a.code.length / 1024).toFixed(0)} KB）`);
    return;
  }
  const i = firstDiff(a.code, b.code);
  fail([
    `规范化后首次不同在第 ${i} 个字符`,
    '原版：' + a.code.slice(Math.max(0, i - 100), i + 140),
    '重编：' + b.code.slice(Math.max(0, i - 100), i + 140),
  ]);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
