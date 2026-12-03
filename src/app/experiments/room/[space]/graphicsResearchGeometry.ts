import * as T from "three";
import { MarchingCubes } from "three/addons/objects/MarchingCubes.js";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";
import type { GraphicsBuilder } from "./graphicsScenes";

function lamp(scene:T.Scene, background:number) {
  scene.background = new T.Color(background);
  const key = new T.DirectionalLight(0xffdbb3,3.4);
  key.position.set(-5,7,5);
  scene.add(key,new T.HemisphereLight(0xd8e9e1,0x5c524b,1.6));
}

export const decal:GraphicsBuilder = ({scene,release}) => {
  lamp(scene,0x353632);
  const casing = new T.Mesh(new T.SphereGeometry(1.6,40,32),new T.MeshStandardMaterial({color:0x528274,roughness:.42,metalness:.27}));
  casing.position.y = 1.75;
  casing.updateMatrixWorld();
  const base = new T.Mesh(new T.CylinderGeometry(1.82,2.02,.34,48),new T.MeshStandardMaterial({color:0x454e4b,roughness:.62}));
  base.position.y = .12;
  scene.add(casing,base);
  const data = new Uint8Array(32*32*4);
  for (let y=0;y<32;y++) for (let x=0;x<32;x++) {
    const outline = x<2 || x>29 || y<2 || y>29;
    const marks = Math.abs(x-16)<2 || Math.abs(y-16)<2;
    const ink = outline || marks ? [50,48,40] : [243,178,86];
    data.set([...ink,255],4*(y*32+x));
  }
  const texture = new T.DataTexture(data,32,32);
  texture.colorSpace = T.SRGBColorSpace;
  texture.magFilter = T.NearestFilter;
  texture.needsUpdate = true;
  release.push(()=>texture.dispose());
  const paint = new T.MeshStandardMaterial({map:texture,roughness:.48,polygonOffset:true,polygonOffsetFactor:-4});
  const layer = new T.Mesh(new T.BufferGeometry(),paint);
  const box = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1,1,1)),new T.LineBasicMaterial({color:0xf0dd9e}));
  scene.add(layer,box);
  let signature = "";
  return {update(settings) {
    const {first,second,toggle} = settings;
    const current = first+"|"+second;
    if (signature !== current) {
      signature = current;
      const angle = T.MathUtils.degToRad(first);
      const position = new T.Vector3(1.6*Math.sin(angle),1.75,1.6*Math.cos(angle));
      const rotation = new T.Euler(0,angle,0);
      const size = new T.Vector3(second,second*.77,.72);
      layer.geometry.dispose();
      layer.geometry = new DecalGeometry(casing,position,rotation,size);
      box.position.copy(position);
      box.rotation.copy(rotation);
      box.scale.copy(size);
    }
    paint.wireframe = box.visible = toggle;
    return {azimuth:first, projectorWidth:second, triangles:layer.geometry.getAttribute("position").count/3};
  }};
};

export const lod:GraphicsBuilder = ({scene,renderer}) => {
  lamp(scene,0x2b3530);
  const ground = new T.Mesh(new T.PlaneGeometry(28,66),new T.MeshStandardMaterial({color:0x5f6853}));
  ground.rotation.x = -Math.PI/2; ground.position.z = -16; scene.add(ground);
  const trail = new T.Mesh(new T.PlaneGeometry(2.2,64),new T.MeshStandardMaterial({color:0x9f8968}));
  trail.rotation.x = -Math.PI/2; trail.position.set(0,.017,-16); scene.add(trail);
  const geometry = [[36,12],[12,4],[6,1]].map(([around,vertical])=>new T.ConeGeometry(1.35,3.4,around,vertical));
  const colors = [0x759e70,0x618f86,0xb39563].map(color=>new T.MeshStandardMaterial({color,flatShading:true}));
  const trees: T.LOD[] = [];
  for (let row=0;row<7;row++) for (const side of [-1,1]) {
    const tree = new T.LOD();
    for (let level=0;level<geometry.length;level++) {
      const crown = new T.Mesh(geometry[level],colors[level]); crown.position.y = 1.75;
      tree.addLevel(crown,[0,14,27][level]);
    }
    tree.position.set(side*(2.6+row%3*.5),0,-row*3.8);
    tree.scale.setScalar(.8+(row%4)*.1);
    trees.push(tree); scene.add(tree);
  }
  let distance = 14;
  return {
    update(v) {
      distance = v.first;
      for (const tree of trees) {
        tree.levels[1].distance = v.toggle ? Infinity : 14*v.second;
        tree.levels[2].distance = v.toggle ? Infinity : 27*v.second;
      }
      return { dolly:distance, lodScale:v.second };
    },
    render(camera) {
      const view = camera.clone();
      const forward = camera.getWorldDirection(new T.Vector3());
      const target = camera.position.clone().addScaledVector(forward,camera.position.distanceTo(new T.Vector3(0,1.25,0)));
      view.position.copy(target).addScaledVector(forward,-distance);
      renderer.render(scene,view);
      const counts = [0,0,0];
      for (const tree of trees) counts[tree.getCurrentLevel()]++;
      return { lodLevels:counts.join(" / "), triangles:renderer.info.render.triangles };
    },
  };
};

export const iso:GraphicsBuilder = ({scene}) => {
  lamp(scene,0x242e33);
  const surface = new T.MeshStandardMaterial({color:0x67b8a7,roughness:.29,metalness:.27});
  const field = new MarchingCubes(28,surface,false,false,35000);
  field.scale.setScalar(3.7); field.position.y = 1.42;
  const outline = new T.Box3Helper(new T.Box3(new T.Vector3(-3.7,-2.28,-3.7),new T.Vector3(3.7,5.12,3.7)),0x596c65);
  scene.add(field,outline);
  let threshold = -1, size = 28;
  return { update(v) {
    surface.wireframe = v.toggle;
    if (size !== v.second || threshold !== v.first) {
      if (size !== v.second) { field.geometry.dispose(); field.init(v.second); size = v.second; }
      threshold = field.isolation = v.first;
      field.reset();
      for (const [x,y,z,power] of [[.32,.43,.52,.57],[.55,.51,.48,.62],[.68,.63,.44,.43],[.57,.38,.62,.27]]) field.addBall(x,y,z,power,11);
      field.update();
    }
    return { isovalue:threshold, gridCells:(size-1)**3, triangles:Math.floor(field.count/3) };
  } };
};

// Based on the volume proxy and 3D texture in three.js r187 webgl_volume_cloud (MIT).
export const cloud:GraphicsBuilder = ({scene,renderer,release}) => {
  renderer.setPixelRatio(1);
  lamp(scene,0x49646e);
  const size = 56;
  const data = new Uint8Array(size**3);
  const noise = new ImprovedNoise();
  for (let z=0;z<size;z++) for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const point = new T.Vector3(x/size-.5,y/size-.5,z/size-.5);
    const east = Math.hypot(2.7*(point.x-.13),3.4*(point.y+.054),2.65*point.z);
    const west = Math.hypot(3.1*(point.x+.15),2.6*(point.y-.041),2.55*(point.z-.06));
    const shape = Math.max(0,1-Math.min(east,west));
    const detail = noise.noise(12*point.x+7,10*point.y,12*point.z) + .43*noise.noise(24*point.x,20*point.y,24*point.z+3);
    data[(z*size+y)*size+x] = 255*T.MathUtils.clamp(1.56*shape+.38*detail-.13,0,1);
  }
  const texture = new T.Data3DTexture(data,size,size,size);
  texture.format = T.RedFormat; texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.unpackAlignment = 1; texture.needsUpdate = true;
  release.push(() => texture.dispose());
  const uniforms = { volume:{value:texture}, eye:{value:new T.Vector3()}, density:{value:1}, steps:{value:36}, evaluateLight:{value:true} };
  const volume = new T.Mesh(new T.BoxGeometry(1,1,1),new T.RawShaderMaterial({
    glslVersion:T.GLSL3, side:T.BackSide, transparent:true, depthWrite:false, uniforms,
    vertexShader:`precision highp float;
      in vec3 position; uniform mat4 modelViewMatrix, projectionMatrix; out vec3 localPoint;
      void main(){ localPoint=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`precision highp float; precision highp sampler3D;
      uniform sampler3D volume; uniform vec3 eye; uniform float density; uniform int steps; uniform bool evaluateLight;
      in vec3 localPoint; out vec4 fragment;
      float field(vec3 p) {
        if (max(max(abs(p.x),abs(p.y)),abs(p.z)) > .5) return 0.;
        return texture(volume,p+.5).r;
      }
      void main() {
        vec3 ray=normalize(localPoint-eye);
        vec3 direction=sign(ray)*max(abs(ray),vec3(.00001));
        vec3 a=(-.5-eye)/direction, b=(.5-eye)/direction;
        vec3 farHit=max(a,b), nearHit=min(a,b);
        float lo=max(0.,max(nearHit.x,max(nearHit.y,nearHit.z))), hi=min(farHit.x,min(farHit.y,farHit.z));
        if(hi<=lo) discard;
        float stride=(hi-lo)/float(steps), remaining=1.;
        vec3 sum=vec3(0.), sun=normalize(vec3(-.48,.78,.39));
        for (int i=0;i<72;i++) {
          if(i>=steps||remaining<.012) break;
          vec3 p=eye+ray*(lo+(float(i)+.5)*stride);
          float opacity=1.-exp(-field(p)*density*stride*5.5);
          float shadow=evaluateLight ? exp(-density*(field(p+sun*.06)+field(p+sun*.14)+field(p+sun*.26))*.73) : 1.;
          vec3 radiance=mix(vec3(.14,.24,.29),vec3(1.,.87,.66), shadow);
          sum+=radiance*opacity*remaining;
          remaining*=1.-opacity;
        }
        float alpha=1.-remaining;
        fragment=vec4(pow(max(sum/max(alpha,.00001),vec3(0.)),vec3(.4545)),alpha);
      }`,
  }));
  volume.position.y = 2.4; volume.scale.set(10,5.1,6.1); scene.add(volume);
  const ground = new T.Mesh(new T.PlaneGeometry(32,25),new T.MeshStandardMaterial({color:0x61746e}));
  ground.position.y = -.7; ground.rotation.x = -Math.PI/2; scene.add(ground);
  return {
    update(v) { uniforms.density.value = v.first; uniforms.steps.value = v.second; uniforms.evaluateLight.value = !v.toggle;
      return { cloudDensity:v.first, marchSteps:v.second, voxels:data.length }; },
    render(camera) { volume.worldToLocal(uniforms.eye.value.copy(camera.position)); renderer.render(scene,camera); },
  };
};
