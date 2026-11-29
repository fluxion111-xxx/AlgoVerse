// Evidence matching only. This module cannot assign or claim an owner.
import {sha} from './business-rehearsal-lib.mjs';

export function legacyAccountDirectory(issuer,subject) {
  if(typeof issuer!=='string'||!issuer.startsWith('https://')||typeof subject!=='string'||!subject)throw new Error('INVALID_PRINCIPAL');
  // Keep both hashes and the JSON tuple exactly as experimentRecords.ts does.
  return sha('oidc.v1.'+sha(JSON.stringify([issuer,subject])));
}
export function matchKnownPrincipals(sourceDirectory,sources) {
  if(!/^[a-f0-9]{64}$/.test(sourceDirectory))throw new Error('INVALID_SOURCE_DIRECTORY');
  return sources.flatMap(source=>source.accounts.filter(account=>account.provider==='keycloak-p2a'&&
    legacyAccountDirectory(source.issuer,account.subject)===sourceDirectory).map(account=>({
      source:source.database,issuer:source.issuer,userId:account.userId,subject:account.subject,
      uniqueAppMapping:source.accounts.filter(a=>a.subject===account.subject).length===1&&
        source.accounts.filter(a=>a.userId===account.userId).length===1,
      providerSubjectPresent:source.providerSubjects.some(p=>p.subject===account.subject),
      providerSubjectEnabled:source.providerSubjects.some(p=>p.subject===account.subject&&p.enabled),
      synthetic:account.synthetic,
    })));
}
export function ownershipDecision(matches,{controlledProof=false,explicitConfirmation=false}={}) {
  // A static account map is a candidate, never a real-person proof or approval.
  const unique=matches.length===1&&matches[0].uniqueAppMapping&&matches[0].providerSubjectPresent&&matches[0].providerSubjectEnabled;
  return {state:unique&&controlledProof&&explicitConfirmation?'verified-pending-approval':'unresolved',
    staticCandidate:unique,accountBinding:false,automaticBindingAllowed:false};
}
