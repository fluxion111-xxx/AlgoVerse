import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {legacyAccountDirectory,matchKnownPrincipals,ownershipDecision} from '../scripts/business-ownership-lib.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const issuer='https://identity.example.test/realm',subject='subject-fixture';
const account={userId:'app-fixture',subject,provider:'keycloak-p2a',synthetic:true};
const source={issuer,database:'isolated-fixture',accounts:[account],providerSubjects:[{subject,enabled:true}]};

test('matches the existing two-hash file algorithm and isolates issuer namespaces',()=>{
  const directory=hash('oidc.v1.'+hash(JSON.stringify([issuer,subject])));
  assert.equal(legacyAccountDirectory(issuer,subject),directory);
  assert.equal(matchKnownPrincipals(directory,[source]).length,1);
  assert.equal(matchKnownPrincipals(directory,[{...source,issuer:issuer+'/other'}]).length,0);
  assert.equal(matchKnownPrincipals(hash(subject),[source]).length,0);
});
test('static identity matches and account counts never become a real-person confirmation',()=>{
  const matches=matchKnownPrincipals(legacyAccountDirectory(issuer,subject),[source]);
  assert.equal(ownershipDecision(matches).staticCandidate,true);
  assert.equal(ownershipDecision(matches).state,'unresolved');
  assert.equal(ownershipDecision(matches,{controlledProof:true}).state,'unresolved');
  const approved=ownershipDecision(matches,{controlledProof:true,explicitConfirmation:true});
  assert.equal(approved.state,'verified-pending-approval');assert.equal(approved.accountBinding,false);
  assert.equal(approved.automaticBindingAllowed,false);
});
test('duplicate app identities, disabled provider subjects and unmatched groups stay isolated',()=>{
  const directory=legacyAccountDirectory(issuer,subject);
  for(const s of [{...source,accounts:[account,{...account,userId:'second-user'}]},
    {...source,providerSubjects:[]},{...source,providerSubjects:[{subject,enabled:false}]}]){
    const result=ownershipDecision(matchKnownPrincipals(directory,[s]),{controlledProof:true,explicitConfirmation:true});
    assert.equal(result.state,'unresolved');assert.equal(result.accountBinding,false);
  }
  assert.equal(ownershipDecision([],{controlledProof:true,explicitConfirmation:true}).state,'unresolved');
});
