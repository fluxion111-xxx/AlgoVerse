# 阿洛接入 LibreChat：阶段实施与验收记录

> 本文保留原生接入阶段的历史证据。后续入口与导航已更新：旧版用户入口和过渡页已移除，旧 Cookie 不再选择旧聊天。最新状态见 [AI-PORTAL-INTEGRATION.md](AI-PORTAL-INTEGRATION.md)。统一登录仍待 P2-A 浏览器验收，勿将本文历史入口说明用于当前操作。

日期：2026-11-27，Asia/Shanghai。

**本地原生接入已生效。生产环境尚未切换。**

本阶段遵照用户补充决定：先使用 LibreChat 原生登录，统一身份作为下一阶段。只允许两次 DeepSeek 文本请求，用户在供应商端限制额度。未新建云服务，未安装 npm 包，未提交 Git。

这不是全部迁移完成的报告。统一登录、自动业务上下文桥接、实验中心共享推理服务、生产部署和完整故障验收仍未实施。

## 1. 当前真实架构

```text
AlgoVerse /ai-tutor
  → 服务端读取入口开关、旧版偏好和原生健康状态
  → 307 跳转到 localhost:3088/c/new?spec=arlo-deepseek-flash
  → 原生 LibreChat 前端（顶层页面，不是整站 iframe）
  → Nginx 本地代理
  → LibreChat 原生 JWT 认证 / agents chat / SSE
  → 原生用户凭据解密及 DeepSeek 适配
  → DeepSeek
  → LibreChat 原生消息、历史、文件和记忆存储
  → 原生 Markdown / KaTeX 渲染
```

课程与实验的入口增加一条资料交接路径：

```text
课程“问阿洛” / 带 runId 的原有助教链接
  → /ai-tutor?topic=...&runId=...
  → 用户主动下载 algoverse-context.txt
  → 原站校验实验记录所有权
  → 用户在原生 LibreChat 上传文件
  → 原生解析和上下文处理
```

这条交接路径不调用模型，不读取 Key，不复制站点登录 Cookie，也不替用户自动运行实验。

实验中心仍采用原来的四阶段业务链路。它的结构化输出、参数校验、真实引擎执行、证据保存及认知诊断没有改动。它暂时仍使用原模型模块；不能宣称两个系统已经共用推理服务。

## 2. 实际改动与边界

| 文件 | 职责 |
| --- | --- |
| `src/app/ai-tutor/page.tsx` | 主站兼容入口，交给新入口组件 |
| `src/app/ai-tutor/NativeTutorPage.tsx` | 健康检查、导航、资料交接、显式回退 |
| `src/lib/arloIntegration.ts` | 非敏感的入口配置与 URL 校验；不做聊天调用 |
| `src/app/ai-tutor/legacy/route.ts` | 设置旧版偏好，保留课程和实验参数 |
| `src/app/ai-tutor/native/route.ts` | 清除旧版偏好，只保留白名单学习参数 |
| `src/app/ai-tutor/LegacyTutorPage.tsx` | 原主助教页完整副本 |
| `src/app/learning-path/LessonTutor.tsx` | 课程助教改为打开原生阿洛；全局回退时恢复原组件 |
| `src/app/learning-path/LegacyLessonTutor.tsx` | 原课程内嵌助教完整副本 |
| `src/app/api/ai/arlo/context/route.ts` | 课程与已授权实验结果的下载；不承担附件解析或模型调用 |
| `integration/arlo/librechat.yaml` | 官方原生端点、教学预设、记忆与主题配置 |
| `integration/arlo/compose.yaml` | 叠加现有 POC，复用其数据库、账号、安全参数与卷 |
| `integration/arlo/nginx.conf` | 反向代理、SSE 不缓冲、脱敏请求日志 |
| `integration/arlo/arlo.css` | 独立的品牌样式，不修改上游源文件 |
| `integration/arlo/Start-Arlo.ps1` | 启动、显式配置重载与 POC 配置恢复 |
| `tests/arlo-integration.test.mjs` | 入口安全、开关和健康失败测试 |
| `integration/arlo/free-checks.mjs` | 原生登录、记忆隔离、资料权限和回退的免费检查 |
| `tsconfig.json` | 排除隔离的 `.poc` 上游源码，避免主站扫描另一项目的工作区 |

原 `/api/ai/tutor`、`TutorConversation`、旧上下文和旧回复处理没有修补或删除。它们只在明确选择旧版或生产尚未切换时继续工作。

通过 `git show HEAD:<原路径>` 与副本内容比较，两个旧组件逐字相同，换行规范化后比较通过。首页、实验页面、实验引擎、实验存储文件均未改动。`package.json`、锁文件未改动。

课程页的旧内嵌快捷提问、答题正误自动分享等交互留在旧组件中。新版当前通过原生聊天和资料上传交接；没有声称已经实现同样的内嵌交互或自动读取学习进度。

## 3. 服务基线

| 服务 | 固定版本或用途 |
| --- | --- |
| AlgoVerse | 实际构建输出 Next.js 16.4.6；本地开发端口 3000 |
| LibreChat | 沿用 POC 的 v0.8.9；发布状态仍按 POC 的 Pre-release 记录，不称为已认证生产稳定版 |
| LibreChat 镜像 | `sha256:4a3967a47031c1fdba8302a6a341be7671101e40b617f7934ba25aac69fcea2b` |
| MongoDB | 沿用 8.0.20、`LibreChatPOC` 与原数据库卷，不开放宿主数据库端口 |
| 新增本地代理 | 官方 Nginx 镜像，`sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3` |
| 3088 | 本次阿洛原生入口，仅绑定 127.0.0.1 |
| 3087 | 原 POC 直连入口，保留以便回退；与 3088 使用同一应用、账号与数据库 |

复用原 POC 的加密安全参数，没有导出或迁移真实 Key。Compose 只加载原有被忽略的 `.env`，未复制其中秘密。

上游应用许可证沿用 POC 对本地 `LICENSE` 的 MIT 检查结论；依赖仍需按原锁文件逐项处理，不能把主项目许可证当作所有依赖的许可证。本阶段未升级或修改上游源码，也未完成新的漏洞认证。

## 4. 实际请求证据

证据文件：

- `integration/arlo/evidence/native-requests.log`：只含时间、方法、URI、状态和耗时；没有查询串、正文、Cookie 或授权头。
- `integration/arlo/evidence/native-persistence.json`：仅本次合成验收会话的消息元数据、父子关系、模型和 Token 计数。
- `integration/arlo/evidence/free-checks.json`：最终配置与免费检查结果。
- `integration/arlo/evidence/offline-check.json`：代理离线时的入口行为。

本次验收会话 ID：`5e45d6af-87e3-528c-ba7e-62707dee0f63`。其中只发送公开知识问题和合成标记，没有上传用户私人资料。

以下时间是日志的 UTC；北京时间加 8 小时：

```text
12:06:56 POST /api/agents/chat/DeepSeek                       200
12:07:07 GET  /api/agents/chat/stream/<本次会话ID>            200  10.408s
12:08:29 POST /api/files                                    200
12:08:39 POST /api/agents/chat/DeepSeek                       200
12:08:42 GET  /api/agents/chat/stream/<本次会话ID>            200   3.090s
随后      GET  /api/messages/<本次会话ID>                    200
随后      GET  /api/convos/<本次会话ID>                      200
```

这些 POST 与 SSE 都落在本地 LibreChat 服务，不是原 `/api/ai/tutor`。
新代理对 `/api/ai/tutor` 的测试访问返回 410，不会转发到旧站。

MongoDB 实际保存四条完成的消息，`unfinished=false`、`error=false`。父子链为：

```text
db5aa303… 用户首问
  → 1ba81404… 阿洛首答（deepseek-flash）
  → aba3ef1d… 用户追问，附带代码文件
  → 89ac81d1… 阿洛次答（deepseek-flash）
```

原生会话还保存了 `endpoint=DeepSeek`、`spec=arlo-deepseek-flash`、`maxContextTokens=32768`，并确认包含计算机助教教学提示。

固定上游的对应实现入口包括：

- `api/server/routes/agents/chat.js`：原生聊天路由、访问检查和流式任务。
- `api/server/controllers/agents/client.js`：原生消息上下文、文件上下文、记忆和 SDK 交接。
- `api/server/services/Endpoints/agents/initialize.js`：端点及模型初始化。
- `api/server/routes/memories.js`：JWT、权限和按用户分区的记忆 CRUD。
- `packages/api/src/endpoints/openai/llm.ts`：兼容端点参数映射。
- `packages/data-provider/src/models.ts`：官方模型预设结构。

以上路径均相对于 `.poc/librechat/source/LibreChat-0.8.9/`。

## 5. 两次真实模型验收

### 第一条：身份、流式和公式

发送合成验收代号“松果731”，要求解释二分查找，并输出递推关系和复杂度。

结果：阿洛正常回答；生成过程中出现原生停止按钮；SSE 链路如上。公式进入原生渲染器，DOM 中观察到 **2 个 `.katex` 节点、2 个 MathML `math` 节点**。不是旧系统对公式字符串的替换。

页面直接位于 `localhost:3088/c/...`。观察到的单个内部 iframe 为原生 `audio-silence`（`assets/silence.mp3`），不是嵌入 LibreChat 整站。

### 第二条：前文、附件和历史

在同一会话上传 `integration/arlo/fixtures/arlo-code.py`，只包含合成标记及整数除法示例。第二问不再重复代号，要求回答之前的代号、附件常量及计算结果。

实际回答包括：

```text
此前代号：松果731。
ATTACHMENT_MARKER=ARLO_FILE_842；halve(9)=4。
```

这同时验证了原生多轮上下文和附件文本进入回答。没有启用代码执行工具；`halve(9)=4` 是对源代码的分析，不能算作真实代码执行测试。

刷新页面后，四条消息、文件条目和公式恢复。原生模型菜单可以选中千问 Flash，再切回 DeepSeek Flash；切换过程没有发送千问请求。

应用及代理重启后又重新打开同一会话，仍能读到附件标记、两个 KaTeX 节点和站内返回链接。课程资料交接页与原生聊天页均完成浏览器视觉检查。

### Token 与费用

原生交易记录中，本次两次回答分别记录：

| 请求 | 输入 Token | 输出 Token |
| --- | ---: | ---: |
| 1 | 215 | 480 |
| 2 | 429 | 133 |
| 合计 | 644 | 613 |

这些是本次会话的原生计数，不是供应商人民币账单。未读取供应商账单，不能宣称实际扣费已核对为某个金额。用户授权上限为 1 元，并在供应商端限额；模型测试在两条请求后停止。自动标题关闭，自动记忆提取未配置。原生标题轮询曾返回 404，不代表额外标题生成成功。

所有回归测试中的模拟模型日志都来自 mock 上游，不计为额外供应商请求。

## 6. 上下文与输出预算

最终阿洛四个教学预设均配置：

- `maxContextTokens: 32768`。
- OpenAI 兼容输出字段 `max_tokens: 1024`。
- 记忆配置 `tokenLimit: 2000`、`charLimit: 2000`、`maxInputTokens: 8000`、`messageWindowSize: 5`。

32768 是本地预设值，不是对模型最大窗口的声明。系统提示、历史、文件和记忆由 LibreChat 原生逻辑及其 SDK 处理。没有继续使用旧版自行拼接、按字符截断的聊天基础代码。

`messageWindowSize: 5` 是记忆处理配置，不是把普通聊天固定截为五轮。

**验收中的参数修正需明确记录：**两次真实调用时最初配置的是 `maxOutputTokens: 1024`。随后源码核对确认，当前 OpenAI 兼容适配应使用 `max_tokens`，已修正并重载。最终服务返回的四个预设均通过 `max_tokens=1024` 检查。没有为了复测该参数追加第三次模型请求，所以不能用这两次旧参数请求证明最终输出上限已经在供应商请求体中验证。

已保存的老会话会保留部分自身参数；新预设并不保证自动覆盖所有旧会话的用户选择。体验最终配置时应从主站入口创建新会话。

本次没有达到 32768 边界，也没有验证超长文件、历史裁剪、原生摘要或跨窗口记忆质量。原生源码具备 SDK 裁剪/摘要交接点，不代表这些策略已经完成压力验收。

## 7. 功能验收矩阵

| 能力 | 本次结论 | 边界 |
| --- | --- | --- |
| 主站进入原生阿洛 | 实际 307 和浏览器导航通过 | 仅本地开发已切换 |
| 原生认证 | 两个 POC 合成账号登录通过 | OIDC、统一账号未实施 |
| 用户 Key | 沿用原生已配置凭据，真实文本调用通过；没有读取/导出 Key | 本轮不重做真实 Key 存储加密测试，沿用 POC 证据 |
| DeepSeek | 两条 Flash 文本请求通过 | Pro 没有实调 |
| 千问 | 北京端点与教学预设可选 | 本轮无千问真实请求 |
| 多轮上下文 | 准确回忆上一轮合成代号 | 长上下文边界未测 |
| 原生历史 | 消息父子链、刷新恢复、MongoDB 保存通过 | 旧版历史未导入 |
| 流式输出 | 原生 POST、SSE、生成态及完成态通过 | 断网恢复和并发压力未测 |
| 停止生成 | 原生按钮可见 | 本轮没有中断两条验收回答，不标为取消语义已通过 |
| 公式 | 两个 KaTeX/MathML 节点通过，刷新仍保留 | 更多复杂公式待测 |
| 代码文件 | 原生上传、文本读取、结合前文回答通过 | 没有执行上传代码 |
| PDF / Word | 沿用 POC 原生解析通过的证据 | 本轮没有新做模型问答 |
| 图片 / 拍照 | 保留原生上传入口 | 视觉模型、移动相机权限、HEIC 等需另测 |
| 记忆存储 | 原生新增 201、读取、双用户隔离、清理通过 | 最初测试客户端误期待 200，已纠正，不是产品失败 |
| 记忆使用 | 原生“参考保存的记忆”开关可见，存储与个性化配置启用 | 本次两条模型请求未验证跨新会话的记忆注入；不宣称自动记忆完成 |
| 自动长期记忆 | 未配置提取 Agent；写入工具默认关闭，可由用户开启 | 避免额外调用；启用后另验成本与隐私 |
| 课程联动 | 新入口、公开课程资料下载通过 | 答题正误、学习进度未自动分享 |
| 实验联动 | 原链接保留，新增授权结果下载；无身份的记录请求 404 | 有效私有 Run 的下载、上传及模型诊断整链尚未实测 |
| 实验中心四阶段 | 实现未改，相关 mock 回归通过 | 没有迁移其模型调用层 |
| 回退 | 偏好 Cookie、旧页、新页恢复及参数白名单通过 | 全站生产环境变量回退尚未在 Railway 演练 |
| 服务故障 | 实停代理后显示连接页和旧版入口，不暗调旧模型 | 尚无自动容灾或多副本能力 |

最终免费检查为 **23 项通过、0 失败、0 模型请求**，见 JSON 证据。

## 8. 安全与未解决事项

已实现或保留：

- 不硬编码真实凭据；模型 Key 只由原生应用处理。
- 保留 DeepSeek、`DashScope-Beijing` 原端点名，避免切断已有用户凭据关联。
- 主站不接触 LibreChat JWT、Key 或原生数据库秘密。
- 原生未登录访问历史、文件和记忆返回 401。
- 合成双用户记忆隔离通过，不把该单项扩展为全面权限审计。
- 主站实验下载继续使用 `getExperimentRun` 的原有所有权校验，不接受任意文件路径。
- 下载只包含选择的课程资料和实验配置/结果，不批量导出历史或凭据。
- 生产原生地址只接受 HTTPS 根地址；不接受用户传入重定向目标。
- 网关不缓冲 SSE，不重试上游 POST，不记录请求正文或授权头。

仍待处理：

1. 当前数据库沿用隔离 POC 的 `--noauth`，且不开放主机端口。生产必须采用认证数据库与最小权限；不能照搬此配置公开上线。
2. 原生邮箱注册仍沿用本地 POC 策略。生产账号、注册开关、管理员、游客和邮箱验证必须另行设计。
3. 目前主站游客身份与原生账号不互通。用户已明确同意将统一登录放到下一阶段。
4. 未安装文件病毒扫描、RAG、OCR、向量库和 Redis。大文件、扫描 PDF、复杂表格或多副本服务不能宣称已满足。
5. Nginx 请求体上限 20 MiB；原生默认限额可能更大。生产前需统一前后端限额、文件类型和清晰的拒绝提示。
6. 本地日志提示 RAG 未连接，定时任务调度未启用。聊天验收通过不包含这两项服务。
7. 新增 CSS 通过代理注入，仍依赖上游结构；升级要检查样式和 CSP。它没有替代原生渲染或改变权限。
8. Native UI 沿用上游控件和翻译。本阶段只完成主题适配，更完整的独立品牌 UI 尚未实现。
9. 学习记录、旧对话、新原生历史目前分开保存，不能按相同邮箱自动合并归属。
10. 本地 HTTP 只用于回环地址；HTTPS、生产 CORS、Cookie、域名和 Railway 卷/备份仍需部署验收。

## 9. 验证命令与结果

- `node --test tests/arlo-integration.test.mjs tests/pathfinding.test.mjs tests/experiment-agent.test.mjs`：90 项通过，0 失败。原模型响应使用测试 mock。
- `npm run typecheck`：通过。
- `npm run build`：宿主权限环境构建通过，186 个静态页面生成完成，路由表保留旧 API 和实验中心全部路径。
- 最初受限环境构建长时间无输出，已中止；在正常宿主环境重跑成功，不把中止记录标为构建通过。
- `node integration/arlo/free-checks.mjs`：最终 23 项通过，无模型请求。
- 实停并恢复 `arlo-gateway`：入口返回 200 故障页，显示回退链接，没有旧聊天输入区；代理已恢复运行。
- 运行时测试发现 Next 开发环境将请求 URL 的 127.0.0.1 规范化为 localhost；回退路由改为相对 Location，保持浏览器原站域名和游客 Cookie。复测通过。
- 原旧组件完整性比较通过；首页和实验中心没有文件改动。
- 构建生成的 `next-env.d.ts` 引用变化不属于功能改动，交付时恢复开发环境原引用。

## 10. 使用与回滚

本地启动、配置开关及命令见 `integration/arlo/README.md`。

用户入口：`http://127.0.0.1:3000/ai-tutor/native`。
回到旧版：`http://127.0.0.1:3000/ai-tutor/legacy`。

全站回退用 `ALGOVERSE_ARLO_BACKEND=legacy` 并重启 Next 服务。新历史仍留在原生数据库，不会覆盖旧版记录。

生产默认仍使用旧版。正式切换前，需配置 `ALGOVERSE_ARLO_BACKEND=librechat` 和 HTTPS `LIBRECHAT_PUBLIC_URL`。本阶段没有擅自更改 Railway 配置。

## 11. 下一阶段顺序

1. **统一身份设计与验证。**按用户决定下一阶段再做；明确稳定用户映射、游客升级、进度归属和账号注销。新增身份依赖前先说明。
2. **业务资料交接验收。**补测真实授权 Run，设计可见授权下的自动交接；保留主站四阶段流程。补齐课程快捷问题和答题分享体验。
3. **原生能力完整验收。**单独预算验证记忆注入与提取、视觉模型、PDF/Word 问答、停止与断连、长上下文、恶意附件及并发。
4. **生产服务准备。**落实数据库认证、备份、文件存储、HTTPS、限额、监控和注册策略。先列 Railway 资源与费用，获授权后再创建付费资源。
5. **实验推理共享验证。**独立验证 LibreChat Agents API 与结构化参数契约，不迁移真实引擎，不把实验工作台改成聊天机器人。
6. **品牌 UI 与灰度。**在固定上游前端边界内做独立定制，复用原生状态、附件和渲染器；灰度与回滚演练通过后再切生产。
7. **旧版退役最后进行。**需完整验收与用户确认；本阶段不删除任何旧功能。

配置参考：[官方模型预设](https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/model_specs)、[官方记忆配置](https://www.librechat.ai/docs/configuration/librechat_yaml/object_structure/memory)。在线文档随版本变化，配置实现以本地固定源码与实际服务返回为准。

设计参考：[One Page Love](https://onepagelove.com/) 的字体留白和主操作层级。新增页面采用纸色纹理、森林绿、不等宽侧栏，无新增图标或图片素材。
