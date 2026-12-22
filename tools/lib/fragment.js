// 在 Node 里加载一个代码分片，返回它里面指定的顶层名字。
// 只适合「不依赖游戏里其它东西」的分片（比如 211-progression.js），用来在浏览器外面测规则。
// 用法：const { checkIn } = loadFragment('211-progression.js', ['checkIn'])
const { FRAGMENTS, readFragment } = require('../build');

function loadFragment(file, names) {
  const fragment = FRAGMENTS.find((f) => f.file === file);
  if (!fragment) throw new Error('分片表里没有 ' + file);
  const code = readFragment(fragment);
  return new Function(`${code}\nreturn { ${names.join(', ')} };`)();
}

module.exports = { loadFragment };
