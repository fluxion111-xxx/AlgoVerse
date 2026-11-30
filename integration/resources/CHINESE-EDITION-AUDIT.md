# 知识中心中文阅读版验收

## 主站

本地启动器沿用已撤下的 `/learning-path` 导航做校验，误判已经启动的主站并结束进程。校验现使用 `/knowledge` 与实验中心入口。Next.js 也曾把回环主机间的跳转变成相对地址，导致首页循环跳转。统一登录的本地开发模式现保留绝对跳转地址。

主站继续使用原有启动器和原容器。PostgreSQL 资源库连接通过。首页、知识中心、认证状态、助教和实验中心入口均返回 HTTP 200。 [主站首页](http://127.0.0.1:3000/) · [课程目录](http://127.0.0.1:3000/knowledge)

## 已入库的中文内容

只统计含中文阅读正文的资源。PostgreSQL 统计为 10 门课程、11 项资源、1,264 个章节或教学单元、52,156 段已入库译文。中文阅读投影合计 5,645,392 字节，包含原样保留的代码和公式。章节数按固定原稿文件计，剑桥分布式系统的一份原稿包含多个教学章。人工智能课程关联两份资源。默认目录可读 9 门课程的译文，Think Java 的第 10 门沿用显式本机非商业预览。

| 资源 | 中文正文单元 / 原稿单元 | 许可 | 阅读入口 |
| --- | ---: | --- | --- |
| AIMA Python 笔记 | 13 / 13 | MIT | [阅读](http://127.0.0.1:3000/knowledge?source=aima-python-lessons) |
| 伯克利人工智能导论 | 74 / 74 | CC BY-SA 4.0 | [阅读](http://127.0.0.1:3000/knowledge?source=berkeley-cs188) |
| 剑桥分布式系统 | 2 / 2 | CC BY-SA 4.0 | [阅读](http://127.0.0.1:3000/knowledge?source=cambridge-distributed-systems) |
| Exercism C 练习 | 6 / 6 | MIT | [阅读](http://127.0.0.1:3000/knowledge?source=exercism-c-lessons) |
| Linux 技能实训 | 23 / 23 | CC BY 4.0 | [阅读](http://127.0.0.1:3000/knowledge?source=linux-upskill-lessons) |
| 开放数据结构 Java 版 | 16 / 17 | CC BY 2.5 CA | [阅读](http://127.0.0.1:3000/knowledge?source=open-data-structures-java) |
| 一个周末学光线追踪 | 4 / 4 | CC0 1.0 | [阅读](http://127.0.0.1:3000/knowledge?source=ray-tracing-in-one-weekend) |
| 软件工程自学教程 | 807 / 957 | MIT | [阅读](http://127.0.0.1:3000/knowledge?source=se-edu-software-engineering) |
| scikit-learn 机器学习 | 219 / 222 | CC BY 4.0 | [阅读](http://127.0.0.1:3000/knowledge?source=sklearn-mooc) |
| 计算机网络：系统方法 | 77 / 77 | CC BY 4.0 | [阅读](http://127.0.0.1:3000/knowledge?source=systems-approach-networks) |
| Think Java 第二版 | 23 / 23 | CC BY-NC-SA 4.0 | 显式本机非商业预览 |

正文译文持久化在独立教学 PostgreSQL。原文和译文均可检索。同页可切换英文原文。作者、原许可和固定提交可从来源区查看。常用术语首次出现时提供中英对照。AIMA 的 809 个 Markdown 单元中有 804 个进入中文投影，另外 5 个未提取到可翻译段落。719 个非空代码单元与原稿逐个一致。课程译文采用离线机译和局部校对，仍需逐句人工审校。

## 保留的英文与授权限制

- 独立英文代码保留原样，包括 Think Java 的 97 份 Java 示例。软件工程的 150 个无独立译文条目主要是源代码、MarkBind 引用和组件，包含 JavaDoc、AsciiDoc、IntelliJ IDEA 等工具名。
- 《开放数据结构》的 `latex/ods.tex` 是 LaTeX 总入口和编译命令。机器学习课程还有三页外部视频入口，分别用于管道可视化、参数调优和课程总结。这些入口不计入中文正文单元。已译资料中的部分 TeX 宏、引文和无法安全还原的句段也保留原文。
- 欧长坤《现代 C++ 教程》正文适用 CC BY-NC-ND 4.0，授权不覆盖分发译本。站内沿用作者原来的简中版本及本机预览范围。 [许可原文](https://creativecommons.org/licenses/by-nc-nd/4.0/)
- AIMA 商业教材与权属未明确的第三方图像、数据独立于 MIT 笔记原稿。本次中文化范围为固定版本的授权 Notebook 正文。 [笔记上游许可](https://github.com/aimacode/aima-python/blob/f4cac52c8d01411e4989d35c932c7e06fec684ae/LICENSE)

## 验收范围

在真实 Chrome 中打开本地首页、课程目录和教材详情。屏蔽 GitHub 后，检查连续翻章、中文检索、站内代码、本地图、公式、Notebook 原文切换和机器学习小测。独立预览验收 Think Java 译文及原有 PDF 阅读。数据库逐章核对 Markdown 的代码、数学公式、图片引用和链接，并比对原稿 SHA-256。
