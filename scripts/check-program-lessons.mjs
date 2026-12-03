import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome" });
function runResponse(page) {
  return page.waitForResponse(response => response.url() === base + "/api/experiments/program" && response.request().method() === "POST");
}
function layout(stdout) {
  const dimensions = /^size=(\d+) stride=(\d+)$/m.exec(stdout);
  const addresses = /^addresses (0x\w+) (0x\w+)$/m.exec(stdout);
  assert.ok(dimensions && addresses);
  assert.equal(dimensions[1], dimensions[2]);
  assert.equal(BigInt(addresses[2]) - BigInt(addresses[1]), BigInt(dimensions[2]));
  return Number(dimensions[1]);
}
const lessons = [
  {
    id:"python-nested-copy", language:"python", second:"Copy each row", figure:"alias",
    inspect(first, second) {
      assert.match(first.stdout, /row_shared True\nsource \[\[9, 2\]/);
      assert.match(second.stdout, /row_shared False\nsource \[\[1, 2\]/);
      for (const [result, shared] of [[first,true],[second,false]]) {
        const locals = result.steps.at(-1).frames[0].variables;
        const id = name => locals.find(variable => variable.name === name)?.address;
        assert.ok(id("copied_row") && id("original_row"));
        assert.equal(id("copied_row") === id("original_row"), shared);
      }
    },
    edit: source => source.replace("result[0][0] = 9", "result[0][0] = 23"),
    checkEdit: stdout => assert.match(stdout, /result \[\[23, 2\]/),
  }, {
    id:"cpp-scope-destruction", language:"cpp", second:"One scope", figure:"lifetime",
    inspect(first, second) {
      assert.equal(first.stdout.trim(),"construct 1\nconstruct 2\ndestroy 2\ncheckpoint\ndestroy 1");
      assert.equal(second.stdout.trim(),"construct 1\nconstruct 2\ncheckpoint\ndestroy 2\ndestroy 1");
      assert.ok(first.steps.flatMap(step => step.frames).some(frame => frame.name.includes("~Token")));
    },
    edit: source => source.replace("outer(1)", "outer(11)"),
    checkEdit: stdout => assert.match(stdout, /construct 11[\s\S]*destroy 11/),
  }, {
    id:"c-struct-array-stride", language:"c", second:"Adjacent chars", figure:"layout",
    inspect(first, second) {
      assert.ok(layout(second.stdout) < layout(first.stdout));
      assert.ok(second.steps.flatMap(step => step.frames).some(frame => frame.variables.some(variable => variable.name === "second" && variable.target)));
    },
    edit: source => source.replace("int count;", "short count;"),
    checkEdit: stdout => { assert.match(stdout, /widths tag=1 count=2 flag=1/); layout(stdout); },
  }, {
    id:"python-exception-unwind", language:"python",second:"Raise exception",figure:"unwind",
    inspect(first,second) {
      assert.equal(first.stdout.trim(),"enter\ninner return\nfinally\nexit normal\ndone");
      assert.equal(second.stdout.trim(),"enter\nfinally\nexit ValueError\ncaught\ndone");
      assert.ok(second.steps.some(step=>step.frames.some(frame=>frame.name==="__exit__")));
    },
    edit:source=>source.replace('print("caught")','print("handled")'),
    checkEdit:stdout=>assert.match(stdout,/exit ValueError\nhandled\ndone/),
  }, {
    id:"cpp-virtual-dispatch",language:"cpp",second:"Square",figure:"dispatch",
    inspect(first,second) {
      assert.equal(first.stdout.trim(),"result 10");assert.equal(second.stdout.trim(),"result 25");
      for (const [run,name] of [[first,"Double::apply"],[second,"Square::apply"]])
        assert.ok(run.steps.some(step=>step.frames[0].name.includes(name)&&step.frames.some(frame=>frame.name==="evaluate")));
    },
    edit:source=>source.replace("evaluate(operation, 5)", "evaluate(operation, 7)"),
    checkEdit:stdout=>assert.equal(stdout.trim(),"result 49"),
  }, {
    id:"c-string-terminator",language:"c",second:"Early terminator",figure:"string",
    inspect(first,second) {
      assert.match(first.stdout,/capacity 6 length 3\nbytes 65 66 67 0 88 0\ntext ABC/);
      assert.match(second.stdout,/capacity 6 length 1\nbytes 65 0 67 0 88 0\ntext A/);
    },
    edit:source=>source.replace("'X'", "'Z'"),
    checkEdit:stdout=>assert.match(stdout,/bytes 65 0 67 0 90 0\ntext A/),
  },
];
try {
  for (const lesson of lessons) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(lesson.id)) continue;
    const page = await browser.newPage({viewport:{width:1440,height:920}});
    page.setDefaultTimeout(25000);
    await page.context().addCookies([{name:"av-room-language", value:"en",url:base}]);
    try {
      const firstRun = runResponse(page);
      await page.goto(`${base}/experiments/room/programming/${lesson.id}`, {waitUntil:"domcontentloaded",timeout:45000});
      const bench = page.locator(`[data-program-lesson="${lesson.id}"]`);
      const response = await firstRun;
      assert.equal(response.request().postDataJSON().language, lesson.language);
      const first = await response.json();
      assert.equal(first.state, "ok", JSON.stringify(first));
      const evidence = bench.locator(`[data-observed="${lesson.figure}"]`);
      await evidence.waitFor();
      assert.equal(await bench.locator(".cm-content").count(),0);
      await bench.getByRole("button",{name:"Keep result A",exact:true}).click();
      await bench.getByRole("button",{name:lesson.second,exact:true}).click();
      await evidence.waitFor({state:"detached"});
      const secondRun = runResponse(page);
      await bench.getByRole("button",{name:"Run debugger",exact:true}).click();
      const second = await (await secondRun).json();
      assert.equal(second.state,"ok", JSON.stringify(second));
      await evidence.waitFor();
      await bench.getByText("Compare runs", {exact:true}).waitFor();
      lesson.inspect(first,second);
      const slider = bench.getByRole("slider",{name:"Select debug step"});
      await slider.fill(await slider.getAttribute("max"));
      await bench.getByText("Inspect trace data", {exact:true}).click();
      await bench.getByRole("button",{name:"Memory",exact:true}).click();
      if (lesson.id !== "python-exception-unwind") await bench.locator(".program-memory").waitFor();
      await bench.getByRole("button",{name:"Source and input",exact:true}).click();
      const editor = bench.locator(".cm-content");
      const before = await editor.innerText();
      const source = lesson.edit(before);
      assert.notEqual(source,before);
      await editor.fill(source);
      const editedRun = runResponse(page);
      await bench.getByRole("button",{name:"Run",exact:true}).click();
      const third = await (await editedRun).json();
      assert.equal(third.state,"ok", JSON.stringify(third));
      lesson.checkEdit(third.stdout);
      console.log(`PASS ${lesson.id} · ${first.engine} · ${first.steps.length}/${second.steps.length} measured steps, alternate conditions and edited source`);
    } catch (error) {
      console.error(`FAIL ${lesson.id}: ${error.message}`);
      process.exitCode=1;
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
