import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const coreCases = {
  programming: ["code-loop-invariant", "code-recursive-stack", "code-lexical-scope", "memory-visualization"],
  circuits: ["digital-full-adder", "digital-mux", "digital-demorgan"],
  database: ["postgres-query-plan", "sql-group-workshop", "sql-join-workshop", "sql-null-workshop", "b-plus-tree", "transaction-concurrency"],
  learning: ["train-xor-activation", "train-fit-residual", "train-holdout", "train-influential-point", "knn-classification", "k-means", "gradient-descent"],
  graphics: ["camera-projection", "camera-clip"],
  git: ["git-index-worktree", "git-fast-forward"],
  events: ["message-lamport", "message-concurrency"],
  compiler: ["syntax-cyk-membership", "syntax-token-spans", "syntax-operator-tree"],
  structures: ["stack-push-pop", "ring-queue-wrap", "avl-insert-rotation", "red-black-insert", "pathfinding", "sorting", "hash-collisions", "tree-traversal", "graph-traversal"],
  systems: ["cpu-scheduling", "page-replacement", "deadlock-avoidance", "memory-allocation"],
  networks: ["net-arp-resolution", "net-vlan-trunk", "net-dns-hierarchy", "net-ttl-traceroute", "net-path-mtu", "network-transmission", "tcp-congestion", "dynamic-routing"],
};
const rooms = Object.keys(coreCases);
const options = new Set(process.argv.slice(2));
const cases = [...options].filter(value => !value.startsWith("--"));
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
    await active.getByText("PostgreSQL ready", { exact: true }).waitFor({ timeout: 35000 });
    await active.getByRole("button", { name: "SQL query", exact: true }).click();
    const editor = active.locator(".classroom-repl .cm-content");
    assert.match(await editor.innerText(), /SELECT/);
    await active.getByRole("button", { name: "Run SQL", exact: true }).click();
    await active.locator(".PGliteRepl-table tbody tr").first().waitFor({ timeout: 20000 });
    assert.equal(await active.locator(".PGliteRepl-error").count(), 0);
    return;
  }
  if (room === "events") {
    const timeline = active.locator("[data-clock-workbench]");
    if (id === "message-concurrency") assert.match(await timeline.locator("[data-clock-relation]").innerText(), /Concurrent/);
    if (await timeline.getByRole("button", { name: "Deliver", exact: true }).count() === 0)
      await timeline.getByRole("button", { name: "Send", exact: true }).click();
    await timeline.getByRole("button", { name: "Deliver", exact: true }).click();
    await timeline.getByRole("button", { name: "Previous", exact: true }).click();
    await timeline.getByRole("button", { name: "Deliver", exact: true }).waitFor();
    return;
  }
  if (id === "syntax-cyk-membership") {
    const chart = active.locator("[data-cyk-workbench]");
    const next = chart.getByRole("button", { name: "Longer spans" });
    for (let count = 0; count < 3; count++) await next.click();
    await chart.getByText(/4 \/ 4 Derivable from S/).waitFor();
    await chart.getByText("S → AX · a + abb", { exact: true }).waitFor();
    await chart.getByRole("button", { name: "abab", exact: true }).click();
    for (let count = 0; count < 3; count++) await next.click();
    await chart.getByText(/4 \/ 4 Not derivable from S/).waitFor();
    return;
  }
  if (id === "page-replacement") {
    const chart = active.locator("[data-page-workbench]");
    const slider = chart.getByRole("slider", { name: "Reference progress" });
    await slider.fill("12");
    const fifo = chart.locator("[data-policy=FIFO]");
    await fifo.getByText("9", { exact: true }).waitFor();
    await chart.getByLabel("Frame count").selectOption("4");
    await fifo.getByText("10", { exact: true }).waitFor();
    await chart.getByRole("button", { name: "Previous" }).click();
    assert.equal(await slider.inputValue(), "11");
    return;
  }
  if (id === "pathfinding") {
    const chart = active.locator("[data-path-workbench]");
    await chart.getByRole("button", { name: "Row 1, column 1, empty" }).click();
    await chart.getByRole("button", { name: "Row 1, column 1, wall" }).waitFor();
    await chart.getByRole("button", { name: "Run both algorithms" }).click();
    const progress = chart.getByRole("slider", { name: "Search progress" });
    const end = await progress.getAttribute("max");
    await progress.fill(end);
    const costs = await chart.locator(".search-paths-results section p strong:last-of-type").allTextContents();
    assert.equal(costs.length, 2);
    assert.notEqual(costs[0], "No path");
    assert.equal(costs[0], costs[1]);
    await chart.getByRole("button", { name: "Previous" }).click();
    assert.equal(await progress.inputValue(), String(Number(end) - 1));
    return;
  }
  if (id === "git-index-worktree") {
    const chart = active.locator("[data-git-index]");
    await chart.locator("[data-git-zone='0']").getByText("版本二", {exact:true}).waitFor();
    await chart.locator("[data-git-zone='1']").getByText("版本一", {exact:true}).waitFor();
    await chart.getByRole("button", {name:"Commit", exact:true}).click();
    await chart.locator("[data-git-zone='2']").getByText("版本一", {exact:true}).waitFor();
    await chart.getByRole("button", {name:"Stage", exact:true}).click();
    await chart.locator("[data-git-zone='1']").getByText("版本二", {exact:true}).waitFor();
    await chart.getByRole("button", {name:"Commit", exact:true}).click();
    await chart.locator("[data-git-zone='2']").getByText("版本二", {exact:true}).waitFor();
    return;
  }
  if (id === "train-fit-residual" || id === "train-influential-point") {
    const chart = active.locator("[data-regression-workbench]");
    const slope = chart.locator("[data-metric='斜率'] strong");
    await slope.waitFor();
    const original = await slope.innerText();
    await chart.getByRole("button", { name: "Keep as baseline" }).click();
    await chart.getByRole("slider", { name: /Sample Y coordinate/ }).fill("0");
    assert.notEqual(await slope.innerText(), original);
    await chart.locator("[data-metric='斜率']").getByText(`Baseline ${original}`, {exact:true}).waitFor();
    await chart.getByRole("button", { name: "Error curves" }).click();
    await chart.getByRole("img", { name: "Training and holdout error" }).waitFor();
    return;
  }
  if (["knn-classification", "k-means", "gradient-descent"].includes(id)) {
    const chart = active.locator("[data-model-workbench]");
    const result = chart.locator("[data-model-result]");
    await result.waitFor();
    if (id === "knn-classification") {
      await chart.getByRole("slider", { name: "X", exact: true }).fill("9");
      await result.getByText("B", {exact:true}).waitFor();
      await chart.getByLabel("Distance", {exact:true}).selectOption("manhattan");
      await page.waitForFunction(() => document.querySelectorAll("[data-workbench-active] .model-link").length === 3);
    } else if (id === "k-means") {
      await chart.getByRole("slider", { name: "X", exact: true }).fill("2");
      await result.getByText("Initial state", {exact:true}).waitFor();
      await chart.getByRole("button", {name:"Next", exact:true}).click();
      await result.getByText(/^Loss/).waitFor();
    } else {
      const before = await result.innerText();
      await chart.getByRole("button", {name:"Keep trace as baseline", exact:true}).click();
      await chart.getByLabel("Learning rate").selectOption("1.25");
      await chart.getByRole("button", {name:"Next", exact:true}).click();
      assert.notEqual(await result.innerText(), before);
      assert.equal(await chart.locator("polyline").count(), 2);
    }
    return;
  }
  if (id === "deadlock-avoidance" || id === "memory-allocation") {
    const chart = active.locator("[data-resource-workbench]");
    const slider = chart.getByRole("slider", {name:"Step", exact:true});
    await slider.fill(await slider.getAttribute("max"));
    if (id === "deadlock-avoidance") {
      await chart.locator("[data-resource-result]").getByText("Request can be granted").waitFor();
      await chart.getByRole("combobox", {name:"R1", exact:true}).selectOption("4");
      await slider.fill(await slider.getAttribute("max"));
      await chart.locator("[data-resource-result]").getByText("Request exceeds need").waitFor();
    } else {
      const first = chart.locator("[data-resource-policy=first]");
      const best = chart.locator("[data-resource-policy=best]");
      await first.locator("[data-resource-result]").getByText("Free memory is fragmented").waitFor();
      await best.locator("[data-resource-result]").getByText("Allocated").waitFor();
      await chart.getByLabel("Allocation ID").fill("B");
      await chart.getByRole("button", {name:"Release",exact:true}).click();
      await first.locator("[data-resource-result]").getByText("Released").waitFor();
      await best.locator("[data-resource-result]").getByText("Released").waitFor();
    }
    return;
  }
  if (room === "programming" && id !== "code-lexical-scope") {
    await active.locator(".trace-board").waitFor({timeout:45000});
    const slider = active.locator(".program-stepper input");
    await slider.fill(await slider.getAttribute("max"));
    assert.equal((await active.locator('[data-program-output="output"]').innerText()).trim(), id === "memory-visualization" ? "3" : "6");
    return;
  }
  const f = await inside();
  switch (room) {
    case "programming": {
      await f.waitForFunction(() => window.avExecutionState?.().status === "ready");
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
      await f.locator("#analysis-graph button").first().waitFor();
      if (id === "syntax-operator-tree") {
        await f.locator("#group-operators").click();
        await f.waitForFunction(() => avParserState().code.includes("(2 + 3)"));
        await f.locator("#analysis-graph .analysis-node").filter({ hasText: "answer" }).first().click();
        await f.waitForFunction(() => avParserState().selectedText === "answer");
      } else await f.locator("#source-tools summary").click();
      const model = f.locator("#editor textarea.inputarea");
      await model.focus();
      await page.keyboard.press("Control+a");
      await page.keyboard.insertText("const probe = (2 + 3) * 7;");
      await f.waitForFunction(() => document.querySelector("#tokens").value.includes('"probe"'));
      const ast = JSON.parse(await f.locator("#syntax").inputValue());
      assert.equal(ast.body[0].declarations[0].init.operator, "*");
      assert.equal(ast.body[0].declarations[0].init.left.operator, "+");
      await page.keyboard.press("Control+a");
      await page.keyboard.insertText("const =");
      await f.locator("#analysis-status").getByText("Fix the syntax error to rebuild this view.").waitFor();
      assert.equal(await f.locator("#analysis-graph .analysis-node").count(), 0);
      break;
    }
    case "systems": {
      await f.locator(".gantt-block").first().waitFor();
      await f.locator("#schedulerComparison summary").click();
      await f.locator("#compareMetric").selectOption("response");
      assert.equal(await f.locator("#compareBars meter").count(), 6);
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
      const extra = {
        "net-arp-resolution": ["arp-resolve", 160, 300, ["ping -c 1 10.0.0.2"], ["arp"]],
        "net-vlan-trunk": ["vlan-trunk", 220, 320, ["ping -c 3 10.0.0.2"], ["ping", "tag"]],
        "net-dns-hierarchy": ["dns-recursive", 720, 320, ["dig www.example.com"], ["resolved", "noerror"]],
        "net-ttl-traceroute": ["icmp-traceroute", 120, 320, ["ping -c 1 -t 1 10.0.2.10", "traceroute 10.0.2.10"], ["trace", "ttl"]],
        "net-path-mtu": ["frag-pmtud", 120, 320, ["ping -c 1 -M do -s 1400 10.0.2.10"], ["needed", "pmtu"]],
      }[id];
      const scenario = extra?.[0] ?? (id === "network-transmission" ? "gs-first-ping" : id === "tcp-congestion" ? id : "ospf-reroute");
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
      if (extra) {
        for (const command of extra[3]) {
          await terminal(extra[1], extra[2], command);
          await f.getByTestId("btn-turbo").click();
        }
        await f.waitForFunction((checks) => checks.every(id => window.__netsim.get().st.scenario.results.some(row => row.id === id && row.pass)), extra[4]);
        if (id === "net-path-mtu") {
          await terminal(extra[1], extra[2], "ping -c 1 -M do -s 500 10.0.2.10");
          await f.getByTestId("btn-turbo").click();
          await f.waitForFunction(() => Object.values(window.__netsim.get().st.nodes)
            .find(node => node.name === "PC-A")?.terminal.some(line => line.includes("bytes from 10.0.2.10")));
        }
        break;
      } else if (id === "network-transmission") {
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
      const skip = f.locator("#generalAnimationControls [title='Skip forward']");
      // The final animation frame can finish between Playwright's actionability checks.
      // Clicking this visible control is harmless when animation has already disabled it.
      const finishAnimation = () => skip.click({ force: true });
      async function push(value, label) {
        await controls.locator("input[type=text]").first().fill(String(value));
        await controls.getByRole("button", { name:label, exact:true }).click();
        await finishAnimation();
      }
      if (id === "stack-push-pop" || id === "ring-queue-wrap") {
        const stack = id === "stack-push-pop";
        const add = stack ? "Push" : "Enqueue";
        const remove = stack ? "Pop" : "Dequeue";
        await push(4, add);
        await push(9, add);
        await controls.getByRole("button", { name:remove, exact:true }).click();
        await finishAnimation();
        if (stack) {
          assert.equal(await f.evaluate(() => currentAlgorithm.top), 1);
          assert.match(await f.evaluate(() => JSON.stringify(currentAlgorithm.commands)), /9/);
        } else {
          assert.equal(await f.evaluate(() => currentAlgorithm.head), 1);
          assert.equal(await f.evaluate(() => String(currentAlgorithm.arrayData[currentAlgorithm.head])), "9");
          const count = await f.evaluate(() => currentAlgorithm.SIZE - currentAlgorithm.tail);
          for (let i = 0; i < count; i++) {
            await push(i, add);
            await controls.getByRole("button", { name:remove, exact:true }).click();
            await finishAnimation();
          }
          assert.equal(await f.evaluate(() => currentAlgorithm.tail), 0);
        }
        break;
      }
      if (id === "avl-insert-rotation" || id === "red-black-insert") {
        for (const value of (id === "avl-insert-rotation" ? [30,20,10] : [10,5,15,1])) await push(value,"Insert");
        if (id === "avl-insert-rotation") {
          assert.deepEqual(await f.evaluate(() => {
            const root = currentAlgorithm.treeRoot;
            return [root.data, root.left.data, root.right.data].map(Number);
          }), [20,10,30]);
        } else {
          assert.deepEqual(await f.evaluate(() => {
            const root = currentAlgorithm.treeRoot;
            return [root.blackLevel, root.left.blackLevel, root.right.blackLevel];
          }), [1,1,1]);
        }
        break;
      }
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
        if (id === "tree-traversal") {
          assert.deepEqual(await f.evaluate(() => {
            const root = currentAlgorithm.treeRoot;
            return [root.data, root.left.data, root.right.data, root.left.left.data].map(Number);
          }), [4, 2, 6, 1]);
          await controls.getByRole("button", { name: "Clear", exact: true }).click();
          await finishAnimation();
        }
        for (const value of id === "hash-collisions" ? [1, 14] : id === "tree-traversal" ? ["42 30 99"] : [42]) {
          await input.fill(String(value));
          await controls.getByRole("button", { name: "Insert", exact: true }).click();
          await f.waitForFunction(() => currentAlgorithm.commands.length > 0);
          await finishAnimation();
        }
        if (id === "tree-traversal") {
          await controls.getByRole("combobox", { name: "Traversal order" }).selectOption("post");
          await controls.getByRole("button", { name: "Print", exact: true }).click();
          assert.deepEqual(await f.evaluate(() => currentAlgorithm.commands
            .filter(([op, , label]) => op === "CreateLabel" && /^\s*\d+\s*$/.test(label))
            .map(([, , label]) => Number(label))), [30, 99, 42]);
        }
      }
      break;
    }
  }
}

let migrated = 0, workspace = 0, pending = 0, failures = 0, checked = 0;
try {
  for (const room of rooms) {
    if (cases.length && !options.has("--free") && !options.has("--defaults")
      && !cases.includes(room) && !coreCases[room].some(id => cases.includes(id))) continue;
    await page.goto(`${base}/experiments/room/${room}`, { waitUntil: "domcontentloaded", timeout: 45000 });
    await active.locator("[data-workspace-switch]:enabled").waitFor({ timeout: 45000 });
    await active.locator("[data-workspace-switch]:enabled").press("Enter");
    if (options.has("--free") || options.has("--defaults")) {
      const defaults = options.has("--defaults");
      if (!defaults && room !== "programming") {
        await active.getByRole("link", { name: /^(Independent inquiry|Free workbench)$/ }).press("Enter");
        await page.waitForURL((url) => url.pathname === `/experiments/room/${room}` && url.searchParams.get("mode") === "explore", {waitUntil:"domcontentloaded"});
      }
      const f = room === "database" || room === "programming" || (defaults && room === "events") || (!defaults && room === "graphics") ? active : await inside();
      const ready = {
        programming: "[data-program-visual]", circuits: "#simulationArea", database: "[data-db-graph]",
        learning: "#next-step-button", graphics: defaults ? "#cameraAngle input" : '[data-render-advanced="free"] [data-render-reading]', git: "#commandTextField",
        events: defaults ? "[data-clock-workbench]" : "#servers", compiler: "#analysis-graph button", structures: "#algorithmSelector",
        systems: ".gantt-block", networks: '[data-testid="canvas"]',
      };
      await f.locator(ready[room]).first().waitFor();
      assert.equal(await active.locator("[data-course-task]").count(), 0);
      console.log(defaults ? "PASS default" : "PASS free", room);
      continue;
    }
    await active.locator("[data-room-library]").press("Enter");
    const addresses = await active.locator("a[data-task]").evaluateAll(links => Object.fromEntries(links.map(a => [a.dataset.task, a.href])));
    const published = Object.keys(addresses);
    const tasks = coreCases[room];
    for (const id of tasks) assert.ok(published.includes(id), `Missing core case in ${room}: ${id}`);
    const separate = published.filter(id => !tasks.includes(id));
    if (separate.length) console.log("Separate acceptance", room, separate.join(", "));
    if (room === "programming") {
      const search = active.getByRole("searchbox", {name:"Search cases or topics",exact:true});
      await search.fill("code-recursive-stack");
      assert.deepEqual(await active.locator("a[data-task]").evaluateAll(links => links.map(link => link.dataset.task)), ["code-recursive-stack"]);
      await search.fill("");
      await active.getByLabel("Applicable language").selectOption("C");
      const filtered = await active.locator("a[data-task]").evaluateAll(links => links.map(link => link.dataset.task));
      assert.deepEqual(filtered.filter(id => tasks.includes(id)), ["memory-visualization"]);
      await active.getByLabel("Applicable language").selectOption("");
      await active.getByLabel("Difficulty").selectOption("进阶");
      assert.ok(await active.locator("a[data-task]").count() > 0);
      await active.getByLabel("Difficulty").selectOption("");
    }
    for (const id of tasks) {
      if (cases.length && !cases.includes(id) && !cases.includes(room)) continue;
      checked++;
      try {
        const documentStarted = await page.evaluate(() => performance.timeOrigin);
        async function selectTask() {
          const item = active.locator(`a[data-task="${id}"]`);
          const menu = active.locator("[data-workspace-switch]:enabled");
          if (!await item.count()) {
            if ((await menu.getAttribute("aria-expanded")) !== "true") await menu.click();
            await active.locator("[data-room-library]").click();
          }
          await item.waitFor();
          const current = (await item.getAttribute("aria-current")) === "page";
          await item.press("Enter");
          if (!current) await page.waitForURL(`**/experiments/room/${room}/${id}`, { waitUntil: "domcontentloaded" });
          await active.locator(`[data-lesson="${id}"]`).waitFor();
        }
        if (options.has("--engines")) {
          const response = await page.goto(addresses[id], { waitUntil:"domcontentloaded", timeout:60000 });
          assert.equal(response.status(), 200, id);
          await active.locator("[data-workspace-switch]:enabled").waitFor({ timeout:45000 });
        } else await selectTask();
        const lesson = active.locator(`[data-lesson="${id}"]`);
        assert.equal(await active.locator("[data-course-task]").count(), 0);
        if (!options.has("--engines")) {
          await active.locator("[data-room-details]").click();
          await active.getByRole("tab", { name: "Related topic" }).press("Enter");
          assert.match(await active.locator(".workbench-panel iframe").getAttribute("src"), /^\/knowledge\//);
          await active.getByRole("button", { name: "Close side panel" }).press("Enter");
          await active.locator(".workbench-panel").waitFor({ state: "detached" });
          await page.waitForFunction(() => !history.state?.avRoomOverlay);
        }
        const migration = await lesson.getAttribute("data-migration");
        if (migration === "workspace") {
          const target = room === "database" ? active.locator("[data-db-graph]") : active.locator(".room-surface iframe");
          await target.waitFor();
          if (room === "database") await operate(room, id);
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
          if (!options.has("--engines")) assert.equal(await page.evaluate(() => performance.timeOrigin), documentStarted, "Switching a mounted workspace must preserve the document");
          migrated++;
          console.log("PASS", room, id);
        }
      } catch (error) {
        failures++;
        const visible = await active.evaluate(element => ({
          lesson: element.querySelector("[data-lesson]")?.dataset.lesson,
          selectedTab: element.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
          panel: element.querySelector(".workbench-panel iframe")?.getAttribute("src"),
          url: location.pathname,
        })).catch(() => null);
        console.error("FAIL", room, id, error.message, visible);
        if (!options.has("--engines")) await page.goto(`${base}/experiments/room/${room}`, { waitUntil: "domcontentloaded", timeout: 45000 });
      }
    }
  }
  if (!options.has("--free") && !options.has("--defaults")) {
    if (!cases.length) assert.equal(checked, 50);
    console.log({ checked, migrated, workspace, pending, failures });
  }
  if (failures) process.exitCode = 1;
} finally {
  await browser.close();
}
