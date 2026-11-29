# 原片复播与上游实测

本轮从用户给定的原 HEVC 文件重新解码 932 帧。视频轨为 1280 × 720，30 fps，31.066667 秒。SHA-256 为 `b09c00a6a1ddda9d1573c38bbb2a429270ce44b502cb67577c1dbff5f9aa65eb`。逐帧区域亮度、相机补偿后的变化及帧时间见 [frames.csv](frames/frames.csv)。同时在独立 Chrome 以 1× 实时播放。该 Chrome 对原 HEVC 的视频轨报告 0 帧，因此复播使用同一原片的完整 H.264 转码。播放器正常到达片尾且全程无跳转，总帧计数 932，浏览器报告丢 8 帧，帧回调采到 925 次；约 0.24 秒处有一次缓冲。逐帧观察包括 FFmpeg 解出的全部帧。[播放日志](video.json)

| 原片秒数 | 连续画面所见 | 对本轮界面的作用 |
| --- | --- | --- |
| 0–2.50 | 细导航、左标题、带折边的右侧大图停留可读。 | 品牌和搜索稳定；照片切换局限在媒体区。 |
| 2.50–3.00 | 标题与照片一起上移，亮面区从底边接入。 | 使用原生滚动，只在照片内部加有界视差。 |
| 3.00–8.70 | 暗摄影与亮面表单并排。3–4 秒细丝局部收束，两次滚动间有阅读停顿。 | 让表单、筛选保持静稳。 |
| 8.70–14.40 | 宽标题、细栏、横幅依次进入，取景从宽到窄。 | 知识馆聚拢课程媒体，实验区展示实际可运行数据。 |
| 14.40–18.00 | 文字与网格停住，页脚右侧丝线仍然改变。 | 局部低对比背景独立绘制。 |
| 18.00–20.50 | 场景迅速切入多个首屏，右图很快出现。 | 摄影切换露出新图时保持空间连续。 |
| 20.50–22.67 | 左标题和右图内的窄缩略栏基本稳定。 | 轮播提供四个可选择的摄影主题与可暂停进度。视频无法证明原例自动播放。 |
| 22.67–24.03 | f680 仍是缩略栏；f681 已换构图，f682 能辨认新建筑。 | 路由转场尽快露出新内容。屏幕录像无法确定原站的导航实现。 |
| 24.17–24.83 | 标题三行分别从裁切边缘出现，右图基本静止。 | 标题随页面首次呈现。自动轮播只改变图与图注。 |
| 25.67–31.03 | 连续快速滚动中依次出现图片、亮带与页尾；右侧丝线跨越明暗边界。 | 控制各段的视觉重心，滚动与背景分层响应。 |

与运动边缘重影相比，稳定的缩略栏和错开的标题行更能帮助定位。摄屏同时包含手持抖动、曝光和刷新变化。视频不能可靠建立指针位置与液态形变的因果关系。[连续入场](frames/detail-text-crop.jpg) · [切换的相邻帧](frames/detail-gallery-to-hero.jpg) · [全片半秒序列](frames/half-seconds.jpg)

## 原项目运行

三个固定版本在本机 Chrome 原始演示页面运行。本轮使用可信鼠标移入/移出、鼠标单击和滚轮，验证遮罩与列表响应；液体案例触发上游“下一张”控件。原例依赖限研究目录。浏览器记录零未捕获运行时异常。[测量数据](upstream.json) · [实际浏览器画面](upstream-strip.jpg) · [复跑脚本](rerun.mjs)

| 上游 | 具体复用边界与实测 |
| --- | --- |
| [RevealSlideshow 源码](https://github.com/codrops/RevealSlideshow/blob/36178f4efa6c172c2c48bb1cf4d0db30e3b2e22c/js/demo.js#L125-L142) | `Slide.toggleRevealer` 用两个相反方向的平移完成遮盖与揭示，`Slideshow.navigate` 只在遮盖后交换内容。本次原演示的遮罩纵向位置为 +800、+211、+4、−162、−772、−800 px；第四次测量已换场景。可将 hide→swap→show 适配到原有路由渲染，时长按产品阅读需要缩短。 |
| [RevealSlideshow 悬停](https://github.com/codrops/RevealSlideshow/blob/36178f4efa6c172c2c48bb1cf4d0db30e3b2e22c/js/demo.js#L38-L60) | 当前项的 Explore 控件接收鼠标移入/移出时作用于同一张关联照片；浏览器中取到 1.100→1.155→1.100，中间值取自约 650 ms。可给键盘 focus-visible 同样的视觉反馈。 |
| [LiquidDistortion](https://github.com/codrops/LiquidDistortion/tree/d8f91ae96e4a0777385f4bb557b4484a0a22f550) | 本机渲染一个 Pixi canvas；点击后，主体纹理先扩张，后进入海星场景。起点与中间截图像素平均绝对差 8.91/255，中间与结束差 100.68/255。当前原型已有合成器，可将新增状态机绑定到同一实例；上游纹理和摄影无需复制。 |
| [ScrollBasedLayoutAnimations](https://github.com/codrops/ScrollBasedLayoutAnimations/tree/729029a0f2c31e7c39e15d5c6433a0f4f2bac498) | 原演示用 Flip/ScrollTrigger 让布局在滚动下连续插值。1200 × 800 视口的 660 px 滚轮信号使首个媒体对象从 0 横移到 −4.61、−16.23、−42.38 px。现有本地 Motion 支持同类进度映射。 |

RevealSlideshow 的 `demo.js` 文件头写明 Copyright 2018 Codrops / MIT。两套较早的摄影演示 README 允许在个人或商业网站内集成，并限制整套原样分发或独立插件化。ScrollBasedLayoutAnimations 的仓库许可证采用 MIT。上游第三方依赖和摄影不自动获得相同授权。产品可只采用需要的逻辑，附署名与本地许可证。[Reveal 条款](https://github.com/codrops/RevealSlideshow/tree/36178f4efa6c172c2c48bb1cf4d0db30e3b2e22c#license) · [Liquid 条款](https://github.com/codrops/LiquidDistortion/tree/d8f91ae96e4a0777385f4bb557b4484a0a22f550#license)

同文档哈希跳转可在原有渲染提交的前后衔接遮罩。跨文档跳转若使用浏览器 View Transitions，需要两个同源文档共同启用，完整回退仍应能通过原链接进入。动作减少偏好应直接呈现终态。Landing Love 的 Gallery & Sliders、Page Transition 分类还帮助区分画廊局部动作和整页动作的作用范围。[Chrome 文档](https://developer.chrome.com/docs/web-platform/view-transitions/cross-document) · [Landing Love](https://www.landing.love/)
