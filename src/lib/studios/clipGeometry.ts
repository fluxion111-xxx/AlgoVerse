import { BufferGeometry, Float32BufferAttribute, Matrix4, Plane, Vector3 } from "three";

/** SVGRenderer culls faces but does not split triangles at the near plane. */
export function clipNearPlane(geometry: BufferGeometry, modelMatrix: Matrix4, planeZ: number) {
  const plane = new Plane(new Vector3(0, 0, -1), planeZ - 0.00001).applyMatrix4(modelMatrix.clone().invert());
  const vertices = geometry.getAttribute("position");
  const indices = geometry.index;
  const count = indices?.count ?? vertices.count;
  const output: number[] = [];
  for (let i = 0; i < count; i += 3) {
    const triangle = [0, 1, 2].map((k) =>
      new Vector3().fromBufferAttribute(vertices, indices ? indices.getX(i + k) : i + k),
    );
    const polygon: Vector3[] = [];
    for (let j = 0; j < 3; j++) {
      const a = triangle[(j + 2) % 3],
        b = triangle[j];
      const da = plane.distanceToPoint(a),
        db = plane.distanceToPoint(b);
      if (da >= 0 !== db >= 0) polygon.push(a.clone().lerp(b, da / (da - db)));
      if (db >= 0) polygon.push(b);
    }
    for (let j = 1; j + 1 < polygon.length; j++)
      for (const p of [polygon[0], polygon[j], polygon[j + 1]]) output.push(p.x, p.y, p.z);
  }
  const clipped = new BufferGeometry();
  clipped.setAttribute("position", new Float32BufferAttribute(output, 3));
  clipped.computeVertexNormals();
  return clipped;
}
