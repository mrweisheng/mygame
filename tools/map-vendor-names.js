// 生成「短变量名 → 官方名字」的映射表 tools/vendor-names.json。
// 只收录游戏代码分片实际引用、定义在第三方库分片里的名字。
//
// Three.js 核心：类和函数按「原型方法名集合 + 静态属性名集合 + 参数个数」的指纹，
// 与 three@0.169.0 的导出做顺序对齐，自动匹配。数值相同的常量没法靠指纹区分，
// 所以常量全部走手工表，并断言两边数值相等。
// 官方插件：全部手工表，类比对方法名集合，函数比对源码里的字符串。
//
// 用法：node tools/map-vendor-names.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const t = require('@babel/types');
const { ROOT, readOriginal, parseOriginal, parseToplevel } = require('./lib/original');
const FRAGMENTS = require('./fragments');

const THREE_DIR = path.join(ROOT, 'node_modules', 'three');

// 手工确认的名字。每一条都由使用场合确定，并经过数值或方法名集合的断言。
const MANUAL_CORE = {
  // 类和函数：自动对齐没对上的，按使用场合确认
  se: 'Color', // new se(r, g, b)
  pt: 'ShaderMaterial', // new pt({ uniforms, vertexShader, fragmentShader })，定义里 isShaderMaterial
  xi: 'PMREMGenerator', // new xi(renderer)，定义里 _pingPongRenderTarget、_lodPlanes
  za: 'WebGLRenderer', // tn = new za({ canvas, antialias, ... })
  ka: 'Scene', // St = new ka()
  oo: 'MathUtils', // oo.degToRad / oo.radToDeg
  Nr: 'LatheGeometry', // new Nr(points, segments)
  // 数值相同的常量没法靠指纹区分，全部按使用场合确认
  cd: 'NormalBlending', // 粒子材质的默认 blending
  zr: 'AdditiveBlending', // blending: zr
  en: 'DoubleSide', // side: en
  ih: 'PCFSoftShadowMap', // renderer.shadowMap.type = ih
  As: 'ACESFilmicToneMapping', // renderer.toneMapping = As
  Ct: 'HalfFloatType', // 渲染目标的 type
  on: 'RGBAFormat', // 渲染目标的 format
  _t: 'LinearFilter', // 渲染目标的 minFilter / magFilter
  bi: 'DynamicDrawUsage', // attribute.setUsage(bi)
  Jn: 'RepeatWrapping', // wrapS = wrapT = Jn
  An: 'ClampToEdgeWrapping', // wrapS = wrapT = An
  ji: 'EquirectangularReflectionMapping', // texture.mapping = ji
  Ot: 'SRGBColorSpace', // renderer.outputColorSpace = Ot；贴图的 colorSpace
  Vt: 'NoColorSpace', // 贴图的 colorSpace
};

const MANUAL_ADDONS = {
  ho: 'RoundedBoxGeometry', // 030 分片，class extends BoxGeometry
  Nd: 'mergeGeometries', // 020 分片，BufferGeometryUtils
  vo: 'RGBELoader', // 060 分片，new vo().loadAsync(...)
  yo: 'EffectComposer', // 080 分片
  Mo: 'RenderPass',
  Wr: 'UnrealBloomPass',
  bo: 'OutputPass',
  Vr: 'ShaderPass',
};

// 官方插件的源码位置，用来校验手工表
const ADDON_SOURCE = {
  RoundedBoxGeometry: 'examples/jsm/geometries/RoundedBoxGeometry.js',
  mergeGeometries: 'examples/jsm/utils/BufferGeometryUtils.js',
  RGBELoader: 'examples/jsm/loaders/RGBELoader.js',
  EffectComposer: 'examples/jsm/postprocessing/EffectComposer.js',
  RenderPass: 'examples/jsm/postprocessing/RenderPass.js',
  UnrealBloomPass: 'examples/jsm/postprocessing/UnrealBloomPass.js',
  OutputPass: 'examples/jsm/postprocessing/OutputPass.js',
  ShaderPass: 'examples/jsm/postprocessing/ShaderPass.js',
};

function literals(text) {
  const out = new Set();
  const re = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
  let m;
  while ((m = re.exec(text))) out.add(m[1] ?? m[2] ?? m[3]);
  return out;
}

function fnSignature(v) {
  if (typeof v !== 'function') return null;
  const proto = v.prototype;
  const protoOwn = proto ? Object.getOwnPropertyNames(proto).filter((n) => n !== 'constructor').sort() : [];
  const staticOwn = Object.getOwnPropertyNames(v)
    .filter((n) => !['length', 'name', 'prototype', 'arguments', 'caller'].includes(n))
    .sort();
  return { arity: v.length, protoOwn, staticOwn };
}

const sameFn = (a, b) => {
  const x = fnSignature(a), y = fnSignature(b);
  return !!x && !!y && x.arity === y.arity && x.protoOwn.join('|') === y.protoOwn.join('|') && x.staticOwn.join('|') === y.staticOwn.join('|');
};

// 某个分片范围内的顶层声明，按出现顺序
function topLevelDeclarations(text) {
  const ast = parser.parse(text, { sourceType: 'script' });
  const out = [];
  const seen = new Set();
  const add = (node, id) => {
    if (!t.isIdentifier(id) || seen.has(id.name)) return;
    seen.add(id.name);
    out.push({ name: id.name, text: text.slice(node.start, node.end) });
  };
  for (const s of ast.program.body) {
    if (t.isVariableDeclaration(s)) for (const d of s.declarations) add(d, d.id);
    else if ((t.isClassDeclaration(s) || t.isFunctionDeclaration(s)) && s.id) add(s, s.id);
  }
  return out;
}

// 分片里被引用、但不是分片内局部变量的名字 → 用到的文件
function freeNames(file) {
  const ast = parser.parse(fs.readFileSync(path.join(ROOT, 'src', 'js', file), 'utf8'), { sourceType: 'script' });
  const used = new Map();
  traverse(ast, {
    ReferencedIdentifier(p) {
      if (p.scope.getBinding(p.node.name)) return;
      used.set(p.node.name, (used.get(p.node.name) || new Set()).add(file));
    },
  });
  return used;
}

(async () => {
  const { script } = parseOriginal(readOriginal());
  const { body, bodyEnd } = parseToplevel(script);
  const slice = (f) => script.slice(body[f.from].start, f.to < body.length ? body[f.to].start : bodyEnd);
  const core = FRAGMENTS.find((f) => f.file === '010-three-core.js');
  const coreText = slice(core);
  const vendorText = FRAGMENTS.filter((f) => f.kind === 'vendor').map((f) => slice(f)).join('\n');

  // 1. 游戏代码引用的所有外部名字
  const used = new Map();
  for (const f of FRAGMENTS) if (f.kind === 'game') for (const [name, files] of freeNames(f.file)) used.set(name, (used.get(name) || new Set()).add(f.file));

  // 2. 在沙箱里执行全部第三方库代码，拿到值
  const vendorDecls = topLevelDeclarations(vendorText);
  const vendorNames = new Set(vendorDecls.map((d) => d.name));
  const sandbox = { console: { log: console.log, warn() {}, error: console.error }, performance, setTimeout, clearTimeout, setInterval, clearInterval, TextDecoder, TextEncoder, URL, Blob };
  const values = vm.runInNewContext(`(function(){${vendorText}\nreturn {${vendorDecls.map((d) => d.name).join(',')}};})()`, sandbox);
  const declOf = new Map(vendorDecls.map((d) => [d.name, d]));

  const problems = [];
  const coreOut = {};
  const addonOut = {};

  // 3. Three.js 核心：类和函数自动对齐
  const coreNames = new Set(topLevelDeclarations(coreText).map((d) => d.name));
  const minified = vendorDecls.filter((d) => coreNames.has(d.name));
  const THREE = await import(pathToFileURL(path.join(THREE_DIR, 'build', 'three.module.js')).href);
  const moduleSrc = fs.readFileSync(path.join(THREE_DIR, 'build', 'three.module.js'), 'utf8');
  const moduleAst = parser.parse(moduleSrc, { sourceType: 'module' });
  const exported = new Set();
  for (const s of moduleAst.program.body) if (t.isExportNamedDeclaration(s) && !s.declaration) for (const sp of s.specifiers) exported.add(sp.exported.name);
  const official = [];
  const declared = new Set();
  for (const s of moduleAst.program.body) {
    const add = (node, id) => {
      if (!t.isIdentifier(id) || declared.has(id.name) || !exported.has(id.name)) return;
      declared.add(id.name);
      official.push({ name: id.name, text: moduleSrc.slice(node.start, node.end), value: THREE[id.name] });
    };
    if (t.isVariableDeclaration(s)) for (const v of s.declarations) add(v, v.id);
    else if (t.isClassDeclaration(s) || t.isFunctionDeclaration(s)) add(s, s.id);
  }

  const isFn = (d) => typeof d.value === 'function';
  const sigKey = (d) => {
    const s = fnSignature(d.value);
    return s ? s.arity + '|' + s.protoOwn.join(',') + '|' + s.staticOwn.join(',') : '';
  };
  const coreDeclSet = coreNames;
  const A = minified.map((d) => ({ ...d, value: values[d.name], sig: sigKey({ value: values[d.name] }), lits: literals(d.text) }));
  const B = official.map((d) => ({ ...d, sig: sigKey(d), lits: literals(d.text) }));
  const compatible = (a, b) => a.sig !== '' && a.sig === b.sig && [...a.lits].every((x) => b.lits.has(x));
  const n = A.length, m = B.length;
  const dp = new Int32Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    dp[i * (m + 1) + j] = compatible(A[i], B[j]) ? dp[(i + 1) * (m + 1) + j + 1] + 1 : Math.max(dp[(i + 1) * (m + 1) + j], dp[i * (m + 1) + j + 1]);
  }
  const matched = new Map();
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (compatible(A[i], B[j])) { matched.set(A[i].name, B[j].name); i++; j++; }
    else if (dp[(i + 1) * (m + 1) + j] >= dp[i * (m + 1) + j + 1]) i++;
    else j++;
  }

  for (const [name, files] of [...used].sort()) {
    if (!coreDeclSet.has(name)) continue;
    const where = [...files].map((f) => f.slice(0, 3)).join('/');
    if (matched.has(name)) {
      if (!sameFn(values[name], THREE[matched.get(name)])) problems.push(`${name} → ${matched.get(name)}：自动匹配后方法名集合不一致`);
      coreOut[name] = matched.get(name);
    } else if (MANUAL_CORE[name]) {
      const officialName = MANUAL_CORE[name];
      const a = values[name], b = THREE[officialName];
      if (b === undefined) problems.push(`${name} → ${officialName}：官方没有这个导出`);
      else if (typeof b === 'function') { if (!sameFn(a, b)) problems.push(`${name} → ${officialName}：方法名集合不一致`); }
      else if (b !== null && typeof b === 'object') {
        // MathUtils 这类对象常量：比较键名，函数比参数个数，原始值比数值
        const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
        const bad = ka.join('|') !== kb.join('|') || ka.some((k) => (typeof a[k] === 'function' ? a[k].length !== b[k].length : a[k] !== b[k]));
        if (bad) problems.push(`${name} → ${officialName}：对象内容不一致`);
      } else if (a !== b) problems.push(`${name} → ${officialName}：数值不等（${String(a)} 对 ${String(b)}）`);
      coreOut[name] = officialName;
    } else {
      problems.push(`${name} 没有匹配到官方名字（用于 ${where}，定义：${declOf.get(name).text.slice(0, 70)}）`);
    }
  }

  // 4. 官方插件
  for (const [name, files] of [...used].sort()) {
    if (coreOut[name] || coreDeclSet.has(name)) continue;
    if (!vendorNames.has(name)) continue; // 不是第三方库里的名字
    const officialName = MANUAL_ADDONS[name];
    const where = [...files].map((f) => f.slice(0, 3)).join('/');
    if (!officialName) { problems.push(`${name} 是第三方库里的名字但没有手工映射（用于 ${where}，定义：${declOf.get(name).text.slice(0, 70)}）`); continue; }
    const mod = await import(pathToFileURL(path.join(THREE_DIR, ADDON_SOURCE[officialName])).href);
    const b = mod[officialName];
    if (b === undefined) problems.push(`${name} → ${officialName}：官方插件没有这个导出`);
    else if (typeof b === 'function' && b.prototype && Object.getOwnPropertyNames(b.prototype).length > 1) {
      if (!sameFn(values[name], b)) problems.push(`${name} → ${officialName}：方法名集合不一致`);
    } else {
      const src = fs.readFileSync(path.join(THREE_DIR, ADDON_SOURCE[officialName]), 'utf8');
      const missing = [...literals(declOf.get(name).text)].filter((x) => !src.includes(x));
      if (missing.length) problems.push(`${name} → ${officialName}：定义里的字符串在官方源码里找不到：${missing.slice(0, 3).join(' | ')}`);
    }
    addonOut[name] = officialName;
  }

  if (problems.length) {
    console.error('映射有问题：\n' + problems.map((p) => '  - ' + p).join('\n'));
    process.exit(1);
  }
  fs.writeFileSync(path.join(ROOT, 'tools', 'vendor-names.json'), JSON.stringify({ core: coreOut, addons: addonOut }, null, 2) + '\n');
  console.log(`Three.js 核心 ${Object.keys(coreOut).length} 个（自动 ${Object.keys(coreOut).filter((k) => matched.has(k)).length}，手工 ${Object.keys(coreOut).filter((k) => !matched.has(k)).length}），官方插件 ${Object.keys(addonOut).length} 个`);
  console.log('全部通过数值或方法名集合的断言');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
