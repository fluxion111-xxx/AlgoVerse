# 阿洛简体中文本地化记录

浏览器验收于 2026-11-27 完成。最终资源于 2026-11-28 在本地服务恢复后复验通过（北京时间）。

当前本地新版阿洛已加载完整的原生简体中文词条补充。未切换生产，未开发文件夹工作区，未增加依赖，也未调用模型。

## 本地化结果

原生英文目录有 4,070 个词条。原简体中文目录有 1,447 项，其中缺少 2,685 个当前英文键，因此大量页面会回退为英文。

现已补齐这 2,685 项。定制资源共覆盖 2,771 项，包括新增词条、旧译文修订和此前的“退出登录”适配。合并后保留 4,132 个中文资源键，其中包含上游中文目录的旧键；当前英文目录的键缺失数为 0。这是**词条覆盖率**，不代表每个功能都已端到端测试。

已统一的范围：

- 上下文窗口、Token 用量、输入输出、缓存、费用、摘要及超限提示。
- 输入框提示、附件与工具、上传方式、文件类型、文件管理和预览提示。
- 项目列表、空状态、新建及编辑弹窗、项目文件与指令。
- 账户菜单、登录注册、表单校验、账号安全和常见认证错误。
- 通用、对话、语音、数据与隐私、账户、Langfuse、快捷键及语言列表。
- 智能体、技能、MCP、搜索、内容预览、分享及常见工具提示。
- 现有后台任务、运行记录、定时任务、代码环境和频道模块的原生词条。

最后一组只补充翻译，没有启用功能、连接服务、运行工具、建立代码环境或开发工作区。模型名、API、API Key、Token、OAuth、MCP、JSON 等保留原名；用户消息、对话标题和文件名不做强制翻译。

## 实现方式

主要复用 LibreChat 的 `i18next`、`useLocalize` 和原生语言资源加载器。没有重写聊天组件，也没有给界面覆盖一层中文文字。

`prepare-locales.mjs` 合并上游简体中文与本地 JSON 词条。生成资源保持固定 v0.8.9 的 Rolldown 导出契约 `t.default`，同时保留原生命名资源。原生入口仅更新中文资源引用，其他代码逐字节保持一致。

生成前会检查已知上游资源哈希、词条名称、重复覆盖、插值变量、富文本标签和短句长度。新文案每句不超过 15 个汉字。新资源使用内容哈希地址，避免原生语言缓存继续显示旧文案；已发布的旧资源保留给尚未刷新的页面。

少量上游共享组件没有国际化键，直接写死英文。为此在现有外层脚本加入有限的标签适配：仅处理明确的无障碍属性和共享控件固定槽位，例如显示内容、侧栏宽度、分页、空表格、删除按钮及附件类型。该适配跟随文档语言，可恢复其他语言；不读认证状态、存储、消息正文或凭证，不替换图标、样式或事件。它属于上游版本耦合点，升级时必须复查。

登录 Logo 的既有隐藏规则只扩充了中文表单标签选择器，继续隐藏占位，不改变其他布局。

## 默认语言与保存

首次请求没有 `lang` 偏好时，本地聊天代理设置 `lang=zh-Hans`，有效期 365 天。这只是语言偏好 Cookie，不是身份凭证。已有明确语言选择不会覆盖。

原生设置继续保存语言 Cookie 和本地偏好。刷新、退出与重新登录均复用原生机制。选择英语仍可切换，切回简体中文后也能保留。

本轮没有改动认证逻辑、数据库模式、历史、上传处理、上下文算法、模型参数或推理接口。首页、学习路径、实验引擎和主项目依赖没有修改。P2-A 只同步语言配置，不代表统一登录验收已完成。

## 修改文件

| 文件 | 用途 |
| --- | --- |
| `integration/arlo/locales/zh-Hans.json` | 沿用退出登录适配，补充页脚译文 |
| `locales/account.zh-Hans.json` | 账号、安全及权限 |
| `locales/agents-skills.zh-Hans.json` | 智能体与技能 |
| `locales/auth-errors.zh-Hans.json` | 登录认证、上传及模型错误 |
| `locales/channels.zh-Hans.json` | 原生频道与 Slack 界面 |
| `locales/chat.zh-Hans.json` | 上下文、输入、上传与项目 |
| `locales/code.zh-Hans.json` | 现有代码环境文案，不启用功能 |
| `locales/common.zh-Hans.json` | 通用操作、工具及空状态 |
| `locales/details.zh-Hans.json` | 文件、用量、提示及说明 |
| `locales/greetings.zh-Hans.json` | 欢迎语 |
| `locales/insights.zh-Hans.json` | 智能体与使用分析 |
| `locales/interaction.zh-Hans.json` | 消息交互与无障碍提示 |
| `locales/langfuse.zh-Hans.json` | 连接与提示词同步文案 |
| `locales/language-names.zh-Hans.json` | 中文语言名称列表 |
| `locales/lia.zh-Hans.json` | 原生像素伙伴文案 |
| `locales/schedules.zh-Hans.json` | 原生定时任务文案 |
| `locales/settings.zh-Hans.json` | 设置、Key、导航及快捷键 |
| `locales/tasks.zh-Hans.json` | 后台任务与子智能体文案 |
| `locales/tools.zh-Hans.json` | 工具、MCP 与内容预览 |
| `locales/trace.zh-Hans.json` | 运行记录与 Token 统计 |
| `integration/arlo/prepare-locales.mjs` | 原生语言资源生成与校验 |
| `integration/arlo/audit-localization.mjs` | 全目录词条及静态英文候选扫描 |
| `integration/arlo/localization-checks.mjs` | 语言资源及偏好实际检查 |
| `integration/arlo/logout-checks.mjs` | 适配新资源格式，继续检查原生退出 |
| `integration/arlo/shell/navigation.js` | 固定共享控件标签适配 |
| `integration/arlo/shell/default-language.conf` | 首次访问的语言偏好 |
| `integration/arlo/nginx.conf`、`.poc/identity/nginx.conf` | 加载语言配置与资源 |
| `integration/arlo/arlo.css` | 原 Logo 规则兼容中文表单标签 |
| `integration/arlo/shell/locale*.conf`、`locale-provenance.json` | 生成配置与来源哈希 |
| `integration/arlo/shell/*.algoverse-*.js` | 生成的语言与入口资源，当前文件名见来源清单 |
| `integration/arlo/fixtures/localization-check.txt` | 无个人信息的上传测试文件 |
| `integration/arlo/evidence/localization-*.json` | 扫描、覆盖、API 与浏览器验收证据 |

表中简写 `locales/` 均位于 `integration/arlo/` 下。完整当前资源名与来源哈希见 `shell/locale-provenance.json`。

## 实测结果

自动检查结果

- 最终资源的 15 项语言检查通过，覆盖首次访问默认、既有偏好、词条覆盖、资源格式和入口代码一致性。
- 28 项原生接入检查、14 项退出检查均通过。
- P2-A 的 10 项预检查和 7 项负向认证检查通过，仍不等同于浏览器 SSO 验收。
- 全目录扫描找出 64 个静态英文候选，包含固定标签、专业名称、翻译键及示例值。已处理常用界面的固定标签，具体候选见扫描证据。
- 所有新增覆盖词条的插值、富文本标签、短句校验通过。

浏览器实际操作

1. 使用既有合成账号登录，检查聊天与全部设置标签页。
2. 从简体中文切到英语，再切回中文，原生切换正常。
3. 打开已有合成历史，查看上下文与 Token 明细，未执行摘要或模型生成。
4. 查看项目列表、空状态和创建弹窗，未创建项目。
5. 查看文件管理、上传菜单与提示。
6. 上传合成文本文件；刷新后附件保留，类型和悬浮提示均显示“文档”。测试附件随后从草稿移除。
7. 退出后仍为中文；空表单显示中文必填错误。
8. 注册页保留中文表单与入口，没有创建账号；原 Logo 占位仍为 0。
9. 重新登录后仍为 `zh-Hans`；模型菜单保留 DeepSeek Flash/Pro、千问 Flash/Plus 原名。
10. 390×844 视口无横向溢出，顶部导航和输入框可见；测试后恢复桌面视口。

浏览器证据见 `evidence/localization-ui.json`。本轮模型请求数为 0，没有为制造错误提示而发送付费请求，也未连接外部服务。

## 尚未解决或未验证

1. 文件管理部分日期仍采用上游固定英文月份格式，例如 `27 Nov 2026`。上传选单的日期已为中文。未通过解析并替换日期数据来强行统一。
2. 浏览器提供的语音名称保留原名，例如 Microsoft Huihui；这不是原生词条缺失。
3. 外部模型或插件返回的原始错误、第三方嵌入页面、用户文件内容不会强制翻译。原始原因仍需保留以便排查。
4. 高级模块虽已补齐全部词条，但未连接 Slack、代码节点、Langfuse 等服务进行真实业务验收，也没有运行定时任务或智能体工具。
5. 本轮未再次调用模型验证流式、模型响应或视觉识别。相关逻辑与参数未修改，入口代码一致性及既有免费回归检查通过。
6. 原生共享控件适配依赖固定版本的标签和少量结构选择器。上游升级需要复查；固定资源哈希变化时生成脚本会拒绝直接套用。

## 维护与回退

在现有本机 3087 原生服务可用时运行：

```powershell
node integration/arlo/audit-localization.mjs
node integration/arlo/prepare-locales.mjs
node integration/arlo/localization-checks.mjs
```

生成后先校验 Nginx，再平滑重载代理。回退时撤销语言资源引用、偏好注入及共享标签适配即可。

没有安装依赖、创建云资源、切换生产或执行 Git 提交。
