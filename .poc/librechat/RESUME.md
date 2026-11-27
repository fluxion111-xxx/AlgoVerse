# LibreChat P1 续接状态

## 当前状态（优先于下面的重启前历史）

日期：2026-11-27。免费基础验证已完成，报告已更新。

- 用户已重启；WSL 3.0.5 和 Docker Desktop 4.100.1 安装成功。
- Docker Server 29.9.3，Compose v5.7.1。
- 独立实例正在运行，入口 http://localhost:3087。
- 项目名 algoverse-librechat-poc，应用仅 127.0.0.1:3087；Mongo 无发布端口。
- Compose、YAML、测试客户端、证据均在 runtime/。
- 固定 LibreChat v0.8.9，构建 commit d4e85d2205c78413ee27d631d7e3b7313556f21d。
- 应用 digest 4a3967a47031c1fdba8302a6a341be7671101e40b617f7934ba25aac69fcea2b。
- MongoDB 8.0.20 digest 098862b1339f031900ca66cf8fef799e616d6324fa41b9a263f2ec899552c1ef。
- 用户选择暂不调用模型，只做免费测试；千问选百炼北京。
- 真实 Key、模型请求、云服务、模型及云费用均为零。
- 原生账号、合成历史导入与双容器重启恢复通过。
- 合成 Key 为 v3 密文，隔离及重启恢复通过，随后已删除。
- 原生记忆新增、读取、限额、恢复、开关、删除通过。
- Python、文字 PDF、上游 DOCX 原生提取通过；PNG 上传通过。
- 双用户所测消息和附件访问隔离通过；非完整安全审计。
- UI 注册登录、Key 表单、百炼模型选择、DOCX 附件显示通过。
- 刷新后 UI 登录、模型选择及附件草稿恢复。
- 没有发送模型消息。
- 上下文、流式、停止、视觉、真机拍照、模型记忆行为等仍未测试。
- Meili、RAG、向量库、Redis 未启动。
- 省略 memory.agent 块来关闭自动提取；仅 enabled:false 不符合 schema，已修正。
- 真正聊天附件路径为 packages/client/src/components/FileUpload.tsx；旧记录里的 packages/chat/.../files/FileUpload.tsx 是 JSON 导入入口。
- smoke-verify.json 中附件 404 为测试地址缺 userId；正确复测见 smoke-files_verify.json，owner 200，other 403。
- API Node UA 会被原生上传 middleware 拒绝；客户端已按浏览器 UA 测试，没有关闭验证。
- runtime/.env、private/accounts.json、downloads/、source/ 已 gitignore，勿输出私密文件。
- 根目录 LibreChat-POC.md 是完整当前报告。AI-AUDIT.md 本轮仍未找到，已在报告说明。
- git diff 无跟踪文件修改；未改业务或上游源码；未提交。
- 本阶段不正式集成，不应再次请求真实调用授权，除非用户主动继续相关测试。
- 容器 restart:no；本轮保留本地实例供查看。后续可 compose stop，不删除卷。

## 重启前历史（以下状态已过期）

日期：2026-11-27。用户选择现在保存工作并手动重启。

## 重要边界

- 仅 P1 独立 POC。不可正式集成。
- 不改 src、实验中心和旧阿洛。
- 不读取根目录 `.env.local` 或已有凭据。
- 不安装现项目 npm 依赖，不提交 Git。
- 用户已授权本地 Docker、WSL、镜像、POC 数据库和卷。
- 尚未授权任何真实模型消费或付费云服务。
- 未创建云服务，未填写 API Key，未调用模型。
- 根目录原先没有 AI-AUDIT.md；已明确告知用户。沿用对话审计内容。

## 已完成

- 读取根目录 AGENTS.md。
- 官方源码 v0.8.9 下载至 source/LibreChat-0.8.9，未改上游代码。
- 源码 ZIP SHA256：A277D69827697A16747D143BAF837DCB5F5AF454EF5BF3885928FEEEF8D4A9E7。
- 最新非 RC 标签 v0.8.9，但 GitHub 发布页标 Pre-release；不能声称正式稳定。
- 固定版 LICENSE 为 MIT。
- Docker Desktop 安装包已下载：downloads/Docker-Desktop-Installer.exe，625266608 字节，Docker Inc 签名 Valid，版本日志 4.100.1 (247138)。
- Docker 用户级安装失败：VirtualMachinePlatform 未启用，ExitCode=1。
- WSL 在线安装失败 HTTP403，ExitCode=1。
- 已通过管理员操作启用 VirtualMachinePlatform 和 Microsoft-Windows-Subsystem-Linux，均 Enabled，RestartNeeded=true。见 windows-features.json。
- 未自动重启。
- WSL 3.0.5 x64 MSI 已下载：downloads/wsl.3.0.5.0.x64.msi，367788032 字节。
- WSL SHA256 与官方一致：2313EFC5873E3F8552F42E77F950FABD913C0289078FA89D2100F3421A525EAA；Microsoft Corporation 签名 Valid。
- WSL MSI 尚未执行。Docker 尚未安装成功。容器尚未启动。
- 根目录 LibreChat-POC.md 已保存为进行中报告。

## 重启后继续

1. 用户说“已重启”后，核对系统与 WSL 状态。
2. 必要时用 msiexec 安装已校验 WSL MSI；指定 /norestart，不自动重启。
3. 用已验证 Docker 安装器用户级安装。仅 WSL 后端。
4. 前次安装命令：install --user --quiet --backend=wsl-2 --no-windows-containers。
5. 没有自动接受 Docker 订阅条款或开通任何付费订阅。
6. Start-Process 后台启动用 WindowStyle Hidden；系统 UAC 需用户处理。
7. 启动引擎后再建立隔离 Compose，项目名 algoverse-librechat-poc，仅绑定 127.0.0.1 专用端口，勿映射现有数据目录。
8. 上游默认 docker-compose 使用 dev:latest；应使用发布工作流对应 registry.librechat.ai/librechat-ai/librechat:v0.8.9，并检查拉取可用性、记录 digest。
9. MongoDB、PGVector、Meili、RAG 原生服务复用，不写自研聊天后端。
10. 没有 Key 时只能验证启动、账号、配置、文件入口、存储；不能标记模型能力通过。
11. 真实 API 费用先说明并确认；Key 由用户填进本地原生 UI，不通过聊天收集。
12. 物理手机拍照必须真机测试，模拟 viewport 不算通过。

## 已读源码重点

上游根目录：source/LibreChat-0.8.9。

- packages/api/src/endpoints/custom/initialize.ts:218-240：BYOK 按用户读；Agents API 无 body.key 也读取。
- packages/data-schemas/src/methods/key.ts:124：默认 v3 加密，支持到期与无到期。
- packages/api/src/agents/memory.ts:96、106、189、213：记忆工具、主动要求、限额。
- packages/data-schemas/src/methods/memory.ts：用户与 Agent 分区。
- packages/api/src/agents/compaction.ts：原生上下文压缩。
- packages/chat/src/components/composer/files/FileUpload.tsx:82：原生上传入口。
- packages/api/src/files/encode/document.ts、files/documents/：文档处理。
- api/strategies/openidStrategy.js、.env.example:1067：OIDC。
- .github/workflows/tag-images.yml:33、69：stable 正则与镜像发布。
- Dockerfile:4：Node 24.22.3-alpine。宿主 Node 26.13.0 不应冒充该基线。
- docker-compose.yml：mongo 8.0.20、Meili 1.35.1、PGVector 0.8.0-pg15-trixie，默认 RAG dev-lite:latest。

## 网络与工具

- 普通 exec 网络受限。官方软件下载用 require_escalated，用户已有授权。
- Git clone 出现 schannel TLS 失败，官方 codeload ZIP 成功。
- GitHub REST API 匿名请求被共享出口限流，不需要寻找用户 token。
- Docker 下载首次自动审批超时，重试成功。不是安全拒绝。
- WSL 输出常为 UTF16；普通 PTY 显示乱码，必要时按原编码读取。
- Win32 installer 日志在 C:/Users/duany/AppData/Local/Docker/install-log.txt。
- 日志发现旧安装元数据 4.88.1，但对应目录不存在，不算运行实例。

## 官方资料

- https://github.com/LibreChat-AI/LibreChat/releases/tag/v0.8.9
- https://www.librechat.ai/docs/local/docker
- https://www.librechat.ai/docs/remote/railway
- https://www.librechat.ai/docs/features/agents_api
- https://www.librechat.ai/docs/features/memory
- https://www.librechat.ai/docs/configuration/rag_api
- https://api-docs.deepseek.com/
- https://docs.railway.com/pricing/plans
- https://docs.docker.com/desktop/setup/install/windows-install/
- https://github.com/microsoft/WSL/releases/tag/3.0.5

DeepSeek 官方当前模型为 deepseek-flash、deepseek-v4-pro；LibreChat DeepSeek 示例仍用旧名称，勿照抄。

本次没有任何真实聊天测试通过；环境检查、下载与功能启用需单独列证据。
