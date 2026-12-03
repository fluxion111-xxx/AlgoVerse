import type { NativeCase } from "./nativeCaseLibrary";
import { researchCatalog } from "./researchGraphics";

export type GraphicsText = readonly [zh: string, en: string];
type Slider = readonly [name: GraphicsText, min: number, max: number, step: number, initial: number];
type Lesson = {
  id: string;
  topicIds: readonly string[];
  title: GraphicsText;
  task: GraphicsText;
  principle: GraphicsText;
  sliders: readonly [Slider, Slider];
  toggle?: GraphicsText;
  timeline?: boolean;
  example: string;
};

const lessons = {
  shadows: {
    id: "render-shadow-maps", topicIds: ["shadow-ray-segment", "depth-buffer-visibility"],
    title: ["实时光照与阴影贴图", "Live lighting and shadow maps"],
    task: ["转动光源。再关掉阴影比较。", "Orbit the light, then compare with shadows disabled."],
    principle: ["先从灯的位置记录深度。着色时，比较片元与贴图的深度。", "The light renders a depth map first. Shading compares each fragment with that map."],
    sliders: [[["光源方位 (°)", "Light azimuth (°)"], -180, 180, 1, -35], [["光源高度 (°)", "Light elevation (°)"], 12, 85, 1, 44]],
    toggle: ["关闭阴影贴图", "Disable shadows"], example: "webgl_shadowmap",
  },
  coating: {
    id: "render-pbr-clearcoat", topicIds: ["pbr-physical-scene-coverage-limits"],
    title: ["PBR 清漆层与双重高光", "PBR clearcoat and two reflection lobes"],
    task: ["调节右侧清漆。和左侧底漆对照。", "Adjust the right-hand coating. Compare with the uncoated surface."],
    principle: ["底漆相同。清漆新增一层镜面反射。两层粗糙度独立。", "Both objects share a base material. Clearcoat adds a specular lobe with its own roughness."],
    sliders: [[["清漆强度", "Coat strength"], 0, 1, .01, 1], [["清漆粗糙度", "Coat roughness"], .02, .9, .01, .1]],
    example: "webgl_materials_physical_clearcoat",
  },
  particles: {
    id: "render-particle-emitter-3d", topicIds: ["lag-constant-velocity-pos-model"],
    title: ["三维发射器与粒子寿命", "3D emitters and particle lifetime"],
    task: ["扩大锥角。缩短寿命看粒子消失。", "Widen the emission cone, then shorten the lifetime."],
    principle: ["每个粒子有独立出生时刻。寿命结束后，发射器重新分配粒子。", "Particles have staggered birth times. The emitter reuses each slot after its lifetime ends."],
    sliders: [[["发射锥角 (°)", "Cone half angle (°)"], 5, 75, 1, 31], [["寿命 (秒)", "Lifetime (s)"], .6, 3.6, .1, 2.4]],
    toggle: ["关闭重力", "Disable gravity"], timeline: true, example: "webgl_points_dynamic",
  },
  terrain: {
    id: "render-noise-terrain", topicIds: ["image-downsample-aliasing"],
    title: ["多尺度噪声与地形", "Multiscale noise terrain"],
    task: ["调大频率。对照网格的采样密度。", "Increase the frequency and inspect the mesh sampling density."],
    principle: ["噪声给出顶点海拔。叠加细节后，可用线框看网格是否够密。", "Noise displaces vertices. A wireframe reveals whether the grid can sample the finer octaves."],
    sliders: [[["起伏高度", "Relief amplitude"], .1, 3.5, .1, 2.1], [["噪声频率", "Noise frequency"], .5, 6, .1, 1.8]],
    toggle: ["叠加线框", "Overlay wireframe"], example: "webgl_geometry_terrain",
  },
  ocean: {
    id: "render-water-reflection", topicIds: ["gpu-normal-map-handedness", "lambert-cosine-normal"],
    title: ["水面波纹与倒影", "Water ripples and planar reflection"],
    task: ["暂停时间。调整波纹再看倒影。", "Pause time, vary the ripples, and inspect the reflection."],
    principle: ["镜像相机生成倒影。变化的法线扭曲倒影，水面网格保持平坦。", "A mirrored camera supplies the reflection. Animated normals distort it while the surface mesh stays flat."],
    sliders: [[["倒影扭曲强度", "Reflection distortion"], 0, 12, .2, 3.6], [["波纹频率", "Ripple frequency"], .3, 4, .1, 1.3]],
    timeline: true, example: "webgl_shaders_ocean",
  },
  skeleton: {
    id: "render-skeletal-blend", topicIds: ["gltf-node-hierarchy-asset-manifest", "gpu-attribute-stride-and-location"],
    title: ["骨骼蒙皮与动作混合", "Skeletal skinning and clip blending"],
    task: ["先拖时间轴。再混合两组动作。", "Scrub both poses, then blend the two clips."],
    principle: ["颜色表示骨骼权重。两段动画驱动同一骨架。关节沿层级传递变换。", "Surface colors encode skin weights. Joint transforms propagate down the hierarchy as two clips drive one skeleton."],
    sliders: [[["弯曲动作权重", "Bend clip weight"], 0, 1, .01, .35], [["第二关节权重偏移", "Joint weight bias"], -.35, .35, .01, 0]],
    toggle: ["隐藏骨架", "Hide skeleton"], timeline: true, example: "webgl_animation_skinning_blending",
  },
  shader: {
    id: "render-shader-displacement", topicIds: ["gpu-attribute-stride-and-location", "triangle-barycentric-interpolation"],
    title: ["着色器位移与片元颜色", "Shader displacement and fragment color"],
    task: ["放大波峰。切换线框，看顶点怎么动。", "Increase the wave height. Switch to wireframe to see the moved vertices."],
    principle: ["顶点着色器修改位置。片元着色器用插值后的高度上色。", "The vertex shader displaces positions. The fragment shader colors interpolated heights."],
    sliders: [[["位移振幅", "Displacement amplitude"], 0, 1.3, .01, .55], [["波形频率", "Wave frequency"], .5, 5, .1, 2.1]],
    toggle: ["显示线框", "Show wireframe"], timeline: true, example: "webgl_shader",
  },
  bloom: {
    id: "render-bloom-threshold", topicIds: ["pbr-tone-map-before-srgb", "hostproof-hdrtarget"],
    title: ["辉光阈值与后期合成", "Bloom threshold and compositing"],
    task: ["提高阈值。观察哪盏灯先失去光晕。", "Raise the threshold and see which lamp loses its glow first."],
    principle: ["先提取高亮像素，再模糊叠回。没有改变灯的几何和阴影。", "Bloom extracts bright pixels, blurs them, then composites them over the unchanged geometry."],
    sliders: [[["亮度阈值", "Luminance threshold"], 0, 2.8, .02, .85], [["辉光强度", "Bloom strength"], 0, 2.5, .05, 1.4]],
    toggle: ["绕过后期", "Bypass postprocessing"], example: "webgl_postprocessing_unreal_bloom",
  },
  reflection: {
    id: "render-cube-reflection", topicIds: ["pbr-ibl-lod-rotation"],
    title: ["实时立方体贴图与反射", "Live cubemap reflections"],
    task: ["移动彩色物体。冻结捕获后再移一次。", "Move the colored object, then freeze capture and move it again."],
    principle: ["立方体相机从六个方向捕获环境。冻结后，反射继续读旧贴图。", "A cube camera captures six directions. Frozen capture retains the previous environment."],
    sliders: [[["彩色物体方位 (°)", "Object azimuth (°)"], -180, 180, 1, 32], [["环境反射强度", "Reflection intensity"], .1, 2, .05, 1.1]],
    toggle: ["冻结环境捕获", "Freeze environment capture"], example: "webgl_materials_cubemap_dynamic",
  },
  instancing: {
    id: "render-instanced-grid", topicIds: ["gpu-draw-call-index-contract"],
    title: ["实例化与绘制调用", "Instancing and draw calls"],
    task: ["固定数量。对照合批前后的调用数。", "Keep the object count fixed and compare draw calls."],
    principle: ["实例复用同一份网格。每个实例用独立变换，提交次数会减少。", "Instances share a mesh and keep independent transforms, reducing draw submissions."],
    sliders: [[["每边实例数", "Instances per side"], 2, 16, 1, 10], [["排列起伏", "Layout relief"], 0, 1.5, .05, .85]],
    toggle: ["分开提交", "Draw objects separately"], example: "webgl_instancing_performance",
  },
  exposure: {
    id: "render-hdr-exposure", topicIds: ["pbr-tone-map-before-srgb"],
    title: ["HDR 曝光与色调映射", "HDR exposure and tone mapping"],
    task: ["提高曝光。比较高亮区何时失去层次。", "Raise exposure and compare when bright surfaces lose detail."],
    principle: ["HDR 光照可超过 1。色调映射把亮度压入显示范围。", "HDR light values can exceed one. Tone mapping compresses them into the display range."],
    sliders: [[["曝光", "Exposure"], .15, 2.5, .05, .9], [["光源强度", "Light intensity"], .5, 14, .1, 5]],
    toggle: ["切换线性映射", "Use linear tone mapping"], example: "webgl_tonemapping",
  },
} as const satisfies Record<string, Lesson>;

export type AdvancedGraphicsMode = keyof typeof lessons;
export const advancedGraphics: Readonly<Record<AdvancedGraphicsMode, Lesson>> = lessons;
export const advancedGraphicsCases: readonly NativeCase[] = [...Object.values(advancedGraphics), ...Object.values(researchCatalog)].map(lesson => ({
  id: lesson.id, space: "graphics", view: "render-advanced", runtime: "Three.js · WebGL2",
  title: lesson.title[0], english: lesson.title[1], description: lesson.task[0], englishDescription: lesson.task[1],
  topicIds: lesson.topicIds, steps: [lesson.task[0], lesson.principle[0]], stepsEn: [lesson.task[1], lesson.principle[1]],
}));

const advancedIds = new Set([...Object.values(advancedGraphics).map(lesson => lesson.id), "render-metal-surface", "render-load-gltf"]);
const researchIds = new Set(Object.values(researchCatalog).map(lesson => lesson.id));
export const graphicsTrack = (id: string) => researchIds.has(id) ? "research" : advancedIds.has(id) ? "advanced" : "principles";
