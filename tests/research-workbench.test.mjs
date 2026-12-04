import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { registerHooks } from "node:module";
import { test } from "node:test";

const scope = Symbol.for("algoverse.test.researchCookies");
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { shortCircuit: true, url: "data:text/javascript,export {}" };
    if (specifier === "next/headers") return { shortCircuit: true,
      url: "data:text/javascript,export const cookies=()=>globalThis[Symbol.for('algoverse.test.researchCookies')];export const headers=()=>new Headers();" };
    if (specifier.startsWith("@/")) return next(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    if (specifier.startsWith("./") && !/\.[cm]?[jt]s$/.test(specifier) && context.parentURL?.includes("/src/")) {
      return next(new URL(`${specifier}.ts`, context.parentURL).href, context);
    }
    return next(specifier, context);
  },
});

const { POST } = await import("../src/app/api/experiments/research/route.ts");

test("LibreChat plans are confirmed before native execution, analyzed from stored evidence, and isolated by owner", async t => {
  const previous = process.env.ALGOVERSE_UNIFIED_LOCAL;
  const previousToken = process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN;
  const bridgeToken = randomBytes(32).toString("hex");
  process.env.ALGOVERSE_UNIFIED_LOCAL = "true";
  process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN = bridgeToken;
  t.after(() => {
    delete globalThis[scope];
    if (previous === undefined) delete process.env.ALGOVERSE_UNIFIED_LOCAL;
    else process.env.ALGOVERSE_UNIFIED_LOCAL = previous;
    if (previousToken === undefined) delete process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN;
    else process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN = previousToken;
  });
  const cookies = new Map();
  globalThis[scope] = {
    has: key => cookies.has(key),
    get: key => cookies.has(key) ? { value: cookies.get(key) } : undefined,
    set: (key, value) => cookies.set(key, value),
  };
  const users = { a: { id: "a".repeat(24) }, b: { id: "b".repeat(24) } };
  const records = new Map();
  let nextModelResponse;
  let meteredCalls = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(String(url), "http://127.0.0.1:3087/api/auth/algoverse");
    assert.ok(init.headers['X-Algoverse-Bridge-Token'] === bridgeToken);
    const user = users[/(?:^|;\s*)refreshToken=([^;]+)/.exec(init.headers.Cookie)?.[1]];
    const body = JSON.parse(init.body);
    if (body.action === "session") return Response.json({ user: user ?? null });
    if (body.action === "ai-complete") {
      assert.equal(body.expectedUserId, user.id);
      meteredCalls += 1;
      const output = nextModelResponse(body);
      return Response.json({ text: JSON.stringify(output), model: { endpoint: "DeepSeek", model: "deepseek-flash", label: "阿洛 · DeepSeek Flash" } });
    }
    assert.equal(body.owner, "user." + user.id);
    const prefix = body.owner + ":" + body.namespace + ":";
    const key = prefix + body.key;
    if (body.action === "list") {
      const keys = [...records.keys()].filter(key => key.startsWith(prefix));
      return Response.json(keys.map(key => key.slice(prefix.length) + ".json"));
    }
    if (body.action === "read") return Response.json(records.get(key) ?? null);
    if (body.action === "once") {
      if (!records.has(key)) records.set(key, body.payload);
      // Match the real Mongo bridge, where successful writes return serialized payloads.
      return Response.json(records.get(key));
    }
    if (body.action === "replace") {
      records.set(key, body.payload);
      return new Response(null, { status: 204 });
    }
    assert.fail("Unexpected records action");
  });

  const post = (body) => POST(new Request("https://algoverse.test/api/experiments/research", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language: "zh", confirmAI: true, ...body }),
  }));
  const question = "比较冒泡排序和快速排序在不同规模的比较次数。";
  assert.equal((await post({ action: "plan", question })).status, 401);
  assert.equal(meteredCalls, 0);
  cookies.set("refreshToken", "a");
  assert.equal((await post({ action: "plan", question, confirmAI: false })).status, 400);
  assert.equal(meteredCalls, 0);

  nextModelResponse = ({ task, input }) => {
    assert.equal(task, "experiment_generation");
    assert.equal(input.question, question);
    assert.ok(input.native.tools.some(({ tool }) => tool === "sorting"));
    assert.notEqual(input.courses.find(({ tool }) => tool === "sorting").topics.length, 0);
    return { action: "plan", tool: "sorting", idea: "固定倒序输入，变更规模。", parameters: [
      { goalLabel: "四个倒序元素", values: [4, 3, 2, 1] },
      { goalLabel: "六个倒序元素", values: [6, 5, 4, 3, 2, 1] },
    ] };
  };
  const draftResponse = await post({ action: "plan", question });
  assert.equal(draftResponse.status, 200);
  const { research: draft } = await draftResponse.json();
  assert.equal(draft.phase, "confirm");
  assert.equal(draft.plans.length, 2);
  assert.equal(draft.runs.length, 0);
  assert.ok(![...records.keys()].some(key => key.includes(":runs:")));
  assert.equal((await post({ action: "run", taskId: draft.id, revision: draft.revision + 2 })).status, 409);
  const runBody = { action: "run", taskId: draft.id, revision: draft.revision };
  const resultResponse = await post(runBody);
  assert.equal(resultResponse.status, 200);
  const { research } = await resultResponse.json();
  assert.equal(research.phase, "observe");
  assert.equal(research.runs[0].metrics[0].value, "6 / 6");
  assert.equal(research.runs[1].metrics[0].value, "15 / 15");
  assert.match(research.runs[0].href, /^\/experiments\/room\/structures\/sorting\?runId=/);
  const { research: repeated } = await (await post(runBody)).json();
  assert.deepEqual(repeated.runs.map(run => run.id), research.runs.map(run => run.id));
  assert.equal(meteredCalls, 1);

  nextModelResponse = ({ task, input }) => {
    assert.equal(task, "experiment_comparison");
    assert.equal(input.rounds.length, 2);
    assert.equal(input.rounds[1].evidence.find(row => row.id === "2.comparisons").value, "15 / 15");
    assert.ok(!Object.hasOwn(input, "history"));
    return { idea: "倒序输入的比较数随规模增长。", next: "用同规模随机样本作对照。", citations: ["1.comparisons", "2.comparisons"] };
  };
  const { analysis } = await (await post({ action: "analyze", taskId: research.id, revision: research.revision })).json();
  assert.deepEqual(analysis.evidence.map(row => row.value), ["6 / 6", "15 / 15"]);
  nextModelResponse = () => ({ idea: "虚构结果。", next: "无。", citations: ["1.fake"] });
  assert.equal((await post({ action: "analyze", taskId: research.id, revision: research.revision })).status, 502);

  nextModelResponse = ({ input }) => {
    assert.equal(input.rounds.length, 2);
    assert.deepEqual(input.native.tools.map(({ tool }) => tool), ["sorting"]);
    return { action: "plan", tool: "sorting", idea: "固定规模更改排列。", parameters: [{ goalLabel: "随机输入", values: [3, 1, 4, 2] }] };
  };
  const { research: revised } = await (await post({ action: "plan", taskId: research.id, revision: research.revision, question: "用同规模的随机样本。" })).json();
  assert.equal(revised.id, research.id);
  assert.equal(revised.runs.length, 2);
  assert.deepEqual(revised.plans[0].config.values, [3, 1, 4, 2]);
  cookies.set("refreshToken", "b");
  assert.equal((await post({ action: "run", taskId: revised.id, revision: revised.revision })).status, 404);
  assert.equal(meteredCalls, 4);
});
