# 阿洛原生接入：本地阶段

> 当前本地统一账号入口见 [DEV-ALL.md](../../DEV-ALL.md)。主站直接使用 LibreChat 的账号、会话和 MongoDB。

> 最新简体中文资源、默认语言及实测范围见根目录 [ARLO-LOCALIZATION.md](../../ARLO-LOCALIZATION.md)。当前英文目录的 4,070 个键均有中文资源；文件日期和外部服务原文等剩余项在报告中单列。

本目录只适配入口、教学预设、配色与代理。
聊天界面、认证、SSE、历史、记忆、附件、公式均使用 LibreChat。
主站弹窗嵌入原生账号表单。聊天照常在原生阿洛打开。

## 启动

在根目录运行 `npm run dev`。启动器复用原 MongoDB 和文件卷。首次启用时会更新原 API 容器的启动配置。预检和停止命令见 [DEV-ALL.md](../../DEV-ALL.md)。

前提：现有 `.poc/librechat/runtime/compose.yaml`、被忽略的安全环境文件及 Docker Desktop 可用。
沿用原项目名、数据库和卷，不创建新账号，不提取已有 Key。

在项目根目录执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File integration/arlo/Start-Arlo.ps1
```

主站导航变更后，先在主站运行时重新生成导航资源（只取匿名 Header）：

```powershell
node integration/arlo/build-navigation.mjs
```

首次生成会从 Iconify 下载 3 个 Lucide SVG，以后复用本地缓存。没有新增 npm 包。
设置 `ALGOVERSE_NAV_ORIGIN` 可改变主站根地址；只允许 HTTPS 或本机 HTTP，不接受凭证。
生成物和字体位于 `shell/`，修改生成的 Nginx filter 后需要重载网关。

修改绑定的 `librechat.yaml` 后，显式重载：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File integration/arlo/Start-Arlo.ps1 -ReloadConfig
```

重载会短暂中断正在生成的会话。卷和历史不会删除。

- 主站入口是 `http://localhost:3000/ai-tutor`。登录后直接打开原生聊天。
- 阿洛原生入口：`http://localhost:3088`。
- 原 POC 直连端口：`http://localhost:3087`。测试期间保留；不是生产旁路设计。
- 两个端口指向同一原生应用和数据库，不是两套账号。
- 原生注册/登录可继续使用 POC 账号。
- 自定义 Key 在原生界面的 Provider API keys 中配置。
- DeepSeek 与百炼北京的 Key 分开保存，端点名保持不变。
- 课程与实验入口直接打开聊天。顶部“学习资料”下载上下文，再在原生附件菜单上传。
- 实验结果下载按当前账号或游客身份校验归属。
- 不会自动共享整段旧聊天、答题记录或主站凭据。

## 开关与回滚

| 环境 | 默认行为 |
| --- | --- |
| Next 开发服务 | 新阿洛，地址默认为 localhost:3088 |
| Next 生产服务 | 继续旧版；必须由部署者显式切换 |
| `ALGOVERSE_ARLO_BACKEND=legacy` | 整体回退旧版，包括课程页助教 |
| `ALGOVERSE_ARLO_BACKEND=librechat` | 使用原生入口；故障时显示连接页，不偷偷调用旧模型 |
| `LIBRECHAT_PUBLIC_URL` | 原生站点根地址；生产必须 HTTPS，不接受凭证、查询、片段或子路径 |

生产切换示例仅表示待配置项；本阶段没有部署：

```text
ALGOVERSE_ARLO_BACKEND=librechat
LIBRECHAT_PUBLIC_URL=https://arlo.<正式域名>
```

旧版面向用户的入口已移除。历史 `/ai-tutor/legacy` 地址只清除旧偏好并转到当前入口。
旧 Cookie 和旧 agentId 不能再选择旧聊天。旧会话代码和数据仍完整保留，旧 ID 不会自动迁入 LibreChat。

运维全站回退：设置 `ALGOVERSE_ARLO_BACKEND=legacy` 并重新启动 Next 服务。
原生新历史留在 MongoDB，不会写回或覆盖旧历史。

若还需要撤销原生应用的阿洛品牌配置：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File integration/arlo/Start-Arlo.ps1 -Rollback
```

此命令停止 3088 代理，恢复原 POC 配置和 3087 端口。
它不会替代 Next 的全站开关，也不会删除卷。
不要执行卷删除命令。

## 免费检查

```powershell
node integration/arlo/free-checks.mjs
node --test tests/arlo-integration.test.mjs
npm run typecheck
npm run build
```

`free-checks.mjs` 只用 POC 的两个合成测试账号。
它不读取真实 Key，也不调用聊天、标题或模型接口。
它创建并删除自己命名的合成记忆，验证用户隔离。
证据只保存状态、公开配置和本次合成会话元数据。

## 原生功能范围

- 已启用原生历史、流式传输、模型选择、文本附件和数学公式渲染。
- 记忆存储与用户个性化使用原生实现；工具默认未勾选。
- 自动记忆提取 Agent 未配置，自动标题关闭。
- 用户主动打开记忆等工具可能触发额外模型调用。
- 当前教学预设窗口为 32768 Token，输出参数为 `max_tokens: 1024`；可在后续验收后调整。
- Nginx 请求体上限为 20 MiB。原生默认文件配置可能显示更高上限，超过代理限制会返回 413；生产前应统一限额并验证提示。
- 此原生聊天栈未增加 RAG、向量库、OCR、病毒扫描、Redis。统一身份服务仅存在于独立 P2-A 环境，尚未接入主站。
- 图片理解要另测具体视觉模型；文件上传成功不等于视觉识别通过。

这套 Compose 仅绑定本机地址，继承原 POC 的无外露 MongoDB。
它不是 Railway 的生产部署模板。
发布前需要 HTTPS、生产身份与注册策略、数据库认证、备份、文件限额及安全验收。
没有新增 npm 包或付费云资源。

## 设计与上游边界

参考 [One Page Love](https://onepagelove.com/) 的字体留白与主操作层级。
新增入口使用纸色纹理、森林绿和不等宽布局。导航复用既有 Header，图标来自 Iconify 的 Lucide。
原生应用通过官方主题配置与独立 CSS 调整颜色、纹理和控件圆角。
没有改动上游源码，也没有重写其渲染器。
导航位于原生 React root 外部，代理仅修改 HTML 文档，不接管认证、SSE 或聊天状态。
外层高度适配依赖固定 LibreChat 版本的 Root 容器，升级前需复查。
`/welcome` 仅为入口预览，登录和注册按钮暂不可用；未启用首次访问拦截。
P2-A 证书人工确认与真实 OIDC 登录验收通过后，才继续统一登录接线。

最新导航与入口结果见根目录 `AI-PORTAL-INTEGRATION.md`。早期模型实测见 `AI-INTEGRATION-RESULTS.md`。

## 账户菜单文案与退出验收

简体中文原生翻译 `com_nav_log_out` 已适配为“退出登录”。菜单图标、样式、点击事件及原生退出后端均未替换；删除账号仍为独立操作，不属于退出流程。

退出文案来源为 `locales/zh-Hans.json`。后续完整中文适配已扩展为同目录的分模块 JSON，仍复用原生国际化加载器。`prepare-locales.mjs` 校验固定 v0.8.9 的公开资源，生成合并词条，并更新入口的语言引用。生成物使用新内容哈希文件名，避免原生缓存保留旧译文。原生其他导入及认证代码保持原样，未安装依赖。

```powershell
node integration/arlo/prepare-locales.mjs
node integration/arlo/logout-checks.mjs
```

生成后校验并平滑重载代理即可，不需要重启 LibreChat 或数据库。当前生成物位于 `shell/locale.conf`、`locale-filter.conf`、`locale-provenance.json` 和两份带 `algoverse-` 内容哈希的 JS 资源。现用 3088 与独立 P2-A 聊天代理均加载该适配；3087 是保留的原始 POC 端口。升级 LibreChat 后，固定版本检查会拒绝直接套用，需重新检查资源结构。

2026-11-27：`evidence/logout-checks.json` 记录 14 项免费实测，使用既有合成账号。当前刷新会话退出后无法再签发令牌；同账号另一独立会话仍可刷新；账号可再次登录；历史、文件及记忆响应在退出前后保持一致。没有账号删除、数据删除或模型请求。

浏览器另验证：原账户菜单显示“退出登录”，包含原生 SVG 图标及 `select-item text-sm` 样式；点击后回到原生登录页，再访问 `/c/new` 仍停留在登录页，账户菜单与聊天输入框均不再显示。证据见 `evidence/logout-ui.json`。浏览器验证未读取或导出凭证值；API 检查只在内存使用合成账号的临时会话，报告不保存 Cookie、Bearer 或 Key。

源码链路为 `AccountSettings.tsx` → `AuthContext.tsx` → `POST /api/auth/logout` → `LogoutController.js` → `AuthService.logoutUser`。后端按当前用户与刷新令牌查找并删除会话，清除会话 Cookie；前端清除当前 token/用户状态并转到 `/login`。删除账号单独使用 `DELETE /api/user/delete`，菜单退出不调用它。主站学习与实验记录接口不在退出调用链中，本轮未改动它们。

退出会清理原生临时草稿和会话缓存，这与保留已保存的对话、附件和个人数据不同。上述运行验收针对当前本地原生登录；完整 OIDC 退出与跨端注销仍需 P2-A 证书放行后的独立验收，不能用本次结果替代。
