import * as T from "three";
import { kleinBottle } from "@/app/experiments/room/[space]/secondGeometryScenes";
import { trainXor } from "@/lib/studios/xor";
import { treeTraversalEngine } from "@/lib/experiments/treeTraversal";
import { tcpCongestionEngine } from "@/lib/experiments/tcpCongestion";

type Paint = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pointer: number,
  time: number,
) => void;
type Figure = {
  paint: Paint;
  reading: string;
  animate?: boolean;
  dispose?: () => void;
};
const mono = '"SFMono-Regular", Consolas, monospace';
function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size = 12,
  shade = "#b2b2b2",
) {
  ctx.font = size + "px " + mono;
  ctx.fillStyle = shade;
  ctx.fillText(text, x, y);
}
function line(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  toX: number,
  toY: number,
  color: string,
  width = 1,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(toX, toY);
  ctx.stroke();
}

function surface(alternate: boolean): Figure {
  const scene = new T.Scene();
  // This workbench builder depends only on the scene and its release list.
  const cleanup: (() => void)[] = [];
  const engine = kleinBottle({ scene, release: cleanup, renderer: null! });
  const coverage = alternate ? 62 : 98;
  engine.update(
    {
      first: coverage,
      second: 36,
      toggle: false,
      time: 0,
      revision: 0,
      model: "sphere",
      material: "metal",
      light: "directional",
      projection: "orthographic",
    },
    0,
  );
  const solid = scene.children.find(
    (o) => o instanceof T.Mesh,
  ) as T.Mesh<T.BufferGeometry>;
  const position = solid.geometry.getAttribute("position"),
    normal = solid.geometry.getAttribute("normal");
  const indices = solid.geometry.index!;
  const vertices = Array.from({ length: position.count }, (_, i) =>
    new T.Vector3().fromBufferAttribute(position, i),
  );
  const normals = Array.from({ length: position.count }, (_, i) =>
    new T.Vector3().fromBufferAttribute(normal, i),
  );
  const groups = Array.from({ length: indices.count / 3 }, (_, i) => [
    indices.getX(i * 3),
    indices.getX(i * 3 + 1),
    indices.getX(i * 3 + 2),
  ]);
  const triangle = new T.Triangle();
  const area = groups.reduce(
    (sum, [a, b, c]) =>
      sum + triangle.set(vertices[a], vertices[b], vertices[c]).getArea(),
    0,
  );
  const dispose = () => {
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.LineSegments) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) =>
          m.dispose(),
        );
      }
    });
    cleanup.forEach((fn) => fn());
  };
  return {
    reading: "曲面面积 " + area.toFixed(2) + " u²",
    dispose,
    paint(ctx, w, h, angle) {
      const mat = new T.Matrix4().makeRotationFromEuler(
        new T.Euler(-1.12, -0.22 + angle * 0.4, -0.62, "ZXY"),
      );
      const pts = vertices.map((v) => v.clone().applyMatrix4(mat)),
        ns = normals.map((n) => n.clone().transformDirection(mat));
      const box = new T.Box3().setFromPoints(pts),
        size = box.getSize(new T.Vector3()),
        center = box.getCenter(new T.Vector3());
      const scale = Math.min((w * 0.66) / size.x, (h * 0.83) / size.y),
        cx = w * 0.48,
        cy = h * 0.51;
      const x = (i: number) => cx + (pts[i].x - center.x) * scale,
        y = (i: number) => cy - (pts[i].y - center.y) * scale;
      const sorted = groups
        .map((tri, id) => ({
          tri,
          id,
          depth: tri.reduce((z, i) => z + pts[i].z, 0),
        }))
        .sort((a, b) => a.depth - b.depth);
      for (const {
        tri: [a, b, c],
        id,
      } of sorted) {
        const n = ns[a].clone().add(ns[b]).add(ns[c]).normalize();
        if (n.z < 0) n.negate();
        const tint = Math.round(
          22 +
            84 * Math.max(0, -n.x * 0.51 + n.y * 0.64 + n.z * 0.48) +
            104 *
              Math.pow(Math.max(0, n.x * 0.4 + n.y * 0.26 + n.z * 0.88), 12),
        );
        ctx.beginPath();
        ctx.moveTo(x(a), y(a));
        ctx.lineTo(x(b), y(b));
        ctx.lineTo(x(c), y(c));
        ctx.closePath();
        ctx.fillStyle = `rgb(${tint},${tint},${tint})`;
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 0.7;
        ctx.stroke();
        if (id % 2 === 0)
          line(ctx, x(a), y(a), x(b), y(b), "rgba(235,235,235,.42)", 0.7);
      }
      if (w > 470) {
        ctx.save();
        ctx.translate(w * 0.87, h * 0.78);
        ctx.strokeStyle = "#aaa";
        ctx.lineWidth = 0.7;
        const topScale = Math.min(w, h) * 0.034,
          stride = 37;
        for (let u = 0; u < stride; u += 4) {
          ctx.beginPath();
          for (let k = u; k < vertices.length; k += stride) {
            const p = vertices[k];
            if (k === u) ctx.moveTo(p.x * topScale, p.z * topScale);
            else ctx.lineTo(p.x * topScale, p.z * topScale);
          }
          ctx.stroke();
        }
        ctx.restore();
        label(ctx, "顶视", w * 0.85, h * 0.93, 10);
      }
    },
  };
}

function classifier(alternate: boolean): Figure {
  const config = {
    activation: alternate ? "linear" : "tanh",
    width: 4,
    epochs: 120,
    rate: 0.025,
  };
  const { grid, gridSize: n, test, trial } = trainXor(JSON.stringify(config));
  const ink = document.createElement("canvas");
  ink.width = ink.height = 300;
  const g = ink.getContext("2d")!,
    image = g.createImageData(300, 300);
  for (let y = 0; y < 300; y++)
    for (let x = 0; x < 300; x++) {
      const gx = (x / 299) * (n - 1),
        gy = (y / 299) * (n - 1),
        i = Math.min(n - 2, Math.floor(gx)),
        j = Math.min(n - 2, Math.floor(gy)),
        u = gx - i,
        v = gy - j;
      const top = grid[j * n + i] * (1 - u) + grid[j * n + i + 1] * u,
        bot = grid[(j + 1) * n + i] * (1 - u) + grid[(j + 1) * n + i + 1] * u;
      const score = top * (1 - v) + bot * v;
      const iso = Math.abs(score * 7 - Math.round(score * 7));
      const k = Math.min(
        225,
        43 + (score + 1) * 62 + (iso < 0.058 ? 43 * (1 - iso / 0.058) : 0),
      );
      const offset = (y * 300 + x) * 4;
      image.data[offset] = image.data[offset + 1] = image.data[offset + 2] = k;
      image.data[offset + 3] = 255;
    }
  g.putImageData(image, 0, 0);
  return {
    reading: `留出集答对 ${trial.metrics["Held-out correct"]} / ${test.length}`,
    paint(ctx, w, h) {
      const side = Math.min(h * 0.8, w * 0.63),
        left = (w - side) * 0.47,
        top = (h - side) * 0.48;
      ctx.drawImage(ink, left, top, side, side);
      for (const sample of test) {
        const x = left + ((sample.x + 1) * side) / 2,
          y = top + ((1 - sample.y) * side) / 2;
        ctx.fillStyle = sample.target > 0 ? "#fafafa" : "#202020";
        ctx.strokeStyle = sample.target > 0 ? "#333" : "#eee";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        if (sample.target > 0) ctx.arc(x, y, 3.6, 0, 2 * Math.PI);
        else ctx.rect(x - 3.3, y - 3.3, 6.6, 6.6);
        ctx.fill();
        ctx.stroke();
      }
      label(ctx, "−1", left - 7, top + side + 17, 10);
      label(ctx, "+1", left + side - 11, top + side + 17, 10);
      label(ctx, "y", left - 17, top + 5, 11);
      label(ctx, "x", left + side + 12, top + side, 11);
    },
  };
}

function traversal(alternate: boolean): Figure {
  const config = treeTraversalEngine.preset(0);
  config.nodes = [8, 4, 12, 2, 6, 10, 14, 1, 3, null, null, null, 11];
  const order = alternate ? "inorder" : "preorder";
  const trace = treeTraversalEngine
    .run(config)
    .traversals.find((t) => t.order === order)!;
  return {
    reading: trace.values.slice(0, 4).join(" → ") + " …",
    animate: true,
    paint(ctx, w, h, _pointer, time) {
      const at = Math.floor(time * 1.24 + 2) % trace.steps.length,
        step = trace.steps[at];
      const visited = new Set(trace.steps.slice(0, at + 1).map((s) => s.node));
      const pos = (i: number) => {
        const depth = Math.floor(Math.log2(i + 1));
        const k = i - (2 ** depth - 1);
        return [
          w * (0.12 + (0.76 * (k + 0.5)) / 2 ** depth),
          h * (0.15 + 0.205 * depth),
        ];
      };
      for (let i = 1; i < config.nodes.length; i++) {
        if (config.nodes[i] == null) continue;
        const [x, y] = pos(i),
          [px, py] = pos(Math.floor((i - 1) / 2));
        const inStack = step.pending.includes(i);
        ctx.strokeStyle = inStack ? "#d5d5d5" : "#666";
        ctx.lineWidth = inStack ? 2 : 1.15;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.bezierCurveTo(px, (y + py) * 0.5, x, (y + py) * 0.5, x, y);
        ctx.stroke();
      }
      config.nodes.forEach((val, i) => {
        if (val == null) return;
        const [x, y] = pos(i),
          selected = step.node === i,
          radius = w < 400 ? 11 : 15;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = selected
          ? "#e3e3e3"
          : visited.has(i)
            ? "#454545"
            : "#1b1b1b";
        ctx.fill();
        ctx.strokeStyle = selected ? "#fff" : "#969696";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.textAlign = "center";
        label(ctx, String(val), x, y + 4, 12, selected ? "#111" : "#ddd");
        ctx.textAlign = "left";
      });
      label(
        ctx,
        "访问 " + String(at + 1).padStart(2, "0") + " / " + trace.steps.length,
        w * 0.12,
        h * 0.94,
        11,
      );
    },
  };
}

function congestion(alternate: boolean): Figure {
  const config = tcpCongestionEngine.preset(0);
  const acks = (n: number) => Array<"ack">(n).fill("ack");
  const common = acks(11);
  const fast = tcpCongestionEngine.run({
    ...config,
    initialWindow: 2,
    initialThreshold: 14,
    signals: [...common, "dup", "dup", "dup", ...acks(13)],
  });
  const timeout = tcpCongestionEngine.run({
    ...config,
    initialWindow: 2,
    initialThreshold: 14,
    signals: [...common, "dup", "dup", "timeout", ...acks(13)],
  });
  const run = alternate ? timeout : fast,
    reference = alternate ? fast : timeout;
  return {
    reading: "末次窗口 " + run.final.cwnd.toFixed(2) + " MSS",
    animate: true,
    paint(ctx, w, h, _pointer, time) {
      const l = w * 0.12,
        r = w * 0.89,
        t = h * 0.16,
        b = h * 0.81,
        max = 16;
      const x = (index: number) => l + ((r - l) * index) / run.steps.length,
        y = (value: number) => b - ((b - t) * value) / max;
      for (const n of [0, 4, 8, 12, 16]) {
        line(ctx, l, y(n), r, y(n), "#343434");
        label(ctx, String(n), l - 23, y(n) + 3, 10);
      }
      label(ctx, "cwnd / MSS", l, t - 16, 11);
      label(ctx, "ACK 序列", r - 46, b + 21, 10);
      function draw(values: number[], selected: boolean) {
        ctx.beginPath();
        ctx.moveTo(l, y(2));
        values.forEach((v, i) => {
          ctx.lineTo(x(i + 1), y(i === 0 ? 2 : values[i - 1]));
          ctx.lineTo(x(i + 1), y(v));
        });
        if (selected) {
          ctx.save();
          ctx.lineTo(r, b);
          ctx.lineTo(l, b);
          ctx.closePath();
          const grad = ctx.createLinearGradient(0, t, 0, b);
          grad.addColorStop(0, "#c0c0c046");
          grad.addColorStop(1, "#bdbdbd06");
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.restore();
          ctx.beginPath();
          ctx.moveTo(l, y(2));
          values.forEach((v, i) => {
            ctx.lineTo(x(i + 1), y(i === 0 ? 2 : values[i - 1]));
            ctx.lineTo(x(i + 1), y(v));
          });
        }
        ctx.setLineDash(selected ? [] : [3, 4]);
        ctx.lineWidth = selected ? 2 : 1;
        ctx.strokeStyle = selected ? "#dedede" : "#878787";
        ctx.stroke();
        ctx.setLineDash([]);
      }
      draw(
        reference.steps.map((s) => s.cwnd),
        false,
      );
      draw(
        run.steps.map((s) => s.cwnd),
        true,
      );
      const loss = run.steps.findIndex((s) => s.retransmit !== null);
      line(ctx, x(loss + 1), t, x(loss + 1), b, "#747474");
      label(
        ctx,
        alternate ? "超时重传" : "快速重传",
        x(loss + 1) + 6,
        t + 10,
        11,
      );
      const at = Math.floor(time * 2.4 + 4) % run.steps.length;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(x(at + 1), y(run.steps[at].cwnd), 3.6, 0, 2 * Math.PI);
      ctx.fill();
    },
  };
}
export const makeFigures = [
  surface,
  classifier,
  traversal,
  congestion,
] as const;
