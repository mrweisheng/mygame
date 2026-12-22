// 结构等价比对用的规范化：把一段脚本里所有变量按作用域统一重新编号，再用同一种方式打印。
// 两段代码如果只有变量名不同、结构完全相同，规范化之后的文本就逐字节相同。
// 用来证明「改名没有改变任何行为」。
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const generate = require('@babel/generator').default;
const t = require('@babel/types');

function isPropertyNameOrLabel(p) {
  const parent = p.parent;
  if (!parent) return false;
  if ((t.isObjectProperty(parent) || t.isObjectMethod(parent) || t.isClassMethod(parent) || t.isClassProperty(parent)) && parent.key === p.node && !parent.computed) return true;
  if (t.isMemberExpression(parent) && parent.property === p.node && !parent.computed) return true;
  if ((t.isLabeledStatement(parent) || t.isBreakStatement(parent) || t.isContinueStatement(parent)) && parent.label === p.node) return true;
  return false;
}

// 直接写在块里的声明（let/const/class/function 会绑定在块上，var 虽然绑在函数上，这里也一并不拆）
function declaresSomething(statement) {
  if (t.isVariableDeclaration(statement)) return true;
  return (t.isFunctionDeclaration(statement) || t.isClassDeclaration(statement)) && !!statement.id;
}

// if/循环体位置：这些位置写不写大括号，意思都一样
function isBodyPosition(parent, key) {
  if (t.isIfStatement(parent)) return key === 'consequent' || key === 'alternate';
  return key === 'body' && (t.isForStatement(parent) || t.isForInStatement(parent) || t.isForOfStatement(parent) || t.isWhileStatement(parent) || t.isDoWhileStatement(parent));
}

// 去掉多余的大括号：if/循环体正好是「只含一条语句、而且这条语句不做声明」的块时，把块拆掉。
// Babel 打印 `if(a) if(b) x; else y; else z;` 时，会给第一层自动补上大括号（防止 else 配错对），
// 语义完全不变，但不拆掉的话结构比对会把它当成差异。返回拆掉的个数。
function unwrapRedundantBlocks(ast) {
  let count = 0;
  (function walk(node, parent, key, index) {
    for (const k of t.VISITOR_KEYS[node.type] || []) {
      const child = node[k];
      if (Array.isArray(child)) {
        for (let i = 0; i < child.length; i++) if (child[i]) walk(child[i], node, k, i);
      } else if (child && typeof child.type === 'string') {
        walk(child, node, k);
      }
    }
    if (t.isBlockStatement(node) && parent && isBodyPosition(parent, key) && node.body.length === 1 && !declaresSomething(node.body[0])) {
      if (index === undefined) parent[key] = node.body[0];
      else parent[key][index] = node.body[0];
      count++;
    }
  })(ast.program, null, null);
  return count;
}

function canonicalize(script) {
  const ast = parser.parse(script, { sourceType: 'script' });
  const unwrapped = unwrapRedundantBlocks(ast);

  // 1. 按从外到内的顺序把每个作用域都扫描一遍，建立全部绑定
  traverse(ast, {
    Scope: {
      enter(p) {
        p.scope.crawl();
      },
    },
  });

  // 2. 给每个绑定一个规范名：_c<嵌套层数>_<序号>。序号按扫描顺序，两边结构相同则序号相同。
  const canonical = new Map(); // Binding 对象 → 规范名
  let counter = 0;
  traverse(ast, {
    Scope: {
      enter(p) {
        const depth = p.scope.path.getAncestry().filter((a) => a.isScope()).length - 1;
        for (const binding of Object.values(p.scope.bindings)) {
          if (!canonical.has(binding)) canonical.set(binding, `_c${depth}_${counter++}`);
        }
      },
    },
  });

  // 3. 所有「当变量用」的标识符改成规范名。属性名、标签、全局名字（window、document 等）保持不变。
  traverse(ast, {
    Identifier(p) {
      if (isPropertyNameOrLabel(p)) return;
      const binding = p.scope.getBinding(p.node.name);
      if (binding) p.node.name = canonical.get(binding);
    },
    // 去掉原始写法（.5、1e3、!0 这类），让打印统一按数值输出
    Literal(p) {
      delete p.node.extra;
    },
  });

  const code = generate(ast, { comments: false, compact: false, jsescOption: { minimal: true } }).code;
  return { code, unwrapped, bindings: counter };
}

module.exports = { canonicalize, unwrapRedundantBlocks };
