# LibreChat 独立技术验证报告（P1）

> 日期：2026-11-27（Asia/Shanghai）  
> 状态：免费基础验证完成；真实模型测试按用户要求暂缓  
> 当前结论：可继续验证，尚不能判定完全替代阿洛；不进入正式集成

## 1. 范围与授权

本阶段只验证 LibreChat。目标是复用原生功能。

- 不删除旧版阿洛。
- 不修改实验中心。
- 不修改现有业务代码。
- 不执行 Git 提交。
- 不创建付费云服务。
- 不读取原项目真实 API Key。
- 不把源码检查当作实测。

用户已明确允许：

- 准备本地 Docker 环境。
- 安装 Docker Desktop。
- 启用 WSL2 前置功能。
- 下载固定版本镜像。
- 创建 POC 专用数据库和卷。

用户随后明确选择：暂不调用模型，先完成免费基础测试。千问目标为阿里云百炼北京。

真实 API Key 未填写。模型请求为零。本阶段没有模型费用。

用户已手动重启。未执行自动重启。

## 2. 审计依据与文件状态

沿用此前对话中的 AI 审计结论：

- 两套 AI 已共用模型基础层。
- 阿洛使用实验任务存储。
- 实验引擎与四阶段流程保留。
- 优先独立验证 LibreChat。
- 不重复开发聊天基础功能。
- 先验证 BYOK、历史、文件和记忆。

但本轮开始时，根目录未找到 `AI-AUDIT.md`。

这与上轮交付状态不一致。已向用户说明。本次未擅自重建该报告。

本轮 Git 初始状态：仅有原未跟踪文件 `env.example`。

## 3. 隔离目录与源码

所有准备文件位于：

```text
D:\智算万象\.poc\librechat\
  downloads\
    Docker-Desktop-Installer.exe
    LibreChat-v0.8.9.zip
    wsl.3.0.5.0.x64.msi
  source\LibreChat-0.8.9\
  Enable-Wsl.ps1
  Enable-WindowsFeatures.ps1
  wsl-install.log
  windows-features.json
  RESUME.md
  runtime\
    compose.yaml
    librechat.yaml
    README.md
    smoke.mjs
    .env                # 私密安全参数，已忽略
    private\            # 合成账号密码，已忽略
    evidence\           # 无真实 Key 的测试结果
```

源码来自官方固定标签压缩包：

- 仓库：[LibreChat-AI/LibreChat](https://github.com/LibreChat-AI/LibreChat)
- 标签：`v0.8.9`
- 下载：[官方标签压缩包](https://codeload.github.com/LibreChat-AI/LibreChat/zip/refs/tags/v0.8.9)
- 压缩包 SHA-256：`A277D69827697A16747D143BAF837DCB5F5AF454EF5BF3885928FEEEF8D4A9E7`
- 本地 `package.json`：`version` 为 `v0.8.9`

未修改上游源码。未在现项目安装 npm 依赖。

## 4. 版本与许可证检查

### 4.1 版本状态

官方发布页显示 `v0.8.9`。

该标签虽不带 `rc`，GitHub 仍标为 **Pre-release**。

已查看的 `v0.8.8`、`v0.8.7` 发布页，也标为 Pre-release。

不能据此宣称存在已验证的稳定版。

上游镜像工作流另有定义：用 `v数字.数字.数字` 正则识别 stable 标签。这与 GitHub 发布状态不是同一概念。

源码位置：

- `.poc/librechat/source/LibreChat-0.8.9/.github/workflows/tag-images.yml:33`
- `.poc/librechat/source/LibreChat-0.8.9/.github/workflows/tag-images.yml:69`
- `.poc/librechat/source/LibreChat-0.8.9/.github/workflows/main-image-workflow.yml:34`

POC 按 `v0.8.9` 固定源码。官方镜像已拉取，并按摘要固定。

| 项目 | 运行证据 |
| --- | --- |
| 应用版本 | `v0.8.9`，容器内 package.json 核对 |
| 构建 commit | `d4e85d2205c78413ee27d631d7e3b7313556f21d` |
| 构建分支 | `v0.8.9` |
| 构建日期 | `2026-11-17T14:25:53Z` |
| 容器 Node | `v24.22.3` |
| 应用镜像大小 | 4,455,573,245 字节，Docker inspect 报告值 |
| MongoDB 镜像大小 | 1,279,770,135 字节，Docker inspect 报告值 |

固定摘要：

```text
LibreChat v0.8.9
sha256:4a3967a47031c1fdba8302a6a341be7671101e40b617f7934ba25aac69fcea2b

MongoDB 8.0.20
sha256:098862b1339f031900ca66cf8fef799e616d6324fa41b9a263f2ec899552c1ef
```

证据：`.poc/librechat/runtime/evidence/image-digests.txt`，以及原生 `/api/config` 的 `buildInfo`。

来源：[发布页](https://github.com/LibreChat-AI/LibreChat/releases)、[v0.8.9](https://github.com/LibreChat-AI/LibreChat/releases/tag/v0.8.9)。

### 4.2 许可证

已读取固定版本 `LICENSE`，确认为 MIT。

保留版权与许可证声明即可按该许可证使用。依赖及附加服务仍需分别核对。

本地证据：`.poc/librechat/source/LibreChat-0.8.9/LICENSE:1`。

来源：[官方许可证](https://github.com/LibreChat-AI/LibreChat/blob/v0.8.9/LICENSE)。

MongoDB Community Server 8.0.20 单独采用 SSPL，不属于 LibreChat 的 MIT 范围。MongoDB 官方说明：仅把 MongoDB 用作其他 SaaS 的数据库，不会因此触发第 13 条的服务源码条件；对外提供 MongoDB 本身的服务需要另行检查。SSPL 未获 OSI 批准。

来源：[MongoDB 官方许可证 FAQ](https://www.mongodb.com/legal/licensing/server-side-public-license/faq)。

本轮未部署 RAG、Meilisearch、Redis。正式选定其版本后，还需逐项核对许可证。没有完成全部传递依赖的许可证清单审查。

## 5. 环境实测与阻塞

| 检查或操作 | 实际结果 | 分类 |
| --- | --- | --- |
| Node.js | `v26.13.0` | 本机检查完成 |
| npm | `11.20.0` | 本机检查完成 |
| Docker 命令与常用路径 | 初始未发现可执行实例 | 本机检查完成 |
| MongoDB 命令 | 初始未发现 | 本机检查完成 |
| Windows | Home China，Build 26200 | 本机检查完成 |
| Git 官方克隆 | TLS 握手失败 | 下载失败 |
| 官方源码压缩包 | 下载并解压成功 | 通过 |
| GitHub Releases API | 返回共享出口限流 | 未取得 API 元数据 |
| Docker 官方安装包 | 下载成功，625266608 字节 | 通过 |
| Docker 数字签名 | Valid，签名方 Docker Inc | 通过 |
| Docker 用户级安装 | 前置检查失败，退出码 1 | 未安装成功 |
| 失败原因 | VirtualMachinePlatform 未启用 | 已定位 |
| WSL 在线安装 | HTTP 403，退出码 1 | 未安装成功 |
| Windows 前置功能 | 两项均返回 Enabled | 已执行 |
| 前置功能重启要求 | 两项曾要求重启；用户已重启 | 已解除 |
| WSL 离线安装包 | 下载并通过官方哈希与签名 | 通过 |
| WSL MSI 安装 | 3.0.5 安装成功，退出码 0 | 通过 |
| Docker 再次安装 | 4.100.1（247138）用户级安装成功，退出码 0 | 通过 |
| Docker 引擎 | ServerVersion 29.9.3，桌面显示 Engine running | 通过 |
| Compose | v5.7.1；独立配置 config --quiet 退出码 0 | 通过 |
| LibreChat 镜像 | 官方 v0.8.9 拉取成功，摘要固定 | 通过 |
| MongoDB | 官方 8.0.20 拉取并启动，摘要固定 | 通过 |
| LibreChat 实例 | 启动成功，GET /health 返回 200 | 通过 |
| 原生浏览器界面 | 注册、登录、模型选择、Key 表单、Word 附件显示 | 通过，未发送模型消息 |

WSL 离线包：`3.0.5.0 x64`，367788032 字节。

官方及本地 SHA-256 一致：

```text
2313EFC5873E3F8552F42E77F950FABD913C0289078FA89D2100F3421A525EAA
```

签名状态：Valid。签名方：Microsoft Corporation。

官方证据：[WSL 3.0.5](https://github.com/microsoft/WSL/releases/tag/3.0.5)、[发布资产及校验值](https://github.com/microsoft/WSL/releases/expanded_assets/3.0.5)。

前置功能已启用：

- `VirtualMachinePlatform`
- `Microsoft-Windows-Subsystem-Linux`

操作显式使用 `NoRestart`。没有执行电脑重启。

Docker 安装日志位于用户本地 Docker 目录。初次发现的是旧安装元数据；本次已另行完成安装和引擎检查。

本次成功安装目录：`C:\Users\duany\AppData\Local\Programs\DockerDesktop`。

配置路径：`.poc/librechat/runtime/compose.yaml` 和 `librechat.yaml`。

项目名 `algoverse-librechat-poc`。仅发布 `127.0.0.1:3087`。

MongoDB 不发布宿主端口。应用和数据库使用独立网络及卷。

没有挂载现项目数据。没有使用原项目环境文件。

本轮仅部署应用＋MongoDB。Meili、RAG、向量库和 Redis 未启动。

## 6. 已核实的原生能力

下表区分源码确认和运行证据。未调用真实供应商。

上游源码根目录：`.poc/librechat/source/LibreChat-0.8.9/`。

| 能力 | 已读源码与结论 | 实测状态 |
| --- | --- | --- |
| 自定义模型端点 | `packages/api/src/endpoints/custom/initialize.ts:203` | DeepSeek、百炼北京配置已被服务端和 UI 识别；供应商连接未测 |
| 用户 BYOK | 同文件 218—240 行；按当前用户读取密钥 | 合成值存储、隔离、删除通过；真实 Key 调用未测 |
| Key 加密存储 | `packages/data-schemas/src/methods/key.ts:124`；默认 v3 加密 | MongoDB 合成记录为 v3，非明文 |
| Key 期限 | 同文件支持到期时间及无到期配置 | 无到期记录重启恢复通过；到期失效未测 |
| Agents API 使用 BYOK | custom initialize 221—230 行覆盖无 body.key 路径 | 未测试 |
| 上下文压缩 | `packages/api/src/agents/compaction.ts` 有原生实现 | 未测试 |
| 流与取消 | `packages/api/src/stream/`、`api/server/middleware/abortRun.js` | 未测试 |
| 记忆工具 | `packages/api/src/agents/memory.ts:96`；set_memory/delete_memory | 未测试 |
| 记忆保存限制 | 同文件 189、213 行；字符和 Token 限额 | 配置 2000 字符；2001 字符请求返回 400；Token 边界未测 |
| 记忆数据库 | `packages/data-schemas/src/methods/memory.ts` | 原生新增、读取、隔离、重启恢复、开关、删除通过 |
| 图片与文件入口 | `packages/client/src/components/FileUpload.tsx:17`；`packages/chat/src/components/composer/Palette.tsx:1211` | 原生 UI Word 附件显示；接口上传 PNG 成功 |
| 文档编码与处理 | `packages/api/src/files/encode/document.ts`、`files/documents/` | 代码、文字 PDF、DOCX 原生解析成功；模型分析未测 |
| 统一登录基础 | `api/strategies/openidStrategy.js`；`.env.example:1067` 起 | 未测试 |

### 6.1 DeepSeek 与千问

DeepSeek 官方 API 当前列出 `deepseek-flash`、`deepseek-v4-pro`。

LibreChat 自身 DeepSeek 配置文档仍列旧模型名。因此不能盲抄该示例。

计划使用 LibreChat 原生 custom endpoint，配置用户提供 Key。模型名以供应商官方文档和账户可用清单为准。

千问需区分阿里云百炼地域端点与千问 AI 平台。用户已选百炼北京；最终 POC YAML 仅保留 DeepSeek 与百炼北京。

端点分别为 `https://api.deepseek.com/v1`、`https://dashscope.aliyuncs.com/compatible-mode/v1`。

模型列表由服务端原生 `/api/models` 返回，UI 能选择。没有联网获取供应商模型清单，也未验证账户权限。候选模型名和显示成功都不等于供应商连接通过。

来源：[DeepSeek 官方 API](https://api-docs.deepseek.com/)、[LibreChat DeepSeek 文档](https://www.librechat.ai/docs/configuration/librechat_yaml/ai_endpoints/deepseek)。

### 6.2 长期记忆限制

源码和文档确认：

- 记忆是小型事实存储。
- 不等于检索全部旧聊天。
- 可分共享和 Agent 范围。
- 权限与用户开关影响可用性。
- 自动提取需要另行开启。
- 自动提取还需模型调用。
- 记忆会占后续上下文。
- 字符和 Token 存储存在上限。

默认工具提示要求用户主动提出记忆操作。不能将普通提及直接当作保存请求。

源码位置：`packages/api/src/agents/memory.ts:106`。

来源：[用户记忆](https://www.librechat.ai/docs/features/memory)。

### 6.3 文件与拍照限制

上传成功、解析成功和模型理解正确，需要分别验收。

PDF 还需区分文字版与扫描版。Word 需区分 DOCX 与旧 DOC。

原生文件选择入口已找到。但没有实际手机与浏览器证据。不能宣称手机拍照通过。

更正初稿路径：`packages/chat/src/components/composer/files/FileUpload.tsx:82` 实际为 JSON 会话导入，不能用作聊天附件证据。真正附件输入在 `packages/client/src/components/FileUpload.tsx`，没有 `capture` 属性。手机文件选择器是否提供相机入口，需要真机验证。

## 7. 功能实测矩阵

| 编号 | 用例 | 当前结果 | 所需条件 |
| --- | --- | --- | --- |
| T01 | 实例启动与健康检查 | **通过**：两个容器 running，/health 200 | 本地固定镜像 |
| T02 | 注册与登录 | **通过**：API 两用户、UI 第三用户；首用户 ADMIN，第二用户 USER | 原生账号 |
| T03 | DeepSeek BYOK | **部分通过**：端点、原生 Key 表单、合成值加密存储；真实请求未执行 | 待用户授权真实调用 |
| T04 | 千问 BYOK | **部分通过**：百炼北京端点与模型选择；真实请求未执行 | 北京地域真实 Key，后续授权 |
| T05 | 多轮与早期约束 | 未执行 | 模型调用 |
| T06 | 长上下文与压缩 | 未执行 | 模型预算与用量记录 |
| T07 | 历史刷新和重启恢复 | **部分通过**：原生导入两条合成消息，重新请求及双容器重启后恢复；浏览器刷新真实生成会话未测 | 合成历史不是模型生成证据 |
| T08 | 真实流式首字与增量 | 未执行 | 模型调用 |
| T09 | 停止生成及部分回复 | 未执行 | 生成过程 |
| T10 | 会话内模型切换 | **部分通过**：新会话 UI 可选百炼模型，URL 与选择提示更新；带真实历史的切换未测 | 无模型调用 |
| T11 | 图片上传 | **通过基础路径**：PNG 原生上传返回文件记录和宽高；重启后仍可列出 | 上游 32×32 图标，非相机图 |
| T12 | 视觉内容识别 | 未执行 | 支持视觉的模型 |
| T13 | PDF 文本与扫描件 | **部分通过**：一页文字 PDF 提取标记正确；重启后附件下载成功；扫描件未测 | 无 OCR／RAG |
| T14 | Word 分析 | **部分通过**：上游 sample.docx 提取文本准确；UI 附件显示成功；语义分析未测 | 未调用模型 |
| T15 | 代码文件分析 | **部分通过**：Python 文件提取标记正确；代码解释正确性未测 | 未调用模型 |
| T16 | 手机拍照 | 未执行 | 真实手机及访问条件 |
| T17 | 跨会话记忆 | **部分通过**：事实持久保存、重启恢复；模型跨会话使用未测 | 自动提取关闭 |
| T18 | 记忆删除与退出 | **通过管理接口**：关闭／开启 200，删除 200，删除后不再返回该事实 | 仅测试事实 |
| T19 | 双用户隔离 | **通过所测范围**：历史列表隔离；他人消息 404；附件 403；记忆不可见；Key 元数据为空 | 不等于完整安全审计 |
| T20 | Agents API 与用户 Key | 未执行 | 原生 API 开通与授权 |

**真实供应商模型请求：0。真实聊天能力尚未验收。**上表基础通过项不代表多轮、长上下文或视觉能力通过。

### 7.1 原生测试方式与证据

测试客户端为 `.poc/librechat/runtime/smoke.mjs`。它只使用原生本地 HTTP 接口，没有实现聊天后端或模型适配器。未安装测试依赖。

| 测试 | 原生接口及返回 | 证据文件 |
| --- | --- | --- |
| 注册、登录 | `/api/auth/register` 200，`/api/auth/login` 200 | `evidence/smoke-init.json` |
| 端点与模型 | `/api/endpoints`、`/api/models` 200 | `evidence/_api_endpoints.json`、`_api_models.json` |
| 记忆管理 | `/api/memories` POST 201、GET 200；超长 400 | `smoke-init.json` |
| 历史导入 | `/api/convos/import` 201 | `smoke-init.json` |
| 重启恢复及记忆开关 | `/api/convos`、`/api/messages`、`/api/memories/preferences` | `smoke-verify.json` |
| 附件解析 | `/api/files` POST 200，返回 text 含预设标记 | `smoke-files.json`、`upload-*.json` |
| 附件持久性与权限 | `/api/files/download/:userId/:file_id`，本人 200，他人 403 | `smoke-files_verify.json` |
| 合成 Key 重启恢复 | `/api/keys?name=poc_dummy`，本人 never，他人 null | `smoke-key_verify.json` |
| 密文存储 | MongoDB 仅输出 v3=true、equalsPlaintext=false | 命令实际结果；未导出密文 |
| 端口及状态 | 应用仅 127.0.0.1:3087，Mongo 无发布端口 | `container-state.txt` |

表中证据路径统一位于 `.poc/librechat/runtime/`。

浏览器另行完成：原生注册成功、登录进入 `/c/new`、打开 DeepSeek Key 表单、选择百炼 `qwen3.8-flash`、从本机选择 DOCX 并显示附件。双容器重启后刷新页面，登录状态、模型选择和 DOCX 草稿附件仍在。没有点击发送。

导入会话明确标记为 synthetic。助手回复为测试夹具文本，不是模型生成。

### 7.2 免费测试的实际限制

- 只测了一页文字 PDF。
- Word 只测 DOCX 样本。
- 未测旧 DOC 或复杂排版。
- 图片只测上游小 PNG。
- 未测手机相机或 HEIC。
- 未测扫描件和 OCR。
- 未测大文件或并发负载。
- 未测真实模型工具调用。
- 未测记忆 Token 限额边界。
- 未做完整权限渗透测试。

本机仅绑定回环地址。手机目前无法直接访问该实例。需要后续明确真机访问方式，才可测试拍照；本轮没有开放局域网端口或公网隧道。

## 8. Railway 服务与成本

尚未创建 Railway 服务。尚未登录或绑定云项目。

固定版本默认 Compose 包含：

- LibreChat 应用。
- MongoDB 8.0.20。
- Meilisearch 1.35.1。
- PostgreSQL 15＋pgvector 0.8.0。
- RAG API。
- 可选管理面板。

源码：`docker-compose.yml:4` 起。

默认文件引用 dev:latest 应用镜像。本地 POC 已另建固定标签＋摘要配置，未直接使用该默认文件。

MongoDB 保存用户与会话。PostgreSQL 用于 RAG 向量。RAG 不是聊天历史的主存储。

无文件检索的基础部署，可先评估应用＋MongoDB。完整文件检索还需 RAG、向量库与嵌入模型。搜索服务、Redis、对象存储依需求配置。

官方最低容器要求为 1 GiB、1 vCPU。完整默认栈建议至少给 Docker 2 GB。它不是生产容量保证。

来源：[官方 Docker 文档](https://www.librechat.ai/docs/local/docker)、[Railway 指南](https://www.librechat.ai/docs/remote/railway)。

### 8.1 当前支出

| 项目 | 本次实际情况 |
| --- | --- |
| 新建云服务 | 0 |
| 模型请求 | 0 |
| 付费 API 调用 | 0 |
| 云资源费用 | 未产生 |
| 本地下载 | 官方源码、Docker、WSL |
| 本地磁盘与电力 | 有占用；未折算费用 |

Docker Desktop 是否免费，取决于使用主体。个人、教育等符合条件用途可免费；大企业和政府用途有订阅要求。没有开通订阅。

来源：[Docker 安装与许可说明](https://docs.docker.com/desktop/setup/install/windows-install/)。

本轮低负载快照：

| 服务 | 重启后快照 | 较早快照 |
| --- | --- | --- |
| LibreChat | 485.6 MiB，CPU 0.19% | 645.1 MiB，CPU 0.37% |
| MongoDB | 209.4 MiB，CPU 0.57% | 262.5 MiB，CPU 0.48% |

只是两次本机瞬时值。不是 Railway 的月均资源，也不是并发容量测试。Docker 显示的 15.23 GiB 是可用内存上限，不是服务实际占用。

两个镜像 inspect 大小合计约 5.74 GB。该和数不是压缩下载流量，也不等于去重后的实际磁盘占用。WSL、Docker、源码和安装包另占本机空间。

### 8.2 Railway 估算基础

核实日期：2026-11-27。

- Hobby：每月 5 美元，含 5 美元资源用量。
- Pro：每月 20 美元，含 20 美元资源用量。
- 内存：10 美元／GB／月。
- CPU：20 美元／vCPU／月。
- 出站：0.05 美元／GB。
- 卷：0.15 美元／GB／月。

模型、嵌入、OCR 和对象存储另计。最终费用须用实测资源计算。此处不是报价，也没有启动计费资源。

来源：[Railway 官方计价](https://docs.railway.com/pricing/plans)。

### 8.3 预算示例及部署条件

下面按持续平均占用估算。不是本机测量值。

| 场景 | 假定平均总内存 | 假定平均总 CPU | 卷 | 资源月费示例 |
| --- | --- | --- | --- | --- |
| 应用＋MongoDB | 1.5 GB | 0.1 vCPU | 5 GB | 约 17.75 美元 |
| 加 RAG、向量库、搜索 | 3 GB | 0.2 vCPU | 10 GB | 约 35.50 美元 |

计算为内存＋CPU＋卷。未含出站和模型。

含用量额度的套餐，按套餐费与资源费孰高理解。不要重复相加已含额度。

Railway 正式配置还需明确：

- MongoDB 数据卷、备份和恢复。
- 附件持久卷，或原生对象存储。
- 配置与加密参数长期保存。
- SSE 代理与请求超时验证。
- 多副本时增加 Redis 流存储。
- 文件检索才增加 RAG 和向量库。
- RAG 嵌入模型单独核算费用。
- 扫描件另测 OCR 或视觉模型。
- 健康检查、升级回滚和磁盘限额。

本地 Compose 不是已验证的 Railway 配置。官方一键模板也不能替代固定版本和存储检查。

## 8A. 未来集成评估（尚未实施）

### 统一登录

LibreChat 有原生 OIDC 登录实现。见 `api/strategies/openidStrategy.js` 和 `.env.example:1067` 起。

现项目中确认的是 AI 凭据会话：`src/lib/server/aiCredentialSession.ts:115` 起读取项目 Cookie。该 Cookie 不是 LibreChat 的 OIDC 登录凭据。

本轮未确认项目存在可直接复用的身份提供方。因此不能宣称单点登录已经具备。

后续应先明确真实用户身份。再接同一 OIDC 提供方，并验证退出、权限、用户映射和双用户隔离。不要通过复制 Cookie 或直接写 LibreChat 用户表来拼接登录。

### 统一模型及用户 Key

LibreChat custom endpoints 已提供配置入口。用户 Key 原生按用户保存。

现项目 `src/lib/server/aiProvider.ts:402` 的 `requestAIJson`，仍承担实验 JSON 调用、校验和错误转换。`aiCredentialSession.ts:123` 起提供当前凭据会话。

两套凭据存储并不相同。仅统一模型名称，不会自动统一用户身份和 Key。

建议先让 LibreChat 独立管理聊天 Key。验证 Agents API 能否按用户使用同一 Key 后，再决定实验侧是否接入。不得将全站用户绑到一个测试账号。

### 实验中心调用

原生 Agents API 可供外部应用调用。但官方仍标 Beta。`model` 需要填 Agent ID，不能把它当作任意供应商模型的透明代理。

来源：[Agents API](https://www.librechat.ai/docs/features/agents_api)。

必须验证的差异包括：用户身份、BYOK、结构化输出、取消、超时、重试、Token 限制和工具审批。当前均未做端到端联调。

业务层应保留：

- 四阶段状态与用户目标。
- 实验参数 schema 与校验。
- 引擎目录、工具白名单。
- 真实实验执行与结果保存。
- Run ID、证据、指标和回放。
- 基于实测的诊断规则。

本轮复核的源码依据：

- `src/lib/server/experimentAI.ts:15`：AI 生成受限计划。
- `src/lib/server/experimentAI.ts:40`：诊断只选观察点和下一步。
- 同文件 `validate` 用真实结果生成结论。
- `src/lib/server/experimentAgent.ts:7`：仍调用本地业务工具。
- `src/lib/server/agentTools.ts`：工具参数与真实执行边界。

建议先用只读结果分析做适配验证。通过后再验证计划生成。实际实验执行继续由现有引擎完成。P1 不改这些文件。

### 推荐边界

```text
AlgoVerse Next.js                    独立 LibreChat
├─ 四阶段实验流程                    ├─ 原生聊天界面
├─ 参数及证据校验                    ├─ 原生历史、附件、记忆
├─ 实验引擎、Run、回放               ├─ 原生用户 Key、模型配置
└─ 后续可选原生 Agents API 适配 ───→ └─ MongoDB＋持久附件
          共用身份需先验证 OIDC
```

这只是待验证架构。不是本阶段实施结果。

不建议把 LibreChat 源码搬进 Next.js，也不建议重写它已有的历史、上传和流式协议。先用独立服务验证替代阿洛的主要需求。只有原生能力通过，才进入正式集成设计。

## 9. 已确认事项与潜在风险

### 9.1 已确认事项

| 事项 | 证据与处理 | 性质 |
| --- | --- | --- |
| 本机环境已能运行 LibreChat | 固定镜像、health 200、原生 UI | 已实测通过 |
| 存储无需另写聊天后端 | 原生账号、导入历史、附件、记忆、Key 均完成基础用例 | 已实测通过，范围有限 |
| 本次记忆 agent 配置最初不符合 schema | 仅写 enabled:false 缺少 id 或 provider/model，启动被拒；省略 agent 块后通过 | POC 配置错误，已修正；未改上游源码 |
| 原生附件 API 检查 User-Agent | `api/server/middleware/uaParser.js:21` 起；Node 默认 UA 返回 SSE Illegal request | 接口约束已确认，不是解析失败 |
| HTTP 200 不足以判断附件成功 | 上述拒绝采用 event:error；本次最终用返回 text 标记确认解析 | 测试与后续集成注意项 |
| 首轮下载地址用例有误 | 少传 userId，得到 404；按 `/download/:userId/:file_id` 复测，本人 200，他人 403 | 测试客户端错误，已修正；旧结果仍保留于 verify 证据 |
| 记忆不是完整聊天检索 | 原生事实存储与限额；自动提取未启用 | 已确认能力边界 |
| 项目 AI 凭据 Cookie 与 LibreChat 身份不同 | 见 8A 中两套源码 | 不能直接复用 |
| 发布状态存在两种口径 | GitHub Pre-release；镜像 stable 正则 | 不宣称已验证正式稳定版 |
| 实际数据库并非全部 MIT | LibreChat MIT；MongoDB SSPL | 需分组件记录 |

本轮未确认真实供应商连接错误、多轮遗忘或流式中断问题。缺少实测不等于失败。

原生 UI 中已出现附件、记忆、模型和 Key 入口，**这些入口出现不代表底层模型已具备相应能力**。

### 9.2 潜在风险与待验证项

- 官方在线文档标为 Latest (dev)。与固定版不一定完全一致。结论优先参考本地固定源码和运行结果。
- 自定义新模型名可能缺少准确上下文窗口、Token 计算或能力元数据。需逐个验证，不能只凭兼容 API 判定。
- DeepSeek 与百炼对工具、视觉、推理参数、长上下文的支持可能不同。本轮未做真实请求。
- 原生上下文压缩有实现，但触发条件、摘要质量和费用还未验证。
- 自动记忆提取会新增模型请求。当前省略自动 agent，避免隐性模型消费。
- 关闭记忆开关只测试了管理结果。模型是否停止注入事实，需要真实请求验收。
- 未验证到期 Key、401、429、超时、断网、取消和重连。不能承诺供应商连接稳定。
- 原生流恢复使用服务端状态。单实例进程退出会停止正在生成的回复。多副本跨实例恢复还需 Redis。
- Agents API 属 Beta。实验适配需要固定契约并保留业务校验。
- 当前本地 MongoDB 在独立网络中无密码，仅限 POC。不能直接复制为公网生产配置。
- 当前允许本地注册，首用户自动获管理员。上线前应先确定管理员及注册策略。
- 本地安全参数必须长期保存。丢失加密参数会影响已存 Key 的解密。
- 本轮只验所列双用户路径，不代表整个系统的安全审计通过。

流恢复依据：[官方 Resumable Streams](https://www.librechat.ai/docs/features/resumable_streams)。源码位置：`packages/api/src/stream/`。本轮没有生成中的流可供恢复测试。

## 10. 下一步与验收门槛

免费基础测试已完成。本阶段按用户要求停在真实模型调用前。

如果后续授权继续 P1，建议按以下顺序：

1. 用户在供应商控制台设置预算。
2. 在原生 UI 填测试专用 Key。
3. 先测 DeepSeek 和百炼北京文本。
4. 再测多轮、长上下文及压缩。
5. 测真实增量、停止、断网恢复。
6. 测带历史的模型切换。
7. 用视觉模型测图片和扫描件。
8. 测 Word、PDF、代码内容分析。
9. 真机验证拍照和访问方式。
10. 测记忆工具与跨会话注入。
11. 只读验证 Agents API 和用户 Key。
12. 验证 OIDC 身份与权限映射。
13. 才决定 Railway 试部署预算。

正式替代阿洛至少应满足：

- 两家供应商真实连接通过。
- BYOK 隔离与到期行为通过。
- 会话恢复及模型切换通过。
- 多轮与长上下文用例通过。
- 流、停止、超时与重连通过。
- 文档与视觉需求逐项通过。
- 手机拍照有真机证据。
- 长期记忆行为与成本明确。
- 登录和实验调用契约明确。
- 生产存储、预算、回滚明确。

正式集成仍等待用户确认。未删除旧阿洛，未修改实验中心。

## 11. 当前结论与使用方式

LibreChat 独立实例已建立。原生基础能力可运行，值得继续 P1。

本次已验证原生账号、基础存储、附件解析、记忆管理和部分 UI。无需为这些能力继续自研聊天基础模块。

但真实模型请求为零。现在还不能判定可完整替代阿洛，也不能把模型功能标记为失败。

本地入口：<http://localhost:3087>。已保留原生测试界面。可自行注册独立测试用户。现有三个账号均为合成测试账号；报告不包含密码或令牌。

本地容器 `restart: "no"`，不会随 Docker 自动启动。需要停止时，在 `.poc/librechat/runtime` 执行 `docker compose stop`。不要执行删除卷的命令。Docker CLI 若不在当前 PATH，可使用 `C:\Users\duany\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe`。

后续启动执行 `docker compose up -d`。先启动 Docker Desktop。

本次新增只涉及 POC 文件和本报告。现项目业务代码及上游 LibreChat 源码均未修改。未安装现项目依赖，未执行 Git 提交，未创建云服务。
