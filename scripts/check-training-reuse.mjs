import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

registerHooks({ resolve(id, context, next) {
  if (id.startsWith("@/")) return next(pathToFileURL(resolve("src", id.slice(2) + ".ts")).href, context);
  if (id.startsWith(".") && !/\.\w+$/.test(id)) return next(id + ".ts", context);
  return next(id, context);
} });

const { trainingDeepCases } = await import("../src/lib/experiments/trainingDeepCases.ts");
const { isRoomObservation } = await import("../src/lib/experiments/roomObservation.ts");
const base = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([{ name: "av-room-language", value: "en", url: base }]);
const page = await context.newPage();
const errors = [];
page.on("pageerror", error => errors.push(error.message));
page.on("response", response => {
  if (response.status() >= 400 && response.url().includes("/training-lab/")) errors.push(response.status() + " " + response.url());
});

async function open(id) {
  const response = await page.goto(base + "/experiments/room/learning/" + id, { waitUntil: "domcontentloaded" });
  assert.equal(response.status(), 200);
  const iframe = page.locator("[data-workbench-active] .room-surface iframe").first();
  await iframe.waitFor();
  const frame = await (await iframe.elementHandle()).contentFrame();
  await frame.waitForFunction(() => window.avPlaygroundEvidence && document.querySelector("#loss-test").textContent);
  return frame;
}

try {
  const ids = [...trainingDeepCases.map(lesson => lesson.id), "classification-threshold", "gradient-descent", "train-xor-activation", "train-holdout", "train-xor-cross-feature", "train-l1-l2-weights", "model-regression-surface"];
  for (const id of ids) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue;
    const frame = await open(id);
    const initial = await frame.evaluate(() => window.avPlaygroundEvidence(true));
    const evaluation = await frame.evaluate(() => Boolean(document.documentElement.dataset.evaluation));
    const selector = evaluation ? '[data-eval-action="trainMore"]' : "#next-step-button";
    await frame.locator(selector).click();
    await frame.waitForFunction(expected => window.avPlaygroundEvidence(false).epoch === expected, evaluation ? 10 : 1);
    const after = await frame.evaluate(() => window.avPlaygroundEvidence(false));
    assert.ok(after.lossTrain !== initial.lossTrain);
    assert.ok(after.trainSize && after.testSize && after.updates);
    const snapshot = await page.locator("[data-workbench-active] .room-surface iframe").first().evaluate(iframe => new Promise((resolve, reject) => {
      const { port1, port2 } = new MessageChannel();
      const timer = setTimeout(() => { port1.close(); reject(Error("Training snapshot timed out")); }, 4000);
      port1.onmessage = event => { clearTimeout(timer); port1.close(); resolve(event.data); };
      iframe.contentWindow.postMessage({ channel: "algoverse-room/1", op: "snapshot" }, "*", [port2]);
    }));
    assert.ok(isRoomObservation(snapshot, "learning"));
    assert.equal(Number(snapshot.fields.updates), after.updates);
    if (evaluation) {
      const summary = await frame.evaluate(() => window.avEvaluationEvidence());
      assert.equal(JSON.parse(snapshot.fields.evaluation).mode, summary.mode);
      const matrixTotal = ({ tp, fp, fn, tn }) => tp + fp + fn + tn;
      assert.equal(matrixTotal(summary.matrixA), after.testSize);
      assert.equal(matrixTotal(summary.matrixB), after.testSize);
      assert.ok(summary.auc >= 0 && summary.auc <= 1 && summary.averagePrecision > 0);
      assert.ok((await frame.locator("#evaluation svg circle").count()) >= 1);
      await frame.locator('[data-eval-action="pin"]').click();
      await frame.locator("#eval-b").fill("100");
      const changed = await frame.evaluate(() => window.avEvaluationEvidence());
      assert.equal(changed.matrixB.tp + changed.matrixB.fp, 0);
      assert.equal(changed.pinned.auc, summary.auc);
      if (id === "train-pr-prevalence") {
        await frame.locator("#eval-keep").fill("20");
        const reduced = await frame.evaluate(() => window.avEvaluationEvidence());
        assert.ok(reduced.prevalence < changed.prevalence && reduced.scored < changed.scored);
      }
      await frame.locator('[data-eval-action="reset"]').click();
    } else {
      assert.equal(await frame.locator("#top-controls .select").first().evaluate(select => getComputedStyle(select, "::after").content), '""');
      assert.ok(await frame.locator("#heatmap canvas").count());
      assert.ok(await frame.locator("#linechart svg path").count());
      assert.equal(await frame.locator(".material-icons").filter({ hasText: /arrow_drop_down|keyboard_arrow_down|^key$/ }).count(), 0);
      if (id === "train-mini-batch-updates") {
        assert.equal(after.updates, 300);
        await frame.locator("#batchSize").fill("30");
        await frame.locator("#next-step-button").click();
        assert.equal(await frame.evaluate(() => window.avPlaygroundEvidence(false).updates), 10);
        await frame.locator("#batchSize").fill("1");
      }
      await frame.locator("#reset-button").click();
    }
    const reset = await frame.evaluate(() => window.avPlaygroundEvidence(true));
    assert.equal(reset.epoch, 0);
    assert.equal(reset.lossTrain, initial.lossTrain);
    assert.deepEqual(reset.samples, initial.samples);
    console.log("PASS", id, after.epoch, "epochs,", after.updates, "updates");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
