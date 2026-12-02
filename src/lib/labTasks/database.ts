import type { StudioTask } from "./types";

export const databaseTasks: StudioTask[] = [
  {
    id: "postgres-query-plan", title: "索引与查询计划", description: "同一条查询，加索引再跑。",
    topicIds: ["postgres-plan-scratch-table-lab", "query-plans"], goal: "找出实际访问路径",
    steps: ["先看无索引的计划", "为 bucket 建索引", "比较过滤行数"],
    starter: "EXPLAIN ANALYZE\nSELECT id FROM orders\nWHERE bucket BETWEEN 1 AND 3;",
    challenge: "查询全部桶时还走索引吗？",
  }, {
    id: "sql-group-workshop", title: "分组与筛选", description: "比较聚合前后的筛选。",
    topicIds: ["sql-having-group-filter"], goal: "找出高额订单的分组",
    steps: ["统计各状态的总额", "修改 WHERE 门槛", "比较 HAVING 结果"],
    starter: "SELECT status, COUNT(*) AS n, SUM(amount) AS total\nFROM orders\nWHERE amount >= 50\nGROUP BY status\nHAVING COUNT(*) > 1\nORDER BY total DESC;",
    challenge: "哪种筛选会改变组内均值？",
  }, {
    id: "sql-join-workshop", title: "连接与空行", description: "找出还没下单的客户。",
    topicIds: ["sql-inner-left-join","outer-join-on-where-predicate"], goal: "保留没有订单的客户",
    steps: ["查看左连接的结果", "尝试换成内连接", "对照零订单客户"],
    starter: "SELECT c.id, COUNT(o.id) AS n\nFROM customers c\nLEFT JOIN orders o ON c.id = o.customer_id\nGROUP BY c.id\nORDER BY n, c.id\nLIMIT 12;",
    challenge: "把条件移到 WHERE 会怎样？",
  }, {
    id: "sql-null-workshop", title: "NULL 与三值逻辑", description: "为什么空折扣没选中？",
    topicIds: ["sql-null-three-valued-logic"], goal: "区分零折扣和空折扣",
    steps: ["运行等值筛选", "尝试 IS NULL", "对照计数差异"],
    starter: "SELECT COUNT(*) AS n\nFROM orders\nWHERE discount = NULL;",
    challenge: "只数折扣列，会跳过谁？",
  },
].map(task => ({ ...task, space: "database", runtime: "PGlite" }));
