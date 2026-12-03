import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const rooms = ["circuits", "database", "networks"];
const button = (page, name) => page.getByRole("button", { name, exact: true });
const panel = (page) => page.locator("#beginner-guide");

async function step(page, name) {
  const start = performance.now();
  await page.locator(`#beginner-guide[data-guide-step="${name}"]`).waitFor();
  return Math.round(performance.now() - start);
}

async function canvasClick(canvas, position, count = 1) {
  if (count === 2) await canvas.dblclick({ position });
  else await canvas.click({ position, delay: 80 });
}

async function center(mark) {
  await mark.waitFor();
  const box = await mark.boundingBox();
  assert.ok(box, "guide target should have a visible bounding box");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 11 });
  await page.mouse.up();
}

async function circuit(page) {
  const frame = page.frameLocator(".room-surface iframe");
  const canvas = frame.locator("#simulationArea");
  const marks = (name) => frame.locator(`[data-native-guide-mark][data-target="${name}"]`);
  await step(page, "input");
  await marks("palette").waitFor();
  await button(page, "Close guide").click();
  await panel(page).waitFor({ state: "detached" });
  await marks("palette").waitFor({ state: "detached" });
  await page.reload();
  await button(page, "Open beginner guide").waitFor();
  assert.equal(await panel(page).count(), 0);
  await button(page, "Open beginner guide").click();
  await marks("palette").waitFor();
  async function add(label, fraction) {
    const part = frame.locator(`#${label}`);
    if (!(await part.isVisible())) await frame.getByRole("button", { name: label, exact: true }).first().click();
    await part.hover();
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    const partCenter = await center(part);
    await drag(page, partCenter, { x: box.x + box.width * fraction, y: box.y + box.height * .78 });
  }
  await add("Input", .32);
  await step(page, "output");
  await add("Output", .49);
  await step(page, "wire");
  await drag(page, await center(marks("from")), await center(marks("to")));
  const linkReaction = await step(page, "signal");
  async function toggle() {
    const input = await center(marks("input"));
    await page.mouse.click(input.x, input.y, { delay: 130 });
  }
  await toggle();
  await step(page, "verify");
  await toggle();
  await step(page, "complete");
  await panel(page).getByText(/Input and output matched at both/).waitFor();
  return { linkReaction, experiment: "new native input/output, wire, signal follows at both 0 and 1, close and reopen" };
}

async function database(page) {
  await step(page, "browse");
  await button(page, "Next step").click();
  await step(page, "query");
  assert.equal(await panel(page).getAttribute("data-verified-steps"), "0");
  await button(page, "Previous step").click();
  await step(page, "browse");
  const selected = page.locator('[data-guide-control="orders"][data-guide-mark]');
  await selected.waitFor();
  await page.waitForFunction(() => {
    const popup = document.querySelector("#beginner-guide")?.getBoundingClientRect();
    const target = document.querySelector('[data-guide-control="orders"][data-guide-mark]')?.getBoundingClientRect();
    return popup && target && (popup.left >= target.right || popup.right <= target.left || popup.top >= target.bottom || popup.bottom <= target.top);
  });
  await selected.click();
  await page.getByRole("grid", { name: "orders Data" }).waitFor();
  await step(page, "query");
  await button(page, "Load example").click();
  const editor = page.locator(".classroom-repl .cm-content");
  await editor.fill("SELECT missing_field FROM orders");
  await button(page, "Run SQL").click();
  await panel(page).getByText(/missing_field/).waitFor();
  await button(page, "Ask AI for help").click();
  const tutor = page.locator("#room-tutor");
  assert.match(await tutor.locator("textarea").inputValue(), /Run your first SQL query/);
  await tutor.getByText("Current observation", { exact: true }).click();
  await tutor.locator("[data-observation]").getByText(/missing_field/).waitFor();
  await button(page, "Close tutor").click();
  await button(page, "Load example").click();
  await page.locator('[data-guide-control="run-query"][data-guide-mark]').click();
  await step(page, "baseline");
  await panel(page).getByText(/PostgreSQL returned 12 rows/).waitFor();
  await button(page, "Load example").click();
  await page.locator('[data-guide-control="explain-query"][data-guide-mark]').click();
  await step(page, "index");
  await page.locator('[data-guide-control="tab-indexes"][data-guide-mark]').click();
  await page.locator('[data-guide-control="new-index"][data-guide-mark]').click();
  await page.getByRole("textbox", { name: "Index name" }).fill("orders_bucket_intro");
  await page.getByRole("checkbox", { name: "bucket", exact: true }).check();
  await button(page, "Create").click();
  const indexReaction = await step(page, "compare");
  await button(page, "Load example").click();
  await page.locator('[data-guide-control="explain-query"][data-guide-mark]').click();
  await step(page, "complete");
  const evidence = await panel(page).getByLabel("Measured execution plans").innerText();
  assert.match(evidence, /Seq Scan/);
  assert.match(evidence, /Index Scan/);
  await page.locator("[data-room-settings]").click();
  await page.getByRole("combobox", { name: "Language / 语言" }).selectOption("zh");
  await page.keyboard.press("Escape");
  await panel(page).getByRole("heading", { name: "入门操作已验证" }).waitFor();
  return { indexReaction, evidence, experiment: "real SQL error recovery, AI picks up the step and error, compare analyzed plans" };
}

async function networks(page) {
  const frame = page.frameLocator(".room-surface iframe");
  const canvas = frame.getByTestId("canvas");
  const marks = (name) => frame.locator(`[data-native-guide-mark][data-target="${name}"]`);
  await step(page, "device");
  await marks("place-desktop").waitFor();
  await button(page, "Skip guide").click();
  await panel(page).waitFor({ state: "detached" });
  await marks("place-desktop").waitFor({ state: "detached" });
  await button(page, "Open beginner guide").click();
  await marks("place-desktop").waitFor();
  await frame.getByTestId("place-desktop").click();
  const placed = { x: 210, y: 420 };
  await canvasClick(canvas, placed);
  await step(page, "link");
  await marks("tool-connect").waitFor();
  await frame.getByTestId("tool-connect").click();
  await canvasClick(canvas, placed);
  await canvasClick(canvas, { x: 340, y: 200 });
  await step(page, "address");
  await frame.getByTestId("tool-select").click();
  await canvasClick(canvas, placed, 2);
  await marks("ip-eth0").waitFor();
  const ip = frame.getByTestId("ip-eth0");
  await ip.fill("999.1.1.1");
  await panel(page).getByText(/IPv4 address or prefix is invalid/).waitFor();
  await ip.fill("192.168.1.30");
  await frame.getByTestId("prefix-eth0").fill("24");
  await frame.getByTestId("apply-eth0").click();
  await step(page, "send");
  await frame.getByTestId("tab-terminal").click();
  await marks("terminal-in").waitFor();
  const command = await panel(page).locator("code").innerText();
  assert.equal(command, "ping -c 2 192.168.1.20");
  const terminal = frame.getByTestId("terminal-in");
  await terminal.fill(command);
  await terminal.press("Enter");
  await step(page, "receive");
  await frame.getByTestId("popup-close").click();
  await marks("btn-turbo").waitFor();
  await frame.getByTestId("btn-turbo").click();
  await canvasClick(canvas, placed, 2);
  await frame.getByTestId("tab-terminal").click();
  await step(page, "complete");
  assert.match(await panel(page).innerText(), /Sent 2, received 2.*Average round trip/s);
  return { experiment: "new device, link to the real switch, malformed and valid IPv4, two delivered virtual probes" };
}

const journeys = { circuits: circuit, database, networks };
try {
  for (const room of rooms) {
    if (process.argv[2] && process.argv[2] !== room) continue;
    const page = await browser.newPage({ viewport: { width: 1510, height: 980 } });
    // Manual guide checks read the captured observation without sending a model request.
    await page.route("**/api/experiments/assistant", route => route.abort());
    await page.context().addCookies([{ name: "av-room-language", value: "en", domain: "localhost", path: "/experiments" }]);
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const start = performance.now();
    try {
      await page.goto(`${base}/experiments/room/${room}`, {waitUntil:"domcontentloaded",timeout:45000});
      const result = await journeys[room](page);
      await page.locator("[data-room-settings]").click();
      await page.getByRole("combobox", { name: "Language / 语言" }).selectOption("zh");
      await page.keyboard.press("Escape");
      await panel(page).getByRole("heading", { name: "入门操作已验证" }).waitFor();
      if (room === "networks") {
        await page.goto(`${base}/experiments/room/networks?mode=explore`);
        const sandbox = page.frameLocator(".room-surface iframe");
        await sandbox.getByTestId("place-desktop").waitFor();
        const native = page.frames().find((frame) => frame.url().includes("/professional/networks/"));
        await native.waitForFunction(() => {
          const state = window.__netsim?.get().st;
          return state && !state.scenario && Object.keys(state.nodes).length === 0;
        });
        await button(page, "打开新手引导").click();
        await panel(page).getByRole("link", { name: "前往入门实验" }).click();
        await page.waitForURL("**/experiments/room/networks/network-transmission");
        await step(page, "device");
        await page.locator('[data-workbench-active]').frameLocator(".room-surface iframe")
          .locator('[data-native-guide-mark][data-target="place-desktop"]').waitFor();
        await page.locator('[data-workbench-active]').getByRole("button", { name: "返回上一实验", exact: true }).click();
        await page.waitForURL("**/experiments/room/networks?mode=explore");
        assert.equal(new URL(page.url()).searchParams.get("mode"), "explore");
      }
      assert.deepEqual(errors, []);
      console.log(JSON.stringify({ room, verified: true, elapsedMs: Math.round(performance.now() - start), ...result }));
    } catch (error) {
      console.error(room, error.message);
      console.error(await panel(page).allTextContents().catch(() => []), errors);
      process.exitCode = 1;
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
