import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { docker, waitFor } from "../dev-stack.mjs";

const production=process.argv.includes("--docker");
const podman=process.argv.includes("--podman");
const coordinated=process.argv.includes("--restart");
const restartMachine=process.argv.includes("--restart-machine");
assert.ok(!(production && podman),"Select one test environment.");
if (podman) assert.equal(process.env.ALGOVERSE_CONTAINER_ENGINE,"podman");
if (restartMachine) assert.ok(podman && coordinated && process.platform==="win32");
const profiles={
  docker:{project:"algoverse-account-docker-qa",ports:{site:46100,chat:46188,api:46187},label:"Docker"},
  podman:{project:"algoverse-podman-qa",ports:{site:37100,chat:37188,api:37187},label:"CMD/Podman"},
  npm:{project:"algoverse-account-npm-release-qa",ports:{site:36200,chat:36288,api:36287},label:"CMD/npm"},
};
const {project,ports,label}=profiles[production?"docker":podman?"podman":"npm"];
const site="http://localhost:"+ports.site, chat="http://localhost:"+ports.chat;
const compose=["compose","-p",project,"-f","compose.yaml"];
assert.equal(docker([...compose,"port","arlo-gateway","80"]),"127.0.0.1:"+ports.chat);
if(production) assert.equal(docker([...compose,"port","site","3000"]),"127.0.0.1:"+ports.site);
if (restartMachine) {
  assert.equal(process.env.CONTAINER_CONNECTION,project);
  assert.equal(process.env.SITE_PORT,String(ports.site));
  assert.equal(process.env.COMPOSE_PROJECT_NAME,project);
  assert.equal(docker(["machine","inspect",project,"--format","{{.State}}"]),"running");
}

const browser=await chromium.launch({channel:"chrome"});
const context=await browser.newContext({viewport:{width:1400,height:920},reducedMotion:"reduce"});
const page=await context.newPage();
page.setDefaultTimeout(22000);
const account="qa"+randomBytes(5).toString("hex");
const email=account+"@example.invalid", password=randomBytes(24).toString("hex");
const siteHeaders={Origin:site}, chatHeaders={Origin:chat};
const report=step=>console.log("PASS",label,step);
const identity=async()=> (await context.request.get(site+"/api/identity")).json();
const firstResource=async()=> (await (await context.request.get(site+"/api/resources?size=1")).json()).resources?.[0]?.id;
const open=path=>page.goto(site+path,{waitUntil:"domcontentloaded"});
const top=()=>page.locator(".av-header .account-entry").getByRole("button",{name:"个人中心",exact:true});
let restartedSite;
function stopTestSite() {
  const result=spawnSync(process.execPath,["scripts/release/stop-site.mjs"],{stdio:"inherit",timeout:20000,windowsHide:true});
  assert.equal(result.status,0);
}
async function login() {
  await page.goto(chat+"/login");
  const form=page.locator("form").filter({has:page.locator('input[name=password]')});
  await form.locator('input[name=email]').fill(email);
  await form.locator('input[name=password]').fill(password);
  const response=page.waitForResponse(r=>r.url()===chat+"/api/auth/login"&&r.request().method()==="POST");
  await form.locator('button[type=submit]').click();
  const result=await response;
  assert.equal(result.status(),200);
  return {Origin:chat,Authorization:"Bearer "+(await result.json()).token};
}
try {
  if (!production) {
    // Compile dev routes before opening a browser document. Full refreshes can dismiss open dialogs.
    for (const path of ["/", "/navigation/account", "/knowledge", "/experiments", "/ai-tutor",
      "/knowledge/study?topic=binary-search", "/experiments/room/database/postgres-query-plan",
      "/experiments/runs/missing", "/api/identity/guest", "/api/knowledge/learning-records",
      "/api/ai/learning", "/api/experiments/assistant", "/api/experiments/program"]) {
      await context.request.get(site+path,{timeout:60000});
    }
  }
  const resourceId=await firstResource();
  assert.ok(resourceId);
  await open("/");
  await page.getByRole("button",{name:"以游客身份继续"}).click();
  assert.equal((await identity()).user,null);
  assert.equal((await identity()).entryDismissed,true);
  await page.locator(".av-header").getByRole("button",{name:"登录 / 注册"}).click();
  await page.frameLocator("iframe.auth-native-frame").locator('input[name="email"]').waitFor();
  await page.getByRole("button",{name:"关闭登录窗口"}).click();
  assert.equal(await page.locator('a[href*="panel=learning"]').count(),0);
  report("游客、本地认证弹窗和首页无学习记录入口");

  await page.goto(chat+"/register");
  for(const [name,value] of Object.entries({name:account,username:account,email,password,confirm_password:password}))
    await page.locator('input[name="'+name+'"]').fill(value);
  const registered=page.waitForResponse(r=>r.url()===chat+"/api/auth/register"&&r.request().method()==="POST");
  await page.locator("form button[type=submit]").click();
  const registration=await registered;
  assert.ok(registration.ok(),"Native registration returned HTTP "+registration.status());
  const auth=await login();
  const signedIn=(await identity()).user;
  assert.equal(signedIn.email,email);
  report("真实注册表单、登录表单、共用 LibreChat 会话");

  for(const path of ["/","/knowledge","/experiments"]){
    await open(path);
    await top().click();
    const dropdown=page.locator(".av-header .account-entry-dropdown");
    await dropdown.getByText(email,{exact:true}).waitFor();
    assert.equal(new URL(page.url()).pathname,path);
    assert.deepEqual(await dropdown.getByRole("button").allTextContents(),["账号与安全","个人设置","退出登录"]);
    await page.keyboard.press("Escape");
    await dropdown.waitFor({state:"hidden"});
  }
  await open("/knowledge");
  await top().waitFor();
  await page.getByRole("button",{name:"打开学习记录"}).click();
  await page.getByRole("button",{name:"收起学习记录"}).waitFor();
  const learning=page.locator("#orbit-learning-records");
  await learning.getByRole("heading",{name:"学习记录"}).waitFor();
  assert.equal(await learning.getByText("个人中心",{exact:true}).count(),0);
  assert.equal(await top().getAttribute("aria-expanded"),"false");
  report("三个主站页面的同位下拉和独立学习记录按钮");

  const accountFrame=page.frameLocator("iframe.av-account-frame");
  for(const path of ["/","/knowledge","/experiments","/ai-tutor"]){
    const native=path==="/ai-tutor";
    await open(path);
    if(native) await page.waitForURL(url=>url.origin===chat&&url.pathname.startsWith("/c/"));
    const origin=new URL(page.url());
    const trigger=native?accountFrame.getByRole("button",{name:"个人中心",exact:true}):top();
    const dropdown=(native?accountFrame:page).locator(".account-entry-dropdown");
    for(const [label,tab] of [["账号与安全","account"],["个人设置","general"]]){
      await trigger.click();
      assert.deepEqual(await dropdown.getByRole("button").allTextContents(),["账号与安全","个人设置","退出登录"]);
      await dropdown.getByRole("button",{name:label,exact:true}).click();
      const frame=native?page:page.frameLocator("iframe.account-settings-frame[data-ready=true]");
      const dialog=frame.getByRole("dialog",{name:"账号管理",exact:true});
      const panel=dialog.locator('[role=tabpanel][id$="-content-'+tab+'"]');
      await panel.waitFor();
      assert.equal(await frame.getByRole("dialog").count(),1);
      if(!native) assert.equal(await page.getByRole("dialog").count(),0);
      assert.ok(await dialog.evaluate(node=>{
        const title=document.getElementById(node.getAttribute("aria-labelledby"));
        const button=node.querySelector(".algoverse-settings-close");
        if(title?.textContent!=="账号管理" || !button) return false;
        const heading=title.getBoundingClientRect();
        const bounds=title.parentElement.getBoundingClientRect();
        const close=button.getBoundingClientRect();
        return heading.height>4 && heading.left-bounds.left<60 && bounds.right-close.right<60 &&
          Math.abs(heading.top+heading.height/2-close.top-close.height/2)<20;
      }));
      const close=dialog.getByRole("button",{name:/^(关闭(设置|窗口|对话框)?|Close( settings| dialog| settings dialog)?)$/i});
      const labels=await dialog.getByRole("button").evaluateAll(buttons=>buttons.map(button=>button.getAttribute("aria-label")||button.textContent.trim()));
      assert.equal(await close.count(),1,"Native settings buttons "+JSON.stringify(labels));
      if(path==="/knowledge" && tab==="general"){
        const tabList=dialog.getByRole("tablist");
        for(const section of ["general","chat","speech","data","account","about"]){
          const control=tabList.locator(`[role=tab][aria-controls$="-content-${section}"]`);
          await control.waitFor();
          assert.equal(await control.count(),1);
          const target=await control.getAttribute("aria-controls");
          assert.ok(target);
          await control.click();
          await dialog.locator('[role=tabpanel][id="'+target+'"]').waitFor();
        }
      }
      await close.click();
      await dialog.waitFor({state:"detached"});
      if(!native) await page.locator(".account-settings-host").waitFor({state:"detached"});
      const current=new URL(page.url());
      if(native && origin.pathname==="/c/new" && !current.searchParams.has("spec")) origin.searchParams.delete("spec");
      assert.equal(current.href,origin.href);
    }
    report(path+" 两个入口共用单层账号管理窗口");
  }

  const config=await (await context.request.get(chat+"/api/config",{headers:auth})).json();
  assert.ok(config.modelSpecs.list.length>0);
  await open("/knowledge/study?topic=binary-search");
  await page.getByRole("button",{name:"标记已读"}).click();
  await page.getByRole("button",{name:"撤销已读"}).waitFor();
  const records=async()=> (await (await context.request.get(site+"/api/knowledge/learning-records")).json()).recent;
  const learningHref=(await records()).find(({href})=>href.includes("binary-search"))?.href;
  assert.ok(learningHref);
  const learner=await context.request.post(site+"/api/ai/learning",{headers:siteHeaders,data:{catalog:"courses",includeProgress:true}});
  assert.equal((await learner.json()).code,"credential_missing");
  const tutor=await context.request.post(site+"/api/experiments/assistant",{headers:siteHeaders,data:{
    action:"room",room:"programming",task:"code-recursive-stack",intent:"guide",language:"zh",observation:{room:"programming",fields:{status:"ready"}}
  }});
  assert.equal((await tutor.json()).code,"credential_missing");
  const compiled=await context.request.post(site+"/api/experiments/program",{headers:siteHeaders,data:{language:"python",mode:"run",source:"print(6 * 7)",stdin:""}});
  assert.equal(compiled.status(),200,"Compiler HTTP status");
  const program=await compiled.json();
  assert.equal(program.state,"ok");
  assert.equal(program.stdout.trim(),"42");
  report("知识中心与实验 AI 桥返回真实缺 Key，编译器实际输出 42");

  const provider="DeepSeek";
  const expiry=async()=> (await context.request.get(chat+"/api/keys?name="+provider,{headers:auth})).text();
  const syntheticCredential=await context.request.put(chat+"/api/keys",{headers:auth,data:{
    name:provider, value:JSON.stringify({apiKey:"synthetic-local-verification-"+randomUUID()}), expiresAt:null,
  }});
  assert.equal(syntheticCredential.status(),201);
  const savedExpiry=await expiry();
  assert.match(savedExpiry,/never/);
  const conversationId=randomUUID(), title="Synthetic deployment QA "+randomUUID();
  const message="Synthetic message "+randomUUID();
  const convo={conversationId,title,endpoint:"DeepSeek",model:"deepseek-flash",createdAt:new Date().toISOString(),
    messages:[{conversationId,messageId:randomUUID(),parentMessageId:"00000000-0000-0000-0000-000000000000",sender:"User",text:message,isCreatedByUser:true}]};
  const imported=await context.request.post(chat+"/api/convos/import",{headers:auth,multipart:{file:{
    name:"qa.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(convo)),
  }}});
  assert.equal(imported.status(),201);
  const findConversation=async()=> {
    const response=await context.request.get(chat+"/api/convos",{headers:auth});
    assert.ok(response.ok(),"Native conversation list returned HTTP "+response.status());
    return (await response.json()).conversations.find(item=>item.title===title);
  };
  const savedConversationId=(await findConversation())?.conversationId;
  assert.ok(savedConversationId,"LibreChat did not return the imported conversation");
  const chatMessage=async()=> {
    const response=await context.request.get(chat+"/api/messages/"+savedConversationId,{headers:auth});
    assert.ok(response.ok(),"Native message history returned HTTP "+response.status());
    return (await response.text()).includes(message);
  };
  assert.ok(await chatMessage());
  const exercise=await open("/experiments/room/database/postgres-query-plan");
  assert.ok(exercise.ok());
  await top().waitFor();
  await page.locator('[data-guide-control="tab-query"]').click();
  const sql=page.locator(".cm-content:visible").first();
  await sql.fill("EXPLAIN ANALYZE SELECT id FROM orders WHERE bucket = 1;");
  await sql.press("Enter");
  await page.getByRole("button",{name:"保存最近的查询计划",exact:true}).first().click();
  const record=await page.getByRole("link",{name:"查看记录与诊断",exact:true}).first().getAttribute("href");
  assert.ok(record?.startsWith("/experiments/runs/"));
  const run=record.split("/").at(-1);
  const runSaved=async()=> {
    const replay=await context.request.get(site+record,{maxRedirects:0});
    return replay.status()===307 && new URL(replay.headers().location,site).searchParams.get("runId")===run;
  };
  assert.ok(await runSaved());
  if(coordinated){
    if (restartMachine) {
      stopTestSite();
      docker([...compose,"stop"],process.env,90000);
      docker(["machine","stop",project],process.env,90000);
      assert.equal(docker(["machine","inspect",project,"--format","{{.State}}"]),"stopped");
      docker(["machine","start",project],process.env,90000);
      report("独立 Podman 机器已完全重启");
      restartedSite=spawn("cmd.exe",["/d","/c","npm run dev:podman"],{stdio:"inherit",windowsHide:true});
    } else {
      docker([...compose,"restart","mongodb","resources","api","arlo-gateway",...(production?["site"]:[])],process.env,180000);
    }
    await waitFor("synthetic records",async()=> (await identity()).user?.id===signedIn.id &&
      (await firstResource())===resourceId && (await records()).some(({href})=>href===learningHref) &&
      (await findConversation())?.conversationId===savedConversationId && await chatMessage() && await runSaved(),150);
    assert.equal(await expiry(),savedExpiry);
    if(production){
      docker([...compose,"up","-d","--no-deps","--force-recreate","--wait","site"],{
        ...process.env,SITE_PORT:String(ports.site),ARLO_PORT:String(ports.chat),ARLO_API_PORT:String(ports.api),
        RESOURCE_PORT:"46143",ALGOVERSE_SITE_IMAGE:"algoverse-account-qa:local",
      },180000);
      assert.equal((await identity()).user?.email,email);
      assert.ok(await runSaved());
    }
    report("重启后账号、聊天、学习、实验记录和合成模型凭据保留");
    if (restartMachine) {
      await page.goto(chat+"/c/"+savedConversationId);
      await page.getByText(message,{exact:true}).first().waitFor();
      await open("/knowledge/study?topic=binary-search");
      await page.getByRole("button",{name:"撤销已读"}).waitFor();
      report("Chrome 重新打开聊天正文与已读章节");
    }
  }
  await open("/ai-tutor");
  await page.waitForURL(url=>url.origin===chat&&url.pathname.startsWith("/c/"));
  await accountFrame.getByRole("button",{name:"个人中心",exact:true}).click();
  await accountFrame.getByRole("button",{name:"退出登录",exact:true}).click();
  await page.waitForURL(site+"/ai-tutor");
  assert.equal((await identity()).user,null);
  report("在 AI 助教退出，统一会话结束");
} finally {
  await browser.close();
  if (restartedSite && restartedSite.exitCode===null) stopTestSite();
}
