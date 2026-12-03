// Analytic regression targets for the native Playground sampler. Labels are continuous.
(()=>{
 const key=new URLSearchParams(location.search).get("surface");
 const targets={
  ...globalThis.capstoneSurfaceTargets,
  "product":(x,y)=>x*y/30,
  "bowl":(x,y)=>(x*x+0.4*y*y)/40-.45,
  "hinge":(x,y)=>Math.max(0,x-y*.3)/7-.35,
  "saturate":(x,y)=>Math.max(-.65,Math.min(.65,x*.42+y*.08)),
  "deadband":(x,y)=>Math.sign(x)*Math.max(Math.abs(x)-2,0)/4,
  "envelope":(x,y)=>Math.max(.13*x,.11*y-.1),
  "phasecut":(x,y)=>Math.atan2(y,x)/Math.PI,
  "periodic-decay":(x,y)=>Math.sin(x)*Math.exp(-.32*Math.abs(y)),
  "wavepacket":(x,y)=>Math.cos(2*x)*Math.exp(-.2*(x*x+y*y)),
  "quantize":(x,y)=>Math.round(x/1.8)/3,
  "radius":(x,y)=>Math.hypot(x,y)/4-1,
  "hetero":(x,y)=>x*.07+(Math.random()-.5)*(x<0?.10:1.0),
  "replicates":(x,y)=>y*.07,
  "hole":(x,y)=>Math.exp(-.2*(x*x+y*y))-.4,
  "collinear":(x,y)=>x*.13,
  "scale":(x,y)=>x*.035+y*1.1,
  "minimum":(x,y)=>Math.min((x+5.5)/10,(y+5.5)/7)-.5,
 };
 if(!Object.hasOwn(targets,key))return;
 const tile=document.querySelector('canvas[data-regdataset="reg-plane"]').parentElement.cloneNode(true);
 const canvas=tile.querySelector("canvas");canvas.setAttribute("data-regdataset","course-surface");canvas.title=key;
 document.querySelector('canvas[data-regdataset="reg-gauss"]').parentElement.after(tile);
 window.avCourseSurface=(count,noise)=>{
  const points=[];
  while(points.length<count){
   let x=Math.random()*11-5.5, y=Math.random()*11-5.5;
   const transform=globalThis.capstoneSurfaceCoordinates?.[key];
   if(transform)[x,y]=transform(x,y);
   if(key==="hole"&&x*x+y*y<5)continue;
   if(key==="collinear")y=x;
   if(key==="scale")y*=.08;
   const value=targets[key](x,y)+(Math.random()-.5)*noise;
   for(const offset of key==="replicates"?[-.3,-.3,.45]:[0]){
    if(points.length<count)points.push({x,y,label:value+offset});
   }
  }
  return points;
 };
})();
