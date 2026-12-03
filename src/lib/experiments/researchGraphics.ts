import type { GraphicsText } from "./advancedGraphics";
import { graphicsReuseCatalog } from "./graphicsReuseCases";
import { secondGraphics } from "./secondRoundGraphics";
import {finalGraphics} from "./finalGraphics";
import {capstoneGraphics} from "./capstoneGraphics";

type Slider = readonly [GraphicsText, number, number, number, number];
export type ResearchLesson = {
  id: string; topicIds: readonly string[]; title: GraphicsText; task: GraphicsText; principle: GraphicsText;
  sliders: readonly [Slider, Slider]; toggle?: GraphicsText; timeline?: boolean; example: string;
};

export const researchGraphics = {
  ...graphicsReuseCatalog,
  ...secondGraphics,
  ...finalGraphics,
  ...capstoneGraphics,
  decal: {
    id:"render-projected-decal", topicIds:["orthographic-versus-perspective","gpu-draw-call-index-contract"],
    title:["曲面贴花与投影裁剪","Surface decals and projector clipping"],
    task:["转动投影器，调节投影框。观察边界和实际生成的网格。","Rotate and resize the projector, then inspect clipped edges and the generated mesh."],
    principle:["贴花将三角形裁剪到投影盒。裁剪后生成新网格及纹理坐标。","The decal clips triangles to the projector box, creating new geometry and texture coordinates."],
    sliders:[[["沿曲面的方位 (°)","Surface azimuth (°)"],-100,100,2,0],[["投影框宽度","Projector width"],.55,2.5,.05,1.4]],
    toggle:["显示投影盒并查看网格","Show the projector and decal mesh"], example:"webgl_decals",
  },
  path: {
    id:"render-path-convergence", topicIds:["shadow-ray-segment","lambert-cosine-normal"],
    title:["路径追踪与间接光","Path tracing and indirect light"],
    task:["保存低采样画面。提高采样，再看墙面的串色。","Pin a low-sample frame. Increase samples and inspect color bleeding."],
    principle:["每帧累积随机光路。反弹次数影响间接光，采样数控制噪声。","Random light paths accumulate over successive frames. Bounces affect indirect light; samples control noise."],
    sliders:[[["最大反弹","Max bounces"],1,6,1,3],[["采样上限","Sample budget"],2,32,2,8]],
    toggle:["提高内部渲染分辨率","Increase internal resolution"], example:"https://github.com/gkjohnson/three-gpu-pathtracer/tree/v0.0.28",
  },
  occlusion: {
    id:"render-ssao-contact", topicIds:["depth-buffer-visibility","gpu-depth-overlap-regression"],
    title:["屏幕空间环境光遮蔽","Screen-space ambient occlusion"],
    task:["查看柱脚和墙缝。调整半径，再比较遮蔽通道。","Inspect column bases and corners. Change the radius and isolate the occlusion pass."],
    principle:["深度和法线描述屏幕邻域。被附近几何包围的位置更暗。屏幕外物体不参与采样。","Depth and normals describe screen neighbors. Nearby geometry darkens enclosed points; hidden off-screen objects are absent."],
    sliders:[[["采样半径","Kernel radius"],1,32,1,10],[["最大深度差","Max depth delta"],.015,.25,.005,.09]],
    toggle:["只看遮蔽通道","Show occlusion only"], example:"webgl_postprocessing_ssao",
  },
  focus: {
    id:"render-focal-plane", topicIds:["orthographic-versus-perspective","depth-buffer-visibility"],
    title:["景深与焦平面","Depth of field and focal plane"],
    task:["从前标靶移焦到后标靶。保持镜头位置不变。","Rack focus from the front target to the rear without moving the camera."],
    principle:["用深度估计离焦量。倍率越大，焦平面之外的模糊越明显。","The depth buffer estimates defocus; stronger aperture exaggerates blur away from the focal plane."],
    sliders:[[["对焦距离","Focus distance"],5,19,.1,10],[["离焦倍率","Blur strength"],0,.038,.001,.022]],
    toggle:["关闭景深","Bypass depth of field"], example:"webgl_postprocessing_dof",
  },
  ssr: {
    id:"render-ssr-screen-reflection", topicIds:["depth-buffer-visibility","pbr-ibl-lod-rotation"],
    title:["屏幕空间反射与画外缺失","Screen-space reflections and off-screen loss"],
    task:["拖动相机，让灯柱离开画面。观察地面的倒影。","Orbit until a column leaves the frame. Observe what the floor can still reflect."],
    principle:["沿反射方向查屏幕深度。画外或被挡住的颜色无法从当前帧取样。","The reflected ray searches screen depth. Off-screen and occluded colors cannot be sampled from the current frame."],
    sliders:[[["反射距离","Ray distance"],.6,16,.1,9],[["厚度容差","Thickness tolerance"],.025,.5,.005,.12]],
    toggle:["只看反射通道","Show reflections only"], example:"webgl_postprocessing_ssr",
  },
  antialias: {
    id:"render-antialias-methods", topicIds:["raster-pixel-center-coverage","image-downsample-aliasing"],
    title:["抗锯齿对比：无、FXAA、SSAA","Antialiasing: none, FXAA and SSAA"],
    task:["固定斜栏杆。逐项切换算法，比较细边与提交开销。","Keep the fence fixed and compare edge quality and draw cost across methods."],
    principle:["FXAA 在成图中找边缘。SSAA 抖动相机并重绘，能对亚像素覆盖做平均。","FXAA filters edges after rendering. SSAA redraws with jittered samples and averages subpixel coverage."],
    sliders:[[["算法 (0 无 / 1 FXAA / 2 SSAA)","Method (0 none / 1 FXAA / 2 SSAA)"],0,2,1,0],[["SSAA 采样指数","SSAA sample exponent"],1,3,1,2]],
    example:"webgl_postprocessing_ssaa",
  },
  lod: {
    id:"render-lod-switching", topicIds:["gpu-draw-call-index-contract","orthographic-versus-perspective"],
    title:["LOD 层级与网格预算","LOD switching and mesh budgets"],
    task:["移动镜头，记录切换的距离与三角形数。","Dolly the camera and record switch distances and triangles."],
    principle:["按相机距离选网格。远景用少量三角形保留轮廓。读数来自当前绘制。","Distance selects the mesh. Distant objects retain their silhouettes with fewer triangles. The readout comes from the current draw."],
    sliders:[[["镜头距离","Camera distance"],6,38,.5,14],[["LOD 切换尺度","Switch distance scale"],.5,1.8,.05,1]],
    toggle:["全部使用最高细节","Force highest detail"], example:"webgl_lod",
  },
  iso: {
    id:"render-marching-isosurface", topicIds:["triangle-barycentric-interpolation","gpu-draw-call-index-contract"],
    title:["Marching Cubes 等值面重建","Marching Cubes isosurface reconstruction"],
    task:["改变阈值。看连通面何时断开，再调采样格数。","Vary the isovalue to split the surface, then change the grid resolution."],
    principle:["八角采样决定立方体的切面。阈值改变表面，网格分辨率改变重建精度。","Eight corner samples determine how each cube is cut. Isovalue changes the surface while grid size governs precision."],
    sliders:[[["等值阈值","Isovalue"],30,145,1,66],[["每轴采样数","Grid resolution"],16,42,2,28]],
    toggle:["查看重建线框","Show reconstructed wireframe"], example:"webgl_marchingcubes",
  },
  compute: {
    id:"render-gpu-particle-fields", topicIds:["lag-constant-velocity-pos-model","gpu-readback-fbo-diagnostic"],
    title:["GPU 粒子状态与力场","GPU particle state and force fields"],
    task:["调整旋流。暂停并比较两种粒子规模。","Change the swirl, then pause and compare two population sizes."],
    principle:["位置和速度存在反馈纹理中。片元更新状态，顶点从纹理读取坐标。","Ping-pong textures store position and velocity. Fragments integrate state; vertices read the new coordinates."],
    sliders:[[["旋流强度","Swirl strength"],0,3,.05,1.2],[["纹理边长","Grid side"],32,96,32,64]],
    toggle:["关闭速度阻尼","Disable velocity damping"], timeline:true, example:"webgl_gpgpu_birds",
  },
  cloud: {
    id:"render-cloud-transmittance", topicIds:["shadow-ray-segment","lambert-cosine-normal"],
    title:["体积云的采样与透射","Volumetric clouds and transmittance"],
    task:["降低采样数，找层带。提高密度，观察透射下降。","Lower steps to reveal bands. Increase density to reduce transmitted light."],
    principle:["沿视线积分三维密度。密度决定光被吸收多少。光照遮挡用沿太阳方向的样本估计。","March along each ray through the density field. Density determines absorption, and light-direction samples estimate attenuation."],
    sliders:[[["密度","Density"],.3,3,.05,1.25],[["步数上限","Ray steps"],12,72,4,36]],
    toggle:["跳过光照遮挡估计","Disable light attenuation"], example:"webgl_volume_cloud",
  },
  fluid: {
    id:"render-fluid-projection", topicIds:["gpu-readback-fbo-diagnostic"],
    title:["GPU 流体与压力投影","GPU fluids and pressure projection"],
    task:["播放染料流动。把压力迭代设为零，比较散度。","Play the dye flow. Set pressure iterations to zero and compare divergence."],
    principle:["先推进速度和染料。解压力，再减压力梯度，减小速度散度。", "Advect velocity and dye, solve pressure, then subtract its gradient to reduce velocity divergence."],
    sliders:[[["压力迭代","Pressure iterations"],0,28,1,12],[["网格边长","Grid resolution"],48,128,16,64]],
    toggle:["显示速度散度","Show velocity divergence"], timeline:true, example:"https://github.com/PavelDoGreat/WebGL-Fluid-Simulation",
  },
} as const satisfies Record<string, ResearchLesson>;

export type ResearchMode = keyof typeof researchGraphics;
export const researchCatalog: Readonly<Record<ResearchMode, ResearchLesson>> = researchGraphics;
