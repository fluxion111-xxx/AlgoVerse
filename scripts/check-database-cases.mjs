import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const browser = await chromium.launch({channel: "chrome"});
const page = await browser.newPage({viewport: {width: 1470, height: 930}});
page.setDefaultTimeout(15000);
await page.context().addCookies([{name:"av-room-language", value:"en", url:base}]);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
const button = (scope, name) => scope.getByRole("button", {name, exact:true});
async function open(id) {
  const response = await page.goto(`${base}/experiments/room/database/${id}`, {waitUntil:"domcontentloaded",timeout:45000});
  assert.equal(response.status(), 200);
  await page.getByText("PostgreSQL ready", {exact:true}).waitFor();
  assert.equal(await page.locator(".classroom-repl .cm-content").isVisible(), false);
}
try {
  await open("sql-savepoint-recovery");
  const timeline = page.getByRole("region", {name:"Transaction timeline"});
  const latest = timeline.locator("ol > li").last();
  async function operate(action, sql, open) {
    await button(timeline, action).click();
    await latest.getByText(sql, {exact:true}).waitFor();
    await latest.getByText(open ? "Transaction open" : "No open transaction", {exact:true}).waitFor();
  }
  const debit = "UPDATE public.accounts SET balance = balance - 10 WHERE id = 1 AND balance >= 10 RETURNING id, balance";
  const read = "SELECT id, balance FROM public.accounts ORDER BY id";
  await latest.getByText("100", {exact:true}).waitFor();
  await operate("Begin transaction", "BEGIN", true);
  await operate("Debit account 1 by 10", debit, true);
  await latest.getByText("90", {exact:true}).waitFor();
  await operate("Create savepoint", "SAVEPOINT first_debit", true);
  await operate("Debit account 1 by 10", debit, true);
  await latest.getByText("80", {exact:true}).waitFor();
  await operate("Roll back to savepoint", "ROLLBACK TO SAVEPOINT first_debit", true);
  await operate("Read balances", read, true);
  await latest.getByText("90", {exact:true}).waitFor();
  await operate("Commit", "COMMIT", false);
  await operate("Read balances", read, false);
  await latest.getByText("90", {exact:true}).waitFor();
  console.log("PASS sql-savepoint-recovery: 100 → 90 → savepoint → 80 → rollback to savepoint → 90 → commit → 90");

  await open("transaction-concurrency");
  await operate("Begin transaction", "BEGIN", true);
  await operate("Debit account 1 by 10", debit, true);
  await latest.getByText("90", {exact:true}).waitFor();
  await operate("Roll back", "ROLLBACK", false);
  await operate("Read balances", read, false);
  await latest.getByText("100", {exact:true}).waitFor();
  console.log("PASS single-session rollback: 100 → 90 → 100");

  await open("sql-window-rank-peers");
  const ranks = page.getByRole("region", {name:"Window ranks"});
  const score = id => ranks.locator(`[data-rank-id="${id}"]`);
  await score(2).getByText("2 / 1 / 1", {exact:true}).waitFor();
  await score(3).getByText("3 / 3 / 2", {exact:true}).waitFor();
  await button(ranks, "Rank all rows").click();
  await score(1).getByText("2 / 2 / 2", {exact:true}).waitFor();
  await button(ranks, "Rank within sections").click();
  await ranks.getByLabel("Score for row 2").fill("89");
  await button(ranks, "Update and recalculate").click();
  await score(2).getByText("2 / 2 / 2", {exact:true}).waitFor();
  await score(3).getByText("3 / 3 / 3", {exact:true}).waitFor();
  await button(page, "SQL query").click();
  await page.locator(".classroom-repl .cm-content").fill("SELECT points FROM public.scores WHERE id=2");
  await button(page, "Run SQL").click();
  await page.locator(".PGliteRepl-table").last().getByText("89", {exact:true}).waitFor();
  console.log("PASS sql-window-rank-peers: SQL partition/ties/row number/rank/dense rank, editable scores and independent SELECT");
  assert.deepEqual(errors, []);
} catch (error) {
  console.error("Active experiment", await page.locator("[data-workbench-active] .db-workbench").innerText({timeout:2000}).catch(() => page.url()).then(value => value.slice(-2300)), errors);
  throw error;
} finally { await browser.close(); }
