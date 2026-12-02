export const planQuery = "SELECT id FROM orders WHERE bucket BETWEEN 1 AND $1";

export async function measurePlan(db, { rows, upper, indexed }) {
  if (!Number.isInteger(rows) || rows < 1000 || rows > 50000 ||
      !Number.isInteger(upper) || upper < 1 || upper > 1000 || typeof indexed !== "boolean") {
    throw new Error("请检查实验参数。");
  }

  await db.exec("CREATE TEMP TABLE orders (id integer, bucket integer, note text)");
  await db.query("INSERT INTO orders SELECT n, (n % 1000) + 1, repeat('x', 48) FROM generate_series(1, $1::int) n", [rows]);
  if (indexed) await db.exec("CREATE INDEX orders_bucket_idx ON orders(bucket)");
  await db.exec("ANALYZE orders");
  const explained = await db.query("EXPLAIN (ANALYZE, FORMAT JSON, TIMING OFF) " + planQuery, [upper]);
  const [plan] = explained.rows[0]["QUERY PLAN"];
  const version = (await db.query("SHOW server_version")).rows[0].server_version;
  const steps = [];
  function visit(node, depth) {
    steps.push([String(depth), node["Node Type"], node["Index Name"] || node["Relation Name"] || "—",
      String(node["Plan Rows"]), String(node["Actual Rows"]), String(node["Rows Removed by Filter"] ?? 0)]);
    for (const child of node.Plans ?? []) visit(child, depth + 1);
  }
  visit(plan.Plan, 0);
  return { parameters: { "样本行数": rows, "查询上界": upper, "建立索引": indexed },
    metrics: { "返回行数": plan.Plan["Actual Rows"], "计划成本": plan.Plan["Total Cost"], "根节点": plan.Plan["Node Type"] },
    steps, columns: ["层级", "执行节点", "表或索引", "估算行数", "实际行数", "过滤行数"],
    runtimeVersion: "PostgreSQL " + version + " / PGlite 0.6.1" };
}
