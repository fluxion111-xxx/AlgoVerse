# 同源认证第一阶段

> 2026-11-29 11:52 最新复核：94 项协议回归、9 项入口测试、类型检查通过，原阿洛保全比较一致。浏览器全流程仍待合成 A/B 人工登录，第一阶段尚未完成。原阿洛三容器目前已停止，与保全基线一致；本轮未启停。当前进度与关卡见 [P2A-CURRENT-STATUS.md](../../../P2A-CURRENT-STATUS.md)，以下为历史记录。

当前状态（2026-11-29）：已在准确入口复现人工聊天退出后主站仍有效，双端绑定不同 sid；用户已退出遗留主站会话。隔离主站增加原生 OIDC 入口衔接，网关改挂正确隔离导航副本。修正后的合成 A/B 协议回归 94 项通过，另有 9 项入口测试、类型检查和构建通过，原阿洛保全基线一致。用户随后报告 A 已登录，但实际新会话仍为此前未分类的人工身份；当前只核对浏览器当前邮箱，不将其计为合成 A 通过。人工入口执行、双向退出、A/B 界面及残留尚未完整验收。`P2A-No-Inference` 不替换完整阿洛；功能保全矩阵、证据和限制见根目录 AUTH-MODAL-ACCEPTANCE.md。新 CA 未变，连续验收结束精确移除的约定不变。

## 当前同源实施与验收

### 范围、入口和数据保护

复用现有 algoverse-identity-so 项目、3444 入口、同一 mkcert 根/叶证书、原 P2-A 的 PostgreSQL/MongoDB 容器和物理卷。只新增 `algoverse_so`、`keycloak_so`、`LibreChatSO` 三个专用逻辑库及隔离的 so-app/so-keycloak/so-librechat 应用实例，没有复制旧用户、会话、聊天或真实数据。新主站镜像复用缓存依赖，仅执行 Next.js build，没有安装新依赖。LibreChat 沿用原生 v0.8.9，模型只配置不可达本地 discard 地址，网关阻止模型生成 POST，没有付费调用。

主站 `https://portal-so.p2a.localhost:3444/`；原生阿洛 `https://chat-so.p2a.localhost:3444/`；固定 issuer 为 `https://portal-so.p2a.localhost:3444/sso/realms/algoverse-so`。Keycloak 管理路径不在公共网关开放。旧阿洛/旧认证应用实例没有切换镜像，数据保留；只有原隔离 PG/Mongo 为新逻辑库启动。旧 P2-A 主站仍为 14 用户、14 账号、15 会话，与操作前一致。数据库不发布主机端口。

专用配置在 Git 忽略的 private/same-origin 中，目录权限限制为当前用户、Administrators、SYSTEM。报告不包含密码、数据库口令、客户端秘密或令牌；根签发私钥仍在工作区外且未挂载至应用。生产前仍需单独评估 DDL/运行角色分离、备份和身份迁移；当前运行角色只拥有自己的测试库，不是超级用户。

### 真实表单与原生会话调用链

`首页 AuthEntryProvider → /api/identity 的 embeddedLogin 开关 → SameOriginAuthFrame → Better Auth /api/auth/sign-in/social → 同源 Keycloak /sso/realms/algoverse-so/protocol/openid-connect/auth → 原生账号/密码/注册表单 → /api/auth/callback/keycloak-p2a → /auth/embedded-complete → 父页面重新查询 /api/identity → 关闭弹窗、刷新用户状态`。

密码只交给 Keycloak 原生表单；主站没有密码代理、password grant 或虚假输入框。消息仅包含完成通知、随机 attempt 和状态，不包含令牌/代码/声称的用户；父页面校验 origin、iframe source、attempt，再向服务器查询原生会话。原生 SAMEORIGIN 和 frame-ancestors self 未放宽。只嵌入 Keycloak 表单，没有嵌入 LibreChat 整站。同源意味着主站脚本具备访问表单 DOM 的能力，未把 iframe 当作安全隔离边界。

仅 so-app 开启 `ALGOVERSE_AUTH_MODAL_MODE=same-origin`；服务端要求 issuer 与主站完全同源且位于 /sso/，其他实例默认保留原入口。涉及源码为 `src/lib/auth/config.ts`、`src/app/api/identity/route.ts`、`src/components/AuthEntryProvider.tsx`、`src/components/SameOriginAuthFrame.tsx`、`src/app/auth/embedded-complete/page.tsx`、`src/components/auth-modal.css`。首页 page.tsx/home-editorial.css、实验引擎、原阿洛集成及依赖文件未改。

### 证据与实际结果

| 检查 | 结果/证据 |
| --- | --- |
| 门户浏览器 HTTPS | 用户确认无警告、FCAA7BDD，访问日志 200；mkcert-browser-acceptance.json |
| 首页真实表单 | 用户确认弹窗内直接显示真实账号密码框、保留首页且无警告；same-origin-manual-acceptance.json |
| 构建 | npm run typecheck、隔离镜像 npm run build 均通过，没有 npm 安装 |
| 原生协议 | same-origin-native-auth.json 共 22 项通过，使用独立合成 so-bootstrap，未使用手动学生 A/B |
| SSO | Code/S256/state/nonce，主站→原生 LibreChat 不再出现密码表单，issuer/sub 一致 |
| 退出协议 | 主站→Keycloak→签名 backchannel，旧主站 Cookie 401、未过期旧聊天 bearer 401 |
| 数据库身份 | PostgreSQL subject 与 MongoDB openidId 哈希一致，新 OpenID 账号角色为原生 USER |
| 数据库权限 | 主站角色不能连接旧库/Keycloak 库且不是超级用户，聊天角色读取旧 LibreChatP2A 返回权限拒绝；same-origin-database-evidence.json |
| 探针清理 | 只经 Keycloak 原生 API 结束 so-bootstrap 遗留会话，独立查询活跃主站会话为 0；学生账号未受影响 |

第一次探针误将新 OpenID 用户角色预期为 ADMIN。实际接口为 200、原生角色 USER，本地官方 openid.ts 的 createOpenIDUser 明确使用 USER；只修正断言，没有改权限或限流。失败记录保留在 same-origin-native-auth-role-assertion-failure.json。Keycloak 首次启动发现接口短暂未就绪，LibreChat 原生重试后成功，主站正式认证请求也成功。探针清理原生 API 已完成，首次 PowerShell→sh 管道尾部 CR 导致外层退出非零，随后以数据库会话为 0 独立确认；没有反复执行管理操作。

### 尚未完成与下一步

当前人工步骤按会话逐步发出，不沿用历史“等待学生 A”状态。当前已确认实际账号进入聊天界面，正在核对聊天侧退出及主站是否失效；后续用指定合成 A/B 账号和合成记录检查界面隔离及切换残留。还需人工检查游客关闭/不反复弹出、移动端、滚动位置和密码显示交互。协议通过不替代这些人工结果，也不代表真实模型、RAG/PDF/Word 文件能力在新实例中已验收。

只读观察工具 observe-auth.mjs 查询固定合成账号的计数、subject 哈希、会话数及 Keycloak 事件；对其他人工身份只输出匿名摘要与绑定状态，不输出邮箱、密码、令牌或聊天正文。原生集合名已按 schema/原采集器校正为 conversations、memoryentries，使用 ObjectId/字符串兼容筛选；先前空库计数不作为真实数据完整性的证明。`--snapshot=标签` 可以保留分步证据。schema 使用 Better Auth 原生迁移规划器，强制限定 algoverse_so。基础设施入口为 prepare-auth.mjs、compose.auth.yaml、nginx.auth.conf.template；TLS-only 网关配置已备份。可关闭 same-origin 开关保留原认证入口，或停止新应用并恢复 TLS-only 预检配置，旧实例/数据不删除。

扩展协议工具 dual-account-checks.mjs/protocol-client.mjs 仅操作已预置 so-student-a/b 的原生 API，保留所有合成记录，覆盖双向退出、过期前旧 bearer/refresh/Cookie 拒绝、账号切换、历史/记忆/凭证元数据/附件归属、游客命名空间和重新登录 ID 保持。它不是浏览器自动化；真实模型请求为 0。首次未识别 User-Agent 的失败记录单独保留，不改原生校验或限流。

新根 `3F511EBD4F3F40AA6D45DE72134D55BFE34EBB20` 本轮仍保留信任，结束须精确移除并比较 mkcert-baseline.json。尚未回滚，不创建云服务、不切换生产。以下内容是逐阶段历史记录，发生冲突时以上文最新状态和证据为准。

## 重新访问后的入口恢复

恢复证据：`../evidence/mkcert-environment-recovery.json`；最新协议结果：`../evidence/mkcert-gateway-probe.json`。实际恢复步骤仅为启动已安装 Docker Desktop、`docker start algoverse-identity-so-gateway-1`、检查 `nginx -t`、严格 TLS/标记探针。没有 `compose up`、重新构建、拉取镜像、删除容器/卷、签发或导入证书。

- 初始 Docker API 管道 `dockerDesktopLinuxEngine` 不存在，3444/3443/3088/3000 未发现监听。此次拒绝连接发生在建立 TLS 之前，不能把它当作证书信任错误。
- 原容器均存在，检查时为停止状态；预检网关 `RestartPolicy=no`，没有 OOM 标志，没有记录到可进一步确认引擎退出原因的信息。不能仅凭此断言是用户关机或哪个程序终止了 Docker。
- 预检容器 `ddc7df482548cd668175c6e2bf56aa336cbafb50a0372bd660e1e516633fc6b0` 原样启动，当前只监听 `127.0.0.1:3444`。两个域名 `/phase-one` 都为 200、标记 `FCAA7BDD`、`authenticationReady=false`、`modelRequests=0`，保留 SAMEORIGIN/CSP。
- 当前公共根指纹仍为 `3F511EBD4F3F40AA6D45DE72134D55BFE34EBB20`；当前用户 Root 存在、LocalMachine 未新增根，与新轮次基线比较只有预期新根。旧临时根仍缺失。叶证书指纹和期限未变，没有执行 mkcert 生成或安装。
- 其他原 P2-A、现用阿洛和数据库容器的 ID/停止状态/启动时间/重启计数与本轮启动前快照一致。本轮没有主动启动或重启这些容器，不能将本次结果称作“主站、阿洛、数据库全部已恢复运行”。数据卷保留，没有业务数据写入操作。

最新主验证地址：`https://portal-so.p2a.localhost:3444/phase-one`。

同一预检网关的备用地址：`https://chat-so.p2a.localhost:3444/phase-one`。

下一人工操作只重新访问主验证地址，先确认是 JSON 标记还是具体错误；本轮没有浏览器自动化，不能将程序通过视作浏览器通过。若仍是 `AUTHORITY_INVALID`，继续下文已收集的证书证据排查，不重新安装根。

mkcert 实际进度：固定版本安装完成 → 新根生成和当前用户导入完成 → 叶证书接入预检网关完成 → 严格程序探针通过 → 浏览器根信任尚未验收通过 → 同源真实表单与后续统一登录验收尚未完成。没有在昨晚进入新同源认证数据库或认证实例建设。

## mkcert 浏览器报错排查（只读）

证据：`../evidence/mkcert-browser-error-diagnosis.json`。用户报错后未重新生成、导入、移除证书，未重启服务、改变代理/浏览器策略或修改统一认证代码。

| 用户要求 | 本轮实际检查结果 |
| --- | --- |
| 浏览器实际收到的证书/签发者 | 用户截图证书 SHA-256 `F13FD93F5F23FD882BD9ACA3B7652CAA181B20DA609687495B44A881C1DF1483`，公钥 SPKI SHA-256 `5E7CE51A804B2494827202DF74052B1D7D9B46F4276AD66582DADA5447F40687`；两者与本机新 leaf 完全一致，颁发者为同一 mkcert CA |
| Windows 当前用户/系统根库 | 当前用户 Root 存在新 CA，LocalMachine 不存在；CurrentUser/LocalMachine Disallowed 无该根；物理用户 Root 项存在 |
| mkcert 根与已导入根一致性 | DER 字节完全一致，SHA-1 `3F511EBD4F3F40AA6D45DE72134D55BFE34EBB20`，SHA-256 `881FFA55C4689B93CEBAD6ED91B1A4574653071336D981BEC06E4F06CC736772` |
| Docker/反向代理实际加载证书 | 检查实际 Mounts 和容器公共证书内容，均为 LocalAppData 的新 leaf；实际 TLS 返回的 DER SHA-256 为 `F13FD93F5F23FD882BD9ACA3B7652CAA181B20DA609687495B44A881C1DF1483`，与准备阶段一致，未发现旧证书残留加载 |
| 完整链是否通过 | OpenSSL 显式公共根 + `-verify_return_error` + `-verify_hostname` 返回 0；服务端发送 1 张 leaf，由本地根直接签发，不需要中间 CA。Windows 系统链也构建到同一根，根无错误，但完整离线吊销检查返回 `RevocationStatusUnknown`，因此 **Windows 全部检查尚未通过** |

PEM 文件 SHA-256 `FC38F684BD090E337D162FC7CADB2CE2162873DEBF6BEB1C6532146876E149F0` 与上表 DER 指纹属于不同编码的哈希，不能因两者不同误判加载错误。浏览器展示的服务器证书 SHA-256 应与 DER 指纹比较；SHA-1 如需对照为 `D6735F50D5AEEF294874BE848D1C25CC1CCCFDA9`。

新发现的运行上下文差异：当前 Chrome 进程属于相同 Windows 用户，但没有 `--user-data-dir` 参数，未使用约定的 `chrome-p2a` 测试配置；同时应用内浏览器也打开了该测试 URL。这足以说明此前不能假设用户始终处于指定 Chrome 配置，却**不能单独解释根信任错误**。未发现禁用 TLS 的命令参数。浏览器实际证书和对应窗口仍须核对。

系统代理已启用且为回环代理，配置包含 localhost 绕过，未发现 `<-loopback>`；暂不能认定代理拦截或 DNS 错误为原因。相关 Chrome/Edge 注册表位置未找到证书管理策略值，但未检查云端策略或扩展实际代理，因此不能据此排除所有浏览器策略影响。没有更改代理、hosts、DNS 或证书策略。

用户截图中 leaf 公用名未设置是 mkcert 普通服务器证书的表现，域名通过 SAN 校验；本 leaf 的两个 SAN 与目标一致，不需要因 CN 空而重新签发。根没有 EKU 限制，当前用户根库也未显示额外用途限制。只读查询实际 Windows Chrome Default 与指定 P2-A profile 的 `ServerCertificate` 数据库，仅按两个目标指纹筛选，均未发现用户级信任/拒绝项；未读取 Cookie、登录数据或其他证书内容。这不能排除尚未确认的另一个浏览器会话/云端策略。

本轮剩余唯一人工步骤是在**刚才报错的同一浏览器窗口**打开 `chrome://certificate-manager`，仅查看平台/Windows 导入的根中是否能见到指纹 `3F511EBD4F3F40AA6D45DE72134D55BFE34EBB20`。不导入、不删除或更改信任。若该内部地址打不开，也须如实记录，以确认报错窗口的实际浏览器上下文。此检查将区分“浏览器未采用 Windows 根”与“能看到根但另有策略或链验证错误”。不得在证据不足时将这两个可能性写成已确认原因，也不得通过补发证书、扩大到 LocalMachine、关闭吊销或忽略告警来试错。

## mkcert 最小验证进行中

- 工具固定 v1.4.4 Windows amd64，从官方发布地址获取，便携安装于当前用户 LocalAppData 的 `AlgoVerse/P2A-mkcert/tools`，未修改 PATH、未安装包管理器或 npm 依赖。实际 SHA-256 为 `D2660B50A9ED59EADA480750561C96ABC2ED4C9A38C6A24D93E30E0977631398`，与审查的 Scoop 清单交叉核对一致，`-version` 返回 v1.4.4。未声称验证了维护者签名。
- 专用 CAROOT 为 LocalAppData 下 `AlgoVerse/P2A-mkcert/ca`，位于工作区外。CA/edge/tools 目录仅当前用户、Administrators、SYSTEM 有权访问；签发 CA 私钥没有进入仓库、Docker 挂载或镜像，未读取或打印私钥正文。
- 新 CA SHA-1 指纹：`3F511EBD4F3F40AA6D45DE72134D55BFE34EBB20`；SHA-256：`881FFA55C4689B93CEBAD6ED91B1A4574653071336D981BEC06E4F06CC736772`。
- 用户手动确认 Windows 安装提示。`TRUST_STORES=system` 仅设置在本次进程内并恢复原值；实际 CurrentUser Root 只增加上述指纹，没有删除其他根，LocalMachine Root 集合不变，旧指纹 `8706E08DE1FF9467EDE621D7C994BC9BAE9530F1` 仍缺失。
- 叶证书只含 `portal-so.p2a.localhost`、`chat-so.p2a.localhost` 两个现有域名，没有通配符或新增域名。自签名/签发者/域名/期限检查通过；有效期具体以公共证书和 `mkcert-preparation.json` 为准，并不代表批准将 CA 保留十年。
- 使用 `compose.preflight.yaml` 加 `compose.mkcert.yaml`，仅重建已有 `algoverse-identity-so-gateway-1` 以应用证书绑定。3444 仍只绑定 127.0.0.1；仅挂载 leaf、leaf 私钥、原 Nginx 配置，全部只读。没有 CA 签发私钥挂载。`nginx -t` 通过，SAMEORIGIN/CSP 保留。
- `probe-mkcert.mjs` 对两个 `/phase-one` 严格验证项目 CA、实际服务端 leaf 指纹和域名，均返回 200、标记 FCAA7BDD、`authenticationReady=false`、`modelRequests=0`。仍显式连接 127.0.0.1，不代表浏览器 DNS 和根信任已验收。
- Windows curl 不加额外 CA、没有任何跳过校验参数，仍报告 `CRYPT_E_NO_REVOCATION_CHECK`。mkcert 没有自动消除 Schannel 吊销限制。该客户端尚未通过，浏览器是否通过须分别记录；不得改为 `--ssl-no-revoke`、`-k` 或禁用安全策略。
- 本轮前后现用阿洛、旧 P2-A 三个应用与网关、PostgreSQL、MongoDB 的启动时间/运行状态/重启计数完全一致；没有创建账号、逻辑库或调用模型。统一认证逻辑、数据库、首页、实验引擎和原 Arlo 挂载均未更改。

证据：`../evidence/mkcert-preparation.json`、`mkcert-trust-status.json`、`mkcert-gateway-probe.json`、`mkcert-system-check.json`。新的基线及路径状态在 Git 忽略目录 `../private/mkcert-baseline.json`、`mkcert-state.json`；不含私钥正文。当前 `Trusted=true`、`RollbackPending=true`、`BrowserVerified=false` 是实际状态。

当前唯一人工步骤：使用独立持久 Chrome 测试配置打开 `https://portal-so.p2a.localhost:3444/phase-one`，确认没有安全警告并看到 `FCAA7BDD`。不登录、不使用浏览器自动化；若遇警告只记录错误码，不点击忽略。用户返回后先核对网关访问记录，再逐步测试另一个域名。

### 新 CA 的精确回滚约定

用户授权只限本轮连续验收。结束时仅删除新指纹 `3F511EBD4F3F40AA6D45DE72134D55BFE34EBB20`，对照 **mkcert-baseline.json**（不是旧轮次基线）核验 CurrentUser Root 与 LocalMachine Root 的完整集合，并保存实际回滚记录。旧 CA 的已完成回滚证据继续保留。

`Manage-MkcertTrust.ps1` 默认 Inspect；Install 使用核验二进制与公共指纹；Remove 使用精确指纹，不调用按序列号匹配的 mkcert 卸载器。若 Windows 删除提示需手动确认，应由用户在可见窗口完成，不能重试隐藏进程。也可用当前用户证书管理器核对新指纹后删除，由脚本 Inspect 和基线比较做独立确认。不能仅看到成功提示就声明恢复。

当前仍等待人工浏览器验收，尚未移除新 CA。验收结束需根据实际结果停止本轮预检入口，并保留架构代码、原证书、所有数据库及卷。不能把安装许可扩展到现用阿洛的证书切换或全局信任库。

以下清理记录和 mkcert 评估是采用前的历史依据，最新已执行状态以上文为准。

## 清理结果与 mkcert 评估

### 临时 CA 已安全移除

指纹：`8706E08DE1FF9467EDE621D7C994BC9BAE9530F1`。证据为 `../evidence/continuous-trust-rollback.json`，状态文件 `../evidence/continuous-trust-status.json` 已更新为 `Trusted=false`、`ContinuousAcceptanceActive=false`、`RollbackPending=false`。

- 当前用户/本机 Root、CA、Disallowed 中均未发现该指纹；当前用户物理 Root 注册表项不存在。
- 当前用户根证书集合恢复原始基线；本机根证书集合没有变化；没有其他新增或缺失根。
- 之前用户报告删除但实际仍残留的情况没有被当作成功；最终结论基于本轮独立只读核验。此前后台删除未完成，本次由用户手动确认删除，没有再次循环执行安装或删除。
- 私钥文件与证书文件保留，原权限加固继续生效；没有恢复宽权限，没有读取私钥正文。
- 旧 P2-A 主站/Keycloak/LibreChat/网关、现用阿洛、PostgreSQL、MongoDB 的启动时间、状态和重启计数均与导入前服务基线一致。本轮没有启停服务、修改数据库或业务代码。测试暂停不表示容器已经全部停止。
- 信任库回滚不等于旧 P2-A HTTPS 地址依旧受信任；旧测试地址再次出现 CA 警告属于移除后的预期结果，不应继续点击忽略。没有对现用阿洛的证书或数据实施替换。

### 此前失败的根本原因

| 事实 | 结论范围 |
| --- | --- |
| 项目 CA 探针显式传入 `ca`，容器显式配置 `NODE_EXTRA_CA_CERTS`；同一入口的默认信任拒绝连接 | 程序与浏览器的信任配置不同；不能拿程序通过证明浏览器已信任 |
| Windows 未安装/已按阶段移除项目根时，原生 TLS 客户端复现 `SEC_E_UNTRUSTED_ROOT` | `NET::ERR_CERT_AUTHORITY_INVALID` 的根信任问题已确认，不需要靠替换身份架构解决 |
| 旧证书签名、用途、有效期和五个域名覆盖验证通过 | 没有证据把当前错误归咎于失效签名、缺中间证书或 SAN 不匹配 |
| 导入后 Schannel 报 `CRYPT_E_NO_REVOCATION_CHECK` | 另有吊销信息兼容性限制；浏览器是否报相同错误尚未实测，不能混为同一问题 |
| 7 天叶证书、30 天根证书；信任随阶段安装/删除；窗口判断曾混淆 Chrome/Edge | 开发期证书生命周期和人工验收流程没有形成持续、统一的基线 |
| 探针固定连接 127.0.0.1，系统 DNS 对这些子域未解析 | 程序通过也不验证浏览器解析链路；mkcert 不负责修复 DNS 或代理路由 |

### 官方项目核查与兼容性

核查对象为 [FiloSottile/mkcert 官方仓库](https://github.com/FiloSottile/mkcert)，本轮查询到的最新正式发布是 [v1.4.4](https://github.com/FiloSottile/mkcert/releases/tag/v1.4.4)，发布于 2022-04-26；许可证为 [BSD-3-Clause](https://github.com/FiloSottile/mkcert/blob/v1.4.4/LICENSE)。没有把 release 年龄解释为漏洞已确认，也未运行二进制安全测试。后续若采用，应固定来源与版本，核对发布物；不能将自己计算的文件哈希冒充维护者签名。

| 对象 | 源码/现有配置依据 | 评估 |
| --- | --- | --- |
| Windows x64 | 官方发布提供 Windows amd64 二进制；当前 Node 平台为 win32/x64 | 无需为项目引入 npm 包或另一套认证组件；尚未下载/安装工具 |
| Windows 根信任 | `truststore_windows.go:66` 使用 `CertOpenSystemStoreW("ROOT")`；微软明确该 API 为当前用户存储 | 适合原来的 CurrentUser 范围；仍需系统确认和实际存储差异验收，不能承诺自动跳过系统提示 |
| Nginx | 输出普通 PEM；现有 compose 已将 leaf/key 只读挂载至 `/certs/server.crt`、`/certs/server.key` | 可替换隔离网关的 TLS 材料；mkcert 本身不配置 Nginx、不替服务重载 |
| Better Auth、LibreChat / Node | 现有 compose 使用 `/certs/ca.crt` + `NODE_EXTRA_CA_CERTS` | 可沿用机制，仅提供公共新根；Windows 信任不会自动进入 Linux 容器，须同步材料并重启对应隔离 Node 进程读取新根 |
| Keycloak + OIDC | 浏览器边缘 TLS 在 Nginx；现有 Keycloak 内部 HTTP；issuer/client/PKCE 不依赖证书品牌 | 保持 issuer、域名和端口即可避免因换根改变身份命名空间；仍保留签名、issuer、audience、state、nonce、PKCE 验证 |
| PostgreSQL、MongoDB | 仅做 HTTPS 证书管理，不访问业务数据库 | 不需要迁移用户、会话或聊天数据，也不按邮箱合并任何账号 |
| 同源弹窗 | SAMEORIGIN/CSP、路径与 iframe 回调是另一层问题 | mkcert 只消除可信 TLS 前置阻碍，不证明原生表单嵌入已经可行 |

Windows API 依据：[微软 CertOpenSystemStoreW](https://learn.microsoft.com/en-us/windows/win32/api/wincrypt/nf-wincrypt-certopensystemstorew)。Node 依据：[NODE_EXTRA_CA_CERTS](https://nodejs.org/api/cli.html#node_extra_ca_certsfile)：仅进程启动时读取，且客户端显式指定 `ca` 时不会自动叠加该环境变量。

### 能解决什么、不能保证什么

官方 `cert.go:47` 生成 DNS/IP SAN 和服务器证书；`loadCA` 复用固定 CAROOT 中的 CA。可减少自行维护 OpenSSL 生成参数、域名列表和根材料来源的成本。v1.4.4 默认根期限 10 年、叶证书 2 年 3 个月；这比现有极短期限容易连续开发，但没有自动续期守护进程，仍须到期预检，实际客户端兼容性需要验证。[证书源码](https://github.com/FiloSottile/mkcert/blob/v1.4.4/cert.go)

它不能使未获信任的根自动变可信，不能代替正确的 Windows 用户上下文、Docker 公共根配置或浏览器验收。证书模板没有提供 CRLDistributionPoints/OCSPServer，因此不能宣称换用它一定解决 Schannel 的 `CRYPT_E_NO_REVOCATION_CHECK`。curl 官方也说明 Schannel 会进行吊销检查；若实测仍失败，必须按实际策略和需求处理，禁止 `--ssl-no-revoke` 或其他跳过手段。[curl 验证说明](https://curl.se/docs/sslcerts.html)

### 安全影响与未来采用条件

1. mkcert 根仍是本地信任锚。默认 CA 没有 DNS Name Constraints，授予的信任不限于测试域名，也不限于单个 Chrome 配置。选定少量 leaf SAN 可以减少该叶证书的范围，但不能约束根的签发权限。CA 私钥泄露仍会危及信任它的用户。[官方说明](https://github.com/FiloSottile/mkcert#installation)
2. 固定项目专用 CAROOT，置于工作区外的受限当前用户目录；核查 Windows ACL，不能把 Go 的 Unix 文件 mode 当作 Windows ACL 加固证明。根私钥不得进入 Git、Docker 镜像、容器或聊天记录；Nginx 仅需要 leaf 与 leaf 私钥，Node 仅需要公共根。
3. 若后续批准安装，限制 `TRUST_STORES=system`，避免顺带修改 Java/NSS 等信任库；作为原 Windows 用户运行并核对仅 CurrentUser Root 增加指定新指纹，LocalMachine 集合不变。[选项源码](https://github.com/FiloSottile/mkcert/blob/v1.4.4/main.go)
4. 官方 Windows `-uninstall` 按序列号匹配删除，并非按指纹；本项目要求精确回滚时，应记录新根指纹并逐项核对，不能只看到卸载提示便认为基线恢复。卸载不删除 CA 文件，须保留/退役密钥材料的明确计划。[Windows 源码](https://github.com/FiloSottile/mkcert/blob/v1.4.4/truststore_windows.go)
5. 不建议把已清理的短期 OpenSSL CA 私钥复制重命名进 CAROOT：这既不改善旧 CA 期限，也没有充分验证密钥格式与完整生命周期。旧材料仅保留作历史；是否创建专用 mkcert CA 需用户再次确认。

### 明确建议与待批准顺序

建议将 mkcert 作为本地开发 TLS 的候选工具，先做最小兼容性验收。没有证据证明现有 Keycloak + Better Auth + OIDC 不可行，暂不需要更换架构或转 Railway。现在只完成源码评估，不以“成熟工具”替代实际通过证据。

后续需用户确认的操作是：获取固定版本官方 Windows 二进制、建立受限 CAROOT、生成及导入一张开发根、签发仅覆盖所需域名的服务器证书、对隔离网关和 Node 公共根挂载作局部配置。没有新增付费服务、数据库依赖或前端依赖；也不触碰现用阿洛的 MongoDB/会话/上传卷。

通过顺序为：信任库精确差异 → 服务端证书指纹/SAN/期限 → 显式根 TLS → 无额外根的原生系统客户端和人工浏览器分别记录结果 → 三域及同源入口无警告 → 再进行登录/PKCE/双端身份/双账号隔离/跨端退出 → 最后同源表单。任何层失败都记录具体原因，不重复换 CA 或降低校验。生产 HTTPS、正式部署与真实数据迁移仍另行评估。

验收结束按批准的保留期限精确移除新根并验证完整基线；若需要持续开发信任，必须明确期限。不能同时承诺“每轮结束删除根”和“以后浏览器无需建立信任”。**当前没有实施上述任何新安装或签发步骤。**

## 连续验收中的信任修复记录（历史）

以下记录曾获用户授权的导入过程，已由上文手动清理与基线复核结案；不能据此认为旧 CA 当前仍受信任。没有永久保留授权。

- 已保存原 CurrentUser/LocalMachine 根证书集合、Windows 用户 SID、旧服务启动基线，以及证书目录/文件原 ACL。基线位于被 Git 忽略的 `../private/continuous-trust-baseline.json` 与 `../private/tls-permissions-before-continuous.json`，不含私钥正文。
- `../Harden-LocalTls.ps1` 仅处理现有 TLS 目录及 7 个文件，拒绝链接和异常文件清单；现在均禁用权限继承，只授予当前用户、Administrators、SYSTEM 完全控制。所有者不变。首次 `Set-Acl` 请求额外 SACL 特权而失败，随后改为 .NET 仅修改 DACL 的接口成功；没有提升安全特权，也没有更改审计策略。
- Windows 安装提示由用户手动点击确认。导入后比对：CurrentUser Root 仅增加 `8706E08DE1FF9467EDE621D7C994BC9BAE9530F1`，没有删除其他根，LocalMachine Root 集合不变。见 `../evidence/continuous-trust-status.json`。
- 仅启动已有 `algoverse-identity-so-gateway-1`。`nginx -t` 通过，3444 仍只绑定 127.0.0.1。没有重建环境、数据库或账号。
- 两个 `/phase-one` 显式项目 CA 检查均 200，保留标记 `FCAA7BDD`、TLS 验证和 SAMEORIGIN/CSP。见 `../evidence/same-origin-post-trust-preflight.json`。旧失败证据未覆盖。
- **不能宣称 Windows 所有 TLS 客户端均已通过**：无额外 CA、无跳过校验的 Windows curl 当前返回 `CRYPT_E_NO_REVOCATION_CHECK`，原有 `SEC_E_UNTRUSTED_ROOT` 已不再出现。现有叶证书未发布 CRL/OCSP 信息，系统 Schannel 吊销检查仍有限制；未使用 `--ssl-no-revoke`、忽略证书、修改策略或其他降低验证的方法。浏览器实际结果待用户确认，若同样失败则针对新错误补齐证书能力，而非重复安装根。
- 旧 P2-A 主站、Keycloak、LibreChat、PostgreSQL、MongoDB、gateway，以及现用阿洛 API 的启动时间/重启计数/运行状态均与基线完全一致。见 `../evidence/continuous-trust-system-check.json`。未写业务数据、未读取账号凭证、未进行浏览器自动化。

原计划的下一人工步骤为访问 `/phase-one`。目前测试已暂停，旧 CA 已删除；该步骤不再是当前操作指令，不应继续访问后忽略证书警告。

当时规定的回滚步骤（本轮最终通过手动精确删除与独立只读基线核对完成，没有重复执行后台删除）：

1. 在同一 Windows 用户上下文，使用 `../Manage-LocalTrust.ps1 -Action Remove`，仅删除上述精确指纹。
2. 验证 CurrentUser Root 不再包含该指纹；与本轮基线比较完整根集合、LocalMachine 根集合，记录新增/缺失项。若存在其他来源变化，只报告，不删除其他根。
3. 将 `continuous-trust-status.json` 更新为验收结束、`Trusted=false`、`RollbackPending=false` 并保存实际回滚证据；未执行前不得声称已回滚。
4. 证书目录权限加固继续保留，不自动恢复宽权限。数据库、证书文件和旧服务均保留。最新回滚完成状态以上文证据为准。

## 本轮信任问题诊断

导入前可复核证据：`../evidence/local-tls-node-diagnosis.json`、`../evidence/local-tls-windows-diagnosis.json`。证据采用实际 UTC 采集时间。以下保留修复前的诊断快照，不代表当前 CA 仍缺失；最新状态以上文连续验收记录为准。

| 检查 | 实际结果 | 含义 |
| --- | --- | --- |
| 旧 P2-A 三个 HTTPS 入口，Node 默认信任 | 均报 `UNABLE_TO_VERIFY_LEAF_SIGNATURE` | 默认信任中没有该项目 CA |
| 同样三个入口，显式传入项目公共 CA | 3/3 严格 TLS、域名及服务端证书指纹验证通过 | 原探针通过的是项目指定 CA，不是 Windows/浏览器信任 |
| Windows 自带 curl / Schannel，无 CA 参数、无跳过验证 | 返回 60 / `SEC_E_UNTRUSTED_ROOT` | 已独立复现根不受信任，而非仅依据用户截图推测 |
| Windows 当前用户与本机的 Root、CA、Disallowed 存储 | 均未发现该指纹或同名 CA | CA 未安装，也没有发现显式拒绝该 CA 的记录 |
| 本地 CA 公共证书与证据副本 | SHA-256 一致；自签名有效 | 沿用原 P2-A CA，没有发现换成另一张 CA |
| 叶证书与 CA | 签名、签发者、用途验证通过；OpenSSL `verify -purpose sslserver` 成功 | 根直接签发服务器证书，没有中间 CA 缺失；发送根证书本身也不会建立系统信任 |
| 域名 | `*.p2a.localhost` 覆盖 app/auth/chat/portal-so/chat-so | 五个地址没有 SAN 不匹配问题；不覆盖裸 `p2a.localhost` 或多层子域 |
| 运行中的网关 | 3443 只绑定 127.0.0.1，返回证书与磁盘一致 | 本次三个运行入口没有读到另一张服务证书 |
| 新同源网关 | 保留的容器停止，3444 未监听 | 新入口本轮没有再次启动；以前的成功协议探针与失败浏览器证据保留 |
| 浏览器进程，只读元数据检查 | 当前发现 Edge，所属用户与检查信任库的 Windows 用户一致；未发现 Chrome 进程 | 不再声称控制或观察到了此前的 Chrome Guest 窗口；本轮未读取页面、Cookie 或浏览器存储 |

既往 `trust-installed.json` 记录过临时导入成功，随后 `trust-rollback.json` 和 `manual-trust-closed.json` 记录按要求移除。本轮再次确认根不存在。因此“曾经导入/点击继续”不等于当前持续信任。`probe-preflight.mjs` 显式提供 `ca`，主站和 LibreChat 容器使用 `NODE_EXTRA_CA_CERTS`；这些配置不会向 Windows 安装根证书。此差异足以解释现有错误，不需要更换 Keycloak、Better Auth、OIDC 或数据库。

另外，系统 DNS API 没有解析这些 `.localhost` 子域，hosts 中未找到对应条目。协议探针显式连接 127.0.0.1，保留真实域名用于 SNI 和验证，因此不证明浏览器解析链路。用户报告的是证书错误而非域名无法解析，但本轮没有读取浏览器实际远端地址，不能证明浏览器收到的叶证书一定相同。安装后的人工验收仍需核对地址与证书指纹；本轮未改 hosts、代理或 DNS。

Windows 离线 X509Chain 另报 `RevocationStatusUnknown`（系统模式还报 `UntrustedRoot` 和 `OfflineRevocation`）；显式 CustomRootTrust 只消除了根不受信任，未使离线吊销检查全部通过。现有测试证书没有 CRL/OCSP 地址。这不是当前浏览器 `AUTHORITY_INVALID` 的另一项已证实原因。Chrome/Edge 的 HKCU/HKLM 策略位置未发现启用强制本地根在线吊销检查的值；这不等于检查了所有云端浏览器策略。若信任修复后出现吊销错误，应核对实际策略并补充证书生命周期能力，不能关闭吊销或 TLS 校验。

## 现有证书来源与安全边界

- 生成来源：项目 `../setup.mjs` 第 28–35 行通过现有 Git OpenSSL 本地生成，CA 名称为 `AlgoVerse P2A Synthetic Local CA`，RSA 3072 / SHA-256。不是从第三方下载的根。
- 精确 SHA-1 指纹（用于 Windows 定位与回滚）：`8706E08DE1FF9467EDE621D7C994BC9BAE9530F1`。
- SHA-256：`406A4422105EC503CA880C3B8A3AA04CC5CA5648BA9DC1C911836C109D561387`。
- CA 到期：2026-12-27 20:48:44（北京时间）；服务器证书到期：2026-12-04 20:48:44（北京时间）。当前均在有效期内，但七天服务器证书不适合长期无人维护。
- `ca.key` 与 `server.key` 文件本身已禁止继承，只允许当前用户、Administrators、SYSTEM；未读取私钥内容，未发现私有目录内有 Git 跟踪文件。
- TLS 父目录和公共证书仍继承较宽的 Modify 权限。仅凭文件 ACL 不能承诺整条存储路径安全，导入前应加强目录/文件保护并复查指纹；长期保留信任时，建议将签发 CA 私钥保存在工作区外的受限当前用户目录，服务器证书/公钥路径可继续复用。任何移动和权限变更须纳入下一次确认，当前未执行。
- CA 没有 Name Constraints。信任该根的影响不限于 `*.p2a.localhost`，也不限于一个浏览器配置：持有 CA 私钥的人可以签发其他域名证书。只向 CurrentUser Root 导入公共证书，不导入私钥、不写 LocalMachine、不上传，不等于“零风险”。独立浏览器配置隔离 Cookie，不隔离 Windows 信任。

## 待确认的修复与继续验证步骤

1. 复用当前 CA/服务器证书和容器；不重跑 `setup.mjs`、不重建账号/数据库、不安装 mkcert 或其他依赖。
2. 记录信任库与权限基线，保护证书目录/签发私钥，重新核对上述两个指纹和服务器证书签名。若发现材料变化、权限无法保证或泄露证据，暂停导入并报告具体原因，不直接信任。
3. 获得用户确认后，在与浏览器相同的 Windows 用户上下文，仅将公共 CA 导入 `Cert:\CurrentUser\Root`。复用 `../Manage-LocalTrust.ps1` 的精确指纹校验与导入能力；需先完善目录保护，不应直接照旧脚本未经复核执行。不得把服务器叶证书误当根安装。
4. 固定开发期信任生命周期：建议本轮同源与统一认证连续验收期间保留同一 CA，不在每一步结束后删除；验收结束后按原指纹移除，最迟在 CA 到期前收尾。此安排须用户明确确认，不能将之前的临时授权解释成永久信任。
5. 复用已有独立持久 Chrome 测试配置。由用户打开/重开窗口，不操作普通浏览器窗口，不使用绕过参数，不使用浏览器自动化。先验证旧三域以及启动后新两个域均无警告；每次只提供一个人工步骤。若失败，依据新错误分类检查，不重复导入/忽略警告。
6. 复用并启动已保留的同源 gateway（不重新创建环境），严格验证 `/phase-one` 标记，再继续已确认的 `/sso/` 真实 Keycloak 表单与原生回调实验；保留 SAMEORIGIN/CSP、自有数据隔离及旧实例。
7. 增加到期预检。当前叶证书可直接复用；到期前只在同一 CA 下续签叶证书并验证网关，不重装根。续签不能超过 CA 有效期；CA 到期/泄露时必须单独轮换。首次续签需保留旧证书及可恢复路径，按实际服务验证；本轮未签发或替换任何证书。
8. 验收结束精确移除本次指纹并比对信任库基线；不删除其他根，不删除数据库。若用户决定继续长期本地开发，须另行明确保留期限，不能承诺删除根后 HTTPS 仍会受信任。

公共文档依据：[Chrome 对 Windows 本地信任的说明](https://chromium.googlesource.com/chromium/src/net/+/HEAD/data/ssl/chrome_root_store/faq.md)、[Edge 对本地根的支持](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-security-cert-verification)、[Microsoft CurrentUser 导入说明](https://learn.microsoft.com/en-us/powershell/module/pki/import-certificate?view=windowsserver2025-ps)。安装正确根是建立信任，并非关闭校验；安装后浏览器验收仍待实际操作。

只读复核命令：`node .poc/identity/inspect-local-tls.mjs`。结果只证明程序证书验证；不会宣称浏览器已经通过。新增诊断脚本不读取私钥，不处理登录数据，也不写信任库。

- 项目：`algoverse-identity-so`。
- 最初仅创建 `gateway`；曾因信任问题停止，现已在授权导入后复用启动。
- 入口：`https://portal-so.p2a.localhost:3444/phase-one`。
- 备用入口：`https://chat-so.p2a.localhost:3444/phase-one`。
- 仅绑定 `127.0.0.1:3444`，不覆盖旧 P2-A 的 3443 或现用阿洛的 3088。
- 复用已有固定 Nginx 镜像和已签发证书；本轮已按授权导入现有公共 CA，未签发证书或关闭 TLS 校验。
- 未创建数据库、角色、用户、模型 Key 或认证实例。

## 已执行检查

2026-11-28 北京时间 23:53 的协议探针确认：两个入口均为 HTTP 200、证书链及主机名按现有公共 CA 验证通过、公开验证标记相同。

响应保留 `X-Frame-Options: SAMEORIGIN`、`frame-src 'self'`、`frame-ancestors 'self'` 和 `object-src 'none'`。前置验证页额外限制 `default-src 'none'`，只输出 JSON。

证据：`../evidence/same-origin-preflight.json`。其中 `browsersVerified=false`、`authenticationReady=false` 是实际状态；`browserVerification` 记录用户报告的证书阻断，`gatewayStopped=true` 记录已停止新增容器。不能把显式 CA 协议探针当作浏览器信任证明。

同一轮核对中，原 P2-A 主站、身份源、隔离阿洛及现用阿洛的容器启动时间均未改变。

## 最初暂停记录（历史）

用户已手动打开验证入口并报告证书警告。本轮按约定停止后续环境建设，保留配置、隔离网络及证据；没有要求点击证书例外或导入 CA。

在浏览器信任门槛解决前，不继续已确认方案中的专用逻辑数据库、独立 Keycloak/主站/LibreChat 实例及真实原生表单验证。下方启动命令仅作操作记录，不表示需要用户再次重复测试。

## 可重复操作

从项目根目录执行：

```powershell
# 只生成公开标记和前置配置，已有标记会保留
node .poc/identity/same-origin/prepare-preflight.mjs

# 使用缓存镜像启动前置验证，不拉取镜像
docker compose -f .poc/identity/same-origin/compose.preflight.yaml up -d --no-deps --pull never gateway

# 严格验证 HTTPS，不操作浏览器或信任库
node .poc/identity/same-origin/probe-preflight.mjs

# 停止本次前置入口，保留配置及证据
docker compose -f .poc/identity/same-origin/compose.preflight.yaml stop gateway
```

上述命令不操作旧 P2-A 项目、旧卷或真实用户数据。配置及证书材料位于已忽略的私有目录；不输出或提交私钥。
