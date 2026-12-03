import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.context().addCookies([{ name: "av-room-language", value: "en", url: base }]);
page.setDefaultTimeout(22000);

try {
  await page.goto(base + "/experiments/room/learning/convolution-window", { waitUntil:"domcontentloaded", timeout:60000 });
  await page.locator("[data-workbench-active] [data-workspace-switch]:enabled").waitFor();
  const conv = page.locator('[data-model-inspection="convolution"]');
  const output = conv.getByRole("group", { name:"Output", exact:true });
  const values = () => output.getByRole("button").allTextContents();
  await output.getByRole("button", { name:"Output 5", exact:true }).click();
  assert.deepEqual(await values(), ["-2","-2","-2","-2","4"]);
  await conv.locator("[data-dot-product]").getByText("4", { exact:true }).waitFor();
  await conv.getByRole("slider", { name:"Stride", exact:true }).fill("2");
  assert.deepEqual(await values(), ["-2","-2","4"]);
  await conv.getByRole("button", { name:"Kernel 3", exact:true }).click();
  await conv.getByRole("slider", { name:"Kernel 3", exact:true }).fill("1");
  assert.deepEqual(await values(), ["2","6","4"]);
  await conv.getByRole("slider", { name:"Zero padding",exact:true }).fill("0");
  await conv.getByRole("slider", { name:"Input length",exact:true }).fill("1");
  await output.getByRole("status").waitFor();
  assert.deepEqual(await values(), []);
  await conv.getByRole("button", { name:"Reset sample" }).click();
  assert.deepEqual(await values(), ["-2","-2","-2","-2","4"]);
  console.log("PASS convolution-window: window selection, padding, stride, kernel edit, empty output and recovery");

  await page.goto(base + "/experiments/room/learning/classification-threshold", { waitUntil:"domcontentloaded", timeout:60000 });
  await page.locator("[data-workbench-active] [data-workspace-switch]:enabled").waitFor();
  const lab = page.locator('[data-model-inspection="threshold"]');
  const matrix = key => lab.locator(`section[aria-label="Threshold ${key}"]`);
  const count = (key, outcome) => matrix(key).locator(`[data-outcome="${outcome}"] dd`).innerText();
  assert.equal(await count("A","fp"), "2");
  assert.equal(await count("A","fn"), "1");
  assert.equal(await count("B","fp"), "0");
  assert.equal(await count("B","fn"), "2");
  await lab.getByRole("slider", { name:"Threshold B", exact:true }).fill("72");
  assert.equal(await count("B","fp"), "1");
  await lab.getByRole("button", { name:"Sample 3, 72", exact:true }).click();
  assert.equal(await matrix("B").locator('[data-outcome=fp]').getAttribute("data-selected"), "true");
  await lab.getByRole("combobox", { name:"True label", exact:true }).selectOption("1");
  assert.equal(await count("B","fp"), "0");
  assert.equal(await count("B","tp"), "3");
  await lab.getByRole("slider", { name:"Threshold B", exact:true }).fill("100");
  await matrix("B").getByText("Precision Undefined · Recall 0.0%", { exact:true }).waitFor();
  await page.locator("[data-workbench-active] [data-room-settings]").click();
  await page.getByRole("combobox", { name:"Language / 语言" }).selectOption("zh");
  await lab.getByText("精确率 无定义 · 召回率 0.0%", { exact:true }).waitFor();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width:390, height:844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  console.log("PASS classification-threshold: confusion matrices, threshold equality, editing ground truth, undefined precision, Chinese and narrow screen");
} finally {
  await browser.close();
}
