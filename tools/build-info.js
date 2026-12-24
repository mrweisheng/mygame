// 构建清单与源码指纹：判断 dist 里的游戏是否比源码旧，以及给本地服务提供 buildId。
// 只依赖 Node 内置模块。指纹覆盖 src/ 下全部文件、分片表、构建脚本。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const INFO_NAME = 'build-info.json';

function listFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) listFiles(full, out);
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

// 参与构建的输入文件：相对路径固定用 / 分隔，排序稳定，所以同一份源码永远得到同一个 buildId。
function buildInputs(root = ROOT) {
  const files = [
    ...listFiles(path.join(root, 'src')),
    path.join(root, 'tools', 'fragments.js'),
    path.join(root, 'tools', 'build.js'),
  ];
  return files.filter((f) => fs.existsSync(f));
}

function computeSourceFingerprint(root = ROOT) {
  const hash = crypto.createHash('sha256');
  for (const file of buildInputs(root)) {
    hash.update(path.relative(root, file).split(path.sep).join('/'));
    hash.update('\0');
    hash.update(fs.readFileSync(file));
    hash.update('\0');
  }
  return hash.digest('hex');
}

function readBuildInfo(distDir = DIST) {
  try {
    const info = JSON.parse(fs.readFileSync(path.join(distDir, INFO_NAME), 'utf8'));
    return info && typeof info.buildId === 'string' ? info : null;
  } catch {
    return null;
  }
}

function writeBuildInfo(distDir, info) {
  fs.mkdirSync(distDir, { recursive: true });
  const file = path.join(distDir, INFO_NAME);
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(info, null, 2) + '\n');
  fs.renameSync(temp, file);
  return file;
}

// 构建结果是否可直接使用：入口页、清单都在，buildId 等于当前源码指纹，且清单里登记的输出文件都还在。
function isBuildFresh(distDir = DIST, { root = ROOT, entry = '白境.html' } = {}) {
  if (!fs.existsSync(path.join(distDir, entry))) return false;
  const info = readBuildInfo(distDir);
  if (!info) return false;
  const fingerprint = computeSourceFingerprint(root);
  if (info.fingerprint !== fingerprint) return false;
  if (Array.isArray(info.outputs)) {
    for (const rel of info.outputs) if (!fs.existsSync(path.join(distDir, rel))) return false;
  }
  return true;
}

module.exports = {
  ROOT,
  DIST,
  INFO_NAME,
  buildInputs,
  computeSourceFingerprint,
  readBuildInfo,
  writeBuildInfo,
  isBuildFresh,
};
