# 阿洛一体化：入口与导航实施记录

日期：2026-11-27，Asia/Shanghai。

**本地入口和导航改造已完成。统一登录仍处于 P2-A 隔离验证阶段，尚未接入主站，也未切换生产。**

用户明确选择：本地证书尚未人工确认，先做不依赖登录的改造。本轮没有把两套现有登录冒充为统一登录。没有新增依赖、云服务、付费模型请求或 Git 提交。

## 1. 需求完成情况

| 需求 | 当前结果 | 边界 |
| --- | --- | --- |
| AI 助教直接进入新版 | 已完成 | 开发环境 `/ai-tutor` 健康检查后直接 307 到原生 LibreChat；故障只显示重连页 |
| 移除“换了新底座”过渡页 | 已完成 | 不再显示品牌过渡、上下文选择或旧版切换页面 |
| 移除用户旧版入口 | 已完成 | 旧 `/legacy` 地址转到当前入口；旧偏好 Cookie 与旧会话 ID 不能选择旧系统 |
| 保留旧代码及回滚 | 已完成 | 保留旧聊天、旧历史接口与数据；仅运维服务端开关可回退 |
| 复用现有顶部导航 | 已完成 | 匿名读取既有 Header SSR，保留现有样式与手机菜单；未修改 Header 或首页源码 |
| 原生底部主站跳转链接 | 已移除 | 使用原生 `CUSTOM_FOOTER` 配置，不通过隐藏聊天组件实现 |
| 登录、注册返回主站 | 已加入 | LibreChat HTML 共用顶栏；隔离 Keycloak 原生表单附加返回链接 |
| 原生聊天功能 | 原实现保留 | 未修改上游源码、聊天状态、侧边栏、模型选择、设置、记忆、上传、SSE 或公式渲染器 |
| 登录、注册、游客入口 | 仅完成预览 | `/welcome` 有三个入口；登录与注册暂不可用，游客可进入主站 |
| 首次访问自动显示入口 | 未启用 | 必须等待身份链路验收，避免把用户挡在不可用登录页 |
| 登录一次访问所有功能 | 尚未验收、未上线 | 不能用现有 HTTP 原生登录代替 P2-A OIDC 互通验收 |

生产模式仍保留原有默认行为；本轮未设置生产切换变量。以上“直接进入新版”指本地已启用 LibreChat 的开发运行环境。

## 2. 当前实际链路

```text
AlgoVerse 页面中的 AI 助教链接
  → GET http://127.0.0.1:3000/ai-tutor
  → NativeTutorPage：运维开关 + 原生 /health 检查
  → 307 http://localhost:3088/c/new?spec=arlo-deepseek-flash
  → Nginx：仅对 HTML 插入导航与外层布局资源
  → LibreChat 原生 React 页面、原生认证与原生业务接口
```

课程入口的实测跳转为：

```text
/ai-tutor?topic=binary-search
  → /c/new?spec=arlo-deepseek-flash&av_topic=binary-search
  → 顶部“学习资料”链接
  → 主站 /api/ai/arlo/context?topic=binary-search
  → 用户下载，再使用原生附件上传
```

`av_topic`、`av_run` 只传格式校验后的引用 ID。不会传聊天正文、Key 或身份凭据。实验资料下载继续执行原有所有权校验。没有自动读取、自动上传或暗中共享旧对话；旧 agentId 不会自动迁移为新会话。

本轮免费检查实际访问了原生登录、配置、历史、文件和记忆接口，但没有发起聊天生成请求。之前阶段的两次 DeepSeek 真实模型证据仍在 `AI-INTEGRATION-RESULTS.md`；本报告不把历史模型测试记作本轮测试。

## 3. 导航实现与依赖

| 文件 | 职责 |
| --- | --- |
| `src/app/ai-tutor/NativeTutorPage.tsx` | 直接跳转、离线重连页、运维回滚选择 |
| `src/lib/arloIntegration.ts` | 可信原生根地址、健康检查、白名单业务引用 |
| `src/app/ai-tutor/legacy/route.ts` | 历史入口转到当前入口，清除旧偏好 |
| `src/app/ai-tutor/native/route.ts` | 清除旧偏好并保留白名单上下文参数 |
| `src/app/welcome/page.tsx`、`welcome.css` | 入口预览，明确提示统一登录未开放 |
| `integration/arlo/build-navigation.mjs` | 获取匿名首页 SSR，提取现有 Header、复制 CSS 与字体，生成代理资源 |
| `integration/arlo/shell/navigation.html`、`filter.conf` | 构建生成的导航 HTML 及注入规则 |
| `integration/arlo/shell/header.css`、`home-sc.woff` | 复用原首页样式与现有中文字体 |
| `integration/arlo/shell/navigation.js` | 新增导航的手机菜单、外层高度与资料下载链接 |
| `integration/arlo/shell/layout.css` | 新导航和原生页面外层可用高度，不重写聊天控件 |
| `integration/arlo/shell/provenance.json` | 匿名来源、生成时间、Header 哈希与 Iconify 来源 |
| `integration/arlo/nginx.conf`、`compose.yaml` | 静态资源、HTML 注入、关闭原生底部链接 |
| `integration/arlo/Start-Arlo.ps1` | 安全重载、保留卷及原有配置回滚 |
| `.poc/identity/nginx.conf`、`proxy-headers.conf` | 隔离身份栈的导航、返回入口及显式 HTTPS 转发头 |
| `.poc/identity/compose.yaml` | 挂载导航与返回入口资源，关闭隔离聊天底部链接 |

页面是原生顶层 LibreChat，不使用 iframe。新增导航在 `#root` 外部；React 仍独立管理原生页面。代理只替换 HTML，JSON 和 SSE 直接转发，未引入新的模型调用层。

Header 来自 `src/components/Header.tsx` 的匿名 SSR；导航依赖 `src/lib/navigation.ts`，样式来自 `src/app/home-editorial.css`。这三个来源文件未改动。图标复用 Iconify 的 Lucide triangle、arrow-up-right、menu，缓存到本地；不引入图标依赖。

新增预览页参考 One Page Love 的字体层级与留白，采用纸色纹理、森林绿、不等宽布局和短文案。原生 LibreChat 界面按用户要求保留，不套用新的聊天设计。

## 4. 统一身份的真实状态

现有 P2-A 使用独立 Keycloak、PostgreSQL、LibreChat、MongoDB 与 Next/Better Auth 验证端，只使用合成身份。两个 OIDC Client 分开注册，分别建立本机应用会话，没有共享 Cookie、伪造令牌或绕过 LibreChat 安全认证。

本轮对隔离代理同步加入导航与返回主站入口，未改身份源和数据库内容。由于用户尚未处理三个本地证书警告，以下内容仍未验收：

- 从主站验证端登录后进入 LibreChat，无需再次输入密码。
- 比较两端实际用户的 issuer/subject，确认账号映射。
- 新用户从统一注册到两端首次访问。
- OAuth Token 在真实回调后的持久化加密、会话续期及完整注销行为。
- 正式主站接入 Better Auth 后的页面访问控制。
- 游客学习进度和实验记录在用户确认后的归属迁移。

不能因为 discovery、配置或授权重定向可用，就宣称账号互通成功。`/welcome` 暂不启用身份动作或首次访问拦截，避免新增第二套密码账号。

现用 HTTP 阿洛仍沿用 LibreChat 原生登录；它没有接入 P2-A 身份源。游客入口只进入当前主站，不能绕过阿洛的原生登录。

## 5. 实测与证据

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 入口配置与引用参数单元测试 | 5 项通过 | `node --test tests/arlo-integration.test.mjs` |
| TypeScript | 通过 | `npm run typecheck` |
| Next 生产构建 | 通过 | `npm run build`，生成 187 个静态页面；未部署 |
| 原生认证、隔离与导航免费检查 | 28 项通过 | `integration/arlo/evidence/free-checks.json` |
| P2-A 预检查 | 10 项通过 | `.poc/identity/evidence/preflight.json` |
| P2-A 负向认证检查 | 7 项通过 | `.poc/identity/evidence/security-checks.json` |
| 桌面浏览器 | 1280×720 通过 | 实际导航顶边 0，底边约 75.8；原生 root 从约 75.8 到 720 |
| 手机浏览器 | 390×844 通过 | 原生输入框可见，消息输入区底边 786；无页面横向溢出；菜单展开及 Escape 收起通过 |
| 原生公式与附件展示 | 通过 | 加载此前合成会话，两处 `.katex` 及 `arlo-code.py` 附件仍展示 |
| 课程直达与资料入口 | 通过 | 浏览器观察实际 307 目标及“学习资料”下载 URL |
| 未登录登录/注册页顶栏 | HTML 检查通过 | 原生 `/login`、`/register` 返回的 HTML 含顶栏及返回主站；当前浏览器已有原生登录，进入登录页会被原生逻辑转回聊天 |
| 完整 SSO、真实注册、真实模型生成 | 本轮未执行 | 不能标记通过 |

免费检查只使用原 POC 的两个合成账号，创建并清理自命名合成记忆；不读取真实 Key，不调用模型。手机检查验证的是 CSS 视口，未验证真实手机系统键盘、相机权限或拍照上传。课程资料链接的额外手机断点未单独取得有效测量，不能据此扩展为全机型通过。

## 6. 发现并修复的问题

以下问题有实际运行证据，已在本轮修复：

1. **原生高度覆盖外层布局。** 原生 CSS 后加载，将 root 重新设为整屏高度；原生聚焦/滚动后顶栏跑出视口。提高外层 root 规则优先级，保留原生 banner 高度偏移，桌面和手机复查通过。
2. **重载启动顺序。** API 与代理同时重启时，代理曾因上游 DNS 尚未就绪退出。重载改为先重启 API、等待健康，再重启代理；服务已恢复，数据卷保留。
3. **隔离代理转发头继承。** 位置级新增 `Accept-Encoding` 会使 Nginx 不再继承上层全部 `proxy_set_header`，造成 HTTPS Origin 判断失败。每个代理位置改为包含完整固定转发头；禁用密码授权等 17 项检查重新通过。
4. **旧偏好继续进入旧版。** 原入口按旧 Cookie 或旧 ID 选择旧聊天，与移除用户旧入口的目标冲突；现仅由运维开关选择旧实现。

## 7. 已知限制与风险

- 导航是既有 Header 的构建快照。主站导航更新后需要重新运行生成脚本并重载代理；没有第二份手写菜单数据，但生成物不是实时 React 共享组件。
- 原生外层高度选择器依赖固定 LibreChat 版本的 Root DOM。升级原生版本前必须重验高度、banner、侧栏、弹窗、手机菜单和输入框。
- 当前以原生站点子域/端口作为顶层页面。导航让功能相互可达，但不能替代尚未完成的统一登录与账号归属。
- 当前教学上下文仍由用户下载后上传，未实现自动附件桥接；这是保留原生上传能力的现阶段边界。
- 旧版数据未删除也未迁移。运维回退后，新 MongoDB 历史不会自动写回旧存储。
- 原有视觉模型、PDF/Word/RAG、安全扫描、代理 20 MiB 与原生文件限额不一致等限制没有在本轮扩大或修复。记忆存储存在，不等于自动长期记忆提取已启用。
- 新导航脚本为本站静态资源。生产采用严格 CSP 时，需要验证该资源能加载；不得以放宽认证或跨站策略解决问题。
- Keycloak 返回链接为外层附加链接，没有更改原生登录表单；证书页之后的视觉与键盘验收仍待执行。

## 8. 保留范围与回滚

本轮没有修改首页、既有 Header、学习路径源码、实验页面、真实实验引擎、实验 AI 推理、主项目依赖或锁文件。旧 `LegacyTutorPage.tsx`、`LegacyLessonTutor.tsx` 和旧接口仍保留。没有删除会话、用户、附件或数据卷，也没有迁移真实数据。

运维回退方式：设置 `ALGOVERSE_ARLO_BACKEND=legacy` 后重启 Next。用户界面不再暴露回退链接；历史 `/ai-tutor/legacy` 也不会重新开启旧系统。

若要仅撤销原生品牌代理，可运行 `integration/arlo/Start-Arlo.ps1 -Rollback`，停止 3088 网关并恢复原 POC 3087 配置，保留所有数据卷。它与 Next 运维入口开关是两项操作，不会自动互相替代。

P2-A 可以单独停止，不影响原生现用阿洛数据库。禁止使用删除卷的清理命令作为回滚。

## 9. 后续实施顺序

1. 用户完成三个隔离页签的本地证书人工确认，再恢复合成账号浏览器登录验收。
2. 观察两端完整授权码链路；核对 issuer/subject、第二端免输密码、权限隔离及会话安全，补齐 `P2A-IDENTITY-POC.md` 的实际证据。
3. 在独立主站验证环境接入已选身份机制；使欢迎页登录、注册、游客动作真正可用，再测试首次访问选择与任意功能跳转。
4. 完成游客学习进度和实验记录的受控认领、去重、审计及回滚验证，保留原有访客数据。
5. 联合验收原生聊天、业务联动、注销、移动端及故障恢复。通过后才制定生产切换窗口与回滚演练；本轮不提前切换。

不重新开发聊天，不引入另一套密码账号，不将实验中心改成聊天机器人。实验中心共享模型服务仍是独立后续任务。
