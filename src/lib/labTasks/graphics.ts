import type { StudioTask } from "./types";

export const cameraDefaults = {
  projection: "perspective",
  distance: 5,
  angle: 20,
  near: 0.1,
  zoom: 1,
  shape: "box",
  x: 0,
  y: 0,
};
export function readCamera(source: string): typeof cameraDefaults {
  const c = JSON.parse(source);
  if (!c || !["perspective", "orthographic"].includes(c.projection) || !["box", "icosa"].includes(c.shape))
    throw Error("相机配置无效。");
  const bounds = [
    ["distance", 2, 12],
    ["angle", -180, 180],
    ["near", 0.1, 10],
    ["zoom", 0.5, 3],
    ["x", -3, 3],
    ["y", -3, 3],
  ] as const;
  for (const [key, min, max] of bounds)
    if (!Number.isFinite(c[key]) || c[key] < min || c[key] > max) throw Error("相机参数超出范围。");
  return c;
}
const starter = JSON.stringify(cameraDefaults, null, 2);
export const graphicsTasks: StudioTask[] = [
  {
    id: "camera-projection",
    space: "graphics",
    runtime: "Three.js",
    title: "相机与透视缩小",
    description: "移动相机，测同一模型的投影宽度。",
    topicIds: ["orthographic-versus-perspective"],
    goal: "解释同一模型为何会越远越小。",
    starter,
    steps: ["固定转角和缩放，记录当前宽度。", "加倍相机距离，再保存一轮。", "切换正交相机，重复测量。"],
    challenge: "对比两种相机的投影宽度。距离加倍会发生什么？",
  },
  {
    id: "camera-clip",
    space: "graphics",
    runtime: "Three.js",
    title: "近裁剪面穿过模型",
    description: "移动近裁剪面，检查顶点的裁剪坐标。",
    topicIds: ["projection-clip-before-divide"],
    goal: "用裁剪坐标检验可见性。",
    starter: JSON.stringify({ ...cameraDefaults, distance: 3, near: 1 }, null, 2),
    steps: ["固定相机，增加近裁剪距离。", "观察模型截面和视锥内的顶点数。", "将近面移过整个模型，记录边界。"],
    challenge: "部分顶点消失时，还有哪些三角形可见？",
  },
];
