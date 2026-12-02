import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1480, height: 960 } });
page.setDefaultTimeout(15000);
await page.context().addCookies([{ name: "av-room-language", value: "en", url: base }]);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const button = (name) => page.getByRole("button", { name, exact: true });
const editor = page.locator(".classroom-repl .cm-content");
async function open(url) {
  const start = performance.now();
  await page.goto(base + url);
  await page.getByText("PostgreSQL ready", { exact: true }).waitFor();
  return Math.round(performance.now() - start);
}
async function run(sql, expected) {
  await button("SQL query").click();
  await editor.fill(sql);
  const start = performance.now();
  await button("Run SQL").click();
  const response = page.locator(".PGliteRepl-output > div").filter({ has: page.locator(".PGliteRepl-query").getByText(sql, {exact: true}) }).last();
  await response.waitFor();
  if (expected !== undefined) await response.getByText(expected, { exact: true }).waitFor();
  return Math.round(performance.now() - start);
}
async function explain(expected) {
  const start = performance.now();
  await button("Explain plan").click();
  const frame = page.frameLocator("iframe.db-plan-frame");
  await frame.getByText(expected, { exact: false }).first().waitFor({ state: "attached" });
  assert.doesNotMatch(await frame.locator("body").innerText(), /Couldn't parse plan/);
  return Math.round(performance.now() - start);
}
async function createDatabase(name) {
  await button("New blank database").click();
  const dialog = page.getByRole("dialog", {name: "Create database"});
  await dialog.getByRole("textbox", {name: "Database name"}).fill(name);
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByText("The database is empty. Create a table here or use SQL.", {exact: true}).waitFor();
  await editor.waitFor();
}

try {
  const initial = await open("/experiments/room/database/postgres-query-plan");
  await page.getByRole("button", {name: /public\.\s*orders/}).click();
  const orders = page.getByRole("grid", {name: "orders Data"});
  await orders.waitFor();
  assert.equal(await orders.getAttribute("aria-rowcount"), "101");
  await button("Next page").click();
  await page.getByText("Page 2 · 100 rows per page", { exact: true }).waitFor();
  await button("Columns").click();
  await page.getByRole("cell", {name: "bucket", exact: true}).waitFor();
  await button("SQL query").click();
  await editor.fill("EXPLAIN ANALYZE SELECT id FROM orders WHERE bucket = 3");
  const visualFirst = await explain("Seq Scan");
  await page.locator("[data-room-settings]").click();
  await page.getByRole("combobox", {name: "Language / 语言"}).selectOption("zh");
  const planFrame = page.frameLocator("iframe.db-plan-frame");
  await planFrame.getByText("计划图", {exact:true}).waitFor();
  assert.equal(await planFrame.locator("html").getAttribute("data-bs-theme"), "dark");
  if (!(await page.getByRole("combobox", {name: "Language / 语言"}).isVisible())) await page.locator("[data-room-settings]").click();
  await page.getByRole("combobox", {name: "Language / 语言"}).selectOption("en");
  await page.keyboard.press("Escape");
  await button("Indexes").click();
  await button("New index").click();
  await page.getByRole("textbox", {name: "Index name"}).fill("orders_bucket_test");
  await page.getByRole("checkbox", {name: "bucket", exact: true}).check();
  await button("Create").click();
  await page.getByRole("cell", {name: "orders_bucket_test", exact: true}).waitFor();
  await button("SQL query").click();
  const visualSecond = await explain("Index Scan");
  await button("Indexes").click();
  await page.getByRole("row", {name: /orders_bucket_test/}).getByRole("button", {name: "Drop", exact: true}).click();
  await page.locator(".db-table-view .db-actions").filter({hasText: "Drop this index?"}).getByRole("button", {name: "Drop", exact: true}).click();
  await page.getByRole("cell", {name: "orders_bucket_test", exact: true}).waitFor({state: "detached"});
  // The drop is confirmed against PostgreSQL, not just the UI's list.
  await run("SELECT COUNT(*) FROM pg_indexes WHERE indexname = 'orders_bucket_test'", "0");

  await open("/experiments/room/database?mode=explore");
  await createDatabase("workbench_a");
  await button("New table").click();
  const tableForm = page.getByRole("dialog", {name: "New table"});
  await tableForm.getByRole("textbox", {name: "Name", exact: true}).fill("measurements");
  await tableForm.getByRole("textbox", {name: "Column name 1"}).fill("amount");
  await tableForm.getByRole("combobox", {name: "Data type 1"}).selectOption("integer");
  await tableForm.getByRole("button", {name: "Create", exact: true}).click();
  await page.getByText("This table is empty.", {exact: true}).waitFor();
  await button("Add row").click();
  await page.getByRole("textbox", {name: "amount", exact: true}).fill("4");
  await page.locator(".db-table-view form").getByRole("button", {name: "Add row", exact: true}).click();
  const grid = page.getByRole("grid", {name: "measurements Data"});
  await grid.getByRole("gridcell", {name: "4", exact: true}).dblclick();
  const cell = grid.getByRole("textbox", {name: "amount", exact: true});
  await cell.fill("12");
  await cell.press("Enter");
  await button("SQL query").click();
  await button("Data").click();
  await button("Save edits (1)").click();
  await grid.getByRole("gridcell", {name: "12", exact: true}).waitFor();
  const query = await run("SELECT SUM(amount) FROM measurements", "12");
  await createDatabase("workbench_b");
  const picker = page.getByRole("combobox", {name: "Databases"});
  await picker.selectOption({label: "workbench_a"});
  await page.getByRole("button", {name: /public\.\s*measurements/}).waitFor();
  await page.reload();
  await page.getByRole("button", {name: /public\.\s*measurements/}).click();
  await grid.getByRole("gridcell", {name: "12", exact: true}).waitFor();
  await grid.getByRole("row", {name: /12/}).getByRole("checkbox").check();
  await button("Delete selected rows").click();
  await button("Drop").click();
  await page.getByText("This table is empty.", {exact: true}).waitFor();
  await open("/experiments/room/database/transaction-concurrency");
  await run("SELECT balance FROM accounts WHERE id = 1", "100");
  await run("BEGIN");
  await run("UPDATE accounts SET balance = 50 WHERE id = 1");
  await run("SELECT balance FROM accounts WHERE id = 1", "50");
  await run("ROLLBACK");
  await run("SELECT balance FROM accounts WHERE id = 1", "100");
  await open("/experiments/room/database/b-plus-tree");
  await run("SELECT 44 AS switch_check", "44");
  await page.locator("[data-workbench-active] [data-workspace-switch]").click();
  await page.getByRole("link", {name: "B+ tree visualizer", exact: true}).click();
  await page.locator("[data-workbench-active]").frameLocator(".room-surface iframe").locator("#algorithmSpecificControls").waitFor();
  await page.locator("[data-workbench-active] [data-workspace-switch]").click();
  await page.getByRole("link", {name: "Database workbench", exact: true}).click();
  const active = page.locator("[data-workbench-active]");
  await active.getByText("PostgreSQL ready", {exact: true}).waitFor();
  await active.locator(".PGliteRepl-table").getByText("44", {exact: true}).waitFor();
  await page.locator("[data-workbench-active] [data-room-settings]").click();
  await page.getByRole("combobox", {name: "Language / 语言"}).selectOption("zh");
  await page.keyboard.press("Escape");
  await page.getByRole("region", {name: "数据库工作台"}).waitFor();
  await page.setViewportSize({width: 430, height: 900});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({initial, query, visualFirst, visualSecond, checked: "course data, paging, fields, SQL, index-create/drop, real plan before/after, create/switch/reopen databases, create table, insert/update/delete, language, mobile"}));
} finally {
  await browser.close();
}
