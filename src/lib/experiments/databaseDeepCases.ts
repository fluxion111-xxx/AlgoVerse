import type { NativeCase } from "./nativeCaseLibrary";

type PlanExercise = { queries: readonly [string, string]; labels: { zh: readonly [string, string]; en: readonly [string, string] } };

const latestOrder = "SELECT id, amount FROM public.orders WHERE customer_id = c.id ORDER BY id DESC LIMIT 1";
const orderGroups = "SELECT customer_id, sum(amount) AS total FROM public.orders GROUP BY customer_id";

export const databasePlanExercises: Record<string, PlanExercise | undefined> = {
  "sql-cte-materialization": {
    queries: ["WITH batch AS MATERIALIZED (SELECT id, amount FROM public.orders) SELECT * FROM batch WHERE id = 42",
      "WITH batch AS NOT MATERIALIZED (SELECT id, amount FROM public.orders) SELECT * FROM batch WHERE id = 42"],
    labels: { zh: ["物化中间结果", "允许折叠"], en: ["Materialize the CTE", "Fold into the parent query"] },
  },
  "sql-correlated-top-one": {
    queries: [`SELECT c.id, picked.id AS order_id FROM public.customers c LEFT JOIN LATERAL (${latestOrder}) picked ON true WHERE c.id < 9`,
      "SELECT c.id, picked.id AS order_id FROM public.customers c LEFT JOIN (SELECT DISTINCT ON (customer_id) customer_id, id FROM public.orders ORDER BY customer_id, id DESC) picked ON picked.customer_id = c.id WHERE c.id < 9"],
    labels: { zh: ["逐客户取第一笔", "全局去重后连接"], en: ["Pick one row per customer", "Deduplicate before joining"] },
  },
  "sql-aggregate-before-join": {
    queries: ["SELECT c.id, sum(o.amount) AS total FROM public.customers c JOIN public.orders o ON o.customer_id = c.id GROUP BY c.id",
      `SELECT c.id, g.total FROM public.customers c JOIN (${orderGroups}) g ON g.customer_id = c.id`],
    labels: { zh: ["连接后聚合", "聚合后连接"], en: ["Aggregate after joining", "Aggregate before joining"] },
  },
  "sql-topn-sort": {
    queries: ["SELECT id, amount FROM public.orders ORDER BY amount DESC, id LIMIT 8",
      "SELECT id, amount FROM public.orders ORDER BY amount DESC, id"],
    labels: { zh: ["取前八条", "排序全部记录"], en: ["Select the first eight", "Sort all rows"] },
  },
};

export const databaseDeepCases: NativeCase[] = ([
  ["sql-cte-materialization", "公共表表达式物化与过滤下推", "CTE materialization and predicate pushdown", "query-plans",
    "对照 CTE 扫描与主键定位。看过滤条件在哪一层生效。", "Compare a CTE scan with a primary-key lookup. Locate where the filter applies."],
  ["sql-correlated-top-one", "相关子查询与分组取首行", "Correlated lookup versus global top-per-group", "explain-loops-average-to-total",
    "对照逐客户子查询与一次全局去重。观察内层 loops 和去重节点。", "Compare per-customer lookup with one global deduplication pass. Inspect loops and the deduplication node."],
  ["sql-aggregate-before-join", "聚合下推与连接输入大小", "Aggregate pushdown and join cardinality", "query-plans",
    "切换聚合时机，核对连接前实际送入了多少行。", "Move aggregation across the join and inspect the measured rows that enter it."],
  ["sql-topn-sort", "Top-N 排序与全排序", "Top-N sorting versus full sorting", "explain-estimate-actual",
    "比较两份计划的排序方法。将前八条改为前一百条，再观察。", "Compare sort methods, then raise the limit from eight to one hundred and retest."],
] as const).map(([id, title, english, topic, description, englishDescription]) => ({
  id, title, english, topicIds: [topic], description, englishDescription, space: "database", level: "高级",
  runtime: "PGlite · PostgreSQL", sql: databasePlanExercises[id]?.queries[0],
  steps: ["运行第一种方案并固定计划。", "运行第二种方案，比较节点与实测行数。", description],
  stepsEn: ["Run and pin the first plan.", "Run the alternative and compare plan nodes and measured row counts.", englishDescription],
}));

type Pair = readonly [zh: string, en: string];
type Investigation = {
  id: string; title: Pair; task: Pair; observation: Pair; variants: readonly [string, string]; labels: readonly [Pair, Pair];
};

import {secondSql} from "./secondRoundSql";
import {finalSql} from "./finalSql";
import {capstoneSql} from "./capstoneSql";
for(const row of [...finalSql,...capstoneSql])databasePlanExercises[row.id]={queries:[row.sql.replaceAll("@",row.variants[0]),row.sql.replaceAll("@",row.variants[1])],labels:{zh:row.labels,en:row.labelsEn}};
for (const {id,sql,variants,labels,labelsEn} of secondSql) {
  databasePlanExercises[id]={queries:[sql.replace("@",variants[0]),sql.replace("@",variants[1])],labels:{zh:labels,en:labelsEn}};
}
const range = "FROM public.orders WHERE id";
const investigations: Investigation[] = [
  { id: "sql-sargable-range", title: ["算式如何挡住范围索引", "Expressions and index conditions"],
    task: ["对照两份计划的过滤位置。", "Compare where each plan applies the filter."],
    observation: ["改写成等价的原列范围。", "Rewrite the expression to a range on the indexed column. Compare Index Cond and Filter."],
    variants: [`SELECT id FROM public.orders WHERE id + 1 BETWEEN 42 AND 46`, `SELECT id ${range} BETWEEN 41 AND 45`],
    labels: [["先加一", "Add one first"], ["原列范围", "Use the original column"]] },
  { id: "sql-semi-join-fanout", title: ["存在检查如何避开扇出", "Semi joins and duplicate matches"],
    task: ["让多笔订单匹配同一客户。", "Use customers that match multiple orders."],
    observation: ["对比去重前的实际行数。", "Find duplicate-producing rows before DISTINCT and compare the semijoin's output."],
    variants: ["SELECT DISTINCT c.id FROM public.customers c JOIN public.orders o ON o.customer_id = c.id WHERE o.amount >= 50",
      "SELECT c.id FROM public.customers c WHERE EXISTS (SELECT 1 FROM public.orders o WHERE o.customer_id = c.id AND o.amount >= 50)"],
    labels: [["连接后去重", "Join and deduplicate"], ["检查是否存在", "Use EXISTS"]] },
  { id: "sql-join-strategy", title: ["连接如何选择扫描方式", "Join versus repeated lookup"],
    task: ["对照构建侧与重复扫描。", "Compare a hash build with repeated inner lookups."],
    observation: ["先看行数，再看循环数。", "Inspect actual rows and loops. Try a different customer range."],
    variants: ["SELECT c.id, o.id FROM public.customers c JOIN public.orders o ON o.customer_id = c.id",
      "SELECT c.id, o.id FROM public.customers c JOIN LATERAL (SELECT id FROM public.orders WHERE customer_id = c.id OFFSET 0) o ON true"],
    labels: [["自由选连接算法", "Let the planner choose"], ["保留逐客户子查询", "Keep a per-customer scan"]] },
  { id: "sql-union-set-work", title: ["UNION 的去重代价", "Where UNION removes duplicates"],
    task: ["让两条范围有部分重叠。", "Use two overlapping ranges."],
    observation: ["核对重叠项何时消失。", "Locate where the duplicate rows disappear. Inspect actual vs input rows."],
    variants: [`SELECT id ${range} <= 50 UNION SELECT id ${range} BETWEEN 40 AND 60`,
      `SELECT id ${range} <= 50 UNION ALL SELECT id ${range} BETWEEN 40 AND 60`],
    labels: [["去重并集", "UNION"], ["保留重复", "UNION ALL"]] },
  { id: "sql-grouping-sets-plan", title: ["一趟聚合出小计与总计", "Subtotals and totals in one grouping query"],
    task: ["同时生成按状态小计和总计。", "Generate per-status subtotals and a grand total."],
    observation: ["对比基表扫描次数。", "Compare scans and mark the grand total using GROUPING."],
    variants: ["SELECT GROUPING(status), status, count(*) FROM public.orders GROUP BY GROUPING SETS ((status), ())",
      "SELECT 0, status, count(*) FROM public.orders GROUP BY status UNION ALL SELECT 1, NULL, count(*) FROM public.orders"],
    labels: [["分组集合", "Grouping sets"], ["两次独立聚合", "Separate aggregates"]] },
  { id: "sql-window-one-sort", title: ["多个窗口复用排序", "Window functions and sort reuse"],
    task: ["先让两个窗口共用顺序。", "Start with the same order in both windows."],
    observation: ["逆转一个顺序。再数排序。", "Reverse one order and count new sort nodes."],
    variants: ["SELECT customer_id, row_number() OVER (PARTITION BY customer_id ORDER BY id), sum(amount) OVER (PARTITION BY customer_id ORDER BY id) FROM public.orders",
      "SELECT customer_id, row_number() OVER (PARTITION BY customer_id ORDER BY id DESC), sum(amount) OVER (PARTITION BY customer_id ORDER BY id) FROM public.orders"],
    labels: [["顺序相同", "Matching sort order"], ["顺序不同", "Opposite sort order"]] },
  { id: "sql-offset-keyset", title: ["用游标跳过深分页", "Offset versus keyset pagination"],
    task: ["固定返回的同一批订单。", "Keep the same page of orders in both queries."],
    observation: ["行数相同，扫描起点不同。", "Compare index scan starts and how many rows are visited."],
    variants: ["SELECT id FROM public.orders ORDER BY id OFFSET 100 LIMIT 10",
      "SELECT id FROM public.orders WHERE id > 100 ORDER BY id LIMIT 10"],
    labels: [["跳过一百行", "Skip 100 rows"], ["带入页尾键", "Seek from the last key"]] },
  { id: "sql-recursive-cycle", title: ["递归查图时拦住回环", "Cycle-safe recursive graph walks"],
    task: ["沿三条边走回起点。", "Walk three edges back to the start."],
    observation: ["比较深度截断和路径判重。", "Compare stopping at a depth cap with stopping on a repeated path member."],
    variants: [
      "WITH RECURSIVE edge(a,b) AS (VALUES (1,2),(2,3),(3,1),(2,4)), walk(node, depth, path) AS (SELECT 1,0,ARRAY[1] UNION ALL SELECT b,depth+1,path||b FROM walk JOIN edge ON a=node WHERE depth < 5) SELECT * FROM walk ORDER BY depth,path",
      "WITH RECURSIVE edge(a,b) AS (VALUES (1,2),(2,3),(3,1),(2,4)), walk(node, depth, path) AS (SELECT 1,0,ARRAY[1] UNION ALL SELECT b,depth+1,path||b FROM walk JOIN edge ON a=node WHERE NOT b=ANY(path)) SELECT * FROM walk ORDER BY depth,path",
    ],
    labels: [["设深度上限", "Cap depth"], ["拒绝重复节点", "Reject repeated nodes"]] },
  { id: "sql-ordered-aggregate", title: ["聚合内部的顺序与代价", "Ordering inside an aggregate"],
    task: ["截取 120 行生成订单序列。", "Build order lists from 120 rows."],
    observation: ["比较排序与聚合的先后。", "Inspect how presorting versus aggregate order affects plan shape and aggregate type."],
    variants: ["SELECT customer_id, array_agg(id ORDER BY amount DESC, id) FROM public.orders WHERE id <= 120 GROUP BY customer_id",
      "SELECT customer_id, array_agg(id) FROM public.orders WHERE id <= 120 GROUP BY customer_id"],
    labels: [["明确聚合顺序", "Order within array_agg"], ["允许任意顺序", "Leave order unspecified"]] },
  { id: "sql-lateral-ordinality", title: ["展开数组仍记住原位置", "Expanding arrays with positions"],
    task: ["对照空数组与多项数组。", "Compare empty and multi-item arrays."],
    observation: ["外连接保留空数组所属行。", "A left lateral join preserves rows whose array yields no items."],
    variants: ["SELECT p.id, n, item FROM (VALUES (1,ARRAY[3,9]),(2,ARRAY[]::int[]),(3,ARRAY[7])) p(id, items) LEFT JOIN LATERAL unnest(items) WITH ORDINALITY u(item,n) ON true ORDER BY p.id,n",
      "SELECT p.id, n, item FROM (VALUES (1,ARRAY[3,9]),(2,ARRAY[]::int[]),(3,ARRAY[7])) p(id, items) CROSS JOIN LATERAL unnest(items) WITH ORDINALITY u(item,n) ORDER BY p.id,n"],
    labels: [["保留空行", "Left lateral join"], ["仅展开实际项目", "Cross lateral join"]] },
];

for (const { id, variants, labels } of investigations) {
  databasePlanExercises[id] = { queries: variants, labels: { zh: [labels[0][0], labels[1][0]], en: [labels[0][1], labels[1][1]] } };
}

export const databaseReuseCases: NativeCase[] = investigations.map(({ id, title, task, observation, variants }) => ({
  id, space: "database", level: "高级", runtime: "PGlite · PostgreSQL · PEV2",
  title: title[0], english: title[1], description: task[0], englishDescription: task[1],
  topicIds: ["query-plans"], sql: variants[0], reference: "/professional/database-plan/SOURCE.txt",
  steps: [task[0], "固定首个实测计划。", "切换方案并运行。", observation[0]],
  stepsEn: [task[1], "Pin the first measured plan.", "Run the other query.", observation[1]],
}));
