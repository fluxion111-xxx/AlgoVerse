import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import arloSite from "../integration/arlo/site.cjs";

const scope = Symbol.for("algoverse.test.agentCookies");
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { shortCircuit: true, url: "data:text/javascript,export {}" };
    if (specifier === "next/headers") return { shortCircuit: true,
      url: "data:text/javascript,export const cookies = () => globalThis[Symbol.for('algoverse.test.agentCookies')]; export const headers = () => new Headers()" };
    if (specifier.startsWith("@/")) return next(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    if (specifier.startsWith("./") && !/\.[cm]?[jt]s$/.test(specifier) && context.parentURL?.includes("/src/")) {
      return next(new URL(`${specifier}.ts`, context.parentURL).href, context);
    }
    return next(specifier, context);
  },
});
const { POST } = await import("../src/app/api/experiments/agent/route.ts");
const historyAPI = await import("../src/app/api/experiments/history/route.ts");
const { POST: diagnosisPOST } = await import("../src/app/api/experiments/runs/[runId]/diagnosis/route.ts");
const { GET: replayGET } = await import("../src/app/api/experiments/runs/[runId]/replay/route.ts");
const { POST: explanationPOST } = await import("../src/app/api/experiments/runs/[runId]/explanation/route.ts");
const { POST: tutorPOST } = await import("../src/app/api/ai/tutor/route.ts");
const { readTutorResponse } = await import("../src/lib/aiHttp.ts");
const connectionAPI = await import("../src/app/api/ai/connection/route.ts");
const { recentAgentTurns } = await import("../src/lib/server/experimentAgent.ts");
const { agentOperationProgress } = await import("../src/lib/experimentAgent.ts");
const { POST: learningPOST } = await import("../src/app/api/ai/learning/route.ts");
const { GET: learningRecordsGET } = await import("../src/app/api/knowledge/learning-records/route.ts");
const { agentPlanningTools, agentTools, compactAgentCatalog, prepareToolCall, recognizeAgentPlan } = await import("../src/lib/server/agentTools.ts");
const { createAIExperimentSession, createWorkbenchSession, confirmExperimentSession, runExperimentSession, getComparableExperimentRuns,
  getActiveAgentTask, getExperimentRun, getExperimentSession, runConfirmedAgentCall, getAgentTask, getTutorHistory, saveAgentTask, saveDiagnosis,
  getLearningProgress, setReadTopic, submitKnowledgeExercise, getDiagnosis, getWorkbenchResume, getWorkbenchView } = await import("../src/lib/server/experimentRecords.ts");
const { learningSuggestion } = await import("../src/lib/learningPath.ts");
const { getExperimentEngine, registeredEngines } = await import("../src/lib/experimentEngines.ts");
const { searchExperimentCatalog } = await import("../src/lib/experimentCatalog.ts");
const { checkRunHypothesis, experimentRunComparison } = await import("../src/lib/experiments/runComparison.ts");
const { experimentQuestions, nextExperimentQuestion } = await import("../src/lib/experimentQuestions.ts");
const { maxCreatorHistory, maxQuestionLength } = await import("../src/lib/experimentCreator.ts");
const { courses } = await import("../src/lib/courses.ts");
const { experimentDomains } = await import("../src/lib/experiments/engine.ts");
const { experimentEvidence } = await import("../src/lib/experiments/evidence.ts");
const { adaptEvidenceRun, citedRunEvidence, compareEvidenceRuns, precedingEvidenceRound, referenceFor, resolveEvidence, verifyRunEvidence } =
  await import("../src/lib/experiments/runEvidence.ts");
const { evidencePositionToken, parseEvidencePosition } = await import("../src/lib/experiments/evidencePosition.ts");
const { keyframeCandidates, keyframeContext } = await import("../src/lib/experiments/keyframeEvidence.ts");
const { explorationBaseline, verifyExplorationChange } = await import("../src/lib/server/experimentExploration.ts");
const { schedulingWaitReport } = await import("../src/lib/experimentAgent.ts");
const { platformQuota } = await import("../src/lib/platformAI.ts");
const model = "Qwen/Qwen3.5-4B";
const key = "sk-agent-fixture-secret-key";
const tool = "cpu-scheduling";
const processes = [{ arrival: 0, burst: 6 }, { arrival: 1, burst: 4 }, { arrival: 2, burst: 3 }];
const call = (policy, quantum) => ({ tool, parameters: { goalLabel: "比较等待时间", policy, quantum, processes } });
const compare = { from: 1, to: 2, metric: "waiting" };
const first = { action: "run", plan: ["跑两组基线", "试新时间片"], observation: "固定进程输入。", evidence: [], calls: [call("fcfs", 2), call("rr", 2)] };

test("the experiment catalog covers every registry entry and filters by linked course subject", () => {
  const catalog = searchExperimentCatalog("", "", 1);
  assert.equal(catalog.total, registeredEngines.length);
  const ids = Array.from({ length: catalog.pages }, (_, index) => searchExperimentCatalog("", "", index + 1).entries).flat();
  assert.equal(new Set(ids.map(item => item.id)).size, registeredEngines.length);
  const sorting = searchExperimentCatalog("ＳＯＲＴＩＮＧ  快速", "", 1).entries.find(item => item.id === "sorting");
  assert.ok(sorting?.topic.topic.experiments.some(item => item.engineId === "sorting"));
  assert.ok(sorting.tags.length);
  const filtered = searchExperimentCatalog("快速", sorting.tags[0].id, 1);
  assert.ok(filtered.entries.some(item => item.id === sorting.id));
  assert.ok(filtered.entries.every(item => item.tags.some(tag => tag.id === filtered.group)));
});

test("multi-round predictions compare real sorting metrics to the same chosen baseline", async () => {
  const engine = getExperimentEngine("sorting");
  const runs = await Promise.all([[1, 2, 3, 4], [4, 3, 2, 1], [1, 3, 2, 4]].map(async (values, index) => {
    const config = engine.configure({ ...engine.preset(), values }, 0);
    return { id: String(index), tool: engine.id, version: engine.version, config, metrics: experimentEvidence(await engine.run(config)) };
  }));
  assert.deepEqual(experimentRunComparison(runs, engine.id, engine.version, true).changes.map(change => change.from), [1, 1]);
  assert.equal(checkRunHypothesis(runs[0], runs[1], "comparisons", 0, "increase").supports, true);
  assert.equal(checkRunHypothesis(runs[0], runs[1], "comparisons", 0, "same").supports, false);
  assert.equal(checkRunHypothesis(runs[0], { ...runs[1], version: engine.version + 1 }, "comparisons", 0, "increase"), null);
});

test("every recommended question matches its domain and produces real evidence through registered tools", () => {
  assert.deepEqual(Object.keys(experimentQuestions), courses.map(({ slug }) => slug));
  assert.deepEqual(Object.entries(experimentDomains), courses.map(({ slug, title }) => [slug, title]));
  const texts = new Set();
  for (const [domain, pool] of Object.entries(experimentQuestions)) {
    assert.ok(pool.length > 1);
    for (const { text, tool, trials } of pool) {
      assert.ok(text.length > 0 && text.length <= maxQuestionLength);
      assert.ok(!texts.has(text), text);
      texts.add(text);
      const engine = getExperimentEngine(tool);
      assert.equal(engine?.domain, domain, text);
      for (const trial of trials) {
        const call = prepareToolCall({ tool, parameters: { goalLabel: engine.creator.title, ...trial } }, 42);
        assert.ok(call, text);
        const result = engine.run(call.config);
        assert.equal("kind" in result ? result.kind : "pathfinding", tool);
        assert.ok(Object.keys(experimentEvidence(result)).length > 0, text);
      }
    }
  }
});

test("question rotation shares a separate cursor for each module and wraps without consecutive repeats", async (t) => {
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  globalThis.window = { sessionStorage: storage };
  t.after(() => { delete globalThis.window; });
  const algorithms = experimentQuestions.algorithms;
  assert.deepEqual(nextExperimentQuestion("algorithms"), { text: algorithms[0].text, lastInRound: false });
  assert.equal(nextExperimentQuestion("ai").text, experimentQuestions.ai[0].text);
  const nextPage = await import("../src/lib/experimentQuestions.ts?next-page");
  assert.equal(nextPage.nextExperimentQuestion("algorithms").text, algorithms[1].text);
  assert.deepEqual(nextExperimentQuestion("algorithms"), { text: algorithms[2].text, lastInRound: true });
  assert.equal(nextExperimentQuestion("algorithms").text, algorithms[0].text);
  globalThis.window = { get sessionStorage() { throw new Error("Storage is disabled"); } };
  assert.equal(nextExperimentQuestion("ai").text, experimentQuestions.ai[1].text);
  globalThis.window = { sessionStorage: { ...storage, setItem() { throw new Error("Storage is read-only"); } } };
  assert.equal(nextExperimentQuestion("ai").text, experimentQuestions.ai[2].text);
  assert.equal(nextExperimentQuestion("ai").text, experimentQuestions.ai[0].text);
});

function pricingPage() {
  const chats = [{ modelName: model, targetModelName: model, status: "normal", currency: "¥", inputPrice: 0, price: 0,
    pricing: [{ specification: "prompt", price: 0 }, { specification: "completion", price: 0 }] }];
  const pricingApiItems = ["input-tokens", "output-tokens"].map((componentCode) => ({
    playgroundName: model, componentCode, realTimePriceCnyUnit: 0,
  }));
  return `<script>self.__next_f.push(${JSON.stringify([1, "4:" + JSON.stringify([["$", "$L", null, { data: { chats, pricingApiItems } }]]) + "\n"])})</script>`;
}

async function setup(t, ip, respond) {
  const previousQuota = globalThis.algoVersePlatformQuota;
  delete globalThis.algoVersePlatformQuota;
  t.after(() => { globalThis.algoVersePlatformQuota = previousQuota; });
  const values = new Map();
  globalThis[scope] = { get: (name) => values.get(name), has: (name) => values.has(name), set: (name, value) => values.set(name, { value }) };
  const dir = await mkdtemp(join(tmpdir(), "algoverse-agent-test-"));
  const environment = { ALGOVERSE_DATA_DIR: dir, PLATFORM_AI_ENABLED: "1", SILICONFLOW_API_KEY: key, NODE_ENV: "test" };
  for (const [name, value] of Object.entries(environment)) {
    const previous = process.env[name];
    t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
    process.env[name] = value;
  }
  t.after(async () => { delete globalThis[scope]; await rm(dir, { recursive: true, force: true }); });
  const upstreamFetch = t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "https://www.siliconflow.cn/pricing") return new Response(pricingPage());
    assert.ok(["https://api.siliconflow.cn/v1/chat/completions", "https://api.deepseek.com/chat/completions"].includes(url));
    assert.equal(init.headers.Authorization, `Bearer ${key}`);
    assert.ok(!init.body.includes(key));
    const upstream = JSON.parse(init.body);
    assert.equal(upstream.model, url.includes("deepseek") ? "deepseek-flash" : model);
    const input = JSON.parse(upstream.messages[1].content);
    const expectedTokens = Object.hasOwn(input, "alreadyTried") ? 1200 : Object.hasOwn(input, "angle") ? 600 : input.observations ? 800
      : Object.hasOwn(input, "question") ? 1100 : Object.hasOwn(input, "message") || input.stage === "plan" ? 1200 : 1000;
    assert.equal(upstream.max_tokens, expectedTokens);
    if (Object.hasOwn(input, "message") && url.includes("deepseek")) {
      assert.equal(input.lastExchange, undefined);
      assert.equal(upstream.messages.length, 2);
    } else if (Object.hasOwn(input, "message")) {
      assert.deepEqual(upstream.messages.slice(2), [
        ...input.conversation.flatMap(({ message, reply }) => [
          { role: "user", content: message }, ...(reply ? [{ role: "assistant", content: reply }] : []),
        ]),
        { role: "user", content: `Resolve the following request using the conversation. Inherit the exact subject and methods when omitted.\n${JSON.stringify({ context: { focus: input.focus, lastExchange: input.lastExchange }, message: input.message })}` },
      ]);
    }
    const output = await respond(input, upstream.messages[0].content, upstream.messages.slice(2));
    if (output instanceof Response) return output;
    return modelReply(JSON.stringify(output));
  });
  async function post(action, task, extra = {}, headers = {}, signal) {
    const response = await POST(new Request("https://algoverse.test/api/experiments/agent", {
      method: "POST", signal,
      headers: { "Content-Type": "application/json", "X-AI-Provider": "siliconflow", "CF-Connecting-IP": ip, ...headers },
      body: JSON.stringify({ action, id: task?.id, revision: task?.revision, ...extra }),
    }));
    const payload = await response.json();
    assert.ok(!JSON.stringify(payload).includes(key));
    return { ...payload, http: response.status,
      ...(response.headers.has("Retry-After") && { retryAfter: Number(response.headers.get("Retry-After")) }) };
  }
  async function ask(question, task, extra = {}, signal) {
    const response = await tutorPOST(new Request("https://algoverse.test/api/ai/tutor", {
      method: "POST", signal,
      headers: { "Content-Type": "application/json", "X-AI-Provider": "siliconflow", "X-AI-Exact-Model": "1", "CF-Connecting-IP": ip },
      body: JSON.stringify({ conversation: true, question, agentId: task?.id, revision: task?.revision, ...extra }),
    }));
    const payload = await response.json();
    assert.ok(!JSON.stringify(payload).includes(key));
    return { ...payload, http: response.status };
  }
  return { post, ask, values, upstreamFetch };
}

function modelReply(content, finishReason = "stop") {
  return Response.json({ model, choices: [{ finish_reason: finishReason, message: { content } }],
    usage: { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110 } });
}

const streamHeaders = { "Content-Type": "application/json", "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-v4-pro" };
const limitQuestion = "极限中的两个重要式子";
function askDeepSeek(payload, stream = true, model = streamHeaders["X-AI-Model"]) {
  return tutorPOST(new Request("https://algoverse.test/api/ai/tutor", {
    method: "POST", headers: { ...streamHeaders, "X-AI-Model": model, Authorization: "Bearer " + key, ...(stream && { Accept: "text/event-stream" }) },
    body: JSON.stringify({ conversation: true, question: limitQuestion, ...payload }),
  }));
}

function deepSeekEvent(delta) {
  return { choices: [{ index: 0, delta, finish_reason: null }] };
}

function deepSeekStream(ctrl) {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({ start(controller) {
    const send = (data) => {
      // One-byte pieces split CRLF, JSON and multibyte CJK text.
      for (const byte of encoder.encode(`data: ${data === "[DONE]" ? data : JSON.stringify(data)}\r\n\r\n`)) controller.enqueue(Uint8Array.of(byte));
    };
    ctrl(send, () => {
      send({ choices: [{ delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110 } });
      send("[DONE]");
      controller.close();
    }, () => controller.close(), (error) => controller.error(error));
  } }), { headers: { "Content-Type": "text/event-stream" } });
}

test("the two important limits stream before completion and save readable formulas once", { timeout: 5000 }, async (t) => {
  const { upstreamFetch } = await setup(t, "192.0.2.56", () => assert.fail("expected SSE"));
  const remainder = Promise.withResolvers();
  upstreamFetch.mock.mockImplementation(async (url, init) => {
    assert.equal(url, "https://api.deepseek.com/chat/completions");
    const sent = JSON.parse(init.body);
    assert.equal(sent.stream, true);
    assert.equal(sent.reasoning_effort, "high");
    assert.equal(sent.response_format, undefined);
    assert.deepEqual(sent.stream_options, { include_usage: true });
    assert.equal(sent.messages.at(-1).content, limitQuestion);
    const input = JSON.parse(sent.messages[1].content);
    assert.ok(input.knowledge.some(({ id }) => id === "function-limit"));
    assert.ok(input.available.length < registeredEngines.length);
    return deepSeekStream((send, finish) => {
      send(deepSeekEvent({ reasoning_content: "不得出现在对话中的内容" }));
      send(deepSeekEvent({ content: '两条公式如下。' }));
      void remainder.promise.then(() => {
        send(deepSeekEvent({ content: String.raw` $\lim_{x\to0}\frac{\sin x}{x}=1$。 $\lim_{x\to\infty}(1+1/x)^x=e$。` }));
        send(deepSeekEvent({ content: '\n[[ALGOVERSE_META]] {"citations":["function-limit"]}' }));
        finish();
      });
    });
  });
  const operationId = randomUUID();
  const { task: draft } = await (await askDeepSeek({ action: "start", operationId })).json();
  const payload = { agentId: draft.id, revision: draft.revision, operationId };
  const response = await askDeepSeek(payload);
  const first = Promise.withResolvers();
  let visible = "";
  const reply = readTutorResponse(response, (delta) => { visible += delta; first.resolve(); });
  try {
    await Promise.race([first.promise, reply.then(() => assert.fail("expected an early delta"))]);
    assert.equal(visible, "两条公式如下。");
    const pending = await getAgentTask(draft.id);
    assert.equal(pending.dialogue.turns.length, 0);
    assert.equal(pending.dialogue.operationId, operationId);
  } finally { remainder.resolve(); }
  const { status, task } = await reply;
  assert.equal(status, "shared");
  const turn = task.dialogue.turns[0];
  assert.equal(task.dialogue.turns.length, 1);
  assert.equal(turn.reply, '两条公式如下。 `lim(x→0) (sin x)/(x)=1`。 `lim(x→∞) (1+1/x)^x=e`。');
  assert.equal(turn.tutor.sources[0].title, "函数极限");
  assert.ok(!visible.includes("不得出现在对话中的内容"));
  assert.ok(!visible.includes("ALGOVERSE_META"));
  const json = await askDeepSeek(payload, false);
  assert.match(json.headers.get("Content-Type"), /application\/json/);
  assert.deepEqual((await json.json()).task, task);
  assert.equal(upstreamFetch.mock.callCount(), 1);
});

test("a disconnected tutor stream can recover its saved reply without calling DeepSeek again", { timeout: 5000 }, async (t) => {
  const { upstreamFetch } = await setup(t, "192.0.2.57", () => assert.fail("expected SSE"));
  const remainder = Promise.withResolvers();
  upstreamFetch.mock.mockImplementation(async () => deepSeekStream((send, finish) => {
    send(deepSeekEvent({ content: '先看第一条。' }));
    void remainder.promise.then(() => {
      send(deepSeekEvent({ content: '再看第二条。' }));
      finish();
    });
  }));
  const operationId = randomUUID();
  const response = await askDeepSeek({ operationId });
  const reader = response.body.getReader();
  try {
    assert.match(new TextDecoder().decode((await reader.read()).value), /ready/);
    assert.match(new TextDecoder().decode((await reader.read()).value), /先看第一条/);
    await reader.cancel();
    const pending = await getAgentTask(operationId);
    assert.ok(pending.dialogue.activeUntil);
  } finally { remainder.resolve(); }
  for (let i = 0; i < 40; i++) {
    if ((await getAgentTask(operationId)).dialogue.turns.length) break;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  const { task } = await (await askDeepSeek({ agentId: operationId, operationId }, false)).json();
  assert.equal(task.dialogue.turns[0].reply, "先看第一条。再看第二条。");
  assert.equal(task.dialogue.turns.length, 1);
  assert.equal(upstreamFetch.mock.callCount(), 1);
});

test("tutor streaming errors never resend or save partial content", async (t) => {
  const { upstreamFetch } = await setup(t, "192.0.2.58", () => assert.fail("expected SSE"));
  const log = t.mock.method(console, "info", () => {});
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  let simulateTimeout = false;
  t.mock.method(AbortSignal, "timeout", (ms) => timeout(simulateTimeout && ms === 55_000 ? 80 : ms));
  const scenarios = [
    { name: "empty", message: /未返回正文/, response: () => deepSeekStream((send, finish) => { send(deepSeekEvent({ content: " " })); finish(); }) },
    { name: "429", code: "upstream_rate_limit", response: () => new Response(null, { status: 429, headers: { "Retry-After": "1" } }) },
    { name: "invalid SSE JSON", message: /格式有误/, response: () => new Response('data: {"choices":\n\n', { headers: { "Content-Type": "text/event-stream" } }) },
    { name: "unexpected EOF", code: "network", response: () => deepSeekStream((send, _, close) => { send(deepSeekEvent({ content: '部分正文' })); close(); }) },
    { name: "timeout", code: "timeout", response: () => deepSeekStream((send) => { send(deepSeekEvent({ content: '部分正文' })); }) },
    { name: "split credential", message: /校验失败/, response: () => deepSeekStream((send, finish) => {
      send(deepSeekEvent({ content: '测试 ' + key.slice(0, 11) }));
      send(deepSeekEvent({ content: key.slice(11) + '。' }));
      finish();
    }) },
  ];
  for (const item of scenarios) {
    simulateTimeout = item.name === "timeout";
    upstreamFetch.mock.mockImplementation(async () => item.response());
    const calls = upstreamFetch.mock.callCount();
    let visible = "";
    const result = await readTutorResponse(await askDeepSeek({ operationId: randomUUID() }), (delta) => { visible += delta; });
    assert.equal(result.status, "error", item.name);
    if (item.code) assert.equal(result.code, item.code, item.name);
    if (item.message) assert.match(result.message, item.message);
    if (item.name === "429") assert.equal(result.task.dialogue.cooldown.status, 429);
    if (item.name === "empty") {
      const entry = log.mock.calls.map(({ arguments: [label, body] }) => label === "AlgoVerse AI" ? JSON.parse(body) : null)
        .find((event) => event?.format === "empty");
      assert.equal(entry.upstreamStatus, 200);
      assert.equal(entry.finishReason, "stop");
      assert.equal(entry.contentChars, 0);
      assert.equal(entry.outputMode, "text");
    }
    if (item.name === "split credential") assert.equal(visible, "测试 ");
    assert.deepEqual(result.task.dialogue.turns, []);
    assert.equal(upstreamFetch.mock.callCount() - calls, 1);
  }
});

test("Flash conversation accepts ordinary text over SSE and JSON, and leaves failed drafts out of assistant history", async (t) => {
  const flash = "deepseek-flash";
  const { upstreamFetch } = await setup(t, "192.0.2.64", () => assert.fail("expected Flash tutor fixture"));
  const samples = [
    { question: "今天心情一般，跟我聊两句。", answer: "愿意聊聊今天发生的事吗？", stream: true },
    { question: "为什么雨后土壤会有一股特殊的气味？", answer: "雨滴落到土壤上，会把其中的气味分子带到空气里。", stream: false },
    { question: "写一个两行的 Python 交换变量示例。", answer: "可以用元组解包。\n\n\x60\x60\x60python\na, b = 1, 2\na, b = b, a\n\x60\x60\x60", stream: true },
    { question: "用通俗语言详细讲讲图书馆如何给新书分类，并比较两种不同的分类方法。", answer: "分类可以按照书的主题。".repeat(200), stream: false },
    { question: "换一个话题，怎么让一封给老师的邮件更礼貌但不啰嗦？", answer: "先说明来意，再用一句话感谢。", stream: true },
    { question: "你记得我刚才问的邮件怎么写吗？", answer: "记得。你想让给老师的邮件礼貌又简洁。", stream: false },
    { question: "给我一个简单的 JSON 数据示例。", answer: '{"city":"南京","open":true}', stream: true },
  ];
  const prior = [];
  let index = 0;
  let task;
  let sendInterrupted = false;
  const failedQuestion = "海水为什么会涨潮？";
  upstreamFetch.mock.mockImplementation(async (_url, init) => {
    const sent = JSON.parse(init.body);
    assert.equal(sent.model, flash);
    assert.equal(sent.response_format, undefined);
    assert.equal(sent.thinking.type, "disabled");
    assert.equal(sent.max_tokens, 1100);
    const history = sent.messages.slice(2, -1);
    assert.ok(history.filter(({ role }) => role === "assistant").every(({ content }) => prior.includes(content)));
    assert.ok(!history.some(({ role, content }) => role === "assistant" && content.includes("未完成的草稿")));
    if (sendInterrupted) {
      assert.equal(sent.messages.at(-1).content, failedQuestion);
      return deepSeekStream((send, _, close) => { send(deepSeekEvent({ content: "未完成的草稿" })); close(); });
    }
    const sample = samples[index];
    assert.equal(sent.messages.at(-1).content, sample.question);
    if (index === 3) assert.ok(history.some(({ role, content }) => role === "user" && content === failedQuestion));
    if (sample.stream) return deepSeekStream((send, finish) => {
      const content = index === 4 ? sample.answer + "\n[[ALGOVERSE_META]] {invalid optional metadata}" : sample.answer;
      send(deepSeekEvent({ content }));
      finish();
    });
    // A valid answer can still be used if the upstream JSON has no usage metadata.
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: sample.answer } }] });
  });
  async function send(question, stream) {
    return readTutorResponse(await askDeepSeek({ question, agentId: task?.id, revision: task?.revision,
      operationId: randomUUID() }, stream, flash), () => {});
  }
  for (const sample of samples) {
    if (index === 3) {
      sendInterrupted = true;
      const failed = await send(failedQuestion, true);
      assert.equal(failed.status, "error");
      assert.equal(failed.code, "network");
      assert.equal(failed.task.dialogue.turns.length, prior.length);
      task = failed.task;
      sendInterrupted = false;
    }
    const result = await send(sample.question, sample.stream);
    assert.equal(result.status, "shared");
    task = result.task;
    assert.equal(task.dialogue.turns.at(-1).reply, sample.answer);
    prior.push(sample.answer);
    index++;
  }
  assert.equal(upstreamFetch.mock.callCount(), samples.length + 1);
  assert.equal(task.dialogue.turns.filter(({ reply }) => reply !== undefined).length, samples.length);
});

test("plain tutor keeps an explicit experiment handoff separate from ordinary streamed text", async (t) => {
  const { upstreamFetch } = await setup(t, "192.0.2.66", () => assert.fail("expected tutor and plan fixtures"));
  upstreamFetch.mock.mockImplementation(async (_url, init) => {
    const sent = JSON.parse(init.body);
    const input = JSON.parse(sent.messages[1].content);
    if (input.stage === "plan") {
      assert.deepEqual(sent.response_format, { type: "json_object" });
      return modelReply(JSON.stringify(sortingPlan));
    }
    assert.equal(sent.response_format, undefined);
    return deepSeekStream((send, finish) => {
      send(deepSeekEvent({ content: "[[ALGOVERSE_" }));
      send(deepSeekEvent({ content: 'PLAN]]\n{"action":"plan","focus":{"topic":"排序","goal":"比较排序的操作次数"}}' }));
      finish();
    });
  });
  const deltas = [];
  const result = await readTutorResponse(await askDeepSeek({ question: "请设计和比较两种排序方法的实验。", operationId: randomUUID() }),
    (delta) => deltas.push(delta));
  assert.equal(result.status, "shared");
  assert.equal(result.task.phase, "confirm");
  assert.ok(result.workbench);
  assert.deepEqual(deltas, []);
  assert.deepEqual(result.task.runs, []);
  assert.equal(upstreamFetch.mock.callCount(), 2);
});

test("an expired tutor operation can be recovered by ID without resending", async (t) => {
  const { upstreamFetch } = await setup(t, "192.0.2.65", () => assert.fail("must not resend an expired operation"));
  const operationId = randomUUID();
  const question = "地铁里的扶梯为什么有的上得慢？";
  const { task: draft } = await (await askDeepSeek({ action: "start", operationId, question }, false)).json();
  const expired = await saveAgentTask(draft, { dialogue: {
    turns: [], requests: 1, pending: question, operationId, activeUntil: Date.now() - 10,
  } });
  const response = await askDeepSeek({ question, agentId: expired.id, revision: expired.revision, operationId });
  const result = await response.json();
  assert.equal(result.status, "error");
  assert.match(result.message, /中断/);
  assert.equal(result.task.revision, expired.revision);
  assert.equal(upstreamFetch.mock.callCount(), 0);
});

for (const surface of ["tutor", "workbench", "analysis"]) {
  test(`${surface} saves an in-flight result after disconnect and reuses it on reconnect`, async (t) => {
    const entered = Promise.withResolvers();
    const result = Promise.withResolvers();
    const { ask, post, upstreamFetch } = await setup(t, "192.0.2.53", () => {
      entered.resolve();
      return result.promise;
    });
    const question = "比较排序方案。";
    const operationId = randomUUID();
    const task = surface === "tutor" ? (await ask(question, undefined, { action: "start", operationId })).task
      : (await post("start", null, { goal: question })).task;
    assert.ok(task);
    const submit = (signal) => surface === "tutor" ? ask(question, task, { operationId }, signal)
      : post(surface === "analysis" ? "decide" : "message", task, { message: question, operationId }, {}, signal);
    const browser = new AbortController();
    const request = submit(browser.signal);
    await entered.promise;
    const modelSignal = upstreamFetch.mock.calls.at(-1).arguments[1].signal;
    browser.abort();
    assert.equal(modelSignal.aborted, false);
    const active = (await submit()).task;
    assert.equal(surface === "analysis" ? active.operationId : active.dialogue.operationId, operationId);
    result.resolve(surface === "tutor" ? { answer: "先固定输入。" } : first);
    assert.equal((await request).http, 200);
    const restored = (await post("status", task)).task;
    if (surface === "analysis") {
      assert.equal(restored.phase, "confirm");
      assert.equal(restored.decisions.length, 1);
    } else {
      assert.equal(restored.dialogue.turns.length, 1);
      assert.equal(restored.dialogue.turns[0].operationId, operationId);
    }
    assert.deepEqual((await submit()).task, restored);
    assert.equal(upstreamFetch.mock.calls.filter(({ arguments: [url] }) => url.includes("chat/completions")).length, 1);
  });
}

test("both pages retry an interrupted transport on the selected free model", async (t) => {
  let attempts = 0;
  const { ask, post, upstreamFetch } = await setup(t, "192.0.2.54", (input) => {
    if (++attempts % 2 === 1) throw new TypeError("socket closed");
    return input.question ? { answer: "先固定输入。" } : { action: "answer", observation: "先固定输入。" };
  });
  const question = "怎么比较排序？";
  assert.equal((await ask(question)).status, "shared");
  const task = (await post("start", null, { goal: question })).task;
  assert.equal((await post("message", task, { message: question })).task.dialogue.turns[0].action, "answer");
  const modelCalls = upstreamFetch.mock.calls.filter(({ arguments: [url] }) => url.includes("chat/completions"));
  assert.equal(modelCalls.length, 4);
  assert.ok(modelCalls.every(({ arguments: [, init] }) => JSON.parse(init.body).model === model));
});

const sortingPlan = { action: "run", plan: ["比较两种排序"], observation: "用同一组数比较。",
  calls: [{ tool: "sorting", parameters: { goalLabel: "比较排序", values: [5, 2, 9, 1] } }] };

test("AI exploration uses a saved Run and adopts the exact validated proposal without executing it", async (t) => {
  const goal = "研究 RR 时间片与等待时间";
  const hypothesis = "时间片缩短后等待时间会变长。";
  const change = { key: "quantum", value: 4, metrics: ["waiting", "turnaround"], purpose: "时间片会影响等待吗？", reason: "检验时间片和等待的关系。" };
  const otherChange = { ...change, value: 1, purpose: "更短时间片会怎样？" };
  let input;
  let output = { suggestions: [change, { ...change, metrics: ["accuracy"] }, otherChange] };
  const { post, upstreamFetch, values } = await setup(t, "192.0.2.119", (payload) => {
    if (payload.alreadyTried) { input = payload; return output; }
    return { action: "run", plan: ["跑 RR 基线"], observation: "固定进程输入。", calls: [call("rr", 2)] };
  });
  const initial = (await post("start", null, { goal })).task;
  const plan = (await post("message", initial, { message: "设计 RR 实验" })).task;
  const task = (await post("approve", plan)).task;
  const [round] = task.runs;
  const saved = await getExperimentRun(round.id);
  const body = { sessionId: round.sessionId, runId: round.id, hypothesis };
  const response = await post("exploration", task, body);
  assert.equal(response.http, 200);
  assert.equal(input.question, goal);
  assert.equal(input.hypothesis, hypothesis);
  assert.deepEqual(input.baseline, { runId: saved.id, config: saved.session.config, metrics: experimentEvidence(saved.results) });
  const [suggestion, alternate] = response.suggestions;
  assert.deepEqual(suggestion.change, change);
  assert.deepEqual(alternate.change, otherChange);
  assert.deepEqual(suggestion.parameter, { label: "时间片", before: 2 });
  assert.deepEqual(Object.fromEntries(suggestion.controls.map(({ key, value }) => [key, value])), { policy: "rr", processes });
  assert.deepEqual(suggestion.metrics.map(({ key, baseline }) => [key, baseline]), change.metrics.map((metric) => [metric, round.metrics[metric]]));
  assert.deepEqual(await getAgentTask(task.id), task);
  output = { suggestions: [change, change] };
  assert.deepEqual((await post("exploration", task, body)).suggestions, [suggestion]);

  const other = (await post("start", null, { goal: "不同的研究" })).task;
  const upstreamCount = upstreamFetch.mock.callCount();
  assert.equal((await post("exploration", other, body)).http, 404);
  assert.equal((await post("exploration", task, { ...body, sessionId: randomUUID() })).http, 404);
  assert.equal((await post("exploration", task, { ...body, hypothesis: key })).http, 400);
  assert.equal((await post("exploration", task, { ...body, hypothesis: "", revision: 0 })).http, 409);
  for (const invalid of [{ ...change, value: 0 }, { ...change, value: 2 }, { ...change, key: "seed" }, { ...change, metrics: ["accuracy"] }]) {
    assert.equal((await post("adopt-exploration", task, { ...body, change: invalid })).http, 422);
  }
  assert.equal(upstreamFetch.mock.callCount(), upstreamCount);
  const adopt = { ...body, change: suggestion.change, operationId: randomUUID() };
  const draft = (await post("adopt-exploration", task, adopt)).task;
  assert.equal(draft.phase, "confirm");
  assert.equal(draft.autoContinue, false);
  assert.deepEqual(draft.runs, [round]);
  assert.deepEqual(draft.dialogue, task.dialogue);
  assert.deepEqual(draft.pending[0].config, { ...saved.session.config, quantum: 4 });
  assert.equal(await getExperimentRun(draft.pending[0].id), null);
  assert.deepEqual((await post("adopt-exploration", task, adopt)).task, draft);
  assert.equal((await post("adopt-exploration", draft, { ...adopt, operationId: randomUUID() })).http, 409);
  assert.equal(upstreamFetch.mock.callCount(), upstreamCount);

  const approved = (await post("approve", draft)).task;
  const nextRun = await getExperimentRun(approved.runs[1].id);
  assert.deepEqual(nextRun.session.config, draft.pending[0].config);
  assert.deepEqual(await getExperimentRun(round.id), saved);
  assert.equal((await post("exploration", approved, body)).http, 409);
  assert.equal((await post("adopt-exploration", approved, { ...adopt, operationId: randomUUID(), runId: nextRun.id,
    sessionId: nextRun.session.id, change: { ...change, value: 2 } })).http, 422);

  output = { suggestions: [] };
  assert.deepEqual((await post("exploration", approved, { ...body, runId: nextRun.id, sessionId: nextRun.session.id })).suggestions, []);
  assert.ok(input.alreadyTried.some(({ quantum }) => quantum === 2));
  values.clear();
  assert.equal((await post("exploration", approved, { ...body, runId: nextRun.id, sessionId: nextRun.session.id })).http, 404);
});

test("exploration validates real KNN metrics, sorting inputs and custom pathfinding fields", async (t) => {
  const reason = "检查输入变化的影响。";
  const { post } = await setup(t, "192.0.2.120", () => ({ suggestions: [
    { key: "k", value: 4, metrics: ["accuracy"], purpose: "准确率会提高吗？", reason },
  ] }));
  const knn = await saveEvidenceTrial(getExperimentEngine("knn-classification"));
  const knnContext = await explorationBaseline(null, knn);
  const k = knn.session.config.k === 1 ? 2 : 1;
  assert.ok(verifyExplorationChange(knnContext, { key: "k", value: k, metrics: ["prediction", "votes"], purpose: "投票会变吗？", reason }));
  assert.equal((await post("exploration", null, { runId: knn.id, sessionId: knn.session.id, hypothesis: "" })).http, 502);

  const sorting = await saveEvidenceTrial(getExperimentEngine("sorting"));
  const sortContext = await explorationBaseline(null, sorting);
  const values = [4, 3, 2, 1];
  const valid = verifyExplorationChange(sortContext, { key: "values", value: values, metrics: ["comparisons", "swaps"], purpose: "逆序会多比几次？", reason });
  assert.deepEqual(valid?.config, { ...sorting.session.config, values });
  assert.equal(verifyExplorationChange(sortContext, { key: "values", value: values, metrics: ["elapsedMs"], purpose: "排序会更快吗？", reason }), null);

  const pathfinding = await saveEvidenceTrial(getExperimentEngine("pathfinding"));
  const mapContext = await explorationBaseline(null, pathfinding);
  const { walls } = pathfinding.session.config;
  assert.ok(verifyExplorationChange(mapContext, { key: "walls", value: [], metrics: ["visited"], purpose: "少了障碍会怎样？", reason }));
  assert.equal(verifyExplorationChange(mapContext, { key: "walls", value: [...walls].reverse(), metrics: ["visited"], purpose: "访问量会变吗？", reason }), null);
});

test("retrying an acknowledged instruction returns the saved turn without another model call", async (t) => {
  const { post, upstreamFetch } = await setup(t, "192.0.2.85", () => ({ action: "answer", observation: "已记下。" }));
  const task = (await post("start", null, { goal: "讨论排序" })).task;
  const body = { message: "你好", operationId: randomUUID() };
  const first = await post("message", task, body);
  assert.equal(first.http, 200);
  const calls = upstreamFetch.mock.callCount();
  const replay = await post("message", task, body);
  assert.equal(replay.http, 200);
  assert.deepEqual(replay.task, first.task);
  assert.equal(upstreamFetch.mock.callCount(), calls);
});

test("an expired approval can recover its saved Run at the step limit", async (t) => {
  const { post } = await setup(t, "192.0.2.86", () => sortingPlan);
  const draft = (await post("start", null, { goal: "比较排序" })).task;
  const planned = (await post("message", draft, { message: "比较排序" })).task;
  const running = await saveAgentTask(planned, { phase: "running", leaseUntil: Date.now() - 1, steps: 12 });
  const saved = await runConfirmedAgentCall(running, running.pending[0].id);
  assert.ok(saved);
  const result = await post("approve", running);
  assert.equal(result.task.phase, "observe");
  assert.equal(result.task.steps, 12);
  assert.deepEqual(result.task.runs.map(({ id }) => id), [saved.id]);
  assert.equal((await getExperimentRun(saved.id)).completedAt, saved.completedAt);
});

test("BYOK settings drive Tutor and real workbench runs for current and legacy providers across retries", async (t) => {
  const now = Date.now();
  t.mock.method(Date, "now", () => now);
  const limits = globalThis.algoVerseAILimits;
  delete globalThis.algoVerseAILimits;
  t.after(() => { globalThis.algoVerseAILimits = limits; });
  const { post, upstreamFetch, values } = await setup(t, "192.0.2.87", () => assert.fail("use personal fixtures"));
  delete process.env.PLATFORM_AI_ENABLED;
  const profiles = [
    { provider: "deepseek", model: "deepseek-flash", endpoint: "api.deepseek.com", key: "sk-byok-integration-deepseek" },
    { provider: "qwen", model: "qwen3.8-flash", endpoint: "dashscope-intl.aliyuncs.com", key: "sk-byok-integration-qwen",
      region: "ap-southeast-1" },
    { provider: "qianwen", model: "qwen3.7-plus", endpoint: "maas.qianwenaiapi.com", key: "sk-ws-byok-integration-qianwen" },
  ];
  const calls = [];
  let interrupted = false;
  upstreamFetch.mock.mockImplementation(async (endpoint, init) => {
    const profile = profiles.find((entry) => new URL(endpoint).hostname === entry.endpoint);
    assert.ok(profile && init.headers.Authorization === `Bearer ${profile.key}`);
    const body = JSON.parse(init.body);
    assert.equal(body.model, profile.model);
    assert.ok(!init.body.includes(profile.key));
    const input = JSON.parse(body.messages[1].content);
    calls.push({ model: body.model, input, body });
    if (profile.provider === "qianwen" && input.message?.includes("解释实测") && !interrupted) {
      interrupted = true;
      throw new TypeError("socket closed");
    }
    const output = input === "连接测试" ? { ok: true }
      : input.stage === "plan" ? sortingPlan
      : input.message?.includes("解释实测") ? { action: "explain", observation: "收到实测。", evidence: ["r1-r1-comparisons"] }
      : input.message ? { action: "plan", focus: { topic: "排序", goal: "比较操作次数" } }
      : { answer: `${body.model} 已回复。`, citations: [] };
    return Response.json({ model: body.model, choices: [{ finish_reason: "stop", message: { content: JSON.stringify(output) } }],
      usage: { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110 } });
  });

  let cookie = "";
  let tutorTask;
  for (const { provider, model, region, key } of profiles) {
    const modelHeaders = { "Content-Type": "application/json", "X-AI-Provider": provider, "X-AI-Model": model,
      ...(region && { "X-AI-Region": region }) };
    const saved = await connectionAPI.POST(new Request("https://algoverse.test/api/ai/connection", {
      method: "POST", body: "{}", headers: { ...modelHeaders, Cookie: cookie, "X-AI-Save-Credential": "1", Authorization: `Bearer ${key}` },
    }));
    assert.equal(saved.status, 200);
    cookie = saved.headers.get("Set-Cookie").split(";")[0];
    const publicConfig = await connectionAPI.GET(new Request("https://algoverse.test/api/ai/connection", { headers: { Cookie: cookie } })).json();
    assert.equal(publicConfig.platformConfigured, false);
    const selected = { ...modelHeaders, Cookie: cookie, "X-AI-Credential-Version": publicConfig.providers[provider].credentialVersion };
    const question = "讲一下排序的操作次数。";
    const ask = async (payload) => (await tutorPOST(new Request("https://algoverse.test/api/ai/tutor", {
      method: "POST", headers: selected, body: JSON.stringify({ conversation: true, ...payload }),
    }))).json();
    if (!tutorTask) {
      const initialOperation = randomUUID();
      const before = calls.length;
      tutorTask = (await ask({ action: "start", question, operationId: initialOperation })).task;
      assert.equal(tutorTask.id, initialOperation);
      assert.equal(calls.length, before);
      assert.ok(values.get("algoverse_visitor"));
    }
    const prompts = provider === "deepseek"
      ? [question, ...Array.from({ length: 19 }, (_, index) => `再举第 ${index + 1} 个例子。`)]
      : [question, "再举一个例子。"];
    for (const prompt of prompts) {
      const body = { question: prompt, agentId: tutorTask.id, revision: tutorTask.revision, operationId: randomUUID() };
      const result = await ask(body);
      assert.equal(result.status, "shared");
      const sent = calls.at(-1);
      if (provider === "deepseek") {
        assert.equal(sent.input.question, undefined);
        const prior = tutorTask.dialogue?.turns.slice(-maxCreatorHistory) ?? [];
        assert.deepEqual(sent.body.messages.slice(2).map(({ role, content }) => [role, content]),
          [...prior.flatMap(({ message, reply }) => [["user", message], ["assistant", reply]]), ["user", prompt]]);
        if (prompt === prompts.at(-1)) {
          const [system, inputMessage, ...dialogue] = sent.body.messages;
          const before = { ...sent.body, messages: [system, { ...inputMessage, content: JSON.stringify({ question: prompt, ...sent.input }) }, ...dialogue] };
          const bytes = (value) => Buffer.byteLength(JSON.stringify(value));
          t.diagnostic(`Tutor round 20: ${bytes(before)} -> ${bytes(sent.body)} UTF-8 bytes`);
        }
      }
      const before = calls.length;
      assert.equal((await ask(body)).task.revision, result.task.revision);
      assert.equal(calls.length, before);
      tutorTask = result.task;
      assert.equal(tutorTask.dialogue.turns.at(-1).model, model);
    }

    const draft = (await post("start", null, { goal: "比较冒泡和快排", operationId: randomUUID() })).task;
    const before = calls.length;
    const oldRequest = await post("message", draft, { message: "比较冒泡和快排" });
    assert.equal(oldRequest.http, 503);
    assert.match(oldRequest.message, /平台服务暂不可用/);
    assert.equal(calls.length, before);
    const planned = (await post("message", draft, { message: "比较冒泡和快排", operationId: randomUUID() }, selected)).task;
    assert.equal(planned.phase, "confirm");
    assert.equal(planned.dialogue.turns.at(-1).model, model);
    assert.equal(await getExperimentRun(planned.pending[0].id), null);
    const attempts = await Promise.all([post("approve", planned), post("approve", planned)]);
    assert.deepEqual(attempts.map(({ http }) => http).sort(), [200, 409]);
    const completed = (await post("status", planned)).task;
    assert.equal(completed.runs.length, 1);
    const run = await getExperimentRun(completed.runs[0].id);
    assert.deepEqual(run.results.bubble.sorted, [1, 2, 5, 9]);
    const analyzed = (await post("message", completed, { message: "解释实测", selectedRunId: run.id, operationId: randomUUID() }, selected)).task;
    assert.deepEqual(analyzed.runs.map(({ id }) => id), [run.id]);
    assert.equal(analyzed.dialogue.turns.at(-1).action, "explain");
    assert.equal(calls.at(-1).input.selectedRound, 1);
    const sent = calls.at(-1);
    if (provider === "deepseek") {
      assert.equal(sent.body.messages.length, 2);
      assert.equal(sent.input.conversation.at(-1).message, "比较冒泡和快排");
      const [system, inputMessage] = sent.body.messages;
      const { conversation, focus, message } = sent.input;
      const lastExchange = conversation.at(-1);
      const before = { ...sent.body, messages: [system, { ...inputMessage, content: JSON.stringify({ ...sent.input, lastExchange }) },
        ...conversation.flatMap(({ message, reply }) => [{ role: "user", content: message }, ...(reply ? [{ role: "assistant", content: reply }] : [])]),
        { role: "user", content: `Resolve the following request using the conversation. Inherit the exact subject and methods when omitted.\n${JSON.stringify({ context: { focus, lastExchange }, message })}` }] };
      const bytes = (value) => Buffer.byteLength(JSON.stringify(value));
      t.diagnostic(`Workbench intent with history: ${bytes(before)} -> ${bytes(sent.body)} UTF-8 bytes`);
    } else assert.ok(sent.body.messages.some(({ role }) => role === "assistant"));
    assert.equal(analyzed.dialogue.turns.at(-1).model, model);
  }
  assert.equal(interrupted, true);
  assert.equal(calls.filter(({ model, input }) => model === "qwen3.7-plus" && input.message?.includes("解释实测")).length, 2);
  assert.deepEqual(tutorTask.dialogue.turns.map((turn) => turn.model),
    [...Array(20).fill("deepseek-flash"), "qwen3.8-flash", "qwen3.8-flash", "qwen3.7-plus", "qwen3.7-plus"]);
});

test("a long conversation keeps recent full turns within the model context budget", () => {
  const turns = Array.from({ length: 10 }, (_, index) => ({
    message: `第${index}问`, reply: "答".repeat(4700), action: "answer", model: "test", evidence: [],
  }));
  const bounded = recentAgentTurns(turns, 10);
  assert.ok(bounded.length < turns.length);
  assert.equal(bounded.at(-1), turns.at(-1));
  assert.equal(turns.length, 10);
  assert.equal(turns[0].reply.length, 4700);
});

function historyRequest(method, body) {
  return historyAPI[method](new Request("https://algoverse.test/api/experiments/history", {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }));
}

test("workbench history restores separate researches, approved runs, pending plans, and Agent context", async (t) => {
  const questionA = "研究甲：比较排序的交换次数。";
  const questionB = "研究乙：用另一个数组比较排序。";
  const hypothesis = "我猜快排交换更少。";
  const followup = "刚才的比较用了哪些数？";
  const { post } = await setup(t, "192.0.2.92", (input) => {
    if (input.message === questionB) return { ...sortingPlan, calls: [{ tool: "sorting", parameters: {
      goalLabel: "研究乙的排序", values: [8, 3, 4],
    } }] };
    if (input.message === followup) {
      assert.ok(input.conversation[0].message.startsWith(questionA));
      assert.deepEqual(input.runs[0].config.values, [5, 2, 9, 1]);
      return { action: "answer", observation: "用的是研究甲的四个数。" };
    }
    return sortingPlan;
  });
  const { id: a } = await (await historyRequest("POST", { question: questionA })).json();
  assert.equal((await historyRequest("PUT", { id: a, focus: "idea", hypothesis })).status, 200);
  assert.equal((await getWorkbenchView(a)).hypothesis, hypothesis);
  let taskA = (await post("start", null, { sessionId: a, goal: questionA })).task;
  assert.equal(taskA.id, a);
  taskA = (await post("message", taskA, { message: questionA + "\n我的猜想：" + hypothesis })).task;
  const pendingA = taskA.pending[0];
  assert.equal((await post("start", null, { sessionId: a, goal: "重复提交" })).task.revision, taskA.revision);
  assert.equal((await post("status", taskA)).task.phase, "confirm");
  assert.equal(await getExperimentRun(pendingA.id), null);
  taskA = (await post("approve", taskA)).task;
  const run = await getExperimentRun(pendingA.id);
  const diagnosis = { runId: run.id, model, promptVersion: 5, createdAt: run.completedAt,
    conclusion: "实测结论", explanation: "结合排序轨迹。", suggestion: "固定输入。", evidence: ["comparisons"] };
  await saveDiagnosis(diagnosis);
  assert.equal((await historyRequest("PUT", { id: a, focus: "analysis", runId: run.id, hypothesis })).status, 200);

  const { id: b } = await (await historyRequest("POST", { question: questionB })).json();
  assert.notEqual(b, a);
  let taskB = (await post("start", null, { sessionId: b, goal: questionB })).task;
  taskB = (await post("message", taskB, { message: questionB })).task;
  assert.equal((await historyRequest("PUT", { id: b, focus: "plan" })).status, 200);
  assert.equal((await getWorkbenchResume()).item.id, b);
  const { items } = await (await historyAPI.GET()).json();
  assert.equal(items.length, 2);
  assert.equal(items.find(({ id }) => id === a).rounds, 1);
  assert.equal(items.find(({ id }) => id === b).phase, "confirm");
  assert.equal(await getExperimentRun(taskB.pending[0].id), null);
  assert.equal((await historyRequest("PUT", { id: b, focus: "run", runId: run.id })).status, 404);
  assert.equal((await historyRequest("PUT", { id: a, focus: "analysis", runId: run.id, hypothesis })).status, 200);
  const resumed = (await getWorkbenchResume()).item;
  assert.equal(resumed.id, a);
  assert.match(resumed.href, /focus=analysis/);
  assert.ok(resumed.href.includes(run.id));
  assert.deepEqual(await getDiagnosis(run.id), diagnosis);
  assert.deepEqual((await post("status", taskB)).task.pending[0].config.values, [8, 3, 4]);
  const continued = (await post("message", (await getAgentTask(a)), { message: followup, selectedRunId: run.id })).task;
  assert.equal(continued.dialogue.turns.at(-1).reply, "用的是研究甲的四个数。");
  assert.deepEqual(await getExperimentRun(run.id), run);
});

test("workbench history reports unreadable storage and rejects writes without the owner cookie", async (t) => {
  const { values } = await setup(t, "192.0.2.93", () => { throw new Error("No model should be called"); });
  const { id } = await (await historyRequest("POST", { question: "保留有效记录" })).json();
  assert.equal((await historyRequest("PUT", { id, focus: "idea" })).status, 200);
  const ownerCookie = values.get("algoverse_visitor");
  const folder = createHash("sha256").update(ownerCookie.value).digest("hex");
  const corruptView = join(process.env.ALGOVERSE_DATA_DIR, folder, "workbench-views", id + ".json");
  await writeFile(corruptView, "{");
  const damaged = await (await historyAPI.GET()).json();
  assert.equal(damaged.partial, true);
  assert.equal(damaged.items[0].id, id);
  assert.equal((await getWorkbenchResume()).partial, true);
  values.delete("algoverse_visitor");
  assert.equal((await historyRequest("PUT", { id, focus: "idea" })).status, 401);
  assert.deepEqual((await (await historyAPI.GET()).json()).items, []);
  values.set("algoverse_visitor", ownerCookie);
  await rm(corruptView);
  // A directory in place of the destination causes the atomic write to fail.
  await mkdir(corruptView);
  assert.equal((await historyRequest("PUT", { id, focus: "plan" })).status, 503);
});

test("a caller-chosen visitor cookie cannot establish a new record owner", async (t) => {
  const { values } = await setup(t, "192.0.2.93", () => assert.fail("Unexpected model request"));
  const supplied = { value: "a".repeat(64) };
  values.set("algoverse_visitor", supplied);
  const created = await historyRequest("POST", { question: "独立访客的新记录" });
  assert.equal(created.status, 201);
  const issued = values.get("algoverse_visitor");
  assert.notEqual(issued?.value, supplied.value);
  assert.equal((await (await historyAPI.GET()).json()).items.length, 1);
  values.set("algoverse_visitor", supplied);
  assert.deepEqual((await (await historyAPI.GET()).json()).items, []);
});

test("production preserves legacy records and issues a host-bound cookie for new owners", async (t) => {
  const { values } = await setup(t, "192.0.2.93", () => assert.fail("Unexpected model request"));
  const created = await historyRequest("POST", { question: "已有浏览器的研究" });
  const { id } = await created.json();
  process.env.NODE_ENV = "production";
  assert.equal((await (await historyAPI.GET()).json()).items[0].id, id);
  assert.equal((await historyRequest("POST", { question: "继续写入旧记录目录" })).status, 201);
  assert.ok(values.get("__Host-algoverse_visitor"));
  values.delete("algoverse_visitor");
  assert.equal((await (await historyAPI.GET()).json()).items.length, 2);

  values.clear();
  assert.equal((await historyRequest("POST", { question: "全新浏览器的研究" })).status, 201);
  const issued = values.get("__Host-algoverse_visitor");
  assert.ok(issued);
  assert.equal((await (await historyAPI.GET()).json()).items.length, 1);
  values.clear();
  values.set("algoverse_visitor", issued);
  assert.deepEqual((await (await historyAPI.GET()).json()).items, []);
});

test("learning advice uses the saved wrong choice and varies even when the model repeats", async (t) => {
  const ip = "192.0.2.43";
  const angles = [];
  await setup(t, ip, (input) => {
    angles.push(input.angle);
    assert.deepEqual(input.mistake.selected, ["让 C 随 n 增长"]);
    assert.match(input.mistake.explanation, /常数固定/);
    return { reason: "要固定常数。", practice: "写出两条界。", check: "核对同一尾段。" };
  });
  const topic = "asymptotic-bounds";
  assert.equal((await submitKnowledgeExercise(topic, "deep-theta", ["2"])).correct, false);
  const progress = await getLearningProgress();
  const cards = [0, 1, 2].map((step) => learningSuggestion(progress, "algorithms", step));
  assert.equal(new Set(cards.map(({ angle }) => angle)).size, 3);
  assert.deepEqual(cards[0].mistake.selected, ["让 C 随 n 增长"]);
  assert.match(cards[2].href, /#lesson-exercise-deep-theta$/);
  const generate = async (step, previous = []) => {
    const response = await learningPOST(new Request("https://algoverse.test/api/ai/learning", {
      method: "POST", headers: { "Content-Type": "application/json", "X-AI-Provider": "siliconflow", "CF-Connecting-IP": ip },
      body: JSON.stringify({ goal: "algorithms", includeProgress: true, step, previous }),
    }));
    assert.equal(response.status, 200);
    return response.json();
  };
  const first = await generate(0);
  const next = await generate(1, [first.key]);
  assert.deepEqual(angles, cards.slice(0, 2).map(({ angle }) => angle));
  assert.equal(next.basedOnRecords, true);
  assert.notEqual(first.practice, next.practice);
  assert.deepEqual(next.mistake.selected, ["让 C 随 n 增长"]);

  assert.equal((await submitKnowledgeExercise(topic, "deep-theta", ["0", "1"])).correct, true);
  assert.equal(learningSuggestion(await getLearningProgress(), "algorithms", 0)?.mistake, undefined);
});

test("learning drawer uses existing records, current courses and private course advice", async (t) => {
  const ip = "192.0.2.47";
  const { values, upstreamFetch } = await setup(t, ip, () => assert.fail("The old model service must not be called"));
  const { knowledgeEntries } = await import("../src/lib/knowledge.ts");
  const { courseForTopic } = await import("../src/lib/learningCatalog.ts");
  const unlisted = knowledgeEntries.find(entry => !courseForTopic(entry)).topic.id;
  await setReadTopic(unlisted, true);
  await setReadTopic("asymptotic-bounds", true);
  await submitKnowledgeExercise("asymptotic-bounds", "deep-theta", ["2"]);
  const response = await learningRecordsGET();
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  const records = await response.json();
  assert.equal(records.courseCount, 20);
  assert.equal(records.progress.length, 1);
  assert.equal(records.progress[0].studied, 1);
  assert.equal(records.recent.length, 1);
  assert.ok(records.recent[0].at);
  assert.match(records.recent[0].href, /program=data-structures-algorithms/);
  assert.equal(records.resume.program, "data-structures-algorithms");
  assert.match(records.mistakes[0].href, /#lesson-exercise-deep-theta$/);
  assert.equal(Object.hasOwn(records, "byEngine"), false);
  await submitKnowledgeExercise("asymptotic-bounds", "deep-theta", ["0", "1"]);
  assert.equal((await (await learningRecordsGET()).json()).mistakeCount, 0);
  assert.ok((await getLearningProgress()).readTopics.has(unlisted));
  values.clear();
  assert.deepEqual((await (await learningRecordsGET()).json()).recent, []);

  const user = { id: "91".repeat(12) };
  const configuredModel = "deepseek-flash";
  const nativeKey = "test-only-native-librechat-key";
  const provider = { apiKey: "user_provided", baseURL: "https://api.deepseek.com/v1", models: { default: [configuredModel] } };
  let completions = 0;
  upstreamFetch.mock.mockImplementation(async (url, init) => {
    const body = JSON.parse(init.body);
    if (url === "https://api.deepseek.com/v1/chat/completions") {
      completions += 1;
      assert.equal(init.headers.Authorization, "Bearer " + nativeKey);
      assert.equal(body.model, configuredModel);
      const input = JSON.parse(body.messages[1].content);
      assert.equal(body.messages.length, 2);
      assert.equal(input.goal, "数据结构与算法");
      assert.ok(input.mistake.prompt);
      assert.equal(Object.hasOwn(input.topic, "runs"), false);
      return modelReply(JSON.stringify({ reason: "先核对常数。", practice: "换一组输入。", check: "核对两条界。" }));
    }
    assert.equal(url, "http://127.0.0.1:3087/api/auth/algoverse");
    assert.match(init.headers.Cookie, /^refreshToken=test-native-session$/);
    if (body.action === "session") return Response.json({ user });
    if (body.action !== "ai-complete") {
      assert.equal(body.owner, "user." + user.id);
      switch (body.action) {
        case "list": return Response.json(body.namespace === "practice" ? ["asymptotic-bounds.deep-theta.json"] : []);
        case "read": return Response.json(JSON.stringify({ correct: false, selectedOptions: ["2"] }));
        default: assert.fail("Unexpected record operation");
      }
    }
    assert.equal(body.task, "learning_advice");
    assert.equal(body.expectedUserId, user.id);
    assert.ok(!init.body.includes(nativeKey));
    const res = Object.assign(new EventEmitter(), {
      status(code) { this.statusCode = code; return this; },
      json(data) { return Response.json(data, { status: this.statusCode ?? 200 }); },
    });
    return arloSite.handleTaskAI({ body, user }, res, {
      models: {
        async getUserKeyExpiry({ userId, name }) {
          assert.deepEqual({ userId, name }, { userId: user.id, name: "DeepSeek" });
          return { expiresAt: "never" };
        },
        async getUserKeyValues() { return { apiKey: nativeKey }; },
      },
      getAppConfig: async () => ({}),
      getAppConfigOptionsFromUser: () => ({}),
      getCustomEndpointConfig: ({ endpoint }) => endpoint === "DeepSeek" ? provider : undefined,
      extractEnvVariable: value => value,
      isUserProvided: value => value === "user_provided",
    });
  });
  const local = process.env.ALGOVERSE_UNIFIED_LOCAL;
  process.env.ALGOVERSE_UNIFIED_LOCAL = "true";
  t.after(() => {
    if (local === undefined) delete process.env.ALGOVERSE_UNIFIED_LOCAL;
    else process.env.ALGOVERSE_UNIFIED_LOCAL = local;
  });
  const generate = () => learningPOST(new Request("https://algoverse.test/api/ai/learning", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ catalog: "courses", program: "data-structures-algorithms", includeProgress: true }),
  }));
  assert.equal((await generate()).status, 401);
  assert.equal(completions, 0);
  values.set("refreshToken", { value: "test-native-session" });
  const advice = await generate();
  assert.equal(advice.status, 200);
  const payload = await advice.json();
  assert.match(payload.topic.href, /program=data-structures-algorithms/);
  assert.equal(payload.model.model, configuredModel);
  assert.ok(!JSON.stringify(payload).includes(nativeKey));
  assert.equal(completions, 1);
});

test("tutor history lists saved conversations for the current visitor", async (t) => {
  const { ask, post, values } = await setup(t, "192.0.2.40", () => ({ answer: "可以继续聊。" }));
  const first = await ask("冒泡排序如何比较？");
  const second = await ask("B+ 树如何查范围？");
  await post("start", null, { goal: "独立工作台任务" });

  const summaries = await getTutorHistory();
  assert.deepEqual(summaries.map(({ id, title }) => ({ id, title })), [
    { id: second.task.id, title: second.task.goal },
    { id: first.task.id, title: first.task.goal },
  ]);
  assert.ok(summaries.every(({ updatedAt }) => Number.isFinite(Date.parse(updatedAt))));
  assert.equal((await getAgentTask(first.task.id)).dialogue.turns[0].message, first.task.goal);
  values.set("algoverse_visitor", { value: "0".repeat(64) });
  assert.deepEqual(await getTutorHistory(), []);
  assert.equal(await getAgentTask(first.task.id), null);
});

test("tutor retries a truncated reply, then accepts a complete answer with only verified citations", async (t) => {
  let calls = 0;
  const { ask } = await setup(t, "192.0.2.37", (input, instructions) => {
    assert.equal(input.question, "冒泡排序和快速排序谁更快？");
    if (++calls === 1) return modelReply('{"answer":"快排', "length");
    assert.match(instructions, /只输出一个完整的 JSON 对象/);
    const [source] = input.knowledge;
    assert.ok(source);
    return modelReply("```json\n" + JSON.stringify({
      action: "answer", observation: "快排通常更快。", citations: [source.id, "invalid-topic", source.id],
    }) + "\n```");
  });
  const result = await ask("冒泡排序和快速排序谁更快？");
  assert.equal(result.status, "shared");
  assert.equal(calls, 2);
  assert.equal(result.task.dialogue.turns.length, 1);
  assert.equal(result.task.dialogue.turns[0].reply, "快排通常更快。");
  assert.equal(result.task.dialogue.turns[0].tutor.sources.length, 1);
});

test("workbench retries an invalid proposal and accepts a fenced valid plan without running it", async (t) => {
  let calls = 0;
  const { post, upstreamFetch } = await setup(t, "192.0.2.38", (input, instructions) => {
    assert.equal(input.message, "帮我比较冒泡排序和快速排序。");
    if (++calls === 1) return { ...sortingPlan, calls: [{ tool: "unregistered-tool", parameters: {} }] };
    assert.match(instructions, /只输出一个完整的 JSON 对象/);
    return modelReply("```json\n" + JSON.stringify(sortingPlan) + "\n```");
  });
  const message = "帮我比较冒泡排序和快速排序。";
  const draft = (await post("start", null, { goal: message })).task;
  const planned = (await post("message", draft, { message })).task;
  assert.equal(calls, 2);
  assert.equal(upstreamFetch.mock.calls.filter(({ arguments: [url] }) => url === "https://www.siliconflow.cn/pricing").length, 2);
  assert.equal(planned.phase, "confirm");
  assert.equal(planned.dialogue.turns.length, 1);
  assert.equal(planned.pending[0].tool, "sorting");
  assert.equal(await getExperimentRun(planned.pending[0].id), null);
});

test("tutor reuses the sorting discussion and hands off a plan to the same workbench task", async (t) => {
  const question = "冒泡排序是和快速排序谁更快？";
  const followUp = "请你帮我实验";
  const focus = { topic: "冒泡排序和快速排序", goal: "在同一组输入上比较比较和交换次数" };
  let calls = 0;
  const { ask, post } = await setup(t, "192.0.2.18", (input) => {
    calls++;
    if (input.question === question) return { answer: "快排通常更快，输入顺序也有影响。", focus };
    assert.equal(input.stage, "plan");
    assert.deepEqual(input.focus, focus);
    assert.equal(input.request, followUp);
    return sortingPlan;
  });
  const previous = (await post("start", null, { goal: "继续手头的实验" })).task;
  const explained = await ask(question);
  assert.equal(explained.status, "shared");
  assert.equal(explained.workbench, undefined);
  assert.equal(explained.task.dialogue.turns.at(-1).action, "answer");
  assert.deepEqual(explained.task.dialogue.focus, focus);
  assert.equal((await getActiveAgentTask()).id, previous.id);

  const planned = await ask(followUp, explained.task);
  assert.equal(planned.status, "shared");
  assert.equal(planned.task.id, explained.task.id);
  assert.equal(planned.workbench, `/experiments/create?agentId=${planned.task.id}`);
  assert.equal(planned.task.phase, "confirm");
  assert.equal(planned.task.pending[0].tool, "sorting");
  assert.equal(planned.task.runs.length, 0);
  assert.equal(await getExperimentRun(planned.task.pending[0].id), null);
  assert.deepEqual(planned.task.dialogue.turns.map(({ message }) => message), [question, followUp]);
  assert.equal((await getActiveAgentTask()).id, planned.task.id);
  assert.equal(calls, 2);

  const confirmed = await post("approve", planned.task);
  assert.equal(confirmed.task.runs.length, 1);
  assert.equal(confirmed.task.runs[0].id, planned.task.pending[0].id);
});

test("tutor supplies the prior turn to the model when the provider omitted remembered focus", async (t) => {
  const question = "冒泡排序和快速排序谁更快？输入用 5、2、9、1。";
  const reply = "快排通常更快，可以用这组数据比较。";
  const followUp = "帮我把它们实际跑一遍。";
  const { ask } = await setup(t, "192.0.2.17", (input, _instructions, dialogue) => {
    if (input.question === question) return { answer: reply };
    if (input.question === followUp) {
      assert.deepEqual(dialogue, [{ role: "user", content: question }, { role: "assistant", content: reply }, { role: "user", content: followUp }]);
      return { action: "plan", focus: { topic: "冒泡排序和快速排序", goal: "比较两种排序", constraints: "输入是 5、2、9、1" } };
    }
    assert.equal(input.focus.constraints, "输入是 5、2、9、1");
    return sortingPlan;
  });
  const first = await ask(question);
  const planned = await ask(followUp, first.task);
  assert.equal(planned.task.phase, "confirm");
  assert.deepEqual(planned.task.pending[0].config.values, [5, 2, 9, 1]);
});

test("a typed confirmation runs the saved sorting plan once without calling AI again", async (t) => {
  const { post, values, upstreamFetch } = await setup(t, "192.0.2.19", () => sortingPlan);
  const message = "帮我比较冒泡排序和快速排序。";
  const draft = (await post("start", null, { goal: message })).task;
  const proposed = (await post("message", draft, { message })).task;
  assert.equal(proposed.phase, "confirm");
  assert.equal(proposed.autoContinue, false);
  assert.equal(await getExperimentRun(proposed.pending[0].id), null);
  const requests = upstreamFetch.mock.callCount();

  const done = (await post("message", proposed, { message: "确认！" }, { "X-AI-Provider": "unconfigured" })).task;
  assert.equal(done.phase, "observe");
  assert.deepEqual(done.pending, []);
  assert.equal(done.runs.length, 1);
  const runId = done.runs[0].id;
  assert.equal(runId, proposed.pending[0].id);
  assert.deepEqual(done.runs[0].metrics, { comparisons: "6 / 5", swaps: "4 / 2", sorted: "1、2、5、9" });
  const replay = await post("sorting-replay", done, { runId });
  assert.equal(replay.http, 200);
  assert.deepEqual(replay.results.bubble.sorted, [1, 2, 5, 9]);
  assert.deepEqual(replay.results.quick.sorted, [1, 2, 5, 9]);
  assert.ok(replay.results.bubble.frames.some(({ kind }) => kind === "swap"));
  assert.ok(replay.results.quick.frames.some(({ kind }) => kind === "compare"));
  const replayUrl = new URL(`https://algoverse.test/api/experiments/runs/${runId}/replay`);
  const readReplay = () => replayGET(new Request(replayUrl), { params: Promise.resolve({ runId }) });
  replayUrl.searchParams.set("agentId", done.id);
  const workbenchReplay = await readReplay();
  assert.equal(workbenchReplay.status, 200);
  assert.equal(workbenchReplay.headers.get("cache-control"), "private, no-store");
  assert.deepEqual((await workbenchReplay.json()).results, replay.results);
  replayUrl.searchParams.set("agentId", (await post("start", null, { goal: "另一个实验" })).task.id);
  assert.equal((await readReplay()).status, 404);
  replayUrl.searchParams.delete("agentId");
  assert.equal((await readReplay()).status, 200);
  assert.equal((await post("message", proposed, { message: "开始" })).http, 409);
  assert.deepEqual((await post("message", done, { message: "运行" })).task, done);
  assert.equal(upstreamFetch.mock.callCount(), requests);
  values.clear();
  assert.equal((await post("sorting-replay", done, { runId })).http, 404);
  assert.equal((await readReplay()).status, 404);
});

test("questions, negations and requests to edit are not consent; the button can still run", async (t) => {
  const { post } = await setup(t, "192.0.2.20", ({ message }) => message === "比较排序。" ? sortingPlan
    : { action: "answer", observation: "当前方案仍待确认。" });
  let task = (await post("start", null, { goal: "比较排序。" })).task;
  task = (await post("message", task, { message: "比较排序。" })).task;
  const runId = task.pending[0].id;
  for (const message of ["确认？", "先不要运行", "确认，换成倒序数据", "开始用什么数据？", "“确认”是什么意思？"]) {
    task = (await post("message", task, { message })).task;
    assert.equal(task.phase, "confirm");
    assert.equal(task.pending[0].id, runId);
    assert.equal(await getExperimentRun(runId), null);
  }
  task = (await post("approve", task)).task;
  assert.equal(task.phase, "observe");
  assert.equal(task.runs[0].id, runId);
});

test("a tool failure leaves the proposal available for explicit retry without a success record", async (t) => {
  const { post, upstreamFetch } = await setup(t, "192.0.2.21", () => sortingPlan);
  const draft = (await post("start", null, { goal: "比较排序" })).task;
  const proposed = (await post("message", draft, { message: "比较排序" })).task;
  const engine = getExperimentEngine("sorting");
  const execute = t.mock.method(engine, "execute", () => { throw new Error("tool failure fixture"); });
  const failed = (await post("message", proposed, { message: "开始运行" })).task;
  assert.equal(failed.phase, "tool-error");
  assert.match(failed.error, /失败/);
  assert.deepEqual(failed.runs, []);
  assert.equal(await getExperimentRun(proposed.pending[0].id), null);
  assert.deepEqual((await post("message", failed, { message: "确认" })).task, failed);
  assert.equal(execute.mock.callCount(), 1);
  execute.mock.restore();
  assert.equal((await post("approve", failed)).task.runs[0].id, proposed.pending[0].id);
  assert.equal(upstreamFetch.mock.callCount(), 2);
});

test("a greeting still uses the configured model with instructions for concise replies", async (t) => {
  const { post } = await setup(t, "192.0.2.22", ({ message }, instructions) => {
    assert.equal(message, "你好");
    assert.match(instructions, /寒暄和日常对话默认一句/);
    assert.match(instructions, /不要自我介绍、提平台名称、列功能/);
    return { action: "answer", observation: "嗨，很高兴见到你！有什么算法或系统想一起探索吗？" };
  });
  const draft = (await post("start", null, { goal: "你好" })).task;
  const done = (await post("message", draft, { message: "你好" })).task;
  assert.equal(done.dialogue.turns.at(-1).reply, "嗨，很高兴见到你！");
  assert.deepEqual(done.pending, []);
});

test("all 162 advertised tools execute their real engine and expose verified metrics", () => {
  assert.equal(agentTools.length, 162);
  for (const engine of registeredEngines) {
    const tool = agentTools.find((entry) => entry.tool === engine.id);
    const config = engine.preset(1234);
    assert.ok(tool.inputSchema && tool.outputSchema && engine.validate(config), engine.id);
    assert.ok(Object.keys(experimentEvidence(engine.execute(config))).length > 0, engine.id);
    const proposal = prepareToolCall({ tool: engine.id, parameters: "preset" }, 1234, { presetGoal: "验证默认配置" });
    assert.deepEqual(proposal?.config, { ...config, goalLabel: "验证默认配置" }, engine.id);
  }
  assert.equal(prepareToolCall({ ...call("rr", 2), tool: "shell" }, 1234), null);
  assert.equal(prepareToolCall(call("rr", 0), 1234), null);
  assert.equal(prepareToolCall({ ...call("rr", 2), code: "throw 1" }, 1234), null);
  const base = prepareToolCall(call("rr", 2), 1234);
  assert.equal(prepareToolCall({ tool, parameters: { quantum: 0 } }, 1234, { base }), null);
  assert.equal(prepareToolCall({ tool, parameters: { code: "throw 1" } }, 1234, { base }), null);
  const network = "network-transmission";
  const networkBase = prepareToolCall({ tool: network, parameters: "preset" }, 1234, { presetGoal: "观察丢包" });
  const revised = prepareToolCall({ tool: network, parameters: { packets: 15 } }, 5678, { base: networkBase });
  assert.deepEqual(revised?.config, { ...networkBase.config, packets: 15 });
  assert.equal(prepareToolCall({ tool: network, parameters: { seed: 123 } }, 1234, { base: networkBase }), null);
});

function evidenceMetadata(run) {
  return {
    id: run.id, sessionId: run.session.id, tool: run.session.engineId, version: run.session.engineVersion,
    config: run.session.config, results: run.results,
  };
}

async function saveEvidenceTrial(engine, config = engine.preset(1234)) {
  const session = await createWorkbenchSession(config.goalLabel, engine.id, engine.version, config);
  assert.ok(await confirmExperimentSession(session.id), engine.id);
  const run = await runExperimentSession(session.id, randomUUID());
  assert.ok(run, engine.id);
  return run;
}

test("every registered engine persists a readable Run, verifiable metrics and real evidence positions", async (t) => {
  await setup(t, "192.0.2.93", () => assert.fail("Evidence should be computed locally"));
  const scope = randomUUID();
  const matrix = [];
  for (const engine of registeredEngines) {
    const saved = await saveEvidenceTrial(engine);
    const response = await replayGET(new Request(`https://algoverse.test/api/experiments/runs/${saved.id}/replay`),
      { params: Promise.resolve({ runId: saved.id }) });
    assert.equal(response.status, 200, engine.id);
    const data = await response.json();
    assert.deepEqual(data, evidenceMetadata(saved), engine.id);
    const adapted = adaptEvidenceRun(scope, { ...data, metrics: { fake: "99999" } }, data);
    assert.ok(adapted, engine.id);
    assert.deepEqual(adapted.metrics, experimentEvidence(saved.results), engine.id);
    const check = verifyRunEvidence(adapted);
    assert.ok(check.facts.length && check.supported.length && check.limitations.length && check.conditions.length, engine.id);
    assert.ok(!check.facts.some(({ text }) => text.includes("99999")), engine.id);
    for (const key of Object.keys(adapted.metrics)) assert.ok(resolveEvidence(adapted, referenceFor(adapted, { kind: "metric", key })), engine.id);
    for (const { key, items, offset = 0 } of adapted.traces) {
      assert.ok(items.length, engine.id);
      assert.equal(resolveEvidence(adapted, referenceFor(adapted, { kind: "step", key, step: items.length }))?.replayStep, items.length + offset, engine.id);
      assert.equal(resolveEvidence(adapted, referenceFor(adapted, { kind: "step", key, step: items.length + 1 })), null, engine.id);
    }
    assert.equal(resolveEvidence(adapted, referenceFor(adapted, { kind: "metric", key: "fake" })), null, engine.id);
    const candidates = keyframeCandidates(adapted);
    assert.ok(candidates.length, engine.id);
    assert.equal(candidates.some(({ reference }) => reference.position.kind === "step"), engine.id !== "knn-classification", engine.id);
    for (const { reference } of candidates) {
      const context = keyframeContext(adapted, reference);
      assert.equal(context?.runId, saved.id, engine.id);
      assert.equal(context.evidence.token, evidencePositionToken(reference.position), engine.id);
      if (reference.position.kind === "step") {
        const { key, step } = reference.position;
        const source = adapted.traces.find((trace) => trace.key === key);
        assert.deepEqual(context.evidence.current, source.items[step - 1], engine.id);
        assert.deepEqual(context.evidence.previous, source.items[step - 2], engine.id);
      }
    }
    const track = adapted.traces.map(({ label }) => label).join("、");
    const explanation = candidates[0].reference.position.kind === "step" ? "保存的步骤"
      : engine.id === "knn-classification" ? "邻居、距离及投票结果" : "实测指标或结果";
    matrix.push(`| ${engine.creator.title.replaceAll("|", "\\|")} (${engine.id}) | 是 | ${engine.id === "knn-classification" || engine.id === "sorting" ||
      engine.id === "cpu-scheduling" || engine.id === "pointer-write" ? "通用 + 专用规则" : "通用"} | 指标${adapted.results.length ? "、结果" : ""}${track ? "、播放器步骤" : ""} | ${track || "该预设无可定位轨迹"} | ${explanation} | 通过 | ${check.limitations.slice(0, -2).join(" ") || "仅限本轮指标与已有轨迹。"} |`);
  }
  assert.equal(matrix.length, registeredEngines.length);
  if (process.env.ALGOVERSE_EVIDENCE_COMPAT_REPORT) await writeFile(process.env.ALGOVERSE_EVIDENCE_COMPAT_REPORT, [
    "# 实验诊断与讲解兼容性清单",
    "",
    `共 ${matrix.length} 个注册引擎。每项均用真实引擎执行默认配置，保存 Run，再由回放接口读回。自动化测试核对指标、证据位置、轨迹边界和发给 Agent 的片段。浏览器和模型接口验证范围见交付报告。`,
    "",
    "通用规则核对同一研究里的引擎版本、输入参数和共同指标。通用判断仅描述已测现象。轨迹列指默认配置生成的数据。分支未发生或数据缺失时，只定位实际存在的指标或结果。",
    "讲解按所选 Run 取证。排序、CPU 调度和网络传输按事件选择关键步骤。其余有轨迹的实验选首、中、末等已保存的步骤。KNN 的邻居顺序属于结果展示。实际 Run 缺少轨迹时，讲解范围为已保存的指标或结果。",
    "",
    "| 实验类型 | 真实 Run 可读取 | 可信度检查 | 定位粒度 | 默认配置的真实轨迹 | 03 讲解 | 实际测试 | 限制 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...matrix,
    "",
  ].join("\n"), "utf8");
});

test("Agent explains an exact sorting frame without modifying the task or invoking tools", async (t) => {
  const { post, values, upstreamFetch } = await setup(t, "192.0.2.96", () => sortingPlan);
  const draft = (await post("start", null, { goal: "比较排序" })).task;
  const plan = (await post("message", draft, { message: "设计排序实验" })).task;
  const task = (await post("approve", plan)).task;
  const [round] = task.runs;
  const saved = await getExperimentRun(round.id);
  const data = evidenceMetadata(saved);
  const adapted = adaptEvidenceRun(task.id, round, data);
  const swap = keyframeCandidates(adapted).find(({ label }) => label.includes("冒泡") && label.includes("首次交换")).reference;
  const body = { researchId: task.id, sessionId: round.sessionId, position: evidencePositionToken(swap.position) };
  const headers = { "Content-Type": "application/json", Authorization: "Bearer sk-fixture-keyframe-sorting", "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash" };
  let sent;
  let valid = true;
  let calls = 0;
  upstreamFetch.mock.mockImplementation(async (_url, init) => {
    calls++;
    sent = JSON.parse(JSON.parse(init.body).messages[1].content);
    return modelReply(JSON.stringify(valid ? { token: sent.evidence.token, explanation: "本步交换了相邻元素。" }
      : { token: "metric:fake", explanation: "错误引用。", calls: [] }));
  });
  const explain = (input, origin) => explanationPOST(new Request(`https://algoverse.test/api/experiments/runs/${round.id}/explanation`, {
    method: "POST", headers: { ...headers, ...(origin && { Origin: origin }) }, body: JSON.stringify(input),
  }), { params: Promise.resolve({ runId: round.id }) });
  for (const unsafe of [{ ...body, researchId: randomUUID() }, { ...body, sessionId: randomUUID() }, { ...body, position: "step:bubble:99999" }]) {
    assert.equal((await explain(unsafe)).status, 404);
  }
  assert.equal((await explain(body, "https://foreign.test")).status, 403);
  assert.equal((await explain({ ...body, data: "client override" })).status, 400);
  assert.equal(calls, 0);
  const response = await explain(body);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { reference: swap, explanation: "本步交换了相邻元素。" });
  assert.equal(sent.runId, round.id);
  assert.deepEqual(sent.evidence.current, saved.results.bubble.frames[swap.position.step - 1]);
  assert.deepEqual(sent.evidence.previous, saved.results.bubble.frames[swap.position.step - 2]);
  assert.equal(calls, 1);

  valid = false;
  assert.equal((await explain(body)).status, 502);
  assert.deepEqual(await getAgentTask(task.id), task);
  assert.deepEqual(await getExperimentRun(round.id), saved);
  values.clear();
  assert.equal((await explain(body)).status, 404);
});

test("concurrent evidence explanations are isolated even when two browsers choose the same IDs", async (t) => {
  const { post, values, upstreamFetch } = await setup(t, "192.0.2.96", () => assert.fail("Unexpected model request"));
  const engine = getExperimentEngine("sorting");
  const researchId = randomUUID();
  const runId = randomUUID();
  async function createTrial(label, input) {
    values.clear();
    const config = { goalLabel: label, values: input };
    const session = await createWorkbenchSession(label, engine.id, engine.version, config);
    assert.ok(await confirmExperimentSession(session.id));
    assert.ok(await runExperimentSession(session.id, runId));
    const trial = await post("start", null, { goal: label, sessionId: session.id, runId, operationId: researchId });
    assert.equal(trial.http, 201);
    assert.equal(trial.task.id, researchId);
    return { sessionId: session.id, cookie: values.get("algoverse_visitor") };
  }
  const alice = await createTrial("甲的排序样本", [4, 3, 2, 1]);
  const bob = await createTrial("乙的排序样本", [8, 1, 2, 3]);
  const arrived = Promise.withResolvers();
  const otherArrived = Promise.withResolvers();
  const release = Promise.withResolvers();
  let calls = 0;
  upstreamFetch.mock.mockImplementation(async (_url, init) => {
    const context = JSON.parse(JSON.parse(init.body).messages[1].content);
    const isFirst = ++calls === 1;
    if (isFirst) {
      arrived.resolve();
      await release.promise;
    } else otherArrived.resolve();
    return modelReply(JSON.stringify({
      token: context.evidence.token, explanation: isFirst ? "甲的实测解释。" : "乙的实测解释。",
    }));
  });
  function explain({ sessionId, cookie }) {
    values.set("algoverse_visitor", cookie);
    return explanationPOST(new Request(`https://algoverse.test/api/experiments/runs/${runId}/explanation`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer sk-fixture-shared-example",
        "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash" },
      body: JSON.stringify({ researchId, sessionId, position: "metric:comparisons" }),
    }), { params: Promise.resolve({ runId }) });
  }
  const first = explain(alice);
  await Promise.race([arrived.promise, first.then(async (response) => assert.fail(`First request returned ${response.status}`))]);
  const second = explain(bob);
  const deadline = AbortSignal.timeout(500);
  await Promise.race([otherArrived.promise, new Promise((resolve) => deadline.addEventListener("abort", resolve, { once: true }))]);
  release.resolve();
  const [resultA, resultB] = await Promise.all([first, second].map(async (result) => {
    const response = await result;
    assert.equal(response.status, 200);
    return response.json();
  }));
  assert.equal(calls, 2);
  assert.equal(resultA.reference.sessionId, alice.sessionId);
  assert.equal(resultB.reference.sessionId, bob.sessionId);
  assert.equal(resultB.explanation, "乙的实测解释。");
});

test("result-only explanations use saved values and no frame positions", async (t) => {
  const { upstreamFetch } = await setup(t, "192.0.2.97", () => assert.fail("Unexpected request"));
  const knn = await saveEvidenceTrial(getExperimentEngine("knn-classification"));
  const data = evidenceMetadata(knn);
  const run = adaptEvidenceRun(knn.session.id, data, data);
  const results = keyframeCandidates(run);
  assert.deepEqual(results.map(({ reference }) => reference.position), [
    { kind: "result", key: "neighbors" }, { kind: "result", key: "votes" },
  ]);
  const vote = results[1].reference;
  const explain = (position) => explanationPOST(new Request(`https://algoverse.test/api/experiments/runs/${knn.id}/explanation`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer sk-fixture-keyframe-results",
      "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash" },
    body: JSON.stringify({ researchId: vote.researchId, sessionId: vote.sessionId, position }),
  }), { params: Promise.resolve({ runId: knn.id }) });
  upstreamFetch.mock.mockImplementation(async (_url, init) => {
    const { evidence } = JSON.parse(JSON.parse(init.body).messages[1].content);
    assert.equal(evidence.kind, "result");
    assert.equal(evidence.step, undefined);
    assert.deepEqual(evidence.value, { votes: knn.results.votes, prediction: knn.results.prediction });
    return modelReply(JSON.stringify({ token: evidence.token, explanation: "预测来自保存的邻居投票。" }));
  });
  assert.equal((await explain("step:neighbors:1")).status, 404);
  assert.equal((await explain("result:votes")).status, 200);
  assert.equal(upstreamFetch.mock.callCount(), 1);

  const pointer = await saveEvidenceTrial(getExperimentEngine("pointer-write"));
  const pointerData = evidenceMetadata(pointer);
  const noTrace = adaptEvidenceRun(pointer.session.id, pointerData, { ...pointerData, results: { ...pointerData.results, steps: [] } });
  const fallback = keyframeCandidates(noTrace);
  assert.ok(fallback.length);
  assert.ok(fallback.every(({ reference }) => reference.position.kind === "metric"));
  const context = keyframeContext(noTrace, fallback[0].reference);
  assert.equal(context.evidence.value, pointer.results.metrics[fallback[0].reference.position.key]);
  assert.equal(context.evidence.step, undefined);
});

test("KNN, sorting, CPU and pointer checks reference the correct runs and refuse unsupported claims", async (t) => {
  await setup(t, "192.0.2.94", () => assert.fail("Evidence should be computed locally"));
  const scope = randomUUID();
  const adapt = (stored, id = scope) => {
    const data = evidenceMetadata(stored);
    return adaptEvidenceRun(id, data, data);
  };
  const knn = getExperimentEngine("knn-classification");
  const k1 = adapt(await saveEvidenceTrial(knn, { ...knn.preset(), k: 1 }));
  const k3 = adapt(await saveEvidenceTrial(knn, { ...knn.preset(), k: 3 }));
  const knnCheck = verifyRunEvidence(k3, k1, ["fake"]);
  assert.equal(k1.metrics.prediction, "B");
  assert.equal(k3.metrics.prediction, "A");
  assert.deepEqual(compareEvidenceRuns(k1, k3).changed, ["k"]);
  assert.match(knnCheck.supported[0].text, /B → A/);
  assert.match(knnCheck.limitations.join(" "), /真实标签.*无法判断准确率/);
  const votes = knnCheck.supported[0].links.find(({ reference }) => reference.position.kind === "result").reference;
  assert.equal(votes.runId, k1.data.id);
  assert.equal(votes.sessionId, k1.data.sessionId);
  assert.equal(resolveEvidence(k1, votes).replayStep, 1);
  assert.equal(resolveEvidence(k3, votes), null);
  assert.equal(resolveEvidence({ ...k1, researchId: randomUUID() }, votes), null);
  assert.equal(compareEvidenceRuns({ ...k1, researchId: randomUUID() }, k3), null);
  assert.equal(adaptEvidenceRun(scope, k1.data, null), null);
  assert.equal(adaptEvidenceRun(scope, k1.data, { ...k1.data, results: {} }), null);
  assert.deepEqual(citedRunEvidence([{ from: 1, to: 2, metric: "accuracy" }], [k1, k3]), []);

  const sort = getExperimentEngine("sorting");
  const sorted = adapt(await saveEvidenceTrial(sort, { ...sort.preset(), values: [1, 2, 3, 4] }));
  const reversed = adapt(await saveEvidenceTrial(sort, { ...sort.preset(), values: [4, 3, 2, 1] }));
  const sortCheck = verifyRunEvidence(reversed, sorted);
  assert.ok(sortCheck.supported.some(({ links }) => links.some(({ reference }) => reference.position.key === "comparisons")));
  assert.match(sortCheck.limitations.join(" "), /快慢需要实际计时/);
  assert.ok(sortCheck.scope.includes("只调整了输入顺序。"));
  assert.equal(compareEvidenceRuns(sorted, k3), null);
  const comparisonRounds = [k1.data, sorted.data, k3.data];
  assert.equal(precedingEvidenceRound(comparisonRounds, 2, 0), k1.data);
  assert.equal(precedingEvidenceRound(comparisonRounds, 2, 1), undefined);

  const cpu = getExperimentEngine("cpu-scheduling");
  const rr = adapt(await saveEvidenceTrial(cpu, { ...cpu.preset(), policy: "rr", quantum: 2 }));
  const differentJobs = adapt(await saveEvidenceTrial(cpu, { ...cpu.preset(), policy: "rr", quantum: 3,
    processes: [{ arrival: 0, burst: 1 }, { arrival: 1, burst: 2 }] }));
  assert.deepEqual(compareEvidenceRuns(rr, differentJobs).controlsChanged, ["processes"]);
  const cpuCheck = verifyRunEvidence(differentJobs, rr);
  assert.match(cpuCheck.limitations.join(" "), /无法分离影响/);
  assert.equal(resolveEvidence(differentJobs, cpuCheck.locations[0].reference).replayStep, differentJobs.data.results.timeline.length);

  const pointer = getExperimentEngine("pointer-write");
  const write = adapt(await saveEvidenceTrial(pointer));
  const step = verifyRunEvidence(write).locations[0].reference;
  const selected = resolveEvidence(write, step);
  assert.equal(selected.replayStep, 3);
  assert.deepEqual(write.traces[0].items[selected.replayStep - 1], ["成功写入", 2, 42, write.metrics.pointerArray]);
  assert.deepEqual(parseEvidencePosition(evidencePositionToken(step.position)), step.position);
  assert.equal(parseEvidencePosition("step:steps:0"), undefined);
});

test("a saved evidence link restores inside the same research only", async (t) => {
  const { post, values } = await setup(t, "192.0.2.95", () => sortingPlan);
  const draft = (await post("start", null, { goal: "比较排序" })).task;
  const plan = (await post("message", draft, { message: "设计排序实验" })).task;
  const task = (await post("approve", plan)).task;
  const [run] = task.runs;
  const key = "metric:comparisons";
  const body = { id: task.id, focus: "run", runId: run.id, evidence: key };
  assert.equal((await historyRequest("PUT", { ...body, evidence: "metric:fake" })).status, 404);
  assert.equal((await historyRequest("PUT", { ...body, evidence: "step:bubble:99999" })).status, 404);
  assert.equal((await historyRequest("PUT", body)).status, 200);
  assert.equal((await getWorkbenchView(task.id)).evidence, key);
  const { items } = await (await historyRequest("GET")).json();
  const url = new URL(items.find(({ id }) => id === task.id).href, "https://algoverse.test");
  assert.equal(url.searchParams.get("runId"), run.id);
  assert.equal(url.searchParams.get("evidence"), key);
  const other = (await post("start", null, { goal: "另一个实验" })).task;
  assert.equal((await historyRequest("PUT", { ...body, id: other.id })).status, 404);
  const read = (id) => replayGET(new Request(`https://algoverse.test/api/experiments/runs/${run.id}/replay?agentId=${id}`),
    { params: Promise.resolve({ runId: run.id }) });
  assert.equal((await read(other.id)).status, 404);
  const response = await read(task.id);
  const data = await response.json();
  const adapted = adaptEvidenceRun(task.id, run, data);
  assert.ok(resolveEvidence(adapted, referenceFor(adapted, parseEvidencePosition(url.searchParams.get("evidence")))));
  values.clear();
  assert.equal((await read(task.id)).status, 404);
});

test("manual reports compare saved rounds in scope and expand a cached diagnosis locally", async (t) => {
  const { values, upstreamFetch } = await setup(t, "192.0.2.49", () => assert.fail("Diagnosis should reuse the saved result"));
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-01-01T00:00:00Z") });
  const pages = getExperimentEngine("page-replacement");
  const runConfigured = async (session, topic) => {
    t.mock.timers.tick(1000);
    await confirmExperimentSession(session.id);
    return runExperimentSession(session.id, randomUUID(), undefined, topic);
  };
  const manual = async (frameCount, topic) => runConfigured(await createWorkbenchSession("比较页框数", pages.id, pages.version,
    { ...pages.preset(), frameCount }), topic);
  const first = await manual(3);
  await manual(3, "page-replacement-topic");
  const creator = await createAIExperimentSession("比较页框数", pages.id, pages.version, pages.preset(), model, "create");
  await runConfigured(creator);
  const second = await manual(4);
  const third = await manual(2);
  const history = await getComparableExperimentRuns(second);
  assert.deepEqual(history.map(({ id, round }) => [id, round]), [[first.id, 1], [second.id, 2], [third.id, 3]]);
  assert.deepEqual(history.map(({ config }) => config.frameCount), [3, 4, 2]);

  await saveDiagnosis({ runId: second.id, model, promptVersion: 3, createdAt: second.completedAt,
    conclusion: "简短结论", explanation: "简短解释", suggestion: "保留原有建议。", evidence: ["pageHits"] });
  const response = await diagnosisPOST(new Request("https://algoverse.test", { method: "POST", headers: { "content-type": "application/json" } }),
    { params: Promise.resolve({ runId: second.id }) });
  assert.equal(response.status, 200);
  const { diagnosis } = await response.json();
  assert.match(diagnosis.conclusion, /缺页最少/);
  assert.match(diagnosis.explanation, /OPT 会查看未来访问/);
  assert.equal(diagnosis.suggestion, "保留原有建议。");
  assert.deepEqual(diagnosis.evidence, ["pageHits", "pageFaults"]);
  assert.equal(upstreamFetch.mock.callCount(), 0);

  values.delete("algoverse_visitor");
  assert.deepEqual(await getComparableExperimentRuns(second), []);
});

test("FCFS and RR run only after approval, then adaptive RR uses real observations and saves an evidence report", async (t) => {
  const { post, values } = await setup(t, "192.0.2.10", ({ message, runs, tools }) => {
    if (message) return { action: "plan", focus: { topic: "FCFS 和 RR 调度", goal: "比较等待时间并优化时间片" } };
    assert.equal(tools.length, 162);
    if (!runs.length) return { ...first, autoContinue: true };
    if (runs.length === 2) {
      assert.deepEqual(runs.map(({ metrics }) => metrics.waiting), ["4.33", "6.00"]);
      return { action: "run", observation: "轮转等待较高。试加长时间片。", evidence: [compare], calls: [call("rr", 4)] };
    }
    assert.equal(runs[2].metrics.waiting, "5.33");
    return { action: "finish", evidence: [compare, { ...compare, from: 2, to: 3 }] };
  });
  const draft = (await post("start", null, { goal: "比较 FCFS 和 RR 调度算法，分析平均等待时间，并尝试优化时间片。" })).task;
  assert.equal((await post("approve", draft)).http, 409);
  const proposed = (await post("message", draft, { message: draft.goal })).task;
  assert.equal(proposed.phase, "confirm");
  assert.equal(proposed.autoContinue, true);
  assert.equal(await runConfirmedAgentCall(proposed, proposed.pending[0].id), null);
  for (const pending of proposed.pending) assert.equal(await getExperimentSession(pending.sessionId), null);
  const approvals = await Promise.all([post("approve", proposed), post("approve", proposed)]);
  assert.deepEqual(approvals.map(({ http }) => http).sort(), [200, 409]);
  const observed = approvals.find(({ http }) => http === 200).task;
  const next = (await post("decide", observed)).task;
  assert.equal(next.phase, "confirm");
  assert.deepEqual(next.pending[0].config.processes, processes);
  assert.equal(await getExperimentRun(next.pending[0].id), null);
  const trial = (await post("approve", next)).task;
  const report = (await post("decide", trial)).task;
  assert.equal(report.phase, "finished");
  assert.equal(report.requests, 3);
  assert.equal(report.runs.length, 3);
  assert.equal(report.decisions.at(-1).observation, "");
  assert.equal(schedulingWaitReport(report.runs).bestWait, 5.33);
  assert.equal(schedulingWaitReport(report.runs).bestTrials[0].config.quantum, 4);
  for (const run of report.runs) assert.ok((await getExperimentRun(run.id)).results.timeline.length);
  assert.deepEqual((await getAgentTask(report.id)).decisions.at(-1).evidence, [compare, { ...compare, from: 2, to: 3 }]);
  values.clear();
  assert.equal((await post("status", report)).http, 404);
});

test("failed calls, clarification, stale approvals and cancellation cannot create runs", async (t) => {
  let output = new Response(null, { status: 503 });
  const { post } = await setup(t, "192.0.2.11", () => output);
  assert.equal((await post("start", null, { goal: "测试" }, { Origin: "https://other.test" })).http, 403);
  assert.equal((await post("start", null, { goal: key })).http, 400);
  let task = (await post("start", null, { goal: "做个实验" }, {
    Origin: "https://lab.algoverse.test", Host: "lab.algoverse.test",
  })).task;
  task = (await post("decide", task)).task;
  assert.equal(task.phase, "ai-error");
  output = { action: "clarify", observation: "想观察哪个现象？" };
  task = (await post("decide", task)).task;
  task = (await post("clarify", task, { answer: "比较 CPU 调度。" })).task;
  output = { ...first, calls: [{ ...call("rr", 2), tool: "shell" }] };
  task = (await post("decide", task)).task;
  assert.equal(task.phase, "ai-error");
  output = first;
  task = (await post("decide", task)).task;
  const cancelled = (await post("cancel", task)).task;
  assert.equal(cancelled.phase, "cancelled");
  assert.equal((await post("approve", task)).http, 409);
  assert.equal(await getExperimentRun(task.pending[0].id), null);
});

test("unusable model responses consume the task budget and never fall back to a second model", async (t) => {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  let requests = 0;
  const { post } = await setup(t, "192.0.2.12", () => {
    requests++;
    return { action: "finish", observation: "这个结果没有运行记录。", evidence: [compare] };
  });
  let task = (await post("start", null, { goal: "分析结果" })).task;
  for (let index = 0; index < 6; index++) {
    task = (await post("decide", task)).task;
    assert.equal(task.phase, "ai-error");
    now += 60_000;
  }
  task = (await post("decide", task)).task;
  assert.equal(task.phase, "limit");
  assert.equal(requests, 12);
  assert.deepEqual(task.runs, []);
});

test("cancelling during model analysis prevents the late decision from publishing", async (t) => {
  const entered = Promise.withResolvers();
  const result = Promise.withResolvers();
  const { post } = await setup(t, "192.0.2.13", () => {
    entered.resolve();
    return result.promise;
  });
  const draft = (await post("start", null, { goal: "比较调度策略" })).task;
  const deciding = post("decide", draft);
  await entered.promise;
  const cancelled = (await post("cancel", draft)).task;
  result.resolve(first);
  assert.equal((await deciding).http, 409);
  assert.equal(cancelled.phase, "cancelled");
  assert.deepEqual((await getAgentTask(draft.id)).pending, []);
});

test("stopping one reply preserves its proposal and ignores unrelated stop requests", async (t) => {
  const entered = Promise.withResolvers();
  const result = Promise.withResolvers();
  const { post, upstreamFetch } = await setup(t, "192.0.2.24", ({ message }) => {
    if (message === "比较排序。") return sortingPlan;
    entered.resolve();
    return result.promise;
  });
  const draft = (await post("start", null, { goal: "比较排序。" })).task;
  const proposal = (await post("message", draft, { message: "比较排序。" })).task;
  assert.equal((await getActiveAgentTask()).id, draft.id);
  assert.equal(proposal.dialogue.turns[0].proposalIds[0], proposal.pending[0].id);
  assert.equal(proposal.decisions[0].calls[0].id, proposal.pending[0].id);
  const operationId = randomUUID();
  const waiting = post("message", proposal, { message: "把输入改一下。", operationId });
  await entered.promise;
  const unrelated = (await post("stop", proposal, { operationId: randomUUID() })).task;
  assert.equal(unrelated.dialogue.pending, "把输入改一下。");
  const stopped = (await post("stop", proposal, { operationId })).task;
  assert.equal(upstreamFetch.mock.calls.at(-1).arguments[1].signal.aborted, true);
  assert.equal(stopped.dialogue.pending, undefined);
  assert.deepEqual(stopped.dialogue.turns.at(-1), { message: "把输入改一下。", stopped: true, operationId });
  assert.deepEqual(stopped.pending, proposal.pending);
  result.resolve(sortingPlan);
  assert.equal((await waiting).http, 409);
  const finished = (await post("approve", stopped)).task;
  assert.equal(finished.runs.length, 1);
  assert.equal((await getExperimentRun(finished.runs[0].id)).session.source.taskId, draft.id);
});

test("a saved creator configuration resumes in Agent and still requires approval", async (t) => {
  const { post, upstreamFetch } = await setup(t, "192.0.2.25", () => { throw new Error("Unexpected model request"); });
  const engine = getExperimentEngine("sorting");
  const config = engine.preset(1);
  const session = await createAIExperimentSession("比较排序。", engine.id, engine.version, config, model, "compare");
  const proposal = (await post("start", null, { goal: session.question, sessionId: session.id, importPlan: true })).task;
  assert.equal(proposal.phase, "confirm");
  assert.deepEqual(proposal.pending[0].config, config);
  assert.equal(await getExperimentRun(proposal.pending[0].id), null);
  assert.equal((await getActiveAgentTask()).id, proposal.id);
  const finished = (await post("approve", proposal)).task;
  assert.equal(finished.runs.length, 1);
  assert.equal((await post("approve", proposal)).http, 409);
  assert.equal(upstreamFetch.mock.callCount(), 0);
});

test("one dialogue routes chat, writing, knowledge, clarification and external requests through the configured model", async (t) => {
  const messages = ["今天想放松一下。", "写一段雨后街角的开头。", "环形队列为什么需要取模？", "帮我弄一下这个。", "我是说，把上一段改得轻快些。", "替我发送邮件。"];
  const responses = [
    { action: "answer", observation: "去窗边坐一会儿，给自己倒杯水。" },
    { action: "answer", observation: "雨歇了。\n街角的招牌在水里亮了一下。" },
    { action: "answer", observation: "取模会让下标绕回起点。" },
    { action: "clarify", observation: "你想改哪一段？" },
    { action: "answer", observation: "雨一停，街灯就踩着水花亮起来。" },
    { action: "unsupported", observation: "我可以起草邮件。这里没有发送工具。" },
  ];
  let index = 0;
  const { post } = await setup(t, "192.0.2.14", (input) => {
    assert.equal(input.message, messages[index]);
    assert.deepEqual(input.conversation.map(({ message, reply }) => [message, reply]), messages.slice(0, index).map((message, offset) => [message, responses[offset].observation]));
    return responses[index++];
  });
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: `Bearer ${key}` };
  let task = (await post("start", null, { goal: messages[0] }, headers)).task;
  for (const message of messages) {
    task = (await post("message", task, { message }, headers)).task;
    assert.equal(task.dialogue.turns.at(-1).reply, responses[index - 1].observation);
    assert.equal(task.dialogue.turns.at(-1).action, responses[index - 1].action);
    assert.equal(task.requests, 0);
    assert.deepEqual(task.pending, []);
    assert.deepEqual(task.runs, []);
  }
  assert.equal((await post("status", task)).task.dialogue.turns.length, 6);
  assert.equal((await post("approve", task)).http, 409);
});

test("experiment follow-ups share the authorized history, revise a pending proposal and explain real Run evidence", async (t) => {
  const calls = [
    (input) => { assert.equal(input.message, "帮我研究 CPU 调度。"); return first; },
    (input) => {
      assert.equal(input.pendingTools.length, 2);
      assert.equal(input.conversation[0].message, "帮我研究 CPU 调度。");
      return { action: "run", observation: "用原来的进程跑轮转。", calls: [call("rr", 2)] };
    },
    (input) => {
      assert.equal(input.runs[0].metrics.waiting, "6.00");
      assert.equal(input.runs[0].config.policy, "rr");
      assert.ok(input.evidenceOptions.includes("r1-r1-waiting"));
      assert.equal(input.runDetails[0].switchingConsumesTime, false);
      assert.equal(input.selectedRound, 1);
      assert.deepEqual(input.diagnoses.map(({ round, evidence }) => ({ round, evidence })), [{ round: 1, evidence: ["waiting"] }]);
      return { action: "explain", observation: "误把切换次数算成耗时。", evidence: ["r1-r1-waiting"] };
    },
    (input) => {
      assert.equal(input.conversation.at(-1).action, "explain");
      assert.equal(input.runs[0].config.quantum, 2);
      return { action: "run", observation: "沿用进程，把时间片调大。", calls: [call("rr", 4)] };
    },
  ];
  const { post } = await setup(t, "192.0.2.15", (input) => calls.shift()(input));
  const goal = "帮我研究 CPU 调度。";
  let task = (await post("start", null, { goal })).task;
  task = (await post("message", task, { message: goal })).task;
  const original = task;
  task = (await post("message", task, { message: "换成时间片轮转。" })).task;
  assert.equal(task.pending.length, 1);
  assert.equal(task.pending[0].config.policy, "rr");
  assert.equal((await post("approve", original)).http, 409);
  assert.equal(await getExperimentRun(task.pending[0].id), null);
  task = (await post("approve", task)).task;
  const selectedRunId = task.runs[0].id;
  await saveDiagnosis({ runId: selectedRunId, model, promptVersion: 3, createdAt: new Date().toISOString(),
    evidence: ["waiting"], conclusion: "平均等待为 6。", explanation: "本轮使用固定时间片。", suggestion: "试一个更大的时间片。" });
  assert.equal((await post("message", task, { message: "看看这轮。", selectedRunId: randomUUID() })).http, 404);
  task = (await post("message", task, { message: "为什么等待时间变长了？", selectedRunId })).task;
  assert.equal(task.dialogue.turns.at(-1).action, "explain");
  assert.equal(task.dialogue.turns.at(-1).reply, "");
  assert.deepEqual(task.dialogue.turns.at(-1).scheduling[0].processes.map(({ after }) => after), [7, 5, 6]);
  assert.equal(task.runs.length, 1);
  task = (await post("message", task, { message: "那试试更大的时间片。" })).task;
  assert.equal(task.phase, "confirm");
  assert.deepEqual(task.pending[0].config.processes, processes);
  assert.equal(task.pending[0].config.quantum, 4);
  assert.equal(await getExperimentRun(task.pending[0].id), null);
  assert.ok(await getExperimentRun(task.runs[0].id));
  const imported = (await post("start", null, { goal: "解释这轮", sessionId: task.runs[0].sessionId, runId: task.runs[0].id })).task;
  assert.equal(imported.runs[0].id, task.runs[0].id);
  assert.equal((await post("start", null, { goal: "假冒", sessionId: imported.id, runId: task.runs[0].id })).http, 404);
});

test("an elliptical request after a knowledge answer proposes and executes the same comparison", async (t) => {
  const topic = "二叉树的先序遍历与后序遍历";
  const question = "先序遍历和后序遍历有什么区别？";
  const reply = "先序先访问根，后序最后访问根。";
  const goal = "比较同一棵树的先序和后序";
  const { post } = await setup(t, "192.0.2.21", (input) => {
    if (input.stage === "plan") {
      assert.deepEqual(input.focus, { topic, goal });
      assert.equal(input.message, undefined);
      assert.equal(input.request, "帮我设计一个实验");
      assert.ok(input.tools.some(({ tool }) => tool === "tree-traversal"));
      return { action: "run", plan: ["用同一棵树对比"], observation: "看看根节点何时出现。",
        calls: [{ tool: "tree-traversal", parameters: "preset" }] };
    }
    if (input.message === question) return { action: "answer", observation: reply, focus: { topic } };
    assert.equal(input.message, "帮我设计一个实验");
    assert.equal(input.focus.topic, topic);
    assert.deepEqual(input.conversation, [{ message: question, reply, action: "answer", evidence: [] }]);
    assert.deepEqual(input.lastExchange, input.conversation[0]);
    assert.equal(input.phase, "draft");
    assert.equal(input.tools, undefined);
    return { action: "plan", focus: { topic, goal } };
  });
  let task = (await post("start", null, { goal: question })).task;
  task = (await post("message", task, { message: question })).task;
  task = (await post("status", task)).task;
  assert.equal(task.dialogue.focus.topic, topic);
  task = (await post("message", task, { message: "帮我设计一个实验" })).task;
  assert.equal(task.phase, "confirm");
  assert.equal(task.dialogue.requests, 3);
  assert.equal(task.experimentGoal, goal);
  assert.equal(task.pending[0].tool, "tree-traversal");
  assert.equal(task.pending[0].config.goalLabel, goal);
  assert.equal(await getExperimentRun(task.pending[0].id), null);
  task = (await post("message", task, { message: "确认" })).task;
  const { results } = await getExperimentRun(task.runs[0].id);
  assert.equal(results.kind, "tree-traversal");
  assert.deepEqual(results.traversals.find(({ order }) => order === "preorder").values, [4, 2, 1, 3, 7, 9]);
  assert.deepEqual(results.traversals.find(({ order }) => order === "postorder").values, [1, 3, 2, 9, 7, 4]);
});

test("changing topic clears a pending plan and a later edit keeps the selected defaults", async (t) => {
  const topic = "轮转调度的时间片";
  const goal = "观察轮转调度等待时间";
  const networkQuestion = "用实验比较两种延迟路径。";
  const responses = [
    () => ({ action: "run", focus: { topic: "网络链路延迟", goal: "观察网络选路" }, plan: ["建立网络"],
      observation: "用模拟链路观察选路。", calls: [{ tool: "network-transmission", parameters: "preset" }] }),
    (input) => {
      assert.equal(input.currentExperiment.tool, "network-transmission");
      return { action: "answer", observation: "时间片用来限制一次运行多久。", focus: { topic, switchTopic: true } };
    },
    (input) => {
      assert.equal(input.focus.topic, topic);
      assert.equal(input.currentExperiment, undefined);
      assert.deepEqual(input.plan, []);
      assert.deepEqual(input.pendingTools, []);
      assert.equal(input.conversation[0].message, networkQuestion);
      return { action: "plan", focus: { topic, goal, defaults: "allowed" } };
    },
    (input) => {
      assert.equal(input.stage, "plan");
      assert.equal(input.focus.defaults, "allowed");
      assert.deepEqual(input.tools.find((entry) => entry.tool === tool).preset.processes, processes);
      return { action: "run", plan: ["模拟轮转调度"],
        observation: "选一组示例进程。", calls: [{ tool, parameters: "preset" }] };
    },
    (input) => {
      assert.equal(input.focus.defaults, "allowed");
      assert.equal(input.focus.goal, goal);
      assert.equal(input.currentExperiment.config.quantum, 2);
      return { action: "plan", focus: { topic, goal, constraints: "时间片改到 5" } };
    },
    (input) => {
      assert.equal(input.stage, "plan");
      assert.equal(input.focus.defaults, "allowed");
      assert.equal(input.focus.constraints, "时间片改到 5");
      assert.equal(input.request, "只把时间片改到 5。");
      assert.equal(input.revisionBase.config.quantum, 2);
      return { action: "run", observation: "只调整时间片。", calls: [{ tool, parameters: { quantum: 5 } }] };
    },
  ];
  const { post } = await setup(t, "192.0.2.22", (input) => responses.shift()(input));
  let task = (await post("start", null, { goal: networkQuestion })).task;
  const previous = (await post("message", task, { message: networkQuestion })).task;
  assert.equal(previous.phase, "confirm");
  task = (await post("message", previous, { message: "换个话题，轮转调度的时间片是什么？" })).task;
  assert.equal(task.phase, "draft");
  assert.equal(task.experimentGoal, undefined);
  assert.equal((await post("approve", previous)).http, 409);
  task = (await post("message", task, { message: "试一下，数据你来定。" })).task;
  const base = task.pending[0].config;
  assert.deepEqual(base.processes, processes);
  task = (await post("message", task, { message: "只把时间片改到 5。" })).task;
  assert.deepEqual(task.pending[0].config, { ...base, quantum: 5 });
  assert.equal(await getExperimentRun(task.pending[0].id), null);
  task = (await post("approve", task)).task;
  assert.equal(task.runs.length, 1);
  assert.equal(task.runs[0].config.quantum, 5);
  assert.ok(task.runs[0].metrics.waiting);
  assert.equal(await getExperimentRun(previous.pending[0].id), null);
});

test("a completed run remains available as history after switching to an unsupported topic", async (t) => {
  const topic = "真实数据库的查询执行计划";
  const { post } = await setup(t, "192.0.2.23", (input) => {
    if (input.stage === "plan") {
      assert.equal(input.focus.topic, topic);
      assert.deepEqual(input.runs, []);
      return { action: "unsupported", observation: "这里无法连接你的真实数据库。" };
    }
    if (!input.conversation.length) return sortingPlan;
    if (input.conversation.length === 1) return { action: "answer", observation: "查询计划描述如何访问表和索引。",
      focus: { topic, switchTopic: true } };
    assert.equal(input.focus.topic, topic);
    assert.equal(input.currentExperiment, undefined);
    assert.equal(input.runs[0].currentTopic, false);
    assert.equal(input.runs[0].tool, "sorting");
    return { action: "plan", focus: { topic, goal: "读取真实生产数据库的查询执行计划" } };
  });
  let task = (await post("start", null, { goal: "比较排序。" })).task;
  task = (await post("message", task, { message: "比较排序。" })).task;
  task = (await post("approve", task)).task;
  const runId = task.runs[0].id;
  task = (await post("message", task, { message: "换个话题，如何查看我的生产数据库的查询计划？" })).task;
  task = (await post("message", task, { message: "帮我在我的数据库里试一下。" })).task;
  assert.equal(task.dialogue.turns.at(-1).action, "unsupported");
  assert.deepEqual(task.pending, []);
  assert.deepEqual(task.runs.map(({ id }) => id), [runId]);
  assert.ok(await getExperimentRun(runId));
});

test("failed dialogue requests preserve history and cannot smuggle tool calls through a text answer", async (t) => {
  let output = { action: "answer", observation: "早上好。" };
  const { post } = await setup(t, "192.0.2.16", () => output);
  let task = (await post("start", null, { goal: "你好" })).task;
  task = (await post("message", task, { message: "你好" })).task;
  output = new Response(null, { status: 503 });
  task = (await post("message", task, { message: "换个说法。" })).task;
  assert.equal(task.dialogue.pending, "换个说法。");
  assert.ok(task.dialogue.error);
  assert.equal(task.dialogue.turns.length, 1);
  output = { action: "answer", observation: "我做完了。", calls: [call("rr", 3)] };
  task = (await post("retry-message", task)).task;
  assert.ok(task.dialogue.error);
  assert.deepEqual(task.pending, []);
  output = { action: "answer", observation: "早呀。今天想聊点什么？" };
  task = (await post("retry-message", task)).task;
  assert.equal(task.dialogue.turns.at(-1).message, "换个说法。");
  assert.equal(task.dialogue.turns.length, 2);
  assert.equal(task.dialogue.error, undefined);
});

test("a free quota pause preserves a pending plan and retries only the planning request", async (t) => {
  let now = Math.floor(Date.now() / 60_000) * 60_000 + 1_000;
  t.mock.method(Date, "now", () => now);
  const experiment = "比较冒泡排序和快速排序。";
  let classified = 0;
  let planned = 0;
  const { post } = await setup(t, "192.0.2.47", (input) => {
    if (input.stage === "plan") {
      planned++;
      assert.equal(input.request, experiment);
      return sortingPlan;
    }
    if (input.message === experiment) {
      classified++;
      return { action: "plan", focus: { topic: "冒泡排序和快速排序", goal: "比较操作次数" } };
    }
    return { action: "answer", observation: "你好。" };
  });
  let task = (await post("start", null, { goal: "你好" })).task;
  const perMinute = Math.min(platformQuota.visitorPerMinute, platformQuota.totalPerMinute);
  for (let i = 1; i < perMinute; i++) task = (await post("message", task, { message: "你好" })).task;
  task = (await post("message", task, { message: experiment })).task;
  assert.deepEqual([classified, planned], [1, 0]);
  assert.equal(task.dialogue.pending, experiment);
  assert.equal(task.dialogue.cooldown.provider, "siliconflow");
  assert.equal(task.dialogue.cooldown.until, now + 59_000);
  assert.deepEqual(task.pending, []);

  const restored = (await post("status", task)).task;
  const early = await post("retry-message", restored);
  assert.equal(early.http, 429);
  assert.equal(early.retryAfter, 59);
  assert.deepEqual((await post("status", task)).task, restored);

  now += 60_000;
  const resumed = (await post("retry-message", restored)).task;
  assert.deepEqual([classified, planned], [1, 1]);
  assert.equal(resumed.dialogue.pending, undefined);
  assert.equal(resumed.dialogue.pendingPlan, undefined);
  assert.equal(resumed.dialogue.cooldown, undefined);
  assert.equal(resumed.phase, "confirm");
  assert.equal(await getExperimentRun(resumed.pending[0].id), null);
  const quota = structuredClone(globalThis.algoVersePlatformQuota);
  const ran = (await post("approve", resumed)).task;
  assert.equal(ran.runs.length, 1);
  assert.equal((await post("status", ran)).http, 200);
  assert.equal((await post("sorting-replay", ran, { runId: ran.runs[0].id })).http, 200);
  assert.deepEqual(globalThis.algoVersePlatformQuota, quota);
});

test("personal workbench plans and explains multiple real runs after the old minute limits", async (t) => {
  const now = Date.now();
  t.mock.method(Date, "now", () => now);
  const previous = globalThis.algoVerseAILimits;
  delete globalThis.algoVerseAILimits;
  t.after(() => { globalThis.algoVerseAILimits = previous; });
  const experiment = "比较冒泡排序和快速排序。";
  const secondExperiment = "用另一组数据比较排序。";
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: `Bearer ${key}` };
  const planning = Promise.withResolvers();
  const finishPlan = Promise.withResolvers();
  let blankPlanAttempts = 2;
  const { post, upstreamFetch, values } = await setup(t, "192.0.2.49", async (input) => {
    if (input.stage === "plan") {
      if (input.request === secondExperiment) {
        planning.resolve();
        await finishPlan.promise;
        return { ...sortingPlan, calls: [{ tool: "sorting", parameters: { goalLabel: "比较排序", values: [7, 3, 4, 2] } }] };
      }
      if (blankPlanAttempts > 0) {
        blankPlanAttempts--;
        return modelReply(" ");
      }
      return sortingPlan;
    }
    if (input.message === experiment || input.message === secondExperiment) return { action: "plan", focus: { topic: "排序", goal: "比较操作次数" } };
    if (input.message === "解释实测") {
      return { action: "explain", observation: "比较次数见实测。", evidence: [`r${input.selectedRound}-r${input.selectedRound}-comparisons`] };
    }
    if (input.observations) return { metric: input.observations[0].id, next: input.steps[0].id };
    return { action: "answer", observation: "你好。" };
  });
  let task = (await post("start", null, { goal: "你好" }, headers)).task;
  assert.equal(upstreamFetch.mock.callCount(), 0);
  for (let i = 0; i < 13; i++) {
    task = (await post("message", task, { message: "你好" }, headers)).task;
    assert.equal(task.dialogue.turns.length, i + 1);
  }
  task = (await post("message", task, { message: experiment }, headers)).task;
  const taskId = task.id;
  assert.match(task.dialogue.error, /未返回正文/);
  assert.equal(task.dialogue.pending, experiment);
  assert.equal(task.dialogue.turns.length, 13);
  assert.equal(task.runs.length, 0);
  const beforeRecovery = upstreamFetch.mock.callCount();
  task = (await post("retry-message", task, {}, headers)).task;
  assert.equal(task.id, taskId);
  assert.equal(upstreamFetch.mock.callCount(), beforeRecovery + 1);
  assert.equal(task.dialogue.turns.filter(({ message }) => message === experiment).length, 1);
  assert.equal(task.phase, "confirm");
  assert.equal(task.dialogue.cooldown, undefined);
  assert.equal(await getExperimentRun(task.pending[0].id), null);
  const planCalls = upstreamFetch.mock.callCount();
  task = (await post("approve", task)).task;
  assert.equal(task.runs.length, 1);
  assert.equal((await post("sorting-replay", task, { runId: task.runs[0].id })).http, 200);
  assert.equal(upstreamFetch.mock.callCount(), planCalls);
  task = (await post("message", task, { message: "解释实测", selectedRunId: task.runs[0].id }, headers)).task;
  assert.equal(task.dialogue.turns.at(-1).action, "explain");

  const operationId = randomUUID();
  const owner = values.get("algoverse_visitor");
  const nextPlan = post("message", task, { message: secondExperiment, operationId }, headers);
  await Promise.race([planning.promise, nextPlan.then(() => assert.fail("The second plan did not reach the provider"))]);
  try {
    const duplicate = await post("message", task, { message: secondExperiment, operationId }, headers);
    assert.equal(duplicate.task.id, task.id);
    assert.equal(duplicate.task.dialogue.operationId, operationId);
    const conflict = await post("message", duplicate.task, { message: "另一条指令", operationId: randomUUID() }, headers);
    assert.equal(conflict.http, 409);
    assert.equal(conflict.message, "当前请求还在处理。");
    values.clear();
    assert.equal((await post("status", task)).http, 404);
    const other = (await post("start", null, { goal: "独立访客的问题" }, headers)).task;
    assert.notEqual(other.id, task.id);
    const reply = (await post("message", other, { message: "你好" }, headers)).task;
    assert.equal(reply.dialogue.turns.length, 1);
  } finally {
    values.set("algoverse_visitor", owner);
    finishPlan.resolve();
  }
  task = (await nextPlan).task;
  assert.equal(task.phase, "confirm");
  assert.equal(task.dialogue.turns.filter((turn) => turn.operationId === operationId).length, 1);
  task = (await post("approve", task)).task;
  assert.equal(task.runs.length, 2);
  task = (await post("message", task, { message: "解释实测", selectedRunId: task.runs[1].id }, headers)).task;
  assert.equal(task.dialogue.turns.at(-1).action, "explain");
  assert.equal(new Set(task.runs.map(({ id }) => id)).size, 2);
  assert.equal(upstreamFetch.mock.callCount(), 22);
  for (const [index, { id: runId }] of task.runs.entries()) {
    const diagnose = () => diagnosisPOST(new Request(`https://algoverse.test/api/experiments/runs/${runId}/diagnosis`, {
      method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: "{}",
    }), { params: Promise.resolve({ runId }) });
    const response = await diagnose();
    assert.equal(response.status, 200);
    const { diagnosis } = await response.json();
    assert.equal(diagnosis.runId, runId);
    assert.equal(diagnosis.model, "deepseek-flash");
    assert.equal((await diagnose()).status, 200);
    assert.equal(upstreamFetch.mock.callCount(), 23 + index);
  }
  assert.ok(upstreamFetch.mock.calls.every(({ arguments: [url] }) => url === "https://api.deepseek.com/chat/completions"));
  assert.equal(globalThis.algoVersePlatformQuota, undefined);
});

test("a personal provider 429 pauses analysis and preserves the saved run", async (t) => {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  let attempt = 0;
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: `Bearer ${key}` };
  const { post } = await setup(t, "192.0.2.48", (input) => {
    if (!input.runs.length) return sortingPlan;
    if (++attempt === 1) return new Response(null, { status: 429, headers: { "Retry-After": "8" } });
    assert.equal(input.selectedRound, 1);
    return { action: "explain", observation: "比较次数见实测。", evidence: ["r1-r1-comparisons"] };
  });
  let task = (await post("start", null, { goal: "比较排序。" })).task;
  task = (await post("message", task, { message: "比较排序。" }, headers)).task;
  task = (await post("approve", task)).task;
  const runId = task.runs[0].id;
  task = (await post("message", task, { message: "分析刚才结果", selectedRunId: runId }, headers)).task;
  assert.equal(task.dialogue.errorCode, "upstream_rate_limit");
  assert.equal(task.dialogue.error, "服务商限流。请稍后重试。");
  assert.equal(task.dialogue.cooldown.until, now + 8_000);
  assert.equal(task.dialogue.pending, "分析刚才结果");
  assert.equal(task.runs[0].id, runId);
  const early = await post("retry-message", task, {}, headers);
  assert.equal(early.http, 429);
  assert.equal(early.retryAfter, 8);
  assert.equal(attempt, 1);
  now += 8_001;
  task = (await post("retry-message", task, {}, headers)).task;
  assert.equal(task.dialogue.turns.at(-1).action, "explain");
  assert.equal(task.runs[0].id, runId);
});

test("compact tool catalogs keep every planning and analysis tool, preset and schema constraint", (t) => {
  const bytes = (value) => Buffer.byteLength(JSON.stringify(value));
  for (const tools of [agentPlanningTools(42), agentTools]) {
    const compact = compactAgentCatalog(tools);
    assert.ok(compact.sharedInputSchema);
    assert.deepEqual(compact.tools.map((entry) => ({ ...entry, inputSchema: { ...compact.sharedInputSchema, ...entry.inputSchema } })), tools);
    assert.ok(bytes(compact) < bytes({ tools }));
    t.diagnostic(`${tools.length} tools: ${bytes({ tools })} -> ${bytes(compact)} UTF-8 bytes`);
  }
});

test("registered comparison names and exact examples identify a tool without treating questions as plans", () => {
  assert.equal(recognizeAgentPlan("比较冒泡排序和快速排序。").tool, "sorting");
  assert.equal(recognizeAgentPlan("对比 Dijkstra and A*。").tool, "pathfinding");
  assert.equal(recognizeAgentPlan("用 page-replacement 做实验").tool, "page-replacement");
  for (const { text, tool } of Object.values(experimentQuestions).flat()) {
    assert.equal(recognizeAgentPlan(text).tool, tool);
    assert.equal(recognizeAgentPlan(text).focus.defaults, "forbidden");
  }
  for (const text of ["什么是快速排序？", "比较冒泡排序和快速排序有什么区别？", "不要用页面置换做实验",
    "沿用刚才的参数", "比较冒泡排序和快速排序，再比较内存占用", "帮我验证刚才的算法"])
    assert.equal(recognizeAgentPlan(text), undefined, text);
});

test("a clear new DeepSeek experiment sends one real planning request with only the registered candidate", async (t) => {
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: `Bearer ${key}` };
  const message = "比较冒泡排序和快速排序。";
  const { post, upstreamFetch } = await setup(t, "192.0.2.51", (input) => {
    assert.equal(input.stage, "plan");
    assert.equal(input.request, message);
    assert.deepEqual(input.tools.map(({ tool }) => tool), ["sorting"]);
    assert.deepEqual({ ...input.sharedInputSchema, ...input.tools[0].inputSchema }, agentTools.find(({ tool }) => tool === "sorting").inputSchema);
    return sortingPlan;
  });
  let task = (await post("start", null, { goal: message })).task;
  const operationId = randomUUID();
  const response = await post("message", task, { message, operationId }, headers);
  assert.equal(response.task.phase, "confirm");
  assert.equal(response.task.dialogue.requests, 1);
  assert.equal(await getExperimentRun(response.task.pending[0].id), null);
  assert.equal((await post("message", task, { message, operationId }, headers)).task.revision, response.task.revision);
  assert.equal(upstreamFetch.mock.callCount(), 1);
  task = (await post("approve", response.task)).task;
  assert.equal(task.runs.length, 1);
  assert.deepEqual((await getExperimentRun(task.runs[0].id)).results.bubble.sorted, [1, 2, 5, 9]);
  assert.equal(upstreamFetch.mock.callCount(), 1);
});

test("an explicit example cannot substitute a different registered tool or a default preset", async (t) => {
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: `Bearer ${key}` };
  const { text: message } = experimentQuestions.algorithms[0];
  for (const [ip, calls] of [["192.0.2.52", [{ tool: "pathfinding", parameters: { goalLabel: "其他实验", map: { kind: "random", difficulty: "normal" } } }]],
    ["192.0.2.53", [{ tool: "sorting", parameters: "preset" }]]]) {
    await t.test(ip, async (sub) => {
      const { post, upstreamFetch } = await setup(sub, ip, (input) => {
        assert.equal(input.stage, "plan");
        assert.equal(input.request, message);
        assert.equal(input.focus.defaults, "forbidden");
        return { ...sortingPlan, calls };
      });
      const task = (await post("start", null, { goal: message })).task;
      const result = (await post("message", task, { message }, headers)).task;
      assert.match(result.dialogue.error, /格式有误/);
      assert.deepEqual(result.pending, []);
      assert.deepEqual(result.runs, []);
      assert.equal(upstreamFetch.mock.callCount(), 2);
    });
  }
});

test("a request with prior conversational context still uses the model to resolve intent", async (t) => {
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: `Bearer ${key}` };
  const message = "比较冒泡排序和快速排序。";
  const greeting = "请先记住我要限制输入数据。";
  const { post, upstreamFetch } = await setup(t, "192.0.2.54", (input) => {
    if (input.message === greeting) return { action: "answer", observation: "请给定输入数据。" };
    if (input.stage === "plan") {
      assert.deepEqual(input.tools.map(({ tool }) => tool), ["sorting"]);
      return sortingPlan;
    }
    assert.equal(input.message, message);
    assert.equal(input.conversation.at(-1).message, greeting);
    return { action: "plan", focus: { topic: "排序", goal: "比较两种排序" } };
  });
  let task = (await post("start", null, { goal: message })).task;
  task = (await post("message", task, { message: greeting }, headers)).task;
  task = (await post("message", task, { message }, headers)).task;
  assert.equal(task.phase, "confirm");
  assert.equal(upstreamFetch.mock.callCount(), 3);
});

test("a complex request keeps all named tool candidates and waits for confirmation", async (t) => {
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: "Bearer " + key };
  const message = "用 [7,2,9,1,5] 比较冒泡排序和快速排序，再用 Dijkstra 观察网格上的访问节点。";
  const { post, upstreamFetch } = await setup(t, "192.0.2.59", (input) => {
    if (input.stage !== "plan") return { action: "plan", focus: { topic: "排序与网格寻路", goal: "观察排序和路径访问节点" } };
    assert.deepEqual(new Set(input.tools.map(({ tool }) => tool)), new Set(["sorting", "pathfinding"]));
    return { ...sortingPlan, calls: [...sortingPlan.calls, { tool: "pathfinding", parameters: "preset" }] };
  });
  const draft = (await post("start", null, { goal: message })).task;
  const result = (await post("message", draft, { message }, headers)).task;
  assert.equal(result.phase, "confirm");
  assert.deepEqual(result.pending.map(({ tool }) => tool), ["sorting", "pathfinding"]);
  assert.deepEqual(result.runs, []);
  for (const proposal of result.pending) assert.equal(await getExperimentRun(proposal.id), null);
  assert.equal(upstreamFetch.mock.callCount(), 2);
});

test("weak tool matches use the full catalog on the first plan", async (t) => {
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: "Bearer " + key };
  const message = "想设计一个可重复的实验，比较不同输入如何影响结果。";
  const { post, upstreamFetch } = await setup(t, "192.0.2.60", (input) => {
    if (input.stage !== "plan") return { action: "plan", focus: { topic: "输入", goal: "比较输入变化带来的差异" } };
    assert.equal(input.tools.length, agentTools.length);
    return { action: "clarify", observation: "要比较哪个算法？" };
  });
  const draft = (await post("start", null, { goal: message })).task;
  const result = (await post("message", draft, { message }, headers)).task;
  assert.equal(result.dialogue.turns[0].action, "clarify");
  assert.equal(upstreamFetch.mock.callCount(), 2);
});

test("a missed candidate expands the tool list once using the same saved intent", async (t) => {
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: "Bearer " + key };
  const message = "比较冒泡排序和快速排序，并增加一种可以说明堆结构的对照。";
  const focus = { topic: "冒泡排序与快速排序", goal: "比较排序并对照堆结构" };
  let plans = 0;
  let draft;
  const { post, upstreamFetch } = await setup(t, "192.0.2.61", async (input) => {
    if (input.stage !== "plan") return { action: "plan", focus };
    assert.deepEqual(input.focus, focus);
    const saved = await getAgentTask(draft.id);
    assert.deepEqual(saved.dialogue.pendingPlan, focus);
    if (++plans === 1) {
      assert.deepEqual(input.tools.map(({ tool }) => tool), ["sorting"]);
      return { action: "expand_catalog" };
    }
    assert.equal(input.tools.length, agentTools.length);
    return { action: "unsupported", observation: "现有工具不能完成所需的完整对照。" };
  });
  draft = (await post("start", null, { goal: message })).task;
  const result = (await post("message", draft, { message }, headers)).task;
  assert.equal(plans, 2);
  assert.equal(upstreamFetch.mock.callCount(), 3);
  assert.equal(result.dialogue.requests, 3);
  assert.equal(result.dialogue.turns[0].action, "unsupported");
  assert.deepEqual(result.pending, []);
  assert.deepEqual(result.runs, []);
});

test("status reads expose saved intent before planning finishes and restore the same operation after disconnect", { timeout: 5000 }, async (t) => {
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: "Bearer " + key };
  const message = "用 [7,2,9,1,5] 比较冒泡排序和快速排序的操作次数。";
  const operationId = randomUUID();
  const intentStarted = Promise.withResolvers();
  const finishIntent = Promise.withResolvers();
  const planStarted = Promise.withResolvers();
  const finishPlan = Promise.withResolvers();
  const { post, upstreamFetch } = await setup(t, "192.0.2.62", async (input) => {
    if (input.stage === "plan") {
      planStarted.resolve();
      return finishPlan.promise;
    }
    intentStarted.resolve();
    return finishIntent.promise;
  });
  const draft = (await post("start", null, { goal: message })).task;
  const browser = new AbortController();
  let submitted = false;
  const begin = performance.now();
  const original = post("message", draft, { message, operationId }, headers, browser.signal).finally(() => { submitted = true; });
  let planSeen;
  try {
    await Promise.race([intentStarted.promise, original.then(() => assert.fail("expected intent to be in flight"))]);
    const identifying = (await post("status", draft)).task;
    assert.equal(agentOperationProgress(identifying, operationId).stage, "intent");
    assert.equal(agentOperationProgress(identifying, randomUUID()), undefined);
    finishIntent.resolve({ action: "plan", focus: { topic: "冒泡排序与快速排序", goal: "比较同一输入的操作次数" } });
    await Promise.race([planStarted.promise, original.then(() => assert.fail("expected planning to be in flight"))]);
    const planning = (await post("status", draft)).task;
    planSeen = Math.round(performance.now() - begin);
    assert.equal(submitted, false);
    assert.equal(agentOperationProgress(planning, operationId).stage, "plan");
    assert.equal(planning.pending.length, 0);

    browser.abort();
    const refreshed = (await post("status", draft)).task;
    assert.equal(agentOperationProgress(refreshed, operationId).stage, "plan");
    assert.equal((await post("message", draft, { message, operationId }, headers)).task.revision, refreshed.revision);
    assert.equal(upstreamFetch.mock.callCount(), 2);
  } finally {
    finishIntent.resolve({ action: "plan", focus: { topic: "排序", goal: "比较排序" } });
    finishPlan.resolve(sortingPlan);
  }
  const result = (await original).task;
  const restored = (await post("status", draft)).task;
  const readySeen = Math.round(performance.now() - begin);
  assert.equal(restored.revision, result.revision);
  assert.equal(agentOperationProgress(restored, operationId).stage, "ready");
  assert.equal(restored.phase, "confirm");
  assert.equal(await getExperimentRun(restored.pending[0].id), null);
  assert.equal(upstreamFetch.mock.callCount(), 2);
  t.diagnostic('saved intent visible in ' + planSeen + ' ms, validated proposal in ' + readySeen + ' ms (mock upstream)');
});

test("an expired operation only resumes with a new operation ID and reuses its saved intent", async (t) => {
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: "Bearer " + key };
  const message = "对同一组数比较冒泡排序和快速排序。";
  const operationId = randomUUID();
  const { post, upstreamFetch } = await setup(t, "192.0.2.63", (input) => {
    assert.equal(input.stage, "plan");
    return sortingPlan;
  });
  const draft = (await post("start", null, { goal: message })).task;
  const expired = await saveAgentTask(draft, {
    dialogue: { turns: [], requests: 2, pending: message, pendingRound: null, operationId, activeUntil: Date.now() - 1000,
      pendingPlan: { topic: "冒泡排序与快速排序", goal: "比较排序操作次数" } },
  });
  assert.equal(agentOperationProgress((await post("status", expired)).task, operationId).stage, "interrupted");
  assert.equal((await post("retry-message", expired, { operationId }, headers)).task.revision, expired.revision);
  assert.equal(upstreamFetch.mock.callCount(), 0);
  const retryId = randomUUID();
  const retried = (await post("retry-message", expired, { operationId: retryId }, headers)).task;
  assert.equal(agentOperationProgress(retried, retryId).stage, "ready");
  assert.equal(agentOperationProgress(retried, operationId), undefined);
  assert.equal(upstreamFetch.mock.callCount(), 1);
});

test("the shortened planning path saves its intent before the model and retries only the same candidate", async (t) => {
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  let agentDeadline;
  t.mock.method(AbortSignal, "timeout", (ms) => {
    if (ms !== 70_000) return timeout(ms);
    agentDeadline = new AbortController();
    return agentDeadline.signal;
  });
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: `Bearer ${key}` };
  const message = "用 sorting 做实验";
  let calls = 0;
  const { post } = await setup(t, "192.0.2.55", (input) => {
    assert.equal(input.stage, "plan");
    assert.deepEqual(input.tools.map(({ tool }) => tool), ["sorting"]);
    if (++calls === 1) {
      agentDeadline.abort(new DOMException("Deadline exceeded", "TimeoutError"));
      throw agentDeadline.signal.reason;
    }
    return sortingPlan;
  });
  let task = (await post("start", null, { goal: message })).task;
  await post("message", task, { message }, headers);
  task = (await post("status", task)).task;
  assert.equal(task.dialogue.pendingPlan.goal, message);
  assert.equal(task.dialogue.error, "生成实验方案超时，已保留当前进度，可重试。");
  task = (await post("retry-message", task, {}, headers)).task;
  assert.equal(task.phase, "confirm");
  assert.equal(calls, 2);
});

test("an Agent deadline reports a saved timeout and retries planning without reclassifying", async (t) => {
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  let deadline;
  t.mock.method(AbortSignal, "timeout", (ms) => {
    if (ms !== 70_000) return timeout(ms);
    deadline = new AbortController();
    return deadline.signal;
  });
  let classifications = 0;
  let proposals = 0;
  const log = t.mock.method(console, "info", () => {});
  const { post } = await setup(t, "192.0.2.50", ({ stage, tools }) => {
    if (stage === "plan") {
      assert.deepEqual(tools.map(({ tool }) => tool), ["sorting"]);
      if (++proposals === 1) {
        deadline.abort(new DOMException("Deadline exceeded", "TimeoutError"));
        throw deadline.signal.reason;
      }
      return sortingPlan;
    }
    classifications++;
    return { action: "plan", focus: { topic: "冒泡排序与快速排序", goal: "比较操作次数" } };
  });
  const headers = { "X-AI-Provider": "deepseek", "X-AI-Model": "deepseek-flash", Authorization: `Bearer ${key}` };
  const prompt = "对同一组数比较冒泡排序和快速排序。";
  let task = (await post("start", null, { goal: prompt })).task;
  task = (await post("message", task, { message: prompt }, headers)).task;
  task = (await post("status", task)).task;
  assert.equal(task.dialogue.error, "生成实验方案超时，已保留当前进度，可重试。");
  assert.equal(task.dialogue.errorCode, "timeout");
  assert.equal(task.dialogue.pendingPlan.goal, "比较操作次数");
  assert.equal(task.dialogue.pending, prompt);
  assert.equal(task.runs.length, 0);
  task = (await post("retry-message", task, {}, headers)).task;
  assert.deepEqual([classifications, proposals], [1, 2]);
  assert.equal(task.phase, "confirm");
  const logs = log.mock.calls.map(({ arguments: [, json] }) => JSON.parse(json));
  assert.deepEqual(logs.map(({ stage }) => stage), ["intent", "plan", "plan", "plan"]);
  assert.equal(logs[0].traceId, logs[1].traceId);
  assert.equal(logs[2].code, "timeout");
  assert.notEqual(logs[2].traceId, logs[3].traceId);
  assert.ok(!JSON.stringify(logs).includes(prompt) && !JSON.stringify(logs).includes(key));
});

test("a busy free model keeps the provider's retry time on the pending instruction", async (t) => {
  const { post, upstreamFetch } = await setup(t, "192.0.2.51", () => new Response(null, {
    status: 503, headers: { "Retry-After": "20" },
  }));
  const task = (await post("start", null, { goal: "你好" })).task;
  const waiting = (await post("message", task, { message: "你好" })).task;
  assert.equal(waiting.dialogue.cooldown.status, 503);
  assert.equal(waiting.dialogue.pending, "你好");
  const count = upstreamFetch.mock.callCount();
  const early = await post("retry-message", waiting);
  assert.equal(early.http, 503);
  assert.ok(early.retryAfter > 0 && early.retryAfter <= 20);
  assert.equal(upstreamFetch.mock.callCount(), count);
});

test("workbench rejects invented evidence even after a format retry", async (t) => {
  let calls = 0;
  const { post } = await setup(t, "192.0.2.39", () => {
    calls++;
    return { action: "explain", observation: "声称已有数据。", evidence: [{ from: 1, to: 1, metric: "waiting" }] };
  });
  const draft = (await post("start", null, { goal: "查看实验数据。" })).task;
  const result = (await post("message", draft, { message: draft.goal })).task;
  assert.equal(calls, 2);
  assert.match(result.dialogue.error, /格式有误/);
  assert.deepEqual(result.dialogue.turns, []);
  assert.deepEqual(result.pending, []);
  assert.deepEqual(result.runs, []);
});

test("a new message keeps the text of a previous unanswered turn as context", async (t) => {
  const { post } = await setup(t, "192.0.2.17", ({ message, conversation }) => {
    if (message === "写一段雨后的街景。") return new Response(null, { status: 503 });
    assert.deepEqual(conversation, [{ message: "写一段雨后的街景。" }]);
    return { action: "answer", observation: "雨刚停，路灯在水洼里晃。" };
  });
  let task = (await post("start", null, { goal: "写一段雨后的街景。" })).task;
  task = (await post("message", task, { message: "写一段雨后的街景。" })).task;
  task = (await post("message", task, { message: "从路灯开始写。" })).task;
  assert.deepEqual(task.dialogue.turns[0], { message: "写一段雨后的街景。" });
  assert.equal(task.dialogue.turns[1].action, "answer");
});
