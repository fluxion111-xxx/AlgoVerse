// Local native localization acceptance. No credentials or model requests.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const base='http://localhost:3088',checks=[];
const sha=s=>createHash('sha256').update(s).digest('hex');
const provenance=JSON.parse(await readFile(new URL('./shell/locale-provenance.json',import.meta.url)));
const en=JSON.parse(await readFile(new URL('../../.poc/librechat/source/LibreChat-0.8.9/client/src/locales/en/translation.json',import.meta.url)));
function check(name,passed,details={}){checks.push({name,passed:!!passed,...details});assert.ok(passed,name);}
const fresh=await fetch(base+'/login',{headers:{'Accept-Language':'en-US'}});
const html=await fresh.text();
check('new_visitor_defaults_to_simplified_chinese',fresh.headers.getSetCookie().some(c=>/^lang=zh-Hans;/.test(c)&&c.includes('Max-Age=31536000')&&c.includes('SameSite=Lax')));
check('default_preference_is_not_authentication',!fresh.headers.getSetCookie().some(c=>/^(refreshToken|token_provider|openid_|connect\.sid)/.test(c)));
check('initial_document_uses_chinese_language',/lang="zh-CN"/.test(html));
check('new_versioned_native_entry_in_html',html.includes(provenance.entryAsset)&&!html.includes('./assets/'+provenance.entry+'"'));
const explicit=await fetch(base+'/login',{headers:{Cookie:'lang=en','Accept-Language':'zh-CN'}});
check('explicit_language_is_preserved',!explicit.headers.getSetCookie().some(c=>c.startsWith('lang='))&&/lang="en"/.test(await explicit.text()));
const chinese=await fetch(base+'/login',{headers:{Cookie:'lang=zh-Hans','Accept-Language':'en-US'}});
check('saved_chinese_preference_is_preserved',!chinese.headers.getSetCookie().some(c=>c.startsWith('lang='))&&/lang="zh-Hans"/.test(await chinese.text()));
const localeResponse=await fetch(base+'/assets/'+provenance.localeAsset);
const moduleText=await localeResponse.text();
check('locale_served_as_javascript',localeResponse.status===200&&/javascript/.test(localeResponse.headers.get('content-type')));
check('locale_integrity_matches_manifest',sha(moduleText)===provenance.patchedSha256);
// Generated module is our own pure translation data; no imports or side effects.
const resource=(await import('data:text/javascript;base64,'+Buffer.from(moduleText).toString('base64'))).t.default;
check('native_loader_contract_preserved',!!resource&&Object.values(resource).every(v=>typeof v==='string'));
check('all_english_keys_have_chinese_resources',Object.keys(en).every(k=>Object.hasOwn(resource,k)),{englishKeys:Object.keys(en).length,added:provenance.keysAdded});
check('context_token_labels_localized',resource.com_ui_context_usage_label.includes('上下文窗口')&&resource.com_ui_context_usage_label.includes('Token'));
check('upload_project_settings_and_tooltips_localized',['com_ui_upload_files','com_ui_projects','com_ui_settings_search_placeholder','com_ui_composer_palette','com_ui_toggle_theme'].every(k=>/[\u3400-\u9fff]/.test(resource[k])));
check('professional_model_names_are_not_translated',resource.com_ui_openai==='OpenAI'&&resource.com_ui_oauth==='OAuth');
const entryText=await(await fetch(base+'/assets/'+provenance.entryAsset)).text();
check('native_entry_logic_is_byte_identical_except_locale_import',sha(entryText.replaceAll(provenance.localeAsset,provenance.asset))===provenance.originalEntrySha256);
check('no_remaining_native_english_fallback_keys',provenance.remainingFallbackKeys===0);
await writeFile(new URL('./evidence/localization-checks.json',import.meta.url),JSON.stringify({testedAt:new Date().toISOString(),modelRequests:0,checks},null,2)+'\n');
console.log(JSON.stringify({passed:checks.length,failed:[],modelRequests:0}));
