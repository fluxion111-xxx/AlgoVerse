# 原型实验引擎

本地引擎入口是 `dist/engine.js`。注册表按实验能力区分引擎。新增引擎时提供版本、默认配置、参数校验和执行函数，返回列名、结果行、数值指标与计算步骤。

```js
import { runExperiment } from "./engine.js";

const controller = new AbortController();
const result = await runExperiment(
  "sql-join",
  { placement: "on", threshold: 60 },
  { signal: controller.signal },
);
```

每次 SQL 运行单独启动 Worker 并新建内存数据库。三个固定学生与两条成绩属于本实验输入样本。用户可在 `ON`、`WHERE` 中切换谓词，并绑定 0 到 100 的整数阈值。结果直接从 SQLite 游标产生。Worker 最多运行 12 秒，可经 AbortSignal 终止。

SQL.js 1.17.0 的发布包 SRI 为 `sha512-HNdo5+2eSTEm7iLcfXUd2mjZX3Oe+5mJ0uDgIpirS7gSLHhZIw9kWDWxNcDVeFGEIBxJlkgo525g0CZJoH8GgA==`。校验后仅提取 JS、WASM、LICENSE 和 AUTHORS 到 `dist/vendor/sqljs-1.17.0/`。SQLite 和 SQL.js 的权利声明见该目录的 LICENSE。 [上游发行版](https://github.com/sql-js/sql.js/releases/tag/v1.17.0) · [npm 元数据](https://registry.npmjs.org/sql.js/1.17.0)

稳定归并复用主仓库 `34911a9` 的 `stableMergeLab.run` 和 `sequenceText`。从 TypeScript 语法树抽取两者，再用同仓 TypeScript 生成独立 ES 模块 `dist/vendor/stable-merge.js`。本版本的输入范围是 2 至 20 个整数，每项 -99 至 99。输出包含输入时的序号、排序键和同键逆序对数。

## 端到端计算校验

本轮使用 Node Worker 宿主适配器执行实际 Worker 文件、SQL.js 发行版 WASM 和现有归并算法。网页的展示与交互需要在浏览器独立验收。

| 实验条件 | 实测结果 |
| --- | --- |
| ON，阈值 0、60、100 | 各 3 行，空值分别为 1、2、3 个 |
| WHERE，阈值 0、60、100 | 分别为 2、1、0 行，空值均为 0 个 |
| 排序键为 2、1、2、1 | 左优先同键逆序 0 对，右优先 2 对 |
| 运行中取消 | Promise 以 AbortError 结束，Worker 被终止 |
| 未知引擎或越界参数 | 运行前返回错误 |
