# P2-A 统一登录隔离验证报告

> 当前复核见 [P2A-CURRENT-STATUS.md](P2A-CURRENT-STATUS.md)。2026-11-29 本轮 94 项协议回归通过，浏览器双向退出、账号切换及界面隔离尚未完成，第一阶段不能结案。下文历史检查数量及入口不代表当前全流程已通过。

日期：2026-11-28，Asia/Shanghai。

> 当前认证入口已改为原首页 Modal，Keycloak 真实表单按用户参考图定制。精修版新增 82 个协议断言全部通过；视觉一致性仍待人工确认。当前入口和 UI 证据见 [AUTH-MODAL-ACCEPTANCE.md](AUTH-MODAL-ACCEPTANCE.md)，下文保留原接入阶段记录。

**最新状态（2026-11-28）：真实主站已接入 Better Auth + Keycloak，P2-A app 已由简易验证页替换为完整主站镜像；原生注册、登录和退出已产生实际数据库记录。104 个完整协议断言与 12 个 Cookie/退出专项断言全部通过，包括身份一致、第二端免重复输入密码、普通双账号隔离、双向退出、旧令牌即时失效和重新登录恢复历史。浏览器人工验收尚未完成。本轮没有修改证书信任库，没有使用浏览器自动化，没有切换现用阿洛或 Railway。当前实施与证据见 [MAIN-IDENTITY-LOCAL.md](MAIN-IDENTITY-LOCAL.md)。**

> 下文保留此前的证书排查和原型阶段记录。“未提交凭据”“账号为 0”等描述仅表示对应历史时点，不能当作当前数据库状态。当前数据库和请求证据位于 `.poc/identity/evidence/main-identity-*.json`。

### 授权修复与强制停止后的回滚（2026-11-28）

已将运行配置中的公共 CA 与存档公共 CA 比较，指纹一致。导入脚本再次核验固定 SHA-256 与 Windows 指纹，并收紧本 POC 的 ca.key、server.key 文件权限，仅保留当前用户、管理员和 SYSTEM。未输出私钥、密码、Cookie 或 Token。

当前用户根证书导入成功，证据为 `.poc/identity/evidence/trust-installed.json`，Trusted=true。启动脚本使用 `.poc/identity/private/chrome-p2a` 独立持久资料目录，未添加忽略证书或禁用 TLS 的标记。窗口清单出现新的“AlgoVerse · 身份验证”Chrome 窗口，句柄为 200952。

读取新窗口时，Computer Use 明确因无法充分确定当前 Windows 浏览器 URL 以执行安全策略而停止本轮操作。该结果属于控制工具的安全阻塞，不能记为浏览器证书失败、应用登录失败或统一登录通过。本轮未提交任何合成凭据，身份一致、第二端免重复输入密码、跨端退出与双账号隔离仍待实际验收。

随后停止登录测试并完成回滚。PowerShell 证书提供程序拒绝在非交互模式移除用户根证书，改用 Windows 原生 certutil 按唯一指纹删除，返回成功。Manage-LocalTrust.ps1 的 Remove 实现已相应修正。回滚证据为 `.poc/identity/evidence/trust-rollback.json`。

回滚核对中，目标 CA 在 CurrentUser/Root 中不存在，在 LocalMachine/Root 中也不存在。当前用户根证书总数恢复为 61，排序后指纹集合的 SHA-256 与导入前一致。已仅向本次独立资料目录对应的 Chrome 进程发出正常关闭窗口请求。收紧后的私钥 ACL 保留，未删除浏览器资料或测试数据。未更改现用阿洛、首页、实验引擎或生产配置，没有调用模型。

下文“仅提供方案”描述此前的授权状态，以本节的实际执行与回滚记录为准。

### 最新证书诊断与手动验收方案

本轮检查了 Chrome 进程父子关系、Windows Session、原生窗口句柄及浏览器工具连接。原生 Chrome 主进程 56256 由控制助手 40072 启动，窗口仍为 1249638，Session 为 1。内置浏览器是另一控制通道，验收页在其页签 6 中出现。原生 Chrome 与内置浏览器不共享一次证书确认或登录的证据。尚无法确认用户此前实际操作的是哪份浏览器资料或会话。窗口和进程证据见 `.poc/identity/evidence/browser-connection.json`。

三个本地域名返回的叶证书均与预期指纹一致。CA 签名、SAN、服务器认证 EKU、非 CA 叶证书属性及有效期均通过检查。使用项目公共 CA 显式校验时三个域名握手成功。当前 Windows 用户及本机根证书库均无该测试 CA，因此仍有 `NET::ERR_CERT_AUTHORITY_INVALID`。证据见 `.poc/identity/evidence/tls-chain-diagnostics.json`。没有关闭 TLS、主机名或浏览器安全验证。

已准备固定指纹的 `Manage-LocalTrust.ps1`，默认 Inspect 为只读。经批准后可向 CurrentUser/Root 导入这一张公共 CA，并收紧两个测试私钥文件的 ACL；Remove 只按固定指纹移除该 CA。另有 `Start-P2ABrowser.ps1`，固定独立持久 Chrome 数据目录。当前用户级根信任会覆盖使用其证书库的应用，独立浏览器资料并不隔离根信任。用户选择暂不修改信任库，因此 Install、Remove、ACL 收紧和独立浏览器启动均未执行。没有新增依赖。

同时已准备手动验收工具。仅在 P2-A 代理提供 `/p2a-check/`，复用 LibreChat 原生认证、会话、导入、附件、记忆及 Key 接口，仅允许精确匹配的合成账号写测试样本。旧令牌仅保留在验收页内存中，用于自然到期前的重放，复制结果不含令牌。验收页的 8 位标记与服务器日志对应，后续无需靠窗口标题推断用户操作的会话。工具的 8 项部署检查通过，代理改动后的既有 10 项预检查及 7 项负向认证检查也通过。已登录后的工具动作仍未执行。

只读 `observe.mjs` 已运行成功，按阶段保存两端账号映射、Keycloak 合成用户事件、会话数量及资源计数，仅输出 subject 和用户 ID 哈希，不读取密码、Cookie、Token 或 Key 内容。最新实测中，A/B 的主站账号映射与 LibreChat 用户均为 0，Keycloak 合成登录事件为 0，不能声称身份互通或隔离通过。Keycloak 两个客户端的 front-channel logout 均未启用，back-channel logout URL 均未配置，因此跨端即时撤销仍存在待补齐的缺口。

完整的证书方案、范围说明、逐步手动验收、通过条件与回滚命令见 [P2A-MANUAL-ACCEPTANCE.md](P2A-MANUAL-ACCEPTANCE.md)。本轮只更新隔离验证工具、隔离代理与报告，未修改首页、实验引擎、现用阿洛、真实数据或生产环境。

最新复核：用户报告主站出现“统一登录”、阿洛出现登录页后，本轮找回同一个 Guest 窗口（ID 1249638），未新建窗口。该窗口已最小化，恢复并置于前台后，实时截图与可访问性树仍显示主站为 Privacy error，普通刷新后也保持该状态。三个页签标题均为 Privacy error。当前受控窗口与用户描述存在差异，需要定位用户实际看到的登录页。未点击 Advanced 或继续链接，未提交合成凭据。本轮仅更新阻塞证据，没有修改认证或业务代码。身份一致、免重复登录、跨端退出和双账号隔离仍未取得本次浏览器验收结果。

### 本轮验收进度（2026-11-28）

本轮重新执行 `preflight.mjs` 的 10 项检查和 `security-checks.mjs` 的 7 项检查，全部通过。HTTPS 请求显式验证本地 CA，没有关闭 TLS 校验。模型请求为 0，未切换生产，也未访问现用阿洛的用户数据。

已在当前受控浏览器打开主站验证端、身份源、隔离阿洛三个地址。三页均实际显示 `NET::ERR_CERT_AUTHORITY_INVALID`。本轮没有提交合成账号，浏览器授权回调、身份一致、第二端免重复登录、已登录双账号隔离和退出切换尚未执行。此前用户确认过证书的消息不能证明当前新浏览器会话已经信任证书。

当前证据文件为 `.poc/identity/evidence/preflight.json`、`security-checks.json` 和 `browser-acceptance.json`。前两项是本轮实际接口检查，第三项记录浏览器阻塞。证书步骤须在本次已打开的三个受控页签完成。

#### 原生退出复核与仍待完成的联动

更正上一轮结论。安装的 Better Auth 1.7.28 的 Generic OAuth 插件已经通过 discovery 读取 `end_session_endpoint`，原生 `signOut` 能返回身份源退出 URL。仅根据调用按钮判断它只做本地退出，依据不足。实际源码见 `app/node_modules/better-auth/dist/plugins/generic-oauth/index.mjs` 的 `createEndSessionURL`，以及 `dist/api/routes/sign-out.mjs`。

本轮调整独立验证端按钮，使用 `signOut({ callbackURL: '/', disableRedirect: true })` 后显式跳转到原生返回的 URL，移除原先立即刷新当前页面的竞争行为。隔离 LibreChat 启用 `OPENID_USE_END_SESSION_ENDPOINT=true`，原生退出后的回调固定到自己的 `/login`。没有改动 LibreChat 上游源码，也没有共享跨域 Cookie。

独立 app 类型检查和 Docker 生产构建通过。已仅更新 P2-A 的 app、librechat 容器并重启 P2-A 代理，数据库容器及数据卷保留。更新后 10 项预检查和 7 项负向认证检查全部通过。现用阿洛的三个容器继续运行，未重建。

这些改动接通两端各自的原生 RP-Initiated Logout，尚未证明 Keycloak 退出会即时撤销另一端的本地会话。当前客户端没有配置已验证的 back-channel logout 接收处理，且 LibreChat 使用原生本地 JWT，会话撤销与已有访问令牌拒绝必须分别验证。不能把身份源会话结束或 Cookie 清理直接记为两端凭证全部失效。跨端本地会话撤销、旧令牌重放拒绝与账号切换缓存检查仍待登录后完成。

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

#### 用户交回控制后的再次检查

用户再次报告已确认三个证书并交回控制后，当前受控浏览器的页签列表为空。新建主站验证页再次实际返回 `NET::ERR_CERT_AUTHORITY_INVALID`，页面仍为 `chrome-error://chromewebdata/`。因此本轮没有提交合成凭据。无法从现有证据确认三个证书例外是否保存在当前受控浏览器会话中。需要在仍保留的当前页签完成人工确认后继续，不能据用户的确认消息直接记为浏览器已通过。

官方机制参考：[Better Auth Generic OAuth 的 RP-Initiated Logout](https://better-auth.com/docs/plugins/generic-oauth)、[Keycloak 的退出端点](https://www.keycloak.org/securing-apps/oidc-layers)、[Keycloak 客户端退出联动](https://www.keycloak.org/docs/latest/server_admin/index.html)。部署版本的实际实现仍以本地源码与运行验收为准。

为保留后续验收会话，本轮另通过原生 UI 打开本机 Chrome 的 Guest 窗口（窗口 ID 1249638），其中三个页签分别载入上述主站、身份源和隔离阿洛地址。三个页签均实际显示 Privacy error。没有选择个人 Chrome 资料，没有输入合成密码，也没有点击 Advanced 或继续链接。用户需在这个窗口手动确认，并保持整个 Guest 窗口打开到下一轮，关闭全部 Guest 窗口会丢弃该浏览器会话。该操作未导入 CA 或更改浏览器安全设置。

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
