import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classify,contained,assertApproved,approvedCounts,canonical} from '../scripts/business-rehearsal-lib.mjs';
import {resolve} from 'node:path';
const owner='a'.repeat(64);
test('allowlist excludes credentials, audit artifacts and unrelated owner directories',()=>{
  for(const p of ['ai-credentials/id/secret.json',`${owner}/ai-credentials/key.json`,`${owner}/other/file.json`,'audit/sessions/x.json'])assert.equal(classify(p),null);
  assert.equal(classify(`${owner}/runs/id.json`).namespace,'runs');
  assert.equal(classify(`${owner}/agent-tasks/task/0.json`).namespace,'agent-tasks/task');
  assert.throws(()=>classify(`${owner}/runs/../../secret.json`));
  assert.throws(()=>classify(`${owner}/runs/unexpected.tmp`));
});
test('backup and restore destinations cannot escape their exact workspace root',()=>{
  const root=resolve('approved-backup');assert.equal(contained(root,resolve(root,'files','one')),resolve(root,'files','one'));
  assert.throws(()=>contained(root,root));assert.throws(()=>contained(root,resolve(root,'..','other','file')));
});
test('an altered file count or owner set cannot expand the user-approved batch',()=>{
  assert.throws(()=>assertApproved({selected:[],excluded:[],counts:approvedCounts}));
  const found={selected:Array.from({length:835},(_,i)=>({sourceOwner:String(i%11)})),excluded:Array(138),counts:{...approvedCounts}};
  assert.doesNotThrow(()=>assertApproved(found));found.counts.runs++;assert.throws(()=>assertApproved(found));
});
test('manifest digest serialization is independent of JSON object property order',()=>{
  assert.equal(canonical({b:1,a:[{z:2,y:3}]}),canonical({a:[{y:3,z:2}],b:1}));
});
