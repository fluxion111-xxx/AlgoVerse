# AlgoVerse 3D 首屏 · 第一阶段

## 实际使用

| 用途 | 资产或组件 | 许可证 |
| --- | --- | --- |
| 三维主板 | [Circuit Board · Benny Weimer](https://polyhaven.com/a/circuit_board) | [CC0 1.0](https://polyhaven.com/license) |
| 摄影棚光照 | [Studio Small 09 · Sergej Majboroda](https://polyhaven.com/a/studio_small_09) | [CC0 1.0](https://polyhaven.com/license) |
| 渲染与资产加载 | [Three.js GLTFLoader 示例](https://threejs.org/examples/webgl_loader_gltf.html)，HDRLoader、MeshoptDecoder | [MIT](../../public/home-licenses/three.txt) |
| 滚动控制 | [GSAP ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/) | [GSAP Standard License](https://gsap.com/standard-license/) |
| 首屏控件图标 | [Iconify 的 Lucide 图标](https://icon-sets.iconify.design/lucide/) | [ISC / Feather MIT](../../public/home-licenses/lucide.txt) |

主板沿用原作者的几何与贴图。从原网格分离散热组件，统一灰阶处理。GLB 使用 Meshopt 网格压缩和 WebP 纹理。桌面加载 2K 纹理，手机与低配置设备加载 1K 纹理。静态替代图来自同一场景的浏览器渲染，提供装配和拆解两种状态。

## 案例取舍

镜头在同一硬件上前进。参考 Apple 产品段落的观看节奏，以及 Exo Ape 的滚动场景衔接。[Apple MacBook Pro](https://www.apple.com/macbook-pro/) · [Exo Ape 录屏](https://www.landing.love/sites/exoape/)

查阅了 React Three Fiber 的渲染案例、Drei 的环境光示例、React Three Postprocessing 的效果演示、React Bits 的文字揭示，以及 Sketchfab 可下载的 CC Attribution 主板样例。首屏沿用项目现有 Three.js；渲染使用 PBR、摄影棚环境反射和阴影。[R3F Examples](https://r3f.docs.pmnd.rs/getting-started/examples) · [Drei Environment](https://drei.docs.pmnd.rs/staging/environment) · [Post Processing Demo](https://pmndrs.github.io/postprocessing/public/demo/) · [React Bits Blur Text](https://reactbits.dev/text-animations/blur-text) · [Sketchfab MotherBoard + Components](https://sketchfab.com/3d-models/motherboard-components-3bc94057328243d4b341a55f59160f8a)

## 浏览器验收

- 桌面 Chrome 1440 × 960。检查模型载入、鼠标视差、拆解和复原，以及滚动固定和视角推进。
- 手机尺寸 Chrome 390 × 844。检查首屏与拆解构图、减少动态效果，以及横向溢出。
- 禁用 WebGL 重跑拆解。检查装配图和拆解图切换。
- 交付范围为第一个硬件首屏。其余三个场景和首页下方区域等待首屏确认后推进。

[动效回放（Chrome 实际帧）](first-scene.webp) · [桌面首屏](desktop.png) · [散热器拆解](exploded.png) · [滚动视角](scrolled.png) · [手机首屏](mobile.png) · [无 WebGL](fallback.png)
