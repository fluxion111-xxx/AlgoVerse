import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const origin = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.context().addCookies([{ name: "av-room-language", value: "en", url: origin }]);
page.setDefaultTimeout(18_000);
const active = page.locator("[data-workbench-active]");
const bench = active.locator("[data-program-workbench]");
const editor = bench.getByRole("textbox", { name: "Source code", exact: true });
const button = (name) => bench.getByRole("button", { name, exact: true });
const output = (channel = "output") => bench.locator(`[data-program-output='${channel}']`);
const times = {};

async function launch(label, state, name) {
  const start = performance.now();
  const responsePromise = page.waitForResponse((response) => response.url().endsWith("/api/experiments/program") && response.request().method() === "POST");
  await button(label).click();
  const response = await responsePromise;
  assert.equal(response.status(), 200, await response.text());
  const data = await response.json();
  assert.equal(data.state, state, JSON.stringify({ diagnostics: data.diagnostics, stderr: data.stderr }));
  await bench.locator(`[data-program-status='${state}']`).waitFor();
  if (name) times[name] = Math.round(performance.now() - start);
  return data;
}

try {
  await page.goto(origin + "/experiments/room/programming", {waitUntil:"domcontentloaded", timeout:60_000});
  await bench.getByRole("complementary", { name: "Try a run first" }).waitFor();
  await bench.getByRole("button", { name: "Close guide" }).click();
  await active.getByRole("button", { name: "Open beginner guide" }).click();
  await bench.getByRole("complementary", { name: "Try a run first" }).waitFor();
  await bench.getByRole("button", { name: "Close guide" }).click();
  assert.equal(await active.locator(".room-surface > iframe").count(), 0);
  assert.equal(await editor.count(), 0);
  await button("2").click();
  const sample = await launch("Run debugger", "ok");
  assert.ok(sample.steps.length > 1);
  await button("Keep result A").click();
  await button("5").click();
  const alternate = await launch("Run debugger", "ok");
  assert.notEqual(alternate.stdout, sample.stdout);
  await bench.getByText("Different stdout", { exact: true }).waitFor();
  await button("Source and input").click();

  await editor.fill("def broken(\n");
  await launch("Syntax check", "compile-error");
  assert.match(await output("diagnostics").innerText(), /SyntaxError/);
  await editor.fill('print(missing_variable)\n');
  await launch("Run", "runtime-error");
  assert.match(await output("error").innerText(), /NameError/);

  const python = `def count_down(values, i):
    if i == 0:
        return values[0]
    return values[i] + count_down(values, i - 1)

items = [10, 20, 50]
alias = items
print(count_down(alias, int(input())))
`;
  await editor.fill(python);
  await bench.getByText("Standard input", { exact: true }).click();
  await bench.getByRole("textbox", { name: "Standard input" }).fill("2\n");
  const py = await launch("Run debugger", "ok", "pythonDebugMs");
  assert.equal(py.stdout.trim(), "80");
  assert.equal((await output().innerText()).trim(), "80");
  const recursion = py.steps.findIndex((step) => step.frames.filter(({name}) => name === "count_down").length >= 2);
  assert.ok(recursion > 0);
  await bench.getByRole("slider", { name: "Select debug step" }).fill(String(recursion));
  assert.ok(await bench.getByRole("list", { name: "Call stack" }).getByText("count_down").count() >= 2);
  await bench.locator(".program-current-line").waitFor();
  await button("Next step").click();
  await button("Previous step").click();
  await bench.getByText("Inspect trace data", {exact:true}).click();
  await button("Memory").click();
  assert.match(await bench.getByRole("list", { name: "Memory" }).innerText(), /Object ID[\s\S]*0x/);
  const pythonObjects = py.steps[recursion].frames.flatMap(({variables}) => variables);
  assert.equal(pythonObjects.find((variable) => variable.name === "items").address, pythonObjects.find((variable) => variable.name === "alias").address);

  await button("C").click();
  await editor.fill("int main(void) { return missing; }\n");
  await launch("Compile check", "compile-error");
  assert.match(await output("diagnostics").innerText(), /program\.c:1.*undeclared identifier/);
  const cSource = `#include <stdio.h>
void add(int *value, int amount) {
    *value += amount;
}
int main(void) {
    int score = 14;
    add(&score, 5);
    printf("%d\\n", score);
    return 0;
}
`;
  await editor.fill(cSource);
  await launch("Compile check", "ok", "clangCompileMs");
  const c = await launch("Run debugger", "ok", "gdbDebugMs");
  assert.equal(c.stdout.trim(), "19");
  const pointerStep = c.steps.findIndex((step) => step.frames.some(({variables}) => variables.some((v) => v.target && step.frames.some(({variables}) => variables.some((candidate) => candidate.name === "score" && candidate.address === v.target)))));
  assert.ok(pointerStep >= 0, "GDB should report the pointer's real target");
  await bench.getByRole("slider", { name: "Select debug step" }).fill(String(pointerStep));
  await bench.getByRole("list", { name: "Memory" }).getByText("Points to").waitFor();
  await mkdir(".algoverse-dev/lab-integration", { recursive: true });
  await page.screenshot({ path: ".algoverse-dev/lab-integration/program-workbench-gdb.png" });

  await button("C++").click();
  const cppDebug = await launch("Run debugger", "ok", "cppDebugMs");
  assert.equal(cppDebug.stdout.trim(), "12");
  assert.ok(cppDebug.steps.some((step) => step.frames.some((frame) => frame.name === "total")));
  await editor.fill('#include <iostream>\nint main() { std::cout << 22 * 3 << "\\n"; }\n');
  const cpp = await launch("Run", "ok", "clangCppMs");
  assert.equal(cpp.stdout.trim(), "66");

  await button("Python").click();
  assert.match(await editor.innerText(), /def count_down/);
  await editor.fill("while True:\n    pass\n");
  await launch("Run", "limit", "limitMs");
  await editor.fill("import os, socket\nprint(os.geteuid())\nprint([name for _, name in socket.if_nameindex()])\ntry:\n    open('/program-workbench-check', 'w')\nexcept OSError as error:\n    print(error.errno)\n");
  const isolation = await launch("Run", "ok");
  assert.match(isolation.stdout, /65532[\s\S]*\['lo'\][\s\S]*30/);
  await editor.fill('print("saved-draft")\n');
  await launch("Run", "ok");
  await active.locator("[data-workspace-switch]").click();
  await active.getByRole("link", { name: "Back to course task", exact: true }).click();
  await active.locator('[data-program-lesson="code-recursive-stack"] .trace-board').waitFor({timeout:45_000});
  await active.getByRole("button", { name: "Previous experiment", exact: true }).click();
  assert.match(await editor.innerText(), /saved-draft/);
  assert.match(await output().innerText(), /saved-draft/);

  await active.locator("[data-room-settings]").click();
  await active.getByRole("combobox", { name: "Language / 语言" }).selectOption("zh");
  await page.keyboard.press("Escape");
  await bench.getByRole("button", { name: "调试运行", exact: true }).waitFor();
  await bench.getByRole("textbox", { name: "源代码" }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const invalidOrigin = await page.request.post(origin + "/api/experiments/program", { headers: { Origin: "https://example.invalid" }, data: { language: "python", mode: "run", source: "print(1)", stdin: "" } });
  assert.equal(invalidOrigin.status(), 403);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ checks: "edit, stdin, real CPython trace, C pointer address, clang diagnostics and C++ execution, limits, isolation, return state, mobile and bilingual", times }));
} finally { await browser.close(); }
