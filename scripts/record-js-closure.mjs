import { writeFile } from "node:fs/promises";
import Interpreter from "js-interpreter";
import { createExecution } from "../public/lab-runtime/program-execution.mjs";

for (const input of [3, 5]) {
  const code = `var x = 10;
function outer(x) {
  function add(n) {
    x = x + n;
    return x;
  }
  add(2);
  return add(3);
}
var inside = outer(${input});
var result = x + inside;`;
  const runner = createExecution(Interpreter, code);
  const trace = [];
  while (!runner.finished) {
    runner.advance();
    const { line, globals, scopes } = runner.frame();
    trace.push({ event: "step_line", func_name: "Global frame", line: line ?? code.split("\n").length,
      globals, ordered_globals: Object.keys(globals), heap: {}, stdout: "",
      stack_to_render: scopes.map(({ id, parent, selected, values }) => ({
        encoded_locals: values, ordered_varnames: Object.keys(values),
        frame_id: id, unique_hash: `scope_${id}`, is_highlighted: selected,
        func_name: `Scope ${id}`, is_parent: scopes.some((scope) => scope.parent === id),
        parent_frame_id_list: parent ? [parent] : [], is_zombie: false,
      })),
    });
  }
  if (trace.at(-1).globals.result !== 15 + input) throw new Error("Unexpected closure output");
  await writeFile(new URL(`../public/professional/execution-lab/lessons/closure-${input}.json`, import.meta.url), JSON.stringify({ code, trace }));
}
