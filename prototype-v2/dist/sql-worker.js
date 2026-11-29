// One worker and one private in-memory SQLite database per run.
importScripts("./vendor/sqljs-1.17.0/sql-wasm.js");

self.onmessage = async ({ data: config }) => {
  let db;
  let query;
  try {
    const { sqlForConfig } = await import("./engine.js");
    const sql = sqlForConfig(config);
    const SQL = await initSqlJs({ locateFile: name => new URL("./vendor/sqljs-1.17.0/" + name, self.location.href).href });
    db = new SQL.Database();
    db.run("CREATE TABLE learners (id INTEGER PRIMARY KEY, name TEXT NOT NULL); CREATE TABLE scores (learner_id INTEGER PRIMARY KEY, score INTEGER NOT NULL);");
    db.run("INSERT INTO learners VALUES (1, '林一'), (2, '周宁'), (3, '何晴'); INSERT INTO scores VALUES (1, 88), (2, 45);");
    query = db.prepare(sql);
    query.bind({ ":minScore": config.threshold });
    const rows = [];
    while (query.step()) rows.push(query.get());
    const unmatchedCount = rows.filter(([, score]) => score === null).length;
    self.postMessage({
      columns: ["学生", "分数"], rows, sql,
      metrics: { rowCount: rows.length, unmatchedCount },
      steps: ["读入 3 名学生", "读入 2 条成绩", config.placement.toUpperCase() + " 筛选 ≥ " + config.threshold, "返回 " + rows.length + " 行"],
    });
  } catch (error) {
    self.postMessage({ error: error?.message || "SQL 运行失败。" });
  } finally {
    query?.free();
    db?.close();
  }
};
