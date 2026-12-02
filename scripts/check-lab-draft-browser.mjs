// Run with the normal local npm stack. Only the model reply is a fixture.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const profile = await mkdtemp(join(tmpdir(), "algoverse-draft-check-"));
const executable = process.env.CHROME_BIN || (process.platform === "win32"
  ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome");
const chrome = spawn(executable, ["--headless=new", "--remote-debugging-pipe", "--disable-extensions",
  "--disable-background-networking", "--no-first-run", "--no-default-browser-check", "--user-data-dir=" + profile,
  "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], windowsHide: true });
const closed = new Promise(resolve => { chrome.once("error", resolve); chrome.once("exit", resolve); });
const pending = new Map();
let serial = 0;
let buffer = "";
chrome.stdio[4].setEncoding("utf8").on("data", chunk => {
  buffer += chunk;
  let at;
  while ((at = buffer.indexOf("\0")) >= 0) {
    const msg = JSON.parse(buffer.slice(0, at));
    buffer = buffer.slice(at + 1);
    const reply = pending.get(msg.id);
    if (reply) { pending.delete(msg.id); msg.error ? reply.reject(Error(msg.error.message)) : reply.resolve(msg.result); }
  }
});
function send(method, params = {}, sessionId) {
  const id = ++serial;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(Error("Chrome timed out: " + method)); }, 45000);
    pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
  });
}

try {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const cdp = (method, params) => send(method, params, sessionId);
  async function evaluate(expression) {
    const { result, exceptionDetails } = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  }
  async function until(expression, label) {
    const end = Date.now() + 60000;
    do { if (await evaluate("Boolean(" + expression + ")")) return; await delay(150); } while (Date.now() < end);
    throw Error(label + " · " + await evaluate("document.body.innerText.slice(-550)"));
  }
  const editor = 'document.querySelector(\'textarea[aria-label="程序源码"]\')';
  const metrics = 'document.querySelector(\'section[aria-label="运行指标"]\')';
  const button = label => `Array.from(document.querySelectorAll("button")).find(el=>el.textContent.trim()===${JSON.stringify(label)})`;
  // Install before the page loads, so no request to an inference service is possible.
  await cdp("Page.enable");
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `{
    const original = window.fetch;
    window.draftAudit = { requests: [], saves: 0 };
    window.fetch = function(input, init) {
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      if (url.pathname === "/api/experiments/assistant") {
        const body = JSON.parse(init.body);
        window.draftAudit.requests.push(body);
        return Promise.resolve(Response.json({idea:"修改循环上界。", next:"观察累加结果。", model:"验收夹具",
          draft:{experimentId:body.engineId,source:body.source.replace("limit = 5","limit = 7")}}));
      }
      if (new Headers(init?.headers).has("Next-Action")) window.draftAudit.saves++;
      return original.apply(this, arguments);
    };
  }` });
  await cdp("Page.navigate", { url: "http://localhost:3000/experiments/lab/code-loop-invariant" });
  await until(editor, "打开编程工作台");
  await evaluate("document.querySelector('.lab-assistant summary').click()");
  const initial = await evaluate(editor + ".value");
  const proposed = initial.replace("limit = 5", "limit = 7");
  assert.notEqual(proposed, initial);
  assert.equal(await evaluate("window.draftAudit.requests.length"), 0);
  await evaluate(button("用当前输入生成草稿") + ".click()");
  await until("document.querySelector('.lab-draft-preview pre')", "收到草稿预览");
  assert.equal(await evaluate("document.querySelector('.lab-draft-preview pre').textContent"), proposed);
  assert.equal(await evaluate(editor + ".value"), initial);
  assert.equal(await evaluate("window.draftAudit.requests[0].source"), initial);
  assert.equal(await evaluate("window.draftAudit.requests[0].controls.step"),0);
  await evaluate(button("确认载入草稿") + ".click()");
  await until(editor + ".value === " + JSON.stringify(proposed), "确认载入");
  assert.equal(await evaluate("Boolean(" + metrics + ")"), false);
  assert.equal(await evaluate("window.draftAudit.saves"), 0);
  await evaluate(button("运行到结束") + ".click()");
  await until(metrics, "真实解释器运行");
  const values = await evaluate("Array.from(" + metrics + ".querySelectorAll('tbody tr'), tr=>[tr.cells[0].textContent,tr.cells[1].textContent])");
  assert.ok(values.some(([name, value]) => name === "结果 result" && value === "28"), JSON.stringify(values));
  assert.equal(await evaluate("window.draftAudit.requests.length"), 1);
  assert.equal(await evaluate("window.draftAudit.saves"), 0);
  console.log("通过 · localhost:3000 草稿预览、明确载入、手动解释执行，1 至 7 的实测和为 28。");
} finally {
  await send("Browser.close").catch(() => chrome.kill());
  await Promise.race([closed, delay(1500)]);
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
}
