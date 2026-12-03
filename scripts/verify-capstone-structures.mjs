import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {capstoneStructures} from "../src/lib/experiments/capstoneStructures.ts";
await checkRooms(capstoneStructures,async(f,c)=>{
  const choice=f.locator("[data-course-graph]");
  await choice.waitFor();
  const seen=[];
  for(let i=0;i<2;i++){
    await choice.selectOption(String(i));
    const result=await f.evaluate(id=>{
      const g=currentAlgorithm,{algorithm,graphs}=finalGraphLessons[id];
      if(g.startField)g.startField.value="0";
      g.startButton.click();
      const steps=g.commands.filter(c=>c[0].toLowerCase()==="step").length;
      const output={
        "Graph.DFS":()=>g.commands.filter(c=>c[0].toLowerCase()==="settext"&&g.visitedID.includes(c[1])&&c[2]==="T").map(c=>g.visitedID.indexOf(c[1])),
        "Graph.ToposortDFS":()=>g.topoOrderArrayL.map(id=>g.commands.find(c=>c[0].toLowerCase()==="createlabel"&&c[1]===id&&typeof c[2]==="number")[2]),
        "Graph.ToposortIndegree":()=>g.indegree,
        "Graph.Kruskal":()=>{
          const pairs=new Map();
          for(const [op,a,b,color] of g.commands)if(op.toLowerCase()==="setedgecolor"&&color==="#FF0000"){
            const u=g.circleID.indexOf(a),v=g.circleID.indexOf(b);
            if(u>=0&&v>=0)pairs.set([Math.min(u,v),Math.max(u,v)].join("/"),g.adjMatrix[u][v]);
          }
          return {roots:g.setData.filter(p=>p<0).length,cost:[...pairs.values()].reduce((n,w)=>n+w,0)};
        },
      }[algorithm]();
      g.animationManager.skipForward();
      g.animationManager.objectManager.draw();
      return {steps,output,edges:graphs[Number(document.querySelector("[data-course-graph]").value)],vertices:g.size};
    },c.id);
    assert.ok(result.steps>=3);
    const {output,edges,vertices}=result;
    assert.ok(output?.length||output?.roots);
    if(c.id.includes("cycle")){
      if(c.id==="struct-cap-dfs-cyclic")assert.ok(output.includes(7));
      else {
        const indeg=Array(vertices).fill(0);
        for(const [,v] of edges)indeg[v]++;
        const ready=indeg.flatMap((n,i)=>n?[]:[i]);
        for(const u of ready)for(const [a,b] of edges)if(a===u&&!--indeg[b])ready.push(b);
        assert.deepEqual(output,indeg);
      }
    }
    if(c.id.includes("mst"))assert.deepEqual(output,c.id.endsWith("forest")?[{roots:1,cost:17},{roots:2,cost:12}][i]:[{roots:1,cost:18},{roots:1,cost:16}][i]);
    if(c.id.endsWith("fork-order")||c.id.endsWith("redundant-edge"))for(const [a,b] of edges)
      assert.ok(output.indexOf(a)<output.indexOf(b));
    seen.push(result);
  }
  assert.ok(seen[0].steps!==seen[1].steps||JSON.stringify(seen[0].output)!==JSON.stringify(seen[1].output));
  return seen.map(r=>[r.steps,r.output]);
});
