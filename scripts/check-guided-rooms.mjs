import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
registerHooks({resolve(id, context, next) {
  if (id.startsWith("@/")) return next(pathToFileURL(resolve("src", id.slice(2) + ".ts")).href, context);
  if (id.startsWith(".") && !/\.\w+$/.test(id)) return next(id + ".ts", context);
  return next(id, context);
}});
const {labDirectory} = await import("../src/lib/experimentCatalog.ts");
const {nativeCaseLibrary} = await import("../src/lib/experiments/nativeCaseLibrary.ts");
const {getExperimentEngine} = await import("../src/lib/experimentEngines.ts");
const onlyNative = new Set(nativeCaseLibrary.filter(item => !getExperimentEngine(item.id)).map(item => item.id));

const origin = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
page.setDefaultTimeout(17000);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const rooms = [
  "programming",
  "circuits",
  "database",
  "learning",
  "graphics",
  "git",
  "events",
  "compiler",
  "structures",
  "systems",
  "networks",
];
let failed = 0;
const open = (path) =>
  page.goto(new URL(path, origin).href, { waitUntil: "domcontentloaded" });
const click = (label) =>
  page
    .locator("#knowledge-lab")
    .getByRole("button", { name: label, exact: true })
    .first()
    .click();

try {
  const tasks = new Map();
  for (const room of rooms) {
    await open("/experiments/room/" + room);
    await page.locator("[data-workspace-switch]").click();
    await page.locator("[data-room-library]").click();
    const links = await page
      .locator("a[data-task]")
      .evaluateAll((list) =>
        list.map((a) => [a.dataset.task, a.href, a.querySelector("strong").textContent]),
      );
    for (const [id, href, title] of links) tasks.set(id, { href, title, room });
  }
  assert.deepEqual(new Set(tasks.keys()), new Set(labDirectory.map(item => item.id)));
  for (const [id, { href, title, room }] of tasks) {
    if (onlyNative.has(id)) continue;
    if (["circuits", "database", "networks"].includes(room)) continue;
    if (
      process.argv.length > 2 &&
      !process.argv.slice(2).includes(id) &&
      !process.argv.slice(2).includes(room)
    )
      continue;
    try {
      const legacy = new URL(href);
      legacy.searchParams.set("mode", "legacy");
      await open(legacy.href);
      await page.locator("[data-room-settings]").click();
      if ((await page.getByLabel("Language / 语言").inputValue()) === "en") {
        await page.getByLabel("Language / 语言").selectOption("zh");
      }
      await page.keyboard.press("Escape");
      assert.equal(
        await page.locator("[data-course-task] h1").innerText(),
        title,
      );
      assert.equal(await page.locator(".professional-room iframe").count(), 0);
      const path = new URL(href).pathname;
      assert.equal(path, "/experiments/room/" + room + "/" + id);
      const serverRun = await page.locator("input[name=engineId]").count();
      if (serverRun) {
        await click("运行一轮 →");
        await page.waitForURL(
          (url) => url.pathname === path && url.searchParams.has("runId"),
        );
        await page.locator("#run-results dl dt").first().waitFor();
      } else {
        switch (room) {
          case "programming":
            await click("运行到结束");
            break;
          case "circuits":
            await click("运行电路");
            break;
          case "database":
            await click("运行查询");
            break;
          case "learning":
            await click(
              id === "train-xor-activation" ? "开始训练" : "训练并预测",
            );
            if (id === "train-xor-activation") {
              const score = () =>
                page
                  .getByRole("row", { name: /Held-out correct/ })
                  .locator("td")
                  .last()
                  .innerText();
              const before = Number(await score());
              await page
                .locator(".guided-experiment select")
                .selectOption("tanh");
              await click("开始训练");
              assert.ok(Number(await score()) > before);
            }
            break;
          case "graphics":
            await page.locator(".render-viewport").waitFor();
            await page
              .locator("#knowledge-lab select")
              .first()
              .selectOption({ index: 1 });
            await click("记录当前观测");
            break;
          case "git":
            await click("重放当前操作");
            await click("记录当前观测");
            break;
          case "events":
            await click("本地事件");
            await click("记录当前观测");
            break;
          case "compiler":
            if (id === "syntax-cyk-membership") {
              await click("计算 CYK 表");
              await page.getByText("接受输入", { exact: true }).waitFor();
              await page
                .getByRole("table", { name: "CYK 子串表" })
                .getByRole("button")
                .last()
                .click();
              assert.match(
                await page.locator("[data-cyk-selection]").innerText(),
                /aabb.*S/,
              );
              await page
                .getByRole("textbox", { name: "输入串", exact: true })
                .fill("abab");
              await click("计算 CYK 表");
              await page.getByText("拒绝输入", { exact: true }).waitFor();
            } else {
              await click("解析源码");
              await click("记录当前观测");
            }
            break;
          default:
            throw Error("No interaction for " + id);
        }
        await page.locator("#knowledge-lab table tbody tr").first().waitFor();
      }
      await page.locator("[data-room-settings]").click();
      await page.getByLabel("Language / 语言").selectOption("en");
      await page.keyboard.press("Escape");
      await page.waitForFunction(
        () =>
          !/[\u3400-\u9fff]/.test(
            document.querySelector("[data-course-task] h1").textContent,
          ),
      );
      await page.getByRole("button", { name: "AI tutor", exact: true }).click();
      await page.getByText("Current observation", { exact: true }).click();
      await page.getByRole("button", { name: "Refresh observation" }).click();
      const observation = page.locator("[data-observation]");
      await page.waitForFunction(() =>
        document
          .querySelector("[data-observation]")
          .textContent.includes('"result"'),
      );
      assert.ok(JSON.parse(await observation.innerText()).result);
      const pending = page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/experiments/assistant") &&
          r.request().method() === "POST",
      );
      await page
        .getByRole("button", { name: "Send with current data" })
        .click();
      const response = await pending;
      assert.equal(response.status(), 401);
      assert.equal(response.request().postDataJSON().task, id);
      assert.ok(response.request().postDataJSON().observation.fields.result);
      await page.locator("[data-room-settings]").click();
      await page.getByLabel("Language / 语言").selectOption("zh");
      await page.keyboard.press("Escape");
      await page.waitForFunction(
        (text) =>
          document.querySelector("[data-course-task] h1").textContent === text,
        title,
      );
      if (["train-xor-activation", "syntax-cyk-membership"].includes(id)) {
        await click("保存本轮");
        await page.waitForURL(
          (url) => url.pathname === path && url.searchParams.has("runId"),
        );
        await page.getByText("引擎实测", { exact: true }).waitFor();
        assert.ok((await page.locator("#run-results dl dt").count()) > 1);
      }
      console.log("PASS", id);
    } catch (error) {
      failed++;
      console.error(
        "FAIL",
        id,
        error.message.split("\n").slice(0, 5).join("\n"),
      );
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;
