# 智算万象 · 探索首页预览

从项目根目录运行 `npm run dev`，打开[独立预览](http://localhost:3000/explore-preview)。本阶段交付首屏与实验展廊，正式首页的入口仍在 `/`。

## 观看与操作

首屏的「开始学习」进入知识中心，「探索实验」进入实验中心。左下角可直达实验展廊。桌面纵向滚动会推动展廊横向移动。手机可横向滑动，方向按钮和键盘也能切换展项。每个展项有两组条件和一个对应工作台入口。

| 展项 | 画面依据 | 可比较的条件 |
| --- | --- | --- |
| 克莱因曲面 | 原工作台的参数曲面构建器。三角网格用于投影、顶视图及面积求和，面积单位为模型单位的平方 | 展开 98% 或 62% |
| 异或的决策边界 | `trainXor` 的 31 × 31 个预测值。圆与方分别标记正、负类留出样本 | 相同初值、样本、学习率和 120 轮训练，切换 Tanh 或线性隐藏层 |
| 二叉树的访问顺序 | 遍历引擎返回的节点编号、访问顺序与栈记录 | 同一棵树的先序与中序 |
| TCP 拥塞窗口 | 项目简化 Reno 引擎的逐个 ACK 记录。实线为当前实验，虚线为对照，纵轴为 MSS | 快速重传或超时重传 |

## 实际使用的组件和素材

| 项目 | 在预览里的用途 | 许可 |
| --- | --- | --- |
| [Three.js](https://threejs.org/examples/webgl_marchingcubes.html) | MarchingCubes 从周期标量场提取曲面。MeshPhysicalMaterial、HDRLoader 和形变目标承担材质、环境反射与曲面演化；ParametricGeometry 来自原图形实验 | [MIT](../../public/home-licenses/three.txt) |
| [React Three Fiber](https://github.com/pmndrs/react-three-fiber) | Canvas 管理 WebGL，useFrame 同步镜头、视差、切片和曲面形变 | [MIT](../../public/home-licenses/react-three-fiber.txt) |
| [GSAP ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/) | 滚动位置驱动镜头与展廊，同步原生滚动、展项选择和缩放 | [GSAP Standard License](https://gsap.com/standard-license/) |
| [TensorFlow Playground](https://github.com/tensorflow/playground) | 项目已有的前向传播、反向传播和权重更新实现，用于异或实验 | [Apache 2.0](../../public/professional/training-lab/LICENSE) |
| [Lucide via Iconify](https://icon-sets.iconify.design/lucide/) | 方向、暂停及工作台入口图标 | [图标 ISC / Feather MIT](../../public/home-licenses/lucide.txt) · [Iconify React MIT](../../public/home-preview/iconify-license.txt) |
| [Poly Haven · Studio Small 09](https://polyhaven.com/a/studio_small_09) | Sergej Majboroda 的摄影棚 HDRI。预览复用本地环境贴图 | [CC0](https://polyhaven.com/license) |

Gyroid 的图案、等值截面和三维网格来自数学采样。两张 WebP 替代图取自同一场景在 Chrome 的实际渲染。展廊中的数据、曲面和图表均在本地计算。

## 参考的运行案例

- 查看了 Giats 的项目入口、滚动节奏，以及 Landing Love 的 Exo Ape 案例。预览把镜头退场和横向展廊接在同一次原生滚动中。[Giats](https://giats.me/) · [Exo Ape](https://www.landing.love/sites/exoape/)
- 查看了 React Bits 的文字入场、Drei Lightformer 的棚拍布光和 React Three Fiber 的交互示例。预览使用双行遮罩揭示和单一场景环境光。[React Bits Blur Text](https://reactbits.dev/text-animations/blur-text) · [Drei Lightformer](https://drei.docs.pmnd.rs/staging/lightformer) · [R3F Examples](https://r3f.docs.pmnd.rs/getting-started/examples)
- 对照了 Lenis 的平滑滚动与 GSAP 的滚动进度实现。这里直接使用浏览器纵向滚动和手机横向滚动。[Lenis Demo](https://lenis.darkroom.engineering/) · [ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/)

## 浏览器验收

[桌面首屏](desktop-hero.png) · [手机视口首屏](mobile-hero.png) · [实际运行回放](walkthrough.webp) · [关闭 WebGL 并开启减少动态效果](reduced-no-webgl.png)

| 展项 | 桌面截图 | 手机视口截图 |
| --- | --- | --- |
| 曲面重建与训练 | [查看](desktop-gallery-1.png) | [查看](mobile-gallery-1.png) |
| 异或分类 | [查看](desktop-gallery-2.png) | [查看](mobile-gallery-2.png) |
| 树的遍历 | [查看](desktop-gallery-3.png) | [查看](mobile-gallery-3.png) |
| TCP 窗口 | [查看](desktop-gallery-4.png) | [查看](mobile-gallery-4.png) |

桌面使用 Chrome 的 Direct3D 11 渲染后端和 NVIDIA GeForce RTX 5060 Laptop GPU。手机截图来自同一浏览器的 390 × 844 视口。关闭 WebGL 后，首屏使用纵向或横向替代图，展廊的计算与参数切换仍可使用。可查阅[桌面验收记录](desktop-check.json)和[手机视口验收记录](mobile-check.json)。

