# 首页认证弹窗与 Keycloak 主题验收

> 2026-11-29 11:52 复核：94 项协议回归、9 项入口测试及类型检查通过；浏览器 A/B 全流程仍待验收。第一阶段尚未完成，第二至四阶段未实施。当前进度以 [P2A-CURRENT-STATUS.md](P2A-CURRENT-STATUS.md) 为准。下文保留历史问题及修复记录。

日期：2026-11-28，北京时间。

> 当前人工检查（2026-11-29 11:37）：原账号的主站会话曾归零。随后一次新表单提交建立了会话，但 Keycloak 事件仍匹配原账号，合成 A 的有效会话为 0。记录见 `.poc/identity/evidence/same-origin-observation-manual-current.json` 和 `same-origin-observation-manual-private-a-login.json`。下一步只检查 Chrome 访客窗口表单是否空白，人工 A/B 验收仍待完成。用户要求先验收认证，再修改退出、过期和首页弹窗交互，当前未改这些路由。

> 2026-11-29 最新状态：用户已确认门户 HTTPS 无警告、首页真实表单及原生隔离聊天界面。本轮在准确入口复现了“聊天已退出、主站仍登录”，定位为两端关联不同 Keycloak sid；已清理该人工主站会话，并在隔离入口增加原生 OIDC 衔接。修正后 94 项协议断言通过，另有 9 项入口测试及类型检查/构建通过。用户随后报告合成 A 已登录，但 11:30 的数据库及事件仍匹配此前未分类的人工身份，固定合成 A 没有有效会话；当前只等待用户自行核对当前邮箱是否为测试 A，不能将该操作记为 A 验收通过。人工全流程仍未完成。原阿洛容器、挂载、公开配置校验值及私密环境文件元数据与本轮基线一致；不读取真实 Key，不迁移数据、不调用模型、不部署云端。下文历史地址/结果不替代当前同源实例的验收。

## 本轮剩余认证验收进展

### 已确认的问题及隔离修复

用户在准确聊天地址退出后看到了登录表单，但主站 `GET /api/identity` 仍为 200。Keycloak 事件中聊天退出 sid 摘要分别为 `f2a0357d…`、`a0c80b68…`，主站有效会话绑定 `4abb26db…`；用户主体摘要相同。现有 backchannel 按 issuer/sid 结束会话，不能把另一 sid 的退出当作当前主站会话退出。后续用户手动退出主站，`same-origin-observation-manual-main-logout.json` 确认该人工身份有效会话为 0。

源码还确认主站 `/ai-tutor` 原来直接跳 `/c/new`，不会主动协调已经存在的聊天会话；把它视为旧会话复用的入口缺口。另一个独立问题是隔离网关误挂原实例 `integration/arlo/shell/filter.conf`，而非已经改写域名的隔离副本。旧阿洛文件本身未修改。

只在 so-app 开启 `ALGOVERSE_ARLO_OIDC_HANDOFF=true`，调用链现为：

```text
主站已验证的 Better Auth 会话
 → /ai-tutor
 → chat-so 的 /algoverse-shell/identity-entry.html
 → 保存受限的聊天目标（LibreChat 原生 post_login_redirect_to）
 → /oauth/openid
 → Keycloak 原生授权码/PKCE
 → /oauth/openid/callback
 → LibreChat 原生 Cookie/用户解析
 → 原生前端恢复聊天目标
```

入口不读取密码、Key 或 Token，不签发会话、不判断用户权限。只保存 `/c/new` 与已校验的 spec/av_topic/av_run；目标不能为外站、登录页或任意参数。入口页面 no-store、禁止嵌入、脚本限同源。关闭开关后主站恢复原直接入口，其他实例默认不启用。隔离导航现挂载专用副本，主站链接统一指向 portal-so，AI 助教链接回主站受控入口。

### 协议与页面验收分开记录

| 项目 | 实测结果 | 证据 |
| --- | --- | --- |
| 合成 A/B 原生登录、免第二次密码、issuer/sub 一致 | 通过 | same-origin-dual-account-protocol.json，94 项均通过 |
| 主站退出→聊天旧 bearer、旧 refresh、主站旧 Cookie | 均拒绝；bearer 在自然过期前已拒绝 | 同上 |
| 聊天退出→主站旧 Cookie、聊天旧 bearer/refresh | 均拒绝 | 同上 |
| 同一用户的另一独立会话 | 仍有效，未错误扩大为全设备退出 | 同上 |
| B 访问 A 的主站记录、消息、记忆、测试 Key 元数据、附件 | 列表不泄露；直接消息/附件访问拒绝；主站记录更新 404 | 同上 |
| 切换 B 后发送旧 A bearer | 401；不清掉 B 的有效刷新 Cookie；B 会话继续正常 | 同上 |
| A 再登录后的主站/Mongo 用户 ID、历史、记忆、附件、测试 Key 元数据 | 保留 | 同上 |
| 游客记录→正式账号 | 不自动认领；退出后回游客命名空间 | 同上；主站记录当前仍是原文件存储，不等于 PostgreSQL 业务表已建设 |
| 安全目标、路由引用、存储不可用的入口测试 | 9 项通过 | tests/arlo-integration.test.mjs、tests/identity-entry.test.mjs |
| 原阿洛保全 | 容器/挂载、所列公开文件校验值、私密环境文件元数据一致 | arlo-preservation-current.json |
| 人工浏览器执行新入口脚本与目标恢复 | 待验收 | 不以协议客户端替代浏览器 |
| 人工双向退出、A/B 界面隔离与切换残留 | 待验收 | 每次只发一个步骤 |

协议客户端只发真实 HTTPS 请求，不控制浏览器；新入口脚本另由纯 JS 测试验证，完整浏览器执行仍须人工确认。合成聊天使用原生导入，不是模型生成的多轮上下文测试。Key 测试只写明确无效的占位值，查询仅取有效期元数据，不读取真实 Key。保留所有合成记录，不清空集合。

失败记录保留：第一次 User-Agent 不符合原生文件路由要求，文件操作没有通过；第二次登录回到原生登录页，未保存其错误枚举，具体原因未确认。等待原生限流窗口并修正客户端标识后的 85 项检查通过（before-entry-fix.json）；入口修正后的完整 94 项再通过。没有通过关闭 TLS、限流、原生 UA 校验或认证逻辑让测试变绿。

### 限制与回滚

新入口依赖固定 LibreChat v0.8.9 的原生 `post_login_redirect_to` 协议，升级前须复核。浏览器禁止 sessionStorage 时仍走原生认证，但聊天目标引用可能退回默认页，当前未做人工作用验证。项目/文件夹、公式渲染、工具、真实模型上下文、停止/流式及付费请求不属于本轮认证协议的通过项。

本轮只更新隔离 so-app 与网关，未重建 so-librechat、Keycloak 或数据库。旧 so-app 镜像的原始 digest 已无法由 Docker 重新标记，未声称保存了旧镜像快照，也未提交带凭证的容器快照。当前功能回退使用关闭入口开关和保留的导航副本；尚未演练。原完整阿洛实例与数据不在本轮替换范围。连续验收尚未结束，CA 仍按原约定保留，结束后须按指纹精确移除并核验基线。

## 正式接入的功能保全约束（2026-11-29）

用户已明确：`P2A-No-Inference` 只做认证验证，不能作为正式阿洛替代品。正式目标是将经过验收的认证、顶部导航和页面衔接接入原来功能完整的 LibreChat。原生聊天功能不重写。

| 必须保留 | 后续正式接入前的验收要求 | 当前范围 |
| --- | --- | --- |
| DeepSeek、千问和其他已有模型 | 复用原实际挂载的 YAML、模型标识、服务商地址和原生选择界面；逐项比对，不能只检查模型列表 | 原配置保留；隔离实例不调用供应商 |
| BYOK、模型/服务商配置 | 原用户仍能管理自己的 Key；同一用户重新登录后仍关联原记录；不同用户不能访问 | 本轮只用明确无效的合成凭证测试原生元数据接口，不读取真实 Key |
| 原 MongoDB 与用户 ID | 保留原用户 `_id`、记录归属和全部集合；绑定 OIDC 前独立设计并审核身份映射 | 原库不读写、不迁移；保留原容器与卷 |
| 凭证加密配置 | 保留原 CREDS_KEY/CREDS_IV 及实际版本所需材料，不用 P2-A 新值覆盖；恢复演练验证可用性，日志不含密钥 | 仅记录原环境文件元数据，不读取其内容 |
| 历史与上下文 | 原对话树、分支、恢复、多轮、长上下文及原生截断行为回归 | 认证实例仅导入合成历史，不代表推理上下文已验收 |
| 长期记忆 | 原记忆记录、用户隔离、设置与实际注入回归；区分手动记忆和自动提取 | 认证阶段仅验证原生记录和归属，不开启付费提取 |
| 项目/文件夹 | 保留原实例实际已有的入口、组织和操作能力；跨账号隔离及切换后缓存清理 | 完整 UI 回归待正式接入前执行，不开发新工作区 |
| 附件及存储 | 保留上传、图片、应用数据卷和原文件标识；原生列表、预览、下载及权限回归 | 当前只在隔离卷写合成小文件；不读取真实附件 |
| 公式、原生工具和设置 | 公式渲染、工具入口、设置、模型切换、流式输出、停止生成逐项检查 | 不因只做认证而宣称这些已在完整系统回归 |

原实例保全基线：`.poc/identity/evidence/arlo-preservation-baseline.json`；复核使用 `same-origin/preservation-baseline.mjs --compare`。该基线只包含原容器 ID/镜像/挂载/状态、公开源文件校验值和私密环境文件元数据，不读取数据库正文或凭证。基线比较不等同于备份恢复或数据内容完整性验收。

正式切换门槛：完成当前认证验收 → 原库/文件/加密配置安全备份及恢复演练 → 经双端所有权验证的显式身份绑定（禁止按同邮箱自动合并）→ 在受控副本上做上表完整回归 → 单独批准入口切换与回滚演练。保留原用户 ID 是前提，不能把隔离库新账号当作原账号替代。不得把隔离环境禁推理规则、测试 endpoint、测试凭证或缩减配置直接带入完整阿洛。

同源验收工具使用原生 HTTP API 和预置合成账号，不控制浏览器。首次扩展协议测试的 User-Agent 未被原生文件路由识别，导致文件操作未完成；失败证据保留为 `same-origin-dual-account-useragent-failure.json`，仅修正协议客户端标识，不修改 LibreChat、中间件、限流或权限。该次测试不能写成附件上传通过。

## 当前实现

首次未登录访问直接显示原首页，不再跳转至独立欢迎页。首页中央的原生 `dialog` 提供登录、注册和游客入口；关闭、Escape 和游客选择会保存展示偏好，右上角仍可主动打开。

以用户最新提供图片中的登录卡片为视觉依据。截图中的聊天应用工具栏不属于产品界面。按 420px 卡片宽度换算了品牌、标题、输入框、按钮、分割线的比例，并从图片取样了米白底、森林绿和灰色文字。当前 Keycloak 主题资源为 `algoverse-auth-v3.css`，使用新文件名避免浏览器继续使用上一版缓存。

| 项目 | 本版处理 |
| --- | --- |
| 卡片 | 420px，米白色轻渐变，24px 圆角，细边框与柔和阴影 |
| 品牌 | 居中 ALGOVERSE，增加字距 |
| 主标题 | 欢迎来到智算万象；桌面 38px，与参考比例对齐 |
| 副标题 | 开启你的计算机科学探索之旅 |
| 输入框 | Keycloak 原生字段；桌面高度 64px，框内提示，保留可访问标签 |
| 密码图标 | Iconify 的眼睛图标；切换行为由原生 `passwordVisibility.js` 处理 |
| 主按钮 | 参考图取样约 `#214C38`；原生登录按钮高度 72px |
| 注册入口 | 登录按钮下方“还没有账号？立即注册” |
| 底部 | 细分割线，居中游客入口与箭头 |
| 手机 | 按窄屏缩放字号、输入框、按钮和内边距；原生注册保留所有必填字段 |

尚未由用户确认本版实际渲染与参考图完全一致。字体、浏览器缩放和屏幕尺寸会影响最终像素，不能把源码尺寸或 HTTP 检查当作视觉验收。

## 安全交互边界

本项目现有 Better Auth Generic OAuth 通过授权码、PKCE、state、nonce 接入 Keycloak。主站调用返回授权 URL；真实密码表单位于 Keycloak，提交地址仍是其原生 `loginAction` / `registrationAction`。这与官方描述的 OIDC 跳转流程一致，主题继承也是官方支持的定制方式。[Keycloak OIDC 说明](https://www.keycloak.org/securing-apps/javascript-adapter)、[官方主题文档](https://www.keycloak.org/ui-customization/themes)。

因此：**首页弹窗是认证入口，图中的真实邮箱/密码表单在同风格 Keycloak 页面。** 本轮没有新增主站密码接口、代理转交密码、Direct Grant、iframe 或另一套账号系统。不能将其描述成“已把 Keycloak 密码表单嵌入主站 Modal”。

Keycloak 继续继承官方 `login.ftl`、`register.ftl`、字段校验、会话检查和密码显隐脚本。新增模板只扩展原生 footer；新增展示脚本只设置 placeholder，既不读取字段值，也不提交表单。脚本未执行时保留可见标签，避免空白字段无法识别。

原生注册页面保留现有身份源要求的全部字段，不为缩小窗口而隐藏必填资料或修改用户属性配置。原生注册、找回密码、错误提示、MFA 等认证行为继续由 Keycloak 负责。

## 地址和请求链路

- 原首页：`https://app.p2a.localhost:3443/`。
- 主动打开入口：`https://app.p2a.localhost:3443/?auth=login`。
- 注册入口：`https://app.p2a.localhost:3443/?auth=register`。
- 点击登录或注册后进入 `https://auth.p2a.localhost:3443` 的原生表单。
- `/welcome` 保留为旧链接和已注册退出回调的兼容地址，随后回到首页，不再展示独立页面。
- `/login`、`/register` 兼容链接回到首页弹窗，并保留安全验证后的站内返回地址。
- `http://127.0.0.1:3000` 未切换隔离认证配置；本轮验收使用上述完整主站隔离实例。
- 现用阿洛 `http://localhost:3088` 保持原状。

```text
首页入口
 → Better Auth /api/auth/sign-in/social
 → Keycloak 原生登录 / 注册表单
 → 主站 /api/auth/callback/keycloak-p2a
 → 原页面地址、参数和锚点
 → 阿洛 /oauth/openid
 → 同一 Keycloak 会话，免再次输入密码
 → LibreChat 原生回调及 MongoDB 用户映射
```

关闭和游客选择使用原有同源 POST `/api/identity/guest` 保存偏好，新增 JSON 响应模式以避免页面跳转。偏好 Cookie 和本地存储不是登录凭证，不授予阿洛权限。Keycloak 的关闭和游客链接回主站 `?auth=guest`，主站随后保存偏好并关闭入口。

登录前只在当前标签页保存站内路径、滚动位置和时间，成功回到同一路径时尝试恢复。未将密码、Token 或密钥存入浏览器存储。滚动位置的实际效果仍需人工验证。

## 修改文件

| 文件 | 用途 |
| --- | --- |
| `src/components/AuthEntryProvider.tsx` | 共享身份状态、弹窗、模式切换、偏好及返回位置 |
| `src/components/auth-modal.css` | 首页弹窗视觉、响应式和淡入淡出 |
| `src/components/AccountEntry.tsx`、`account-entry.css` | 导航栏主动登录与原退出入口 |
| `src/app/layout.tsx` | 安装共享入口，保留原页面内容 |
| `src/proxy.ts` | 取消未登录访问的欢迎页强制跳转 |
| `src/app/welcome/page.tsx`、`login/page.tsx`、`register/page.tsx` | 旧地址兼容跳转 |
| `src/app/api/identity/route.ts` | 返回展示偏好，不改变身份验证 |
| `src/app/api/identity/guest/route.ts` | 为弹窗提供同源 JSON 偏好响应 |
| `.poc/identity/keycloak-theme/p2a/login/theme.properties` | 继承官方主题，选择新样式、展示脚本和图标类 |
| 同目录 `footer.ftl`、`messages/` | 原生表单品牌、文案、关闭和游客入口 |
| 同目录 `resources/css/algoverse-auth-v3.css` | 参考图对应的真实认证卡片样式 |
| 同目录 `resources/js/form-presentation-v1.js` | 原生字段框内提示，仅展示处理 |
| 同目录 `resources/img/` | 从 Iconify 官方 API 获取的 Lucide 静态图标 |
| `.poc/identity/main/nginx.conf` | 隔离身份页使用主题自带返回入口，移除旧的额外底部注入链接 |
| `.poc/identity/main/protocol-checks.mjs`、`check-theme-assets.mjs` | 实际 HTTPS、原生表单和静态资源验证 |

本轮没有安装新依赖、增加服务、修改数据库结构、导入 CA、修改首页内容或原首页样式、修改实验引擎、修改现用阿洛或部署 Railway。构建复用现有依赖层。图标来源：[Iconify Lucide](https://icon-sets.iconify.design/lucide/)。

## 验证证据与边界

- `modal-entry-protocol.json`：入口改为 Modal 后的完整协议回归，116 个断言通过；包含双账号隔离、双向退出、历史恢复。该记录在本轮参考图精修前完成，不代表精修后的视觉验收。
- `themed-entry-protocol.json`：参考图精修版于北京时间 23:21:17 完成，74 次实际 HTTP 请求、82 个断言通过、0 个失败；真实请求加载的是 `algoverse-auth-v3.css`。
- `themed-entry-assets.json`：当前主题实际图标资源的 HTTPS 返回结果。
- `modal-entry-database.json`：隔离 PostgreSQL/MongoDB 身份映射、签名退出事件及现用阿洛聚合计数。
- `themed-entry-pre-reference.json`：此前主题测试存档，不能当作用户对参考图精修版的认可。

所有自动测试均为 HTTPS 协议客户端，不是浏览器自动化；使用公共 CA 验证 TLS，只写合成账号和数据，模型请求为 0。没有提高限流或关闭安全检查。

精修版实测中，原生注册成功创建主站会话；甲、乙登录后的主站返回参数和锚点保持，随后进入阿洛均没有第二次密码表单，原生刷新和用户接口均为 200。主站退出后旧 Cookie 和尚未自然到期的聊天令牌被拒绝；从聊天退出后主站旧会话也被拒绝。

23:22:24 的只读数据库汇总确认：甲、乙在 PostgreSQL 和 MongoDB 的 subject 摘要分别相同，且两人 subject 不同；两人均为普通 USER。乙退出后有效主站会话为 0。现用阿洛仍为 4 个用户、9 个会话、53 条消息、11 个附件，容器启动时间未变。新注册测试记录仅存在隔离库，未迁移真实数据。

实际主题的三个图标资源全部返回 200。主站构建、类型检查、展示脚本语法检查和差异格式检查通过；原首页内容、原首页样式、实验算法及现用阿洛集成文件的差异检查为 0。

用户已实际查看前两版页面并提出本次参考图。本版仍需人工验证：视觉比例、密码显隐点击、登录/注册切换、游客和关闭后的不重复弹出、手机显示、登录后的滚动恢复、退出后的界面状态。测试工具能验证服务端链路，不能替代这些界面操作。

## 重复运行

```powershell
# 当前主题下的认证入口回归，只使用合成数据
node .poc/identity/main/protocol-checks.mjs --themed-entry --entry-smoke

# 只读验证实际图标资源
node .poc/identity/main/check-theme-assets.mjs

# 只读采集身份映射和退出事件
node .poc/identity/main/collect-evidence.mjs --modal-entry
```

本轮只更新已存在的 P2-A 主站和主题挂载，不重新初始化环境，不删除卷或数据。身份后端与数据库结构未改，原有整套 P2-A 回滚脚本仍保留。前一版主题文件也保留；本轮未实际运行回滚演练。
