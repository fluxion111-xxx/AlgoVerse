// Shared by the proposal validator and the isolated interpreter worker.
const reserved = new Set(("arguments eval __proto__ prototype constructor this window self Infinity NaN undefined " +
  "Object Array Boolean Date Error Function JSON Math Number RegExp String URIError RangeError TypeError SyntaxError " +
  "ReferenceError EvalError parseInt parseFloat isFinite isNaN setTimeout clearTimeout setInterval clearInterval " +
  "escape unescape encodeURI encodeURIComponent decodeURI decodeURIComponent").split(" "));

const allowed = new Set(["Program", "BlockStatement", "EmptyStatement", "VariableDeclaration", "VariableDeclarator",
  "FunctionDeclaration", "ReturnStatement", "ExpressionStatement", "IfStatement", "WhileStatement", "DoWhileStatement",
  "ForStatement", "BreakStatement", "ContinueStatement", "AssignmentExpression", "UpdateExpression",
  "UnaryExpression", "BinaryExpression", "LogicalExpression", "ConditionalExpression", "CallExpression", "Identifier", "Literal"]);
const operators = new Set(["+", "-", "*", "/", "%", "++", "--", "!", "<", "<=", ">", ">=", "==", "!=",
  "===", "!==", "&&", "||", "=", "+=", "-=", "*=", "/=", "%="]);

function children(node) {
  return Object.values(node).flatMap(value => Array.isArray(value) ? value : [value])
    .filter(item => item !== null && typeof item === "object" && typeof item.type === "string");
}

/** Parse and resolve a bounded ES5 numeric language. No user code runs here. */
export function validateProgramAst(source, program) {
  if (typeof source !== "string" || !source.trim() || source.length > 2048) throw new Error("代码限 1 至 2048 字。");
  let count = 0;
  function scope(body, enclosing, params = []) {
    const names = new Map(enclosing);
    function bind(id, kind) {
      const name = id.name ?? "";
      if (!/^[A-Za-z_$][\w$]{0,23}$/.test(name) ||
          reserved.has(name)) throw new Error("请使用简短的变量名。");
      names.set(name, kind);
    }
    function collect(node) {
      if (++count > 380) throw new Error("请拆短这段程序。");
      if (node.type === "FunctionDeclaration") {
        bind(node.id, "function");
        return;
      }
      if (node.type === "VariableDeclarator") bind(node.id, "variable");
      children(node).forEach(collect);
    }
    params.forEach(param => bind(param, "variable"));
    collect(body);
    function check(node) {
      if (!allowed.has(node.type) || (node.operator && !operators.has(node.operator))) throw new Error("仅支持数值、循环和函数。");
      if (node.type === "FunctionDeclaration") {
        scope(node.body, names, node.params);
        return;
      }
      if (node.type === "CallExpression") {
        if (node.callee?.type !== "Identifier" || names.get(node.callee.name) !== "function") throw new Error("只能调用自定义函数。");
        node.arguments.forEach(check);
        return;
      }
      if (node.type === "Literal" && !(typeof node.value === "boolean" || typeof node.value === "number" && Number.isFinite(node.value))) {
        throw new Error("仅支持数值和布尔常量。");
      }
      if (node.type === "Identifier" && names.get(node.name) !== "variable") throw new Error("请先声明数值变量。");
      children(node).forEach(check);
    }
    check(body);
  }
  scope(program, new Map());
}
