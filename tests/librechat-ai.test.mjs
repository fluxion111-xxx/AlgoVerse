import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import site from "../integration/arlo/site.cjs";

const alice = "aaaaaaaaaaaaaaaaaaaaaaaa";
const bob = "bbbbbbbbbbbbbbbbbbbbbbbb";
const deepSeek = { endpoint: "DeepSeek", model: "deepseek-flash" };
const qwen = { endpoint: "DashScope-Beijing", model: "qwen3.8-flash" };
const deepSeekURL = "https://api.deepseek.com/v1";
const qwenURL = "https://dashscope.aliyuncs.com/compatible-mode/v1";
const secrets = {
  alice: "test-credential-only-for-alice",
  bob: "test-credential-only-for-bob",
};

function fixture() {
  const config = {
    endpoints: { custom: [
      { name: deepSeek.endpoint, apiKey: "user_provided", baseURL: deepSeekURL, models: { default: [deepSeek.model, "deepseek-v4-pro"], fetch: false } },
      { name: qwen.endpoint, apiKey: "user_provided", baseURL: qwenURL, models: { default: [qwen.model], fetch: false } },
    ] },
    modelSpecs: { list: [
      { label: "阿洛 · DeepSeek Flash", softDefault: true, preset: deepSeek },
      { label: "阿洛 · 千问 Flash", preset: qwen },
    ] },
  };
  const keys = new Map([
    [`${alice}:${deepSeek.endpoint}`, { apiKey: secrets.alice, expiresAt: "never" }],
    [`${bob}:${qwen.endpoint}`, { apiKey: secrets.bob, expiresAt: new Date("2200-01-01") }],
  ]);
  const reads = [];
  return {
    keys, reads, config,
    deps: {
      models: {
        async getUserKeyExpiry({ userId, name }) {
          reads.push({ kind: "expiry", userId, name });
          return { expiresAt: keys.get(`${userId}:${name}`)?.expiresAt ?? null };
        },
        async getUserKeyValues({ userId, name }) {
          reads.push({ kind: "credential", userId, name });
          const record = keys.get(`${userId}:${name}`);
          if (!record) throw new Error("missing credential");
          return { apiKey: record.apiKey };
        },
      },
      getAppConfig: async () => config,
      getAppConfigOptionsFromUser: user => ({ role: user.role, tenantId: user.tenantId }),
      getCustomEndpointConfig: ({ endpoint, appConfig }) => appConfig.endpoints.custom.find(item => item.name === endpoint),
      extractEnvVariable: value => value,
      isUserProvided: value => value === "user_provided",
    },
  };
}

async function run(deps, body, userId = alice) {
  const request = Object.assign(new EventEmitter(), { body, user: userId ? { id: userId, _id: userId, role: "USER" } : undefined });
  const response = Object.assign(new EventEmitter(), {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    set() { return this; },
    setHeader() { return this; },
    sendStatus(code) { return this.status(code); },
    json(value) { this.payload = value; return this; },
  });
  await site.handleTaskAI(request, response, deps);
  return response;
}

function completion(fields = {}) {
  return {
    action: "ai-complete", expectedUserId: alice, task: "learning_advice", choice: deepSeek,
    instructions: "Assess only today's lesson.", input: { topic: "asymptotic bounds" }, maxTokens: 300,
    ...fields,
  };
}

function mockUpstream(t, reply = () => Response.json({
  choices: [{ message: { content: "Advice for the task." } }],
})) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url: String(url), options, body: JSON.parse(options.body) });
    return reply();
  });
  return calls;
}

test("the shared model list uses native presets and exposes only credential availability", async t => {
  const { deps, reads } = fixture();
  const calls = mockUpstream(t);
  const response = await run(deps, { action: "ai-models", expectedUserId: alice });
  assert.equal(response.statusCode, 200);
  const { models, defaultModel } = response.payload;
  assert.ok(models.some(item => item.endpoint === deepSeek.endpoint && item.model === deepSeek.model && item.available));
  assert.ok(models.some(item => item.endpoint === qwen.endpoint && item.model === qwen.model && !item.available));
  assert.equal(defaultModel.endpoint, deepSeek.endpoint);
  assert.equal(defaultModel.model, deepSeek.model);
  assert.equal(JSON.stringify(response.payload).includes(secrets.alice), false);
  assert.ok(reads.every(item => item.userId === alice));
  assert.deepEqual(reads.filter(item => item.kind === "credential").map(item => item.name), [deepSeek.endpoint]);
  assert.equal(calls.length, 0);
});

test("shared task requests bind the native session to the expected record owner", async t => {
  const { deps, reads } = fixture();
  const calls = mockUpstream(t);
  for (const actualUser of [bob, null]) {
    const list = await run(deps, { action: "ai-models", expectedUserId: alice }, actualUser);
    const inference = await run(deps, completion(), actualUser);
    const expected = actualUser ? 403 : 401;
    assert.equal(list.statusCode, expected);
    assert.equal(inference.statusCode, expected);
  }
  assert.deepEqual(reads, []);
  assert.deepEqual(calls, []);
});

test("task completions send isolated context with the selected endpoint's native user credential", async t => {
  const { deps, reads } = fixture();
  const calls = mockUpstream(t);
  const aliceRequest = completion();
  const bobRequest = completion({
    expectedUserId: bob, task: "experiment_comparison", choice: qwen,
    instructions: "Compare the supplied measurements.", input: { measurements: [11, 23] },
  });
  const answers = await Promise.all([run(deps, aliceRequest), run(deps, bobRequest, bob)]);
  assert.equal(calls.length, 2);
  const deepSeekCall = calls.find(call => call.url === deepSeekURL + "/chat/completions");
  const qwenCall = calls.find(call => call.url === qwenURL + "/chat/completions");
  for (const [index, call, request, key] of [
    [0, deepSeekCall, aliceRequest, secrets.alice],
    [1, qwenCall, bobRequest, secrets.bob],
  ]) {
    assert.ok(call, "configured provider URL was used");
    assert.equal(new Headers(call.options.headers).get("authorization"), "Bearer " + key);
    assert.equal(call.options.redirect, "error");
    assert.equal(call.body.model, request.choice.model);
    assert.deepEqual(call.body.messages.map(message => message.role), ["system", "user"]);
    assert.ok(call.body.messages[0].content.includes(request.instructions));
    assert.deepEqual(JSON.parse(call.body.messages[1].content), request.input);
    assert.equal(answers[index].statusCode, 200);
    assert.equal(answers[index].payload.text, "Advice for the task.");
    assert.equal(answers[index].payload.model.model, request.choice.model);
    assert.ok(!Object.values(secrets).some(secret => JSON.stringify(answers[index].payload).includes(secret)));
  }
  assert.deepEqual(reads.filter(item => item.kind === "credential").map(({ userId, name }) => `${userId}:${name}`).sort(),
    [`${alice}:${deepSeek.endpoint}`, `${bob}:${qwen.endpoint}`]);
});

test("missing and expired keys fail before native decryption or an upstream call", async t => {
  const { deps, keys, reads } = fixture();
  const calls = mockUpstream(t);
  keys.set(`${alice}:${deepSeek.endpoint}`, { apiKey: secrets.alice, expiresAt: new Date("2000-01-01") });
  for (const choice of [deepSeek, qwen]) {
    const response = await run(deps, completion({ choice }));
    assert.equal(response.statusCode, 409);
    assert.equal(response.payload.code, "credential_missing");
  }
  assert.ok(reads.every(item => item.kind === "expiry"));
  assert.deepEqual(calls, []);
});

test("unconfigured models and unsupported upstream URLs never get a native credential", async t => {
  const { deps, config, reads } = fixture();
  const calls = mockUpstream(t);
  const unknown = await run(deps, completion({ choice: { ...deepSeek, model: "not-in-librechat" } }));
  assert.equal(unknown.statusCode, 404);
  assert.equal(unknown.payload.code, "model_unavailable");
  config.endpoints.custom[0].baseURL = "https://api.deepseek.com.example.invalid/v1";
  const unsupported = await run(deps, completion());
  assert.equal(unsupported.statusCode, 404);
  assert.equal(unsupported.payload.code, "model_unavailable");
  assert.ok(reads.every(item => item.kind !== "credential"));
  assert.deepEqual(calls, []);
});

test("upstream failure does not fall back to another configured provider or leak its error body", async t => {
  const { deps, keys, reads } = fixture();
  keys.set(`${alice}:${qwen.endpoint}`, { apiKey: secrets.bob, expiresAt: "never" });
  const detail = "upstream-only " + secrets.alice;
  const calls = mockUpstream(t, () => Response.json({ error: { message: detail } }, { status: 429 }));
  const response = await run(deps, completion());
  assert.equal(response.statusCode, 429);
  assert.equal(response.payload.code, "rate_limit");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, deepSeekURL + "/chat/completions");
  assert.ok(reads.every(item => item.kind !== "credential" || item.name === deepSeek.endpoint));
  assert.ok(!JSON.stringify(response.payload ?? {}).includes(detail));
  assert.ok(!JSON.stringify(response.payload ?? {}).includes(secrets.alice));
});
