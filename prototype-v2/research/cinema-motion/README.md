# 首页开源动效实测与组件复用

七个指定仓库均下载固定版本，在本机隔离 Chrome 1200 × 800 视口打开原版并实际操作。每例保存初始、运动中和结束状态。3DCarousel 额外点击标题打开预览并返回；ScrollBasedLayoutAnimations 滚到首个 gallery，再滚入形变段。

[实测接触表](observations/contact-sheet.jpg) · [逐例测量](observations/measurements.json) · [固定来源](sources.json) · [可复测脚本](experience.mjs)

脚本关闭外部广告、字体与分析请求。原版素材只位于本地研究目录。产品的代码、摄影和教材资料各有自己的许可记录。

| 固定项目与版本 | 读过的实际源码和已做的操作 | 选用与理由 |
| --- | --- | --- |
| [RevealSlideshow](https://github.com/codrops/RevealSlideshow/tree/36178f4efa6c172c2c48bb1cf4d0db30e3b2e22c) | js/demo.js 的 Slide.toggleRevealer、toggle、showTexts，以及 Slideshow.navigate。点击右侧预览后，遮板先穿过图片，题名与副标题由裁切盒滑入，中心图片缩放。active 从 Pastiche Skin 换为 Enfilade Trees。 | 参考遮板、题名分层的时序。成品标题与图片分别管理；该项目的完整 Slide 类没有引入。原示例脚本头标注 MIT，整套资源 README 同时列独立集成条款；照片为 Unsplash，旧 TweenMax 独立许可。 |
| [LiquidDistortion](https://github.com/codrops/LiquidDistortion/tree/d8f91ae96e4a0777385f4bb557b4484a0a22f550) | js/main.js 的 initPixi、loadPixiSprites、moveSlider 和 pointer 处理。点击 next，原版 canvas 位移纹理先扭曲当前画面，再交换图像、回落。 | **组件级适配**进入 dist/cinema/liquid.js，复用 PixiJS stage、slidesContainer、centered sprites、DisplacementFilter 与原版位移峰值→换图→回落次序。保留原 PixiJS 4.5.1 浏览器构建。把 document.body 挂载改为指定容器，增加 cover 适配、销毁、后台暂停、鼠标响应与减少动态效果。原 TweenMax 1.20.2 被本地标量 RAF 替代。原云图以本地生成的位移纹理替换。 |
| [3DCarousel](https://github.com/codrops/3DCarousel/tree/b18acdc8900f46302bf1601ace47eee87f418e1c) | js/index.js 的 scrollMotion、spin、activatePreviewFromCarousel 与返回；gridTransition.js 的 WebGL 预览。滚轮使 carousel 的 matrix3d 从正侧面转为斜向，惯性收敛；点击标题打开预览并返回。 | 首页需要突出能直接选择的学习对象。环形透视会同时遮住多个项目，在窄屏进一步降低辨识度，因此本轮不引入完整转盘。MIT 源码，示例照片含 Midjourney 生成内容；GSAP 独立许可。 |
| [SeamTransitions](https://github.com/codrops/SeamTransitions/tree/54ce5b6480b0502e0afa8781a6130b84638b77a3) | js/gl/Strip.js 的 WebGL2 画布、uTravel/uProgress/uVelocity；js/seams/ink.js 的纸面与摄影相接 GLSL。实际滚过首屏，能看到树冠照片沿有分枝的墨迹边缘与白面衔接。 | 参考分区边界参与运动的方式。原材质围绕森林、纸张、陶瓷等题材定制；本轮没有把这些原着色器搬到计算主题。核心源码 MIT，GSAP 和示例照片仍各有权利范围。 |
| [ElasticGridScroll](https://github.com/codrops/ElasticGridScroll/tree/40e474582ae72df26cd9d90b05d5b15fed423abd) | js/demo1/index.js 的 groupItemsByColumn、buildGrid、applyLagEffects 和重建清理。真实滚轮 660 px 后首列临时延后约 138 px，停止后回到 0。 | 本轮页面图片矩阵采用有边界的位移。完整 ScrollSmoother 与 normalizeScroll 会新增接管滚动的运行时，本轮保持已有页面滚动行为。MIT 源码，示例素材为生成图，GSAP 独立许可。 |
| [ScrollBasedLayoutAnimations](https://github.com/codrops/ScrollBasedLayoutAnimations/tree/729029a0f2c31e7c39e15d5c6433a0f4f2bac498) | js/index.js 的 triggerFlipOnScroll：先加 gallery--switch 捕获 Flip.getState，再还原和按 scroll scrub 插值。进入首图库并向下滚动，首个 gallery__item 横向位移约 -42.6 px。 | 用布局之间可逆插值组织首页知识资源。成品由已有 Motion scroll / animate 执行，沿用上一版已本地提供的运行时。当前组件实测与成品录像分别保存，不用测试页代替成品证据。MIT，含生成图与少量 Unsplash；产品未复制示例照片。 |
| [MotionTransitionEffect](https://github.com/codrops/MotionTransitionEffect/tree/b1d49d5acc0987a6fd3f94d2f5e0413a7cb96ebe) | js/demo.js 的图像克隆、伸缩和 titleLetters 错速。点击 Next，中间态图片 scaleX 2、scaleY .95、opacity .5，题名 Masupitami 切到 Waldorfian。 | 速度拉伸和残影适合瞬时换图，但会与已经采用的液态换图同时争夺注意力。本轮保留一种主换图动效。脚本头标注 MIT，README 另有整包集成条款；旧 TweenMax、charming、imagesLoaded 各自许可。 |

## 实际进入产品的文件

- dist/cinema/liquid.js 是首页的 WebGL 适配器，返回 {go(index), ready, dispose}。ready 结果为 webgl 或 static，容器的 data-liquid、data-liquid-index 和 data-liquid-progress 提供可检查状态。
- dist/cinema/vendor/pixi-4.5.1.min.js 原样保存 LiquidDistortion 附带的 PixiJS 运行时。MIT 完整许可证为 PIXI-LICENSE.txt。
- vendor/NOTICE.txt 列明组件改动及原资源的集成许可原文。LiquidDistortion 的主资源条款允许在个人或商业网站内集成或二次构建，同时限制原样整包售卖和独立插件再发布。当前作为智算万象首页组件使用，显式保留来源链接。
- 本轮没有将旧 TweenMax 1.20.2 打入产品。该文件头链接 GreenSock Standard License，不能简单视为 MIT。新 GSAP 原例运行文件仅用于本地研究，未引入产品运行链。
- 本轮不通过复制示例项目的整页导航、图片或演示文案来构建产品。

## 移植组件的运行结果

在同一隔离 Chrome 打开 probe，3 张本地摄影上传为真实 WebGL 纹理。初始 index 为 0；go(1) 中间 data-liquid-progress 约 .366，截图可见画面折射；结束后 index 为 1，进度为 1。减少动态效果时 go(2) 直接落在 index 2。指针进入偏右位置会移动位移图，离开则清除微弱位移。

[组件前后与中间态](observations/adapter-during.jpg) · [减少动态、静态回退探针](observations/adapter.json)

独立探针验证渲染和生命周期；首页完整成品的滚动、导航、响应式布局与录像由首页验收脚本另行检查。

## 复测

在仓库根目录执行：

```text
node prototype-v2/research/cinema-motion/experience.mjs prototype-v2/research/cinema-motion/repos
node prototype-v2/research/cinema-motion/experience.mjs prototype-v2/research/cinema-motion/repos --adapter-only
```

脚本只监听随机本地回环端口，创建临时 Chrome 配置，结束时关闭浏览器和服务。未执行仓库安装脚本。原版演示使用仓库现成浏览器文件。


## 异常与降级核对

七例运行均采集 Runtime.exceptionThrown，记录数各为 0。外部广告、字体及分析请求按研究配置主动拦截；这些网络请求没有作为产品依赖。无 WebGL 的探针在文档创建前禁用所有 WebGL 上下文，结果 ready=static、data-liquid=static，仍保留 1 张正常 img。相关结果在 observations/adapter.json。
