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

} finally {
  await browser.close();
}
