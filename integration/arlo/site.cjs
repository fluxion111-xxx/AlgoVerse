// Loaded only in the existing LibreChat API. Keep MongoDB on its private network.
const { registerHooks } = require('node:module');
const { readFileSync } = require('node:fs');
const { timingSafeEqual } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const nativeAuth = pathToFileURL('/app/api/server/routes/auth.js').href;
const nativeServer = pathToFileURL('/app/api/server/index.js').href;
const nativeKeys = pathToFileURL('/app/api/server/routes/keys.js').href;
const tokenPattern = /^[a-f0-9]{64}$/;
let bridgeToken;

// Expose bridge token & MCP URL into LibreChat process env before CONFIG_PATH loads,
// keeping secrets out of librechat.yaml while remaining overrideable via env on Railway.
if (process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN && tokenPattern.test(process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN.trim())) {
  bridgeToken = process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN.trim();
  process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN = bridgeToken;
} else {
  try {
    const fileToken = readFileSync('/run/bridge/token', 'utf8').trim();
    if (tokenPattern.test(fileToken)) {
      bridgeToken = fileToken;
      process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN = fileToken;
    }
  } catch {
    // Non-local deployments provide ALGOVERSE_ARLO_BRIDGE_TOKEN via environment.
  }
}
if (!process.env.ALGOVERSE_MCP_URL) {
  process.env.ALGOVERSE_MCP_URL = 'http://host.docker.internal:3000/api/mcp';
}

registerHooks({
  load(url, context, next) {
    if (url !== nativeAuth && url !== nativeServer && url !== nativeKeys) return next(url, context);
    let source = readFileSync(new URL(url), 'utf8');
    if (url === nativeAuth) {
      source += '\nrequire("/app/algoverse-site.cjs").mount(router, require("~/models"), logoutController);\n';
    } else if (url === nativeKeys) {
      const put = "router.put('/', requireJwtAuth, configMiddleware, async (req, res) => {";
      if (!source.includes(put)) throw new Error('Pinned LibreChat key route not found');
      source = source.replace(put, put + `
        if (!require('/app/algoverse-site.cjs').normalizeKeyRequest(req.body)) {
          return res.status(400).json({ error: '请填写服务商的 API Key。' });
        }`);
    } else {
      const parser = "app.use(excludeRumBodyParser(express.json({ limit: '3mb' })));";
      if (!source.includes(parser)) throw new Error('Pinned LibreChat request parser not found');
      // The native parser remains in place for chat and every other API.
      source = source.replace(parser, `app.post('/api/auth/algoverse', require('/app/algoverse-site.cjs').localOnly,
        express.json({ limit: '24mb' }));
        ${parser}`);
    }
    return { format: 'commonjs', shortCircuit: true, source };
  },
});

exports.localOnly = (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  const presented = req.get('x-algoverse-bridge-token');
  if (!tokenPattern.test(presented ?? '') || req.get('origin') || req.get('sec-fetch-site')) {
    return res.sendStatus(404);
  }
  try { bridgeToken ??= readFileSync('/run/bridge/token', 'utf8').trim(); }
  catch { return res.sendStatus(503); }
  if (!tokenPattern.test(bridgeToken) || !timingSafeEqual(Buffer.from(bridgeToken), Buffer.from(presented))) {
    return res.sendStatus(404);
  }
  return next();
};

// This bridge supports the two fixed OpenAI-compatible endpoints used by Arlo.
// No request-provided URL, credential, chat history, or tools cross this boundary.
const taskProviders = new Map([
  ['DeepSeek', { base: 'https://api.deepseek.com/v1', options: { thinking: { type: 'disabled' } } }],
  ['DashScope-Beijing', { base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', options: { enable_thinking: false } }],
]);

function normalizedAPIKey(input) {
  if (typeof input !== 'string' || input.length > 1024) return null;
  const key = input.trim().replace(/^Bearer\s+/i, '');
  return /^[\x21-\x7e]{12,512}$/.test(key) ? key : null;
}

exports.normalizeKeyRequest = function normalizeKeyRequest(body) {
  if (!taskProviders.has(body?.name)) return true;
  if (typeof body.value !== 'string' || body.value.length > 4096) return false;
  try {
    const value = JSON.parse(body.value);
    const apiKey = normalizedAPIKey(value?.apiKey);
    if (!apiKey || value.baseURL) return false;
    body.value = JSON.stringify({ apiKey });
    return true;
  } catch {
    return false;
  }
};
const aiTasks = new Set(['learning_advice', 'experiment_generation', 'experiment_comparison', 'experiment_diagnosis']);
const activeAIUsers = new Set();
const aiAttempts = new Map();
let aiWindow = 0;
let aiAttemptCount = 0;

function selectTaskModels(appConfig, getCustomEndpointConfig, extractEnvVariable) {
  const specs = (appConfig.modelSpecs?.list ?? []).filter(({ showInMenu }) => showInMenu !== false);
  return [...taskProviders].flatMap(([endpoint, provider]) => {
    const config = getCustomEndpointConfig({ endpoint, appConfig });
    const base = extractEnvVariable(config?.baseURL ?? '').replace(/\/+$/, '');
    if (base !== provider.base || (config.provider && config.provider !== 'openai')) return [];
    return (config.models?.default ?? []).flatMap((model) => {
      const spec = specs.find(({ preset }) => preset?.endpoint === endpoint && preset.model === model);
      if (appConfig.modelSpecs?.enforce && !spec) return [];
      return [{ endpoint, model, label: spec?.label || model, preferred: spec?.softDefault === true,
        url: base + '/chat/completions', options: provider.options, key: extractEnvVariable(config.apiKey ?? '') }];
    });
  });
}

function publicModel({ endpoint, model, label }) {
  return { endpoint, model, label };
}

async function taskCredential(models, candidate, userId, isUserProvided) {
  if (!isUserProvided(candidate.key)) return candidate.key && !candidate.key.includes('${') ? candidate.key : null;
  const query = { userId, name: candidate.endpoint };
  const { expiresAt } = await models.getUserKeyExpiry(query);
  if (expiresAt !== 'never' && (expiresAt == null || !(new Date(expiresAt).getTime() > Date.now()))) return null;
  try {
    const { apiKey } = await models.getUserKeyValues(query);
    return normalizedAPIKey(apiKey);
  } catch (error) {
    // A key can be removed between the expiry check and the read.
    if (['{"type":"no_user_key"}', '{"type":"invalid_user_key"}'].includes(error.message)) return null;
    throw error;
  }
}

exports.handleTaskAI = async function handleTaskAI(req, res, deps) {
  const { action, expectedUserId, task, choice, instructions, input, maxTokens } = req.body;
  const userId = String(req.user?.id ?? req.user?._id ?? '');
  const fail = (status, code) => res.status(status).json({ code });
  if (!/^[a-f0-9]{24}$/.test(userId)) return fail(401, 'authentication');
  if (expectedUserId !== userId) return fail(403, 'authentication');
  const listing = action === 'ai-models';
  const inputText = listing || input === undefined ? '' : JSON.stringify(input);
  if (!listing && (!aiTasks.has(task) || typeof instructions !== 'string' || !instructions.trim() || instructions.length > 12000
    || !inputText || inputText.length > 48000 || !Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 2048
    || (choice !== undefined && (!choice || typeof choice.endpoint !== 'string' || typeof choice.model !== 'string')))) {
    return fail(400, 'invalid_parameters');
  }

  const { models, getAppConfig, getAppConfigOptionsFromUser, getCustomEndpointConfig, extractEnvVariable, isUserProvided } = deps;
  try {
    const config = await getAppConfig({ ...getAppConfigOptionsFromUser(req.user), failClosed: true });
    if (!listing && (config.interfaceConfig?.termsOfService?.modalAcceptance === true && req.user.termsAccepted !== true
      || deps.getBalanceConfig?.(config)?.enabled)) return fail(403, 'policy');
    const candidates = selectTaskModels(config, getCustomEndpointConfig, extractEnvVariable);
    if (candidates.length === 0) return fail(503, 'model_unavailable');
    const credentials = new Map();
    async function readKey(candidate) {
      if (!credentials.has(candidate.endpoint)) {
        credentials.set(candidate.endpoint, await taskCredential(models, candidate, userId, isUserProvided));
      }
      return credentials.get(candidate.endpoint);
    }

    const ordered = [...candidates].sort((a, b) => Number(b.preferred) - Number(a.preferred));
    if (listing) {
      const entries = [];
      for (const candidate of ordered) entries.push({ ...publicModel(candidate), available: Boolean(await readKey(candidate)) });
      const first = entries.find(({ available }) => available);
      return res.json({ models: entries, defaultModel: first ? publicModel(first) : null });
    }
    const options = choice ? ordered.filter(({ endpoint, model }) => endpoint === choice.endpoint && model === choice.model) : ordered;
    if (!options.length) return fail(404, 'model_unavailable');
    let selected, apiKey;
    for (const candidate of options) {
      apiKey = await readKey(candidate);
      if (apiKey) { selected = candidate; break; }
    }
    if (!selected) return fail(409, 'credential_missing');
    if (instructions.includes(apiKey) || inputText.includes(apiKey)) return fail(400, 'invalid_parameters');
    if (res.destroyed) return;
    const now = Date.now();
    if (now >= aiWindow) {
      aiWindow = now + 60000;
      aiAttempts.clear();
      aiAttemptCount = 0;
    }
    const attempts = aiAttempts.get(userId) ?? 0;
    if (aiAttemptCount >= 36 || attempts >= 6 || activeAIUsers.size >= 4 || activeAIUsers.has(userId)) {
      return fail(429, 'rate_limit');
    }
    aiAttempts.set(userId, attempts + 1);
    aiAttemptCount += 1;
    activeAIUsers.add(userId);
    const cancelled = new AbortController();
    const close = () => cancelled.abort();
    res.on('close', close);
    try {
      const response = await fetch(selected.url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.any([cancelled.signal, AbortSignal.timeout(25000)]),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
        body: JSON.stringify({
          model: selected.model, max_tokens: maxTokens, stream: false, ...selected.options,
          messages: [{ role: 'system', content: instructions }, { role: 'user', content: inputText }],
        }),
      });
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        if (response.status === 429) return fail(429, 'rate_limit');
        if (response.status === 402) return fail(402, 'balance');
        if ([401, 403].includes(response.status)) return fail(424, 'provider_auth');
        return fail(502, 'upstream');
      }
      const completion = (await response.json())?.choices?.[0];
      const text = completion?.message?.content;
      if (typeof text !== 'string' || !text.trim() || text.length > 48000 || text.includes(apiKey) || completion.finish_reason === 'length') {
        return fail(502, 'invalid_output');
      }
      return res.json({ text, model: publicModel(selected) });
    } finally {
      res.off('close', close);
      activeAIUsers.delete(userId);
    }
  } catch (error) {
    if (res.destroyed) return;
    return error.name === 'TimeoutError' ? fail(504, 'timeout') : fail(503, 'unavailable');
  }
};

exports.mount = function mount(router, models, logout) {
  const { createHash, randomBytes } = require('node:crypto');
  const { parse } = require('cookie');
  const mongoose = require('mongoose');
  const handoffCodes = new Map();
  const safeNextPath = (raw) => (
    typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') &&
    !/[\r\n\\]/.test(raw) && raw.length <= 2048 ? raw : '/c/new?spec=arlo-deepseek-flash'
  );
  const pruneHandoffs = () => {
    const now = Date.now();
    for (const [k, v] of handoffCodes) {
      if (v.expiresAt <= now) handoffCodes.delete(k);
    }
  };
  const { createOptionalShareFileAuth, clearCloudFrontCookies, tenantContextMiddleware, getAppConfigOptionsFromUser,
    getCustomEndpointConfig, isUserProvided, getBalanceConfig } = require('@librechat/api');
  const { extractEnvVariable } = require('librechat-data-provider');
  const { runAsSystem } = require('@librechat/data-schemas');
  const verifySession = createOptionalShareFileAuth({
    parseCookie: parse,
    getUserById: models.getUserById,
    findSession: models.findSession,
    runAsSystem,
    clearCloudFrontCookies,
    warn: () => { throw new Error('LibreChat session check failed'); },
  });
  const namespaces = /^(?:sessions|runs|workflow-drafts|quick-starts|diagnoses|workbench-views|workbench-active|read-topics|practice|(?:revisions|confirmations|agent-tasks)(?:\/[a-f0-9-]{36})?)$/;

  const useTaskTenant = (req, res, next) => {
    if (req.user && ['ai-models', 'ai-complete'].includes(req.body?.action)) return tenantContextMiddleware(req, res, next);
    return next();
  };
  router.post('/algoverse', exports.localOnly, verifySession, useTaskTenant, async (req, res) => {
    const { action, owner, namespace, key, payload } = req.body ?? {};
    const avatar = req.user?.avatar;
    const safeAvatar = typeof avatar === 'string' && /^\/(?:images|uploads)\/[a-zA-Z0-9_./%-]+$/.test(avatar) && !avatar.includes('..') && !avatar.includes('%') ? avatar : undefined;
    const user = req.user && { id: String(req.user._id), name: req.user.name, email: req.user.email, avatar: safeAvatar };
    if (action === 'session') return res.json({ user: user || null });
    if (action === 'logout') {
      if (!user) return res.sendStatus(204);
      if (req.body?.scope === 'all' && req.user?._id) {
        try { await mongoose.connection.db.collection('sessions').deleteMany({ user: req.user._id }); } catch {}
      }
      return logout(req, res);
    }
    if (action === 'issue-handoff') {
      if (!user) return res.status(401).json({ error: 'authentication' });
      pruneHandoffs();
      if (handoffCodes.size >= 500) handoffCodes.delete(handoffCodes.keys().next().value);
      const code = randomBytes(32).toString('hex');
      handoffCodes.set(code, { userId: user.id, expiresAt: Date.now() + 30_000 });
      return res.json({ code });
    }
    if (action === 'ai-models' || action === 'ai-complete') {
      if (!user) return res.status(401).json({ code: 'authentication' });
      const { getAppConfig } = require('/app/api/server/services/Config');
      return exports.handleTaskAI(req, res, { models, getAppConfig, getAppConfigOptionsFromUser, getCustomEndpointConfig,
        extractEnvVariable, isUserProvided, getBalanceConfig });
    }

    const guest = req.cookies?.algoverse_mongo_guest;
    let actualOwner = user ? 'user.' + user.id :
      typeof guest === 'string' && /^[a-f0-9]{64}$/.test(guest) ?
        'guest.' + createHash('sha256').update(guest).digest('hex') : null;
    // Allow verified bridge calls from Next.js MCP hub to act for a real LibreChat user.
    if (!actualOwner && typeof req.body?.mcpUserId === 'string' && /^[a-f0-9]{24}$/.test(req.body.mcpUserId)) {
      const mcpUser = await models.getUserById(req.body.mcpUserId);
      if (mcpUser) actualOwner = 'user.' + String(mcpUser._id);
    }
    if (!actualOwner || actualOwner !== owner) return res.sendStatus(403);
    if (typeof namespace !== 'string' || !namespaces.test(namespace)) return res.sendStatus(400);
    const records = mongoose.connection.db.collection('algoverse_records');
    const prefix = actualOwner + ':' + namespace;
    if (action === 'list') {
      const expression = prefix.replaceAll('.', '\\.') + '[:/]';
      const docs = await records.find({ _id: { $regex: '^' + expression } }, { projection: { _id: 1 } }).sort({ _id: 1 }).toArray();
      return res.json([...new Set(docs.map(({ _id }) => {
        const suffix = _id.slice(prefix.length + 1);
        return _id[prefix.length] === ':' ? suffix + '.json' : suffix.split(/[:/]/)[0];
      }))]);
    }
    if (typeof key !== 'string' || !/^[a-z0-9][a-z0-9.-]{0,200}$/.test(key)) return res.sendStatus(400);
    const filter = { _id: prefix + ':' + key };
    if (action === 'read') return res.json((await records.findOne(filter))?.payload ?? null);
    if (action === 'mtime') {
      const record = await records.findOne(filter, { projection: { updatedAt: 1 } });
      return record ? res.json(record.updatedAt) : res.sendStatus(404);
    }
    if (action === 'remove') {
      await records.deleteOne(filter);
      return res.sendStatus(204);
    }
    if (!['once', 'replace'].includes(action) || typeof payload !== 'string') return res.sendStatus(400);
    if (Buffer.byteLength(payload, 'utf8') > 15_000_000) return res.sendStatus(413);
    let value;
    try { value = JSON.parse(payload); } catch { return res.sendStatus(400); }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return res.sendStatus(400);
    if (action === 'replace') {
      await records.updateOne(filter, { $set: { payload, updatedAt: new Date() } }, { upsert: true });
      return res.sendStatus(204);
    }
    const saved = await records.findOneAndUpdate(filter, { $setOnInsert: { payload, updatedAt: new Date() } },
      { upsert: true, returnDocument: 'after' });
    return res.json(saved.payload);
  });

  router.get('/arlo-session', verifySession, (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    res.set('Vary', 'Cookie');
    const avatar = req.user?.avatar;
    const safeAvatar = typeof avatar === 'string' && /^\/(?:images|uploads)\/[a-zA-Z0-9_./%-]+$/.test(avatar) && !avatar.includes('..') && !avatar.includes('%') ? avatar : undefined;
    const user = req.user ? { id: String(req.user._id), name: req.user.name, email: req.user.email, avatar: safeAvatar } : null;
    return res.json({ user });
  });

  router.post('/arlo-logout', verifySession, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (req.get('sec-fetch-site') && req.get('sec-fetch-site') !== 'same-origin') return res.sendStatus(403);
    if (!req.user?._id) return res.sendStatus(204);
    try { await mongoose.connection.db.collection('sessions').deleteMany({ user: req.user._id }); } catch {}
    return logout(req, res);
  });

  router.get('/sso-handoff', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    res.set('Pragma', 'no-cache');
    res.set('Referrer-Policy', 'no-referrer');
    const code = typeof req.query?.code === 'string' ? req.query.code.trim() : '';
    const nextPath = safeNextPath(req.query?.next);
    if (!/^[a-f0-9]{64}$/.test(code)) return res.redirect(302, '/login');
    const entry = handoffCodes.get(code);
    handoffCodes.delete(code);
    if (!entry || entry.expiresAt <= Date.now()) return res.redirect(302, '/login');
    try {
      const { setAuthTokens } = require('/app/api/server/services/AuthService');
      await setAuthTokens(entry.userId, res);
      return res.redirect(302, nextPath);
    } catch {
      return res.redirect(302, '/login');
    }
  });
};
