# 首页认证弹窗与 Keycloak 主题验收

日期：2026-11-28，北京时间。

> 2026-11-29 最新状态：用户已确认门户 HTTPS 无警告、首页真实账号密码框，以及登录后可进入隔离阿洛。10:53:28—10:53:31 的网关链路和 PostgreSQL/MongoDB 身份摘要支持单账号实际 SSO；不是只凭界面判断。22 项原生协议检查已通过。当前继续验收人工双向退出、合成 A/B 隔离和切换账号残留，尚未整体通过。用户第一次报告阿洛已退出后，主站仍返回用户信息；当时网关没有新的聊天退出请求，故不能判定跨端退出成功，也尚不能确定原因。当前按单步骤核对准确实例。原阿洛不切换、不删除；本轮不调用模型，不部署云端。下文历史地址/结果不替代当前同源实例的验收。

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
