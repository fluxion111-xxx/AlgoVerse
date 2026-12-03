import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { registerHooks } from "node:module";

registerHooks({ resolve(id, context, next) {
  if (id.startsWith(".") && !/\.\w+$/.test(id)) return next(id + ".ts", context);
  return next(id, context);
} });
const { raftReuseCases } = await import("../src/lib/experiments/raftReuseCases.ts");
const { gitReuseCases } = await import("../src/lib/experiments/gitGraphCases.ts");
const { secondGit } = await import("../src/lib/experiments/secondRoundGit.ts");
const { parserReuseCases } = await import("../src/lib/experiments/analysisDeepCases.ts");
const { systemReuseCases } = await import("../src/lib/experiments/systemReuseCases.ts");
const base = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([{ name: "av-room-language", value: "en", url: base }]);
const assets = new URL("../public/professional/git/assets/", import.meta.url);
const assetNames = await readdir(assets);
const failures = [];
const selected = process.argv.slice(2).filter(arg => arg !== "--engine");

async function open(page, item) {
  if (process.argv.includes("--engine") && item.path) {
    const url = new URL(item.path, base + "/professional/");
    url.searchParams.set("avlang", "en");
    if (item.space === "git") url.searchParams.set("locale", "en_US");
    assert.equal((await page.goto(url.href, { waitUntil: "domcontentloaded" })).status(), 200);
    return page.mainFrame();
  }
  const response = await page.goto(`${base}/experiments/room/${item.space}/${item.id}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  assert.equal(response.status(), 200);
  await page.locator("[data-workbench-active] [data-workspace-switch]:enabled").waitFor();
  const surface = page.locator("[data-workbench-active] .room-surface");
  if (!item.path) return surface;
  const host = surface.locator("iframe").first();
  await host.waitFor();
  const frame = await (await host.elementHandle()).contentFrame();
  await frame.waitForURL(url => url.pathname === new URL(item.path, base + "/professional/").pathname);
  return frame;
}

async function raft(frame, id) {
  const mode = id.slice(5);
  await frame.locator(`[data-raft-fixture="${mode}"]`).waitFor();
  const action = key => frame.locator(`[data-raft-action="${key}"]`).click();
  const read = () => frame.evaluate(() => ({
    time: state.current.time, servers: state.current.servers, discarded: window.avRaftFixtureEvidence().discarded,
  }));
  const run = async count => { for (let i = 0; i < count; i++) await action("advance"); };
  const initial = await read();
  assert.equal(initial.time, 0);
  if (mode === "split-ballot" || mode === "stale-ballot") {
    await run(1);
    const split = await read();
    assert.equal(split.servers.some(server => server.state === "leader"), false);
    if (mode === "split-ballot") {
      assert.deepEqual(split.servers.slice(0, 2).map(server=>Object.values(server.voteGranted).filter(Boolean).length), [1,1]);
      await action("resume");
      await action("elect");
      await run(1);
    } else assert.equal(Object.values(split.servers[0].voteGranted).filter(Boolean).length, 0);
    await action("elect");
    await run(2);
    assert.equal((await read()).servers[mode === "split-ballot" ? 4 : 1].state, "leader");
  } else if (mode === "heartbeat-window") {
    await run(1);
    assert.ok((await read()).servers[1].electionAlarm > initial.servers[1].electionAlarm);
    await action("stop");
    await run(8);
    assert.ok((await read()).servers.some(server => server.state === "leader" && server.id !== 1));
  } else if (mode === "prefix-probe") {
    await run(1);
    assert.ok((await read()).servers[0].nextIndex[5] < initial.servers[0].nextIndex[5]);
    await run(7);
    assert.equal((await read()).servers[4].log.length, 3);
  } else if (mode === "higher-term-stepdown") {
    await action("resume");
    await action("elect");
    await run(2);
    const current = (await read()).servers;
    assert.equal(current[0].state, "follower");
    assert.equal(current[0].term, 5);
    assert.equal(current[3].state, "leader");
  } else if (mode === "committed-survival") {
    await action("stop");
    await run(8);
    const successor = (await read()).servers.find(server => server.state === "leader");
    assert.deepEqual(successor.log, initial.servers[0].log);
    assert.equal(successor.commitIndex, 2);
  } else if (mode === "replica-catchup") {
    await action("resume");
    await run(1);
    assert.ok((await read()).servers[4].log.length < 3);
    await run(8);
    assert.equal((await read()).servers[4].log.length, 3);
  } else {
    if (mode === "current-term-anchor") {
      await run(2);
      assert.equal((await read()).servers[0].commitIndex, 0);
    }
    await action("append");
    if (mode === "delayed-ack") {
      await run(3);
      const blocked = await read();
      assert.equal(blocked.servers[0].commitIndex, 0);
      assert.ok(blocked.discarded > 0);
      assert.equal(blocked.servers[1].log.length, 1);
      await action("ack");
    }
    if (mode === "commit-notify") {
      let separated = false;
      for (let i = 0; i < 32; i++) {
        await action("step");
        const { servers } = await read();
        if (servers[0].commitIndex > servers[1].commitIndex) { separated = true; break; }
      }
      assert.ok(separated);
    }
    await run(5);
    const { servers } = await read();
    assert.equal(servers[0].commitIndex, mode === "current-term-anchor" ? 2 : 1);
    assert.equal(servers[1].commitIndex, servers[0].commitIndex);
  }
  await action("reset");
  assert.deepEqual(await read(), initial);
}

const edits = {
  "post-test": ["do {\n    visits++;\n  } while (visits < n);","while (visits < n) { visits++; }"],
  "nested-loop": ["break;", "continue;"],
  "condition-merge": ["result = 2;", "return 2;"],
  "assignment-chain": ["a = b = 4", "a = 4"],
  "destructure": ["points = 0", "points"],
  "template": ["items.length", "tax + 1"],
  "try-finally": ["catch (error) { return fallback(error); }", ""],
  "method-receiver": ["helper.run(3)", "helper['run'](3)"],
  "syntax-asi": ["return\n  ", "return "],
  "closure-calls": ["round(value * scale)", "value * scale"],
};
async function parser(frame, id) {
  const mode = id.slice("parser-".length);
  const [from, to] = edits[mode];
  const graph = frame.locator("#analysis-graph");
  await graph.locator(".analysis-node").first().waitFor();
  await graph.locator(".analysis-node").last().click();
  await frame.waitForFunction(() => window.avParserState?.().selectedText);
  const before = await graph.innerHTML();
  const code = await frame.evaluate(({ from, to }) => {
    const model = window.monaco.editor.getModels()[0];
    const next = model.getValue().replace(from, to);
    if (next === model.getValue()) throw Error("Missing starter example");
    model.setValue(next);
    return next;
  }, { from, to });
  await frame.waitForFunction(expected => window.avParserState?.().code === expected &&
    !document.getElementById("info").classList.contains("alert"), code);
  await frame.waitForFunction(original => document.getElementById("analysis-graph").innerHTML !== original, before);
}

async function git(frame, id) {
  const camel = id.slice("git-level-".length).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
  const file = assetNames.find(name => name.startsWith(camel + "-"));
  const data = await readFile(new URL(file, assets), "utf8");
  const input = frame.locator("#commandTextField");
  await frame.waitForFunction(() => window.avGitLevelEvidence?.()?.name);
  const intro = frame.getByRole("button", { name: /^(Close|关闭|OK|确定)$/ }).filter({ visible: true }).first();
  if (await intro.isVisible()) await intro.click();
  await frame.waitForFunction(() => /\$ show goal/.test(document.querySelector("#commandLineHistory")?.innerText ?? ""));
  const command = data.match(/solutionCommand:`([^`]+)`/)?.[1];
  assert.ok(command);
  const before = await frame.evaluate(() => JSON.stringify(window.avGitTree()));
  await input.evaluate((field, value) => {
    field.focus();
    field.value = value;
    field.dispatchEvent(new KeyboardEvent("keyup", { key:"Enter", code:"Enter", keyCode:13, which:13, bubbles:true }));
  }, command);
  if (camel === "interactiveRebase") {
    const entries = frame.locator("ul.rebaseEntries");
    await entries.locator("li#C2 button").click();
    const from = await entries.locator("li#C5").boundingBox();
    const to = await entries.locator("li#C4").boundingBox();
    const mouse = frame.page().mouse;
    await mouse.move(from.x + 16, from.y + from.height / 2);
    await mouse.down();
    await mouse.move(to.x + 16, to.y + 2, { steps: 15 });
    await mouse.up();
    const order = await entries.locator("li").evaluateAll(rows => rows.map(row => row.id).filter(id => id !== "C2"));
    assert.equal(order.join(","), "C3,C5,C4");
    await frame.getByRole("button", { name: "Confirm", exact: true }).click();
  }
  await frame.waitForFunction(original => JSON.stringify(window.avGitTree()) !== original, before);
  await frame.waitForFunction(() => window.avGitLevelEvidence?.()?.solved, undefined, { timeout: 35000 });
}

async function systems(workspace, id) {
  if (id.startsWith("cpu-")) {
    await workspace.locator("#ganttTrack .gantt-block").first().waitFor();
    const before = await workspace.evaluate(() => JSON.stringify(lastResult.segments));
    await workspace.locator('input[data-id="1"][data-field="arrival"]').fill("4");
    await workspace.locator("#runBtn").click();
    await workspace.waitForFunction(original => JSON.stringify(lastResult.segments) !== original, before);
  } else if (id.startsWith("page-")) {
    const lru = workspace.locator('[data-policy="LRU"]');
    const range = workspace.getByRole("slider", { name: "Reference progress" });
    await range.fill(await range.getAttribute("max"));
    await workspace.locator(".paging-playback output").getByText(new RegExp("^" + await range.getAttribute("max") + " /")).waitFor();
    const total = await lru.innerText();
    await workspace.getByLabel("Frame count").selectOption("4");
    await lru.filter({ hasNotText: total }).waitFor();
  } else {
    const range = workspace.getByRole("slider", { name: "Step" });
    await range.fill("7");
    const result = workspace.locator('[data-resource-policy="first"] [data-resource-result]');
    await result.filter({ hasText: id === "heap-coalescing" ? "Free memory is fragmented" : "Not enough free memory" }).waitFor();
    await range.fill(id === "heap-coalescing" ? "9" : "8");
    await result.filter({ hasText: id === "heap-coalescing" ? /^Allocated$/ : /^Free memory is fragmented$/ }).waitFor();
  }
}

try {
  for (const [items, verify] of [[raftReuseCases, raft], [[...gitReuseCases,...secondGit], git], [parserReuseCases, parser], [systemReuseCases, systems]]) {
    for (const item of items) {
      if (selected.length && !selected.includes(item.space) && !selected.includes(item.id)) continue;
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      try {
        await verify(await open(page, item), item.id);
        console.log("PASS", item.id);
      } catch (error) {
        failures.push(item.id);
        console.error("FAIL", item.id, error.message.split("\n").slice(0, 4).join("\n"),
          error.stack?.split("\n").find(line => /at (raft|git|parser|systems) /.test(line)));
      } finally { await page.close(); }
    }
  }
  assert.deepEqual(failures, []);
} finally { await browser.close(); }
