import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const rooms = ["programming", "circuits", "database", "learning", "graphics", "git", "events", "compiler", "structures", "systems", "networks"];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1550, height: 920 } });
const active = page.locator("[data-workbench-active]");
await page.context().addCookies([{ name: "av-room-language", value: "en", url: base }]);
await page.addInitScript(() => {
  if (window !== top) return;
  for (const room of ["circuits", "database", "networks"]) localStorage.setItem(`av-beginner-guide/1/${room}`, "dismissed");
});
page.setDefaultTimeout(12000);

async function inside() {
  const iframe = await active.locator(".room-surface iframe").elementHandle();
  return iframe.contentFrame();
}

async function operate(room, id) {
  if (room === "database") {
    const editor = active.locator(".classroom-repl .cm-content");
    assert.match(await editor.innerText(), /SELECT/);
    await editor.press("Enter");
    await active.locator(".PGliteRepl-table tbody tr").first().waitFor();
    assert.equal(await active.locator(".PGliteRepl-error").count(), 0);
    return;
  }
  const f = await inside();
  switch (room) {
    case "programming": {
      await f.waitForFunction(() => window.avExecutionState?.().status === "ready");
      if (id === "memory-visualization") {
        await f.locator("#jmpStepFwd").click();
        await f.locator("#jmpStepFwd").click();
        const memory = await f.evaluate(() => avExecutionState().frames.at(-1).variables.alias);
        assert.equal(memory[2], "pointer");
        assert.match(memory[3], /^0x/);
      }
      await f.locator("#input").selectOption("5");
      await f.waitForFunction(() => avExecutionState().input === "5" && avExecutionState().status === "ready");
      await f.locator("#jmpStepFwd").click();
      assert.equal(await f.evaluate(() => avExecutionState().step), 1);
      await f.getByText(/^Step 2 of /).waitFor();
      await f.locator("#jmpLastInstr").click();
      const state = await f.evaluate(() => avExecutionState());
      assert.equal(state.globals.result ?? (state.frames[0].variables.result ?? state.frames[0].variables.total)[3], id === "code-lexical-scope" ? 20 : 15);
      assert.match(await f.locator("#curInstr").innerText(), /^Done running \(\d+ steps\)$/);
      break;
    }
    case "circuits": {
      await f.waitForFunction((id) => document.body?.dataset.courseProject === id, id);
      const help = f.getByText("Close", { exact: true }).last();
      if (await help.isVisible()) await help.click();
      const pin = await f.evaluate(() => {
        const i = globalScope.Input.find((item) => item.label === "A");
        return { x: i.x * globalScope.scale + globalScope.ox, y: i.y * globalScope.scale + globalScope.oy };
      });
      await f.locator("#simulationArea").click({ position: pin, delay: 180 });
      await f.waitForFunction(() => globalScope.Input.find((item) => item.label === "A").state === 1);
      const outputs = await f.evaluate(() => globalScope.Output.map((o) => o.state));
      assert.deepEqual(outputs, id === "digital-full-adder" ? [1, 0] : id === "digital-mux" ? [1] : [1, 1]);
      break;
    }
    case "learning": {
      await f.waitForFunction(() => document.querySelector("#loss-test")?.textContent.trim());
      await f.locator("#learningRate").selectOption("0.1");
      if (id === "train-holdout") await f.locator("#percTrainData").press("ArrowRight");
      for (let i = 1; i <= 4; i++) {
        await f.locator("#next-step-button").press("Space");
        await f.waitForFunction((epoch) => Number(document.querySelector("#iter-number").textContent.replaceAll(",", "")) === epoch, i);
      }
      assert.equal(Number((await f.locator("#iter-number").innerText()).replaceAll(",", "")), 4);
      assert.ok(Number.isFinite(Number(await f.locator("#loss-test").innerText())));
      break;
    }
    case "graphics": {
      const canvas = f.locator("#canvas");
      await f.waitForFunction(() => window.avCameraState?.()?.draws);
      const before = await canvas.screenshot();
      await f.locator("#lessonParameter input").fill("450");
      assert.notDeepEqual(await canvas.screenshot(), before);
      const state = await f.evaluate(() => avCameraState());
      assert.equal(id === "camera-clip" ? state.projection.zNear : state.camera[2], 450);
      if (id === "camera-projection") {
        await f.getByRole("checkbox", { name: "Orthographic" }).press("Space");
        assert.equal(await f.evaluate(() => avCameraState().projection.mode), "orthographic");
      }
      break;
    }
    case "git": {
      const field = f.locator("#commandTextField");
      for (const b of await f.getByRole("button", { name: "OK", exact: true }).all()) if (await b.isVisible()) await b.click();
      for (const command of ["git branch topic", "git checkout topic", "git commit", "git checkout main", "git merge topic"]) {
        await field.fill(command);
        await field.press("Enter");
      }
      await f.waitForFunction(() => JSON.stringify(window.avGitTree?.()).includes("C2"));
      break;
    }
    case "compiler": {
      await f.waitForFunction(() => window.avParsedVersion);
      const model = f.locator("#editor textarea.inputarea");
      await model.focus();
      await page.keyboard.press("Control+a");
      await page.keyboard.insertText("const probe = (2 + 3) * 7;");
      await f.waitForFunction(() => document.querySelector("#tokens").value.includes('"probe"'));
      const ast = JSON.parse(await f.locator("#syntax").inputValue());
      assert.equal(ast.body[0].declarations[0].init.operator, "*");
      assert.equal(ast.body[0].declarations[0].init.left.operator, "+");
      break;
    }
    case "systems": {
      await f.locator("#processRows tr").first().waitFor();
      const rows = await f.locator("#processRows tr").count();
      await f.locator("#addRowBtn").press("Enter");
      await f.waitForFunction((n) => document.querySelectorAll("#processRows tr").length === n, rows + 1);
      await f.locator('#processRows input[data-field="burst"]').last().fill("4");
      await f.locator("#runBtn").press("Enter");
      await f.waitForFunction((n) => document.querySelectorAll("#statsBody tr").length === n, rows + 1);
      break;
    }
    case "networks": {
      const scenario = id === "network-transmission" ? "gs-first-ping" : id === "tcp-congestion" ? id : "ospf-reroute";
      await f.waitForFunction((lesson) => window.__netsim?.get().st?.scenario?.id === lesson, scenario);
      if (id === "network-transmission") await f.getByTestId("lab-reopen").waitFor();
      else await f.getByTestId("lab-collapse").click();
      async function terminal(x, y, command) {
        await f.getByTestId("canvas").dblclick({ position: { x, y } });
        await f.getByTestId("tab-terminal").click();
        await f.getByTestId("terminal-in").fill(command);
        await f.getByTestId("terminal-in").press("Enter");
        await f.getByTestId("popup-close").click();
      }
      if (id === "network-transmission") {
        await terminal(140, 300, "ping -c 2 192.168.1.20");
      } else if (id === "tcp-congestion") {
        await terminal(740, 320, "iperf -s");
        await terminal(120, 320, "iperf -c 10.0.2.10 -n 120000");
      } else {
        await f.getByTestId("btn-turbo").click();
        await terminal(120, 360, "ping -c 3 10.0.9.10");
      }
      await f.getByTestId("btn-turbo").click();
      await f.waitForFunction(() => window.__netsim.get().st.scenario.results.some((check) => check.pass));
      break;
    }
    case "database":
    case "structures": {
      const controls = f.locator("#algorithmSpecificControls");
      await controls.waitFor();
      if (id === "sorting") {
        await controls.locator("select").nth(1).selectOption({ label: "Bubble sort" });
        await controls.getByRole("button", { name: "Run", exact: true }).click();
        await f.waitForFunction(() => currentAlgorithm.commands.length > 10);
      } else if (id === "graph-traversal") {
        await controls.locator('input[type="text"]').first().fill("0");
        await controls.getByRole("button", { name: "Run BFS" }).click();
        await f.waitForFunction(() => currentAlgorithm.commands.length > 10);
      } else {
        const input = controls.locator('input[type="text"]').first();
        for (const value of id === "hash-collisions" ? [1, 14] : id === "tree-traversal" ? ["42 30 99"] : [42]) {
          await input.fill(String(value));
          await controls.getByRole("button", { name: "Insert", exact: true }).click();
          await f.waitForFunction(() => currentAlgorithm.commands.length > 0);
        }
        if (id === "tree-traversal") {
          await controls.getByRole("combobox", { name: "Traversal order" }).selectOption("post");
          await controls.getByRole("button", { name: "Print", exact: true }).click();
          await f.waitForFunction(() => JSON.stringify(currentAlgorithm.commands).includes("Output:"));
        }
      }
      break;
    }
  }
}

let migrated = 0, workspace = 0, pending = 0, failures = 0, checked = 0;
try {
  for (const room of rooms) {
    await page.goto(`${base}/experiments/room/${room}`);
    await active.locator("[data-workspace-switch]:enabled").press("Enter");
    if (process.argv[2] === "--free") {
      await active.getByRole("link", { name: "Free practice", exact: true }).press("Enter");
      await page.waitForURL((url) => url.pathname === `/experiments/room/${room}` && url.searchParams.get("mode") === "explore", {waitUntil:"domcontentloaded"});
      const f = room === "database" ? active : await inside();
      const ready = {
        programming: "#jmpStepFwd", circuits: "#simulationArea", database: ".cm-content",
        learning: "#next-step-button", graphics: "#cameraAngle input", git: "#commandTextField",
        events: "#servers", compiler: "#syntaxtree .jqtree-tree", structures: "#algorithmSelector",
        systems: "#processRows tr", networks: '[data-testid="canvas"]',
      };
      await f.locator(ready[room]).first().waitFor();
      assert.equal(await active.locator("[data-course-task]").count(), 0);
      console.log("PASS free", room);
      continue;
    }
    const tasks = await active.locator("a[data-task]").evaluateAll((links) => links.map((a) => a.dataset.task));
    for (const id of tasks) {
      if (process.argv.length > 2 && !process.argv.slice(2).includes(id) && !process.argv.slice(2).includes(room)) continue;
      checked++;
      try {
        async function selectTask() {
          const item = active.locator(`a[data-task="${id}"]`);
          const menu = active.locator("[data-workspace-switch]:enabled");
          if ((await menu.getAttribute("aria-expanded")) !== "true") await menu.press("Enter");
          await item.waitFor();
          const current = (await item.getAttribute("aria-current")) === "page";
          await item.press("Enter");
          if (!current) await page.waitForURL(`**/experiments/room/${room}/${id}`, { waitUntil: "domcontentloaded" });
        }
        try { await selectTask(); }
        catch {
          await page.goto(`${base}/experiments/room/${room}`, { waitUntil: "domcontentloaded" });
          await selectTask();
        }
        const lesson = active.locator(`[data-lesson="${id}"]`);
        assert.equal(await active.locator("[data-course-task]").count(), 0);
        await active.locator("[data-room-details]").press("Enter");
        await active.getByRole("tab", { name: "Related topic" }).press("Enter");
        assert.match(await active.locator(".workbench-panel iframe").getAttribute("src"), /^\/knowledge\//);
        await active.getByRole("button", { name: "Close side panel" }).press("Enter");
        await active.locator(".workbench-panel").waitFor({ state: "detached" });
        await page.waitForFunction(() => !history.state?.avRoomOverlay);
        const migration = await lesson.getAttribute("data-migration");
        if (migration === "workspace") {
          const target = room === "database" ? active.locator(".classroom-repl .cm-content") : active.locator(".room-surface iframe");
          await target.waitFor();
          assert.equal(await active.getByRole("link", { name: "Open legacy experiment" }).count(), 0);
          workspace++;
          console.log("WORKSPACE", room, id);
        } else if (migration === "pending") {
          await active.getByRole("link", { name: "Open legacy experiment" }).waitFor();
          assert.equal(await active.locator(".room-surface iframe").count(), 0);
          pending++;
          console.log("PENDING", room, id);
        } else {
          await operate(room, id);
          migrated++;
          console.log("PASS", room, id);
        }
      } catch (error) {
        failures++;
        console.error("FAIL", room, id, error.message);
        await page.goto(`${base}/experiments/room/${room}`);
      }
    }
  }
  if (process.argv[2] !== "--free") {
    if (process.argv.length === 2) assert.equal(checked, 41);
    console.log({ checked, migrated, workspace, pending, failures });
  }
  if (failures) process.exitCode = 1;
} finally {
  await browser.close();
}
