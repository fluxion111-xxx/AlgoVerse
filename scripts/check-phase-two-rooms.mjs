import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = "http://localhost:3000";
const browser = await chromium.launch({
  channel: "chrome", headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});

async function openPractice(page, room, task) {
  const path = room === "programming" ? `${room}?mode=notebook` : `${room}/${task}`;
  await page.goto(`${origin}/experiments/room/${path}`);
  await page.locator("[data-room-details]").click();
  await page.getByRole("tab", { name: "相关知识点" }).press("Enter");
  const reading = await page.locator(".workbench-panel iframe").getAttribute("src");
  assert.match(reading, /^\/knowledge\//);
  await page.getByRole("button", { name: "关闭侧栏" }).press("Enter");
  await page.locator(".workbench-panel").waitFor({ state: "detached" });
  await page.waitForFunction(() => !history.state?.avRoomOverlay);
  const iframe = page.locator(".room-surface iframe");
  await iframe.waitFor({ state: "visible" });
  const content = await (await iframe.elementHandle()).contentFrame();
  await content.waitForLoadState("domcontentloaded");
  return content;
}

function action(page, command) {
  return page.locator(".room-surface iframe").evaluate((frame, command) => new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => reject(new Error("No response from the room")), 3500);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(event.data);
    };
    frame.contentWindow.postMessage({ channel: "algoverse-room/1", op: command ? "control" : "snapshot", command }, "*", [channel.port2]);
  }), command);
}

const checks = {
  async programming(page) {
    const frame = await openPractice(page, "programming", "code-recursive-stack");
    const cells = frame.locator(".jp-CodeCell");
    await cells.nth(1).waitFor({ timeout: 30000 });
    const sandbox = await frame.evaluate(async () => {
      let parentBlocked = false;
      try { void parent.document; } catch { parentBlocked = true; }
      const target = new URL("/api/identity", location.href).href;
      const privateFetchBlocked = await fetch(target).then(() => false, () => true);
      return { origin: self.origin, parentBlocked, privateFetchBlocked };
    });
    assert.deepEqual(sandbox, { origin: "null", parentBlocked: true, privateFetchBlocked: true });
    await cells.first().locator(".cm-content").click();
    await page.keyboard.press("Shift+Enter");
    await cells.nth(1).locator(".cm-content").click();
    await page.keyboard.press("Shift+Enter");
    await frame.getByText("sum = 10", { exact: false }).waitFor({ timeout: 45000 });
    const edit = cells.nth(1).locator(".cm-content");
    await edit.click();
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Control+Shift+End");
    await page.keyboard.insertText("result = total(6)\nprint(f\"sum = {result}\")\nassert result == 21");
    await page.keyboard.press("Shift+Enter");
    await cells.nth(1).getByText("sum = 21", { exact: false }).waitFor();
    const state = (await action(page)).fields;
    assert.equal(state.notebook, "recursion.ipynb");
    assert.match(state.lastOutput, /sum = 21/);
    console.log("PASS programming: local Pyodide runs two edited notebook trials (10, 21), parent/API access blocked");
  },
  async graphics(page) {
    const frame = await openPractice(page, "graphics", "camera-projection");
    const canvas = frame.locator("#canvas");
    await frame.waitForFunction(() => Boolean(window.avCameraState?.()?.draws));
    const initialImage = await canvas.screenshot();
    assert.equal((await action(page, { kind: "camera-angle", degrees: 361 })).accepted, false);
    const result = await action(page, { kind: "camera-angle", degrees: 75 });
    assert.equal(result.accepted, true);
    assert.equal(Math.round(Number(result.observation.fields.angle)), 75);
    assert.equal(result.observation.fields.draws, "5");
    assert.notDeepEqual(await canvas.screenshot(), initialImage);
    await page.locator("[data-room-settings]").click();
    await page.getByRole("combobox", { name: "Language / 语言" }).selectOption("en");
    await page.keyboard.press("Escape");
    await frame.getByRole("slider", { name: "Camera angle" }).focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(Math.round(Number((await action(page)).fields.angle)), 76);
    await page.locator("[data-workbench-active] [data-workspace-switch]").click();
    await page.getByRole("link", { name: "Free workbench", exact: true }).click();
    await page.waitForURL("**?mode=explore");
    await page.locator("[data-workbench-active] [data-workspace-switch]").click();
    await page.getByRole("link", { name: "Back to course task" }).click();
    await page.locator('[data-lesson="camera-projection"]').waitFor();
    console.log("PASS graphics: actual WebGL2 redraw, camera telemetry, language and course-task return");
  },
  async learning(page) {
    const frame = await openPractice(page, "learning", "train-xor-activation");
    await frame.waitForFunction(() => document.querySelector("#loss-test")?.textContent.trim());
    await frame.locator("#learningRate").selectOption("0.1");
    const initial = (await action(page)).fields;
    assert.equal(initial.learningRate, "0.1");
    for (let i = 0; i < 11; i++) await frame.locator("#next-step-button").click();
    const result = await action(page, { kind: "training-step" });
    assert.equal(result.accepted, true);
    const { epoch, lossTrain, lossTest } = result.observation.fields;
    assert.equal(Number(epoch), 12);
    assert.notEqual(lossTest, initial.lossTest);
    assert.ok(Number.isFinite(Number(lossTrain)));
    assert.equal((await action(page, { kind: "training-rate", value: "arbitrary" })).accepted, false);
    assert.equal((await action(page, { kind: "training-activation", value: "linear" })).accepted, true);
    assert.equal((await action(page)).fields.activation, "linear");
    await page.getByRole("button", { name: "AI 助教", exact: true }).click();
    await page.getByRole("button", { name: "刷新观测" }).click();
    const pending = page.waitForResponse((response) => response.url().endsWith("/api/experiments/assistant"));
    await page.getByRole("button", { name: "携带当前观测提问" }).click();
    const response = await pending;
    assert.equal(response.status(), 401);
    const body = response.request().postDataJSON();
    assert.equal(body.native, true);
    assert.equal(body.task, "train-xor-activation");
    assert.equal(body.topic, "nonlinear-activation");
    assert.equal(body.observation.fields.activation, "linear");
    console.log(`PASS learning: TensorFlow Playground, 12 epochs, holdout ${initial.lossTest} → ${lossTest}`);
  },
};

try {
  for (const [room, check] of Object.entries(checks)) {
    if (process.argv[2] && process.argv[2] !== room) continue;
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
    try {
      await check(page);
    } catch (error) {
      console.error(`FAIL ${room}`, error);
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
