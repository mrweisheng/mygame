// 共用：读取原版 HTML，定位样式、资源表和游戏脚本。
// 原版文件只读，任何时候不改动它。
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const ORIGINAL_PATH = path.join(ROOT, '白境_冰原_单文件版.html');
const ORIGINAL_NAME = path.basename(ORIGINAL_PATH);

const ASSET_MIME = {
  '.hdr': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function mimeFor(file) {
  return ASSET_MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

function readOriginal() {
  return fs.readFileSync(ORIGINAL_PATH, 'utf8');
}

// 把原版拆成四块：样式、资源表（键 → data URI）、游戏脚本、以及挖掉这三块后的 HTML 外壳。
function parseOriginal(html = readOriginal()) {
  const styleStart = html.indexOf('<style>');
  const styleEnd = html.indexOf('</style>', styleStart);
  const css = html.slice(styleStart + '<style>'.length, styleEnd);

  const assetTag = html.indexOf('<script>window.__FROZEN_ASSETS=');
  const assetJsonStart = html.indexOf('{', assetTag);
  const assetJsonEnd = html.indexOf(';</script>', assetJsonStart);
  const assetJson = html.slice(assetJsonStart, assetJsonEnd);

  const gameTag = html.indexOf('<script>', assetJsonEnd);
  const gameStart = html.indexOf('\n', gameTag) + 1;
  const gameEnd = html.indexOf('</script>', gameStart);
  const script = html.slice(gameStart, gameEnd).trim();

  const shell = html.slice(0, styleStart) + '<style>\n/*__STYLES__*/\n</style>' + html.slice(styleEnd + '</style>'.length, assetTag)
    + '<script>\n/*__ASSETS__*/\n</script>' + html.slice(assetJsonEnd + ';</script>'.length, gameTag)
    + '<script>\n/*__SCRIPT__*/\n</script>' + html.slice(gameEnd + '</script>'.length);

  return { css, assetJson, script, shell };
}

// 游戏脚本是 (()=>{ ... })(); 返回 IIFE 内部的语句列表。
function parseToplevel(script) {
  const parser = require('@babel/parser');
  const ast = parser.parse(script, { sourceType: 'script', allowReturnOutsideFunction: false, errorRecovery: false });
  const stmt = ast.program.body;
  if (stmt.length !== 1) throw new Error('脚本顶层应只有一个语句，实际 ' + stmt.length);
  const call = stmt[0].expression;
  const fn = call.callee;
  if (fn.type !== 'ArrowFunctionExpression' || fn.body.type !== 'BlockStatement') {
    throw new Error('脚本顶层不是立即执行的箭头函数');
  }
  // bodyEnd 指向函数体右花括号之前，这样 [body[0].start, bodyEnd) 正好是花括号内部的全部代码。
  return { ast, body: fn.body.body, bodyStart: fn.body.start, bodyEnd: fn.body.end - 1 };
}

// 一条顶层语句里定义的名字（var 声明、class、function）。
function definedNames(node) {
  const names = [];
  const t = require('@babel/types');
  if (t.isVariableDeclaration(node)) {
    for (const d of node.declarations) {
      if (t.isIdentifier(d.id)) names.push(d.id.name);
    }
  } else if (t.isClassDeclaration(node) && node.id) names.push(node.id.name);
  else if (t.isFunctionDeclaration(node) && node.id) names.push(node.id.name);
  return names;
}

// 一条语句的「指纹」：类上的 isXxx 标记、带 THREE. 的报错文字、具名字符串。
function fingerprints(text) {
  const isMarks = [...new Set([...text.matchAll(/\bis([A-Z][A-Za-z0-9]+)=!0/g)].map((m) => m[1]))];
  const threeMsgs = [...new Set([...text.matchAll(/THREE\.([A-Za-z0-9_.]+)/g)].map((m) => m[1]))].slice(0, 6);
  return { isMarks, threeMsgs };
}

module.exports = { ROOT, ORIGINAL_PATH, ORIGINAL_NAME, mimeFor, readOriginal, parseOriginal, parseToplevel, definedNames, fingerprints };
