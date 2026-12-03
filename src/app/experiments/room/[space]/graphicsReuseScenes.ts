import * as T from "three";
import { MeshBVH } from "three-mesh-bvh";
import type { GraphicsBuilder } from "./graphicsScenes";

const ink = 0x366a57;
const amber = 0xe3a353;
const stone = 0x667d71;
const light = 0xffeabc;
const count = (shape: T.BufferGeometry) => (shape.index?.count ?? shape.getAttribute("position").count) / 3;
const round = (value: number) => Math.round(value * 100) / 100;

function stage(scene: T.Scene, background: number) {
  scene.background = new T.Color(background);
  scene.add(new T.HemisphereLight(0xf7eedb, 0x4e665d, 2.4));
  const key = new T.DirectionalLight(light, 2.2);
  key.position.set(4, 6, 7);
  scene.add(key);
}

function mesh(scene: T.Object3D, geometry: T.BufferGeometry, material: T.Material) {
  const object = new T.Mesh(geometry, material);
  scene.add(object);
  return object;
}

function solid(color: number) {
  return new T.MeshStandardMaterial({ color, roughness: .48 });
}

export const clipping: GraphicsBuilder = ({ scene, renderer, release }) => {
  stage(scene, 0xe0e7dc);
  const geometry = new T.TorusKnotGeometry(1.35, .44, 150, 24);
  const plane = new T.Plane(new T.Vector3(1, 0, 0));
  const material = new T.MeshStandardMaterial({ color: ink, roughness: .4, side: T.DoubleSide, clippingPlanes: [plane] });
  const sample = mesh(scene, geometry, material);
  sample.position.y = 1.5;
  const guide = new T.PlaneHelper(plane, 5, amber);
  scene.add(guide);
  const previous = renderer.localClippingEnabled;
  release.push(() => { renderer.localClippingEnabled = previous; });
  return { update({ first, second, toggle }) {
    const angle = T.MathUtils.degToRad(second);
    plane.normal.set(Math.cos(angle), 0, Math.sin(angle));
    plane.constant = first;
    renderer.localClippingEnabled = !toggle;
    guide.visible = !toggle;
    return { triangles: count(geometry), planeOffset: first, planeAngle: second };
  } };
};

export const morph: GraphicsBuilder = ({ scene }) => {
  stage(scene, 0xdde2ca);
  const shape = new T.IcosahedronGeometry(1.72, 6);
  const points = shape.getAttribute("position");
  shape.morphTargetsRelative = true;
  shape.morphAttributes.position = [
    new T.Float32BufferAttribute(Array.from({ length: points.count }, (_, i) => [0, -.68 * points.getY(i), 0]).flat(), 3),
    new T.Float32BufferAttribute(Array.from({ length: points.count }, (_, i) => {
      const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
      const angle = y * 1.25;
      return [1.45 * (x * Math.cos(angle) - z * Math.sin(angle)) - x, 0, .65 * (x * Math.sin(angle) + z * Math.cos(angle)) - z];
    }).flat(), 3),
  ];
  const object = mesh(scene, shape, new T.MeshStandardMaterial({ color: 0x984a38, wireframe: true }));
  const marker = mesh(scene, new T.SphereGeometry(.09, 12, 8), solid(amber));
  const sample = Array.from({ length: points.count }, (_, i) => i).find(i => points.getY(i) > .6 && points.getZ(i) > .7) ?? 0;
  object.position.y = 1.6;
  return { update({ first, second }) {
    object.morphTargetInfluences![0] = first;
    object.morphTargetInfluences![1] = second;
    object.getVertexPosition(sample, marker.position).add(object.position);
    return { vertices: points.count, markX: round(marker.position.x), markY: round(marker.position.y) };
  } };
};

export const quaternion: GraphicsBuilder = ({ scene }) => {
  stage(scene, 0xd5dfd9);
  const arm = new T.BoxGeometry(2.3, .19, .25);
  arm.translate(1.15, 0, 0);
  const paths = [new T.Vector3(-1.7, 1.45, 0), new T.Vector3(1.7, 1.45, 0)].map((base, index) => {
    const color = index ? amber : ink;
    const pointer = mesh(scene, arm, solid(color));
    pointer.position.copy(base);
    const positions = new T.BufferAttribute(new Float32Array(33 * 3), 3);
    const track = new T.Line(new T.BufferGeometry().setAttribute("position", positions), new T.LineBasicMaterial({ color }));
    track.frustumCulled = false;
    track.position.copy(base);
    scene.add(track);
    return { pointer, positions, track };
  });
  const start = new T.Euler(.12, -.18, .05);
  const begin = new T.Quaternion().setFromEuler(start);
  return { update({ first, second, toggle }) {
    const end = new T.Euler(1.3, 2.4, T.MathUtils.degToRad(second));
    const finish = new T.Quaternion().setFromEuler(end);
    const lerp = T.MathUtils.lerp;
    function rotation(t: number, slerp: boolean) {
      return slerp ? begin.clone().slerp(finish, t) : new T.Quaternion().setFromEuler(
        new T.Euler(lerp(start.x, end.x, t), lerp(start.y, end.y, t), lerp(start.z, end.z, t)),
      );
    }
    for (const [index, { pointer, positions, track }] of paths.entries()) {
      track.visible = toggle;
      if (toggle) {
        for (let i = 0; i < positions.count; i++) {
          const point = new T.Vector3(2.3, 0, 0).applyQuaternion(rotation(i / (positions.count - 1), Boolean(index)));
          positions.setXYZ(i, point.x, point.y, point.z);
        }
        positions.needsUpdate = true;
      }
      pointer.quaternion.copy(rotation(first, Boolean(index)));
    }
    return { orientationGap: round(T.MathUtils.radToDeg(paths[0].pointer.quaternion.angleTo(paths[1].pointer.quaternion))) };
  } };
};

export const volumeGlass: GraphicsBuilder = ({ scene }) => {
  stage(scene, 0xb8c7b6);
  for (let i = 0; i < 12; i++) {
    const strip = mesh(scene, new T.BoxGeometry(.39, 4, .14), solid(i % 2 ? 0xa04e31 : 0xeee4bf));
    strip.position.set((i - 5.5) * .42, 1.65, -1.7);
  }
  const glass = new T.MeshPhysicalMaterial({ color: 0xdbeed7, roughness: .11, transmission: 1, thickness: 1.2, attenuationDistance: 3, attenuationColor: new T.Color(0x88b5a1) });
  const lens = mesh(scene, new T.SphereGeometry(1.32, 80, 48), glass);
  lens.scale.set(1.17, .83, .78);
  lens.position.set(0, 1.55, .03);
  return { update({ first, second, toggle }) {
    const transmission = toggle ? 0 : 1;
    if (glass.transmission !== transmission) { glass.transmission = transmission; glass.needsUpdate = true; }
    glass.thickness = first;
    glass.ior = second;
    return { glassThickness: first, refractionIndex: second, transmission };
  } };
};

function pattern(size: number, pixel: (x: number, y: number) => [number, number, number, number]) {
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) pixels.set(pixel(x, y), (y * size + x) * 4);
  const texture = new T.DataTexture(pixels, size, size);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export const alphaMask: GraphicsBuilder = ({ scene, release }) => {
  stage(scene, 0xcad9cb);
  const alpha = pattern(64, (x, y) => {
    const radius = Math.hypot(x - 31.5, y - 31.5);
    const value = Math.round(127 + 125 * Math.sin(radius * .39) * Math.cos(x * .16));
    return [value, value, value, 255];
  });
  release.push(() => alpha.dispose());
  const mask = new T.MeshStandardMaterial({ color: ink, alphaMap: alpha, alphaTest: .48, side: T.DoubleSide });
  mesh(scene, new T.PlaneGeometry(3.65, 3.25), mask).position.set(0, 1.65, .75);
  const behind = mesh(scene, new T.IcosahedronGeometry(1.38, 1), solid(0xc1723f));
  behind.position.set(0, 1.38, -.6);
  return { update({ first, second, toggle }) {
    behind.position.x = second;
    mask.transparent = toggle;
    mask.depthWrite = !toggle;
    mask.alphaTest = toggle ? 0 : first;
    return { alphaCutoff: mask.alphaTest, depthWrite: Number(mask.depthWrite) };
  } };
};

export const instancePick: GraphicsBuilder = ({ scene }) => {
  stage(scene, 0xe4dcc6);
  const batch = new T.InstancedMesh(new T.BoxGeometry(.79, .65, .55), solid(0xffffff), 21);
  const color = new T.Color();
  const matrix = new T.Matrix4();
  const positions = Array.from({ length: batch.count }, (_, id) => new T.Vector3((id % 7 - 3) * .92, 1.6 + (Math.floor(id / 7) - 1) * .8, -.18 * (id % 3)));
  for (const [id, point] of positions.entries()) {
    batch.setMatrixAt(id, matrix.makeTranslation(point.x, point.y, point.z));
    batch.setColorAt(id, color.set(ink));
  }
  scene.add(batch);
  batch.instanceMatrix.needsUpdate = true;
  const raycaster = new T.Raycaster();
  const arrow = new T.ArrowHelper(new T.Vector3(0, 0, -1), new T.Vector3(), 4.1, amber, .38, .24);
  scene.add(arrow);
  let previous: number | undefined;
  return { update({ first, second }) {
    arrow.position.set(first, second + 1.6, 3.7);
    raycaster.set(arrow.position, new T.Vector3(0, 0, -1));
    const hit = raycaster.intersectObject(batch)[0];
    const id = hit?.instanceId;
    if (previous !== undefined) batch.setColorAt(previous, color.set(ink));
    if (id !== undefined) batch.setColorAt(id, color.set(amber));
    batch.instanceColor!.needsUpdate = true;
    previous = id;
    arrow.setLength(hit?.distance ?? 4.6, .35, .23);
    return { instances: batch.count, hitInstance: id ?? "–" };
  } };
};

export const uvWrap: GraphicsBuilder = ({ scene, release }) => {
  stage(scene, 0xe2dcca);
  const base = pattern(32, (x,y) => x < y / 2 ? [166, 76, 41, 255] : x > 21 && y > 14 ? [242, 203, 113, 255] : [54, 115, 83, 255]);
  base.colorSpace = T.SRGBColorSpace;
  const texture = base.clone();
  texture.needsUpdate = true;
  release.push(() => { base.dispose(); texture.dispose(); });
  const sheets = [texture, base].map((map, i) => {
    const panel = mesh(scene, new T.BoxGeometry(2.45, 2.6, .18), new T.MeshBasicMaterial({ map }));
    panel.position.set(i ? 1.62 : -1.62, 1.48, 0);
    return map;
  });
  return { update({ first, second, toggle }) {
    const mode = toggle ? T.MirroredRepeatWrapping : T.RepeatWrapping;
    if (texture.wrapS !== mode) { texture.wrapS = texture.wrapT = mode; texture.needsUpdate = true; }
    for (const map of sheets) { map.offset.set(first, .14); map.repeat.setScalar(second); }
    return { uvOffset: first, uvRepeat: second };
  } };
};

export const extrusion: GraphicsBuilder = ({ scene }) => {
  stage(scene, 0xd7e1d2);
  const profile = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI * .5 + i * Math.PI * .2;
    const radius = i % 2 ? .85 : 1.58;
    const x = radius * Math.cos(angle), y = radius * Math.sin(angle);
    if (i) profile.lineTo(x, y);
    else profile.moveTo(x, y);
  }
  profile.closePath();
  const material = new T.MeshStandardMaterial({ color: 0xb96e45, roughness: .39, metalness: .13 });
  const piece = mesh(scene, new T.BufferGeometry(), material);
  piece.position.set(0, 1.64, 0);
  let signature = "";
  return { update({ first, second, toggle }) {
    if (signature !== `${first}/${second}`) {
      signature = `${first}/${second}`;
      piece.geometry.dispose();
      piece.geometry = new T.ExtrudeGeometry(profile, { depth: first, bevelSegments: second, bevelSize: .13, bevelThickness: .18, curveSegments: 10 });
      piece.geometry.translate(0, 0, -first * .5);
    }
    material.wireframe = toggle;
    return { triangles: count(piece.geometry), bevelSegments: second };
  } };
};

export const spatial: GraphicsBuilder = ({ scene }) => {
  stage(scene, 0xdce1d3);
  const geometry = new T.TorusKnotGeometry(1.4, .43, 150, 26);
  const bvh = new MeshBVH(geometry);
  const material = solid(ink);
  const shape = mesh(scene, geometry, material);
  shape.position.y = 1.9;
  const ray = new T.Ray(new T.Vector3(), new T.Vector3(0, 0, -1));
  const arrow = new T.ArrowHelper(ray.direction, new T.Vector3(), 5, amber);
  scene.add(arrow);
  const boxes = Array.from({ length: 24 }, () => {
    const helper = new T.Box3Helper(new T.Box3(), 0x99603e);
    scene.add(helper);
    return helper;
  });
  return { update({ first, second, toggle }) {
    ray.origin.set(first, second, 4);
    arrow.position.copy(ray.origin).add(shape.position);
    material.wireframe = toggle;
    let visited = 0, candidates = 0, drawn = 0;
    boxes.forEach(helper => { helper.visible = false; });
    bvh.shapecast({
      intersectsBounds(bounds, leaf) {
        visited++;
        const hit = ray.intersectsBox(bounds);
        if (hit && leaf && drawn < boxes.length) {
          const box = boxes[drawn++];
          box.box.copy(bounds).translate(shape.position);
          box.visible = true;
        }
        return hit;
      },
      intersectsRange(_offset, size) { candidates += size; return false; },
    });
    const hit = bvh.raycastFirst(ray, T.DoubleSide);
    arrow.setLength(hit?.distance ?? 5.1, .26, .18);
    return { bvhNodes: visited, candidateTriangles: candidates, triangles: count(geometry), rayDistance: hit ? round(hit.distance) : "–" };
  } };
};

export const viewFrustum: GraphicsBuilder = ({ scene, renderer }) => {
  stage(scene, 0xd6dfcf);
  const camera = new T.PerspectiveCamera(34, 1, .1, 24);
  const transform = new T.Matrix4();
  const frustum = new T.Frustum();
  const geometry = new T.IcosahedronGeometry(.64, 1);
  const objects = Array.from({ length: 18 }, (_, index) => {
    const object = mesh(scene, geometry, solid(index % 2 ? 0xab6a42 : ink));
    object.position.set((index % 9 - 4) * 1.18, .85 + (index > 8 ? 1.45 : 0), -((index + 2) % 4) * .82);
    return object;
  });
  return {
    update({ first, second, toggle }) {
      for (const object of objects) object.frustumCulled = !toggle;
      camera.position.set(first, 1.65, 8);
      camera.lookAt(first, 1.65, 0);
      camera.fov = second;
      return {};
    },
    render(_view, width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      scene.updateMatrixWorld();
      frustum.setFromProjectionMatrix(transform.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      renderer.render(scene, camera);
      return { visibleBounds: objects.filter(object => frustum.intersectsObject(object)).length, calls: renderer.info.render.calls, instances: objects.length };
    },
  };
};
