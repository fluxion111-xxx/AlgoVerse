// Loaded only in the existing LibreChat API. Keep MongoDB on its private network.
const { registerHooks } = require('node:module');
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const nativeAuth = pathToFileURL('/app/api/server/routes/auth.js').href;
const nativeServer = pathToFileURL('/app/api/server/index.js').href;

registerHooks({
  load(url, context, next) {
    if (url !== nativeAuth && url !== nativeServer) return next(url, context);
    let source = readFileSync(new URL(url), 'utf8');
    if (url === nativeAuth) {
      source += '\nrequire("/app/algoverse-site.cjs").mount(router, require("~/models"), logoutController);\n';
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
  if (req.get('x-algoverse-local') !== '1' || req.get('origin') || req.get('sec-fetch-site')) {
    return res.sendStatus(404);
  }
  return next();
};

exports.mount = function mount(router, models, logout) {
  const { createHash } = require('node:crypto');
  const { parse } = require('cookie');
  const mongoose = require('mongoose');
  const { createOptionalShareFileAuth, clearCloudFrontCookies } = require('@librechat/api');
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

  router.post('/algoverse', exports.localOnly, verifySession, async (req, res) => {
    const { action, owner, namespace, key, payload } = req.body ?? {};
    const user = req.user && { id: String(req.user._id), name: req.user.name, email: req.user.email };
    if (action === 'session') return res.json({ user: user || null });
    if (action === 'logout') return user ? logout(req, res) : res.sendStatus(204);

    const guest = req.cookies?.algoverse_mongo_guest;
    const actualOwner = user ? 'user.' + user.id :
      typeof guest === 'string' && /^[a-f0-9]{64}$/.test(guest) ?
        'guest.' + createHash('sha256').update(guest).digest('hex') : null;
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
    const value = JSON.parse(payload);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return res.sendStatus(400);
    if (action === 'replace') {
      await records.updateOne(filter, { $set: { payload, updatedAt: new Date() } }, { upsert: true });
      return res.sendStatus(204);
    }
    const saved = await records.findOneAndUpdate(filter, { $setOnInsert: { payload, updatedAt: new Date() } },
      { upsert: true, returnDocument: 'after' });
    return res.json(saved.payload);
  });
};
