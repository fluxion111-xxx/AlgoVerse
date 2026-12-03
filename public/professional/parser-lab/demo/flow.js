// Static, intraprocedural analysis of the ESTree produced by the bundled Esprima.
// A region outside the supported subset has no invented successor.
const ClassroomFlow = (() => {
  const functionTypes = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);
  function children(node) {
    return Object.entries(node).filter(([key]) => !["tokens","comments","leadingComments","trailingComments"].includes(key))
      .flatMap(([,value]) => value).filter(child => child && typeof child.type === "string" && child.range);
  }
  function scopes(program, source) {
    const list = [{ name: "〈main〉", node: program, calls: [] }];
    function visit(node, owner, parent) {
      if (functionTypes.has(node.type)) {
        const name = node.id?.name || (parent?.type === "VariableDeclarator" && parent.id.name)
          || (parent?.type === "MethodDefinition" && parent.key.name) || ("λ @ " + node.range[0]);
        owner = { name, node, calls: [] };
        list.push(owner);
      }
      if (node.type === "CallExpression" || node.type === "NewExpression") {
        owner.calls.push({ node, target: source.slice(...node.callee.range).slice(0, 72) });
      }
      for (const child of children(node)) visit(child, owner, node);
    }
    visit(program, list[0]);
    return list;
  }

  function graph(root) {
    const nodes = [], edges = [], warnings = new Set();
    function add(item, role) {
      const id = nodes.length;
      nodes.push({ item, role });
      return id;
    }
    function edge(from, to, label = "next") {
      if (to !== undefined) edges.push({ from, to, label });
    }
    const entry = add(root, "entry");
    const exit = add(root, "exit");
    function condition(item, onTrue, onFalse) {
      if (item.type === "LogicalExpression" && item.operator === "&&") return condition(item.left, condition(item.right, onTrue, onFalse), onFalse);
      if (item.type === "LogicalExpression" && item.operator === "||") return condition(item.left, onTrue, condition(item.right, onTrue, onFalse));
      const id = add(item, "test");
      edge(id,onTrue,"yes");
      edge(id,onFalse,"no");
      return id;
    }
    function statement(item, next, loop) {
      if (!item) return next;
      if (item.type === "BlockStatement" || item.type === "Program") {
        return item.body.reduceRight((target, child) => statement(child, target, loop), next);
      }
      if (item.type === "FunctionDeclaration" || item.type === "EmptyStatement") return next;
      if (item.type === "IfStatement") {
        return condition(item.test, statement(item.consequent, next, loop), statement(item.alternate, next, loop));
      }
      if (item.type === "WhileStatement" || item.type === "DoWhileStatement") {
        const cond = add(item.test, "test");
        const body = statement(item.body, cond, { again: cond, end: next });
        edge(cond, body, "yes");
        edge(cond, next, "no");
        return item.type === "DoWhileStatement" ? body : cond;
      }
      if (item.type === "ForStatement") {
        const cond = add(item.test || item, item.test ? "test" : "always");
        const update = item.update ? add(item.update, "step") : cond;
        if (item.update) edge(update, cond);
        edge(cond, statement(item.body, update, { again: update, end: next }), item.test ? "yes" : "next");
        if (item.test) edge(cond, next, "no");
        if (!item.init) return cond;
        const init = add(item.init, "step");
        edge(init, cond);
        return init;
      }
      const id = add(item, "step");
      if (item.type === "ReturnStatement" || item.type === "ThrowStatement") edge(id, exit);
      else if (!item.label && loop && (item.type === "BreakStatement" || item.type === "ContinueStatement")) {
        edge(id, item.type === "BreakStatement" ? loop.end : loop.again);
      } else if (["ExpressionStatement", "VariableDeclaration", "DebuggerStatement", "ClassDeclaration"].includes(item.type)) edge(id, next);
      else { warnings.add(item.type); nodes[id].role = "unknown"; }
      return id;
    }
    const body = root.type === "Program" ? root : root.body;
    if (root.type === "ArrowFunctionExpression" && body.type !== "BlockStatement") {
      const value = add(body, "step"); edge(entry, value); edge(value, exit);
    } else edge(entry, statement(body, exit));
    // Only show nodes reachable from entry; unreachable source remains in the AST.
    const reachable = new Set([entry]);
    const order = [entry];
    const outgoing = new Map();
    for (const link of edges) {
      if (!outgoing.has(link.from)) outgoing.set(link.from, []);
      outgoing.get(link.from).push(link);
    }
    for (const id of order) for (const link of outgoing.get(id) || []) if (!reachable.has(link.to)) {
      reachable.add(link.to); order.push(link.to);
    }
    return { nodes, edges: edges.filter(link => reachable.has(link.from)), order, warnings: [...warnings] };
  }
  return { scopes, graph };
})();
