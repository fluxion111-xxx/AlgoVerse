import type { GraphicsText } from "./advancedGraphics";
import type { ResearchLesson } from "./researchGraphics";

const topic = {
  draw: "gpu-draw-call-index-contract",
  depth: "depth-buffer-visibility",
  transform: "transform-composition-order",
  material: "pbr-physical-scene-coverage-limits",
} as const;

function course(
  id: string, title: GraphicsText, task: GraphicsText, principle: GraphicsText,
  sliders: ResearchLesson["sliders"], topicId: string, example: string, toggle?: GraphicsText,
): ResearchLesson {
  return { id: "render-" + id, title, task, principle, sliders, topicIds: [topicId], example, toggle };
}

export const graphicsReuseCatalog = {
  clipping: course("local-clipping",
    ["用平面剖开三维网格","Local clipping planes"],
    ["转动剖面。看两侧何处截断。","Rotate the plane and inspect the surviving cut surfaces."],
    ["面片裁剪发生在绘制时。原网格的三角数不变。","Clipping happens during drawing. The original geometry retains its triangles."],
    [[["平面位移","Plane offset"],-2,2,.05,.2],[["平面角度","Plane angle"],0,180,1,32]],topic.depth,"webgl_clipping",
    ["关闭剖切","Disable clipping"]),
  morph: course("morph-blend",
    ["混合两个网格形变目标","Blending two morph targets"],
    ["调两个权重。看同一顶点移动。","Blend two weights and track the same vertex."],
    ["形变目标逐点对应。两项位移可以叠加。","Each morph target maps the same vertices, so their displacements add."],
    [[["扁平权重","Flatten weight"],0,1,.02,.25],[["扭曲权重","Twist weight"],0,1,.02,.55]],topic.draw,"webgl_morphtargets"),
  quaternion: course("quaternion-interpolation",
    ["欧拉插值与四元数插值","Euler interpolation versus quaternion SLERP"],
    ["拖到中点。对照两条弧。","Scrub to the midpoint and compare the two trajectories."],
    ["四元数取较短的旋转弧。逐轴插值的轨迹会变。","Quaternion SLERP follows the shorter rotation arc; Euler interpolation mixes axis angles."],
    [[["插值进度","Interpolation"],0,1,.01,.45],[["终点横滚","Endpoint roll"],20,170,1,145]],topic.transform,"webgl_math_orientation_transform",
    ["显示两种姿态轨迹","Show both tip trajectories"]),
  volumeGlass: course("glass-transmission",
    ["玻璃厚度与透射偏折","Transmission through a glass volume"],
    ["改变厚度。观察背景条纹。","Change material thickness and inspect the background stripes."],
    ["厚度与折射率影响透射取样。","Thickness and IOR affect how the transmission pass samples the background."],
    [[["厚度","Thickness"],0,3,.05,1.2],[["折射率","Index of refraction"],1,2.3,.01,1.5]],topic.material,"webgl_materials_physical_transmission",
    ["关闭透射","Disable transmission"]),
  alphaMask: course("alpha-mask-depth",
    ["镂空遮罩怎样写深度","Alpha masking and depth writes"],
    ["提高遮罩阈值。看背后物体。","Raise the mask cutoff and inspect the object behind it."],
    ["遮罩舍弃低透明片元。剩下片元会写入深度。","Alpha masking discards fragments below the cutoff and keeps depth writes for surviving fragments."],
    [[["遮罩阈值","Alpha cutoff"],.05,.95,.01,.48],[["后物位置","Rear position"],-1.8,1.8,.05,.45]],
    "gpu-alpha-mask-blend-depth-policy","webgl_materials_alpha_test", ["改用透明混合","Use alpha blending"]),
  instancePick: course("instance-picking",
    ["沿射线找出实例编号","GPU instances and raycast IDs"],
    ["移动射线。定位被点中的实例。","Move the ray and identify the selected instance."],
    ["同一批提交包含多个实例。命中结果带有实例编号。","A batched draw contains many transforms. The raycast hit includes the instance ID."],
    [[["射线横坐标","Ray horizontal"],-3,3,.05,-1.2],[["射线纵坐标","Ray vertical"],-1.5,1.5,.05,.6]],topic.draw,"webgl_instancing_raycast"),
  uvWrap: course("texture-wrap",
    ["超出 UV 边界怎样取样","Texture sampling beyond the UV boundary"],
    ["平移纹理。比较重复与夹紧。","Translate UVs to compare repeat and clamp behavior."],
    ["超出零到一时，寻址模式决定取样值。","Outside zero to one, the addressing mode determines the sampled texel."],
    [[["UV 横向位移","UV offset X"],-1,1,.02,.35],[["纹理重复量","UV repeat"],.5,4,.05,2]],"texture-minification-mipmap","webgl_materials_texture_filtering",
    ["用镜像重复替代普通重复","Use mirrored repeat"]),
  extrusion: course("extrusion-bevel",
    ["轮廓挤出与倒角网格","Profile extrusion and bevel topology"],
    ["厚度不变。调倒角细分。","Hold extrusion depth fixed and vary bevel segments."],
    ["挤出沿轮廓铺侧面。倒角会插入额外边环。","Extrusion builds walls along the profile; beveling inserts additional edge loops."],
    [[["挤出深度","Extrusion depth"],.2,3,.05,1.2],[["倒角细分","Bevel segments"],1,8,1,3]],topic.draw,"webgl_geometry_extrude_shapes2",
    ["显示线框","Show wireframe"]),
  spatial: course("bvh-ray-traversal",
    ["三角网格的 BVH 射线遍历","BVH ray traversal through a triangle mesh"],
    ["移动射线。数访问的包围盒。","Move the ray and count the visited bounding boxes."],
    ["射线错过包围盒时。整组面片可跳过。","A missed box lets traversal skip an entire group of triangles."],
    [[["射线横坐标","Ray horizontal"],-3,3,.05,.45],[["射线纵坐标","Ray vertical"],-2,2,.05,.3]],topic.draw,
    "https://github.com/gkjohnson/three-mesh-bvh/tree/v0.9.17",["显示底层三角网格","Show the triangle mesh"]),
  viewFrustum: course("frustum-culling",
    ["视锥裁剪与真实提交量","Frustum culling and actual draw calls"],
    ["移动观察窗。比较可见物数。","Move the inspection window and compare visible object counts."],
    ["视锥排除完全在外的包围体。可减少绘制调用。","Frustum culling skips bounds outside the camera and can reduce draw calls."],
    [[["观察窗的横移","Camera lateral offset"],-5,5,.1,1.8],[["观察窗的视角","Camera field of view"],15,65,1,34]],topic.draw,"webgl_camera",
    ["停用视锥裁剪","Disable frustum culling"]),
} as const;

export const graphicsReuseIds = Object.values(graphicsReuseCatalog).map(lesson => lesson.id);
