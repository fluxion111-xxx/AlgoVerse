import assert from "node:assert/strict";

// Click the same native canvas pins as a student. Only the assertions read
// the simulator state; advancing a clock through the engine API is unnecessary.
export async function checkSequentialCircuit(frame, id) {
  const dff = id === "digital-dff-sampling";
  await frame.waitForFunction(expected => document.body?.dataset.courseProject === expected, id, {timeout:20000});
  const welcome = frame.getByText("Close", {exact:true}).last();
  if (await welcome.isVisible()) await welcome.click();
  async function pin(name, next) {
    const point = await frame.evaluate(label => {
      const input = globalScope.Input.find(node => node.label === label);
      return {x:input.x * globalScope.scale + globalScope.ox, y:input.y * globalScope.scale + globalScope.oy, state:input.state};
    }, name);
    if (point.state !== next)
      await frame.locator("#simulationArea").click({position:{x:point.x,y:point.y},delay:90});
    await frame.waitForFunction(([label,value]) => globalScope.Input.find(item=>item.label===label).state===value,[name,next],{timeout:8000});
  }
  const observed = () => frame.evaluate(() => globalScope.Output[0].state);
  const expectOutput = value => frame.waitForFunction(expected => globalScope.Output[0].state===expected, value, {timeout:8000});
  assert.equal(await observed(),0);
  await pin("AUTO",0);
  await pin("CLK",0);
  if (dff) {
    await pin("D",1); await expectOutput(0);
    await pin("CLK",1); await expectOutput(1);
    await pin("D",0); await expectOutput(1);
    await pin("CLK",0); await expectOutput(1);
    await pin("CLK",1); await expectOutput(0);
    await pin("CLK",0); await pin("D",1); await pin("AUTO",1);
    await expectOutput(1);
    await pin("D",0); await expectOutput(0);
  } else {
    for (const value of [1,2,3,0,1]) {
      await pin("CLK",1); await expectOutput(value); await pin("CLK",0); await expectOutput(value);
    }
    await pin("RESET",1); await expectOutput(0);
    await pin("RESET",0); await pin("AUTO",1);
    const start = await observed();
    await frame.waitForFunction(value => globalScope.Output[0].state!==value, start, {timeout:8000});
    const second = await observed();
    await frame.waitForFunction(value => globalScope.Output[0].state!==value, second, {timeout:8000});
  }
  await pin("AUTO",0);
}
