# P2-A 统一登录隔离验证报告

日期：2026-11-28，Asia/Shanghai。

**状态：隔离环境已建立，预检查通过；浏览器完整登录验收等待本地证书人工确认。尚不能标为两端账号互通已通过。**

### 本轮验收进度（2026-11-28）

本轮重新执行 `preflight.mjs` 的 10 项检查和 `security-checks.mjs` 的 7 项检查，全部通过。HTTPS 请求显式验证本地 CA，没有关闭 TLS 校验。模型请求为 0，未切换生产，也未访问现用阿洛的用户数据。

已在当前受控浏览器打开主站验证端、身份源、隔离阿洛三个地址。三页均实际显示 `NET::ERR_CERT_AUTHORITY_INVALID`。本轮没有提交合成账号，浏览器授权回调、身份一致、第二端免重复登录、已登录双账号隔离和退出切换尚未执行。此前用户确认过证书的消息不能证明当前新浏览器会话已经信任证书。

当前证据文件为 `.poc/identity/evidence/preflight.json`、`security-checks.json` 和 `browser-acceptance.json`。前两项是本轮实际接口检查，第三项记录浏览器阻塞。证书步骤须在本次已打开的三个受控页签完成。

#### 已确认的退出缺口

`.poc/identity/app/app/AuthButtons.tsx` 当前只调用 Better Auth 的 `signOut`，再刷新本应用。该代码没有显式发起 Keycloak 的会话结束，也没有撤销另一应用的会话。LibreChat 原生 `LogoutController.js` 会清除自己的 Cookie 与会话，并可通过 `OPENID_USE_END_SESSION_ENDPOINT` 接入身份源退出。它与 Better Auth 会话之间的全局退出联动仍须适配和测试。

因此，本阶段尚不能承诺从任意一端退出后另一端立即失效。后续应使用成熟 OIDC 退出机制，并验证两端各自会话的实际失效。仅清理界面或跳转到登录页不足以通过验收。账号切换后还须验证旧刷新凭证失效、旧页面重新请求受拒绝，以及前一个账号的缓存数据不再显示。

#### 身份关联预留

现有 `.poc/identity/app/lib/identity.ts` 从服务端已验证会话取得应用用户 ID，再读取 `account` 中 `keycloak-p2a` 的 `accountId`，输出 `issuer + subject`。后续业务表以稳定的主站用户主键作为归属外键。OIDC 外部身份需按 `(issuer, subject)` 唯一关联该主键，保留 LibreChat 用户 ID 的独立映射，禁止用显示名或可变邮箱直接合并账号。

当前未新增业务表，也未迁移真实用户。当前查询要求单个用户恰好有一条相应身份记录。正式落库前需为外部身份增加数据库唯一约束，并确定身份源更换及账号冲突处理规则。游客归属需有独立匿名主键，登录后经服务端校验和幂等事务认领。禁止仅凭客户端提交的用户 ID、邮箱或旧目录名认领数据。

#### 证书确认后的实际验收顺序

1. 合成账号 A 在主站验证端登录，确认身份接口成功。进入隔离 LibreChat，记录是否免再次输入密码，服务端比较两端 issuer 与 subject。
2. 用 A 创建可识别的合成会话、附件、记忆和合成 Key，保存脱敏结果。模型调用继续由网关阻断。
3. 完成退出联动后，用旧会话和刷新凭证验证两端拒绝访问，确认账号及合成业务数据仍保留。
4. 登录合成账号 B，验证两端身份均为 B，A 的列表数据不可见，按 A 的资源 ID 访问受拒绝，且界面与缓存没有 A 的数据。
5. 反向测试 B 到 A，以及浏览器后退、刷新、多页签、过期或无效 Cookie 和跨账号文件访问。A 重新登录后应能恢复自己的合成记录。
6. 仅在上述正向与负向检查全部取得证据后关闭 P2-A。主站业务表、游客认领和现用阿洛账号关联另阶段实施。

本轮暂停点为浏览器安全警告的人工确认。主站首页、实验引擎、现用 LibreChat 配置及真实数据未修改，没有安装依赖或创建付费服务。

### 本轮浏览器复核（2026-11-27）

**登录页视觉调整后的再次复核：**本轮重新打开三个验证页并逐一读取实际页面，三个地址仍均显示证书警告 `NET::ERR_CERT_AUTHORITY_INVALID`，尚未进入应用。已更新证据文件的 `lastRecheckedAt` 与 `currentCheck`。没有提交合成凭据；两端身份一致与免重复登录仍为未执行。本轮没有更改认证逻辑、数据库、现用阿洛或生产配置。

用户表示三个页面已确认并交回控制后，代理重新读取三个实际受控页签：主站验证端、Keycloak account 页、隔离阿洛均仍显示 `chrome-error://chromewebdata/` 和 `NET::ERR_CERT_AUTHORITY_INVALID`。对主站页执行一次正常刷新后，警告仍存在。未点击“高级”或继续链接，未绕过警告。

目前无法确认用户是否在另一个浏览器窗口或会话中完成了确认。没有提交合成账号密码，没有进入授权回调，也没有拿到两端有效用户。因此“身份一致”“第二端免输密码”和真实登录后的令牌存储检查仍为**未执行**，不能记为通过或登录失败。

本轮重新运行 10 项预检查及 7 项负向认证检查，全部通过；它们只证明服务、协议启动和拒绝非法认证可用。已记录实际阻塞到 `.poc/identity/evidence/browser-acceptance.json`。生产、现用阿洛及真实用户数据均未切换。

> 后续状态更新：用户选择“尚未确认，先做不依赖登录的改造”。已实施独立的入口与导航调整，见 [AI-PORTAL-INTEGRATION.md](AI-PORTAL-INTEGRATION.md)。下文“未改动”描述 P2-A 建立时的范围。隔离代理同步加入导航与返回主站链接，并修正转发头继承；10 项预检查及 7 项安全检查再次通过。身份源、真实用户数据和生产环境仍未切换。

## 范围

仅使用新建合成账号和空数据库。没有迁移真实数据，没有读取现有 API Key，没有调用模型，没有创建付费云服务或切换生产。

AlgoVerse 3000 与现用原生阿洛 3087/3088 未改动。新增的是独立 Next.js 16.4.6 认证验证端，不能把它称为正式主站已接入统一登录。

## 服务与依赖

| 项目 | 版本与隔离方式 |
| --- | --- |
| Next.js 验证端 | 16.4.6，独立目录、依赖和 Docker 镜像 |
| React | 19.3.1，与现有安装版本一致 |
| Better Auth | 1.7.28，启用原生 OIDC、数据库会话与 OAuth Token 加密 |
| PostgreSQL 驱动 | pg 8.23.1 |
| Keycloak | 26.8.2，固定镜像摘要 `sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3` |
| PostgreSQL | 17-alpine 拉取后固定摘要 `sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73` |
| LibreChat | 沿用已验证的 v0.8.9 固定镜像，建立新实例，不修改上游源码 |
| MongoDB | 8.0.20 固定镜像，新认证数据库与新卷 |
| Node | 24-alpine，固定摘要 `sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5` |
| Nginx | 复用已下载的固定官方镜像，新增独立代理实例 |

主项目 `package.json`、锁文件、首页及实验引擎没有改动。

## 目标实际链路

```text
浏览器 → app.p2a.localhost:3443
  → Better Auth 原生 sign-in/social
  → Keycloak 授权码 + PKCE
  → 主站验证端 callback，建立独立数据库会话
  → chat.p2a.localhost:3443/oauth/openid
  → 同一 Keycloak 身份会话
  → LibreChat 原生 callback，建立原生用户与会话
```

两个应用分别注册 `algoverse-p2a`、`librechat-p2a` 客户端。
issuer 固定为 `https://auth.p2a.localhost:3443/realms/algoverse-p2a`。
完整验收还需比较两端记录的 issuer/subject，并观察进入第二端时不重复输入密码。

## 已实测

`evidence/preflight.json` 保存 10 项通过结果，未调用模型：

1. Next 验证端通过本地 CA 校验的 HTTPS health。
2. 隔离 LibreChat 通过本地 CA 校验的 HTTPS health。
3. Keycloak discovery 返回正确 issuer，并支持 S256。
4. 原生 LibreChat OIDC 已启用，本地邮箱登录与注册关闭。
5. Next 未登录身份接口返回 401。
6. LibreChat 未登录用户接口返回 401。
7. Next 不开放另一套密码注册。
8. LibreChat 生成请求返回网关 403。
9. Next 发起原生授权码流程，包含 PKCE S256、state、nonce。
10. LibreChat 发起原生授权码流程，包含 PKCE S256、state、nonce。

数据库访问检查：AlgoVerse 数据库账号可以访问自己的库，连接 Keycloak 库被拒绝；LibreChat 数据库账号能访问自己的 MongoDB，但读取 admin 库用户集合被拒绝。

`evidence/security-checks.json` 另记录 7 项负向认证检查：伪造主站 Cookie、伪造聊天 Bearer、两端无效 OAuth state、禁用密码授权，以及负向测试未产生有效会话。测试客户端最初仅接受 error 路径，原生 LibreChat 实际重定向到 `/login`；已修正测试判断，未修改上游认证逻辑。

在浏览器登录前，新 LibreChat 用户数量为 0。尚未将“配置启用”当作“登录互通成功”。

独立验证端类型检查与容器内生产构建通过。容器 npm 安装阶段报告 0 个已知漏洞；宿主机单独 audit 因镜像源未实现接口、随后官方接口连接超时而未完成，不能声称宿主审计通过。

## 证书与当前人工步骤

浏览器实际报 `NET::ERR_CERT_AUTHORITY_INVALID`。原因是新建本地 CA 未加入浏览器信任，服务端与 CLI 已通过显式 CA 验证。

- 服务器主题：`CN=*.p2a.localhost`。
- 签发者：`AlgoVerse P2A Synthetic Local CA`。
- 服务器证书 SHA-256：`9E:1A:46:64:59:6C:F1:90:AF:33:13:C1:30:94:92:69:E6:B8:18:5B:97:12:71:83:D6:E0:87:46:80:59:5F:CA`。
- 服务器证书有效至北京时间 2026-12-04 20:48:44。
- 没有关闭 TLS 验证，也没有修改系统证书信任库。

浏览器安全警告需用户本人确认后继续。完整登录、第二端免再次输入密码、两端 subject 一致与账号隔离当前仍待测。

## 已遇到并处理的问题

- 全内部网络在本机 Docker Desktop 上未发布宿主端口。已仅给入口代理增加发布网络；后端仍只连接内部网络，宿主只开放回环端口。
- 身份源冷启动时，发现接口暂未就绪。LibreChat 原生重试后成功配置；后续登录需等身份源就绪。
- 受限执行环境无法运行已安装的 Git OpenSSL，改在获授权的宿主环境生成本地证书，没有新增系统软件或信任。

## 生产限制

本地 Keycloak 使用开发模式，尚无邮件、MFA、生产数据库维护权限拆分、统一停用/退出和多副本验收。
Better Auth 已启用安装版本的原生加密选项；需待实际登录后检查合成 OAuth Token 的数据库密文形态，不能先标为存储验收通过。

当前主站游客数据和两套原有 Key 存储完全不参与 P2-A。后续认领和旧账号关联按 P2-B 以后阶段另行实施。

## 保留与回退

新项目名为 `algoverse-identity-p2a`，与现有 `algoverse-librechat-poc` 分离。
停止新项目即可退出本阶段运行环境，不删除任何卷，不更改现有阿洛路由开关。

启动、停止、证据路径和操作边界见 `.poc/identity/README.md`。
当前只增加 `.poc/identity/` 与本报告，未执行 Git 提交。

本地新增依赖和容器没有创建云账单。P2-A 模型请求为 0；Railway 费用尚未发生，也未作生产资源测量。
