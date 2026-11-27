# P2-A：统一登录隔离验证

独立 Next.js 认证验证端、Keycloak、PostgreSQL、LibreChat 与认证 MongoDB。
这不是已经接入统一登录的 AlgoVerse 主站。本轮后续导航改造见根目录 `AI-PORTAL-INTEGRATION.md`；主站与现用阿洛没有切换到本隔离身份源。

## 地址

- Next.js 验证端：`https://app.p2a.localhost:3443`。
- 统一身份源：`https://auth.p2a.localhost:3443`。
- 隔离阿洛：`https://chat.p2a.localhost:3443`。
- 项目名：`algoverse-identity-p2a`，不会复用原聊天项目的卷或网络。
- 只开放 `127.0.0.1:3443`，数据库不开放宿主端口。
- `*.localhost` 由 Chromium 在本机解析；容器通过专用 Docker DNS 别名解析同一个 issuer。

## 数据与秘密

`setup.mjs` 只生成新合成账号、客户端秘密、数据库密码及本地证书，不读取现有 `.env` 或数据库。
配置写入被忽略的 `private/`，不能提交此目录。
账号文件是 `private/accounts.json`，只用于本地验证，不要填入真实身份或供应商 Key。
请勿输出整个 Compose 展开结果、容器环境或令牌响应。

数据库分别使用 `keycloak_p2a`、`algoverse_p2a` 和 `LibreChatP2A`。
数据库账号具有各自专库权限。该原型尚未实现生产迁移凭据与日常 DDL 权限分离。

## TLS 与浏览器确认

七天有效的服务器证书由独立本地 CA 签发，未导入系统或浏览器信任库。
应用和 LibreChat 通过 `NODE_EXTRA_CA_CERTS` 验证 CA；测试客户端也验证 CA 与主机名。
没有关闭 TLS 校验。

浏览器首次访问会显示证书不受信任。
该步骤必须由用户手动处理，代理不会点击绕过安全警告。
只有核对本机地址、签发者与公开证书指纹后，才考虑在本次测试中继续。
不需要安装全局信任，也不应在此输入任何真实密码。

## 启动与停止

依赖独立安装在 `app/`，主项目依赖和锁文件不变。
镜像版本及摘要固定在 Compose/Dockerfile 中。

```powershell
docker compose -f .poc/identity/compose.yaml config --quiet
docker compose -f .poc/identity/compose.yaml build app
docker compose -f .poc/identity/compose.yaml up -d
node .poc/identity/preflight.mjs
node .poc/identity/security-checks.mjs
```

首次启动 Keycloak 需要时间初始化。其就绪后再发起登录。
代理复用 `integration/arlo/shell/` 导航及返回主站资源。该目录已包含生成物；若重新生成，请在主站运行时执行 `node integration/arlo/build-navigation.mjs`。
Keycloak 表单仅附加返回主站链接。所有代理位置显式包含 `proxy-headers.conf`，保留 HTTPS Origin 和转发信息。
原生 LibreChat 具备 OIDC discovery 重试；认证端若在身份源就绪前初始化失败，可只重启本项目 app 服务。

停止仅此项目：

```powershell
docker compose -f .poc/identity/compose.yaml stop
```

恢复只需 `up -d`。不删除卷，不运行卷清理命令。
不需要修改原站 `ALGOVERSE_ARLO_BACKEND` 或任何 Railway 配置。

## 验证边界

- Better Auth 使用数据库会话、PKCE、状态校验、验证后的 OIDC subject。
- 禁用本地密码注册和自动邮箱账号关联。
- 启用安装版本原生 `account.encryptOAuthTokens`，不自写加密算法。
- LibreChat 使用原生 OIDC，不安装聊天 SDK、不修改上游源码。
- 两端使用不同 Client ID、Secret 与主机 Cookie。
- LibreChat 本轮先用原生应用会话，`OPENID_REUSE_TOKENS=false`；不宣称已实现跨端即时注销。
- 原生 OIDC 会话目前是单实例内存存储；Redis 和多副本属于后续阶段。
- 后端仅连接内部网络，无外网出口。入口代理另连端口发布网络，只反代固定内部服务。
- 原生模型地址指向不可用本地端口，生成请求还受到网关阻断。
- 本轮不迁移游客、学习进度、实验记录或现有 LibreChat 账号。

设计参考 One Page Love 的字体留白与操作层级。新增验证页使用纸色纹理、森林绿、不等宽布局，没有新图片或图标。
Keycloak 保留原生表单逻辑，只加载本地主题。

验证进度与证据见根目录 `P2A-IDENTITY-POC.md`。
