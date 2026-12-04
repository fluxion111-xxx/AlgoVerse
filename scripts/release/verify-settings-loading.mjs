import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright-core";
import { docker, waitFor } from "../dev-stack.mjs";

const production = process.argv.includes("--docker");
const name = production ? "docker" : "npm";
const project = `algoverse-settings-${name}-qa`;
const sitePort = production ? 4200 : 3200;
const arloPort = production ? 4288 : 3288;
const site = `http://localhost:${sitePort}`;
const arlo = `http://localhost:${arloPort}`;
const compose = ["compose", "-p", project, "-f", "compose.yaml"];
const pages = ["/", "/knowledge", "/experiments", "/ai-tutor"];
const requestedPage = process.argv.find(arg => arg.startsWith("--page="))?.slice(7);
if (requestedPage !== undefined) assert.ok(pages.includes(requestedPage), "Unknown test page");
assert.equal(docker([...compose, "port", "arlo-gateway", "80"]), `127.0.0.1:${arloPort}`);
if (production) assert.equal(docker([...compose, "port", "site", "3000"]), `127.0.0.1:${sitePort}`);
await waitFor("测试主站", async () => {
  const response = await fetch(site + "/health", { signal: AbortSignal.timeout(4000) });
  return response.ok && (await response.json()).mode === (production ? "production" : "development");
}, 90);

const browser = await chromium.launch({ channel: "chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 930 } });
page.setDefaultTimeout(22000);
// Freeze the browser snapshot during the timed assertions while using the normal CMD dev server.
if (!production) await page.routeWebSocket(/\/_next\/webpack-hmr(?:\?|$)/, () => {});
const report = (path, result) => console.log(`PASS ${name} ${path} ${result}`);
const open = path => page.goto(site + path, { waitUntil: "domcontentloaded" });
const settingsRequest = /\/c\/new\?av_settings=(?:security|general)$/;
const trace = [];
page.on("console", message => { if (message.text().includes("Fast Refresh")) trace.push("Fast Refresh"); });
page.on("framenavigated", frame => {
  if (frame === page.mainFrame() && frame.url().startsWith(site + "/")) trace.push(new URL(frame.url()).pathname);
});
await page.addInitScript(({arloOrigin, siteOrigin}) => {
  window.__settingsMessages = [];
  window.__settingsClicks = [];
  if (location.origin === siteOrigin && location.pathname === "/navigation/account") {
    function note(event) {
      const button = event.target.closest?.(".account-entry button");
      window.__settingsClicks.push([event.type, button?.getAttribute("aria-label") || button?.textContent.trim(), event.target.tagName]);
    }
    document.addEventListener("click", note, true);
    document.addEventListener("pointerdown", note, true);
  }
  window.addEventListener("message", event => {
    const type = event.data?.type;
    if (type === "av-account-ready" || type === "av-account-failed" || type === "av-account-close") {
      window.__settingsMessages.push(type);
    }
  });
  // Simulate an assistant bridge that does not acknowledge the first request.
  if (window !== window.top || location.origin !== arloOrigin || !location.pathname.startsWith("/c/")) return;
  const resumed = "algoverse.settings-qa.resumed";
  let hold = sessionStorage.getItem(resumed) !== "yes";
  window.__releaseResumeSettings = () => { hold = false; sessionStorage.setItem(resumed, "yes"); };
  window.addEventListener("message", event => {
    if (hold && event.origin === siteOrigin && event.data?.type === "av-account-settings" &&
        event.source === document.querySelector("iframe.av-account-frame")?.contentWindow) {
      event.stopImmediatePropagation();
    }
  }, true);
}, {arloOrigin: arlo, siteOrigin: site});
let pendingRoute;
let requests = 0;

async function signIn() {
  const user = "qa" + randomBytes(8).toString("hex");
  const email = user + "@example.invalid";
  const password = randomBytes(24).toString("hex");
  await page.goto(arlo + "/register");
  for (const [field, value] of Object.entries({ name: user, username: user, email, password, confirm_password: password })) {
    await page.locator(`input[name=${field}]`).fill(value);
  }
  const registration = page.waitForResponse(response => response.url() === arlo + "/api/auth/register" && response.request().method() === "POST");
  await page.locator("form button[type=submit]").click();
  const registered = await registration;
  assert.ok(registered.ok(), `测试注册返回 HTTP ${registered.status()}`);
  await page.goto(arlo + "/login");
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(password);
  const login = page.waitForResponse(response => response.url() === arlo + "/api/auth/login" && response.request().method() === "POST");
  await page.locator("form button[type=submit]").click();
  assert.equal((await login).status(), 200);
  assert.equal((await (await page.request.get(site + "/api/identity")).json()).user.email, email);
}

async function releaseRequest(action) {
  await waitFor("截获设置页面请求", () => !!pendingRoute, 5);
  await pendingRoute(action);
}

async function confirmDialog(frame, trigger, tab, native, checkTabs = false) {
  const dialog = frame.getByRole("dialog", { name: "账号管理", exact: true });
  try {
    await dialog.locator(`[role=tabpanel][id$="-content-${tab}"]`).waitFor({ timeout: 12000 });
  } catch (error) {
    const host = await page.locator(".account-settings-host").evaluateAll(nodes => nodes.map(node => node.dataset.ready));
    const tabs = await Promise.all(page.frames().filter(child => child.url().startsWith(arlo + "/c/")).map(child => child.evaluate(() => ({
      title: document.querySelector('[id^="headlessui-dialog-title-"]')?.textContent,
      tabs: [...document.querySelectorAll('[role="tab"][aria-selected="true"]')].map(tab => tab.textContent),
    })).catch(() => null)));
    console.error(`${name} ${new URL(page.url()).pathname} ${tab} 设置窗口状态`, {host,tabs,
      trace: trace.slice(-12), messages: await page.evaluate(() => window.__settingsMessages).catch(() => []),
      retry: await page.locator(".account-entry-settings-error").count()});
    throw error;
  }
  await trigger.locator("xpath=self::*[not(@aria-busy)]").waitFor();
  assert.equal(await frame.getByRole("dialog").count(), 1);
  if (!native) {
    assert.equal(await page.locator(".account-settings-host:popover-open").count(), 1);
    assert.equal(await page.getByRole("dialog").count(), 0);
  }
  if (checkTabs) {
    const required = ["通用", "对话", "语音", "数据与隐私", "账户", "关于"];
    const tabs = await dialog.getByRole("tab").allTextContents();
    assert.deepEqual(tabs.filter(tab => required.includes(tab)), required);
  }
  const close = dialog.getByRole("button", { name: "关闭设置", exact: true });
  assert.equal(await close.count(), 1);
  await close.click();
  await dialog.waitFor({ state: "detached" });
  if (!native) await page.locator(".account-settings-host").waitFor({ state: "detached" });
}

async function confirmPending(scope, trigger, native) {
  const dots = scope.locator(".account-entry-dots");
  const initialBusy = await trigger.getAttribute("aria-busy");
  try {
    await dots.waitFor({ timeout: 4000 });
  } catch (error) {
    console.error(`${name} 加载提示状态`, {initialBusy, dots:await dots.count(),
      retry:await scope.locator(".account-entry-settings-error").count(),
      dialog:await page.getByRole("dialog").count(), trace:trace.slice(-12),
      entry:await trigger.evaluate(node => ({referrer:document.referrer,expanded:node.getAttribute("aria-expanded"), clicks:window.__settingsClicks}))});
    throw error;
  }
  assert.equal(await trigger.getAttribute("aria-busy"), "true");
  assert.equal(await trigger.getAttribute("aria-expanded"), "false");
  assert.equal(await page.locator(".account-settings-host:popover-open").count(), 0);
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(await page.locator("body > [inert]").count(), 0);
  if (native) assert.equal(await page.locator("iframe.av-account-frame").getAttribute("data-expanded"), "false");
  else assert.equal(await page.locator(".account-settings-host").evaluate(node => getComputedStyle(node).pointerEvents), "none");
  // Exercise the click handler even though assistive technology marks the entry as disabled.
  await trigger.evaluate(node => { node.click(); node.click(); });
  assert.equal(await trigger.getAttribute("aria-expanded"), "false");
}

async function clickAssistantControl(control) {
  await control.waitFor();
  // Let Chrome apply the resized cross-origin iframe to its pointer hit-test surface.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const bounds = await control.boundingBox();
  assert.ok(bounds);
  const point = { x:bounds.x + bounds.width/2, y:bounds.y + bounds.height/2 };
  await page.waitForFunction(({x,y}) => document.elementFromPoint(x,y)?.matches("iframe.av-account-frame"), point, {timeout:4000});
  await page.mouse.click(point.x, point.y);
}

try {
  for (const path of [...pages, "/navigation/account"]) await page.request.get(site + path);
  await signIn();
  await page.route(settingsRequest, async route => {
    requests++;
    await new Promise(resolve => {
      pendingRoute = async action => {
        pendingRoute = undefined;
        try {
          if (action === "abort") await route.abort();
          else await route.continue();
        } finally {
          resolve();
        }
      };
    });
  });

  for (const path of requestedPage ? [requestedPage] : pages) {
    trace.length = 0;
    const native = path === "/ai-tutor";
    await open(path);
    if (native) await page.waitForURL(url => url.origin === arlo && url.pathname.startsWith("/c/"));
    const url = page.url();
    const scope = native ? page.frameLocator("iframe.av-account-frame") : page.locator(".av-header");
    const trigger = scope.getByRole("button", { name: "个人中心", exact: true });
    const frame = native ? page : page.frameLocator(".account-settings-frame[data-ready=true]");
    const menu = scope.locator(".account-entry-dropdown");
    async function select(label) {
      await trigger.click();
      if (native) await page.locator('iframe.av-account-frame[data-expanded="true"]').waitFor();
      assert.deepEqual(await menu.getByRole("button").allTextContents(), ["账号与安全", "个人设置", "退出登录"]);
      const option = menu.getByRole("button", { name: label, exact: true });
      if (native) await clickAssistantControl(option);
      else await option.click();
    }

    if (path === "/knowledge") await page.getByRole("button", { name: "下一门课程" }).waitFor();
    if (native) {
      await page.getByTestId("nav-user").waitFor();
      await page.waitForFunction(() => typeof window.__releaseResumeSettings === "function");
    }
    const normalCount = requests;
    await select("账号与安全");
    await confirmPending(scope, trigger, native);
    if (path === "/knowledge") {
      const play = page.locator(".orbit-play-control");
      if (await play.getAttribute("aria-pressed") === "false") await play.click();
      const course = await page.locator(".orbit-selection h2").innerText();
      await page.getByRole("button", { name: "下一门课程" }).click();
      await page.waitForFunction(previous => document.querySelector(".orbit-selection h2").textContent !== previous, course);
      await play.click();
      assert.equal(await play.getAttribute("aria-pressed"), "false");
      assert.equal(await trigger.getAttribute("aria-busy"), "true");
    }

    if (native) {
      const retry = scope.getByRole("button", { name: "重试", exact: true });
      await retry.waitFor();
      assert.equal(await scope.locator(".account-entry-settings-error").getByRole("alert").innerText(), "设置加载失败");
      assert.equal(await page.getByRole("dialog").count(), 0);
      await page.evaluate(() => window.__releaseResumeSettings());
      await page.locator('iframe.av-account-frame[data-settings-error="true"]').waitFor();
      await clickAssistantControl(retry);
      await confirmDialog(frame, trigger, "account", true);
      await select("个人设置");
      await confirmDialog(frame, trigger, "general", true, true);
    } else {
      await releaseRequest("continue");
      assert.equal(requests, normalCount + 1);
      await confirmDialog(frame, trigger, "account", false);
      const failureCount = requests;
      await select("个人设置");
      await confirmPending(scope, trigger, false);
      await releaseRequest("abort");
      const retry = scope.getByRole("button", { name: "重试", exact: true });
      await retry.waitFor();
      assert.equal(await scope.locator(".account-entry-settings-error").getByRole("alert").innerText(), "设置加载失败");
      assert.equal(await page.locator(".account-settings-host").count(), 0);
      assert.equal(requests, failureCount + 1);
      await retry.click();
      await releaseRequest("continue");
      assert.equal(requests, failureCount + 2);
      await confirmDialog(frame, trigger, "general", false, path === "/knowledge");
    }
    assert.equal(await scope.locator(".account-entry-dots, .account-entry-settings-error").count(), 0);
    if (native) {
      const after = new URL(page.url());
      const before = new URL(url);
      assert.equal(after.origin + after.pathname, before.origin + before.pathname);
    } else {
      assert.equal(page.url(), url);
    }
    report(path, "两个设置入口、非阻塞加载、超时和手动重试");
  }
} finally {
  if (pendingRoute) await pendingRoute("abort").catch(() => {});
  await browser.close();
}
