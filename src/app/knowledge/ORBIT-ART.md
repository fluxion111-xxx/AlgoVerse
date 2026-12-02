# 课程展厅封面

摄影封面的路径、取景位置、文字、边框与反光颜色集中在 `coursePhotography.ts`。卡面文字和边框由展厅绘制。

| 课程 | 素材来源 | 用途 |
| --- | --- | --- |
| Python 程序设计 | 用户提供的第二张参考图，台灯与 CRT 终端。用户明确允许作为本项目正式封面 | 正式展厅 |
| 计算机组成原理 | 用户提供的第一张参考图，斜光下的晶圆与芯片。用户明确允许作为本项目正式封面 | 正式展厅 |
| 分布式系统 | 内置 ImageGen 独立生成的机列与侧窗工业场景 | 正式展厅 |
| 人工智能 | 内置 ImageGen 独立生成的机器视觉标定场景 | 正式展厅 |
| 计算机网络 | 内置 ImageGen 独立生成的光纤束与套筒近摄 | 正式展厅 |
| 软件工程 | 内置 ImageGen 独立生成的双人代码审查场景 | 正式展厅 |
| 数据结构与算法 | 内置 ImageGen 独立生成，穿孔卡分拣 | 正式展厅 |
| C 程序设计 | 内置 ImageGen 独立生成，内存芯片探测 | 正式展厅 |
| C++ 程序设计 | 内置 ImageGen 独立生成，机电控制器 | 正式展厅 |
| Java 程序设计 | 内置 ImageGen 独立生成，工程工作站 | 正式展厅 |
| 操作系统 | 内置 ImageGen 独立生成，大型机操作台 | 正式展厅 |
| 数据库原理 | 内置 ImageGen 独立生成，磁带存储磁头 | 正式展厅 |
| 编译原理 | 内置 ImageGen 独立生成，行式程序清单 | 正式展厅 |
| 机器学习 | 内置 ImageGen 独立生成，数据采集与标注 | 正式展厅 |
| 深度学习 | 内置 ImageGen 独立生成，计算加速器散热 | 正式展厅 |
| Web 前后端开发 | 内置 ImageGen 独立生成，跨屏调试 | 正式展厅 |
| Linux 系统 | 内置 ImageGen 独立生成，串口控制台 | 正式展厅 |
| 计算机安全 | 内置 ImageGen 独立生成，接触式智能卡 | 正式展厅 |
| 计算机图形学 | 内置 ImageGen 独立生成，矢量图形显示 | 正式展厅 |
| 云计算与虚拟化 | 内置 ImageGen 独立生成，数据大厅与风道 | 正式展厅 |

两张用户提供的照片按原色转为 WebP，作者及其他授权信息未提供。另外 18 张是逐张独立生成的摄影风格图像。正式入口 `/knowledge` 直接使用 `public/knowledge/orbit-photography/` 下的 20 张 WebP。

原版 20 张 WebP 封面保存在 `public/knowledge/orbit/`。当时用内置 ImageGen 生成两张接触表，每格按课程顺序切出并导出为 384 × 384 WebP。

展厅的连续轨道和景深参考了 [60fps 的 Plasma 环形动效](https://60fps.design/shots/plasma-flags-infinite-path-rotation-animation)。材质与空间动效参考 [MotionSites](https://motionsites.ai/)、[Recent 的海报合集](https://recent.design/) 和 [Awwwards 的展示案例](https://assets.awwwards.com/awards/gallery/2023/07/HOT-RIGHT-NOW-BOOK-2023.pdf#page=114)。

## ImageGen 使用的提示词

### 两张接触表的共同提示

> Generate a single production contact sheet to be sliced into ten independent editorial artworks for dark premium computing course covers. A precise 5-column by 2-row equal-cell grid from edge to edge, landscape ratio 5:2 or close. No gaps, dividers, frame, outlines or margins between cells. Each tile is an independent square with its own composition, no elements spilling across tile boundaries. ABSOLUTELY NO TYPE or numbers, no logos, no text. Every object fits its own square with a little negative space. High end design studio art direction, extreme detail photographic 3D artifact render, deep graphite paper-like black background on all tiles, hard raking ivory studio lights, brushed silver and smoked translucent amber glass, highly controlled subdued color different per tile, strong dark margins and deliberate texture. No purple, indigo or blue-violet. No generic cyberpunk or computer desks. Central bold singular sculptural subject in each tile, mostly upright, high clarity at thumbnail size. Bring out creamy off-white highlights, some warm beige/old gold and real materials. This is a texture atlas asset, not a website mockup. Exact row order left-to-right.

### 第一张

> Top row: (1) a fractured graphite sphere across exposed silver tree-branch and linked node structure for data structures, dramatic diagonal and three warm amber orbs; (2) two organically intertwined braided gold and obsidian cable coils for Python; (3) a black square microchip cut apart to reveal gleaming circuitry for C; (4) exploded prismatic brushed-chrome cube with 3 structural layers for C++; (5) amber smoke-like steam rising from a silver cylindrical vessel cross section for Java. Bottom row: (6) an exploded stack of monolithic black and silver kernel plates for operating systems; (7) fiber optic silver wire paths crossing through a glass sphere for networks; (8) ascending solid graphite cylindrical disk platter stacks and their mirror reflections for databases; (9) a giant black processor plate with glowing ivory exposed layered wafer for computer organization; (10) a ribbon of punched silver material folding into a geometric slit for compiler design.

### 第二张

> Top row: (1) an ivory biomorphic neural sculpture made of interlinked brushed-metal filaments for artificial intelligence; (2) graphite and warm ivory precision point cloud forming a surface above a golden calibration sphere for machine learning; (3) repeated silver translucent optical layers in a receding tunnel for deep learning; (4) a balanced sculpture of radically different tall and short aluminum modules journaled together with warm bronze for software engineering; (5) overlapping translucent black browser-window-like acrylic panes with ivory border reflections for web development. Bottom row: (6) tall matte black terminal instrument with glowing amber perforations but no letters for Linux; (7) a striking steel vault mechanism and ribbed metal iris closing around a faint orange glow for cybersecurity; (8) suspended network of several joined glass cubes with ivory light shimmering through for distributed systems; (9) a brushed-gold faceted polygon mesh folding into a reflective silver torus for computer graphics; (10) translucent white layered black glass forms suspended over silver data stacks for cloud and virtualization.
