import { PGlite } from "/lab-assets/postgres/index.js";
import { validateStudioSql } from "./sql-studio.mjs";
const db = new PGlite();
self.onmessage = async ({ data: { key, kind, sql } }) => {
  try {
    let value, trial;
    if (kind === "init") {
      await db.exec(`CREATE TABLE customers(id int PRIMARY KEY,region text);
       CREATE TABLE orders(id int PRIMARY KEY,customer_id int,bucket int,amount int,discount int,status text);
       INSERT INTO customers SELECT n, (ARRAY['east','west','south'])[1+n%3] FROM generate_series(1,128)n;
       INSERT INTO orders SELECT n,1+n%120,1+n%1000,(n*7)%151,CASE WHEN n%5=0 THEN NULL ELSE n%3 END,(ARRAY['new','paid','closed'])[1+n%3] FROM generate_series(1,12000)n;
       ANALYZE; SET statement_timeout='2500ms';`);
    } else if (kind === "schema") {
      value = await db.query(
        "SELECT table_schema AS schema, table_name AS table, array_agg(column_name) AS columns FROM information_schema.columns WHERE table_schema='public' GROUP BY table_schema,table_name",
      );
    } else if (typeof sql === "string" && sql.trim().startsWith("\\")) {
      const command = sql.trim();
      if (/^\\d(?:t)?$/i.test(command)) {
        value = await db.exec(
          "SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name",
          { rowMode: "array" },
        );
      } else {
        const relation = /^\\d\s+(orders|customers)$/i.exec(command);
        if (!relation)
          throw Error("本实验支持 \\dt、\\d orders 和 \\d customers。");
        value = [
          await db.query(
            "SELECT column_name,data_type,is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position",
            [relation[1].toLowerCase()],
            { rowMode: "array" },
          ),
        ];
      }
    } else {
      const query = validateStudioSql(sql);
      if (query.index) await db.exec(query.index);
      const bounded = query.explain
        ? "EXPLAIN ANALYZE " + query.sql
        : "SELECT * FROM (" + query.sql + ") AS answer LIMIT 200";
      value = await db.exec(bounded, { rowMode: "array" });
      if (query.explain) {
        const rows = value[0].rows.map((row) => [String(row[0])]);
        trial = {
          runtimeVersion: "PGlite 0.6.1 / PostgreSQL",
          parameters: { source: sql, 样本行数: 12000 },
          metrics: { 计划行数: rows.length },
          columns: ["实际执行计划"],
          steps: rows,
        };
      }
    }
    self.postMessage({ key, value, trial });
  } catch (err) {
    self.postMessage({ key, error: String(err.message || err) });
  }
};
