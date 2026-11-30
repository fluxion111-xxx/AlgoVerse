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
