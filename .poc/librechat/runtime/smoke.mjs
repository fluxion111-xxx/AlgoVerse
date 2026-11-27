// Local-only POC client. Uses LibreChat's native HTTP API, never a model API.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomBytes, randomUUID } from 'node:crypto';
const root = new URL('./', import.meta.url);
const privateDir = new URL('./private/', root);
const evidenceDir = new URL('./evidence/', root);
await mkdir(privateDir, { recursive: true });
await mkdir(evidenceDir, { recursive: true });
const base = 'http://localhost:3087';
let accounts;
try { accounts = JSON.parse(await readFile(new URL('accounts.json', privateDir))); }
catch { accounts = [1, 2].map(n => ({ email: `poc${n}@example.test`, name: `POC ${n}`, username: `poc${n}`, password: `Poc!${randomBytes(24).toString('hex')}` })); await writeFile(new URL('accounts.json', privateDir), JSON.stringify(accounts)); }
const results = [];
// Same minimal PDF structure used by upstream pdf.helper.ts; synthetic test text only.
function pdfFixture(text) {
  const content = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objects = ['', '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [4 0 R] /Count 1 >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>', `<< /Length ${content.length} >>\nstream\n${content}\nendstream`];
  let pdf = '%PDF-1.7\n'; const offsets = [0];
  for (let i = 1; i < objects.length; i++) { offsets.push(pdf.length); pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`; }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n` + offsets.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}
async function req(path, { method = 'GET', token, body } = {}) {
  const headers = { Origin: base, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, { method, headers, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) });
  const txt = await res.text();
  let data; try { data = JSON.parse(txt); } catch { data = txt; }
  return { status: res.status, data };
}
function record(name, response, detail = {}) {
  const r = { name, status: response.status, ...detail };
  results.push(r); console.log(JSON.stringify(r));
}
const phase = process.argv[2] ?? 'init';
const tokens = [];
for (const [i, account] of accounts.entries()) {
  if (phase === 'init') record(`register_${i + 1}`, await req('/api/auth/register', { method: 'POST', body: { ...account, confirm_password: account.password } }));
  const login = await req('/api/auth/login', { method: 'POST', body: { email: account.email, password: account.password } });
  record(`login_${i + 1}`, login, { role: login.data?.user?.role, hasToken: !!login.data?.token });
  if (!login.data?.token) { await writeFile(new URL('last-error.json', privateDir), JSON.stringify(login)); throw new Error('Local login failed; private diagnostics saved without printing credentials.'); }
  tokens.push(login.data.token);
}
const token = tokens[0];
if (phase === 'init') {
  for (const p of ['/health', '/api/config', '/api/endpoints', '/api/models', '/api/files/config']) {
    const response = await req(p, { token });
    record(p, response, { keys: typeof response.data === 'object' && response.data ? Object.keys(response.data) : [] });
    await writeFile(new URL(`${p.replaceAll('/', '_')}.json`, evidenceDir), JSON.stringify(response.data, null, 2));
  }
  const create = await req('/api/memories', { method: 'POST', token, body: { key: 'poc_preference', value: 'POC synthetic fact: prefer worked examples.' } });
  record('memory_create', create, { created: create.data?.created });
  const own = await req('/api/memories', { token });
  record('memory_read_owner', own, { count: own.data?.memories?.length, containsSynthetic: JSON.stringify(own.data).includes('POC synthetic fact') });
  record('memory_other_user', await req('/api/memories', { token: tokens[1] }), { containsSynthetic: JSON.stringify((await req('/api/memories', { token: tokens[1] })).data).includes('POC synthetic fact') });
  const over = await req('/api/memories', { method: 'POST', token, body: { key: 'poc_oversize', value: 'x'.repeat(2001) } });
  record('memory_character_limit', over, { rejected: over.status === 400 });
  // Deliberately invalid synthetic value; no inference endpoint is called.
  record('synthetic_key_store', await req('/api/keys', { method: 'PUT', token, body: { name: 'poc_dummy', value: 'POC_NOT_A_REAL_API_KEY_314', expiresAt: null } }));
  const expiry = await req('/api/keys?name=poc_dummy', { token });
  record('synthetic_key_metadata', expiry, { hasMetadata: expiry.data != null, echoesPlaintext: JSON.stringify(expiry.data).includes('POC_NOT_A_REAL_API_KEY_314') });
  const otherExpiry = await req('/api/keys?name=poc_dummy', { token: tokens[1] });
  record('synthetic_key_other_user', otherExpiry, { data: otherExpiry.data });
  const id = randomUUID(), userId = randomUUID(), assistantId = randomUUID(), now = new Date().toISOString();
  const convo = { conversationId: id, endpoint: 'DeepSeek', model: 'deepseek-flash', title: 'POC synthetic imported history', branches: false, recursive: false, messages: [
    { messageId: userId, conversationId: id, parentMessageId: null, sender: 'User', text: 'Synthetic test only: remember item 314.', isCreatedByUser: true, createdAt: now, updatedAt: now },
    { messageId: assistantId, conversationId: id, parentMessageId: userId, sender: 'Fixture', text: 'Synthetic fixture response, not generated by a model.', isCreatedByUser: false, model: 'deepseek-flash', createdAt: now, updatedAt: now }
  ] };
  const form = new FormData(); form.append('file', new Blob([JSON.stringify(convo)], { type: 'application/json' }), 'poc-history.json');
  record('history_native_import', await req('/api/convos/import', { method: 'POST', token, body: form }));
  await writeFile(new URL('history.json', privateDir), JSON.stringify({ id }));
}
if (phase === 'files') {
  const upstream = new URL('../source/LibreChat-0.8.9/', root);
  const fixtures = [
    { name: 'poc-code.py', type: 'text/x-python', bytes: Buffer.from('def add(a, b):\n    return a + b\n# POC_CODE_314\n'), expected: 'POC_CODE_314', tool: 'context' },
    { name: 'poc-text.pdf', type: 'application/pdf', bytes: pdfFixture('POC_PDF_314 text layer.'), expected: 'POC_PDF_314', tool: 'context' },
    { name: 'sample.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: await readFile(new URL('packages/api/src/files/documents/sample.docx', upstream)), expected: 'This is a sample DOCX file.', tool: 'context' },
    { name: 'poc-icon.png', type: 'image/png', bytes: await readFile(new URL('client/public/assets/favicon-32x32.png', upstream)) }
  ];
  for (const fixture of fixtures) {
    const form = new FormData();
    form.append('endpoint', 'DeepSeek'); form.append('endpointType', 'custom');
    form.append('file_id', randomUUID()); form.append('message_file', 'true');
    if (fixture.tool) form.append('tool_resource', fixture.tool);
    form.append('file', new Blob([fixture.bytes], { type: fixture.type }), fixture.name);
    const upload = await req('/api/files', { method: 'POST', token, body: form });
    record(`upload_${fixture.name}`, upload, { responseKeys: typeof upload.data === 'object' ? Object.keys(upload.data) : [], textMatch: fixture.expected ? JSON.stringify(upload.data).includes(fixture.expected) : undefined, deliveryPath: upload.data?.llmDeliveryPath, width: upload.data?.width, height: upload.data?.height });
    await writeFile(new URL(`upload-${fixture.name}.json`, evidenceDir), JSON.stringify(upload.data, null, 2));
  }
}
const ownHistory = await req('/api/convos', { token });
const otherHistory = await req('/api/convos', { token: tokens[1] });
record('history_owner', ownHistory, { containsSynthetic: JSON.stringify(ownHistory.data).includes('POC synthetic imported history') });
record('history_other_user', otherHistory, { containsSynthetic: JSON.stringify(otherHistory.data).includes('POC synthetic imported history') });
const historyRows = Array.isArray(ownHistory.data) ? ownHistory.data : ownHistory.data?.conversations ?? [];
const syntheticConvo = historyRows.find(row => row.title === 'POC synthetic imported history');
if (syntheticConvo) {
  const path = `/api/messages?conversationId=${encodeURIComponent(syntheticConvo.conversationId)}`;
  const ownMessages = await req(path, { token });
  const otherMessages = await req(path, { token: tokens[1] });
  record('history_messages_owner', ownMessages, { containsSynthetic: JSON.stringify(ownMessages.data).includes('remember item 314') });
  record('history_messages_other_user', otherMessages, { containsSynthetic: JSON.stringify(otherMessages.data).includes('remember item 314') });
}
if (phase === 'verify' || phase === 'files_verify') {
  const fileList = await req('/api/files', { token });
  const rows = Array.isArray(fileList.data) ? fileList.data : fileList.data?.files ?? [];
  record('files_after_restart', fileList, { filenames: rows.map(row => row.filename) });
  const pdf = rows.find(row => row.filename === 'poc-text.pdf');
  if (pdf) {
    const path = `/api/files/download/${encodeURIComponent(pdf.user)}/${encodeURIComponent(pdf.file_id)}`;
    const ownFile = await req(path, { token }); const otherFile = await req(path, { token: tokens[1] });
    record('file_download_owner', ownFile, { containsSynthetic: JSON.stringify(ownFile.data).includes('POC_PDF_314') });
    record('file_download_other_user', otherFile, { containsSynthetic: JSON.stringify(otherFile.data).includes('POC_PDF_314') });
  }
}
if (phase === 'key_create') {
  record('synthetic_key_store', await req('/api/keys', { method: 'PUT', token, body: { name: 'poc_dummy', value: 'POC_NOT_A_REAL_API_KEY_314', expiresAt: null } }));
}
if (phase === 'key_verify') {
  const metadata = await req('/api/keys?name=poc_dummy', { token });
  record('synthetic_key_after_restart', metadata, { expiresAt: metadata.data?.expiresAt });
  const other = await req('/api/keys?name=poc_dummy', { token: tokens[1] });
  record('synthetic_key_other_user', other, { expiresAt: other.data?.expiresAt });
  record('synthetic_key_delete', await req('/api/keys/poc_dummy', { method: 'DELETE', token }));
}
if (phase === 'verify') {
  const expiry = await req('/api/keys?name=poc_dummy', { token });
  record('synthetic_key_after_restart', expiry, { hasMetadata: expiry.data != null });
  record('synthetic_key_delete', await req('/api/keys/poc_dummy', { method: 'DELETE', token }));
  const memories = await req('/api/memories', { token });
  record('memory_after_restart', memories, { containsSynthetic: JSON.stringify(memories.data).includes('POC synthetic fact') });
  record('memory_opt_out', await req('/api/memories/preferences', { method: 'PATCH', token, body: { memories: false } }));
  record('memory_opt_in', await req('/api/memories/preferences', { method: 'PATCH', token, body: { memories: true } }));
  record('memory_delete', await req('/api/memories/poc_preference', { method: 'DELETE', token }));
  const after = await req('/api/memories', { token });
  record('memory_after_delete', after, { containsSynthetic: JSON.stringify(after.data).includes('POC synthetic fact') });
}
await writeFile(new URL(`smoke-${phase}.json`, evidenceDir), JSON.stringify({ executedAt: new Date().toISOString(), modelRequests: 0, results }, null, 2));
