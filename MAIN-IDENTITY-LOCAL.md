# 主站本地统一身份接入

日期：2026-11-28（北京时间）

状态：真实主站代码已接入；本地隔离实例的 104 个协议断言、12 个 Cookie 与退出入口断言全部通过。浏览器人工验收尚未完成，不以 HTTP 客户端测试冒充浏览器测试。

> 入口更新：独立欢迎页已改为原首页内 Modal，旧地址仅作兼容跳转。参考图对应的 Keycloak 原生表单样式、当前测试结果和人工验收边界见 [AUTH-MODAL-ACCEPTANCE.md](AUTH-MODAL-ACCEPTANCE.md)。下文原认证接入测试的时刻、数量及镜像属于历史证据。

## 本轮范围

- 将 Better Auth 接入 `src/app` 真实主站，而非继续开发独立说明页。
- 继续使用现有 P2-A Keycloak、PostgreSQL、MongoDB、LibreChat、Nginx。
- P2-A 的 `app` 服务运行完整主站镜像，包含现有首页、学习路径和实验页面。
- 首页内容和原有样式文件不变；顶部栏只增加账户入口和状态。
- 实验算法和四阶段业务逻辑不变。存储层仅增加正式身份归属选择。
- 现用阿洛 `http://localhost:3088` 的容器、配置和数据卷不切换。
- 不操作 Railway，不创建云资源，不调用模型，不迁移真实数据，不提交 Git。

## 本地入口与启用条件

| 地址 | 内容 |
| --- | --- |
| `https://app.p2a.localhost:3443` | 完整智算万象主站，启用隔离认证 |
| `https://app.p2a.localhost:3443/?auth=login` | 主动打开首页认证入口 |
| `https://app.p2a.localhost:3443/welcome` | 旧入口和退出回调，兼容回首页 |
| `https://app.p2a.localhost:3443/login` | 兼容回首页的登录模式 |
| `https://app.p2a.localhost:3443/register` | 兼容回首页的注册模式，继续使用原生 `prompt=create` |
| `https://auth.p2a.localhost:3443` | 现有隔离 Keycloak |
| `https://chat.p2a.localhost:3443` | 现有隔离阿洛，使用原生 OIDC |
| `http://127.0.0.1:3000` | 原本开发实例；未写入认证配置，保持原阿洛入口 |
| `http://localhost:3088` | 现用阿洛，继续使用原生本地账号 |

认证通过 `ALGOVERSE_IDENTITY_ENABLED=true` 显式启用。目前只为完整主站的 P2-A 容器启用。未给原开发进程写入测试密钥，也没有把它指向测试数据库。因此不要把原端口 3000 的未启用状态误判为这次真实主站镜像仍未接入。

首次进入启用认证的主站时直接展示原首页，并在未登录、未选择过入口时打开 Modal。游客选择只记录展示偏好，不构成登录凭证。知识和实验页面可继续浏览；阿洛入口在服务端验证主站登录状态。

浏览器仍需信任本地 CA 才能正常显示 HTTPS 页面。本轮没有导入 CA、点击证书例外或关闭任何 TLS 校验。协议测试显式验证同一个公共 CA，不能据此声称浏览器信任问题已经解决。

## 原生调用链

```text
真实主站的登录/注册按钮
 → POST /api/auth/sign-in/social（Better Auth 原生）
 → Keycloak 授权码 + PKCE + state + nonce
 → /api/auth/callback/keycloak-p2a
 → PostgreSQL 原生 user/account/session
 → 主站 /ai-tutor 验证数据库会话
 → LibreChat 原生 /oauth/openid
 → Keycloak 复用当前身份源会话
 → LibreChat 原生 callback、OpenID 令牌及用户映射
 → MongoDB 原生用户、对话、附件、记忆及 Key 数据
```

注册按钮仅附加标准 `prompt=create`。密码表单、注册校验和账号创建由 Keycloak 原生完成，主站不新增一套密码账号。原生邮箱注册在隔离 LibreChat 中继续关闭。

参考官方说明：[Keycloak 注册发起方式](https://www.keycloak.org/docs/latest/server_admin/)、[LibreChat OpenID 令牌复用](https://www.librechat.ai/docs/configuration/dotenv)。实际验收以当前固定版本运行结果为准。

## 身份、数据和退出

稳定身份使用 `(issuer, subject)`；不以邮箱、昵称或浏览器 Cookie 值关联正式账号。Better Auth 与 LibreChat 保留各自原生用户 ID 和应用会话。

主站实验与学习记录暂时继续使用现有 JSON 存储。开启认证后，存储层优先使用服务端验证的正式身份生成独立目录；游客仍使用原 Cookie 目录。没有把游客记录自动合并到正式账号，也没有建设 PostgreSQL 业务表。后续认领需要独立、显式且可审计的流程。

跨端退出采用 Keycloak 原生 RP-Initiated Logout 与签名 back-channel 通知：

- 主站保留 Better Auth 原生会话清理和 Cookie 删除。
- 当前会话的退出 ID Token 用 Better Auth 自带加密单独保存，且不返回客户端会话接口。
- 从原生账号钩子捕获当前回调的令牌，按请求上下文绑定会话，避免读取被另一浏览器覆盖的账号级令牌。
- 主站接收通知时验证签名、issuer、audience、时效、事件类型、sid 和重放标识，仅撤销匹配的应用会话。
- 隔离 LibreChat 启用原生 OpenID 令牌复用。现有容器内附加小型 Node 退出适配，接收签名通知，并将会话撤销摘要存入同一隔离 MongoDB。
- Nginx 对受保护 API/附件增加撤销检查；之后仍由 LibreChat 原生认证和资源归属校验决定访问权限。该适配不能签发身份或放行原本未授权的请求。
- 撤销命中时返回 401；只有 Cookie 自身所属会话已撤销时才清除认证 Cookie，避免甲的旧 Bearer 请求误清除乙的新会话。
- 原生用户、对话、附件和记忆不删除；同一账号另一独立身份源会话不应受到影响。

这是为补齐现有版本跨端退出缺口的适配，不是替换聊天、上下文、历史、附件或模型调用实现。当前只在隔离实例挂载，现用阿洛未安装此适配。

## 依赖与实现位置

新增直接依赖：`better-auth@1.7.28`、`pg@8.23.1`、`jose@6.2.18`；开发类型依赖：`@types/pg@8.23.1`。安装前已说明，使用固定版本、关闭安装脚本；本轮安装审计报告 0 个已知漏洞。已核对这四个包的本地许可证元数据，均为 MIT。

| 文件 | 职责 |
| --- | --- |
| `src/lib/auth/config.ts`、`return-path.ts` | 显式开关、HTTPS 配置、站内返回路径校验 |
| `src/lib/auth/server.ts` | 原生 Better Auth/OIDC、会话身份、请求级退出凭证绑定 |
| `src/lib/auth/backchannel.ts` | 验证签名退出通知与定向撤销 |
| `src/app/api/auth/` | 原生接口、兼容原生退出入口、通知接收 |
| `src/app/api/identity/` | 当前身份、游客偏好、当前会话退出适配 |
| `src/components/AccountEntry.tsx` | 账号入口、退出按钮、焦点与页面恢复后的身份刷新 |
| `src/components/Header.tsx` | 在原有顶部栏接入账号组件 |
| `src/app/welcome/`、`login/`、`register/` | 真实入口，继续复用现有欢迎页视觉 |
| `src/proxy.ts` | 首次进入时展示入口选择，不替代服务端授权 |
| `src/app/ai-tutor/NativeTutorPage.tsx` | 认证启用时验证主站会话 |
| `src/lib/server/experimentRecords.ts` | 正式身份与游客存储命名空间分离 |
| `.poc/identity/compose.main.yaml` | 只覆盖 P2-A 应用、隔离阿洛和代理 |
| `.poc/identity/main/` | 完整主站构建、增量迁移、退出适配、启动与协议验收 |

欢迎页继续使用项目已有的不对称布局、纸张纹理和绿棕配色。参考 [One Page Love](https://onepagelove.com/) 的短介绍与明确操作层级，未替换现有首页布局，也未引入新的图标或组件库。

## 验证与证据

- `.poc/identity/evidence/main-identity-protocol.json`：真实 HTTP 请求路径、状态、检查结论；不含密码、Cookie、Token 或真实 Key。
- `.poc/identity/evidence/main-identity-database.json`：数据库只读汇总、身份摘要、映射数量及现用阿洛保留检查。
- `.poc/identity/evidence/main-identity-cookie.json`：实际 Cookie 安全属性、原生退出入口清理、旧 Cookie 失效和危险返回路径拒绝。
- 协议客户端显式标识为 `AlgoVerse-P2A-Protocol`，使用浏览器兼容 User-Agent 访问原生浏览器端接口；不是实际浏览器，也不替代 SameSite、页面布局、前端缓存的人工验收。
- 保持 Better Auth 与 LibreChat 默认限流。连续测试按实际窗口分批等待，不改变 IP 来避开限流，不提高额度或关闭保护。
- 记录和附件均为合成夹具；Key 测试仅保存明确无效的占位值，不连接任何供应商。

### 最终测试结果

完整协议测试于北京时间 2026-11-28 22:47:46 完成，119 次实际 HTTP 请求、104 个断言通过、0 个失败。Cookie 专项为 15 次实际请求、12 个断言通过、0 个失败。两份记录均标记 `tlsVerification=true`、`syntheticOnly=true`、`browserAutomation=false`、`modelRequests=0`。

| 实际请求链路 | 结果 |
| --- | --- |
| `POST app /api/auth/sign-in/social` → Keycloak 授权与登录 → `GET app /api/auth/callback/keycloak-p2a` → `GET /api/identity` | 原生授权码、PKCE、state、nonce；会话查询 200 |
| `GET app /ai-tutor` → `GET chat /oauth/openid` → Keycloak → `GET chat /oauth/openid/callback` | 主站 307，OIDC 连续 302；第二端无密码表单 |
| `POST chat /api/auth/refresh` → `GET chat /api/user` | 均 200，两个普通账号分别匹配同一身份源 subject |
| `POST app /api/identity/sign-out` → Keycloak 原生退出 → 两端签名退出通知 | 旧主站 Cookie、旧聊天 Bearer、旧刷新令牌均 401；Bearer 尚未自然到期 |
| `POST chat /api/auth/logout` → Keycloak 原生退出 → 主站签名退出通知 | 主站旧会话 401，聊天旧 Bearer 401 |
| 甲原生导入后读取实际会话 ID → 乙请求同一记录 | 甲 200，乙 404；乙不能列出甲的历史、记忆、附件或 Key 元信息 |
| 甲重新登录 → 读取原主站工作流和聊天消息 → 退出 | 原记录恢复，账号 ID 保持；退出后仅恢复原游客命名空间 |

数据库只读采集于北京时间 22:48:12 完成：

- 主站原生账号与 OIDC 映射各 11 条，均包含此前保留的合成测试数据，不能解释为 11 名真实用户。
- 本轮甲、乙各只有一条主站身份映射，分别与 LibreChat 的 subject 摘要一致；两人均为普通 `USER`，subject 不同。
- 隔离阿洛甲有 8 个会话、16 条消息、5 个附件、8 条记忆、1 条无效测试 Key 记录；乙这五类记录均为 0。数量包含此前保留的合成夹具。
- 甲已有其他测试会话仍保留；乙本轮退出后有效主站会话为 0。不能将“退出当前身份源会话”误写成“清除该用户所有设备会话”。
- 退出凭证字段的 JWT 明文特征计数为 0；实现使用 Better Auth 原生加密，且会话接口未返回该字段。
- 22:43:02 的主站日志记录一次 `oidc_backchannel_logout`，撤销 1 个匹配会话；聊天侧同一时刻记录会话撤销。日志证据只保存事件、时间与数量。
- 现用阿洛仍为 4 个用户、9 个会话、53 条消息、11 个附件；容器启动时间未变。只查询聚合数量，没有读取真实内容或凭证。
- 当前完整主站镜像为 `sha256:79842bae0d087563d39cfe5416a94892a45c651e0272a37041681f3ba637ad0c`。

附加检查：主站完整镜像构建成功，`npm run typecheck` 通过，Nginx 配置检查通过，新增脚本语法检查通过。首页内容、首页样式、实验算法目录及现用阿洛集成文件的差异检查为 0。新实现与本轮报告/证据中未检出私钥、完整 JWT 或常见真实供应商 Key 格式。

### 已确认的实现与边界

| 项目 | 实际证据 | 范围 |
| --- | --- | --- |
| 真正的主站入口 | 根目录 `src/app` 构建成完整镜像；游客进入首页、学习路径和实验页均返回 200 | 不是此前的独立验证页 |
| 原生注册 | `prompt=create` → Keycloak 注册表单 → 主站回调 → `/api/identity` 200 | 只用 `.invalid` 合成账号 |
| 单次输入密码 | 主站登录后，LibreChat 的授权请求直接 302 回调；原生刷新和 `/api/user` 均 200 | 协议层实测；浏览器行为另行验收 |
| 两端身份一致 | PostgreSQL `account.accountId` 与 MongoDB `users.openidId` 的摘要一致，issuer 相同 | 甲、乙均为普通 USER，两个 subject 不同 |
| 账号隔离 | 甲先读取自己实际保存的消息；乙直接访问同一 ID 返回 404，附件预览返回 403，修改甲的主站记录返回 404 | 未把不存在记录的 404 当成隔离证据 |
| 双向退出 | 主站退出后旧 Cookie/Bearer/刷新均失效；阿洛原生退出后主站旧会话失效 | 当前身份源会话；不强制结束同账号其他独立会话 |
| 切换保护 | 甲旧 Bearer 搭配乙新 Cookie 返回 401，且不删除乙的 Cookie；乙随后仍可访问 | 退出适配的实际修复与回归检查 |
| 访客归属 | 登录后不自动认领游客记录；退出后实际恢复原游客命名空间 | 认领流程尚未开发 |

主站与聊天侧的实际存储关系：

| 存储 | 本轮使用的结构 | 未实施内容 |
| --- | --- | --- |
| Keycloak PostgreSQL | 原生账号、客户端、身份源会话和登录事件 | 生产身份源、真实邮件与 MFA |
| Better Auth PostgreSQL | 原生 `user`、`account`、`session`、`verification`；会话增加 issuer/sub/sid 和加密退出凭证 | 学习进度、实验记录等业务表 |
| LibreChat MongoDB | 原生 `users`、`conversations`、`messages`、`files`、`memoryentries`、`keys` | 不迁移现用阿洛真实用户 |
| 隔离 MongoDB 退出适配 | `algoverse_oidc_logout`，只保存会话摘要和到期时间，24 小时 TTL | 不作为新账号系统，不签发登录凭证 |
| 主站本地持久目录 | `private/main-data` 挂载到 `/app/data`；正式身份与游客分开存储 | 不自动合并，不转成数据库业务表 |

曾有一轮历史恢复断言失败：测试脚本使用了导入文件中的会话 ID，但 LibreChat 的 `api/server/utils/import/importBatchBuilder.js:106` 会生成新 ID。该失败记录保留在 `main-identity-protocol-import-id-failure.json`。本轮已改为通过甲的原生会话列表解析实际 ID，并先验证甲可读取，再测试乙不可读取；未修改 LibreChat 的导入实现。

### 仍需人工完成

没有使用浏览器自动化，也未重复导入本地 CA。还需在用户实际浏览器中检查：入口布局、原生注册/登录交互、SameSite Cookie、跨页返回与前端缓存、退出后聊天界面的状态更新。HTTP 客户端不能证明这些项目已通过。

数据库身份映射可作为下一阶段的关联依据：使用不可变的 `(issuer, subject)` 建立唯一身份映射，再由主站内部用户 ID 关联学习进度和实验记录。游客认领需单独确认来源、幂等执行并记录审计；不得以邮箱相同或持有游客偏好 Cookie 直接合并。

## 本地启停和回滚

仅操作已经存在的 `algoverse-identity-p2a` 项目，不重新初始化数据库，不运行 `setup.mjs`，不删除卷。

```powershell
# 只查看状态
pwsh -File .poc/identity/main/Manage-MainIdentity.ps1 -Action Status

# 使用现有隔离配置启动真实主站
pwsh -File .poc/identity/main/Manage-MainIdentity.ps1 -Action Start

# 运行协议验收（会写入合成账号、会话和记录）
node .poc/identity/main/protocol-checks.mjs

# 只读采集数据库证据
node .poc/identity/main/collect-evidence.mjs

# 按需回到原先的 P2-A 验证端；保留数据库和全部数据
pwsh -File .poc/identity/main/Manage-MainIdentity.ps1 -Action Rollback
```

回滚同时关闭本轮测试注册入口和新增 back-channel 地址，恢复基础 Compose 的应用、隔离阿洛和网关。数据库仅增加可空会话字段和索引；回滚不删除这些字段，也不删除用户或记录。现用阿洛从未切换，不需要回退用户数据。脚本已完成语法与状态路径检查，本轮没有实际执行回滚，因此不能将其写成已完成运行演练。

## 明确限制

1. 不能把 HTTP 协议通过写成实际浏览器人工验收通过。
2. 本地 Keycloak 仍是隔离开发配置；没有开放生产注册，没有配置真实邮件或生产 MFA。
3. PostgreSQL 主站业务表、游客认领、真实旧账号关联和数据迁移均未实施。
4. 现用阿洛仍保留原生账号；不会自动将真实用户接入测试身份源。
5. P2-A 新增的会话字段由增量迁移创建；全新数据库仍需先使用原生 Better Auth 建表流程。本轮复用已有数据库。
6. 运行身份与迁移 DDL 权限尚未按生产要求拆分。身份源 issuer 与 provider ID 不得随意替换或跨环境复用数据库。
7. 本轮保留了失败测试产生的合成数据；汇总数量不等于正式用户数量。没有执行被拒绝的会话清理。
8. 自动审批拒绝过提高隔离限流、修改角色映射及结束会话的组合操作。该命令未执行，配置已撤回；验收继续使用默认安全设置与两个普通注册身份。
9. 实验中心仍使用原有 AI 接口和临时 Key 管理。本轮未迁移实验中心凭证，不能把聊天侧 Key 隔离结论扩大成实验中心模型服务已完成统一认证与凭证迁移；该服务层需要后续单独检查和验收。
