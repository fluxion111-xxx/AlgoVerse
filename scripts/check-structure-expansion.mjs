import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const room = "http://localhost:3000/experiments/room/structures";
const cases = {
  "struct-btree-split":["Insert", ["19"]], "struct-splay-hot-key":["Find",["11"]],
  "struct-radix-edge-split":["Insert",["CAT"]], "struct-ternary-character-order":["Find",["BAT"]],
  "struct-leftist-distance":["Insert",["3"]], "struct-skew-meld":["Insert",["3"]],
  "struct-binomial-carry":["Insert",["12"]], "struct-fibonacci-consolidation":["Remove Smallest",[]],
  "struct-prim-frontier":["Run Prim",["0"]], "struct-floyd-matrix":["Run Floyd-Warshall",[]],
  "struct-scc-transpose":["Run Connected Component",[]], "struct-dsu-compress":["Find",["0"]],
  "struct-counting-prefix":["Counting Sort",[]], "struct-radix-stable":["Radix Sort",[]],
  "struct-lcs-backtrack":["LCS Table",["ABCBDAB","BDCABA"]], "struct-coin-greedy-miss":["Change Table",["8"]],
  "struct-dfs-tree":["Run DFS",["0"]], "struct-topo-finish":["Do Topological Sort",[]],
  "struct-dijkstra-relax":["Run Dijkstra",["0"]], "struct-btree-delete":["Delete",["17"]],
  "struct-bucket-distribution":["Bucket Sort",[]], "struct-heap-sort-suffix":["Heap Sort",[]],
  "struct-hash-bucket-overflow":["Find",["19"]], "struct-queens-pruning":["Queens",["4"]],
  "struct-fibonacci-table":["Fibonacci Table",["6"]], "struct-coordinate-frame":["Transform Point",["2","4","6"]],
};
const browser = await chromium.launch({channel:"chrome"});
const context = await browser.newContext({viewport:{width:1380,height:905}});
await context.addCookies([{name:"av-room-language",value:"en",url:room}]);
const selected = process.argv.slice(2).filter(arg => arg !== "--engine");
const engineOnly = process.argv.includes("--engine");
const native = {
  "struct-dfs-tree":"Graph.DFS", "struct-topo-finish":"Graph.ToposortDFS", "struct-dijkstra-relax":"Graph.Dijkstra",
  "struct-btree-delete":"Tree.BTree", "struct-bucket-distribution":"Sort.Bucket", "struct-heap-sort-suffix":"Sort.Heap",
  "struct-hash-bucket-overflow":"Hash.OpenAdrBuckets", "struct-queens-pruning":"Recursion.NQueens",
  "struct-fibonacci-table":"DP.Fibonacci", "struct-coordinate-frame":"Geometric.ChangeCoord3D",
};
const failures = [];
try {
  for (const [id,[label,fields]] of Object.entries(cases)) {
    if (selected.length && !selected.includes(id)) continue;
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const issues = [];
    page.on("pageerror",error=>issues.push(error.message));
    try {
      const direct = engineOnly && native[id];
      const url = direct
        ? `http://localhost:3000/professional/structures/index.html?algorithm=${native[id]}&lesson=${id}&avlang=en` : `${room}/${id}`;
      assert.equal((await page.goto(url,{waitUntil:"domcontentloaded",timeout:65000})).status(),200);
      let frame = page.mainFrame();
      if (!direct) {
        await page.locator("[data-workbench-active] [data-workspace-switch]:enabled").waitFor();
        const host = page.locator(`[data-workbench-active] [data-lesson="${id}"] iframe`);
        frame = await (await host.elementHandle()).contentFrame();
      }
      await frame.waitForFunction(()=>window.currentAlgorithm && document.querySelector("canvas")?.width > 600);
      const controls = frame.locator("#algorithmSpecificControls");
      if (id === "struct-btree-delete" || id === "struct-hash-bucket-overflow") {
        const keys = id === "struct-btree-delete" ? ["3","5","8","12","17","22","26","31","37"] : ["1","7","13","19"];
        for (const key of keys) {
          await controls.locator('input[type="text"]').first().fill(key);
          await controls.getByRole("button",{name:"Insert",exact:true}).click();
          await frame.evaluate(()=>currentAlgorithm.animationManager.skipForward());
        }
      }
      if (id === "struct-dsu-compress") {
        const box=controls.getByLabel("Path Compression",{exact:true});
        await box.check();
        await frame.evaluate(()=>currentAlgorithm.animationManager.skipForward());
      }
      const before = await frame.locator("canvas").evaluate(node=>node.toDataURL());
      const oldRoot = id === "struct-splay-hot-key" ? await frame.evaluate(()=>String(currentAlgorithm.treeRoot)) : undefined;
      if (label === "Find") {
        await frame.evaluate(()=>{ currentAlgorithm.findField.dataset.testFind = "yes"; });
        await controls.locator("[data-test-find]").fill(fields[0]);
      } else if (label === "Delete") {
        await frame.evaluate(()=>{ currentAlgorithm.deleteField.dataset.testDelete = "yes"; });
        await controls.locator("[data-test-delete]").fill(fields[0]);
      } else for (let i=0;i<fields.length;i++) await controls.locator('input[type="text"]').nth(i).fill(fields[i]);
      await controls.getByRole("button",{name:label,exact:true}).click();
      const trace = await frame.evaluate(()=>{
        const lab=currentAlgorithm;
        const steps=lab.commands.filter(([op])=>String(op).toLowerCase()==="step").length;
        lab.animationManager.skipForward(); lab.animationManager.objectManager.draw();
        return steps;
      });
      assert.ok(trace>1,`${id} should generate multiple actual steps`);
      if (id === "struct-splay-hot-key") {
        const root = await frame.evaluate(()=>String(currentAlgorithm.treeRoot));
        assert.notEqual(root,oldRoot); assert.match(root,/11/);
      } else if (id !== "struct-ternary-character-order") {
        assert.ok(await frame.locator("canvas").evaluate(node=>node.toDataURL()) !== before, "The action should change the canvas");
      }
      if (id === "struct-dsu-compress") assert.deepEqual(await frame.evaluate(()=>currentAlgorithm.setData.slice(0,4)),[4,4,4,4]);
      assert.deepEqual(issues,[]);
      console.log("PASS",id,trace,"animation steps");
    } catch(error) { failures.push(id); console.error("FAIL",id,error.message,issues); }
    finally { await page.close(); }
  }
  assert.deepEqual(failures,[]);
} finally { await browser.close(); }
