import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const origin = "http://localhost:3000";
const chrome = await chromium.launch({ channel: "chrome", headless: true });
const checks = {
  async systems(f) {
    const rows = await f.locator("#statsBody tr").count();
    await f.locator("#addRowBtn").click();
    await f.locator("tbody input").last().fill("4");
    await f.locator("#runBtn").click();
    assert.ok((await f.locator("#statsBody tr").count()) > rows);
    return "添加进程、改参数、重新计算甘特图与进程指标";
  },
  async structures(f) {
    const insert = f.locator("#algorithmSpecificControls input").first();
    await insert.fill("42");
    await f.getByRole("button", { name: "Insert", exact: true }).click();
    await f.waitForFunction(() =>
      JSON.stringify(
        currentAlgorithm.treeRoot?.data ?? currentAlgorithm.root?.data ?? "",
      ).includes("42"),
    );
    await f.locator("#algorithmSelector").selectOption("Tree.AVL");
    await f.waitForFunction(
      () => new URL(location.href).searchParams.get("algorithm") === "Tree.AVL",
    );
    return "在 BST 插入 42，再切换 AVL 树";
  },
  async events(f, p) {
    await f.waitForFunction(() =>
      state.current.servers.some((s) => s.state === "leader"),
    );
    const length = () =>
      f.evaluate(() =>
        Math.max(...state.current.servers.map((s) => s.log.length)),
      );
    const initial = await length();
    await f
      .locator("#servers")
      .click({ position: { x: 2, y: 2 }, force: true });
    await p.keyboard.press("c");
    await f.waitForFunction(
      (n) => Math.max(...state.current.servers.map((s) => s.log.length)) > n,
      initial,
    );
    return "五节点选主，提交客户端请求，日志长度增加";
  },
  async git(f, p) {
    const field = f.locator("#commandTextField");
    for (const b of await f
      .getByRole("button", { name: "OK", exact: true })
      .all())
      if (await b.isVisible()) await b.click();
    await field.fill("git commit");
    await field.press("Enter");
    await f.waitForFunction(() => document.body.innerText.includes("C2"));
    await field.fill("levels");
    await field.press("Enter");
    await f.locator(".levelIcon").first().waitFor({ state: "visible" });
    return "执行提交，在可视图中出现 C2，打开原生关卡选择";
  },
  async circuits(f, p) {
    await f.getByRole("button", { name: "Input", exact: true }).first().click();
    const el = f.locator("#Input");
    await el.waitFor({ state: "visible" });
    await el.click();
    await el.hover();
    const src = await el.boundingBox();
    const canvas = await f.locator("#simulationArea").boundingBox();
    const x = canvas.x + canvas.width * 0.46,
      y = canvas.y + canvas.height * 0.42;
    await p.mouse.move(src.x + src.width / 2, src.y + src.height / 2);
    await p.mouse.down();
    await p.mouse.move(x, y, { steps: 9 });
    await p.mouse.up();
    await f.waitForFunction(() => window.globalScope.Input?.length > 0);
    const before = await f.evaluate(() => window.globalScope.Input[0].state);
    const guide = f.getByText("Close", { exact: true });
    if (await guide.last().isVisible()) await guide.last().click();
    const pin = await f.evaluate(() => {
      const i = globalScope.Input[0];
      return {
        x: i.x * globalScope.scale + globalScope.ox,
        y: i.y * globalScope.scale + globalScope.oy,
      };
    });
    await f.locator("#simulationArea").click({ position: pin, delay: 180 });
    await f.waitForFunction(
      (v) => window.globalScope.Input[0].output1.value !== v,
      before,
    );
    await f.getByText("Project", { exact: true }).first().hover();
    await f.getByText("Export as File", { exact: true }).first().click();
    await f.waitForFunction(
      () =>
        document.querySelector(".export-error") ||
        document
          .querySelector("#export-code-window-div")
          ?.innerText.includes("circuits"),
    );
    assert.equal(
      await f
        .locator(".export-error")
        .allTextContents()
        .then((xs) => xs.join(" ")),
      "",
    );
    const downloaded = p.waitForEvent("download");
    await f.getByText("Download Circuit", { exact: true }).first().click();
    const file = await downloaded;
    assert.match(file.suggestedFilename(), /\.cv$/);
    const saved = JSON.parse(await readFile(await file.path(), "utf8"));
    assert.ok(
      JSON.stringify(saved).includes("Input"),
      "exported circuit must contain the placed input",
    );
    return "从元件箱拖入输入端，切换信号并读取电路对象状态，导出 .cv 工程";
  },
  async networks(f, p) {
    await f.getByTestId("labs").click();
    const cards = f.locator(".lab-card");
    const n = await cards.count();
    assert.ok(n > 10);
    await cards.first().click();
    await f.getByTestId("lab-collapse").click();
    await f.getByTestId("canvas").dblclick({ position: { x: 140, y: 300 } });
    await f.getByTestId("tab-terminal").click();
    await f.getByTestId("terminal-in").fill("ping -c 2 192.168.1.20");
    await f.getByTestId("terminal-in").press("Enter");
    await f.getByTestId("popup-close").click();
    await f.getByTestId("btn-turbo").click();
    await f.waitForFunction(() =>
      window.__netsim
        .get()
        .st.scenario.results.some((r) => r.id === "ping" && r.pass),
    );
    await f.getByTestId("labs").click();
    await f.locator(".lab-card").nth(1).click();
    await f.waitForFunction(
      () => window.__netsim.get().st.scenario.id !== "gs-first-ping",
    );
    const download = p.waitForEvent("download");
    await f.locator(".av-native-more summary").click();
    await f.locator('[data-workbench-action="btn-save"]').click();
    const file = await (await download).path();
    const session = JSON.parse(await readFile(file, "utf8"));
    assert.equal(session.format, "netsim-session");
    await f.getByTestId("btn-new").click();
    await f.locator("dialog[open] button[value=cancel]").click();
    assert.ok(
      await f.evaluate(
        () => Object.keys(window.__netsim.get().st.nodes).length >= 2,
      ),
    );
    assert.ok(Object.values(session.state.nodes).length >= 2);
    return n + " 个上游关卡，模拟局域网收到 ICMP 应答，通过关卡检查并切换场景";
  },
  async database(f, p) {
    const input = p.locator(".cm-content");
    await input.waitFor({ timeout: 45000 });
    await input.fill("\\d orders");
    await input.press("Enter");
    await p.locator(".PGliteRepl-table-row-count").first().waitFor();
    await p.getByText("is_nullable", { exact: true }).first().waitFor();
    await input.fill("SELECT invalid_identifier FROM orders;");
    await input.press("Enter");
    await p.locator(".PGliteRepl-error").last().waitFor();
    await input.fill(
      "SELECT COUNT(*) AS n FROM orders WHERE discount IS NULL;",
    );
    await input.press("Enter");
    await p.getByText("2400", { exact: true }).first().waitFor();
    await input.fill("EXPLAIN ANALYZE SELECT id FROM orders WHERE bucket = 1;");
    await input.press("Enter");
    await p.getByText("保存最近的查询计划").waitFor();
    await tutor(p, f, "database");
    await p.getByText("保存最近的查询计划").click();
    const workbench = p.url();
    await p.getByRole("link", { name: "查看记录与诊断" }).click();
    const evidence = p.frameLocator(".workbench-panel iframe");
    await evidence.getByText("保存的输入与轨迹").click();
    await evidence
      .locator("#run-results td")
      .filter({ hasText: /Seq Scan/ })
      .first()
      .waitFor();
    assert.equal(p.url(), workbench);
    return "PostgreSQL 返回 2400，执行 EXPLAIN 后保存并回读真实执行计划";
  },
};
const probes = {
  circuits: ["#Input", "", ""],
  database: ['[data-testid="reset-repl"]', "重开会话", "Restart session"],
  git: ["html", "zh", "en"],
  events: ["#modal-help h4", "快捷键", "Keyboard shortcuts"],
  structures: ["header h1", "数据结构可视化", "Data Structure Visualizations"],
  systems: ["#runBtn", "运行调度", "Run Simulation"],
  networks: ["[data-testid=labs]", "实验课程", "Labs"],
};
async function languagePicker(page) {
  const picker = page.getByLabel("Language / 语言");
  if (!(await picker.isVisible())) await page.locator("[data-workbench-active] [data-room-settings]").click();
  return picker;
}
async function language(page, frame, name, lang) {
  await (await languagePicker(page)).selectOption(lang);
  await page.keyboard.press("Escape");
  const [selector, zh, en] = probes[name];
  if (name === "circuits") {
    await frame.waitForFunction(
      (expected) =>
        Array.from(document.querySelectorAll("button")).some(
          (el) => el.textContent.trim() === expected,
        ),
      lang === "en" ? "Input" : "输入",
    );
  } else if (name === "git") {
    await frame.waitForFunction(
      (l) =>
        window.LocaleStore?.getLocale() === (l === "en" ? "en_US" : "zh_CN"),
      lang,
    );
  } else {
    await frame.waitForFunction(
      ([sel, word]) => {
        const el = document.querySelector(sel);
        return el && (el.textContent + " " + el.title).includes(word);
      },
      [selector, lang === "en" ? en : zh],
    );
  }
}
async function tutor(page, frame, name) {
  await language(page, frame, name, "en");
  await page.getByRole("button", { name: "AI tutor", exact: true }).click();
  await page.getByText("Current observation", { exact: true }).click();
  await page.getByRole("button", { name: "Refresh observation" }).click();
  const pre = page.locator("[data-observation]");
  await page.waitForFunction(() =>
    document
      .querySelector("[data-observation]")
      ?.textContent.trim()
      .startsWith("{"),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  const fits = await page.locator("#room-tutor").evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return (
      rect.left >= 0 &&
      rect.right <= innerWidth + 1 &&
      el.scrollWidth <= el.clientWidth + 2
    );
  });
  assert.ok(fits, name + " tutor overflows a narrow viewport");
  await page.setViewportSize({ width: 1440, height: 960 });
  const fields = JSON.parse(await pre.innerText());
  const required = {
    circuits: "signals",
    database: "lastSql",
    events: "servers",
    systems: "stats",
    git: "graph",
    structures: "algorithm",
    networks: "scenario",
  }[name];
  assert.ok(fields[required]?.length, name + " missing " + required);
  if (name === "systems")
    assert.ok(JSON.parse(fields.lastRun).processes.length > 0);
  if (name === "git") assert.match(fields.graph, /C2/);
  if (name === "database") assert.match(fields.rows, /Seq Scan/);
  await page.getByRole("button", { name: "Pin baseline" }).click();
  await page.getByText("Baseline captured").waitFor();
  await page.locator("#room-tutor select").selectOption("hypothesis");
  await page
    .locator("#room-tutor textarea")
    .fill("Which measured value supports this hypothesis?");
  const pending = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/experiments/assistant") &&
      r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Send with current data" }).click();
  const response = await pending;
  const sent = response.request().postDataJSON();
  assert.equal(sent.observation.room, name);
  assert.ok(sent.observation.fields[required]?.length);
  assert.ok(sent.baseline.fields[required]?.length);
  assert.equal(
    response.status(),
    401,
    "anonymous CLI test must not invoke a billable provider",
  );
  await page.getByRole("alert").filter({ hasText: "Sign in" }).waitFor();
  await page.getByRole("button", { name: "Close tutor" }).click();
  await language(page, frame, name, "zh");
  return required;
}
async function checkCourseLanguages() {
  const page = await chrome.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    const courses = new Map();
    for (const name of ["programming","learning","compiler","graphics",...Object.keys(checks)]) {
      await page.goto(origin + "/experiments/room/" + name);
      await (await languagePicker(page)).selectOption("en");
      await page.keyboard.press("Escape");
      await page.locator("[data-workspace-switch]").click();
      await page.locator("[data-room-library]").click();
      for (const item of await page
        .locator("a[data-task]")
        .evaluateAll((links) => links.map((a) => [a.dataset.task, a.href])))
        courses.set(...item);
    }
    assert.equal(courses.size, 50);
    for (const [id, href] of courses) {
      await page.goto(href);
      const picker = await languagePicker(page);
      await page.waitForFunction(
        () =>
          document.querySelector("#knowledge-lab")?.lang === "en" &&
          /^[^\u3400-\u9fff]*$/.test(
            document.querySelector("#knowledge-lab h1")?.textContent || "中",
          ),
      );
      const title = await page.locator("#knowledge-lab h1").innerText();
      assert.ok(title.trim(), id);
      await picker.selectOption("zh");
      await page.waitForFunction(() =>
        /[\u3400-\u9fff]/.test(
          document.querySelector("#knowledge-lab h1").textContent,
        ),
      );
      await picker.selectOption("en");
      await page.waitForFunction(
        (t) => document.querySelector("#knowledge-lab h1").textContent === t,
        title,
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS",
      courses.size,
      "个站内课程任务均能从房间打开，英文偏好继承，中英文标题双向切换。",
    );
  } finally {
    await page.close();
  }
}
const only = process.argv.slice(2);
let failed = 0;
try {
  if (only.includes("--courses")) await checkCourseLanguages();
  for (const [name, check] of Object.entries(checks)) {
    if (only.length && !only.includes(name)) continue;
    const page = await chrome.newPage({
      viewport: { width: 1440, height: 960 },
    });
    const missingAssets = new Set();
    page.on("response", (r) => {
      if (
        r.status() >= 400 &&
        new URL(r.url()).pathname.startsWith("/professional/")
      )
        missingAssets.add(r.status() + " " + new URL(r.url()).pathname);
    });
    const runtimeErrors = [];
    page.on("pageerror", (e) =>
      runtimeErrors.push(e.stack?.slice(0, 550) ?? e.message),
    );
    page.setDefaultTimeout(12000);
    page.setDefaultNavigationTimeout(45000);
    try {
      await page.goto(origin + "/experiments/room/" + name + "?mode=explore", {
        waitUntil: "domcontentloaded",
      });
      const topic = await page
        .getByRole("link", { name: "相关知识点" })
        .getAttribute("href");
      assert.ok(topic);
      const reader = await page.request.get(new URL(topic, origin).href);
      assert.ok(
        reader.ok() &&
          new RegExp('href="/experiments/room/' + name + '[/\\?]').test(await reader.text()),
        "阅读页应有对应实验入口",
      );
      let frame = page.mainFrame();
      if (name !== "database") {
        const iframe = page.locator(".professional-room iframe");
        await iframe.waitFor();
        frame = await (await iframe.elementHandle()).contentFrame();
        assert.equal(
          await iframe.getAttribute("sandbox"),
          ["circuits", "graphics", "networks"].includes(name)
            ? "allow-scripts allow-downloads"
            : "allow-scripts",
        );
      }
      await language(page, frame, name, "zh");
      if (["structures", "circuits"].includes(name))
        await language(page, frame, name, "en");
      const result = await check(frame, page);
      if (name !== "database") await tutor(page, frame, name);
      if (name === "database") {
        await page.goto(origin + "/experiments/room/database?mode=explore");
        await page.locator("[data-db-graph]").waitFor();
        await page.locator(".db-more summary").click();
        await page.getByText("重开会话").click();
        await page.locator("[data-db-graph]").waitFor();
      }
      await (await languagePicker(page)).selectOption("en");
      await page.keyboard.press("Escape");
      await page.reload();
      assert.equal(await (await languagePicker(page)).inputValue(), "en");
      await page.goto(
        origin +
          "/experiments/room/" +
          (name === "systems" ? "events" : "systems"),
      );
      assert.equal(await (await languagePicker(page)).inputValue(), "en");
      assert.deepEqual(runtimeErrors, []);
      assert.deepEqual([...missingAssets], []);
      console.log(
        "PASS",
        name,
        result,
        "/ 现场观测、对照、LibreChat 登录校验、双语及持久化",
      );
    } catch (e) {
      failed++;
      console.error("FAIL", name, e.stack?.slice(0, 850));
    } finally {
      await page.close();
    }
  }
} finally {
  await chrome.close();
}
process.exitCode = failed ? 1 : 0;
