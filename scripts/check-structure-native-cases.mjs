import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const cases = ["linked-stack-head", "linked-queue-tail", "binary-heap-repair", "hash-tombstone-chain", "kruskal-forest", "ordered-search-comparison"];
const base = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1510, height: 960 } });
await page.context().addCookies([{ name: "av-room-language", value: "en", url: base }]);
page.setDefaultTimeout(25000);

// Independent Prim forest handles disjoint random graphs as well as connected ones.
function minimumForest(matrix) {
  const visited = new Set();
  let edges = 0, weight = 0;
  for (let seed = 0; seed < matrix.length; seed++) {
    if (visited.has(seed)) continue;
    visited.add(seed);
    for (;;) {
      let next = -1, best = Infinity;
      for (const from of visited) {
        matrix[from].forEach((cost, to) => {
          if (!visited.has(to) && cost >= 0 && cost < best) { best = cost; next = to; }
        });
      }
      if (next < 0) break;
      visited.add(next); edges++; weight += best;
    }
  }
  return { edges, weight };
}

try {
  for (const id of cases) {
    const url = base + "/experiments/room/structures/" + id;
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.equal(response.status(), 200, id);
    const surface = page.locator(`[data-workbench-active] [data-lesson="${id}"][data-migration="native"]`);
    const iframe = surface.locator("iframe").first();
    await iframe.waitFor();
    const f = await (await iframe.elementHandle()).contentFrame();
    await f.waitForFunction(() => window.currentAlgorithm && document.querySelector("canvas")?.width > 0);
    assert.equal(new URL(f.url()).searchParams.get("lesson"), id);
    const controls = f.locator("#algorithmSpecificControls");
    async function act(label, input, slot = 0) {
      if (input !== undefined) await controls.locator("input[type=text]").nth(slot).fill(String(input));
      await controls.getByRole("button", { name: label, exact: true }).click();
      await f.locator("#generalAnimationControls [title='Skip forward']").click({ force: true });
    }
    switch (id) {
      case "linked-stack-head": {
        const values = () => f.evaluate(() => currentAlgorithm.stack.map(n => n.elem));
        assert.deepEqual(await values(), ["10", "20"]);
        await act("Push", 30);
        assert.deepEqual(await values(), ["10", "20", "30"]);
        assert.equal(await f.evaluate(() => {
          const { stack, commands } = currentAlgorithm;
          return commands.some(([op, from, to]) => op === "Connect" && from === stack[2].id && to === stack[1].id);
        }), true);
        for (const result of [["10", "20"], ["10"], []]) {
          await act("Pop"); assert.deepEqual(await values(), result);
        }
        break;
      }
      case "linked-queue-tail": {
        const values = () => f.evaluate(() => currentAlgorithm.queue.map(n => n.elem));
        assert.deepEqual(await values(), ["10", "20"]);
        await act("Enqueue", 30);
        assert.deepEqual(await values(), ["10", "20", "30"]);
        assert.equal(await f.evaluate(() => {
          const { queue, commands } = currentAlgorithm;
          return commands.some(([op, from, to]) => op === "Connect" && from === queue[1].id && to === queue[2].id);
        }), true);
        for (const result of [["20", "30"], ["30"], []]) {
          await act("Dequeue"); assert.deepEqual(await values(), result);
        }
        assert.equal(await f.evaluate(() => {
          const { commands, headID, tailID } = currentAlgorithm;
          return [headID, tailID].every(id => commands.some(([op, object, bit]) => op === "SetNull" && object === id && bit === 1));
        }), true);
        break;
      }
      case "binary-heap-repair": {
        const values = () => f.evaluate(() => currentAlgorithm.arrayData.slice(1, currentAlgorithm.currentHeapSize + 1).map(Number));
        assert.deepEqual(await values(), [2, 5, 7, 9]);
        await act("Insert", 1);
        assert.equal((await values())[0], 1);
        await act("Remove smallest");
        const heap = await values();
        assert.deepEqual([...heap].sort((a, b) => a - b), [2, 5, 7, 9]);
        assert.ok(heap.every((key, i) => i === 0 || key >= heap[Math.floor((i - 1) / 2)]));
        break;
      }
      case "hash-tombstone-chain": {
        const slots = () => f.evaluate(() => currentAlgorithm.tableCells.slice(1, 3));
        assert.deepEqual(await slots(), ["1", "24"]);
        await act("Delete", 1, 1);
        assert.deepEqual(await slots(), ["<deleted>", "24"]);
        await act("Find", 24, 2);
        assert.equal(await f.evaluate(() => currentAlgorithm.commands.some(row => row.includes("Found 24."))), true);
        await act("Insert", 47);
        assert.deepEqual(await slots(), ["47", "24"]);
        break;
      }
      case "kruskal-forest": {
        for (let graph = 0; graph < 2; graph++) {
          if (graph) await act("New Graph");
          await act("Run Kruskal");
          const { matrix, choices } = await f.evaluate(() => {
            const { commands, circleID, adjMatrix } = currentAlgorithm;
            const choices = new Set();
            for (const [op, from, to, color] of commands) {
              if (op !== "SetEdgeColor" || color !== "#FF0000") continue;
              const a = circleID.indexOf(from), b = circleID.indexOf(to);
              if (a >= 0 && b >= 0) choices.add([Math.min(a, b), Math.max(a, b)].join(","));
            }
            return { matrix: adjMatrix, choices: [...choices].map(key => key.split(",").map(Number)) };
          });
          assert.deepEqual({ edges: choices.length, weight: choices.reduce((sum, [a, b]) => sum + matrix[a][b], 0) }, minimumForest(matrix));
        }
        break;
      }
      case "ordered-search-comparison": {
        const target = await f.evaluate(() => currentAlgorithm.arrayData.at(-1));
        const comparisons = [];
        for (const name of ["Linear search", "Binary search"]) {
          await act(name, target);
          comparisons.push(await f.evaluate(() => {
            const { commands, comparisonsBoxID, resultString } = currentAlgorithm;
            if (!commands.some(([op, id, value]) => op === "SetText" && id === resultString && value.includes("Element found!"))) return 0;
            return commands.filter(([op, id]) => op === "SetText" && id === comparisonsBoxID).at(-1)[2];
          }));
        }
        assert.ok(comparisons[1] > 0 && comparisons[1] < comparisons[0], comparisons.join(", "));
        break;
      }
    }
    console.log("PASS", id);
  }
} finally {
  await browser.close();
}
