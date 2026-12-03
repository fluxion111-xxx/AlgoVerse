import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const bits = (n,width)=>Array.from({length:width},(_,i)=>(n>>(width-i-1))&1);
const cases = {
  "digital-r2-hamming": { inputs:["P1","P2","D","P4","X","Y","Z"], outputs:["S1","S2","S4"], expect:([a,b,c,d,e,f,g])=>[a^c^e^g,b^c^f^g,d^e^f^g] },
  "digital-r2-bcd": { inputs:["C","B3","B2","B1"], outputs:["Adjust"], expect:([a,b,c,d])=>[+(a||8*b+4*c+2*d>=10)] },
  "digital-r2-mul": { inputs:["A1","A0","B1","B0"], outputs:["P3","P2","P1","P0"], expect:([a,b,c,d])=>bits((2*a+b)*(2*c+d),4) },
  "digital-r2-signed-less": { inputs:["A1","A0","B1","B0"], outputs:["SignedLess","UnsignedLess"], expect:([a,b,c,d])=>[+(-2*a+b< -2*c+d),+(2*a+b<2*c+d)] },
  "digital-r2-arbiter": { inputs:["ReqA","ReqB","Turn"], outputs:["GrantA","GrantB"], expect:([a,b,c])=>[+(a&&(!b||!c)),+(b&&(!a||c))] },
  "digital-r2-ready": { inputs:["Full","InValid","OutReady"], outputs:["InReady","Push","Pop","NextFull"], expect:([a,b,c])=>[+(!a||c),+(b&&(!a||c)),+(a&&c),+((a&&!c)||b)] },
  "digital-r2-lfsr": { inputs:["Q2","Q1","Q0"], outputs:["N2","N1","N0"], expect:([a,b,c])=>[b,c,a^c] },
  "digital-r2-booth": { inputs:["Q","Prev"], outputs:["Add","Sub","Hold"], expect:([a,b])=>[+(!a&&b),+(a&&!b),+(a===b)] },
  "digital-r2-onehot": { inputs:["A","B","C"], outputs:["Empty","Multi","Valid"], expect:([a,b,c])=>[+(a+b+c===0),+(a+b+c>1),+(a+b+c===1)] },
  "digital-r2-johnson": { inputs:["Q2","Q1","Q0"], outputs:["N2","N1","N0"], expect:([a,b,c])=>[b,c,1-a] },
  "digital-r2-edge": { inputs:["Old","Now","Enable"], outputs:["Rise","Fall","Change"], expect:([a,b,c])=>[+(!a&&b&&c),+(a&&!b&&c),+((a!==b)&&c)] },
  "digital-r2-bypass": { inputs:["W1","W0","R1","R0","En"], outputs:["Forward"], expect:([a,b,c,d,e])=>[+(e&&(a||b)&&a===c&&b===d)] },
  "digital-r2-align": { inputs:["Word","Half","Addr"], outputs:["Low","High","Fault"], expect:([a,b,c])=>[+(a||(!c&&b)),+(a||(c&&b)),+(a&&c)] },
  "digital-r2-seq101": { inputs:["Seen1","Seen10","Bit"], outputs:["Next1","Next10","Hit"], expect:([a,b,c])=>[c,+(a&&!c),+(b&&c)] },
  "digital-r2-crc": { inputs:["R2","R1","R0","Bit"], outputs:["N2","N1","N0"], expect:([a,b,c,d])=>[b,c^(a^d),a^d] },
  "digital-address-decode": { inputs:["A₁","A₀"], outputs:["Y₀","Y₁","Y₂","Y₃"], expect: bits=>[0,1,2,3].map(index=>Number(index===bits[0]*2+bits[1])) },
  "digital-priority-encode": { inputs:["I₂","I₁","I₀"], outputs:["MSB","LSB","Valid"], expect: ([a,b,c])=>[a,Number(!a&&b),Number(a||b||c)] },
  "digital-gray-transition": { inputs:["B₃","B₂","B₁","B₀"], outputs:["G₃","G₂","G₁","G₀"], expect: ([a,b,c,d])=>[a,a^b,b^c,c^d] },
  "digital-prefix-compare": { inputs:["A₁","A₀","B₁","B₀"], outputs:["A > B","A = B"], expect: ([a,b,c,d])=>[Number(2*a+b>2*c+d),Number(2*a+b===2*c+d)] },
  "digital-borrow": { inputs:["A","B","Borrow in"], outputs:["Difference","Borrow out"], expect:([a,b,c])=>[(a-b-c)&1,Number(a<b+c)] },
  "digital-nand-basis": { inputs:["A","B"], outputs:["XOR"], expect:([a,b])=>[a^b] },
  "digital-carry-lookahead": { inputs:["A₁","A₀","B₁","B₀","C in"], outputs:["C₁","C₂"], expect:([a,b,c,d,e])=>[Number(b+d+e>=2),Number(2*a+b+2*c+d+e>=4)] },
  "digital-signed-overflow": { inputs:["A₁","A₀","B₁","B₀"], outputs:["S₁","S₀","Unsigned carry","Signed overflow"], expect:([a,b,c,d])=>{
    const raw = 2*a+b+2*c+d, signed = b+d-2*a-2*c;
    return [(raw>>1)&1,raw&1,raw>>2,Number(signed<-2||signed>1)];
  } },
  "digital-carry-save": { inputs:["A₁","A₀","B₁","B₀","C₁","C₀"], outputs:["S₁","S₀","Carry ×4","Carry ×2"], expect:([a,b,c,d,e,f])=>{
    const high = a+c+e, low = b+d+f;
    return [high&1,low&1,high>>1,low>>1];
  } },
  "digital-popcount": { inputs:["A","B","C","D"], outputs:["Count 4","Count 2","Count 1"], expect:([a,b,c,d])=>[(a+b+c+d)>>2,((a+b+c+d)>>1)&1,(a+b+c+d)&1] },
  "digital-saturating-add": { inputs:["A₁","A₀","B₁","B₀"], outputs:["Wrap high","Wrap low","Clamp high","Clamp low"], expect:([a,b,c,d])=>{
    const total = 2*a+b+2*c+d, clamp = Math.min(total,3);
    return [(total>>1)&1,total&1,clamp>>1,clamp&1];
  } },
  "digital-conditional-negation": { inputs:["X₁","X₀","Negate"], outputs:["Y₁","Y₀"], expect:([a,b,n])=>[(((n?-1:1)*(2*a+b))>>1)&1,b] },
  "digital-logic-select": { inputs:["A","B","Mode"], outputs:["Result"], expect:([a,b,m])=>[m?a^b:a&b] },
  "digital-complement-check": { inputs:["A","B","C","D"], outputs:["Equal","Complement"], expect:([a,b,c,d])=>[Number(a===c&&b===d),Number(a!==c&&b!==d)] },
};
const browser = await chromium.launch({channel:"chrome"});
const failures = [];
const selections = process.argv.slice(2).filter(arg => arg !== "--engine");
const engineOnly = process.argv.includes("--engine");
try {
  for (const [id,{inputs,outputs,expect}] of Object.entries(cases)) {
    if (selections.length && !selections.includes(id)) continue;
    const page = await browser.newPage({viewport:{width:1550,height:980}});
    page.setDefaultTimeout(12000);
    try {
      await page.context().addCookies([{name:"av-room-language",value:"en",url:base}]);
      const route = engineOnly ? "/professional/circuits/index.html?avlang=en&activity=" : "/experiments/room/circuits/";
      assert.equal((await page.goto(base+route+id,{waitUntil:"domcontentloaded",timeout:60000})).status(),200);
      let frame = page.mainFrame();
      if (!engineOnly) {
        await page.locator("[data-workbench-active] [data-workspace-switch]:enabled").waitFor();
        const host = await page.locator("[data-workbench-active] iframe").first().elementHandle();
        frame = await host.contentFrame();
      }
      await frame.waitForFunction(key=>document.body?.dataset.courseProject===key,id);
      const close = frame.getByText("Close",{exact:true}).last();
      if (await close.isVisible()) await close.click();
      const overlay = frame.locator("#driver-page-overlay");
      if (await overlay.isVisible() && await close.isVisible()) await close.click();
      await overlay.waitFor({state:"hidden"});
      const canvas = frame.locator("#simulationArea");
      let previous = inputs.map(()=>0);
      for (let index=0; index<2**inputs.length; index++) {
        const gray = index ^ (index >> 1);
        const current = previous.map((_,place)=>(gray>>(inputs.length-place-1))&1);
        const changed = current.findIndex((bit,place)=>bit!==previous[place]);
        if (changed !== -1) {
          const position = await frame.evaluate(key=>{
            const pin = globalScope.Input.find(item=>item.label===key);
            return {x:pin.x*globalScope.scale+globalScope.ox,y:pin.y*globalScope.scale+globalScope.oy};
          },inputs[changed]);
          await canvas.click({position, delay:100});
        }
        await frame.waitForFunction(({inputs,outputs,current,value})=>
          inputs.every((label,index)=>globalScope.Input.find(pin=>pin.label===label)?.state===current[index]) &&
          outputs.every((label,index)=>globalScope.Output.find(pin=>pin.label===label)?.state===value[index]),
        {inputs,outputs,current,value:expect(current)}).catch(async error=>{
          const live = await frame.evaluate(()=>[globalScope.Input,globalScope.Output].map(pins=>pins.map(pin=>[pin.label,pin.state])));
          throw Error(`${current.join("")} → expected ${expect(current).join("")}, got ${JSON.stringify(live)}; ${error.message}`);
        });
        previous = current;
      }
      console.log("PASS",id,2**inputs.length,"input states measured");
    } catch (error) { failures.push(id); console.error("FAIL",id,error.message); }
    finally { await page.close(); }
  }
  assert.deepEqual(failures,[]);
} finally { await browser.close(); }
