/* Local, classic worker. The guest receives no native callbacks or worker globals. */
importScripts("./js-interpreter.min.js");
const implementation = import("./program-execution.mjs");
let execution;
self.onmessage = async ({ data }) => {
  try {
    const { createExecution } = await implementation;
    if (typeof data.source === "string") execution = createExecution(self.JSInterpreter, data.source);
    if (!execution) throw new Error("请先载入程序。");
    if (data.action === "step") execution.advance();
    else if (data.action === "run") while (!execution.finished) execution.advance();
    else throw new Error("未知运行指令。");
    self.postMessage({ rows: execution.steps, trial: execution.finished ? execution.trial() : null });
  } catch (error) {
    execution = undefined;
    self.postMessage({ error: error instanceof Error ? error.message : "运行失败" });
  }
};
