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

接口交付原文与已审核的附件位置。`metadata.format` 标识 reStructuredText 或 LaTeX。首批 Markdown 资源沿用原数据。阅读组件应忽略原文里的 HTML，把已授权图片指向资源 API。代码块和教材内的数学原文保留原始字节。阅读界面留在知识中心接线阶段。

## 第二批教材

| 资源 | 固定提交与范围 | 正文、代码及图片 |
| --- | --- | --- |
| 开放数据结构，Java 版 | `9d22c44906dda2017b2ef0c762025bee644b58aa` · 英文 · 14 章，连同卷首共 17 份原文 | `COPYING` 将 `latex/` 与 `java/ods/` 列为 CC BY 2.5 Canada。导入 50 份 Java 源文件、96 份原始图稿与 4 份排版或参考文献文件。Sun 和 Apache 的测试目录、第三方排版包与 CC 标志图稿保留上游出处。多页 Ipe 图稿保留原始文件作为附件。 |
| rCore-Tutorial-Book 第三版 | `fe16ac12feea76333a6d189bbabf09594ff94cef` · 中文 · 103 份 Sphinx 目录原文，覆盖第 0 至第 9 章及附录 | 固定版仓库许可证为 GPL 3.0。保留正文中的 Rust、汇编代码与数学公式。入库 99 张仓库内教学图。34 张图保留固定出处，其中 26 张来自 MIT 许可的 `os-lectures` 子模块，另 8 张涉及截图或独立图源。 |
| 计算机网络：系统方法 | `ed40b37e5e5845ddc22671c231b57764753fb213` · 英文 · 第六版 `6.2-dev` 快照 · 77 份 Sphinx 目录原文 | 上游声明 CC BY 4.0，保留 Larry Peterson、Bruce Davie 和 Elsevier 2012 的署名与版权。正文、嵌入示例和 245 张原书插图保留这一许可。徽标和状态图使用上游链接。 |
| rCore-Tutorial-v3 教学内核与实验 | `c91bd3752b53ff48555aef4e3c7b8d5ddc8ee6e1` · `lab` | 独立实验仓库链接，许可 GPL 3.0。本站记录包含固定源码出处及授权，章节数为零。 |

数据结构与网络采用英文原版。中文算法候选《基本函数式算法》仍需确认针对完整正文的授权声明。计算机网络的中文候选仍需核对译文覆盖和再分发权利。[Open Data Structures 授权](https://github.com/patmorin/ods/blob/9d22c44906dda2017b2ef0c762025bee644b58aa/COPYING) · [rCore 教材授权](https://github.com/rcore-os/rCore-Tutorial-Book-v3/blob/fe16ac12feea76333a6d189bbabf09594ff94cef/LICENSE) · [网络教材授权](https://github.com/SystemsApproach/book/blob/ed40b37e5e5845ddc22671c231b57764753fb213/LICENSE) · [配套实验授权](https://github.com/rcore-os/rCore-Tutorial-v3/blob/c91bd3752b53ff48555aef4e3c7b8d5ddc8ee6e1/LICENSE)

新版沿用 `preview → import → publish` 。用 `sources.json` 中的 URL 和提交准备裸 Git 缓存。`preview` 对照上游目录生成章节清单，并给出每个入库附件的 SHA-256 与许可证。外链资产列在 `externalImages` 。启用后可用学科或类型过滤。中文搜索可试「短作业优先」，英文搜索可试 `mergesort` 或 `slow start` 。公式原文可从章节 API 读取。
