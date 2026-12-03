// These labelled datasets plug into the native Playground dataset picker.
(() => {
  const name = new URLSearchParams(location.search).get("samples");
  const labels = {
    crescent: (x,y) => Math.hypot(x+1,y)<3 && Math.hypot(x-1,y)>2.6,
    annulus: (x,y) => x*x+y*y>4 && x*x+y*y<16,
    stripe: (x,y) => Math.sin(x)>0,
    saddle: (x,y) => x*y>3,
    box: (x,y) => Math.abs(x)<3 && Math.abs(y)<1.6,
    islands: (x,y) => Math.min(Math.hypot(x+3,y+1),Math.hypot(x-2,y-2))<1.9,
    wedge: (x,y) => y>x*.6-1 && y<2-x*.7,
    checker: (x,y) => (Math.floor((x+6)/3)+Math.floor((y+6)/3))%2===0,
    alias: (x,y) => y>x*.35,
    outlier: (x,y) => (x>0)!==(Math.hypot(x-3,y)<1.25),
    diamond: (x,y) => Math.abs(x)+Math.abs(y)<3.7,
    wave: (x,y) => y>2.5*Math.sin(x),
    ellipse: (x,y) => x*x/16+y*y/2.25<1,
    cross: (x,y) => Math.abs(x)<1 || Math.abs(y)<1,
    ambiguous: (x,y) => x+y>0,
  };
  if (!name || !Object.hasOwn(labels,name)) return;
  const node = document.querySelector('canvas[data-dataset="circle"]').parentElement.cloneNode(true);
  const canvas = node.querySelector("canvas");
  canvas.dataset.dataset = "course";
  canvas.title = name;
  node.title = name;
  document.querySelector('canvas[data-dataset="spiral"]').parentElement.after(node);
  window.avCourseSamples = function(count,noise) {
    const points=[];
    while(points.length<count) {
      const x=Math.random()*11-5.5, y=Math.random()*11-5.5;
      const sign=labels[name](x+(Math.random()-.5)*noise*5,y+(Math.random()-.5)*noise*5)?1:-1;
      points.push({x,y,label:sign});
      if(name==="ambiguous" && points.length+2<=count) points.push({x,y,label:sign},{x,y,label:-sign});
    }
    return points;
  };
})();
