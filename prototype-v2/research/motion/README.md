# 编辑式动效实测

本地 Chrome 在 1200 × 800 视口打开四个固定版本的原始示例。示例由本机静态服务提供，各示例使用仓库内附带的脚本和图片。外部广告和字体请求在测试中关闭。记录包括起始状态、滚轮或点击后的状态，以及详情返回操作。截图只供本地研究对照。产品页面使用本项目署名的 Pexels 摄影。

[四组操作画面](observations/contact-sheet.jpg) · [原始测量记录](observations/measurements.json) · [测试脚本](experience.mjs)

适配器另经 Chrome 独立探针验证。桌面滚动 475 px 后，图片缩放从 1.150 变为 1.074，裁切左上角从 10% / 6% 移至约 3.39% / 2.03%。切换减少动态效果后，实测 transform 和 clip-path 均复位为 none。390 px 宽视口使用自然布局，内容未横向溢出。点击详情后，目标图对应同一过渡名。这组记录属于隔离的组件测试。 [适配器测量](observations/adapter.json)

| 项目与核验版本 | 实际体验 | 产品处理与权利范围 |
| --- | --- | --- |
| [ScrollAnimationsGrid](https://github.com/codrops/ScrollAnimationsGrid/tree/21f75c6e3b9361ddf70af5275c718a0e0ecd6cb6) | Demo 1 在图像离开视口时以底角为原点收缩。首图起始约 114 × 143 px，滚过 630 px 后缩到零。页面有 43 个滚动触发器。 | 参考逐图触发和视口进度驱动，将缩至零的效果改为轻量缩放和裁切展开。示例代码 MIT，附带照片来自 Unsplash，GSAP、ScrollTrigger、Lenis 各自采用其产品许可。 |
| [ScrollBasedLayoutAnimations](https://github.com/codrops/ScrollBasedLayoutAnimations/tree/729029a0f2c31e7c39e15d5c6433a0f4f2bac498) | 标题之后进入吸附画廊，图片从散落位置聚成结构。实测 9 个 pin spacer。第一幅图在滚动到约 2302 px 时出现约 -89 px 横向位移。源码先记录目标版式，再由 Flip 和 ScrollTrigger 插值。 | 原样复用其 MIT 图像解码工具。产品用 CSS sticky 固定展项，用 Motion 驱动单幅真实照片的景深和裁切。示例素材含生成图与 Unsplash 摄影，各自独立于源码授权。 |
| [ImageToContent](https://github.com/codrops/ImageToContent/tree/b4bbdc7b1809e56ee129ac296c5dcf1849a00c2d) | 点击 Andesite 封面后，主图进入阅读区，题名和介绍移至右侧。已确认详情打开，点击返回后回到封面。源码移动同一个图片元素，再调用 Flip。 | 产品把来源图及题名分别映射到详情页同名的 View Transition 快照。减少动态效果时保留普通页面切换。示例代码 MIT，原图来自 Unsplash。 |
| [SmoothScrollingImageEffects](https://github.com/codrops/SmoothScrollingImageEffects/tree/7b033df4710b4254b9a5347af5b95d5a538b3ac0) | Demo 1 的图和文字以不同速度移动。首图缩放从约 1.167 变为 1.394，滚动距离为 630 px。自有 RAF 对前一帧和目标值进行插值。 | 仅参考图文错速，保留系统滚动。脚本 demo.js 标注 MIT，整套资源 README 另列整包转售和重新分发限制。照片作者为 Frankie Cordoba。 |
| [Motion](https://github.com/motiondivision/motion) 12.43.0 | 采用当前仓库已有发行包中的浏览器独立构建。官网展示以目标元素的起止偏移直接绑定动画进度。 [scroll 接口](https://motion.dev/docs/scroll) | 实际引入本地 MIT 发行文件及许可证，只在带图像动效且允许动画的页面加载。核心依赖与原站锁文件一致。 |

## 落地文件

- `dist/gallery-motion.js` 使用 Motion 的 animate 和 scroll 驱动图片、题名，并管理详情过渡名称。原型已有的路由 View Transition 完成旧画面与新画面的衔接。
- `dist/vendor/motion-gallery/decode-gallery.js` 源自固定提交的 `ScrollBasedLayoutAnimations/js/utils.js`。复用其图片解码和错误处理。进入视图时只预解码带动效的非懒加载图片。
- `dist/vendor/motion-gallery/gallery.css` 定义桌面吸附、手机自然布局以及图像和题名的过渡时长。工具函数、Motion 浏览器包和许可证同目录保存。
- `observations/` 保存原版示例的前后截图与实测值。原型静态服务只发布 `dist/`。

复测时，先准备表中四个固定版本的本地检出，按仓库名置于同一个目录。用 `node prototype-v2/research/motion/experience.mjs <示例总目录>` 执行。Chrome 默认取 Windows 安装目录，也可用 `CHROME_EXE` 指定。脚本启动临时浏览器配置和回环静态服务，结束时关闭两者。
