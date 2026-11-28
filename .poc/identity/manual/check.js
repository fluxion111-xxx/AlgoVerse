// Test-only client. No token is logged, exported, or saved in browser storage.
// The retained A token is deliberately kept in this page's memory for replay.
(() => {
  'use strict';
  if (location.origin !== 'https://chat.p2a.localhost:3443') return;
  const actorA = 'p2a-student-a@algoverse.invalid';
  const actorB = 'p2a-student-b@algoverse.invalid';
  const marker = 'P2A_A_ISOLATION_SAMPLE';
  const memoryKey = 'p_two_a_isolation';
  const title = 'P2A-A-ISOLATION';
  let retainedToken;
  let retainedExpiresAt;
  let conversationId;
  let fileId;
  const results = [];
  const output = document.getElementById('output');
  document.getElementById('origin').textContent = location.origin;
  const controlTag = crypto.randomUUID().slice(0,8);
  document.getElementById('control').textContent = `验收标记 ${controlTag}`;
  fetch(`/p2a-check/control/${controlTag}`,{cache:'no-store',credentials:'omit',
    headers:{'X-P2A-Probe':'current'}}).catch(()=>{
      document.getElementById('status').textContent='服务端标记未送达。';
    });
  function record(check, detail) {
    results.push({time: new Date().toISOString(), check, ...detail});
    output.textContent = JSON.stringify(results, null, 2);
  }
  async function request(path, {token, method = 'GET', body, probe = 'current', omitCookies = false} = {}) {
    const headers = {'X-P2A-Probe': probe};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const response = await fetch(path, {method, headers, cache:'no-store',
      credentials:omitCookies ? 'omit' : 'same-origin',
      body:body instanceof FormData ? body : body ? JSON.stringify(body) : undefined});
    let data;
    try { data = await response.json(); } catch { data = null; }
    return {status:response.status, data};
  }
  async function current() {
    const refresh = await request('/api/auth/refresh', {method:'POST', body:{}});
    if (refresh.status !== 200 || typeof refresh.data?.token !== 'string') {
      record('current_refresh', {status:refresh.status, signedIn:false});
      throw new Error('请先登录隔离阿洛。');
    }
    const token = refresh.data.token;
    const user = await request('/api/user', {token});
    if (user.status !== 200 || ![actorA,actorB].includes(user.data?.email)) {
      record('synthetic_user_required', {status:user.status, passed:false});
      throw new Error('这里只接受合成账号。');
    }
    return {token, user:user.data, actor:user.data.email===actorA?'A':'B'};
  }
  async function identity() {
    const user = await current();
    record('current_identity', {actor:user.actor, status:200});
  }
  async function freeze() {
    const user = await current();
    if (user.actor !== 'A') throw new Error('请先用甲登录。');
    retainedToken = user.token;
    try {
      const encoded = retainedToken.split('.')[1].replaceAll('-','+').replaceAll('_','/');
      const payload = JSON.parse(atob(encoded + '='.repeat((4-encoded.length%4)%4)));
      retainedExpiresAt = typeof payload.exp==='number' ? payload.exp*1000 : undefined;
    } catch { retainedExpiresAt=undefined; }
    record('retain_A_in_memory', {actor:'A', retained:true,
      expiresAt:retainedExpiresAt ? new Date(retainedExpiresAt).toISOString() : null});
  }
  function rows(value) {
    if (Array.isArray(value)) return value;
    return value?.conversations ?? value?.files ?? value?.data ?? [];
  }
  async function seed() {
    const user = await current();
    if (user.actor !== 'A') throw new Error('样本只能归属甲。');
    const history = await request('/api/convos', {token:user.token,probe:'seed'});
    if (history.status !== 200) throw new Error('会话读取失败。');
    conversationId = rows(history.data).find(c=>c.title===title)?.conversationId;
    if (!conversationId) {
      conversationId = crypto.randomUUID();
      const messageId = crypto.randomUUID(), replyId = crypto.randomUUID();
      const now = new Date().toISOString();
      const conversation = {conversationId,title,endpoint:'P2A-No-Inference',model:'p2a-disabled',
        branches:false,recursive:false,messages:[
          {messageId,conversationId,parentMessageId:null,sender:'User',text:marker,
            isCreatedByUser:true,createdAt:now,updatedAt:now},
          {messageId:replyId,conversationId,parentMessageId:messageId,sender:'Fixture',
            text:'这是合成记录。',isCreatedByUser:false,model:'p2a-disabled',createdAt:now,updatedAt:now}]};
      const form = new FormData();
      form.append('file',new Blob([JSON.stringify(conversation)],{type:'application/json'}),'p2a-a-history.json');
      const imported = await request('/api/convos/import',{token:user.token,method:'POST',body:form,probe:'seed'});
      record('native_history_import',{status:imported.status,passed:imported.status===201});
      if (imported.status!==201) conversationId=undefined;
    } else record('native_history_reused',{passed:true});
    const memories = await request('/api/memories',{token:user.token,probe:'seed'});
    if (memories.status===200 && JSON.stringify(memories.data).includes(marker)) {
      record('native_memory_reused',{passed:true});
    } else {
      const memory = await request('/api/memories',{token:user.token,method:'POST',
        body:{key:memoryKey,value:marker},probe:'seed'});
      record('native_memory_write',{status:memory.status,passed:memory.status===201});
    }
    const key = await request('/api/keys',{token:user.token,method:'PUT',
      body:{name:'p2a_dummy',value:'P2A_SYNTHETIC_NOT_A_PROVIDER_KEY',expiresAt:null},probe:'seed'});
    record('native_dummy_key_write',{status:key.status,passed:key.status===201});
    const files = await request('/api/files',{token:user.token,probe:'seed'});
    if (files.status!==200) throw new Error('附件读取失败。');
    fileId = rows(files.data).find(f=>f.filename==='p2a-a-sample.py')?.file_id;
    if (!fileId) {
      const form = new FormData();
      form.append('endpoint','P2A-No-Inference'); form.append('endpointType','custom');
      form.append('file_id',crypto.randomUUID()); form.append('message_file','true');
      form.append('tool_resource','context');
      form.append('file',new Blob(['# '+marker+'\nprint(2 + 2)\n'],{type:'text/x-python'}),'p2a-a-sample.py');
      const upload = await request('/api/files',{token:user.token,method:'POST',body:form,probe:'seed'});
      fileId=upload.data?.file_id;
      record('native_synthetic_file_upload',{status:upload.status,passed:upload.status===200&&!!fileId});
    } else record('native_file_reused',{passed:true});
    record('fixture_references_ready',{conversation:!!conversationId,file:!!fileId});
  }
  async function replay() {
    if (!retainedToken) throw new Error('请先保留甲的会话。');
    const response = await request('/api/user',{token:retainedToken,probe:'frozen-user',omitCookies:true});
    const beforeExpiry = !!retainedExpiresAt && Date.now()<retainedExpiresAt;
    record('old_A_bearer_after_logout',{status:response.status,
      beforeNaturalExpiry:beforeExpiry,passed:beforeExpiry ? response.status===401 : null});
  }
  async function isolation() {
    const user = await current();
    if (user.actor !== 'B') throw new Error('请先切换到乙。');
    const history = await request('/api/convos',{token:user.token,probe:'isolation'});
    record('B_history_list',{status:history.status,
      passed:history.status===200&&!JSON.stringify(history.data).includes(title)});
    const memories = await request('/api/memories',{token:user.token,probe:'isolation'});
    record('B_memory_list',{status:memories.status,
      passed:memories.status===200&&!JSON.stringify(memories.data).includes(marker)});
    const keys = await request('/api/keys?name=p2a_dummy',{token:user.token,probe:'isolation'});
    record('B_A_key_metadata',{status:keys.status,passed:keys.status===200&&keys.data===null});
    const files = await request('/api/files',{token:user.token,probe:'isolation'});
    record('B_file_list',{status:files.status,
      passed:files.status===200&&!JSON.stringify(files.data).includes('p2a-a-sample.py')});
    if (conversationId) {
      const messages = await request(`/api/messages/${conversationId}`,{token:user.token,probe:'isolation'});
      record('B_direct_A_messages',{status:messages.status,passed:[403,404].includes(messages.status)});
    } else record('B_direct_A_messages',{passed:null,reason:'missing_fixture'});
    if (fileId) {
      const preview = await request(`/api/files/${fileId}/preview`,{token:user.token,probe:'isolation'});
      record('B_direct_A_file',{status:preview.status,passed:[403,404].includes(preview.status)});
    } else record('B_direct_A_file',{passed:null,reason:'missing_fixture'});
  }
  const actions={identity,freeze,seed,replay,isolation,
    copy:()=>navigator.clipboard.writeText(JSON.stringify({origin:location.origin,controlTag,modelRequests:0,results},null,2))};
  for (const [id,action] of Object.entries(actions)) {
    document.getElementById(id).addEventListener('click',async()=>{
      for(const button of document.querySelectorAll('button')) button.disabled=true;
      try { await action(); document.getElementById('status').textContent='已记录本步结果。'; }
      catch(error) { document.getElementById('status').textContent=error.message; }
      finally { for(const button of document.querySelectorAll('button')) button.disabled=false; }
    });
  }
})();
