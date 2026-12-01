# 第三阶段资源库

资源库使用 PostgreSQL，数据库名为 `algoverse_resources` 。本地容器只监听 `127.0.0.1:35433` 。公开查询角色只能读取已启用版本的视图。来源、章节、附件和发布时间都来自实库。

## 首本教材

《简明 Python 教程（北师大修订版）》由 Swaroop C H 原著，漠伦翻译，余恒、吴仕超修订。固定到提交 `03b44fd872f5da363b52b12b07a4fd343e6fd90e` 。正文及仓库内教学图片按上游 CC BY-SA 4.0 声明保留授权，源码示例按 BSD 3-Clause 记录。保留原作者、译者、原书和修订版来源。版本更新前复核完整授权，尤其是第三方图片和软件截图。[固定源码](https://github.com/WuShichao/a-byte-of-python-bnu/tree/03b44fd872f5da363b52b12b07a4fd343e6fd90e) · [原书与授权](https://python.swaroopch.com/) · [北师大版](https://a-byte-of-python-bnu.gitbook.io/book/)

- 导入上游目录的 18 项，加上 10 篇序言与补充材料。保留全部 Markdown 原文、代码块，以及科学计算与绘图章节的公式和示例。
- 保存正文实际引用的 46 张仓库内图片、46 份 Python 示例和 46 份附带文本或数据。正文中一张第三方外图保留来源地址，经确认授权后才能镜像。阅读端可依据章节的 `images` 元数据提供原图外链。
- `programming` 和 `python` 标签来自这本教材的登记。标签随已启用资源变化。代码、实验和课程索引有各自的资源类型。后续教材须按其实际格式增加导入适配。

## 本地导入与核对

在仓库根目录运行 PowerShell。把上游内容取到 Git 忽略目录，导入时读取固定 commit 的 blob。仓库内的构建和安装程序无需运行。

`powershell
$revision = '03b44fd872f5da363b52b12b07a4fd343e6fd90e'
$source = '.algoverse-dev/resource-source-bnu'
git init --bare $source
git --git-dir=$source fetch --no-tags --depth=1 https://github.com/WuShichao/a-byte-of-python-bnu.git $revision
node scripts/resources.mjs db-up
node scripts/resources.mjs migrate
node scripts/resources.mjs preview bnu-python $source
`

人工核对预览中的章节清单、授权和内容摘要后，用该摘要导入暂存版本。重新执行同一导入可验证零增量。

`powershell
$hash = '0ffa94e813852f1413e5cbb307ca376de19a5b7d2124358a1b379fbc0fbb6e98'
node scripts/resources.mjs import bnu-python $source $hash
node scripts/resources.mjs diff bnu-python $revision none
node scripts/resources.mjs publish bnu-python $revision none
`

更新时用旧提交替代 `none` 比较文件及章节顺序。发布需要提供预期的当前提交。撤回首版用 `unpublish bnu-python <当前提交>` 。回滚新版用 `publish bnu-python <旧提交> <当前提交>` 。正文和附件记录保留，可重新启用。

## 只读接口

在运行 Next.js 的同一终端配置新库的只读角色。密码从本地受限文件读取。

`powershell
$settings = Get-Content -Raw -LiteralPath '.algoverse-dev/resources/settings.json' | ConvertFrom-Json
$env:ALGOVERSE_RESOURCE_READ_URL = 'postgresql://algoverse_resources_reader:' + $settings.readerPassword + '@127.0.0.1:35433/algoverse_resources'
node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3553
`

| 请求 | 返回 |
| --- | --- |
| `GET /api/resources?subject=python&kind=textbook` | 已启用的资源、章节数和动态标签 |
| `GET /api/resources?q=matplotlib` | 全文索引匹配的教材和章节，中文也支持连续词查找 |
| `GET /api/resources?source=bnu-python&chapter=12.matplotlib.md` | Markdown 原文、标题层级、图片引用和固定版本出处 |
| `GET /api/resources?source=bnu-python&file=programs/function1.py` | 配套代码文件及适用许可 |

接口交付原文与已审核的附件位置。`metadata.format` 标识 reStructuredText、LaTeX、Bookdown、PDF、Jekyll、D2LBook 或 Jupyter Book。首批 Markdown 资源沿用原数据。阅读组件应忽略原文里的 HTML，把已授权图片指向资源 API。代码块和教材内的数学原文保留原始字节。PDF 条目的 `chapterText` 标记检索文本，公式和图表从原版 PDF 阅读。

## 第二批教材

| 资源 | 固定提交与范围 | 正文、代码及图片 |
| --- | --- | --- |
| 开放数据结构，Java 版 | `9d22c44906dda2017b2ef0c762025bee644b58aa` · 英文 · 14 章，连同卷首共 17 份原文 | `COPYING` 将 `latex/` 与 `java/ods/` 列为 CC BY 2.5 Canada。导入 50 份 Java 源文件、96 份原始图稿与 4 份排版或参考文献文件。Sun 和 Apache 的测试目录、第三方排版包与 CC 标志图稿保留上游出处。多页 Ipe 图稿保留原始文件作为附件。 |
| rCore-Tutorial-Book 第三版 | `fe16ac12feea76333a6d189bbabf09594ff94cef` · 中文 · 103 份 Sphinx 目录原文，覆盖第 0 至第 9 章及附录 | 固定版仓库许可证为 GPL 3.0。保留正文中的 Rust、汇编代码与数学公式。入库 99 张仓库内教学图。34 张图保留固定出处，其中 26 张来自 MIT 许可的 `os-lectures` 子模块，另 8 张涉及截图或独立图源。 |
| 计算机网络：系统方法 | `ed40b37e5e5845ddc22671c231b57764753fb213` · 英文 · 第六版 `6.2-dev` 快照 · 77 份 Sphinx 目录原文 | 上游声明 CC BY 4.0，保留 Larry Peterson、Bruce Davie 和 Elsevier 2012 的署名与版权。正文、嵌入示例和 245 张原书插图保留这一许可。徽标和状态图使用上游链接。 |
| rCore-Tutorial-v3 教学内核与实验 | `c91bd3752b53ff48555aef4e3c7b8d5ddc8ee6e1` · `lab` | 独立实验仓库链接，许可 GPL 3.0。本站记录包含固定源码出处及授权，章节数为零。 |

数据结构与网络采用英文原版。中文算法候选《基本函数式算法》仍需确认针对完整正文的授权声明。计算机网络的中文候选仍需核对译文覆盖和再分发权利。[Open Data Structures 授权](https://github.com/patmorin/ods/blob/9d22c44906dda2017b2ef0c762025bee644b58aa/COPYING) · [rCore 教材授权](https://github.com/rcore-os/rCore-Tutorial-Book-v3/blob/fe16ac12feea76333a6d189bbabf09594ff94cef/LICENSE) · [网络教材授权](https://github.com/SystemsApproach/book/blob/ed40b37e5e5845ddc22671c231b57764753fb213/LICENSE) · [配套实验授权](https://github.com/rcore-os/rCore-Tutorial-v3/blob/c91bd3752b53ff48555aef4e3c7b8d5ddc8ee6e1/LICENSE)

新版沿用 `preview → import → publish` 。用 `sources.json` 中的 URL 和提交准备裸 Git 缓存。`preview` 对照上游目录生成章节清单，并给出每个入库附件的 SHA-256 与许可证。外链资产列在 `externalImages` 。启用后可用学科或类型过滤。中文搜索可试「短作业优先」，英文搜索可试 `mergesort` 或 `slow start` 。公式原文可从章节 API 读取。

## 第三批教材

| 资源 | 固定提交与范围 | 正文、代码及图片 |
| --- | --- | --- |
| 《数据库实用入门》0.1.2 中文对照版 | `fa7d8471c79e6bf911bbf174b9c0d87b5d724654` · 28 份目录原文，覆盖 SQL、数据建模、关系数据库理论及附录 | 原著和中文版本均标注 CC BY-SA 4.0。导入 75 张教材图和 5 份官方配套 SQL 脚本。封面摄影沿用原文的摄影者署名与来源链接。示例 SQL 和关系代数公式保留在原文中。 |
| 《计算机体系结构基础》第三版 | `dfc1ea3ffc22b5f09c51cc3af80b25c3ce6ccd6c` · 12 章及卷首、参考文献等共 21 份 R Markdown 原文 | 出版方和作者按 CC BY-NC 4.0 开放。导入 184 张原书插图、51 份 C / 汇编示例、67 份书内表格数据和参考文献附件。推荐序的手写签名保留固定来源链接。 |
| 东北大学《编译原理讲义》1.0 | `54d5e43172e3704ce32f94a5d986013311972f6d` · 9 章，含卷首和目录，共 11 个检索条目 | 完整版第 2 页声明 CC BY-NC 4.0。保留 222 页原始全集，以及原仓库的目录和各章 PDF，共 11 个 PDF 文件。嵌入代码、公式推导和图表随原 PDF 保留。封面缩略图无需另行复制。 |
| MiniOB 数据库内核实验 | `3259c37c8ddd8900ab045c8ce1fa1f5bf4d1e67d` · `lab` | 依木兰宽松许可证第 2 版记录固定仓库入口。该资源在实验筛选中可见，章节计数为零。 |

来源包括[数据库原著许可](https://runestone.academy/ns/books/published/practical_db/index.html)、[数据库中文版本](https://hellowac.github.io/practical_db_textbook-zh-cn/)、[组成原理固定版许可证](https://github.com/foxsen/archbase/blob/dfc1ea3ffc22b5f09c51cc3af80b25c3ce6ccd6c/LICENSE)、[编译讲义原版版权页](https://opensource.niutrans.com/complier-notes/pdf/compiler-notes.pdf#page=2)和[MiniOB 固定版许可证](https://github.com/oceanbase/miniob/blob/3259c37c8ddd8900ab045c8ce1fa1f5bf4d1e67d/License)。

Bookdown 导入读取原文、插图、源码和静态表格数据。安装脚本和 R 代码作为原文保留，无需运行。PDF 导入仅在维护端使用 `pypdf 6.21.4` 提取检索文本。若该版本位于专用 Python 中，设置 `ALGOVERSE_RESOURCE_PDF_PYTHON` 为对应解释器的绝对路径。原始 PDF 以附件返回。PDF 文本提取会丢失部分数学排版，应以原 PDF 为准。

两种 CC BY-NC 教材的本地验收需要在 Next.js 开发进程显式设置 `ALGOVERSE_RESOURCE_NONCOMMERCIAL_PREVIEW=true` ，然后使用本机回环地址。默认目录、学科列表、详情和文件下载均排除这两套受限教材。书目详情提供上游署名、原始授权和固定提交。

## 第四批教材

| 资源与固定提交 | 章节原文与附件 | 授权证据 |
| --- | --- | --- |
| UC Berkeley CS 188《Introduction to Artificial Intelligence》 · 英文 · `601034bdb8ff393400f9ef3b54b1d26b5568d445` | 74 份原文，覆盖 10 个主题及卷首。113 张原书教学图，8 个图像来源引用。伪代码随正文保存。 | 教材卷首声明 CC BY-SA 4.0。保留章节对 AIMA 的鸣谢。涉及游戏素材、许可范围不明的图片和许可徽章走上游链接。 [固定版声明](https://github.com/BerkeleyAI/textbook/blob/601034bdb8ff393400f9ef3b54b1d26b5568d445/index.md#license) |
| Inria《Machine learning in Python with scikit-learn》 · 英文 · `d114e31fdd6ed7d456f5f776e4c406d928e2679b` | 222 份原文，含 Markdown 教学单元、Jupytext 教学代码、练习、答案和原稿引用的幻灯片。153 张教学图，24 个图像来源引用。 | 教材、原创教学图和教学代码使用 CC BY 4.0。保留含第三方素材的 API 图、照片、标识及外部插画的来源。PCA 小结目录项解析到同一提交的实际文件。 [固定版许可](https://github.com/INRIA/scikit-learn-mooc/blob/d114e31fdd6ed7d456f5f776e4c406d928e2679b/LICENSE) · [插图致谢](https://github.com/INRIA/scikit-learn-mooc/blob/d114e31fdd6ed7d456f5f776e4c406d928e2679b/jupyter-book/appendix/acknowledgement.md) |
| 《动手学深度学习》2.0.0 中文版 · `e6b18ccea71451a55fcd861d7b96fddf2587b09a` | 141 份原文，含前言、16 章及参考文献，112 张教学图，72 个图像来源引用。书内各框架示例、公式、推导和 BibTeX 原样保存。 | 中文项目声明正文和原创图使用 CC BY-SA 4.0，书内代码使用 MIT-0。项目根目录 Apache 2.0 另行核对。厂商图片、截图、数据样本及授权范围无法确认的组合图走固定上游链接。 [固定版项目声明](https://github.com/d2l-ai/d2l-zh/blob/e6b18ccea71451a55fcd861d7b96fddf2587b09a/config.ini) · [仓库许可](https://github.com/d2l-ai/d2l-zh/blob/e6b18ccea71451a55fcd861d7b96fddf2587b09a/LICENSE) |

Inria 配套数据独立登记许可和署名。原样保存 3 份 Palmer Penguins CSV（CC0 1.0）、Bike rides（CC BY 4.0）和 UCI Blood Transfusion（CC BY 4.0），共 5 份。源课程目录文件和数据授权说明共 3 份，随资源保留。其他数据和深度学习教材引用的外部数据、权重以来源地址和授权状态登记。`metadata.datasets` 给出数据出处、授权和实际镜像路径。 [Inria 数据清单](https://github.com/INRIA/scikit-learn-mooc/blob/d114e31fdd6ed7d456f5f776e4c406d928e2679b/datasets/README.md) · [Palmer Penguins](https://allisonhorst.github.io/palmerpenguins/) · [UCI 数据许可](https://doi.org/10.24432/C5GS39)

| 资源 | 类型与固定来源 |
| --- | --- |
| AIMA Python 教学 Notebook | `notebook` · MIT · [f4cac52c8d01411e4989d35c932c7e06fec684ae](https://github.com/aimacode/aima-python/tree/f4cac52c8d01411e4989d35c932c7e06fec684ae/notebooks) |
| Datawhale 西瓜书代码实战 | `lab` · MIT · [9e240b434aa7cf38737c2590527b4d860b2f067c](https://github.com/datawhalechina/machine-learning-toy-code/tree/9e240b434aa7cf38737c2590527b4d860b2f067c) |
| Datawhale 人工智能学习路线 V3.0 | `index` · Apache 2.0 · [9f1bb7ae547e90280388573f7e96130cb29fe461](https://github.com/datawhalechina/ai-learning-roadmap/blob/9f1bb7ae547e90280388573f7e96130cb29fe461/curriculum-v3.0.md) |

三条配套资源均登记固定入口及许可，章节数为零。教材、示例、插图和数据许可的固定版证据汇总在 [sources.json](sources.json)。教材正文和附件以 SHA-256 核验。检索可试 `heuristic`、`cross-validation` 和「自注意力」。Notebook 可用 `kind=notebook` 筛选。

## 第五批教材

| 教材 | 固定版本与覆盖范围 | 正文、代码和图片授权 |
| --- | --- | --- |
| SE-EDU《Software Engineering for Self-Directed Learners》 | `1d7cd9550bde20d2587a5541f1493bd79472dd9c` · 英文 · 957 份原文单元，含 MarkBind 小节、练习、案例和被引用的原稿 | 2024 年底快照的致谢页明示 MIT。保留原始 Markdown 与嵌入示例。入库 20 张自制工程示意图，另 277 个图片出处走上游。 [固定版授权](https://github.com/se-edu/se-book/blob/1d7cd9550bde20d2587a5541f1493bd79472dd9c/about/acknowledgements.md) |
| 赫尔辛基大学《全栈公开课》 | `9c24482abcf387699d0f36bcdff5811dbe2ce5a7` · 简体中文 Part 0–13 · 73 份原稿，含一份旧版 Redux 归档 | 正文、书内代码和 2 张自制时序图按 CC BY-NC-SA 3.0 登记，另 466 个图片出处走上游。课程明确标注非商业授权，因此按本地预览模式验收。 [固定版授权](https://github.com/fullstack-hy2020/fullstack-hy2020.github.io/blob/9c24482abcf387699d0f36bcdff5811dbe2ce5a7/LICENSE) · [中文版版权说明](https://fullstackopen.com/zh/) |
| Linux Journey：Linux 系统课程 | `1b3c5217a0c37ad60573f673a3f792c49a10d566` · 简体中文 · 22 门课程、186 份原课时，完整覆盖上游基础、进阶和网络三条路径 | 正文和书内命令示例适用 CC BY-SA 4.0。保留 22 份课程元数据及一张按独立 CC BY 3.0 授权的照片。Unix 时间轴保留出处。 [固定版授权](https://github.com/labex-labs/linuxjourney/blob/1b3c5217a0c37ad60573f673a3f792c49a10d566/README.md#license-and-usage) · [照片授权](https://commons.wikimedia.org/wiki/File:Lc3_2018_(263682303)_(cropped).jpeg) |

全栈公开课的 JSON 代码示例随正文保存。大学演示应用、课程的独立样例仓库、国家和天气数据在 `metadata.datasets` 逐项登记来源和授权状态，数据响应及外部数据文件走上游。软件工程教材和所选 Linux 路径的示例输入、测试用例和终端输出保留在原稿中。 [全栈课程配套样例版本](https://github.com/fullstack-hy2020/misc/tree/c91e6bcdf575483897b8855bbb148bdc3f7db56e) · [天气数据许可](https://openweathermap.org/guide#licensing)

| 配套条目 | 类型及固定出处 |
| --- | --- |
| SE-EDU AddressBook Level 3 | `project` · MIT · [Java 教学项目](https://github.com/se-edu/addressbook-level3/tree/56d1ffbb9cc8df72b97c112fcfdd0cac635652db) |
| Linux Upskill Challenge | `lab` · CC BY 4.0 · [Linux 服务器管理实训](https://github.com/livialima/linuxupskillchallenge/tree/fc9ed4f08ee315541292d8f5aa9f515832668f40/docs) |
| 计算机自学指南 | `index` · 自编内容 MIT · [中文课程索引](https://github.com/PKUFlyingPig/cs-self-learning/tree/2c591834a1e4101e2e7579dc7f49bdeb4a6153a2/docs) |

配套条目登记为固定链接，章节数为零。`kind=project` 可筛选项目。`client-server`、「Node.js 与 Express」和「文件权限」分别命中三套教材。全栈公开课的检索、详情与文件读取在本机非商业预览中验收。默认 API 排除这套教材。

## 第六批教材

| 方向及教材 | 固定版本与覆盖范围 | 授权与入库边界 |
| --- | --- | --- |
| 计算机安全 · Microsoft Security 101《网络安全入门》 | `b0a31ff7ebb9983d24bcdc6a38a4d008e6e89d0c` · 简体中文 · 导读和八个防御性安全模块，共 33 份原稿 | 上游仓库授权 CC0 1.0。保留 3 张课程教学图，57 个其他图片引用保留原出处。无独立代码包或数据集。简中稿由上游使用 Co-op Translator 发布，保留每篇自带的译文说明和英文固定版出处。 [固定版许可](https://github.com/microsoft/Security-101/blob/b0a31ff7ebb9983d24bcdc6a38a4d008e6e89d0c/LICENSE) · [中文导读](https://github.com/microsoft/Security-101/blob/b0a31ff7ebb9983d24bcdc6a38a4d008e6e89d0c/translations/zh/README.md) |
| 分布式系统 · 剑桥大学《Distributed Systems》 | `b8167ac35e3f529b851460dfc0feacc9e2436c92` · 英文 · 一份含八章的完整 LaTeX 讲义和一份监督课习题原稿 | Martin Kleppmann 声明 CC BY-SA 4.0。正文、证明、题解和 TikZ 图随原稿保留。镜像 6 份示例源码、6 份课程 JSON 样例和 6 份 LaTeX 或参考文献辅助文件。25 个独立图片来源及石英时钟表格保留固定出处。 [固定版声明](https://github.com/ept/dist-sys/blob/b8167ac35e3f529b851460dfc0feacc9e2436c92/README.md) |
| 计算机图形学 ·《Ray Tracing in One Weekend》三部曲 | `0ab7db4c08fe23f23c0d9d30fed166c83cefed91` · v4.0.2 · 英文 · 三卷 Markdeep/TeX 原稿及致谢 | 发布页与 `COPYING.txt` 明示 CC0 1.0。保留公式、推导、102 张教学图和 56 份作者示例源码。第三方工具库走各自上游。来源未明的地球纹理及两张使用该纹理的输出图保留固定出处。 [固定发行版](https://github.com/RayTracing/raytracing.github.io/releases/tag/v4.0.2) · [固定版许可](https://github.com/RayTracing/raytracing.github.io/blob/0ab7db4c08fe23f23c0d9d30fed166c83cefed91/COPYING.txt) |

中文分布式系统候选多为字幕、笔记或课程索引。图形学译本的再分发授权或公开 GitHub 原稿尚未核准。本批以剑桥大学讲义和光追三部曲的英文原稿覆盖这两个方向。

| 配套资源 | 类型与固定来源 |
| --- | --- |
| TinyKV 键值存储四阶段实验 | `lab` · Apache 2.0 · [固定实验说明](https://github.com/talent-plan/tinykv/tree/cf7ed8da34fea520c7e2f909e23bd5c27414961a/doc) |
| RenderHelp 软件渲染管线 | `project` · 代码 MIT · 第三方模型和纹理沿用原出处 · [固定项目](https://github.com/skywind3000/RenderHelp/tree/4e710272c04e3d12e1f2f89dc86b7b13cde84e1b) |
| 南京大学 Disalg 分布式系统学习入门 | `index` · GPL 3.0，外链资源沿用各自授权 · [固定索引](https://github.com/Disalg-ICS-NJU/distributed-system-learning/blob/7d28443df5ca9baf20fe1586a58384e6ca2199ff/README.md) |

三个配套条目登记为固定链接，章节数为零。LaTeX 和 Markdeep 以原稿形式写入 PostgreSQL，并通过 JSON 返回。检索可试「零信任」、`Raft` 和 `Monte Carlo`。各文件的授权、来源和哈希随预览及附件记录保存。

## 第七批教材

| 中文资源 | 固定版本与入库内容 | 正文、代码、图片及数据授权 |
| --- | --- | --- |
| 《Docker 从入门到实践》 | v1.9.3 · `1c4e0538d82b6eec25ddcd58377bb32e63141ef7` · 21 章，连同卷首和附录共 195 份 Markdown 原稿。附原目录、24 份教学代码或配置及 1 张 Linux 架构图。 | 全书许可为 CC BY-NC-SA 4.0。内嵌示例、配置和输出随原稿保存。42 个其他图像引用保留上游出处。第三方示例工程、运行镜像和独立安装镜像保留来源。正文和附件仅在本机非商业预览可用。 [固定版目录](https://github.com/yeasy/docker_practice/blob/1c4e0538d82b6eec25ddcd58377bb32e63141ef7/SUMMARY.md) · [固定版许可](https://github.com/yeasy/docker_practice/blob/1c4e0538d82b6eec25ddcd58377bb32e63141ef7/README.md#许可证) |
| openEuler《虚拟化用户指南》 | 24.03 LTS · `340da04d8508f0470f13ddbada77f75dc0282267` · 17 份完整指南原稿，覆盖 KVM、虚拟机管理、热迁移、设备和资源管理。附 4 张教学图。 | 固定提交文档许可为 CC BY-SA 4.0。命令、XML、原始输出和演算随原稿保存。两种提示图标保留固定出处，外部 ISO 和读者生成的 QCOW2 单独登记。GitHub 镜像版本较早，本批使用官方 AtomGit 原稿。 [官方文档](https://docs.openeuler.org/zh/docs/24.03_LTS/docs/Virtualization/virtualization.html) · [固定版许可](https://atomgit.com/openeuler/docs-centralized/blob/340da04d8508f0470f13ddbada77f75dc0282267/LICENSE) |

| 配套资源 | 类型、许可与固定入口 |
| --- | --- |
| Kubernetes The Hard Way | `lab` · Apache 2.0 · [集群安装实验](https://github.com/kelseyhightower/kubernetes-the-hard-way/tree/52eb26dad1a3e9e8083a899bc854421eb4842a73/docs) |
| KubeVirt | `project` · Apache 2.0 · [Kubernetes 虚拟机项目](https://github.com/kubevirt/kubevirt/tree/60d89bbb488092cde93198494eb50860f0e537b8) |
| Awesome Cloud Native | `index` · 自编索引 CC0 1.0 · [云原生资源索引](https://github.com/rootsongjc/awesome-cloud-native/blob/020c39c1ed68336536ed24a4c3c7371e2d938fde/README.md) |

三个配套条目为固定链接，章节数为零。使用 `subject=cloud-computing` 筛选本批资源。检索可试「热迁移」和本机非商业预览中的「多阶段构建」。预检记录逐项给出正文、代码与图片的 SHA-256。配套数据的出处和分发范围记录在 `metadata.datasets`。

## 第八批教材

| 教材 | 固定版本与覆盖范围 | 正文、代码、图片及数据授权 |
| --- | --- | --- |
| 网道《C 语言教程》 | `96e02b1bfb98243703f4dced594f6893bda5565d` · 简中 · 39 份正式目录原稿，覆盖语法、指针、内存管理、多文件编程和标准库。 | Git 快照 `package.json` 声明 CC BY-SA 4.0，作者在线版页面标注 CC BY-SA 3.0。按 Git 原稿许可保留正文、内嵌例程与原目录。正式目录无独立代码包、图片或数据集。3 份未编入正式目录的头文件草稿留在上游。 [Git 固定版许可](https://github.com/wangdoc/clang-tutorial/blob/96e02b1bfb98243703f4dced594f6893bda5565d/package.json) · [作者在线版](https://wangdoc.com/clang/) |
| 《现代 C++ 系统教程》卷一 | `e31d2bde4ce73278f7d7fd6e36e5d100e872bcb0` · 简中 · 第 0 至第 12 章 C++ 主线，共 66 份原稿，涵盖语法、面向对象、模板、STL、异常和内存模型。 | 正文、30 份 C++ 示例和 10 张 Draw.io 教学图均按 MIT 保存。VS Code 截图、软件依赖与另列的 C 语言补充教程走原仓库。该卷 C++ 主线无独立数据集。 [固定版许可](https://github.com/Awesome-Embedded-Learning-Studio/Tutorial_AwesomeModernCPP/blob/e31d2bde4ce73278f7d7fd6e36e5d100e872bcb0/LICENSE) · [卷一目录](https://github.com/Awesome-Embedded-Learning-Studio/Tutorial_AwesomeModernCPP/blob/e31d2bde4ce73278f7d7fd6e36e5d100e872bcb0/documents/vol1-fundamentals/index.md) |
| 欧长坤《现代 C++ 教程》 | `b7933b7bc7695415e6d2b9d5da7305e8cc72f495` · 简中 · C++11 至 C++26 快照，12 章及序言、附录，共 16 份原稿。 | 正文、原目录和 3 张图按 CC BY-NC-ND 4.0 原样保存。109 份代码、习题解答和构建示例适用 MIT。徽标使用原链接。示例输入随原稿或配套代码保留。整条教材按本机非商业预览验收。 [固定版正文许可](https://github.com/changkun/modern-cpp-tutorial/blob/b7933b7bc7695415e6d2b9d5da7305e8cc72f495/README-zh-cn.md#许可) · [固定版代码许可](https://github.com/changkun/modern-cpp-tutorial/blob/b7933b7bc7695415e6d2b9d5da7305e8cc72f495/LICENSE) |
| 《Think Java》第二版 | `da9e97f02b9bd71aaf4277dcbe6e07b06d4620f6` · v7.1.1 · 英文 · 卷首、第 0 至第 17 章及附录 A–D，共 23 份 LaTeX 原稿。 | 作者版权页声明 CC BY-NC-SA 4.0。保留正文、27 份同仓示例或解答、53 张原创教学图、2 份 `.cells` 样例和 1 份 LaTeX 辅助文件。旧解答 `MickeySoln.java` 按文件头记录 GPL 3.0。涉及第三方素材的 11 个图片引用保留原出处。本机非商业预览可查。 [固定版本](https://github.com/ChrisMayfield/ThinkJava2/tree/v7.1.1) · [作者许可](https://greenteapress.com/wp/think-java-2e/) |

目前核对的 Java 中文候选尚缺覆盖完整正文的明确再分发许可，因此使用作者发布的英文原稿。Java 配套数据按内容登记。生命游戏的空网格和滑翔机样例保存原文件，Pulsar 图样说明、Oxymoron 扑克牌素材和公有领域笑脸图保留固定出处。CPU 照片遵循 Andrew Dunn 的 CC BY-SA 2.0，内存照片沿用原书出处。 [配套资源授权与版本清单](sources.json) · [CPU 图像许可](https://commons.wikimedia.org/wiki/File:Intel_80486DX2_top.jpg)

| 配套资源 | 类型、许可与固定入口 |
| --- | --- |
| Exercism C 编程练习 | `lab` · MIT · [练习与测试](https://github.com/exercism/c/tree/fd2897b353504d778f308a88ab0244f8ede8e582/exercises) |
| Java Design Patterns | `project` · MIT · [简中项目入口](https://github.com/iluwatar/java-design-patterns/blob/4cabb204f240240bea319605a5ffa46ded728001/localization/zh/README.md) |
| Awesome C++ | `index` · 自编索引 MIT · [资源链接清单](https://github.com/fffaraz/awesome-cpp/blob/486cbf79e7ead4478bd1132c9fbaf40b4f0df350/README.md) |
| Think Java 第二版配套代码 | `code` · 作者代码 MIT · [示例与练习骨架](https://github.com/ChrisMayfield/ThinkJavaCode2/blob/a15b84d85862d0e3236fc0fe8655526a340b1856/README.md) |

四个配套条目登记为固定链接，章节数为零。按 `c-programming`、`cpp-programming`、`java` 学科标签查找。检索可试「内存管理」「虚函数」、`std::ranges` 和 `inheritance`，后两项命中的现代 C++ 与 Java 教材需启用本机非商业预览。Draw.io 原始图稿和 PDF 矢量图可通过只读附件接口获取。

## 知识中心接入时的验收记录

本机数据库验收覆盖 40 条已发布记录、2,333 份正文或检索文本、1,903 个附件与 27 个学科标签。发布指针、题名、类型、授权和固定提交与白名单一致。原稿和附件逐文件比对 PostgreSQL 与固定 Git 原稿的 SHA-256。PDF 检索文本校验数据库哈希，原版 PDF 校验 Git 哈希。22 套教材逐套用术语验证章节命中。

| 可见范围 | 资源 | 学科标签 | 完整教材 |
| --- | ---: | ---: | ---: |
| 默认请求 | 34 | 24 | 16 |
| 本机非商业预览 | 40 | 27 | 22 |

按全库实际类型统计，教材 22 套、实验 7 项、索引 5 项、项目 4 项、Notebook 1 项、代码 1 项。计算机组成原理、编译原理及 Web 开发的完整教材适用非商业许可。Web 开发的独立索引在默认目录可查。

正式主站使用 `/knowledge`。资源筛选与数量来自只读接口。接口支持可选 `page` 和 `size`，并返回本次匹配总数 `total`、当前授权范围资源数 `catalog_total`，以及学科与类型计数。目录和章节共用访问限制。开发环境须显式打开非商业预览，且请求主机须为回环地址。

知识中心支持 Markdown、常用 TeX 公式、代码及已审阅的位图。LaTeX、reStructuredText、Markdeep 和 Jupytext 脚本按原稿提供。PDF 教材提供固定原版文件及检索文本。教材的原始版本、许可与附件来源可在详情查看。知识中心的「学习记录」可返回既有学习进度。

页面沿用电影风原型的炭黑、冷银和少量香槟色。资源筛选与列表的留白参考 One Page Love 的筛选区与结果层级。封面沿用原型中 Star Zhang 的拆解硬盘摄影，适用 Pexels 许可。 [版式参考](https://onepagelove.com/inspiration) · [摄影出处](https://www.pexels.com/photo/disassembled-hard-drive-components-on-black-background-37454689/) · [Pexels 许可](https://www.pexels.com/license/)

## 站内学习整改

当前统计、原 34 项实测表和逐本阅读地址见 [内容验收](CONTENT-AUDIT.md)。`sources.json` 审核固定原稿。`courses.json` 管理课程与教材、练习和现有引擎的关联。正式目录查询同时要求发布版本、可见许可、课程关联和实际教学正文。索引留在维护侧。旧 AIMA 等地址通过资源库别名读取新版。

先运行资源库的 `migrate`，再按固定 Git 快照进行 `preview → import → publish`。新增教学内容发布后，运行 `node scripts/resources.mjs sync-courses`。这一步同步课程关系、顺序和别名。使用 `node scripts/resources.mjs render-chapters <Pandoc 3.9 可执行文件的绝对路径>`，在沙箱模式中生成 LaTeX、RST、HTML 及指定教材的 Markdown 阅读排版。原稿和源哈希保留，投影按原稿的版本与路径保存。知识中心运行时只查只读资源库，无需安装 Pandoc。

Notebook 只导入审阅通过的原始单元。源码、JSON 和测试文件由站内阅读器展示。编程练习按原始题面、配套文件及已接入的运行能力呈现。课程主流程使用站内受控路由与附件。原始版权和链接放在阅读页下方。

## 中文阅读版

简中译文作为独立阅读投影保存到 `algoverse_resources`。投影绑定来源、固定提交、原稿路径和 SHA-256。读者可在同一页切换英文原文。全文检索覆盖原文和译文。来源区列出作者、原许可和翻译来源。非商业教材的译文也受本机预览限制。

各课程的实测章节数、站内入口和授权限制见 [中文阅读版验收](CHINESE-EDITION-AUDIT.md)。

`chinese-editions.json` 列出获准翻译的教材。`chinese-review.json` 保存与固定原稿对应的校对。版权原文、图片文件、数学公式和代码单元沿用原版。正文导入时校验 Markdown 里的代码、公式和链接。无法安全还原的 TeX 片段留在原文。

生成或更新译文时，先运行 `node scripts/resources.mjs migrate`，再运行 `node scripts/resources.mjs export-chinese <来源 ID> <工作目录>/<来源 ID>.input.json`。离线脚本 `scripts/resource-translate-zh.py` 接收工作目录、CTranslate2 权重目录、SentencePiece 分词模型目录及来源 ID。最后用 `node scripts/resources.mjs import-chinese <来源 ID> <工作目录>/<来源 ID>.output.json` 写入资源库。导入前可审阅生成的 JSON。浏览器和服务端读取译文无需翻译模型。

本次离线生成用 CTranslate2 4.8.0、SentencePiece 0.2.1、OpenCC Python 0.1.7，以及 OPUS-MT 英译中 2020-07-17 权重。原始权重 ZIP 的 SHA-256 为 `ab90e5583fa3ec46d8c5c50f106cbd65221978cd052c7e2059981439325ae24b`。使用 `MarianConverter` 从 ZIP 中的 `.npz` 和共享 `.vocab.yml` 转为 INT8，原 ZIP 中的 `source.spm` 和 `target.spm` 用于分词。 [固定模型资料](https://huggingface.co/Helsinki-NLP/opus-mt-en-zh/blob/408d9bc410a388e1d9aef112a2daba955b945255/README.md)

## 教学展示版

- `teaching-catalog.json` 记录固定提交内的标题校订、目录页和附录归类。被归并的小节仍可用原地址打开。
- `reading-edits.json` 记录原稿哈希、改动前后的对应文本和原因。段落或授权发生变化时，旧修改失效。原稿与代码单元保留。
- `teaching-fallbacks.json` 记录语义失真的段落和 Notebook 文本单元。读取时同时校验原文与译文哈希，匹配后展示已校译的中文或对齐的原文。
- `reading-review-progress.json` 保存人工核对记录。每条记录绑定教材版本、章节和原文指纹。源稿有变动时，扫描会将该章标回待核对。

用现有教材只读账号生成逐章清单。

```powershell
node --env-file=.env.development.local scripts/audit-reading-progress.mjs
```

报告写入 `.algoverse-dev/knowledge-review/reading-progress.json`。其中记录语言候选、模板和公式问题、章节锚点、配图和附件清单。`source-checked` 表示已对照整章原文。`partial-source-checked` 表示有明确核对过的内容，其余正文仍待检查。语言自动统计用于安排校译，中文段落数量不能代替校译验收。
- `computer-terms.json` 是离线翻译和既有中文阅读版共用的术语表。旧译名按教材范围校正，避开代码、公式和链接目标。
- `reading-figures.json` 记录展示版配图的固定版本、原文件哈希、署名和独立许可证。图像文件随阅读器提供，教材数据库内的原始图片引用保留。
- `teaching-references.json` 补齐旧 MarkBind 导入遗漏的原版延伸资料和操作示例。文件对应固定提交和 SHA-256。新版导入从固定 Git 快照读取这些引用。
- 导入预览会列出主题归并、补回的引用及待审核章节。README、简短文字、技术讨论和外链需要结合用途判断。译文导出保护模板变量，模板标记和常见软件名称都属于校对范围。
- 如需复核整库，可运行 `node --env-file=.env.development.local scripts/audit-textbook-quality.mjs <报告路径>`。审计通过只读账户校验版本、授权、逐段位置和改动涉及的链接。
