// 在 Node 里加载代码分片，返回它里面指定的顶层名字。
// 只适合「不依赖画面」的分片（比如 211-progression.js、213-map-data.js），用来在浏览器外面测规则和数据。
// 几片会互相用到对方的顶层名字时，按拼接顺序把它们都传进来：
//   const { getMapSites } = loadFragment(['050-config-and-terrain.js', '211-progression.js', '213-map-data.js'], ['getMapSites'])
// prologue：一段放在最前面的代码，用来补上这几片会用到、但 Node 里没有的东西（比如原版 040 里的 smoothstep）。
const { FRAGMENTS, readFragment } = require('../build');

function loadFragment(files, names, { prologue = '' } = {}) {
  const list = Array.isArray(files) ? files : [files];
  const code = list
    .map((file) => {
      const fragment = FRAGMENTS.find((f) => f.file === file);
      if (!fragment) throw new Error('分片表里没有 ' + file);
      return readFragment(fragment);
    })
    .join('\n');
  return new Function(`${prologue}\n${code}\nreturn { ${names.join(', ')} };`)();
}

module.exports = { loadFragment };
