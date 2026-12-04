import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import pads from "./bond-pads.json";

export type Exhibit = { group: T.Group; pose: (progress: number, seconds: number) => void };
export function combine(parts: T.BufferGeometry[], material: T.Material) {
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  return new T.Mesh(geometry, material);
}

export function buildSilicon([layout, relief, upper, macro]: T.Texture[]): Exhibit {
  for (const tex of [layout, relief, upper, macro]) tex.anisotropy = 6;
  layout.colorSpace = macro.colorSpace = upper.colorSpace = T.SRGBColorSpace;
  const group = new T.Group();
  const slab = new T.MeshStandardMaterial({ color: 0x272727, metalness: .74, roughness: .33 });
  const ceramic = new T.MeshStandardMaterial({ color: 0x151515, metalness: .13, roughness: .44 });
  const leadMetal = new T.MeshStandardMaterial({color: 0x9f9f9f, metalness: .92, roughness: .28});
  const wireMetal = new T.MeshStandardMaterial({color: 0xe8e8e8, metalness:.97, roughness:.21});
  const dieWidth = 5.188, dieDepth = 3.588;
  function plate(w: number, h: number, d: number, y: number, mat: T.Material, bevel: number) {
    const mesh = new T.Mesh(new RoundedBoxGeometry(w,h,d,2,bevel),mat);
    mesh.position.y = y;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  // Cutaway of the package. The die footprint retains the original 5188:3588 aspect ratio.
  plate(8.38,.24,6.22,-.29,ceramic,.086);
  plate(7.87,.08,5.71,-.145,slab,.034);
  plate(7.56,.11,5.43,-.073,ceramic,.048);
  plate(dieWidth,.16,dieDepth,.08,slab,.012);
  function face(w: number,d: number,y: number,material: T.Material) {
    const mesh = new T.Mesh(new T.PlaneGeometry(w,d),material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y; mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  face(dieWidth,dieDepth,.162,new T.MeshPhysicalMaterial({
    map:layout, bumpMap:relief,bumpScale:.0055,metalness:.68,roughness:.34,
    clearcoat:.19,clearcoatRoughness:.28,
  }));
  const mask = face(dieWidth,dieDepth,.167,new T.MeshStandardMaterial({
    map:upper,color:0x969696,metalness:.76,roughness:.33,alphaTest:.37,alphaToCoverage:true,side:T.DoubleSide,
  }));

  const leads: T.BufferGeometry[] = [], wires: T.BufferGeometry[] = [], bonds: T.BufferGeometry[] = [];
  for (const [u,v] of pads) {
    const ax=(u-.5)*dieWidth, az=(v-.5)*dieDepth;
    const side = Math.abs(u-.5)>Math.abs(v-.5);
    const nx=side?Math.sign(ax):0, nz=side?0:Math.sign(az);
    const a=new T.Vector3(ax,.183,az);
    const b=new T.Vector3(side?nx*3.63:ax*1.32,.015,side?az*1.31:nz*2.56);
    const curve = new T.CubicBezierCurve3(a, a.clone().add(new T.Vector3(nx*.12,.43,nz*.12)),
      b.clone().add(new T.Vector3(-nx*.33,.64,-nz*.33)), b);
    wires.push(new T.TubeGeometry(curve,20,.012,6,false));
    bonds.push(new T.SphereGeometry(.036,8,5).scale(1,.55,1).translate(a.x,a.y,a.z));
    // Each stamped finger leaves the carrier, bends down, then forms the solder foot.
    const finger=new T.Shape();
    finger.moveTo(-.09,-.005);finger.lineTo(.48,-.005);
    finger.bezierCurveTo(.63,-.005,.59,-.30,.75,-.31);finger.lineTo(.94,-.31);
    finger.lineTo(.94,-.35);finger.lineTo(.75,-.35);
    finger.bezierCurveTo(.55,-.35,.57,-.049,.47,-.049);finger.lineTo(-.09,-.049);finger.closePath();
    const lead=new T.ExtrudeGeometry(finger,{depth:.107,bevelEnabled:true,bevelThickness:.008,bevelSize:.008,bevelSegments:2,curveSegments:8});
    lead.translate(0,0,-.0535);lead.rotateY(side?(nx>0?0:Math.PI):(nz>0?-Math.PI/2:Math.PI/2));
    lead.translate(b.x,b.y,b.z);leads.push(lead);
  }
  const wireMesh=combine(wires,wireMetal);
  wireMesh.castShadow=true;
  group.add(wireMesh,combine(leads,leadMetal),combine(bonds,wireMetal));

  // The separate inspection plate magnifies the real housekeeping macro from the same GDS.
  const inspection=new T.Group();
  const backing=new T.Mesh(new RoundedBoxGeometry(2.72,.055,2.023,2,.012),
    new T.MeshPhysicalMaterial({color:0x888888,metalness:.72,roughness:.18,clearcoat:1,clearcoatRoughness:.14}));
  backing.castShadow=true;
  const artwork=new T.Mesh(new T.PlaneGeometry(2.70,2.005),new T.MeshPhysicalMaterial({
    map:macro,bumpMap:macro,bumpScale:.005,metalness:.59,roughness:.29,clearcoat:.43,clearcoatRoughness:.23,
  }));
  artwork.rotation.x=-Math.PI/2;artwork.position.y=.03;
  inspection.add(backing,artwork);group.add(inspection);
  return {group,pose(progress) {
    mask.position.y=.167+.61*progress;
    inspection.position.set(.51+.15*progress,.47+progress*1.27,-.06-progress*.2);
    inspection.rotation.z=-.042-progress*.095;
  }};
}

