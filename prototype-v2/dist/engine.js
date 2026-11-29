import { runStableMerge } from "./vendor/stable-merge.js";

const maximumSqlTimeMs = 12000;

function checkSql(config) {
  if (!config || !["on", "where"].includes(config.placement)
      || !Number.isInteger(config.threshold) || config.threshold < 0 || config.threshold > 100) {
    throw new Error("阈值须在 0 到 100 之间，条件请选择 ON 或 WHERE。");
  }
  return { placement: config.placement, threshold: config.threshold };
}

export function sqlForConfig(config) {
  const { placement } = checkSql(config);
  const condition = placement === "on" ? " AND s.score >= :minScore" : "\nWHERE s.score >= :minScore";
  return "SELECT l.name, s.score\nFROM learners AS l\nLEFT JOIN scores AS s\n  ON l.id = s.learner_id" + condition + "\nORDER BY l.id;";
}

function runSql(input, signal) {
  const config = checkSql(input);
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./sql-worker.js", import.meta.url));
    const timer = setTimeout(() => finish(reject, new DOMException("实验超时，请重试。", "TimeoutError")), maximumSqlTimeMs);
    function finish(settle, result) {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      worker.terminate();
      settle(result);
    }
    function cancel() {
      finish(reject, new DOMException("实验已取消。", "AbortError"));
    }
    signal?.addEventListener("abort", cancel, { once: true });
    worker.onerror = () => finish(reject, new Error("SQL 引擎载入失败。"));
    worker.onmessageerror = () => finish(reject, new Error("实验输出读取失败。"));
    worker.onmessage = ({ data }) => {
      if (data.error) finish(reject, new Error(data.error));
      else finish(resolve, { ...data, config });
    };
    worker.postMessage(config);
  });
}

function runMerge(input, signal) {
  signal?.throwIfAborted();
  if (!input || !["left", "right"].includes(input.tie)
      || !Array.isArray(input.values) || input.values.length < 2 || input.values.length > 20
      || !Array.from(input.values).every(n => Number.isInteger(n) && n >= -99 && n <= 99)) {
    throw new Error("请输入 2 到 20 个整数，每个介于 -99 和 99。");
  }
  const config = { tie: input.tie, values: [...input.values] };
  const trace = runStableMerge({ stableMergeKeys: config.values });
  const leftFirst = config.tie === "left";
  const ids = leftFirst ? trace.metrics.mergeStableIds : trace.metrics.mergeRightIds;
  const rows = ids.split("、").map(Number).map(id => [id, config.values[id - 1]]);
  return {
    config, columns: ["原序号", "排序键"], rows,
    metrics: { rowCount: rows.length, inversions: leftFirst ? trace.metrics.mergeStableReversed : trace.metrics.mergeRightReversed },
    steps: trace.steps.map(step => "轮宽 " + step[0] + " · 区间 " + step[1] + " · 编号 " + step[leftFirst ? 2 : 3]),
  };
}

export const engines = Object.freeze({
  "sql-join": { version: "sql.js@1.17.0 / join-v1", defaultConfig: { placement: "on", threshold: 60 }, run: runSql },
  "stable-merge": { version: "stable-merge@1 / 34911a9", defaultConfig: { values: [2, 1, 2, 1], tie: "left" }, run: runMerge },
});

export async function runExperiment(id, config, { signal } = {}) {
  if (!Object.hasOwn(engines, id)) throw new Error("当前没有匹配的引擎。");
  const engine = engines[id];
  const result = await engine.run(config ?? engine.defaultConfig, signal);
  return { ...result, engineId: id, version: engine.version, completedAt: new Date().toISOString() };
}
