// Seeded by the Playground sampler. These are synthetic teaching targets.
globalThis.capstoneSurfaceTargets = {
  "cap-additive-periods": (x,y)=>Math.sin(x)*.45+Math.sin(y)*.4,
  "cap-diagonal-frequency": (x,y)=>Math.sin(.8*(x+y))*.8,
  "cap-log-response": (x,y)=>Math.log1p(Math.abs(x))-.8,
  "cap-inverse-square": (x,y)=>1.8/(1+x*x+y*y)-.35,
  "cap-ridge": (x,y)=>Math.exp(-2*(x-y)*(x-y))-.4,
  "cap-ramp-jump": (x,y)=>(.12*y)+(x>1?.56:-.48),
  "cap-period-alias": (x,y)=>Math.cos(2.8*x)*.72,
  "cap-target-skew": (x,y)=>Math.exp(x/2.4)/6-.45,
  "cap-scatter-skew": (x,y)=>Math.sin(x)+.15*y,
  "cap-plateau-imbalance": (x,y)=>Math.abs(y-2)<.24?.8:Math.sin(x)*.4,
  "cap-parity-order": (x,y)=>(x*x*x)/190+(y*y)/45-.18,
  "cap-reversal": (x,y)=>(x*x*x-10*x)/125 +.03*y,
  "cap-product-denominator": (x,y)=>x/(5+Math.abs(y)*2),
  "cap-quantile-regime": (x,y)=>x*.05+.6*Math.sign(y),
};
globalThis.capstoneSurfaceCoordinates = {
  "cap-period-alias": (x,y)=>[Math.round(x),y],
  "cap-scatter-skew": (x,y)=>[Math.sign(x)*x*x*x*x*x/915,y],
  "cap-quantile-regime": (x,y)=>[.38*x+2.8*Math.sign(y),y],
};
