# 原型资源目录

资源目录包含五条人工核对的索引。中文标题、摘要与阅读提示由智算万象编写。每个条目给出原文地址，固定版本条目还记有对应的源码地址。两项本地实验通过稳定 ID 与这些条目关联。

| 条目 | 版本与作者 | 导读与实验 |
| --- | --- | --- |
| [归并排序概念](https://opendsa-server.cs.vt.edu/OpenDSA/Books/CS3/html/Mergesort.html) | OpenDSA，Cliff Shaffer，`bfdd194` | 教材讨论分治与合并。平台导读引出相等键的先后顺序，对应 `merge`。 |
| [归并排序实现](https://opendsa-server.cs.vt.edu/OpenDSA/Books/CS3/html/MergesortImpl.html) | OpenDSA，Cliff Shaffer，`bfdd194` | 从链表、数组两种结构理解移动记录的代价，对应 `merge`。 |
| [CS3 课程目录](https://opendsa-server.cs.vt.edu/OpenDSA/Books/CS3/html/index.html) | OpenDSA，`bfdd194` | 固定版课程配置包含上述两个模块，链接指向出版方维护的在线目录。 |
| [SELECT 的筛选顺序](https://sqlite.org/lang_select.html#where_clause_filtering_) | SQLite 官方在线规范 | 第 2.3 节解释外连接中 ON 和 WHERE 之间的差异，对应 `join`。资源类型为外链参考。 |
| [sql.js 执行入口](https://github.com/sql-js/sql.js/blob/v1.17.0/src/api.js) | sql.js 贡献者，`v1.17.0` | 核查 `Database.prototype.exec` 对查询的执行与结果封装，对应 `join`。 |

2026-11-29 核查时，两章教材的固定版本源码、课程配置、许可文件和三个在线阅读入口均可访问。教材的 RST 元数据给出章节作者和 MIT 许可。上游在线教材可能更新，原型通过 `sourceUrl` 保留固定提交。程序另带 sql.js 的 MIT 许可证。SQLite 规范在原型中提供原文链接。注册表中的照片用于站内视觉，不属于原作插图。 [OpenDSA 固定版本](https://github.com/OpenDSA/OpenDSA/tree/bfdd194c912598cfa0f3d4df4eb514329c7d519d) · [教材许可](https://raw.githubusercontent.com/OpenDSA/OpenDSA/bfdd194c912598cfa0f3d4df4eb514329c7d519d/MIT-license.txt) · [课程配置](https://github.com/OpenDSA/OpenDSA/blob/bfdd194c912598cfa0f3d4df4eb514329c7d519d/config/CS3.json) · [sql.js 许可](https://github.com/sql-js/sql.js/blob/v1.17.0/LICENSE)

## 新来源如何加入

在 `dist/resources.js` 新增独立 ID，填写资源类型、作者、原始 URL、版本、许可、平台导读以及多选标签。读取端按目录生成条目。实验关联填写适配器 ID，纯阅读条目可填写 `null`。同一标签可跨项目、课程和实验使用。正式导入时应保留原作、译文和平台导读的版本，单独审核每项第三方资产。

## 设计参考

用户提供的视频是主要视觉依据。已通过 FFmpeg 解码全片 932 帧。[逐帧数据与画面拆解](research/video/README.md)列出时间点及拍屏限制。[开源案例实测](research/motion/README.md)记录四个 Codrops 项目的实际运行结果与复用范围。辅助参考采用 landing.love 的 Stripe Press 案例，借鉴其 Showcase 段落里滚动展示与换页动作的区分。[案例与动效分段](https://www.landing.love/sites/stripe-press/)
