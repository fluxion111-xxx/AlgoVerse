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
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });

async function nativeFrame(page) {
  const frame = page.locator(".room-surface iframe");
  await frame.waitFor();
  return (await frame.elementHandle()).contentFrame();
}

async function conversation(page, room, makeCommand, verify, { testStale = false, fromGuide = false, editOnly = false } = {}) {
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
        assert.ok(body.baseline && (room === "programming" ? body.observation.fields.engine : body.observation.fields.runId));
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
  const apply = () => page.getByRole("button", { name: editOnly ? "Apply code edit" : "Apply and run" }).click();
  await plan();
  if (editOnly) {
    await apply();
    await page.getByText("Code updated. Run it when ready.", { exact: true }).waitFor();
    assert.equal(comparisons.length, 0);
    await verify();
    return;
  }
  if (testStale) {
    // A manual edit after model planning invalidates the pending plan.
    await page.locator(".cm-content").fill(room === "programming" ? "print(3)\n" : "SELECT 1");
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
    try {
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
    } catch (error) {
      const ui = await page.locator("[data-workbench-active]").evaluate(shell => ({
        step: document.getElementById("beginner-guide")?.getAttribute("data-guide-step"),
        panel: document.getElementById("room-tutor")?.textContent?.slice(0, 100),
        overlay: history.state?.avRoomOverlay?.view,
        tutor: shell.querySelector("[data-room-ai]")?.getAttribute("aria-expanded"),
        task: shell.querySelector("[data-workspace-switch]")?.textContent?.trim(),
      })).catch(() => ({}));
      throw Error(`${room} / ${expected} [${JSON.stringify(ui)}] ${error.message}`, {cause:error});
    }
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
  async programming(page) {
    page.setDefaultTimeout(20000);
    await page.goto(`${base}/experiments/room/programming`, { waitUntil: "domcontentloaded", timeout: 45000 });
    const bench = page.locator("[data-program-workbench]");
    await bench.getByRole("button", { name: "Source and input", exact: true }).click();
    const editor = bench.locator(".cm-content");
    await editor.fill("print(2)\n");
    const initialRun = page.waitForResponse((response) => response.url().endsWith("/api/experiments/program"));
    await bench.getByRole("button", { name: "Run", exact: true }).press("Enter");
    const initialResult = await (await initialRun).json();
    assert.equal(initialResult.stdout?.trim(), "2", JSON.stringify(initialResult));
    await bench.locator('[data-program-status="ok"]').waitFor();
    const proposal = "x = 6\nprint(x * 9)\n";
    let runs = 0;
    page.on("request", (request) => { if (request.url().endsWith("/api/experiments/program")) runs++; });
    await conversation(page, "programming", (before) => {
      assert.equal(before.fields.language, "python");
      assert.equal(runs, 0);
      return { kind: "program", language: "python", mode: "debug", source: proposal };
    }, async (after, before) => {
      assert.equal(before.fields.source, "print(3)\n");
      assert.equal(after.fields.source, proposal);
      assert.equal(after.fields.lastOutput.trim(), "54");
      assert.ok(after.fields.line && JSON.parse(after.fields.frames).length);
      assert.equal(runs, 1);
      await bench.locator('[data-program-output="output"]').getByText("54", { exact: true }).waitFor();
    }, { testStale: true });
  },
  async "programming-edit"(page) {
    page.setDefaultTimeout(20000);
    await page.goto(`${base}/experiments/room/programming`, { waitUntil: "domcontentloaded", timeout: 45000 });
    const bench = page.locator("[data-program-workbench]");
    await bench.locator("[data-program-visual]").waitFor();
    assert.equal(await bench.locator(".cm-content").count(), 0);
    let runs = 0;
    page.on("request", (request) => { if (request.url().endsWith("/api/experiments/program")) runs++; });
    await conversation(page, "programming", () => ({ kind: "program", language: "python", mode: "edit", source: "print(77)\n" }), async () => {
      assert.equal((await page.locator("[data-program-workbench] .cm-content").innerText()).trim(), "print(77)");
      assert.equal(runs, 0);
    }, { editOnly: true });
  },
  async "programming-course"(page) {
    await page.goto(`${base}/experiments/room/programming/python-nested-copy`, { waitUntil:"domcontentloaded", timeout:45000 });
    const bench = page.locator("[data-program-lesson='python-nested-copy']");
    await bench.locator("[data-observed='alias']").waitFor();
    await conversation(page, "programming", before => {
      assert.equal(before.fields.lesson, "python-nested-copy");
      assert.match(before.fields.lastOutput, /row_shared True/);
      return {kind:"program",mode:"debug",language:"python",source:before.fields.source.replace("source.copy()", "[row.copy() for row in source]")};
    }, async after => {
      assert.equal(after.fields.lesson, "python-nested-copy");
      assert.match(after.fields.lastOutput, /row_shared False/);
      await bench.locator("[data-observed='alias']").getByRole("img", {name:"The names refer to separate lists"}).waitFor();
    });
  },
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
    await page.getByRole("button", { name: "SQL query", exact: true }).click();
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
    const initialNodes = await frame.locator('[data-testid="canvas"]').evaluate(() => Object.keys(window.__netsim.get().st.nodes).length);
    await frame.getByRole("button", { name: /Desktop/ }).click();
    await frame.getByTestId("canvas").click({ position: { x: 180, y: 250 } });
    await frame.waitForFunction(initial => Object.keys(window.__netsim.get().st.nodes).length === initial + 1, initialNodes);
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

// For the other rooms, inspect one actual course activity per engine via the
// same API a student uses. The model fixture echoes one measured field.
const observations = [
  { room: "learning", task: "train-fit-residual", engine: "ml.js · Linear regression", field: "lossTrain",
    prepare: page => page.getByRole("slider", { name: /Sample Y coordinate/ }).fill("0"),
    verify: fields => assert.ok(Number.isFinite(Number(fields.lossTrain))) },
  { room: "graphics", task: "camera-projection", engine: "WebGL2 Fundamentals · 3D Camera", field: "projection",
    prepare: async page => (await nativeFrame(page)).locator("#projectionMode label").click(),
    verify: fields => assert.equal(JSON.parse(fields.projection).mode, "orthographic") },
  { room: "git", task: "git-index-worktree", engine: "isomorphic-git · Local repository", field: "command",
    prepare: async page => {
      await page.locator("[data-git-zone='1']").getByText("版本一", {exact:true}).waitFor();
      await page.getByRole("button", {name:"Stage", exact:true}).click();
      await page.locator("[data-git-zone='1']").getByText("版本二", {exact:true}).waitFor();
    },
    verify: fields => assert.equal(JSON.parse(fields.graph).index, "版本二") },
  { room: "events", task: "message-lamport", engine: "Lamport clocks", field: "time",
    prepare: page => page.locator("[data-clock-workbench]").getByRole("button", {name:"Next", exact:true}).click(),
    verify: fields => assert.ok(Number(fields.time) > 0 && Object.keys(JSON.parse(fields.servers)).length >= 2) },
  { room: "compiler", task: "syntax-cyk-membership", engine: "OpenDSA · OpenFLAP CYK", field: "status",
    prepare: async page => {
      await page.getByRole("button", {name:"abab", exact:true}).click();
      for (let n=0; n<3; n++) await page.getByRole("button",{name:"Longer spans"}).click();
      await page.getByText(/4 \/ 4 Not derivable from S/).waitFor();
    },
    verify: fields => assert.equal(JSON.parse(fields.syntax).accepted, false) },
  { room: "structures", task: "pathfinding", engine: "Dijkstra / A*", field: "animation",
    prepare: async page => {
      await page.getByRole("button", {name:"Run both algorithms"}).click();
      const progress = page.getByRole("slider", {name:"Search progress"});
      await progress.fill(await progress.getAttribute("max"));
      assert.ok(Number(await progress.inputValue()) > 0);
    },
    verify: fields => assert.equal(JSON.parse(fields.commands).length, 2) },
  { room: "systems", task: "page-replacement", engine: "FIFO / LRU / OPT", field: "playback",
    prepare: page => page.getByRole("slider", {name:"Reference progress"}).fill("12"),
    verify: fields => assert.equal(JSON.parse(fields.lastRun).length, 3) },
];

async function readCourseState(page, test) {
  let measured;
  let responseError;
  await page.route("**/api/experiments/assistant", async route => {
    const request = route.request(), body = request.postDataJSON(), oldFetch = globalThis.fetch;
    try {
      const respond = async (url, options) => {
        assert.equal(String(url), "http://127.0.0.1:3087/api/auth/algoverse");
        const call = JSON.parse(options.body);
        if (call.action === "session") return Response.json({user:{id:user}});
        assert.equal(call.action, "ai-complete");
        assert.equal(call.expectedUserId, user);
        assert.equal(call.task, "experiment_diagnosis");
        assert.equal(call.input.experiment.id, test.task);
        assert.equal(call.input.environment, test.engine);
        assert.equal(call.input.intent, "analyze");
        assert.deepEqual(call.input.current, body.observation.fields);
        test.verify(call.input.current);
        measured = call.input.current[test.field];
        assert.ok(measured);
        return Response.json({model:{label:"local test double"}, text:JSON.stringify({answer:`Observed ${measured}`, next:"Change one input."})});
      };
      globalThis.fetch = (...args) => respond(...args).catch(error => {
        responseError = error;
        throw error;
      });
      const headers = new Headers(request.headers());
      headers.set("host",new URL(request.url()).host);
      headers.set("x-forwarded-for","127.0.0.1");
      const response = await POST(new Request(request.url(), {method:"POST", headers, body:request.postData()}));
      const json = await response.json();
      if (!response.ok) responseError ??= new Error(`Assistant returned ${response.status}: ${JSON.stringify(json)}`);
      await route.fulfill({status:response.status, json});
    } finally { globalThis.fetch = oldFetch; }
  });
  await page.goto(`${base}/experiments/room/${test.room}/${test.task}`, {waitUntil:"domcontentloaded", timeout:45000});
  await page.locator("[data-workspace-switch]:enabled").waitFor();
  await test.prepare(page);
  await page.getByRole("button", {name:"AI tutor", exact:true}).click();
  const tutor = page.locator("#room-tutor");
  await tutor.getByRole("combobox").selectOption("analyze");
  await tutor.locator("textarea").fill("What does the current observation show?");
  await tutor.getByRole("button", {name:"Send with current data", exact:true}).click();
  try {
    await tutor.getByText("Change one input.", {exact:true}).waitFor();
  } catch (error) {
    throw responseError ?? error;
  }
  await tutor.getByText(`Observed ${measured}`, {exact:true}).waitFor();
}

try {
  for (const test of observations) checks[`observation-${test.room}`] = page => readCourseState(page, test);
  for (const [room, run] of Object.entries(checks)) {
    if (process.argv[2] && !process.argv[2].split(",").includes(room)) continue;
    const page = await browser.newPage({ viewport: { width: 1510, height: 930 } });
    page.setDefaultTimeout(20000);
    await page.context().addCookies([{ name: "av-room-language", value: "en", url: base }]);
    try {
      await run(page);
      if (room.startsWith("observation-")) {
        console.log(`PASS ${room}: manual operation and its real experimental state reached the correct course, engine and AI task`);
        continue;
      }
      await page.locator("[data-workbench-active] [data-room-settings]").click();
      await page.getByRole("combobox", { name: "Language / 语言" }).selectOption("zh");
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "拟定实验操作" }).waitFor();
      console.log(room === "programming-edit" ? "PASS programming-edit: confirmation updated the visible editor without starting a run"
        : `PASS ${room}: the assistant proposal operated on the visible engine and compared its real results`);
    } catch (error) {
      const alerts = await page.locator("#room-tutor [role=alert]").allTextContents().catch(() => []);
      console.error(`FAIL ${room}`, error.stack, alerts.join(" "));
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
