import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import { test } from "node:test";

const cookieScope = Symbol.for("algoverse.test.labAssistantCookies");
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { shortCircuit: true, url: "data:text/javascript,export {}" };
    if (specifier === "next/headers") return { shortCircuit: true,
      url: "data:text/javascript,export const cookies=()=>globalThis[Symbol.for('algoverse.test.labAssistantCookies')]; export const headers=()=>new Headers()" };
    if (specifier.startsWith("@/")) return next(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    if (specifier.startsWith(".") && !/\.\w+$/.test(specifier) && context.parentURL?.includes("/src/")) {
      return next(new URL(specifier + ".ts", context.parentURL).href, context);
    }
    return next(specifier, context);
  },
});
const { POST } = await import("../src/app/api/experiments/assistant/route.ts");
const { POST: executeDraft } = await import("../src/app/api/experiments/execute-draft/route.ts");
const { GET: contextGET } = await import("../src/app/api/ai/arlo/context/route.ts");
const { POST: oldCreator } = await import("../src/app/api/experiments/creator/route.ts");
const { POST: oldAgent } = await import("../src/app/api/experiments/agent/route.ts");
const { POST: oldExplanation } = await import("../src/app/api/experiments/runs/[runId]/explanation/route.ts");
const { POST: oldDiagnosis } = await import("../src/app/api/experiments/runs/[runId]/diagnosis/route.ts");
const { getExperimentEngine } = await import("../src/lib/experimentEngines.ts");
const { labDirectory } = await import("../src/lib/experimentCatalog.ts");
const { getStudioTask, studioTasks } = await import("../src/lib/labTasks/index.ts");
const { validatedLabSource } = await import("../src/lib/server/labDraft.ts");
const { canDraftStudioTask } = await import("../src/lib/labDraft.ts");
const { experimentReviewTopics } = await import("../src/lib/knowledge.ts");
const { experimentEvidence } = await import("../src/lib/experiments/evidence.ts");

const userId = "a1".repeat(12);
const engine = getExperimentEngine("sorting");
const topic = experimentReviewTopics(engine.id)[0].topic.id;
const question = "顺序会影响比较次数吗？";
const hypothesis = "倒序需要更多次交换。";
const ask = (body, headers) => POST(new Request("https://algoverse.test/api/experiments/assistant", {
  method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body),
}));

function setup(t) {
  const environment = process.env.ALGOVERSE_UNIFIED_LOCAL;
  const previousToken = process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN;
  process.env.ALGOVERSE_UNIFIED_LOCAL = "true";
  process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN = randomBytes(32).toString("hex");
  const cookies = new Map([["refreshToken", { value: "test-native-session" }]]);
  globalThis[cookieScope] = cookies;
  t.after(() => {
    delete globalThis[cookieScope];
    if (environment === undefined) delete process.env.ALGOVERSE_UNIFIED_LOCAL;
    else process.env.ALGOVERSE_UNIFIED_LOCAL = environment;
    if (previousToken === undefined) delete process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN;
    else process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN = previousToken;
  });
  const calls = [];
  const records = new Map();
  const bridge = { userId, result: { idea: "检查交换次数。", next: "只改输入顺序。", evidence: ["B.swaps"] } };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(String(url), "http://127.0.0.1:3087/api/auth/algoverse");
    assert.equal(init.headers.Cookie, "refreshToken=test-native-session");
    const body = JSON.parse(init.body);
    if (body.action === "session") return Response.json({ user: { id: bridge.userId } });
    if (body.action === "ai-complete") {
      assert.equal(body.expectedUserId, bridge.userId);
      assert.equal(Object.hasOwn(body, "choice"), false);
      calls.push(body);
      return Response.json({ model: { label: "本地测试模型" }, text: JSON.stringify(bridge.result) });
    }
    assert.equal(body.owner, "user." + bridge.userId);
    const key = [body.owner, body.namespace, body.key].join("/");
    if (body.action === "replace") {
      records.set(key, body.payload);
      return new Response(null, { status: 204 });
    }
    if (body.action === "once" && !records.has(key)) records.set(key, body.payload);
    else assert.equal(body.action, "read");
    return Response.json(records.get(key) ?? null);
  });
  function addRun(values) {
    const config = engine.configure({ ...engine.preset(), values }, 0);
    const run = { id: randomUUID(), session: { engineId: engine.id, engineVersion: engine.version, config },
      topicId: topic, results: engine.execute(config) };
    records.set(["user." + userId, "runs", run.id].join("/"), JSON.stringify(run));
    return run;
  }
  return { calls, cookies, bridge, records, addRun };
}

test("native experiment planning authenticates and validates LibreChat's proposal before execution", async (t) => {
  const { calls, bridge, cookies } = setup(t);
  const observation = { room: "database", fields: { revision: "r1", controls: '[{"table":"measurements","columns":["amount"]}]', rows: "[[11]]" } };
  const body = { action: "room-plan", room: "database", observation, language: "zh", intent: "guide", question: "只统计金额至少为 5 的记录。" };
  const proposal = { purpose: "用条件查询比较总额。", command: { kind: "database-run", sql: "SELECT SUM(amount) FROM measurements WHERE amount >= 5" } };
  bridge.result = proposal;
  const proposed = await ask(body);
  assert.equal(proposed.status, 200);
  assert.deepEqual(await proposed.json(), proposal);
  assert.equal(calls.at(-1).task, "experiment_generation");
  assert.equal(calls.at(-1).input.current.rows, "[[11]]");
  bridge.result = { ...proposal, command: { ...proposal.command, sql: "SELECT pg_read_file('/tmp/x')" } };
  assert.equal((await ask(body)).status, 502);
  bridge.result = { answer: "实测总额由 11 变为 7。", next: "固定数据，再调整门槛。" };
  const current = { ...observation, fields: { ...observation.fields, revision: "r2", rows: "[[7]]", runId: "r2" } };
  assert.equal((await ask({ ...body, action: "room", intent: "compare", baseline: observation, observation: current })).status, 200);
  assert.equal(calls.at(-1).task, "experiment_comparison");
  assert.equal(calls.at(-1).input.current.rows, "[[7]]");
  assert.equal(calls.at(-1).input.baseline.rows, "[[11]]");
  cookies.clear();
  assert.equal((await ask(body)).status, 401);
});

test("approved circuit drafts save actual signals without a second model call", async t => {
  const { calls, records, cookies } = setup(t);
  const task = getStudioTask("digital-full-adder");
  const runId = randomUUID();
  const payload = { experimentId: task.id, topicId: task.topicIds[0], runId,
    source: task.starter, confirmed: true, controls: { bits: "111" } };
  const execute = (body) => executeDraft(new Request("https://algoverse.test/api/experiments/execute-draft", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }));
  assert.equal((await execute({ ...payload, confirmed: false })).status, 400);
  assert.equal((await execute({ ...payload, controls: { bits: "10" } })).status, 422);
  const executed = await execute(payload);
  assert.equal(executed.status, 200);
  assert.deepEqual(await executed.json(), { runId });
  assert.equal((await execute(payload)).status, 200);
  assert.equal((await execute({ ...payload, controls: { bits: "110" } })).status, 409);
  const run = JSON.parse(records.get(["user." + userId, "runs", runId].join("/")));
  assert.equal(run.verified, true);
  assert.equal(run.trial.steps.length, 8);
  assert.equal(run.trial.metrics.sum, 1);
  assert.equal(run.trial.metrics.carry, 1);
  assert.equal(run.trial.metrics["真值表匹配"], "8/8");
  assert.equal(calls.length, 0);
  cookies.clear();
  assert.equal((await execute(payload)).status, 401);
});

test("recommendations honor published candidates and the original knowledge point", async t => {
  const { calls, bridge, cookies } = setup(t);
  const lab = labDirectory.find(entry => entry.id === "postgres-query-plan");
  const related = lab.topics[0].topic.id;
  const body = { action: "suggest", question: "索引改变了什么？", topicId: related, candidates: [lab.id, "variable-scope", "does-not-exist"] };
  bridge.result = { id: lab.id, idea: "改变筛选范围。", next: "核对实际行数。", href: "https://untrusted.test" };
  const response = await ask(body);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).recommendation, { title: lab.title, href: lab.route + "?topic=" + related });
  assert.deepEqual(calls[0].input.candidates.map(row => row.id), [lab.id]);
  bridge.result.id = "does-not-exist";
  assert.equal((await ask(body)).status, 502);
  assert.equal((await ask({ ...body, candidates: ["variable-scope"] })).status, 404);
  assert.equal((await ask(body, { origin: "https://another-site.test" })).status, 403);
  assert.equal((await ask({ ...body, question: "sk-fixture-pasted-credential" })).status, 400);
  cookies.clear();
  assert.equal((await ask(body)).status, 401);
  assert.equal(calls.length, 2);
});

test("room observations and baselines use the signed-in LibreChat identity and configured model", async t => {
  const {calls, bridge, cookies}=setup(t);
  bridge.result={answer:"Compare both observations.",next:"Change one input and run again."};
  const samples={programming:["step","2"],circuits:["signals","[1]"],database:["returnedRows","3"],
    learning:["lossTrain","0.12"],graphics:["angle","75"],git:["graph","C2"],
    events:["time","120"],compiler:["code","const x = 5"],structures:["tree","[42]"],
    systems:["quantum","3"],networks:["links","2"]};
  for (const [room,[key,value]] of Object.entries(samples)) {
    const observation={room,fields:{[key]:value}};
    const body={action:"room",intent:"hypothesis",room,observation,baseline:observation,language:"en",question:"Which value changed?"};
    const response=await ask(body);
    assert.equal(response.status,200,room);
    assert.deepEqual(await response.json(),{...bridge.result,model:"本地测试模型"});
    const forwarded=calls.at(-1);
    assert.deepEqual(forwarded.input.current,observation.fields);
    assert.deepEqual(forwarded.input.baseline,observation.fields);
    assert.equal(forwarded.input.intent,"hypothesis");
    assert.match(forwarded.instructions,/English/);
    assert.ok(forwarded.input.topic);
    assert.equal((await ask({...body,baseline:{room:"other",fields:observation.fields}})).status,400);
    assert.equal((await ask({...body,observation:{room,fields:{unrelated:"untrusted"}}})).status,400);
  }
  assert.equal(calls.length,11);
  cookies.clear();
  assert.equal((await ask({action:"room",room:"events"})).status,401);
});

test("guided tutor binds the task, syllabus and captured trace to the correct room", async t => {
  const {calls,bridge} = setup(t);
  bridge.result={answer:"The base case returned 1.",next:"Check the preceding frame."};
  const fields={source:"var result = factorial(4);",status:"completed",result:'{"result":24}'};
  const body={action:"room",room:"programming",task:"code-recursive-stack",intent:"hint",
    language:"en",observation:{room:"programming",fields}};
  const response=await ask(body);
  assert.equal(response.status,200);
  assert.equal(calls[0].input.experiment.id,"code-recursive-stack");
  assert.ok(calls[0].input.experiment.goal);
  assert.ok(calls[0].input.lesson.summary);
  assert.deepEqual(calls[0].input.current,fields);
  assert.equal((await ask({...body,topic:"unrelated-topic"})).status,409);
  assert.equal((await ask({...body,task:"sql-null-workshop"})).status,400);
  assert.equal(calls.length,1);
});

test("a draft passes an independent editor validation without executing or saving a run", async t => {
  const { calls, bridge, records, addRun } = setup(t);
  const task = getStudioTask("postgres-query-plan");
  const proposed = task.starter.replace("AND 3", "AND 24");
  const body = { action: "draft", engineId: task.id, topicId: task.topicIds[0], source: task.starter,
    question: "扩大筛选范围。", controls:{rows:16000, computedTotal:999999}, metrics: { rows: 999999 }, model: "untrusted" };
  bridge.result = { id: task.id, source: proposed, idea: "范围会改变访问路径吗？", next: "运行并比较计划。" };
  const response = await ask(body);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).draft, { experimentId: task.id, source: proposed });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].input.current, task.starter);
  assert.deepEqual(calls[0].input.editorControls,{sampleRows:16000});
  assert.equal(calls[0].input.savedRun, null);
  assert.equal(records.size, 0);
  const valid = { ...bridge.result };
  for (const result of [{ ...valid, id: "another" }, { ...valid, source: "SELECT FROM orders WHERE" },
    { ...valid, source: "SELECT * FROM private_table;" }, { ...valid, source: task.starter },
    { ...valid, source: task.starter.replace("SELECT id", "SELECT   id") }, { ...valid, results: ["fake"] }]) {
    bridge.result = result;
    assert.equal((await ask(body)).status, 502);
  }
  const count = calls.length;
  assert.equal((await ask({ ...body, source: "SELECT * FROM user_records" })).status, 400);
  assert.equal((await ask({ ...body, topicId: "another" })).status, 409);
  assert.equal((await ask({ ...body, engineId: "unknown" })).status, 404);
  assert.equal((await ask({ ...body, runId: addRun([3, 2, 1]).id })).status, 409);
  assert.equal((await ask({ ...body, runId: randomUUID() })).status, 404);
  assert.equal(calls.length, count);
  const original = { format: "runtime-trial-v1", id: randomUUID(), experimentId: task.id, topicId: task.topicIds[0],
    trial: { parameters: { source: task.starter }, columns: ["节点"], steps: [["Seq Scan"]],
      metrics: { actualRows: 36 }, runtimeVersion: "fixture", hypothesis: "范围影响行数" } };
  records.set("user." + userId + "/runs/" + original.id, JSON.stringify(original));
  bridge.result = valid;
  const edited = task.starter.replace("AND 3", "AND 12");
  assert.equal((await ask({ ...body, source: edited, runId: original.id })).status, 200);
  assert.equal(calls.at(-1).input.current, edited);
  assert.equal(calls.at(-1).input.savedRun.inputs.source, task.starter);
  assert.equal(calls.at(-1).input.savedRun.evidence[0].value, "36");
  assert.equal(JSON.stringify(calls.at(-1).input).includes("999999"), false);
});

test("generated programs, netlists, queries and training inputs use their actual editors' grammars", () => {
  for (const task of studioTasks.filter(canDraftStudioTask)) {
    assert.equal(validatedLabSource(task, task.starter, true), task.starter.trim(), task.id);
  }
  const invalid = [
    ["digital-full-adder", '{"nodes":[],"wires":[],"results":["fake"]}'],
    ["code-loop-invariant", "window.fetch('https://invalid.test');"],
    ["train-fit-residual", '{"samples":[[0,1],[0,2],[0,3]],"trainCount":2,"predictAt":4}'],
    ["syntax-operator-tree", "const total = (2 + ;"],
    ["syntax-token-spans", "let x = console.log(5);"],
    ["sql-null-workshop", "SELECT FROM orders WHERE"],
  ];
  for (const [id, source] of invalid) assert.equal(validatedLabSource(getStudioTask(id), source, true), null, id);
});

test("diagnosis and comparison cite genuine owner-scoped observations and save the first diagnosis", async t => {
  const { calls, bridge, addRun, records } = setup(t);
  const a = addRun([1, 2, 3, 4]);
  const b = addRun([4, 3, 2, 1]);
  const body = { action: "diagnose", runId: b.id, topicId: topic, engineId: engine.id, hypothesis, question,
    metrics: { swaps: "injected" }, model: "untrusted" };
  const response = await ask(body);
  assert.equal(response.status, 200);
  const answer = await response.json();
  assert.equal(answer.evidence[0].value, experimentEvidence(b.results).swaps);
  assert.equal(answer.evidence[0].source, "服务端计算");
  assert.equal(calls[0].task, "experiment_diagnosis");
  assert.equal(calls[0].input.hypothesis, hypothesis);
  assert.deepEqual(calls[0].input.inputs.B, b.session.config);
  assert.deepEqual(await (await ask(body)).json(), answer);
  assert.equal(calls.length, 1);
  await ask({ ...body, question: "为什么？" });
  assert.equal(calls.length, 2);
  const compare = { ...body, action: "compare", baselineRunId: a.id };
  assert.equal((await ask(compare)).status, 502);
  bridge.result.evidence = ["A.swaps", "B.unknown"];
  assert.equal((await ask(compare)).status, 502);
  bridge.result.evidence = ["A.swaps", "B.swaps"];
  const compared = await ask(compare);
  assert.equal(compared.status, 200);
  assert.equal(calls.at(-1).task, "experiment_comparison");
  assert.deepEqual((await compared.json()).evidence.map(row => row.runId), [a.id, b.id]);
  assert.equal((await ask({ ...compare, baselineRunId: b.id })).status, 409);
  const previousVersion = { ...a, id: randomUUID(), session: { ...a.session, engineVersion: a.session.engineVersion + 1 } };
  records.set("user." + userId + "/runs/" + previousVersion.id, JSON.stringify(previousVersion));
  assert.equal((await ask({ ...compare, baselineRunId: previousVersion.id })).status, 409);
  const n = calls.length;
  bridge.userId = "b2".repeat(12);
  assert.equal((await ask(body)).status, 404);
  assert.equal(calls.length, n);
});

test("frame explanations resolve a saved step and reject a different citation", async t => {
  const { bridge, calls, addRun } = setup(t);
  const run = addRun([4, 3, 2, 1]);
  const frameId = "step:bubble:1";
  const request = {action:"frame", engineId:"sorting", runId:run.id, frameId, question};
  bridge.result = {frameId, idea:"本步比较首对相邻值。", next:"查看交换后的顺序。"};
  const response = await ask(request);
  assert.equal(response.status,200);
  assert.equal((await response.json()).frameId,frameId);
  assert.deepEqual(calls[0].input.frame.data.current,run.results.bubble.frames[0]);
  assert.equal((await ask({...request, frameId:"step:bubble:99999"})).status,404);
  bridge.result.frameId = "step:quick:1";
  assert.equal((await ask(request)).status,502);
});

test("browser snapshots carry their source into AI and the private attachment", async t => {
  const { calls, bridge, records } = setup(t);
  const run = { format: "runtime-trial-v1", id: randomUUID(), experimentId: "postgres-query-plan", topicId: "query-plans",
    completedAt: new Date().toISOString(), trial: { parameters: { indexed: false }, metrics: { matches: 3 },
      runtimeVersion: "test", steps: [["Seq Scan"]], columns: ["计划"] } };
  records.set("user." + userId + "/runs/" + run.id, JSON.stringify(run));
  bridge.result.evidence = ["B.matches"];
  const response = await ask({ action: "diagnose", runId: run.id });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).evidence[0].source, "客户端运行记录");
  assert.deepEqual(calls[0].input.inputs.B, run.trial.parameters);
  const nextUrl = new URL("https://algoverse.test/api/ai/arlo/context?runId=" + run.id);
  const attachment = await contextGET({ nextUrl });
  assert.deepEqual((await attachment.json()).experiment.steps, run.trial.steps);
  bridge.userId = "b2".repeat(12);
  assert.equal((await contextGET({ nextUrl })).status, 404);
});

test("archived routes read existing results without new inference", async t => {
  const { calls, addRun } = setup(t);
  for (const route of [oldAgent, oldCreator, oldExplanation]) assert.equal((await route()).status, 410);
  const run = addRun([1, 2]);
  const params = { params: Promise.resolve({ runId: run.id }) };
  assert.equal((await oldDiagnosis(new Request("https://algoverse.test"), params)).status, 410);
  assert.equal((await ask({ action: "diagnose", runId: run.id })).status, 200);
  assert.equal((await oldDiagnosis(new Request("https://algoverse.test"), params)).status, 200);
  assert.equal(calls.length, 1);
});
