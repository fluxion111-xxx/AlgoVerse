import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const spaces = ["programming", "circuits", "database", "learning", "graphics", "git", "events", "compiler", "structures", "systems", "networks"];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let page;
const active = () => page.locator("[data-workbench-active]");
const button = (name) => active().getByRole("button", {name, exact:true});
const link = (name) => active().getByRole("link", {name, exact:true});
const surface = () => active().locator(".room-surface > iframe, .room-surface > .db-workbench, .room-surface > .program-workbench, .room-surface > [data-render-advanced]");
const picker = () => active().locator("[data-workspace-switch]");
const settings = () => active().locator("[data-room-settings]");
const errors = [];

async function closeAuxiliary() {
  await button("Close side panel").click();
  await active().locator(".workbench-panel").waitFor({state:"detached"});
  await page.waitForFunction(() => !history.state?.avRoomOverlay);
}
async function assertMounted() {
  await surface().waitFor();
  assert.ok(await surface().evaluate((node) => window.checkedSurface === node && window.checkedEngine === node.contentWindow));
}
async function waitPath(href) {
  await page.waitForURL((url) => url.pathname + url.search === new URL(href, base).pathname + new URL(href, base).search);
}

// Sandboxed circuit frames can finish loading while the pointer is over a
// parent control. Check real mouse clicks before the reading frame settles.
async function checkCircuitPanelClicks() {
  for (let i = 0; i < 8; i++) {
    await page.goto(base + "/experiments/room/circuits", {waitUntil:"domcontentloaded"});
    await active().frameLocator(".room-surface > iframe").locator('body[data-course-project="digital-full-adder"]').waitFor();
    await active().locator("[data-workspace-switch]:enabled").press("Enter");
    await active().locator("[data-room-library]").press("Enter");
    const frame = active().locator(".room-surface > iframe");
    assert.equal(await frame.evaluate(node => getComputedStyle(node).pointerEvents), "none");
    // Chromium can expose the new DOM before it presents the composited
    // sandbox frame. Exercise the menu that is actually painted on screen.
    await page.screenshot();
    await active().locator('a[data-task="digital-mux"]').click();
    await active().locator('[data-lesson="digital-mux"]').waitFor();
    await active().frameLocator(".room-surface > iframe").locator('body[data-course-project="digital-mux"]').waitFor();
    await page.screenshot();
    await button("Experiment details").click();
    await page.screenshot();
    await active().getByRole("tab", {name:"Related topic"}).click();
    await active().locator(".workbench-panel iframe").waitFor();
    assert.match(await frame.evaluate(node => getComputedStyle(node).clipPath),/inset/);
    await page.screenshot();
    await button("Close side panel").click();
    await active().locator(".workbench-panel").waitFor({state:"detached"});
    await page.waitForFunction(() => !history.state?.avRoomOverlay);
    assert.equal(await frame.evaluate(node => getComputedStyle(node).clipPath),"none");
  }
  console.log("PASS eight circuit library and reading-panel pointer round trips");
}

async function verifyNavigation(room) {
    const source = `${base}/experiments/room/${room}?mode=explore`;
    await page.goto(source, {waitUntil:"domcontentloaded", timeout:45000});
    await surface().waitFor({timeout:45000});
    await surface().evaluate((node) => { window.checkedSurface = node; window.checkedEngine = node.contentWindow; });
    await active().locator(".room-tools").waitFor();
    assert.ok(await active().locator(".room-tools").evaluate((el) => el.scrollWidth <= el.clientWidth && el.offsetHeight <= 55));
    assert.equal(await active().locator(".room-tools :is(button, a):not([title])").count(), 0);
    await settings().click();
    const language = active().getByRole("combobox", {name:"Language / 语言"});
    await language.waitFor();
    assert.equal(await language.inputValue(), "en");
    await page.keyboard.press("Escape");
    assert.equal(await settings().getAttribute("aria-expanded"), "false");
    assert.equal(await settings().evaluate((el) => el === document.activeElement), true);
    await button("Experiment details").click();
    const panel = active().locator(".workbench-panel");
    const related = panel.getByRole("tab", {name:"Related topic"});
    await related.waitFor();
    if (await related.getAttribute("aria-selected") !== "true") await related.click();
    await panel.locator("iframe").waitFor({state:"visible"});
    assert.match(await panel.locator("iframe").getAttribute("src"), /^\/knowledge(?:\/|\?)/);
    assert.equal(page.url(), source);
    await panel.frameLocator("iframe").locator("main, [role=main]").first().waitFor({state:"attached"});
    await page.goBack();
    await panel.waitFor({state:"detached"});
    assert.equal(page.url(), source);
    await page.goForward();
    await panel.frameLocator("iframe").locator("main, [role=main]").first().waitFor({state:"attached"});
    await panel.getByRole("tab", {name:"Learning records"}).press("Enter");
    await panel.frameLocator("iframe").getByRole("heading", {name:"我的实验记录"}).waitFor();
    assert.equal(page.url(), source);
    assert.equal(await panel.getByRole("tab", {name:"Learning records"}).getAttribute("aria-selected"), "true");
    await panel.getByRole("tab", {name:"Learning records"}).press("ArrowLeft");
    assert.equal(await panel.getByRole("tab", {name:"Related topic"}).getAttribute("aria-selected"), "true");
    await closeAuxiliary();
    await button("AI tutor").click();
    const question = active().locator("#room-tutor textarea");
    await question.fill(`Keep this experiment question for ${room}.`);
    await button("Close tutor").press("Enter");
    await question.waitFor({state:"hidden"});
    await page.waitForFunction(() => !history.state?.avRoomOverlay);
    if (await active().getByRole("button", {name:"Skip guide", exact:true}).count()) await active().getByRole("button", {name:"Skip guide", exact:true}).click();
    if (room === "database") {
      await button("SQL query").click();
      await active().locator(".cm-content").fill("SELECT 127 AS room_check");
      await button("Run SQL").press("Enter");
      await active().locator(".PGliteRepl-table").getByText("127", {exact:true}).waitFor();
    }
    await picker().click();
    const explore = link(/^(Independent inquiry|Free workbench)$/);
    assert.equal(await explore.getAttribute("aria-current"), "page");
    await explore.press("Enter");
    assert.equal(page.url(), source);
    await active().locator('[data-workspace-switch][aria-expanded="false"]').waitFor();
    await assertMounted();
    await picker().click();
    const course = link("Back to course task");
    const courseHref = await course.getAttribute("href");
    await course.press("Enter");
    await waitPath(courseHref);
    await button("Previous experiment").waitFor();
    assert.equal(await page.locator("[data-workbench-active]").count(), 1);
    await page.goBack();
    await waitPath(source);
    await assertMounted();
    await page.goForward();
    await waitPath(courseHref);
    await button("Previous experiment").click();
    await waitPath(source);
    await assertMounted();
    await button("AI tutor").click();
    assert.equal(await question.inputValue(), `Keep this experiment question for ${room}.`);
    await page.screenshot();
    await button("Close tutor").click();
    await question.waitFor({state:"hidden"});
    await page.waitForFunction(() => !history.state?.avRoomOverlay);
    if (room === "database") {
      assert.match(await active().locator(".cm-content").innerText(), /SELECT 127 AS room_check/);
      await active().locator(".PGliteRepl-table").getByText("127", {exact:true}).waitFor();
    }
    if (room === "programming") {
      await picker().click();
      await link("Python Notebook").click();
      await waitPath("/experiments/room/programming?mode=notebook");
      await active().locator("iframe[title='JupyterLite · Python']").waitFor();
      await button("Previous experiment").click();
      await waitPath(source);
      await assertMounted();
    }
    if (room === "networks") {
      const engine = active().frameLocator(".room-surface > iframe");
      const menu = engine.locator("summary[title='More actions']");
      await menu.click();
      await engine.getByRole("button", {name:"Load topology", exact:true}).waitFor();
      await menu.press("Escape");
      await engine.getByRole("button", {name:"Load topology", exact:true}).waitFor({state:"hidden"});
      await menu.click();
      const [download] = await Promise.all([page.waitForEvent("download"), engine.getByRole("button", {name:"Save topology", exact:true}).click()]);
      assert.match(download.suggestedFilename(), /\.json$/);
      await menu.click();
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), engine.getByRole("button", {name:"Load topology", exact:true}).click()]);
      await chooser.setFiles([]);
    }
    assert.equal(await link("Experiment center").getAttribute("href"), "/experiments");
    await page.setViewportSize({width: 390, height: 844});
    for (const [control, menuClass] of [[picker(), ".room-toolbar-picker .room-toolbar-menu"], [settings(), ".room-settings-menu"]]) {
      await control.click();
      assert.ok(await active().locator(menuClass).evaluate((menu) => {
        const rect = menu.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth + 1;
      }));
      await page.keyboard.press("Escape");
    }
    await button("AI tutor").click();
    await settings().click();
    await active().locator(".room-settings-menu").waitFor();
    await page.keyboard.press("Escape");
    await page.screenshot();
    await button("Close tutor").click();
    await page.waitForFunction(() => !history.state?.avRoomOverlay);
    await page.setViewportSize({width: 1510, height: 980});
    console.log(`PASS ${room} panels, lesson switch, browser back/forward, previous workbench, mounted engine and tutor draft`);
}

try {
  for (const room of spaces) {
    const selectedRooms = process.argv.slice(2).filter(arg => !arg.startsWith("--"));
    if (selectedRooms.length && !selectedRooms.includes(room) || process.argv.includes("--panel-clicks") && room !== "circuits") continue;
    page = await browser.newPage({ viewport: { width: 1510, height: 980 } });
    page.setDefaultTimeout(20000);
    await page.context().addCookies([{name:"av-room-language", value:"en", domain:"localhost", path:"/experiments"}]);
    page.on("pageerror", (error) => errors.push(`${room}: ${error.message}`));
    try {
      if (process.argv.includes("--panel-clicks")) await checkCircuitPanelClicks();
      else await verifyNavigation(room);
    } catch (error) {
      const frames = page.frames().map(frame => frame.url().slice(0,180));
      const state = await active().evaluate(root => ({
        editor: root.querySelector(".cm-content")?.textContent?.slice(0,100),
        sql: root.querySelector(".PGliteRepl-table")?.textContent?.slice(0,140),
        alert: root.querySelector("[role=alert]")?.textContent?.slice(0,160),
        menu: root.querySelector("[data-workspace-switch]")?.getAttribute("aria-expanded"),
        tutor: root.querySelector("[data-room-ai]")?.getAttribute("aria-expanded"),
        history:history.state?.avWorkspace, overlay:history.state?.avRoomOverlay,
      })).catch(() => ({}));
      console.error(`FAIL ${room}`, error.stack, frames, state);
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
