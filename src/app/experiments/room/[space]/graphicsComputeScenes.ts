import * as T from "three";
import { GPUComputationRenderer } from "three/addons/misc/GPUComputationRenderer.js";
import type { GraphicsBuilder } from "./graphicsScenes";

const fixedSteps = 24;
function clockedSimulation(reset:() => void, step:() => void) {
  let current = 0, target = 0;
  return {
    advance(time:number, restart:boolean) {
      target = Math.round(time*fixedSteps);
      if (restart || target < current) { current = 0; reset(); }
      const end = Math.min(target,current+3);
      while (current < end) { step(); current++; }
      return current;
    },
    pending:() => current < target,
  };
}

export const compute:GraphicsBuilder = ({scene,renderer,release}) => {
  if (!renderer.extensions.has("EXT_color_buffer_float")) throw Error("Float color buffers unavailable");
  scene.background = new T.Color(0x1e3233);
  scene.add(new T.GridHelper(15,15,0x709a90,0x476361));
  const material = new T.ShaderMaterial({
    transparent:true, blending:T.AdditiveBlending, depthWrite:false,
    uniforms:{state:{value:null}, pointSize:{value:3.3}},
    vertexShader:`uniform sampler2D state; uniform float pointSize;
      varying vec3 tint;
      void main(){ vec4 p=texture2D(state,uv); vec4 eye=modelViewMatrix*vec4(p.xyz,1.);
        tint=mix(vec3(.31,.85,.73),vec3(1.,.53,.28),uv.y);
        gl_PointSize=pointSize*clamp(12./-eye.z,.65,2.2); gl_Position=projectionMatrix*eye; }`,
    fragmentShader:`varying vec3 tint;
      void main(){ float r=length(2.*gl_PointCoord-1.); if(r>1.) discard;
        gl_FragColor=vec4(tint,(1.-r)*.8); }`,
  });
  const object = new T.Points(new T.BufferGeometry(),material);
  object.frustumCulled = false; scene.add(object);
  function setup(size:number) {
    const engine = new GPUComputationRenderer(size,size,renderer);
    engine.setDataType(T.HalfFloatType);
    const initial = engine.createTexture(), speed = engine.createTexture();
    const locations = initial.image.data as Float32Array;
    const uv = new Float32Array(size**2*2);
    for (let i=0;i<size**2;i++) {
      const a = i*2.399963, radius = 1.4 + 3.1*((i*109)%(size**2))/(size**2);
      const y = .18 + 3.4*((i*173)%(size**2))/(size**2);
      locations.set([Math.cos(a)*radius,y,Math.sin(a)*radius,1],i*4);
      uv.set([(i%size+.5)/size,(Math.floor(i/size)+.5)/size],i*2);
    }
    const position = engine.addVariable("positions",`void main(){ vec2 uv=gl_FragCoord.xy/resolution;
      vec3 p=texture2D(positions,uv).xyz+texture2D(velocities,uv).xyz/24.; gl_FragColor=vec4(p,1.); }`,initial);
    const velocity = engine.addVariable("velocities",`uniform float vortex,damping;
      void main(){ vec2 uv=gl_FragCoord.xy/resolution; vec3 p=texture2D(positions,uv).xyz;
        vec3 v=texture2D(velocities,uv).xyz;
        vec3 d=p-vec3(0.,1.9,0.); vec3 tangent=vec3(-d.z,0.,d.x);
        vec3 force=tangent*vortex/max(.65,length(d.xz))-.68*d;
        force.y+=sin(d.x*.8)*.38+cos(d.z*.87)*.4;
        gl_FragColor=vec4(v*damping+force/24.,1.); }`,speed);
    velocity.material.uniforms.vortex = {value:1.2}; velocity.material.uniforms.damping = {value:.975};
    engine.setVariableDependencies(position,[position,velocity]); engine.setVariableDependencies(velocity,[position,velocity]);
    const failure = engine.init();
    if (failure) { engine.dispose(); throw new Error(failure); }
    object.geometry.dispose();
    object.geometry = new T.BufferGeometry();
    object.geometry.setAttribute("position",new T.BufferAttribute(new Float32Array(size**2*3),3));
    object.geometry.setAttribute("uv",new T.BufferAttribute(uv,2));
    const reset = () => {
      for (const target of [engine.getCurrentRenderTarget(position),engine.getAlternateRenderTarget(position)]) engine.renderTexture(initial,target);
      for (const target of [engine.getCurrentRenderTarget(velocity),engine.getAlternateRenderTarget(velocity)]) engine.renderTexture(speed,target);
    };
    return { engine, position, velocity, clock:clockedSimulation(reset, () => engine.compute()) };
  }
  let size = 64, simulation = setup(size), revision = 0, swirl = 1.2, damped = true;
  release.push(() => simulation.engine.dispose());
  return {
    update(v,t) {
      if (v.second !== size) { simulation.engine.dispose(); size = v.second; simulation = setup(size); }
      const {velocity,engine,clock,position} = simulation;
      velocity.material.uniforms.vortex.value = v.first;
      velocity.material.uniforms.damping.value = v.toggle ? 1 : .975;
      const tick = clock.advance(t,revision !== v.revision || swirl !== v.first || damped === v.toggle);
      revision = v.revision;
      swirl = v.first;
      damped = !v.toggle;
      material.uniforms.state.value = engine.getCurrentRenderTarget(position).texture;
      return { gpuParticles:size**2, gpuSteps:tick, swirl:v.first };
    },
    needsFrame:() => simulation.clock.pending(),
  };
};

// The advection, pressure Jacobi and gradient passes follow Pavel Dobryakov's
// WebGL-Fluid-Simulation (MIT). The shaders here use the same finite differences
// with local seeded inlets, a smaller grid, and a separate diagnostic output.
export const fluid:GraphicsBuilder = ({scene,renderer,release}) => {
  if (!renderer.extensions.has("EXT_color_buffer_float")) throw Error("Float color buffers unavailable");
  renderer.setPixelRatio(1);
  const displayCamera = new T.OrthographicCamera(-1,1,1,-1,.1,4);
  displayCamera.position.z = 1;
  const shader = new T.ShaderMaterial({
    uniforms:{dye:{value:null},divergence:{value:null},showDivergence:{value:false}},
    vertexShader:`varying vec2 sampleUV; void main(){ sampleUV=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`uniform sampler2D dye,divergence; uniform bool showDivergence; varying vec2 sampleUV;
      void main(){ vec3 ink=texture2D(dye,sampleUV).rgb; float v=texture2D(divergence,sampleUV).r;
        vec3 paper=mix(vec3(.035,.078,.086),vec3(.09,.16,.16),1.-abs(sampleUV.y-.5));
        vec3 pixels=showDivergence ? paper+min(1.,abs(v)*8.)*(v<0.?vec3(.2,.78,.66):vec3(.94,.44,.16)) : paper+1.-exp(-ink*1.6);
        gl_FragColor=vec4(pixels,1.); }`,
  });
  const display = new T.Mesh(new T.PlaneGeometry(2,2),shader);
  display.frustumCulled = false; scene.add(display);
  let iterations = 12;
  function grid(size:number) {
    const core = new GPUComputationRenderer(size,size,renderer);
    core.setDataType(T.HalfFloatType);
    const pair = (filter:T.MinificationTextureFilter) => ({ a:core.createRenderTarget(size,size,T.ClampToEdgeWrapping,T.ClampToEdgeWrapping,filter,T.LinearFilter), b:core.createRenderTarget(size,size,T.ClampToEdgeWrapping,T.ClampToEdgeWrapping,filter,T.LinearFilter) });
    const speed = pair(T.LinearFilter), dye = pair(T.LinearFilter), pressure = pair(T.NearestFilter);
    const divergence = core.createRenderTarget(size,size,T.ClampToEdgeWrapping,T.ClampToEdgeWrapping,T.NearestFilter,T.NearestFilter);
    const zero = core.createTexture();
    const pass = (code:string) => core.createShaderMaterial(`uniform sampler2D a,b; uniform float phase,time;
      vec2 uv(){ return gl_FragCoord.xy/resolution; }
      vec4 read(sampler2D field,vec2 offset){ return texture2D(field,uv()+offset/resolution); }
      ${code}`,{a:{value:null},b:{value:null},phase:{value:0},time:{value:0}});
    const advect = pass(`void main(){ vec2 p=uv(), v=texture2D(a,p).xy;
      vec4 next=texture2D(b,p-v*.026)*mix(.994,.974,phase);
      vec2 f1=p-vec2(.22,.43+.06*sin(time)), f2=p-vec2(.78,.55+.07*cos(time*1.24));
      vec2 g=exp(-vec2(dot(f1,f1),dot(f2,f2))*210.);
      if (phase<.5) next.xy+=g.x*vec2(.068,.027)+g.y*vec2(-.072,-.028)+.013*vec2(-p.y+.5,p.x-.5);
      else next.rgb+=g.x*vec3(.15,.05,.012)+g.y*vec3(.016,.11,.085);
      gl_FragColor=next; }`);
    const divergencePass = pass(`void main(){ vec2 p=uv(),c=read(a,vec2(0)).xy;
      float l=read(a,vec2(-1,0)).x,r=read(a,vec2(1,0)).x,d=read(a,vec2(0,-1)).y,u=read(a,vec2(0,1)).y;
      if(p.x<1./resolution.x) l=-c.x; if(p.x>1.-1./resolution.x) r=-c.x;
      if(p.y<1./resolution.y) d=-c.y; if(p.y>1.-1./resolution.y) u=-c.y;
      gl_FragColor=vec4(.5*(r-l+u-d),0.,0.,1.); }`);
    const jacobi = pass(`void main(){ float sum=read(a,vec2(-1,0)).r+read(a,vec2(1,0)).r+read(a,vec2(0,-1)).r+read(a,vec2(0,1)).r;
      gl_FragColor=vec4(.25*(sum-read(b,vec2(0)).r),0.,0.,1.); }`);
    const project = pass(`void main(){ vec2 g=vec2(read(a,vec2(1,0)).r-read(a,vec2(-1,0)).r,read(a,vec2(0,1)).r-read(a,vec2(0,-1)).r);
      gl_FragColor=vec4(read(b,vec2(0)).xy-.5*g,0.,1.); }`);
    function run(material:T.ShaderMaterial,target:T.WebGLRenderTarget,a:T.Texture,b:T.Texture=a) {
      material.uniforms.a.value = a; material.uniforms.b.value = b; core.doRenderTarget(material,target);
    }
    function swap(target:typeof speed) { [target.a,target.b] = [target.b,target.a]; }
    const buffers = [speed.a,speed.b,dye.a,dye.b,pressure.a,pressure.b,divergence];
    let tick = 0;
    function clear() { tick=0; for (const buffer of buffers) core.renderTexture(zero,buffer); }
    clear();
    const clock = clockedSimulation(clear,() => {
      advect.uniforms.time.value = tick++/fixedSteps;
      advect.uniforms.phase.value = 0; run(advect,speed.b,speed.a.texture); swap(speed);
      if (iterations) {
        run(divergencePass,divergence,speed.a.texture);
        for (let i=0;i<iterations;i++) { run(jacobi,pressure.b,pressure.a.texture,divergence.texture); swap(pressure); }
        run(project,speed.b,pressure.a.texture,speed.a.texture); swap(speed);
      }
      advect.uniforms.phase.value = 1; run(advect,dye.b,speed.a.texture,dye.a.texture); swap(dye);
    });
    return { clock, view(show:boolean) {
      if (show) run(divergencePass,divergence,speed.a.texture);
      shader.uniforms.dye.value = dye.a.texture; shader.uniforms.divergence.value = divergence.texture;
    }, dispose() {
      core.dispose(); zero.dispose(); buffers.forEach(buffer=>buffer.dispose());
      [advect,divergencePass,jacobi,project].forEach(material=>material.dispose());
    } };
  }
  let size = 64, solver = grid(size), revision = 0;
  release.push(() => solver.dispose());
  return {
    update(v,t) {
      if (size !== v.second) { solver.dispose(); size=v.second; solver=grid(size); }
      const changed = iterations !== v.first;
      iterations = v.first;
      const tick = solver.clock.advance(t, changed || revision !== v.revision);
      revision = v.revision;
      shader.uniforms.showDivergence.value = v.toggle;
      solver.view(v.toggle);
      return { pressureIterations:iterations, gridCells:size**2, gpuSteps:tick, viewChannel:v.toggle ? "Divergence" : "Dye" };
    },
    render() { renderer.render(scene,displayCamera); },
    needsFrame:() => solver.clock.pending(),
  };
};
