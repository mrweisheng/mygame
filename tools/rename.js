// 把 tools/vendor-names.json（Three.js 官方名字）和 tools/game-names.js（游戏自己的名字）
// 应用到代码分片。
//
// 改名用语法树完成，按作用域解析：只改顶层声明和指向它们的引用，同名的局部变量不受影响。
//  - 第三方库分片：只把游戏代码用到的那些顶层名字换成官方名字，其余保持压缩后的样子。
//    改完之后整份脚本仍然是原版的「纯改名版」，所以 `npm run verify` 能做严格的逐字节比对。
//  - 游戏代码分片：全部换成有意义的名字，并用 Prettier 重新排版。
//
// 用法：node tools/rename.js   （之后跑 npm run verify 和 npm run build）
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const generate = require('@babel/generator').default;
const t = require('@babel/types');
const prettier = require('prettier');
const { ROOT, readOriginal, parseOriginal } = require('./lib/original');
const FRAGMENTS = require('./fragments');
const { JS_DIR } = require('./build');

const vendor = require('./vendor-names.json');
const GAME_NAMES = require('./game-names');
const VENDOR_NAMES = { ...vendor.core, ...vendor.addons };
const ALL_NAMES = { ...VENDOR_NAMES, ...GAME_NAMES };

const PRETTIER = { parser: 'babel', printWidth: 120, tabWidth: 2, semi: true, singleQuote: false, trailingComma: 'es5', arrowParens: 'always', endOfLine: 'lf' };

// 浏览器里的全局名字，新名字不能撞上
const BROWSER_GLOBALS = new Set(
  'window document location navigator screen history name top self parent status length origin event frames closed opener external innerWidth innerHeight outerWidth outerHeight scrollX scrollY pageXOffset pageYOffset screenLeft screenTop console performance crypto caches localStorage sessionStorage indexedDB requestAnimationFrame cancelAnimationFrame requestIdleCallback cancelIdleCallback matchMedia getComputedStyle alert confirm prompt fetch setTimeout clearTimeout setInterval clearInterval queueMicrotask structuredClone atob btoa createImageBitmap visualViewport speechSynthesis AudioContext Image OffscreenCanvas DOMParser XMLSerializer URL URLSearchParams Blob File FileReader FontFace CanvasRenderingContext2D ImageData Event Error Promise Map Set WeakMap WeakSet Symbol'.split(/\s+/),
);

function isPropertyNameOrLabel(p) {
  const parent = p.parent;
  if (!parent) return false;
  if ((t.isObjectProperty(parent) || t.isObjectMethod(parent) || t.isClassMethod(parent) || t.isClassProperty(parent)) && parent.key === p.node && !parent.computed) return true;
  if (t.isMemberExpression(parent) && parent.property === p.node && !parent.computed) return true;
  if ((t.isLabeledStatement(parent) || t.isBreakStatement(parent) || t.isContinueStatement(parent)) && parent.label === p.node) return true;
  return false;
}

function topLevelBindingNames(ast) {
  const names = new Set();
  for (const s of ast.program.body) {
    if (t.isVariableDeclaration(s)) {
      for (const d of s.declarations) if (t.isIdentifier(d.id)) names.add(d.id.name);
    } else if ((t.isClassDeclaration(s) || t.isFunctionDeclaration(s)) && s.id) {
      names.add(s.id.name);
    }
  }
  return names;
}

// 原脚本里所有「当变量用」的名字：声明和引用。属性名、方法名不算。
function collectVariableNames(script) {
  const names = new Set();
  traverse(parser.parse(script, { sourceType: 'script' }), {
    Identifier(p) {
      if (isPropertyNameOrLabel(p)) return;
      names.add(p.node.name);
    },
  });
  return names;
}

// 对一段代码做改名，返回改完的代码。声明在本段里的名字和引用的别处定义的名字都处理。
async function applyRenames(code, map, format, label = '代码') {
  const ast = parser.parse(code, { sourceType: 'script' });
  let programPath = null;
  traverse(ast, { Program(p) { programPath = p; p.stop(); } });

  // 1. 本段声明的顶层名字：用作用域改名，声明和所有引用一起改
  const declared = topLevelBindingNames(ast);
  let renamedDeclarations = 0;
  for (const [oldName, newName] of Object.entries(map)) {
    if (!declared.has(oldName)) continue;
    if (!programPath.scope.getBinding(oldName)) throw new Error(`${label}: 找不到 ${oldName} 的绑定`);
    programPath.scope.rename(oldName, newName);
    const after = programPath.scope.getBinding(newName);
    if (!after || after.identifier.name !== newName || programPath.scope.getBinding(oldName)) {
      throw new Error(`${label}: ${oldName} → ${newName} 改名后名字不对（可能撞名）`);
    }
    renamedDeclarations++;
  }

  // 2. 引用的、在别的分片里定义的名字：按「本地没有绑定」来识别
  let renamedReferences = 0;
  traverse(ast, {
    Identifier(p) {
      const name = p.node.name;
      if (!map[name] || p.scope.getBinding(name) || isPropertyNameOrLabel(p)) return;
      const parent = p.parent;
      if (t.isObjectProperty(parent) && parent.shorthand && parent.key === p.node) {
        // { x } 这种简写：变量名变了，属性名保持原样，展开成 { x: newX }
        parent.shorthand = false;
        parent.key = t.identifier(name);
        parent.value = p.node;
      }
      p.node.name = map[name];
      renamedReferences++;
    },
  });

  const printed = generate(ast, { comments: true, jsescOption: { minimal: true }, ...format.generate }).code;
  const out = await format.pretty(printed);
  if (typeof out !== 'string' || out.length < printed.length / 3) throw new Error(`${label}: 格式化结果不对`);
  return { code: out, renamedDeclarations, renamedReferences };
}

const GAME_FORMAT = {
  generate: { compact: false, retainLines: false },
  pretty: (code) => prettier.format(code, PRETTIER),
};
const VENDOR_FORMAT = {
  generate: { compact: true, minified: true, comments: false },
  pretty: async (code) => code,
};

async function renameFragment(f) {
  const file = path.join(JS_DIR, f.file);
  const text = fs.readFileSync(file, 'utf8');
  const banner = text.slice(0, text.indexOf('\n') + 1);
  const vendor = f.kind === 'vendor';
  const r = await applyRenames(text.slice(banner.length), vendor ? VENDOR_NAMES : ALL_NAMES, vendor ? VENDOR_FORMAT : GAME_FORMAT, f.file);
  fs.writeFileSync(file, banner + r.code);
  return r;
}

async function main() {
  if (require.main !== module) return;
  const { script } = parseOriginal(readOriginal());
  const used = collectVariableNames(script);

  // 新名字必须唯一，且不能和原脚本里的变量名、浏览器全局重名
  const problems = [];
  const seenNew = new Map();
  for (const [oldName, newName] of Object.entries(ALL_NAMES)) {
    if (seenNew.has(newName)) problems.push(`${newName} 被 ${seenNew.get(newName)} 和 ${oldName} 同时使用`);
    seenNew.set(newName, oldName);
    if (used.has(newName)) problems.push(`新名字 ${newName}（原 ${oldName}）在原脚本里已经出现过`);
    if (BROWSER_GLOBALS.has(newName)) problems.push(`新名字 ${newName}（原 ${oldName}）是浏览器全局名字`);
  }
  if (problems.length) {
    console.error('名字有冲突，什么都没改：\n' + problems.map((p) => '  - ' + p).join('\n'));
    process.exit(1);
  }

  // 只处理原版分片；新分片里的名字是自己起的，不能按旧名字映射去改。
  for (const f of FRAGMENTS.filter(FRAGMENTS.isOriginal)) {
    const r = await renameFragment(f, f.kind === 'vendor' ? VENDOR_NAMES : ALL_NAMES, f.kind === 'vendor' ? VENDOR_FORMAT : GAME_FORMAT);
    console.log(`${f.file.padEnd(34)} 声明改名 ${String(r.renamedDeclarations).padStart(3)}，引用改名 ${String(r.renamedReferences).padStart(4)}`);
  }
  console.log('\n改名完成。接着跑 npm run verify 和 npm run build');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

module.exports = { applyRenames, VENDOR_NAMES, ALL_NAMES, VENDOR_FORMAT, GAME_FORMAT, topLevelBindingNames };
