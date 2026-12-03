import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const room = "/experiments/room/graphics/";
const source = room + "camera-projection";
const destination = room + "plane-affine";
const browser = await chromium.launch({ channel: "chrome", headless: true });

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const active = page.locator("[data-workbench-active]");
  const picker = active.locator("[data-workspace-switch]");
  const workspaceApi = "**/api/experiments/workspace?*";
  const requests = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/api/experiments/workspace") requests.push(request.url());
  });

  await page.goto(base + source, { waitUntil: "domcontentloaded" });
  await picker.click();
  await active.locator("[data-room-library]").click();
  const start = performance.now();
  await active.locator('[data-task="plane-affine"]').click();
  await active.locator('[data-lesson="plane-affine"]').waitFor();
  console.log(`First in-room case switch: ${Math.round(performance.now() - start)} ms`);
  assert.equal(requests.length, 0, "A normal in-room course link needs no API round trip");
  const readout = active.frameLocator('iframe[src*="plane.html"]').locator("#render-reading");
  await readout.filter({ hasText: /\S/ }).waitFor();
  console.log(`Real canvas readout: ${Math.round(performance.now() - start)} ms`);
  await active.getByRole("button", { name: "返回上一实验", exact: true }).click();
  await active.locator('[data-lesson="camera-projection"]').waitFor();

  await page.goto(base + source, { waitUntil: "domcontentloaded" });
  await active.locator("[data-room-details]").click();
  const panel = active.locator(".workbench-panel");
  await panel.waitFor();
  const bookmark = destination + "?guide=0&bookmark=1";
  // Exercise the same server route used for bookmarks absent from the room's catalog.
  await active.locator(".professional-room").evaluate((element, href) => {
    const link = document.createElement("a");
    link.href = href;
    link.textContent = "Test bookmark";
    element.append(link);
  }, bookmark);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route(workspaceApi, async route => {
    await gate;
    await route.continue();
  });
  try {
    await Promise.all([
      page.waitForRequest(request => request.url().includes("/api/experiments/workspace?")),
      active.getByRole("link", { name: "Test bookmark" }).evaluate(link => link.click()),
    ]);
    await page.getByText("正在打开工作台…", { exact: true }).waitFor();
    await panel.getByRole("button", { name: "关闭侧栏", exact: true }).click();
    await page.waitForFunction(() => !history.state?.avRoomOverlay);
  } finally {
    release();
  }
  await active.locator('[data-lesson="plane-affine"]').waitFor();
  assert.match(page.url(), /plane-affine\?bookmark=1$/);
  console.log("A pending bookmark survives closing the side panel");
} finally {
  await browser.close();
}
