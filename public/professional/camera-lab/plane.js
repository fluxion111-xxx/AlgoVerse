"use strict";
(() => {
  const byId = id => document.getElementById(id);
  const canvas = byId("canvas"), ctx = canvas.getContext("2d");
  const parameter = byId("parameter"), time = byId("time");
  const translation = byId("translation");
  const lesson = new URLSearchParams(location.search).get("lesson");
  const definitions = {
    affine: {name:["纵向缩放","Vertical scale"], task:["旋转矩形，观察角点。","Rotate the rectangle and inspect its corner."], min:25,max:150,start:70,draw:affine},
    curve: {name:["中点高度","Middle sample height"], task:["拖动中点，观察插值。","Drag the middle sample and inspect the interpolating curve."],min:-80,max:80,start:55,draw:curve},
    particles: {name:["垂直加速度","Vertical acceleration"], task:["改变重力，追踪粒子。","Vary gravity and follow one particle."],min:0,max:90,start:52,draw:particles}
  };
  const model = definitions[lesson];
  if (!model) return;
  let language = 0, running = false, raf, lastTick = 0, state;
  parameter.min=model.min; parameter.max=model.max; parameter.value=model.start;
  const point = (x,y,r=2) => {
    ctx.beginPath(); ctx.arc(x,y,r,0,2*Math.PI); ctx.fill();
  };
  function path(points, color) {
    ctx.beginPath(); ctx.strokeStyle=color;
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.stroke();
  }
  function affine(scale,t) {
    const xOffset = Number(translation.value);
    const matrix = new DOMMatrix().translate(xOffset,0).rotate(360*t).scale(1,scale/100);
    const corners = [[-42,-21],[42,-21],[42,21],[-42,21]].map(([x,y])=>matrix.transformPoint(new DOMPoint(x,y)));
    const vertices = corners.map(p=>[p.x,p.y]);
    ctx.setLineDash([2,2]);
    path([[-42,-21],[42,-21],[42,21],[-42,21],[-42,-21]],"#9b9589");
    ctx.setLineDash([]);
    path([...vertices,vertices[0]],"#315e56");
    vertices.forEach(([x,y],i)=>{
      ctx.fillStyle=i===0?"#a15535":"#315e56";
      point(x,y,i===0?2.8:1.7);
      caption("ABCD"[i],x+3,y+3);
    });
    return {degrees:360*t, translation:xOffset, corner:vertices[0].map(Math.round)};
  }
  function curve(height,t) {
    // Lagrange bases for the three fixed sample abscissas -1, 0, 1.
    const y=x=>(x*(x-1)/2)*(-22)+(1-x*x)*height+(x*(x+1)/2)*13;
    const points=Array.from({length:161},(_,i)=>{const x=i/80-1; return [80*x,y(x)];});
    path(points,"#282b29");
    for(const x of [-1,0,1]) point(80*x,y(x),3);
    const x=2*t-1; ctx.fillStyle="#84563b"; point(80*x,y(x),3.2);
    return {sample:[0,height],x:+x.toFixed(2),y:+y(x).toFixed(2)};
  }
  function particles(gravity,t) {
    const duration=t*2;
    const position=(index,seconds)=>[-80+(40+index*2)*seconds,-50+(69-index*3)*seconds-.5*gravity*seconds**2];
    path(Array.from({length:61},(_,i)=>position(0,i/30)),"#90938d");
    for(let i=0;i<12;i++) point(...position(i,duration),i?1.7:3);
    return {seconds:+duration.toFixed(2),gravity,lead:position(0,duration).map(value=>+value.toFixed(2))};
  }
  function caption(text,x,y) {
    ctx.save(); ctx.translate(x,y); ctx.scale(1,-1);
    ctx.font="4.7px system-ui"; ctx.fillText(text,0,0); ctx.restore();
  }
  function draw() {
    const ratio=Math.min(devicePixelRatio||1,2);
    const w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));
    if (canvas.width!==w || canvas.height!==h) { canvas.width=w;canvas.height=h; }
    const unit=Math.min(w/200,h/190);
    ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,w,h);
    ctx.setTransform(unit,0,0,-unit,w/2,h/2); ctx.lineWidth=.6;
    for(let i=-80;i<=80;i+=20) if(i!==0) {
      path([[i,-80],[i,80]],"#d0cbc0"); path([[-90,i],[90,i]],"#d0cbc0");
    }
    path([[-92,0],[92,0],[88,2]],"#88654f"); path([[92,0],[88,-2]],"#88654f");
    path([[0,-85],[0,86],[-2,82]],"#56796a"); path([[0,86],[2,82]],"#56796a");
    ctx.fillStyle="#5c6359"; caption("x",94,1); caption("y",2,87); caption("0",2,-6);
    ctx.fillStyle="#333732"; ctx.lineWidth=1;
    state={lesson,...model.draw(Number(parameter.value),Number(time.value)/100)};
    const result=lesson==="affine"?state.corner:lesson==="curve"?[state.x,state.y]:state.lead;
    byId("render-reading").textContent=(language?"Point (x, y)":"坐标 (x, y)")+"   "+result.join(", ");
  }
  window.avCameraState=()=>({projection:state,viewport:[canvas.width,canvas.height],draws:lesson==="particles"?12:1});
  function playback(on) {
    running=on; cancelAnimationFrame(raf); lastTick=0;
    byId("play").textContent=(on?["暂停","Pause"]:["播放","Play"])[language];
    if(on) {
      if(+time.value>=100) time.value=0;
      raf=requestAnimationFrame(function tick(now) {
        if(now-lastTick>=45){time.stepUp();draw();lastTick=now;}
        if(+time.value>=100) playback(false); else raf=requestAnimationFrame(tick);
      });
    }
  }
  byId("play").onclick=()=>playback(!running);
  for(const [id,delta] of [["back",-1],["forward",1]]) byId(id).onclick=()=>{playback(false);time.value=Number(time.value)+delta;draw();};
  byId("reset").onclick=()=>{playback(false);time.value=40;parameter.value=model.start;translation.value=0;draw();};
  time.oninput=()=>{playback(false);draw();}; parameter.oninput=draw;
  translation.oninput=draw;
  function dragSample(event) {
    const box=canvas.getBoundingClientRect(),unit=Math.min(box.width/200,box.height/190);
    const x=(event.clientX-box.left-box.width/2)/unit,y=(box.height/2-event.clientY+box.top)/unit;
    if(event.type==="pointerdown") {
      if(lesson!=="curve" || Math.hypot(x,y-Number(parameter.value))>10) return;
      canvas.setPointerCapture(event.pointerId);
    }
    if(!canvas.hasPointerCapture(event.pointerId)) return;
    parameter.value=Math.round(y);draw();
  }
  canvas.addEventListener("pointerdown",dragSample);canvas.addEventListener("pointermove",dragSample);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)playback(false);});
  window.avApplyLanguage=lang=>{
    language=Number(lang==="en");document.documentElement.lang=language?"en":"zh-CN";
    document.querySelector(".description").textContent=model.task[language];canvas.setAttribute("aria-label",model.task[language]);
    byId("parameter-name").textContent=model.name[language];byId("time-name").textContent=["进度","Progress"][language];
    byId("translation-control").hidden=lesson!=="affine";
    byId("translation-name").textContent=["水平平移","Horizontal translation"][language];
    byId("reset").textContent=["重置","Reset"][language];
    byId("back").ariaLabel=["上一步","Previous step"][language];byId("forward").ariaLabel=["下一步","Next step"][language];
    document.querySelector("summary").textContent=["查看计算代码","Calculation source"][language];
    document.querySelector("code").textContent=model.draw.toString();playback(false);draw();
  };
  window.avApplyLanguage(new URLSearchParams(location.search).get("avlang"));
  new ResizeObserver(draw).observe(canvas);
})();
