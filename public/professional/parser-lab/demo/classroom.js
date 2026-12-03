const lesson = new URLSearchParams(location.search).get("lesson");
const get = (id) => document.getElementById(id);
if (lesson === "tokens") get("init").textContent = "const offset = 12;\nlet width = offset + 4;";
if (lesson === "switch") get("init").textContent = "function flags(mode) {\n  let value = 0;\n  switch (mode) {\n    case 1: value += 1;\n    case 2: value += 2; break;\n    default: value = 4;\n  }\n  return value;\n}";

const ui = {
  zh: {
    title: "抽象语法树", tokenTitle: "词法单元", ast: "语法树", tokens: "词法单元", source: "源代码",
    explainTree: "选中节点，查看对应源码。", explainTokens: "选中词法单元，查看它在源码的位置。",
    raw: "解析详情", range: "附带字符位置", loc: "附带行列", comment: "附带注释", link: "此段源码的链接",
    loading: "正在解析…", failed: "修正语法错误后，图形会更新。", ok: "语法检查通过", limited: "大图仅显示前 64 个节点。完整结果见解析详情。",
    group: "给加法加括号", ungroup: "去掉括号",
    flow: "控制流", calls: "函数调用", scope: "观察范围", example: "载入分支示例", emptyCalls: "此范围内没有调用。",
    flowHint: "箭头显示语句的可能顺序。选中节点可定位源码。", callHint: "按所在函数查看调用位置。动态分派取决于实际运行。",
    entry: "进入", exit: "结束", yes: "真", no: "假", always: "无条件", next: "下一步", test: "判断", step: "执行", unknown: "分析止于此处",
    conditional: "展开 if 中的 && 和 ||。其他表达式、隐式异常及异步调度未展开。", cutoff: "此视图最多分析 24,000 个字符。", overflow: "其余节点可在源码中查看。",
  },
  en: {
    title: "Abstract syntax tree", tokenTitle: "Lexical tokens", ast: "Syntax tree", tokens: "Tokens", source: "Source code",
    explainTree: "Select a node to locate its source.", explainTokens: "Select a token to locate it in the source.",
    raw: "Parser output", range: "Include offsets", loc: "Include line and column", comment: "Include comments", link: "Link to this source",
    loading: "Parsing…", failed: "Fix the syntax error to rebuild this view.", ok: "Syntax is valid", limited: "The graph shows up to 64 entries. Open Parser output for the full result.",
    group: "Group the addition", ungroup: "Remove parentheses",
    flow: "Control flow", calls: "Function calls", scope: "Scope", example: "Load branch example", emptyCalls: "No calls in this scope.",
    flowHint: "Arrows show possible statement order. Select a node to find its source.", callHint: "Calls are grouped by their enclosing function. Dynamic dispatch depends on runtime.",
    entry: "Entry", exit: "Exit", yes: "True", no: "False", always: "Always", next: "Next", test: "Test", step: "Execute", unknown: "Analysis stops here",
    conditional: "The graph expands && and || in if tests. Other expressions, implicit exceptions and async scheduling are omitted.", cutoff: "This view analyzes up to 24,000 characters.", overflow: "Open the source to inspect additional nodes.",
  },
};
const names = {
  Program: "程序", VariableDeclaration: "变量声明", VariableDeclarator: "变量定义", Identifier: "标识符",
  Literal: "字面量", BinaryExpression: "二元表达式", ExpressionStatement: "表达式语句",
  FunctionDeclaration: "函数声明", CallExpression: "函数调用", BlockStatement: "代码块",
  ReturnStatement: "返回语句", IfStatement: "条件语句", LogicalExpression: "逻辑表达式",
  Keyword: "关键字", Punctuator: "标点或运算符", Numeric: "数字", String: "字符串",
};
const flowExamples = {
  "short-circuit": "function firstEntry(items) {\n  if (items && items.length > 0) return items[0];\n  return null;\n}",
  "early-exit": "function normalize(value) {\n  if (value < 0) {\n    return 0;\n    value = 100;\n  }\n  return value / 10;\n}",
  "post-test": "function collect(n) {\n  let visits = 0;\n  do {\n    visits++;\n  } while (visits < n);\n  return visits;\n}",
  "nested-loop": "function scan(rows) {\n  for (let i = 0; i < rows.length; i++) {\n    for (let j = 0; j < rows[i].length; j++) {\n      if (rows[i][j] === 0) break;\n    }\n    notify(i);\n  }\n}",
  "condition-merge": "function score(value) {\n  let result;\n  if (value > 0) {\n    result = 2;\n  } else {\n    result = 4;\n  }\n  return result * 3;\n}",
};
const treeExamples = {
  "r2-pattern": "const [first,,...tail] = items;",
  "r2-spread": "emit(prefix, ...values);",
  "r2-tagged": "const msg = tag`n=${count}`;",
  "r2-delegation": "function* drain(xs) { yield* xs; }",
  "r2-prototype": "function make(v) { return new Factory(v); }",
  "r2-computed": "const table = { [prefix + key]: value };",
  "r2-seq": "sink((mark(), read()));",
  "r2-arrow": "const build = x => ({value:x});",
  "r2-label": "outer: for (;;) { while (ready) { break outer; } break; }",
  "r2-accessor": "const obj = { get size() { return this.n; } };",
  "r2-regex": "const rule = /ab+/gi;",
  "r2-default": "function fetchRow(id = nextId()) { return load(id); }",
  "r2-super": "class D extends B { constructor(x) { super(x); } }",
  "r2-forof": "function scan(xs) { for (const item of xs) visit(item); }",
  "r2-conditional": "let choice = a ? b : c ? d : e;",
  "assignment-chain": "let a, b;\na = b = 4;",
  "destructure": "const {score: points = 0, team: {name}} = result;",
  "template": "const label = `Total: ${items.length}, tax: ${tax}`;",
  "try-finally": "function read() {\n  try { return open(); }\n  catch (error) { return fallback(error); }\n  finally { close(); }\n}",
  "method-receiver": "const helper = {\n  run(value) { return value * 2; }\n};\nhelper.run(3);",
  "syntax-asi": "function read() {\n  return\n  ({ total: 4 });\n}",
};
const callsExamples = {
  "closure-calls": "function make(scale) {\n  const apply = value => round(value * scale);\n  return apply;\n}\nconst transform = make(4);\ntransform(3);",
};
for (const [key, example] of Object.entries({ ...globalThis.finalSourceLessons, ...globalThis.capstoneSources })) {
  ({ast:treeExamples,calls:callsExamples,flow:flowExamples})[example.mode][key] = example.source;
}
let kind = lesson === "loop-flow" || Object.hasOwn(flowExamples, lesson) ? "flow"
  : Object.hasOwn(callsExamples, lesson) ? "calls" : ["tokens","flow","calls"].includes(lesson) ? lesson : "ast";
let language = "zh";
let parsed;
let entries = [];
let selection;
let editor;
let scopeIndex = kind === "flow" ? 1 : 0;
let analysis = "";
const branchExample = "function sum(n) {\n  if (n <= 0) return 0;\n  return n + sum(n - 1);\n}\nconst result = sum(3);";
if (lesson === "flow" || lesson === "calls") get("init").textContent = branchExample;
if (lesson === "loop-flow") get("init").textContent = "function scan(values) {\n  for (let i=0; i<values.length; i++) {\n    if (values[i] < 0) continue;\n    if (values[i] === 0) break;\n  }\n  return values.length;\n}";
if (Object.hasOwn(flowExamples, lesson)) get("init").textContent = flowExamples[lesson];
if (Object.hasOwn(treeExamples, lesson)) get("init").textContent = treeExamples[lesson];
if (Object.hasOwn(callsExamples, lesson)) get("init").textContent = callsExamples[lesson];
const plainExample = "var answer = 2 + 3 * 4;";
const groupedExample = "var answer = (2 + 3) * 4;";
const labels = () => ui[language];

function nameFor(value) {
  return (language === "zh" && names[value.type]) || value.type;
}

function describe(node) {
  return node.name ?? node.operator ?? node.raw ?? node.kind ?? "";
}

function highlight(offset) {
  const entry = entries.filter(({ item }) => item.range[0] <= offset && offset < item.range[1])
    .sort((a, b) => (a.item.range[1] - a.item.range[0]) - (b.item.range[1] - b.item.range[0]))[0];
  selectEntry(entry);
}

function selectEntry(entry) {
  selection?.button.setAttribute("aria-pressed", "false");
  entry?.button.setAttribute("aria-pressed", "true");
  selection = entry;
}

function graphButton(item, subtitle, caption) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "analysis-node";
  button.setAttribute("aria-pressed", "false");
  button.title = item.type + " [" + item.range.join(", ") + "]";
  const primary = document.createElement("strong");
  primary.textContent = caption || nameFor(item);
  const detail = document.createElement("code");
  detail.textContent = subtitle;
  button.append(primary, detail);
  const entry = { item, button };
  entries.push(entry);
  button.addEventListener("click", () => {
    const model = editor?.getModel();
    if (!model) return;
    const start = model.getPositionAt(item.range[0]);
    const end = model.getPositionAt(item.range[1]);
    get("source-tools").open = true;
    editor.setSelection(new monaco.Range(start.lineNumber, start.column, end.lineNumber, end.column));
    editor.revealPositionInCenterIfOutsideViewport(start);
    selectEntry(entry);
  });
  return button;
}

function renderFlow(graph, source, status) {
  const t = labels();
  if (source.length > 24000) { status.textContent = t.cutoff; return; }
  const scopes = ClassroomFlow.scopes(parsed.syntax, source);
  if (kind === "calls") {
    const summary = [];
    for (const scope of scopes.slice(0, 64)) {
      const row = document.createElement("div"); row.className = "analysis-call";
      row.append(graphButton(scope.node, scope.name, scope.name));
      for (const {node, target} of scope.calls.slice(0, 64)) {
        row.append(document.createTextNode(" → "), graphButton(node, source.slice(...node.range), target));
        summary.push(scope.name + " → " + target);
      }
      if (!scope.calls.length) row.append(document.createTextNode(t.emptyCalls));
      graph.append(row);
    }
    if (scopes.length > 64 || scopes.some(scope => scope.calls.length > 64)) status.textContent = t.overflow;
    analysis = summary.join("; ").slice(0, 900);
    return;
  }
  scopeIndex = Math.min(scopeIndex, scopes.length - 1);
  get("flow-scope").replaceChildren(...scopes.map((scope, index) => new Option(scope.name, String(index))));
  get("flow-scope").value = String(scopeIndex);
  const {nodes, edges, order, warnings} = ClassroomFlow.graph(scopes[scopeIndex].node);
  const ids = order.slice(0, 64);
  const rowIndex = new Map(ids.map((id, index) => [id, index]));
  status.textContent = [t.conditional, warnings.length && (t.unknown + " · " + warnings.join(", ")), order.length > 64 && t.overflow].filter(Boolean).join(" ");
  const diagram = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const width = 420, height = ids.length * 58;
  diagram.setAttribute("aria-hidden", "true");
  diagram.setAttribute("viewBox", "0 0 " + width + " " + height);
  graph.style.width = width + "px"; graph.style.height = height + "px";
  graph.append(diagram);
  for (const [index, id] of ids.entries()) {
    const {item, role} = nodes[id];
    const snippet = ["entry","exit"].includes(role) ? scopes[scopeIndex].name : source.slice(...item.range).replace(/\s+/g, " ").slice(0, 80);
    const button = graphButton(item, snippet, (index + 1) + " · " + t[role]);
    button.style.top = (index * 58 + 3) + "px";
    graph.append(button);
  }
  const summary = [];
  for (const {from,to,label} of edges) {
    const a = rowIndex.get(from), b = rowIndex.get(to);
    if (a === undefined || b === undefined) continue;
    const x = 222 + ((a % 5) * 17) + (label === "no" ? 85 : 0);
    const y = a * 58 + (label === "no" ? 36 : 17), dest = b * 58 + 26;
    const path = document.createElementNS(diagram.namespaceURI, "path");
    path.setAttribute("d", "M202 " + y + " H" + x + " V" + dest + " H203 m5 -3 l-5 3 5 3");
    diagram.append(path);
    if (label !== "next") {
      const text = document.createElementNS(diagram.namespaceURI, "text");
      text.setAttribute("x", x + 3); text.setAttribute("y", y); text.textContent = t[label];
      diagram.append(text);
    }
    summary.push((a + 1) + "→" + (b + 1) + " " + t[label]);
  }
  analysis = scopes[scopeIndex].name + " · " + summary.join(", ").slice(0, 850);
}

function render() {
  const graph = get("analysis-graph");
  const status = get("analysis-status");
  const source = window.monaco?.editor.getModels()[0]?.getValue().trim();
  const group = get("group-operators");
  group.hidden = kind !== "ast" || (source !== plainExample && source !== groupedExample);
  group.textContent = source === groupedExample ? labels().ungroup : labels().group;
  graph.replaceChildren();
  graph.removeAttribute("style");
  graph.className = kind === "tokens" ? "analysis-tokens" : "analysis-tree";
  entries = [];
  analysis = "";
  selection = undefined;
  get("analysis-heading").textContent = labels()[{ast:"title",tokens:"tokenTitle",flow:"flow",calls:"calls"}[kind]];
  get("analysis-explanation").textContent = labels()[{ast:"explainTree",tokens:"explainTokens",flow:"flowHint",calls:"callHint"}[kind]];
  get("ast-view").setAttribute("aria-pressed", String(kind === "ast"));
  get("token-view").setAttribute("aria-pressed", String(kind === "tokens"));
  get("calls-view").setAttribute("aria-pressed", String(kind === "calls"));
  get("flow-view").setAttribute("aria-pressed", String(kind === "flow"));
  get("flow-example").hidden = !["calls","flow"].includes(kind) || source === branchExample;
  get("scope-label").hidden = kind !== "flow" || !parsed;
  status.textContent = parsed ? "" : parsed === null ? labels().failed : labels().loading;
  if (!parsed) return;
  if (kind === "flow" || kind === "calls") {
    graph.className = kind === "flow" ? "analysis-flow" : "analysis-calls";
    renderFlow(graph, editor.getModel().getValue(), status);
    return;
  }
  if (kind === "tokens") {
    for (const token of parsed.tokens.slice(0, 64)) graph.append(graphButton(token, token.value));
    if (parsed.tokens.length > 64) status.textContent = labels().limited;
    return;
  }
  let total = 0;
  let leaves = 0;
  let height = 0;
  const positioned = [];
  function visit(item, depth) {
    if (++total > 64) return;
    height = Math.max(height, depth);
    const direct = Object.entries(item).filter(([key]) => !["tokens","comments","leadingComments","trailingComments"].includes(key))
      .flatMap(([,value]) => value).filter(value => value && typeof value.type === "string" && Array.isArray(value.range));
    const children = direct.map(child => visit(child, depth + 1)).filter(Boolean);
    const x = children.length ? (children[0].x + children.at(-1).x) / 2 : leaves++;
    const node = { item, x, depth, children };
    positioned.push(node);
    return node;
  }
  visit(parsed.syntax, 0);
  if (total > 64) status.textContent = labels().limited;
  graph.style.width = Math.max(1, leaves) * 155 + "px";
  graph.style.height = (height + 1) * 84 + "px";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  graph.append(svg);
  for (const node of positioned) {
    const button = graphButton(node.item, describe(node.item));
    button.style.left = (node.x * 155 + 6) + "px";
    button.style.top = node.depth * 84 + "px";
    graph.append(button);
    for (const child of node.children) {
      const line = document.createElementNS(svg.namespaceURI, "line");
      line.setAttribute("x1", node.x * 155 + 76);
      line.setAttribute("x2", child.x * 155 + 76);
      line.setAttribute("y1", node.depth * 84 + 45);
      line.setAttribute("y2", child.depth * 84);
      svg.append(line);
    }
  }
}

window.avApplyLanguage = (value) => {
  language = value === "en" ? "en" : "zh";
  document.documentElement.lang = language;
  const text = { "ast-view": "ast", "token-view": "tokens", "flow-view":"flow", "calls-view":"calls", "flow-example":"example", "loc-label": "loc", "range-label": "range", "comment-label": "comment", "url-label": "link" };
  get("scope-label").querySelector("span").textContent = labels().scope;
  for (const [id, key] of Object.entries(text)) get(id).textContent = labels()[key];
  get("source-tools").querySelector("summary").textContent = labels().source;
  get("raw-tools").querySelector("summary").textContent = labels().raw;
  if (parsed) get("info").textContent = labels().ok;
  render();
};
for (const [id, view] of [["ast-view", "ast"], ["token-view", "tokens"],["flow-view","flow"],["calls-view","calls"]]) get(id).onclick = () => { kind = view; render(); };
get("flow-scope").onchange = event => { scopeIndex = Number(event.target.value); render(); };
get("flow-example").onclick = () => {
  if (!editor) return;
  scopeIndex = 1;
  editor.pushUndoStop();
  editor.executeEdits("flow-example", [{range:editor.getModel().getFullModelRange(),text:branchExample}]);
  editor.pushUndoStop();
};
get("group-operators").onclick = () => {
  const model = editor?.getModel();
  if (!model) return;
  const source = model.getValue().trim();
  if (source !== plainExample && source !== groupedExample) return;
  editor.pushUndoStop();
  editor.executeEdits("operator-example", [{ range: model.getFullModelRange(), text: source === groupedExample ? plainExample : groupedExample }]);
  editor.pushUndoStop();
};
get("source-tools").addEventListener("toggle", () => {
  if (get("source-tools").open) editor?.layout();
});
window.addEventListener("av:editor", (event) => {
  editor = event.detail;
  monaco.editor.setTheme("vs-dark");
  editor.onDidChangeCursorPosition(({ position }) => highlight(editor.getModel().getOffsetAt(position)));
});
window.addEventListener("av:parsed", (event) => {
  parsed = event.detail;
  if (parsed) get("info").textContent = labels().ok;
  render();
});
Demo.visualizer();
window.avApplyLanguage("zh");

window.avParserState = () => ({
  status: get("info")?.textContent,
  code: window.monaco?.editor.getModels()[0]?.getValue().slice(0, 1500),
  tokens: get("tokens").value.slice(0, 2200),
  syntax: get("syntax").value.slice(0, 2200),
  selectedText: editor?.getModel().getValueInRange(editor.getSelection()),
  analysis: kind + " " + analysis,
});
