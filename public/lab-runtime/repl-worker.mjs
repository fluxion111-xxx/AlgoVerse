import { PGlite } from "/lab-assets/postgres/index.js";
import { guidePlan, guideSelect, validateLiveReadSql, validateStudioSql } from "./sql-studio.mjs";
import { changeTable, createTableWithRows, inspectCatalog, inspectRelationships, readTable } from "./database-operations.mjs";
let db;
let fixture = true;
let freePractice = false;
let queue = Promise.resolve();
const schemaSql = "SELECT table_schema AS schema, table_name AS table, array_agg(column_name ORDER BY ordinal_position) AS columns FROM information_schema.columns WHERE table_schema='public' GROUP BY table_schema,table_name ORDER BY table_name";
self.onmessage = ({ data }) => {
  queue = queue.then(() => execute(data));
};
async function execute({ key, kind, sql, input }) {
  try {
    let value, trial, affected;
    if (kind === "init") {
      const { storage, dataset } = input;
      freePractice = input.free === true;
      if (storage) {
        await new Promise((resolve, reject) => {
          navigator.locks.request(storage, { ifAvailable: true }, (lock) => {
            if (!lock) { reject(Error("This database is open in another tab")); return; }
            resolve();
            return new Promise(() => {});
          }).catch(reject);
        });
      }
      db = new PGlite(storage ? `idb://${storage}` : undefined);
      fixture = dataset === "orders";
      if (fixture) await db.exec(`CREATE TABLE customers(id int PRIMARY KEY,region text);
       CREATE TABLE orders(id int PRIMARY KEY,customer_id int,bucket int,amount int,discount int,status text);
       INSERT INTO customers SELECT n, (ARRAY['east','west','south'])[1+n%3] FROM generate_series(1,128)n;
       INSERT INTO orders SELECT n,1+n%120,1+n%1000,(n*7)%151,CASE WHEN n%5=0 THEN NULL ELSE n%3 END,(ARRAY['new','paid','closed'])[1+n%3] FROM generate_series(1,12000)n;
       ANALYZE;`);
      if (dataset === "accounts") await db.exec(`CREATE TABLE accounts(id int PRIMARY KEY, balance int NOT NULL CHECK (balance >= 0));
        INSERT INTO accounts VALUES (1,100), (2,80), (3,120);`);
      if (dataset === "scores") await db.exec(`CREATE TABLE scores(id int PRIMARY KEY, section text NOT NULL, points int NOT NULL CHECK (points BETWEEN 0 AND 100));
        INSERT INTO scores VALUES (1,'A',90), (2,'A',90), (3,'A',78), (4,'B',93), (5,'B',84), (6,'B',84);`);
      if (dataset === "ancestry") await db.exec(`CREATE TABLE members(id int PRIMARY KEY, parent_id int REFERENCES members(id)); INSERT INTO members VALUES (1,NULL),(2,1),(3,1),(4,2);`);
      if (dataset === "foreign") await db.exec(`CREATE TABLE teams(id int PRIMARY KEY); CREATE TABLE memberships(id int PRIMARY KEY,team_id int NOT NULL REFERENCES teams(id)); INSERT INTO teams VALUES (1); INSERT INTO memberships VALUES (2,1);`);
      if (dataset === "predicate") await db.exec(`CREATE TABLE tickets(id int PRIMARY KEY, tracking int NOT NULL, status text NOT NULL); INSERT INTO tickets SELECT n,n,CASE WHEN n%100=0 THEN 'open' ELSE 'closed' END FROM generate_series(1,20000)n; ANALYZE tickets;`);
      await db.exec("SET statement_timeout='2500ms'; SET work_mem='4MB';");
    } else if (kind === "catalog") {
      value = { tables: await inspectCatalog(db), relationships: await inspectRelationships(db) };
    } else if (kind === "table") {
      value = await readTable(db, input);
    } else if (kind === "change") {
      affected = await changeTable(db, input);
    } else if (kind === "seed") {
      const seeded = await createTableWithRows(db, input);
      value = seeded;
      affected = seeded.count;
    } else if (kind === "schema") {
      value = await db.query(schemaSql);
    } else if (typeof sql === "string" && sql.trim().startsWith("\\")) {
      const command = sql.trim();
      if (/^\\d(?:t)?$/i.test(command)) {
        value = await db.exec(
          "SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name",
          { rowMode: "array" },
        );
      } else {
        const relation = /^\\d\s+([a-z_][a-z0-9_]{0,62})$/i.exec(command);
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
      let query;
      const beginnerPlan = kind === "assistant" && sql === guidePlan;
      if (kind === "assistant") query = validateLiveReadSql(beginnerPlan ? guideSelect : sql);
      else {
        try { query = validateStudioSql(sql); } catch { /* Fall back to the session's native SQL parser. */ }
      }
      if (!query) {
        if (typeof sql !== "string" || sql.length > 12000) throw Error("SQL exceeds 12000 characters");
        value = freePractice && kind === "exec" ? await db.exec(sql, { rowMode: "array" })
          : [await db.query(sql, [], { rowMode: "array" })];
        fixture = false;
      } else {
        if (query.index) await db.exec(query.index);
        const bounded = beginnerPlan ? guidePlan : query.explain
          ? (kind !== "assistant" || query.analyze ? "EXPLAIN ANALYZE " : "EXPLAIN ") + query.sql
          : "SELECT * FROM (" + query.sql + ") AS answer LIMIT 200";
        if (kind === "assistant") {
          if (db.isInTransaction()) throw Error("Finish the current transaction before running an assistant query");
          value = await db.transaction(async (tx) => {
            await tx.exec("SET TRANSACTION READ ONLY; SET LOCAL search_path=pg_catalog,public;");
            return [await tx.query(bounded, [], { rowMode: "array" })];
          });
        } else {
          value = await db.exec(bounded, { rowMode: "array" });
        }
        if (query.explain && fixture && kind !== "assistant") {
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
    }
    const observes = ["init", "exec", "assistant", "seed", "change"].includes(kind);
    // A failed manual SQL statement can leave its transaction aborted. Let the editor run ROLLBACK.
    const controls = observes ? await db.query(schemaSql).then((result) => result.rows.slice(0, 16), () => undefined) : undefined;
    if (["exec", "assistant"].includes(kind) && Array.isArray(value)) value = value.map((result) => ({ ...result, totalRows: result.rows.length, rows: result.rows.slice(0, 500) }));
    self.postMessage({ key, value, trial, controls, affected, inTransaction: db.isInTransaction() });
  } catch (err) {
    self.postMessage({ key, error: String(err.message || err), inTransaction: db?.isInTransaction() });
  }
}
