// Offline physical artwork. KiCad x/y to the STEP's metre-space datum was checked
// against the package centres of both U7 and U8 as well as the board outline.
import * as T from "three";
const X = (x) => (85 - x) * 0.001;
const Z = (y) => (y - 78.96) * 0.001;
const Y = (layer) => -0.013035 + layer * 0.000207;
const ramp = T.MathUtils.smoothstep;
const mix = T.MathUtils.lerp;
const v = () => new T.Vector3();

export async function copperAssembly(board) {
  const data = await (await fetch("/copper.json")).json();
  const artwork = new T.Group();
  board.add(artwork);
  const paint = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.54,
    roughness: 0.31,
    side: T.DoubleSide,
  });
  const probePosition = { value: 0 };
  paint.onBeforeCompile = (s) => {
    s.uniforms.probePosition = probePosition;
    s.vertexShader =
      "varying vec3 copperPosition;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n copperPosition=position;",
      );
    s.fragmentShader =
      "uniform float probePosition;varying vec3 copperPosition;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `float band=exp(-pow((copperPosition.x-.46*copperPosition.z-probePosition)*109.,2.));
      outgoingLight+=band*vec3(.30,.43,.43);
      #include <opaque_fragment>`,
      );
  };
  const layers = data.layers.map((_, i) => {
    const pivot = new T.Group();
    pivot.position.set(0, Y(i), 0.02104);
    const art = new T.Group();
    art.position.set(0, -Y(i), -0.02104);
    pivot.add(art);
    artwork.add(pivot);
    const components = new T.Group();
    components.matrixAutoUpdate = false;
    board.add(components);
    return { pivot, art, components, positions: [], colors: [] };
  });
  // Separate component sides without losing a single triangle of the original
  // CAD. Shared vertex buffers keep exports practical on a laptop.
  for (const mesh of [...board.children]) {
    if (!mesh.isMesh || mesh.userData.isBoardSubstrate) continue;
    const geo = mesh.geometry,
      pos = geo.getAttribute("position"),
      index = geo.getIndex();
    const bins = [[], []];
    for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
      const a = index ? index.getX(i) : i,
        b = index ? index.getX(i + 1) : i + 1,
        c = index ? index.getX(i + 2) : i + 2;
      bins[
        (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3 < -0.0125 ? 0 : 1
      ].push(a, b, c);
    }
    bins.forEach((indices, side) => {
      if (!indices.length) return;
      const g = new T.BufferGeometry();
      g.setAttribute("position", pos);
      g.setAttribute("normal", geo.getAttribute("normal"));
      g.setIndex(indices);
      const mounted = new T.Mesh(g, mesh.material);
      mounted.castShadow = true;
      mounted.receiveShadow = true;
      layers[side ? 5 : 0].components.add(mounted);
    });
    board.remove(mesh);
  }
  const substrate = new T.MeshStandardMaterial({
    color: 0x263033,
    metalness: 0.5,
    roughness: 0.4,
    side: T.DoubleSide,
  });
  for (const i of [0, 2, 3]) {
    const outline = new T.Shape();
    data.perimeter.forEach(([x, y], j) =>
      outline[j ? "lineTo" : "moveTo"](X(x), -Z(y)),
    );
    outline.closePath();
    for (const [x, y, diam] of data.pads.filter(
      (p) =>
        p[5] === 0 && p[2] > 2.3 && p[2] < 5 && Math.abs(p[2] - p[3]) < 0.05,
    )) {
      const hole = new T.Path();
      hole.absarc(X(x), -Z(y), diam * 0.00034, 0, Math.PI * 2, true);
      outline.holes.push(hole);
    }
    const g = new T.ExtrudeGeometry(outline, {
      depth: 0.00017,
      bevelEnabled: false,
      curveSegments: 8,
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, Y(i) + 0.00009, 0);
    const foil = new T.Mesh(g, substrate);
    foil.castShadow = true;
    foil.receiveShadow = true;
    layers[i].art.add(foil);
  }
  function quad(layer, corners, colour) {
    const out = layers[layer],
      c = new T.Color(colour);
    for (const i of [0, 1, 2, 2, 1, 3]) {
      out.positions.push(...corners[i]);
      out.colors.push(c.r, c.g, c.b);
    }
  }
  const viaNets = new Set(
    Object.entries(data.names)
      .filter(([, name]) => /^PCIE2_(TX|RX|CLK)/.test(name))
      .map(([id]) => Number(id)),
  );
  const heroNets = [
    Object.keys(data.names).find((k) => data.names[k] === "PCIE2_TX_P"),
    Object.keys(data.names).find((k) => data.names[k] === "PCIE2_TX_N"),
  ].map(Number);
  for (const [x, y, u, w, width, l, net] of data.routes) {
    const active = heroNets.includes(net);
    const dx = X(u) - X(x),
      dz = Z(w) - Z(y),
      length = Math.hypot(dx, dz);
    if (!length) continue;
    const radius = Math.max(active ? 0.00025 : 0.00011, width * 0.00066);
    const sideX = (-dz / length) * radius,
      sideZ = (dx / length) * radius;
    // Extend the strip half a track width across joined vertices.
    const ax = X(x) - (dx / length) * radius * 0.46,
      az = Z(y) - (dz / length) * radius * 0.46;
    const bx = X(u) + (dx / length) * radius * 0.46,
      bz = Z(w) + (dz / length) * radius * 0.46;
    const elevation = Y(l) - (l === 5 ? -0.00002 : 0.00002);
    quad(
      l,
      [
        [ax + sideX, elevation, az + sideZ],
        [ax - sideX, elevation, az - sideZ],
        [bx + sideX, elevation, bz + sideZ],
        [bx - sideX, elevation, bz - sideZ],
      ],
      active
        ? 0x9bdcd3
        : viaNets.has(net)
          ? 0xb4bdc1
          : [0x939b9e, 0x666c70, 0x787e85, 0xa3afb2, 0x6b7275, 0xa4a9a9][l],
    );
  }
  for (const [x, y, sw, sh, angle, l] of data.pads) {
    const a = (-angle * Math.PI) / 180;
    const coords = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].map(([i, j]) => {
      const dx = i * sw * 0.5,
        dy = j * sh * 0.5;
      return [
        X(x + dx * Math.cos(a) - dy * Math.sin(a)),
        Y(l) + (l === 5 ? 0.00004 : -0.00004),
        Z(y + dx * Math.sin(a) + dy * Math.cos(a)),
      ];
    });
    quad(l, coords, 0xbcc1be);
  }
  for (const l of layers) {
    const g = new T.BufferGeometry();
    if (!l.positions.length) continue;
    g.setAttribute("position", new T.Float32BufferAttribute(l.positions, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(l.colors, 3));
    g.computeVertexNormals();
    l.art.add(new T.Mesh(g, paint));
  }
  // Silkscreen identifiers are taken from the footprints, at their actual
  // mounting positions. The artwork is attached to the front copper plane.
  const silkscreen = document.createElement("canvas");
  silkscreen.width = 1800;
  silkscreen.height = 1200;
  const cx = silkscreen.getContext("2d");
  cx.font = "12px monospace";
  cx.fillStyle = "#cdcfc9";
  for (const [x, y, ref, side] of data.legends) {
    if (side !== 0) continue;
    cx.fillText(
      ref,
      ((x - 23.7) / 122.6) * 1800 + 5,
      ((y - 100) / 80) * 1200 - 7,
    );
  }
  const texture = new T.CanvasTexture(silkscreen);
  texture.colorSpace = T.SRGBColorSpace;
  const legend = new T.Mesh(
    new T.PlaneGeometry(0.1226, 0.08),
    new T.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  legend.rotation.x = -Math.PI / 2;
  legend.scale.x = -1;
  legend.position.set(0, Y(0) - 0.00009, 0.06104);
  layers[0].art.add(legend);
  // Plated holes sit at actual drill coordinates. The endpoints follow the
  // moving copper planes, so the route remains continuous during the cutaway.
  const through = data.vias.filter(
    (via, i) =>
      heroNets.includes(via[4]) ||
      (viaNets.has(via[4]) ? i % 4 === 0 : i % 16 === 0),
  );
  const stems = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 10),
    new T.MeshStandardMaterial({
      color: 0x505a59,
      metalness: 0.54,
      roughness: 0.42,
    }),
    through.length,
  );
  artwork.add(stems);
  const rings = new T.InstancedMesh(
    new T.TorusGeometry(1, 0.25, 5, 12),
    new T.MeshStandardMaterial({
      color: 0xbcc9c3,
      metalness: 0.72,
      roughness: 0.29,
    }),
    data.vias.length,
  );
  const dummy = new T.Object3D();
  dummy.rotation.x = Math.PI / 2;
  data.vias.forEach(([x, y, diameter], i) => {
    dummy.position.set(X(x), Y(0) - 0.00008, Z(y));
    dummy.scale.setScalar(diameter * 0.0005);
    dummy.updateMatrix();
    rings.setMatrixAt(i, dummy.matrix);
  });
  layers[0].art.add(rings);
  // Walk both traces from the processor-module pad to the M.2 pad. Layer
  // changes at coincident vertices correspond to the drilled vias in the file.
  function pathFor(id) {
    const routes = data.routes.filter((r) => r[6] === id);
    const start = data.pads.find((p) => p[6] === id && p[0] > 85);
    let [x, y] = start,
      result = [];
    while (routes.length) {
      const i = routes.findIndex(
        (r) =>
          Math.hypot(r[0] - x, r[1] - y) < 0.002 ||
          Math.hypot(r[2] - x, r[3] - y) < 0.002,
      );
      if (i < 0) throw Error("PCIe trace is disconnected at " + x + ", " + y);
      const [r] = routes.splice(i, 1),
        backwards = Math.hypot(r[0] - x, r[1] - y) > 0.002;
      const [endX, endY] = backwards ? r.slice(0, 2) : r.slice(2, 4);
      if (!result.length || result.at(-1).layer !== r[5])
        result.push({
          p: new T.Vector3(X(x), Y(r[5]) - 0.00017, Z(y)),
          layer: r[5],
        });
      result.push({
        p: new T.Vector3(X(endX), Y(r[5]) - 0.00017, Z(endY)),
        layer: r[5],
      });
      x = endX;
      y = endY;
    }
    return result;
  }
  const paths = heroNets.map(pathFor);
  const bonds = [];
  for (const pad of data.pads.filter(
    (p, i) => p[5] === 0 && p[6] > 0 && i % 2 === 0,
  )) {
    const candidates = data.vias.filter((via) => via[4] === pad[6]);
    if (!candidates.length) continue;
    const nearest = candidates.reduce((a, b) =>
      Math.hypot(a[0] - pad[0], a[1] - pad[1]) <
      Math.hypot(b[0] - pad[0], b[1] - pad[1])
        ? a
        : b,
    );
    const length = Math.hypot(nearest[0] - pad[0], nearest[1] - pad[1]);
    if (length > 1.3 && length < 24) bonds.push([pad, nearest]);
  }
  const anchors = bonds;
  const motePositions = new Float32Array(anchors.length * 3);
  const moteGeo = new T.BufferGeometry();
  moteGeo.setAttribute("position", new T.BufferAttribute(motePositions, 3));
  const moteMat = new T.PointsMaterial({
    size: 0.00056,
    color: 0xb9d7d1,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const motes = new T.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  artwork.add(motes);
  const material = new T.MeshBasicMaterial({
    color: 0xa3e6d8,
    toneMapped: false,
  });
  const strands = paths.map(() => {
    const group = new T.InstancedMesh(
      new T.CylinderGeometry(1, 1, 1, 8),
      material,
      96,
    );
    group.count = 0;
    artwork.add(group);
    return group;
  });
  const dot = new T.InstancedMesh(
    new T.SphereGeometry(0.00091, 12, 8),
    material,
    2,
  );
  artwork.add(dot);
  const contactFrom = new T.Vector3(),
    contactTo = new T.Vector3(),
    up = new T.Vector3(0, 1, 0);
  function point(layer, p) {
    return p
      .clone()
      .applyMatrix4(layers[layer].art.matrix)
      .applyMatrix4(layers[layer].pivot.matrix);
  }
  function connector(a, b, r) {
    const dir = v().subVectors(b, a);
    dummy.position.copy(a).lerp(b, 0.5);
    dummy.quaternion.setFromUnitVectors(up, dir.clone().normalize());
    dummy.scale.set(r, dir.length(), r);
    dummy.updateMatrix();
  }
  return function position(progress) {
    const expose = ramp(progress, 0.47, 0.74),
      open = ramp(progress, 0.81, 1.26);
    artwork.visible = expose > 0.005;
    if (!artwork.visible) {
      layers.forEach(({ components }) => {
        components.matrix.identity();
        components.matrixWorldNeedsUpdate = true;
      });
      return;
    }
    probePosition.value = mix(-0.13, 0.055, ramp(progress, 0.54, 1.1));
    layers.forEach(({ art, pivot, components }, i) => {
      const d = i / 5;
      // Fan away from the connector edge, like inspecting a routed stack-up under a probe.
      const displacement = 1 - d;
      pivot.position.y = Y(i) - open * displacement * 0.032;
      pivot.position.x = open * displacement * 0.007;
      pivot.rotation.x = open * displacement * 0.3;
      art.updateMatrix();
      pivot.updateMatrix();
      components.matrix.multiplyMatrices(pivot.matrix, art.matrix);
      components.matrixWorldNeedsUpdate = true;
    });
    const resolving = ramp(progress, 0.85, 1.13);
    motes.visible = resolving > 0 && resolving < 1;
    if (motes.visible) {
      moteMat.opacity = 0.8 * Math.sin(Math.PI * resolving);
      anchors.forEach(([pad, via], i) => {
        const t = ramp(
          resolving,
          (0.17 * (i % 11)) / 10,
          0.78 + (0.19 * (i % 7)) / 6,
        );
        const a = point(0, new T.Vector3(X(pad[0]), Y(0) - 0.0007, Z(pad[1])));
        const b = point(2, new T.Vector3(X(via[0]), Y(2), Z(via[1])));
        a.lerp(b, t);
        a.y -= 0.008 * Math.sin(Math.PI * t);
        a.toArray(motePositions, i * 3);
      });
      moteGeo.attributes.position.needsUpdate = true;
    }
    for (let i = 0; i < through.length; i++) {
      const [x, y, size] = through[i];
      const a = point(0, contactFrom.set(X(x), Y(0), Z(y)));
      const b = point(5, contactTo.set(X(x), Y(5), Z(y)));
      connector(a, b, size * 0.00026);
      stems.setMatrixAt(i, dummy.matrix);
    }
    stems.instanceMatrix.needsUpdate = true;
    stems.computeBoundingSphere();
    paths.forEach((route, index) => {
      const points = route.map((k) => point(k.layer, k.p));
      const lengths = points.slice(1).map((p, i) => p.distanceTo(points[i]));
      const total = lengths.reduce((a, b) => a + b, 0);
      // Follow one packet of light without a loop or a reset between scenes.
      const fraction = ramp(progress, 0.955, 1.3);
      const distance = total * fraction;
      let cumulative = 0,
        count = 0;
      const mesh = strands[index];
      points.slice(1).forEach((dest, i) => {
        const len = lengths[i],
          from = points[i],
          end = cumulative + len;
        const left = Math.max(cumulative, distance - total * 0.16),
          right = Math.min(end, distance);
        if (right > left && len > 0) {
          connector(
            from.clone().lerp(dest, (left - cumulative) / len),
            from.clone().lerp(dest, (right - cumulative) / len),
            0.00032,
          );
          mesh.setMatrixAt(count++, dummy.matrix);
        }
        if (
          distance >= cumulative - 1e-9 &&
          distance <= end + 1e-9 &&
          len > 0
        ) {
          dummy.position
            .copy(from)
            .lerp(dest, T.MathUtils.clamp((distance - cumulative) / len, 0, 1));
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          dot.setMatrixAt(index, dummy.matrix);
        }
        cumulative = end;
      });
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
    });
    dot.instanceMatrix.needsUpdate = true;
    dot.frustumCulled = false;
    return [paths[0][0], paths[0].at(-1)].map((k) => point(k.layer, k.p));
  };
}
