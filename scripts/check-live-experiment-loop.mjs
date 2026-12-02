import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
// Dispatch intercepted requests through the production API handler. Only the
// local Arlo session/model transport is replaced, with no provider requests.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { shortCircuit: true, url: "data:text/javascript,export {}" };
    if (specifier === "next/headers") return { shortCircuit: true,
      url: "data:text/javascript,export const cookies=()=>new Map([['refreshToken',{value:'live-room-browser-test'}]]); export const headers=()=>new Headers()" };
    if (specifier.startsWith("@/")) return next(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    if (specifier.startsWith(".") && !/\.\w+$/.test(specifier) && context.parentURL?.includes("/src/")) {
      return next(new URL(specifier + ".ts", context.parentURL).href, context);
    }
    return next(specifier, context);
  },
});
process.env.ALGOVERSE_UNIFIED_LOCAL = "true";
process.env.NODE_ENV = "development";
const { POST } = await import("../src/app/api/experiments/assistant/route.ts");
const user = "a1".repeat(12);
const browser = await chromium.launch({ channel: "chrome", headless: true });

async function nativeFrame(page) {
  const frame = page.locator(".room-surface iframe");
  await frame.waitFor();
  return (await frame.elementHandle()).contentFrame();
}

async function conversation(page, room, makeCommand, verify, { testStale = false, fromGuide = false } = {}) {
  let planned;
  const comparisons = [];
  await page.route("**/api/experiments/assistant", async (route) => {
    const request = route.request();
    const body = request.postDataJSON();
    assert.equal(body.room, room);
    const fetchOriginal = globalThis.fetch;
    globalThis.fetch = async (url, options) => {
      assert.equal(String(url), "http://127.0.0.1:3087/api/auth/algoverse");
      const task = JSON.parse(options.body);
      if (task.action === "session") return Response.json({ user: { id: user } });
      assert.equal(task.action, "ai-complete");
      assert.equal(task.expectedUserId, user);
      assert.deepEqual(task.input.current, body.observation.fields);
      let result;
      if (body.action === "room-plan") {
        assert.equal(task.task, "experiment_generation");
        planned = body.observation;
        assert.ok(planned.fields.revision && planned.fields.controls);
        result = { purpose: "Local test proposal", command: makeCommand(planned) };
      } else {
        assert.equal(body.action, "room");
        assert.equal(body.intent, "compare");
        assert.equal(task.task, "experiment_comparison");
        assert.ok(body.baseline && body.observation.fields.runId);
        assert.deepEqual(task.input.baseline, body.baseline.fields);
        comparisons.push(body);
        result = { answer: "Observed both real runs.", next: "Change one input." };
      }
      return Response.json({ model: { label: "local test double" }, text: JSON.stringify(result) });
    };
    try {
      // Next supplies these loopback transport headers in the normal dev launcher.
      const headers = new Headers(request.headers());
      headers.set("host", new URL(request.url()).host);
      headers.set("x-forwarded-for", "127.0.0.1");
      const response = await POST(new Request(request.url(), { method: "POST", headers, body: request.postData() }));
      await route.fulfill({ status: response.status, json: await response.json() });
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  });
  if (fromGuide) {
    await page.getByRole("button", { name: "Ask AI for help", exact: true }).click();
    assert.match(await page.locator("#room-tutor textarea").inputValue(), /first SQL query/);
  } else {
    await page.getByRole("button", { name: "AI tutor", exact: true }).click();
    await page.locator("#room-tutor textarea").fill("Change one variable, run, and compare the result.");
  }
  async function plan() {
    await page.getByRole("button", { name: "Propose an operation" }).click();
    await page.locator("[data-live-plan]").waitFor();
  }
  const apply = () => page.getByRole("button", { name: "Apply and run" }).click();
  await plan();
  if (testStale) {
    // A manual edit after model planning invalidates the pending plan.
    await page.locator(".cm-content").fill("SELECT 1");
    await apply();
    await page.getByRole("alert").getByText(/Run did not complete/).waitFor();
    assert.equal(comparisons.length, 0);
    await plan();
  }
  await apply();
  await page.getByText("Observed both real runs.", { exact: true }).waitFor({ timeout: 15000 });
  await page.getByText("Measured changes", { exact: true }).click();
  await page.locator("[data-live-evidence] dt").first().waitFor();
  assert.equal(comparisons.length, 1);
  assert.deepEqual(comparisons[0].baseline, planned);
  await verify(comparisons[0].observation, planned);
}

async function openBlankDatabase(page, name) {
  await page.goto(`${base}/experiments/room/database?mode=explore`);
  await page.getByRole("button", { name: "New blank database" }).click();
  const createDb = page.getByRole("dialog", { name: "Create database" });
  await createDb.getByRole("textbox", { name: "Database name" }).fill(name);
  await createDb.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByText("The database is empty. Create a table here or use SQL.", { exact: true }).waitFor();
}

async function guideActions(page, room, steps) {
  let planned;
  let completedRequests = 0;
  let sawDialogue = false;
  await page.route("**/api/experiments/assistant", async (route) => {
    const request = route.request(), body = request.postDataJSON();
    const oldFetch = globalThis.fetch;
    try {
      globalThis.fetch = async (_, options) => {
        const call = JSON.parse(options.body);
        if (call.action === "session") return Response.json({ user: { id: user } });
        assert.equal(call.expectedUserId, user);
        assert.ok(call.input.guide);
        if (body.action === "room-plan") {
          assert.equal(call.input.guide.canExecute, true);
          planned = call.input.guide.step;
          if (call.input.dialogue?.length) sawDialogue = true;
          return Response.json({ model: { label: "local test double" }, text: JSON.stringify({ purpose: "Run the selected guide step", command: { kind: "guide-step", step: planned } }) });
        }
        assert.equal(call.input.guide.step, planned);
        assert.ok(call.input.current.revision);
        completedRequests++;
        return Response.json({ model: { label: "local test double" }, text: JSON.stringify({ answer: "Read the actual workbench state.", next: "Check the next control." }) });
      };
      const headers = new Headers(request.headers());
      headers.set("host", new URL(request.url()).host);
      headers.set("x-forwarded-for", "127.0.0.1");
      const response = await POST(new Request(request.url(), { method: "POST", headers, body: request.postData() }));
      await route.fulfill({ status: response.status, json: await response.json() });
    } finally { globalThis.fetch = oldFetch; }
  });
  await page.goto(`${base}/experiments/room/${room}`);
  for (const [index, expected] of steps.entries()) {
    await page.locator(`#beginner-guide[data-guide-step="${expected}"]`).waitFor();
    // The action can only be planned after the guide has sampled the live engine.
    await page.locator('#beginner-guide[data-guide-ready="true"]').waitFor();
    await page.getByRole("button", { name: "Ask AI for help", exact: true }).click();
    await page.getByRole("button", { name: "Propose an operation", exact: true }).click();
    await page.locator("[data-live-plan]").getByText(new RegExp(expected)).waitFor();
    assert.equal(completedRequests, index);
    await page.getByRole("button", { name: "Apply and run", exact: true }).click();
    await page.locator(`#beginner-guide[data-verified-steps="${index + 1}"]`).waitFor();
    await page.locator('#room-tutor section[aria-live="polite"]').getByText("Read the actual workbench state.", { exact: true }).waitFor();
    assert.equal(completedRequests, index + 1);
    await page.getByRole("button", { name: "Close tutor", exact: true }).click();
    await page.locator("#room-tutor").waitFor({state:"hidden"});
  }
  await page.locator('#beginner-guide[data-guide-step="complete"]').waitFor();
  assert.ok(sawDialogue);
  const source = page.url();
  await page.locator("[data-workbench-active] [data-workspace-switch]").click();
  await page.getByRole("link", {name:"Free practice", exact:true}).click();
  await page.waitForURL(`**/experiments/room/${room}?mode=explore`);
  await page.getByRole("button", {name:"Previous experiment", exact:true}).click();
  await page.waitForURL(source);
  await page.locator('#beginner-guide[data-guide-step="complete"]').waitFor();
  // The common cleanup checks the bilingual tutor without sending a request.
  await page.getByRole("button", {name:"AI tutor", exact:true}).click();
  await page.locator('[data-workbench-active] #room-tutor').getByText("Earlier in this experiment", {exact:true}).waitFor();
}

const checks = {
  async "guide-actions-circuits"(page) { await guideActions(page, "circuits", ["input", "output", "wire", "signal", "verify"]); },
  async "guide-actions-database"(page) { await guideActions(page, "database", ["browse", "query", "baseline", "index", "compare"]); },
  async "guide-actions-networks"(page) { await guideActions(page, "networks", ["device", "link", "address", "send", "receive"]); },
  async circuits(page) {
    await page.goto(`${base}/experiments/room/circuits/digital-full-adder`);
    const frame = await nativeFrame(page);
    await frame.waitForFunction(() => document.body?.dataset.courseProject === "digital-full-adder");
    const pin = await frame.evaluate(() => {
      const node = globalScope.Input.find((item) => item.label === "B");
      return { x: node.x * globalScope.scale + globalScope.ox, y: node.y * globalScope.scale + globalScope.oy };
    });
    await frame.locator("#simulationArea").click({ position: pin, delay: 120 });
    await frame.waitForFunction(() => globalScope.Output.some((item) => item.label === "S" && item.state === 1));
    const beforeImage = await frame.locator("#simulationArea").screenshot();
    await conversation(page, "circuits", (before) => {
      const pins = JSON.parse(before.fields.controls);
      assert.equal(pins.find((input) => input.label === "B").value, 1);
      return { kind: "circuit-run", inputs: [{ index: pins.find((input) => input.label === "A").index, value: 1 }] };
    }, async (after) => {
      const expected = { S: 0, Cout: 1 };
      assert.deepEqual(Object.fromEntries(JSON.parse(after.fields.outputs).map(({ label, value }) => [label, value])), expected);
      assert.deepEqual(await frame.evaluate(() => Object.fromEntries(globalScope.Output.map((item) => [item.label, item.state]))), expected);
      assert.notDeepEqual(await frame.locator("#simulationArea").screenshot(), beforeImage);
    });
  },
  async database(page) {
    await openBlankDatabase(page, "assistant_test");
    const editor = page.locator(".classroom-repl .cm-content");
    await editor.waitFor();
    for (const sql of ["CREATE TABLE measurements (amount integer)", "INSERT INTO measurements VALUES (4), (7)", "SELECT SUM(amount) FROM measurements"]) {
      await editor.fill(sql);
      await editor.press("Enter");
      await page.locator(".PGliteRepl-query").getByText(sql, { exact: true }).waitFor();
    }
    await page.locator(".PGliteRepl-table").getByText("11", { exact: true }).waitFor();
    await conversation(page, "database", (before) => {
      assert.deepEqual(JSON.parse(before.fields.rows), [[11]]);
      assert.ok(before.fields.controls.includes("measurements"));
      return { kind: "database-run", sql: "SELECT SUM(amount) FROM measurements WHERE amount >= 5" };
    }, async (after) => {
      assert.deepEqual(JSON.parse(after.fields.rows), [[7]]);
      await page.locator(".PGliteRepl-table").getByText("7", { exact: true }).waitFor();
      assert.match(await editor.innerText(), /amount >= 5/);
    }, { testStale: true });
  },
  async "database-seed"(page) {
    await openBlankDatabase(page, "assistant_seed_test");
    await conversation(page, "database", (before) => {
      assert.deepEqual(JSON.parse(before.fields.controls), []);
      return { kind: "database-seed", table: "lab_scores", columns: [{ name: "score", type: "integer" }], rows: [[17], [23]] };
    }, async (after) => {
      assert.equal(after.fields.affectedRows, "2");
      assert.ok(after.fields.controls.includes("lab_scores"));
      const grid = page.getByRole("grid", { name: "lab_scores Data" });
      await grid.getByRole("gridcell", { name: "23", exact: true }).waitFor();
      await page.getByRole("button", { name: "SQL query", exact: true }).click();
      const editor = page.locator(".classroom-repl .cm-content");
      await editor.fill("SELECT SUM(score) FROM lab_scores");
      await page.getByRole("button", { name: "Run SQL", exact: true }).click();
      await page.locator(".PGliteRepl-table").getByText("40", { exact: true }).waitFor();
    });
  },
  async "database-guide"(page) {
    await page.goto(`${base}/experiments/room/database/postgres-query-plan`);
    await page.locator('[data-guide-control="orders"][data-guide-mark]').click();
    await page.locator('#beginner-guide[data-guide-step="query"]').waitFor();
    await page.getByRole("button", { name: "Load example", exact: true }).click();
    const editor = page.locator(".classroom-repl .cm-content");
    await editor.fill("SELECT missing_field FROM orders");
    await page.getByRole("button", { name: "Run SQL", exact: true }).click();
    await page.locator("#beginner-guide [role=status]").getByText(/missing_field/).waitFor();
    await conversation(page, "database", (before) => {
      assert.match(before.fields.error, /missing_field/);
      return { kind: "database-run", sql: "SELECT id FROM orders WHERE bucket = 3;" };
    }, async (after) => {
      assert.equal(after.fields.returnedRows, "12");
      assert.equal(after.fields.error, undefined);
      await page.locator('#beginner-guide[data-guide-step="baseline"]').waitFor();
    }, { fromGuide: true });
  },
  async networks(page) {
    await page.goto(`${base}/experiments/room/networks?mode=explore`);
    const frame = await nativeFrame(page);
    await frame.getByRole("button", { name: /Desktop/ }).click();
    await frame.getByTestId("canvas").click({ position: { x: 180, y: 250 } });
    await frame.waitForFunction(() => Object.keys(window.__netsim?.get().st?.nodes ?? {}).length === 1);
    await frame.getByTestId("labs").click();
    await frame.locator(".lab-card").first().click();
    await frame.waitForFunction(() => window.__netsim?.get().st?.scenario?.id === "gs-first-ping");
    await frame.getByTestId("lab-collapse").click();
    await frame.getByTestId("canvas").dblclick({ position: { x: 140, y: 300 } });
    await frame.getByTestId("tab-terminal").click();
    await frame.getByTestId("terminal-in").fill("ping -c 2 192.168.1.20");
    await frame.getByTestId("terminal-in").press("Enter");
    await frame.getByTestId("popup-close").click();
    await frame.getByTestId("btn-turbo").click();
    await frame.waitForFunction(() => {
      const state = window.__netsim.get().st;
      return state.mode === "paused" && state.scenario.results.some((check) => check.id === "ping" && check.pass);
    });
    await conversation(page, "networks", (before) => {
      const { nodes, links } = JSON.parse(before.fields.controls);
      const [source, target] = nodes.filter((n) => n.type === "host");
      return { kind: "network-run", linkId: links[0].id, delayMs: 18, lossPercent: 100, probe: { from: source.id, to: target.id } };
    }, async (after, before) => {
      assert.deepEqual(JSON.parse(before.fields.wireLosses), []);
      assert.ok(JSON.parse(after.fields.wireLosses).length > 0);
      const [baseline] = JSON.parse(before.fields.probes);
      const [result] = JSON.parse(after.fields.probes);
      assert.ok(baseline.received > 0 && baseline.averageRttMs > 0);
      assert.equal(result.node, baseline.node);
      assert.equal(result.target, baseline.target);
      assert.equal(result.sent, 2);
      assert.equal(result.received, 0);
      assert.equal(result.lossPercent, 100);
      assert.equal(result.averageRttMs, null);
      await page.getByText("Connectivity and round-trip time", { exact: true }).waitFor();
      assert.ok(await frame.evaluate(() => Object.values(window.__netsim.get().st.links).some((link) => link.delayUs === 18000 && link.lossPct === 100)));
    });
  },
};

try {
  for (const [room, run] of Object.entries(checks)) {
    if (process.argv[2] && room !== process.argv[2]) continue;
    const page = await browser.newPage({ viewport: { width: 1510, height: 930 } });
    page.setDefaultTimeout(10000);
    await page.context().addCookies([{ name: "av-room-language", value: "en", url: base }]);
    try {
      await run(page);
      await page.locator("[data-workbench-active] [data-room-settings]").click();
      await page.getByRole("combobox", { name: "Language / 语言" }).selectOption("zh");
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "拟定实验操作" }).waitFor();
      console.log(`PASS ${room}: the assistant proposal operated on the visible engine and compared its real results`);
    } catch (error) {
      console.error(`FAIL ${room}`, error.message, (await page.locator("#room-tutor [role=alert]").allTextContents()).join(" "));
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
