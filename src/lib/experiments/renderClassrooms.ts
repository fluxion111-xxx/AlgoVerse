import type { NativeCase } from "./nativeCaseLibrary";

const profile = (id: string, topic: string, title: readonly [string, string], task: readonly [string, string]): NativeCase => ({
  id, space: "graphics", view: "render-studio", runtime: "Three.js · WebGL",
  title: title[0], english: title[1], description: task[0], englishDescription: task[1], topicIds: [topic],
  steps: [task[0], "拖动画布，换个方向观察。"], stepsEn: [task[1], "Drag to inspect from another angle."],
});

export const renderClassrooms = [
  profile("render-indexed-mesh", "gpu-attribute-stride-and-location", ["网格细分与线框", "Mesh subdivision and wireframe"], ["切换立方体或球体。增加细分，比较三角形数量。", "Switch between a cube and a sphere. Compare triangle counts while subdividing."]),
  profile("render-cull-triangle", "raster-edge-function-sign", ["三角形绕序与剔除", "Winding and face culling"], ["反转三个顶点的顺序。切换剔除，观察同一区域。", "Reverse the vertex order. Toggle culling and inspect the same region."]),
  profile("render-alpha-composition", "gpu-alpha-mask-blend-depth-policy", ["透明物体的绘制顺序", "Transparent drawing order"], ["改变前层透明度。交换绘制顺序，看重叠处变色。", "Change opacity and reverse draw order. Watch the overlap change color."]),
  profile("render-metal-surface", "pbr-physical-scene-coverage-limits", ["粗糙度与金属度", "Roughness and metalness"], ["在同一环境光下改变球面的材质，比较反射范围。", "Change the sphere material under identical lighting. Compare reflection spread."]),
  profile("render-load-gltf", "gltf-full-scene-boundary", ["加载 glTF 模型与节点", "Load a glTF scene and its nodes"], ["选择小亭的部件。看边界框和局部坐标。隐藏屋顶，再数网格。", "Select a pavilion part to inspect its bounds and local position. Hide the roof and recount the meshes."]),
  profile("render-bezier-controls", "lagrange-interpolation", ["贝塞尔控制点与曲线", "Bézier control points and curve"], ["移动中间控制点，观察曲线与控制多边形的距离。", "Move the interior control point and compare the curve with its control polygon."]),
];
