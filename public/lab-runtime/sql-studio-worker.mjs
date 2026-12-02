import { PGlite } from "/lab-assets/postgres/index.js";
import { runStudioSql } from "./sql-studio.mjs";

self.onmessage = async ({ data }) => {
  const db = new PGlite();
  try {
    self.postMessage({ trial: await runStudioSql(db, data.source, data.rows) });
  } catch (error) {
    self.postMessage({ error: String(error?.message || "执行失败。").slice(0,220) });
  } finally {
    await db.close();
  }
};
