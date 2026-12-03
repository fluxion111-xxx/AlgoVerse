import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { isRoomObservation } from "../src/lib/experiments/roomObservation.ts";
import { inquiryThemes } from "../src/lib/experiments/inquiryThemes.ts";
import { POST } from "./room-assistant-test-handler.mjs";

const base = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const context = await browser.newContext({ viewport: { width: 1450, height: 940 }, acceptDownloads: true });
await context.addCookies([{ name: "av-room-language", value: "en", url: base }]);
const failures = [];
const active = page => page.locator("[data-workbench-active]");
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const roomURL = room => `${base}/experiments/room/${room}?mode=explore`;
const workbenches = new Set(["circuits", "database", "graphics", "git", "networks"]);
const modeName = room => workbenches.has(room) ? "Free workbench" : "Independent inquiry";

async function open(room, page) {
  assert.equal((await page.goto(roomURL(room), { waitUntil: "domcontentloaded", timeout: 65000 })).status(), 200);
  const root = active(page);
  await root.locator("[data-workspace-switch]:enabled").waitFor();
  assert.match(await root.locator("[data-workspace-switch]").innerText(), new RegExp(modeName(room)));
  assert.equal(await root.locator("[data-inquiry]").count(), workbenches.has(room) ? 0 : 1);
  assert.equal(await root.locator(".room-surface").getAttribute("data-lesson"), null);
  return root;
}
async function native(root) {
  const iframe = root.locator(".room-surface > iframe").first();
  await iframe.waitFor();
  const frame = await (await iframe.elementHandle()).contentFrame();
  await frame.waitForURL(url => url.searchParams.get("practice") === "1");
  return frame;
}
async function settings(page) {
  const trigger = active(page).locator("[data-room-settings]");
  if (await trigger.getAttribute("aria-expanded") !== "true") await trigger.press("Enter");
  return active(page).locator(".room-practice-files");
}
async function save(page) {
  const menu = await settings(page);
  const downloading = page.waitForEvent("download");
  const rejected = menu.getByRole("status").filter({ hasText: /Check the file/ }).waitFor().then(() => { throw Error("The workspace refused to save"); });
  const [file] = await Promise.all([Promise.race([downloading,rejected]),button(menu,"Save practice file").press("Enter")]);
  const saved = JSON.parse(await readFile(await file.path(), "utf8"));
  await page.keyboard.press("Escape");
  return saved;
}
async function restore(page, snapshot, ok = true) {
  const menu = await settings(page);
  await menu.locator('input[type="file"]').setInputFiles({ name:"practice.json", mimeType:"application/json", buffer:Buffer.from(JSON.stringify(snapshot)) });
  await menu.getByRole("status").filter({ hasText: ok ? /^Done\.$/ : /Check the file/ }).waitFor();
  await page.keyboard.press("Escape");
}
async function reset(page) {
  const menu = await settings(page);
  await button(menu, "Reset practice").press("Enter");
  await button(menu, "Confirm reset").press("Enter");
  await menu.getByRole("status").filter({ hasText: /^Done\.$/ }).waitFor();
  await page.keyboard.press("Escape");
}

async function checkSwitch(page, room) {
  const surface = active(page).locator(".room-surface");
  const handle = await surface.elementHandle();
  await active(page).locator("[data-workspace-switch]").press("Enter");
  await active(page).getByRole("link", { name: "Back to course task", exact: true }).press("Enter");
  await page.waitForFunction(() => document.querySelector("[data-workbench-active] .room-surface")?.hasAttribute("data-lesson"));
  await active(page).locator("[data-workspace-switch]").press("Enter");
  await active(page).getByRole("link", { name: modeName(room), exact: true }).press("Enter");
  await page.waitForFunction(original => document.querySelector("[data-workbench-active] .room-surface") === original, handle);
  assert.equal(new URL(page.url()).searchParams.get("mode"),"explore");
  await handle.dispose();
}

const checks = {
  async programming(page, root) {
    const bench = root.locator("[data-program-workbench]");
    await bench.locator(".trace-board").waitFor({timeout:50000});
    await button(bench, "Source and input").click();
    const editor = bench.getByRole("textbox", { name:"Source code", exact:true });
    await bench.getByText("Standard input", { exact:true }).click();
    const stdin = bench.getByRole("textbox", { name:"Standard input", exact:true });
    async function trace(lang, source, expected) {
      await button(bench, lang).press("Enter");
      await editor.fill(source);
      await stdin.fill("23\n");
      const run = button(bench, "Run debugger");
      await run.waitFor({state:"visible"});
      assert.equal(await run.isEnabled(),true,`${lang} debugger should be ready`);
      const ready = page.waitForResponse(reply => reply.url().endsWith("/api/experiments/program") && reply.request().method() === "POST",{timeout:50000});
      const [response] = await Promise.all([ready,run.press("Enter")]);
      assert.equal(response.status(),200,await response.text());
      const result = await response.json();
      assert.equal(result.state, "ok", JSON.stringify(result).slice(-400));
      assert.equal(result.stdout.trim(), expected);
      assert.ok(result.steps.some(step => step.frames.length >= 2));
      await bench.locator('[data-program-status="ok"]').waitFor();
      return result;
    }
    await trace("Python", "def adjust(a):\n    return a + 91\n\nprint(adjust(int(input())))\n", "114");
    const c = await trace("C", '#include <stdio.h>\nvoid add(int *n){ *n+=18; }\nint main(void){ int n; scanf("%d",&n); add(&n); printf("%d\\n",n); }', "41");
    assert.ok(c.steps.some(step => step.frames.some(frame => frame.variables.some(variable => variable.address))));
    await trace("C++", "#include <iostream>\nint twice(int n){return n*2;}\nint main(){int n;std::cin>>n;std::cout<<twice(n)<<'\\n';}", "46");
    const file = await save(page);
    assert.equal(file.data.result.stdout.trim(), "46");
    await checkSwitch(page,"programming");
    assert.match(await editor.innerText(),/twice/);
    await button(bench, "Clear source").click();
    assert.equal((await editor.innerText()).trim(), "");
    await restore(page, { ...file, room: "database" }, false);
    await restore(page, file);
    assert.match(await editor.innerText(), /twice/);
    await reset(page);
    assert.doesNotMatch(await editor.innerText(), /twice/);
    await editor.fill("def broken(\n");
    await button(bench,"Syntax check").press("Enter");
    await bench.locator('[data-program-status="compile-error"]').waitFor();
  },
  async circuits(page, root) {
    const frame = await native(root);
    await frame.waitForFunction(() => window.avPracticeAdapter && window.avCircuitExport && globalScope?.allNodes);
    assert.equal(await frame.evaluate(() => globalScope.Input.length), 0);
    assert.equal(await frame.locator("body").getAttribute("data-course-project"), null);
    const canvas = frame.locator("#simulationArea");
    const close = frame.getByText("Close",{exact:true}).last();
    if (await frame.locator("#driver-page-overlay").isVisible() && await close.isVisible()) await close.click();
    const input = frame.locator("#Input");
    if (!(await input.isVisible())) await button(frame,"Input").click();
    await input.click();
    await frame.waitForFunction(() => globalScope.Input.some(pin=>pin.newElement));
    await canvas.hover({position:{x:520,y:340}});
    await canvas.click({position:{x:520,y:340},delay:100});
    await frame.waitForFunction(() => globalScope.Input.some(pin=>!pin.newElement && pin.x > 0));
    await frame.locator('button[title="Delete Selected"]').press("Enter");
    await frame.waitForFunction(() => globalScope.Input.length === 0);
    const blank = await save(page);
    const demo = JSON.parse(await readFile(new URL("../public/professional/circuits/course/digital-mux.json",import.meta.url)));
    const project = { ...blank, data: demo };
    await restore(page, { ...blank, data:{formatVersion:"broken"} }, false);
    await restore(page, project);
    await frame.waitForFunction(() => globalScope.Input.length > 1 && globalScope.Output.length > 0);
    if (await frame.locator("#driver-page-overlay").isVisible() && await close.isVisible()) await close.click();
    const toggle = async label => {
      const position=await frame.evaluate(label=>{
        const pin=globalScope.Input.find(candidate=>candidate.label===label);
        return {x:pin.x*globalScope.scale+globalScope.ox,y:pin.y*globalScope.scale+globalScope.oy};
      },label);
      await canvas.hover({position});
      await frame.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await canvas.click({position,delay:100});
    };
    await toggle("A");
    await frame.waitForFunction(() => globalScope.Output[0]?.state===1).catch(async error=>{
      const pins=await frame.evaluate(()=>({input:globalScope.Input.map(p=>[p.label,p.state]),output:globalScope.Output.map(p=>[p.label,p.state]),viewport:[globalScope.scale,globalScope.ox,globalScope.oy]}));
      throw new Error(error.message+" "+JSON.stringify(pins));
    });
    await toggle("select");
    await frame.waitForFunction(() => globalScope.Output[0]?.state===0);
    const edited = await save(page);
    assert.ok(Object.values(edited.data.circuits).some(circuit => circuit.netlist.nets.length === 4));
    await checkSwitch(page,"circuits");
    assert.deepEqual(await frame.evaluate(() => globalScope.Input.map(pin=>pin.state)),[1,0,1]);
    await reset(page);
    await frame.waitForFunction(() => window.avCircuitExport && globalScope.Input.length === 0);
  },
  async database(page, root) {
    const db = root.locator(".db-workbench");
    const databases = db.getByRole("combobox", { name:"Databases" });
    await databases.selectOption("temporary-blank");
    await db.getByText("PostgreSQL ready", { exact:true }).waitFor();
    const query = () => button(db, "SQL query").click();
    async function execute(sql, expected) {
      await query();
      await db.locator(".cm-content").fill(sql);
      await button(db, "Run SQL").click();
      const response = db.locator(".PGliteRepl-table");
      if (expected) await response.getByText(expected, { exact:true }).last().waitFor();
      else await button(db, "Run SQL").waitFor();
    }
    await execute("CREATE TABLE practice_table (id int PRIMARY KEY, note text); INSERT INTO practice_table VALUES (171,'桔子'); SELECT id FROM practice_table;", "171");
    await execute("UPDATE practice_table SET id=172; SELECT id FROM practice_table;", "172");
    await execute("DROP TABLE practice_table; SELECT 0 AS remaining;", "0");
    await button(db, "New blank database").click();
    const form = db.getByRole("dialog");
    const name = form.getByRole("textbox");
    await name.fill("practice_saved_314");
    await name.press("Enter");
    await form.waitFor({state:"hidden"});
    await db.getByText("PostgreSQL ready",{exact:true}).waitFor();
    await execute("CREATE TABLE saved (n int); INSERT INTO saved VALUES (314); SELECT n FROM saved;", "314");
    await db.locator(".cm-content").fill("SELECT n FROM saved;");
    await checkSwitch(page,"database");
    await db.locator(".cm-content").filter({hasText:"SELECT n FROM saved;"}).waitFor();
    await page.reload({waitUntil:"domcontentloaded"});
    await db.getByText("PostgreSQL ready",{exact:true}).waitFor();
    await query();
    await db.locator(".cm-content").filter({hasText:"SELECT n FROM saved;"}).waitFor();
    await button(db, "Run SQL").click();
    await db.locator(".PGliteRepl-table").getByText("314",{exact:true}).waitFor();
    await execute("DROP TABLE saved; SELECT 0 AS remaining;", "0");
    await db.locator(".cm-content").fill("SELECT n FROM saved;");
    await button(db,"Run SQL").press("Enter");
    await db.getByText(/relation "saved" does not exist/).waitFor();
    await databases.selectOption("temporary-blank");
    await db.getByText("PostgreSQL ready",{exact:true}).waitFor();
    await execute("CREATE TABLE temporary_only (n int); INSERT INTO temporary_only VALUES (2); SELECT n FROM temporary_only;", "2");
    await db.locator(".db-more summary").press("Enter");
    await db.getByTestId("reset-repl").press("Enter");
    await db.getByText("PostgreSQL ready",{exact:true}).waitFor();
    await execute("SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'temporary_only';", "0");
  },
  async learning(page, root) {
    const frame = await native(root);
    await frame.waitForFunction(() => window.avPlaygroundPractice);
    await frame.locator(".playground-practice-data summary").click();
    await frame.locator(".playground-practice-data textarea").fill("100,0,1");
    await frame.locator("[data-load-points]").click();
    await frame.locator(".playground-practice-data [role=status]").filter({hasText:/Check the rows/}).waitFor();
    const csv = Array.from({length:18},(_, i)=>[(i % 9 - 4) * .6, i < 9 ? -1.2 : 1.2, i < 9 ? -1 : 1].join(",")).join("\n");
    await frame.locator(".playground-practice-data textarea").fill(csv);
    await frame.locator("[data-load-points]").click();
    await frame.waitForFunction(() => window.avPlaygroundPractice.custom()?.length === 18);
    await frame.locator("#learningRate").selectOption("0.1");
    await frame.locator("#activations").selectOption("relu");
    await frame.locator("#regularizations").selectOption("L2");
    await frame.locator("#regularRate").selectOption("0.01");
    await frame.locator("#batchSize").fill("3");
    await frame.locator("#canvas-xSquared").click();
    await frame.locator("#add-layers").click();
    const before = await frame.evaluate(() => window.avPlaygroundEvidence(false).lossTrain);
    for (let i=0;i<4;i++) await frame.locator("#next-step-button").click();
    const file = await save(page);
    assert.equal(file.data.epoch, 4);
    assert.equal(file.data.layers.length > 3, true);
    assert.notEqual(await frame.evaluate(() => window.avPlaygroundEvidence(false).lossTrain),before);
    await frame.locator("[data-clear-points]").click();
    await frame.waitForFunction(() => !window.avPlaygroundPractice.custom());
    await restore(page,file);
    assert.equal(await frame.evaluate(() => window.avPlaygroundEvidence(false).epoch),4);
    assert.equal(await frame.locator("#learningRate").inputValue(),"0.1");
    await checkSwitch(page,"learning");
    assert.equal(await frame.evaluate(() => window.avPlaygroundEvidence(false).epoch),4);
    await reset(page);
    await frame.waitForFunction(() => window.avPlaygroundEvidence?.(false).epoch === 0 && !window.avPlaygroundPractice?.custom());
    await frame.locator("#batchSize").fill("30");
    await frame.locator("#play-pause-button").press("Enter");
    await frame.waitForFunction(() => window.avPlaygroundEvidence(false).epoch >= 2);
    await frame.locator("#play-pause-button").press("Enter");
    const paused = await frame.evaluate(() => window.avPlaygroundEvidence(false).epoch);
    await frame.evaluate(() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await frame.evaluate(() => window.avPlaygroundEvidence(false).epoch),paused);
    await frame.locator("#reset-button").press("Enter");
    await frame.waitForFunction(() => window.avPlaygroundEvidence(false).epoch === 0);
  },
  async graphics(page, root) {
    const workspace = root.locator("[data-free-render]");
    await workspace.locator("canvas").waitFor();
    await button(workspace, "Clear scene objects").click();
    await workspace.locator("[data-free-scene-count]").filter({hasText:/^0 objects/}).waitFor();
    const blank = await workspace.locator("canvas").screenshot();
    const type = workspace.getByLabel("Object type");
    for (const kind of ["torus", "box", "point"]) {
      await type.selectOption(kind);
      await button(workspace, "Add object").click();
    }
    await workspace.getByLabel("Scene object").selectOption("2");
    await workspace.getByLabel("Position X", {exact:true}).fill("2.8");
    await workspace.getByLabel("Rotation Y", {exact:true}).fill("57");
    await workspace.getByLabel("Scale Z", {exact:true}).fill("1.7");
    await workspace.getByLabel("Material", {exact:true}).selectOption("unlit");
    await workspace.getByLabel("Texture", {exact:true}).selectOption("checker");
    await workspace.getByText("Camera and background", {exact:true}).click();
    await workspace.getByLabel("Projection", {exact:true}).selectOption("orthographic");
    await workspace.getByLabel("View height", {exact:true}).fill("9");
    assert.notDeepEqual(await workspace.locator("canvas").screenshot(),blank);
    const file = await save(page);
    assert.equal(file.data.elements[1].position[0],2.8);
    assert.equal(file.data.elements[1].texture,"checker");
    assert.equal(file.data.projection,"orthographic");
    await button(workspace,"Delete selected").click();
    await workspace.locator("[data-free-scene-count]").filter({hasText:/^2 objects/}).waitFor();
    await restore(page,{...file,data:{...file.data,fov:1000}},false);
    await restore(page,file);
    await workspace.locator("[data-free-scene-count]").filter({hasText:/^3 objects/}).waitFor();
    await checkSwitch(page,"graphics");
    await workspace.locator("canvas").waitFor();
    await workspace.locator("[data-free-scene-count]").filter({hasText:/^3 objects/}).waitFor();
    await reset(page);
    await workspace.locator("[data-free-scene-count]").filter({hasText:/^2 objects/}).waitFor();
  },
  async git(page, root) {
    const frame = await native(root);
    await frame.waitForFunction(() => window.avPracticeAdapter && window.avGitTree?.()?.branches?.main);
    const emptyGraph = await save(page);
    const field = frame.locator("#commandTextField");
    async function command(value) {
      await field.fill(value);
      await field.press("Enter");
    }
    await command("git branch octagon");
    await frame.waitForFunction(() => window.avGitTree().branches.octagon);
    await command("git checkout octagon");
    await frame.waitForFunction(() => window.avGitTree().HEAD.target === "octagon");
    for (let i=0;i<2;i++) {
      await command("git commit");
      await frame.waitForFunction(count => Object.keys(window.avGitTree().commits).length === count,i+3);
    }
    await command("git checkout main");
    await frame.waitForFunction(() => window.avGitTree().HEAD.target === "main");
    await command("git merge octagon");
    await frame.waitForFunction(() => {
      const tree = window.avGitTree();
      return Object.keys(tree.commits).length === 4 && tree.branches.octagon?.target === tree.branches.main.target;
    });
    const file = await save(page);
    await restore(page,{...file,data:{...file.data,commits:{}}},false);
    await checkSwitch(page,"git");
    assert.ok(await frame.evaluate(() => window.avGitTree().branches.octagon));
    // Replace the workbench graph using its practice file. This never touches the workspace repository.
    await restore(page,emptyGraph);
    await frame.waitForFunction(() => !window.avGitTree().branches.octagon);
    await restore(page, file);
    await frame.waitForFunction(() => window.avGitTree().branches.octagon);
    await reset(page);
    await frame.waitForFunction(() => window.avGitTree?.() && !window.avGitTree().branches.octagon);
  },
  async events(page, root) {
    const frame = await native(root);
    await frame.waitForFunction(() => window.avPracticeAdapter && window.state);
    await frame.getByLabel("Cluster size").selectOption("7");
    await frame.getByRole("button",{name:"New cluster",exact:true}).click();
    assert.equal(await frame.locator("#servers > g").count(),7);
    await frame.evaluate(() => playback.resume());
    await frame.waitForFunction(() => state.current.servers.some(node => node.state==="leader"));
    await frame.getByLabel("Log value").fill("orange42");
    await button(frame,"Send to leader").press("Enter");
    await frame.waitForFunction(() => state.current.servers.some(node => node.log[node.commitIndex - 1]?.value === "orange42"));
    await frame.evaluate(() => playback.pause());
    const file = await save(page);
    await frame.getByLabel("Cluster size").selectOption("3");
    await frame.getByRole("button",{name:"New cluster",exact:true}).click();
    assert.equal(await frame.locator("#servers > g").count(),3);
    await restore(page,{...file,data:{...file.data,time:-1}},false);
    await restore(page,file);
    assert.equal(await frame.locator("#servers > g").count(),7);
    assert.ok(await frame.evaluate(() => state.current.servers.some(node => node.log[node.commitIndex - 1]?.value === "orange42")));
    assert.equal(await frame.evaluate(() => { state.seek(0); return state.current.time; }),file.data.time);
    await checkSwitch(page,"events");
    assert.equal(await frame.locator("#servers > g").count(),7);
    await reset(page);
    await frame.waitForFunction(() => window.state?.current.servers.length === 5);
  },
  async compiler(page, root) {
    const frame = await native(root);
    await frame.waitForFunction(() => window.avPracticeAdapter && window.monaco?.editor.getModels().length);
    const edit = value => frame.evaluate(text => monaco.editor.getModels()[0].setValue(text), value);
    const source = "function weigh(a, b) { return a > b ? a-b : a+b; }\nconst result = weigh(33,12);";
    await edit(source);
    await frame.locator("#analysis-graph").getByText("weigh",{exact:true}).first().waitFor();
    await button(frame,"Tokens").click();
    await frame.locator("#analysis-graph").getByText("33",{exact:true}).first().waitFor();
    const file = await save(page);
    await edit("function )");
    await frame.locator("#info.alert").waitFor();
    await edit("");
    await restore(page,file);
    assert.equal(await frame.evaluate(() => monaco.editor.getModels()[0].getValue()),source);
    await checkSwitch(page,"compiler");
    assert.equal(await frame.evaluate(() => monaco.editor.getModels()[0].getValue()),source);
    await reset(page);
    await frame.waitForFunction(() => window.monaco?.editor.getModels()[0]?.getValue().includes("answer"));
  },
  async structures(page, root) {
    const frame = await native(root);
    await frame.waitForFunction(() => window.avPracticeAdapter && currentAlgorithm);
    const select = frame.locator("#algorithmSelector");
    await select.selectOption("Tree.AVL");
    const controls = frame.locator("#algorithmSpecificControls");
    async function operation(field, value, action) {
      await frame.evaluate(key => { currentAlgorithm[key].dataset.practiceField = key; },field);
      await controls.locator(`[data-practice-field="${field}"]`).fill(value);
      await button(controls,action).click();
      await frame.evaluate(() => currentAlgorithm.animationManager.skipForward());
    }
    for (const value of ["39","17","8","54"]) await operation("insertField",value,"Insert");
    await operation("findField","54","Find");
    await operation("deleteField","8","Delete");
    const file = await save(page);
    assert.equal(file.data.algorithm,"Tree.AVL");
    assert.ok(file.data.actions.some(([method,[arg]])=>method==="deleteAction" && Number(arg)===8));
    await button(frame,"Clear current structure").click();
    assert.equal(await frame.evaluate(() => currentAlgorithm.actionHistory.length),0);
    await select.selectOption("Queue.Array");
    await restore(page,file);
    assert.equal(await select.inputValue(),"Tree.AVL");
    assert.ok((await frame.evaluate(() => currentAlgorithm.actionHistory.length)) >= 5);
    await checkSwitch(page,"structures");
    assert.equal(await select.inputValue(),"Tree.AVL");
    await select.selectOption("Heap.Binary");
    await button(controls,"Random array").press("Enter");
    await frame.evaluate(() => currentAlgorithm.animationManager.skipForward());
    const heap = await save(page);
    const values = await frame.evaluate(() => currentAlgorithm.arrayData.slice(1));
    assert.equal(heap.data.actions[0][0],"buildHeap");
    assert.ok(Array.isArray(heap.data.actions[0][1][0]));
    await restore(page,{...heap,data:{...heap.data,actions:[["buildHeap",[["bad"]]]]}},false);
    await restore(page,heap);
    assert.deepEqual(await frame.evaluate(() => currentAlgorithm.arrayData.slice(1)),values);
    await reset(page);
    await frame.waitForFunction(() => window.currentAlgorithm?.constructor.name === "BST" && currentAlgorithm.actionHistory.length === 0);
  },
  async systems(page, root) {
    const frame = await native(root);
    await frame.locator("[data-clear-processes]").click();
    assert.equal(await frame.locator('input[data-field="name"]').count(),0);
    for (let i=0;i<3;i++) await frame.locator("#addRowBtn").click();
    const row = (key, index) => frame.locator(`input[data-field="${key}"]`).nth(index);
    await row("name",0).fill("Job Mango");
    await row("burst",0).fill("13"); await row("arrival",1).fill("4"); await row("burst",1).fill("9");
    await button(frame,"Round Robin").click();
    await frame.locator("#quantumInput").fill("3");
    await frame.locator("#runBtn").click();
    await frame.waitForFunction(() => lastScheduledInputs?.quantum===3 && lastResult.segments.some(row=>row.name==="Job Mango"));
    const file = await save(page);
    await row("burst",0).fill("1001");
    await frame.locator("#runBtn").click();
    await frame.getByText(/valid process values/).waitFor();
    await page.keyboard.press("Escape");
    await restore(page,file);
    assert.equal(await row("burst",0).inputValue(),"13");
    await checkSwitch(page,"systems");
    assert.equal(await row("name",0).inputValue(),"Job Mango");
    await reset(page);
    await frame.waitForFunction(() => document.querySelector('input[data-field="name"]')?.value === "P1");
  },
  async networks(page, root) {
    const frame = await native(root);
    await frame.waitForFunction(()=>window.__netsim?.get().st && !window.__netsim.get().st.scenario);
    const topology = () => frame.evaluate(()=>Object.values(window.__netsim.get().st.nodes).map(node=>node.name));
    assert.deepEqual(await topology(),[]);
    await frame.evaluate(() => {
      const { send } = window.__netsim.get();
      send({type:"addNode",nodeType:"host",kind:"laptop",name:"Free-A",x:170,y:270});
      send({type:"addNode",nodeType:"host",kind:"desktop",name:"Free-B",x:480,y:270});
    });
    await frame.waitForFunction(() => Object.keys(window.__netsim.get().st.nodes).length === 2);
    await frame.evaluate(() => {
      const {st,send}=window.__netsim.get();
      const [a,b]=Object.values(st.nodes);
      send({type:"setIface",node:a.id,iface:"eth0",ip:"10.45.6.17",prefix:27});
      send({type:"setIface",node:b.id,iface:"eth0",ip:"10.45.6.18",prefix:27});
      send({type:"connect",a:a.id,aIface:0,b:b.id,bIface:0});
      send({type:"runCmd",node:a.id,line:"ping -c 2 10.45.6.18"});
    });
    await frame.getByTestId("btn-turbo").click();
    await frame.waitForFunction(()=>Object.values(window.__netsim.get().st.nodes).find(node=>node.name==="Free-A")?.terminal.some(line=>line.includes("bytes from 10.45.6.18")));
    const menu = frame.locator("summary[title='More actions']");
    if (!(await menu.evaluate(node=>node.parentElement.open))) await menu.click();
    const [file] = await Promise.all([page.waitForEvent("download"),button(frame,"Save topology").click()]);
    const payload = await readFile(await file.path());
    await frame.evaluate(()=>{const {st,send}=window.__netsim.get();send({type:"removeNode",id:Object.values(st.nodes).find(node=>node.name==="Free-B").id});});
    await frame.waitForFunction(()=>Object.keys(window.__netsim.get().st.nodes).length===1);
    if (!(await menu.evaluate(node=>node.parentElement.open))) await menu.click();
    const [choose] = await Promise.all([page.waitForEvent("filechooser"),button(frame,"Load topology").click()]);
    await choose.setFiles({name:"topology.json",mimeType:"application/json",buffer:payload});
    await frame.waitForFunction(()=>Object.keys(window.__netsim.get().st.nodes).length===2);
    if (!(await menu.evaluate(node=>node.parentElement.open))) await menu.press("Enter");
    const [invalid] = await Promise.all([page.waitForEvent("filechooser"),button(frame,"Load topology").press("Enter")]);
    await invalid.setFiles({name:"invalid.json",mimeType:"application/json",buffer:Buffer.from("{")});
    await frame.waitForFunction(()=>Boolean(window.__netsim.get().error));
    assert.deepEqual(await topology(),["Free-A","Free-B"]);
    await frame.evaluate(()=>window.__netsim.get().dismissError());
    await checkSwitch(page,"networks");
    assert.deepEqual(await topology(),["Free-A","Free-B"]);
    await frame.getByTestId("btn-new").press("Enter");
    await frame.getByRole("dialog").locator("button").last().press("Enter");
    await frame.waitForFunction(()=>Object.keys(window.__netsim.get().st.nodes).length===0);
  },
};

async function verifyTutor(page, room, root, theme) {
  const tutor = root.locator("#room-tutor");
  await page.route("**/api/experiments/assistant", async route => {
    const request = route.request();
    const body = request.postDataJSON();
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, options) => {
      assert.equal(String(url), "http://127.0.0.1:3087/api/auth/algoverse");
      const task = JSON.parse(options.body);
      if (task.action === "session") return Response.json({ user: { id: "a1".repeat(12) } });
      assert.equal(task.action, "ai-complete");
      assert.deepEqual(task.input.current, body.observation.fields);
      assert.equal(task.input.inquiry,theme?.title[1]);
      return Response.json({ model: { label:"local test double" }, text:JSON.stringify({ answer:"Local observation received.",next:"Review the graph." }) });
    };
    try {
      const headers = new Headers(request.headers());
      headers.set("host", new URL(request.url()).host);
      headers.set("x-forwarded-for","127.0.0.1");
      const result = await POST(new Request(request.url(), {method:"POST",headers,body:request.postData()}));
      await route.fulfill({status:result.status,json:await result.json()});
    } finally { globalThis.fetch = realFetch; }
  }, {times:1});
  await root.locator("[data-room-ai]").click();
  await tutor.locator("textarea").fill("Explain the current result.");
  const [request,result] = await Promise.all([page.waitForRequest("**/api/experiments/assistant"),page.waitForResponse("**/api/experiments/assistant"),
    button(tutor,"Send with current data").press("Enter")]);
  assert.equal(result.status(),200,await result.text());
  const payload = request.postDataJSON();
  assert.equal(payload.inquiry,theme?.id);
  if (theme) assert.equal(payload.topic,theme.topic);
  assert.equal(payload.task,undefined);
  assert.ok(isRoomObservation(payload.observation,room));
  await tutor.getByText("Local observation received.",{exact:true}).first().waitFor();
  await button(root,"Close tutor").press("Enter");
  await page.waitForFunction(() => !history.state?.avRoomOverlay);
}

async function verifyTopics(page, room, root) {
  const themes = inquiryThemes(room);
  const picker = root.getByRole("combobox", {name:"Inquiry topic", exact:true});
  assert.deepEqual(await picker.locator("option").evaluateAll(options => options.map(option => option.value)), themes.map(theme => theme.id));
  const firstWorkspace = await root.locator(".room-surface").elementHandle();
  for (const [index, theme] of themes.entries()) {
    if (index) await picker.selectOption(theme.id);
    await root.locator(`[data-inquiry="${theme.id}"]`).waitFor();
    assert.ok(await root.getByText(theme.prompt[1], {exact:true}).isVisible());
    if (index===3) {
      if(room==="programming") {
        const bench=root.locator(`[data-program-lesson="${theme.program}"]`);
        await bench.locator(".trace-board").waitFor({timeout:50000});
        await bench.getByRole("slider",{name:"Select debug step"}).fill("2");
      }else{
        const frame=await native(root);
        if(room==="learning")await frame.locator("#next-step-button").click();
        if(room==="events")await frame.locator('[data-raft-action="step"]').click();
        if(room==="compiler")await frame.waitForFunction(()=>window.avParserState?.().code.includes("for(let i"));
        if(room==="structures") {
          await frame.locator("[data-course-graph]").selectOption("1");
          await frame.evaluate(()=>{currentAlgorithm.startField.value="0";currentAlgorithm.startButton.click();});
        }
        if(room==="systems")await frame.locator("#ganttTrack .gantt-block").first().waitFor();
      }
    } else if (room === "programming") {
      const bench = root.locator(`[data-program-lesson="${theme.program}"]`);
      await bench.locator(".trace-board").waitFor({ timeout:50000 });
      const step = bench.getByRole("slider", {name:"Select debug step"});
      assert.ok(Number(await step.getAttribute("max")) > 1);
      await step.fill("1");
      assert.equal(await bench.getByRole("button", {name:"Source and input", exact:true}).getAttribute("aria-expanded"),"false");
      await button(bench,"Source and input").click();
      await bench.getByText("Standard input", {exact:true}).click();
      await bench.getByRole("textbox",{name:"Standard input",exact:true}).fill(["5","2","16"][index]);
      const [response] = await Promise.all([page.waitForResponse(reply => reply.url().endsWith("/api/experiments/program") && reply.request().method() === "POST"),
        button(bench,"Run debugger").click()]);
      const measured = await response.json();
      assert.equal(measured.state,"ok",measured.diagnostics);
      assert.ok(measured.stdout.trim().endsWith(["120","23","16 21"][index]));
      assert.ok(measured.steps.length > 2);
      await bench.locator('[data-program-status="ok"]').waitFor();
    } else {
      const frame = await native(root);
      await frame.waitForFunction(() => window.avPracticeAdapter);
      if (room === "learning") {
        await frame.locator("#next-step-button").click();
        const file = await frame.evaluate(() => avPlaygroundPractice.read());
        assert.equal(file.epoch,1);
        const hash = new URLSearchParams(file.hash);
        assert.equal(hash.get("problem"),index === 2 ? "regression" : "classification");
        assert.equal(hash.get(index === 2 ? "regDataset" : "dataset"),["xor","spiral","reg-gauss"][index]);
      }
      if (room === "events") {
        const size = [5,3,7][index];
        await frame.waitForFunction(size => state?.current.servers.length === size,size);
        assert.equal(await frame.locator("#servers > g").count(),size);
        if (theme.id === "delay") {
          const field = frame.getByLabel("Message latency");
          assert.equal(await field.inputValue(),"slow");
          await field.selectOption("fast");
          await frame.evaluate(() => playback.resume());
          await frame.waitForFunction(() => state.current.messages.some(msg => msg.recvTime - msg.sendTime >= 2000 && msg.recvTime - msg.sendTime <= 5000));
          await frame.evaluate(() => playback.pause());
          const file = await save(page);
          await field.selectOption("normal");
          await restore(page,file);
          assert.equal(await field.inputValue(),"fast");
        }
      }
      if (room === "compiler") {
        await frame.locator(`#${["ast","flow","calls"][index]}-view[aria-pressed=true]`).waitFor();
        await frame.waitForFunction(() => monaco.editor.getModels()[0]?.getValue() && document.querySelector("#analysis-graph")?.textContent.length > 2);
      }
      if (room === "structures") {
        await frame.waitForFunction(() => currentAlgorithm);
        assert.equal(await frame.locator("#algorithmSelector").inputValue(),["Tree.BST","Heap.Binary","Sort.Comparison"][index]);
        if (theme.id === "sort") {
          const input = frame.getByLabel("Array values (1–99)");
          const load = button(frame,"Load array");
          await input.fill("99, 1, 7, 7, 13");
          await load.click();
          const inputValues = [99,1,7,7,13];
          assert.deepEqual(await frame.evaluate(() => currentAlgorithm.arrayData),inputValues);
          await input.fill("0, 7");
          await load.click();
          await frame.getByText("Enter 1–200 integers between 1 and 99.").waitFor();
          assert.deepEqual(await frame.evaluate(() => currentAlgorithm.arrayData),inputValues);
          for (const method of ["merge","quick"]) {
            await input.fill(inputValues.join(", "));
            await load.click();
            await frame.locator("#algorithmSpecificControls select").last().selectOption(method);
            await button(frame.locator("#algorithmSpecificControls"),"Run").click();
            await frame.evaluate(() => currentAlgorithm.animationManager.skipForward());
            assert.deepEqual(await frame.evaluate(() => currentAlgorithm.arrayData),[1,7,7,13,99]);
          }
          const file = await save(page);
          await frame.locator("#algorithmSelector").selectOption("Tree.AVL");
          await restore(page,file);
          assert.deepEqual(await frame.evaluate(() => currentAlgorithm.oldArrayData),inputValues);
          assert.deepEqual(await frame.evaluate(() => currentAlgorithm.arrayData),file.data.values);
        }
      }
      if (room === "systems") {
        const algorithm = ["srtf","rr","priority"][index];
        await frame.waitForFunction(algorithm => activeAlgoKey === algorithm && lastResult?.segments.length,algorithm);
        assert.ok(await frame.locator("#ganttTrack").isVisible());
        assert.equal(await frame.locator('input[data-field="name"]').count(),[2,3,5][index]);
      }
    }
    await verifyTutor(page,room,root,theme);
  }
  await checkSwitch(page,room);
  assert.equal(await picker.inputValue(),themes.at(-1).id);
  await picker.selectOption(themes[0].id);
  await page.waitForFunction(original => document.querySelector("[data-workbench-active] .room-surface") === original,firstWorkspace);
  await firstWorkspace.dispose();
  if (room === "structures") {
    await root.locator("[data-workspace-switch]").press("Enter");
    await root.locator("[data-room-library]").press("Enter");
    await root.locator('a[data-task="sorting"]').press("Enter");
    await root.locator('.room-surface[data-lesson="sorting"]').waitFor();
    const course = await root.locator(".room-surface").elementHandle();
    await root.locator("[data-workspace-switch]").press("Enter");
    await root.getByRole("link",{name:modeName(room),exact:true}).press("Enter");
    await root.locator('[data-inquiry="tree"]').waitFor();
    await root.locator("[data-workspace-switch]").press("Enter");
    await root.getByRole("link",{name:"Back to course task",exact:true}).press("Enter");
    await page.waitForFunction(node => document.querySelector("[data-workbench-active] .room-surface") === node,course);
    await course.dispose();
  }
}

try {
  const topicRun = process.argv.includes("--topics");
  const rooms = process.argv.slice(2).filter(arg => arg !== "--topics");
  for (const [room, verify] of Object.entries(checks)) {
    if (rooms.length && !rooms.includes(room) || topicRun && workbenches.has(room)) continue;
    const page = await context.newPage();
    page.setDefaultTimeout(16000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    try {
      const root = await open(room,page);
      if (topicRun) await verifyTopics(page,room,root);
      else {
        await verify(page,root);
        if (workbenches.has(room)) await verifyTutor(page,room,root);
      }
      assert.deepEqual(errors,[]);
      console.log("PASS",room,topicRun ? "all inquiry themes and tutor observations" : "custom operations and persistence");
    } catch (error) {
      failures.push(room);
      const state = await active(page).evaluate(node => ({
        picker: node.querySelector("[data-workspace-switch]")?.getAttribute("aria-label"),
        inquiry: node.querySelector("[data-inquiry]")?.dataset.inquiry,
        workspaces: document.querySelectorAll(".professional-room").length,
        history: history.state?.avWorkspace, panel: history.state?.avRoomOverlay,
        tutor: node.querySelector("#room-tutor [role=alert]")?.textContent,
        observations: node.querySelector("[data-observation]")?.textContent?.slice(0,150),
      })).catch(() => ({}));
      console.error("FAIL",room,page.url(),error.stack,errors,state);
    } finally { await page.close(); }
  }
  assert.deepEqual(failures,[]);
} finally { await browser.close(); }
