# P2-A 本地证书修复与手动验收

日期为 2026-11-28，时区为 Asia/Shanghai。

## 当前状态

用户随后已授权证书修复。固定 CA 已成功导入当前用户根证书库，两个测试私钥 ACL 已收紧，独立持久 Chrome 已启动。读取该窗口时，Computer Use 因无法可靠识别当前浏览器 URL 而强制停止本轮操作。尚未提交合成凭据。随后已按指纹移除 CA，验证当前用户根证书集合恢复原样。P2-A 完整验收仍待完成，以下步骤保留用于后续手动验收。

本轮实测结果如下。

| 项目 | 结果 |
| --- | --- |
| 叶证书签名 | 由预期的 P2-A CA 签发，签名验证通过 |
| 域名 | `*.p2a.localhost` 覆盖 app、auth、chat 三个域名 |
| 用途 | 服务器认证 EKU，叶证书非 CA |
| 有效期 | 叶证书至北京时间 2026-12-04 20:48:44；CA 至 2026-12-27 20:48:44 |
| 三个 SNI 域名 | 均实际返回预期的同一张叶证书 |
| 项目 CA 显式验证 | 三个域名的 TLS 与主机名验证均通过 |
| Windows 根证书库 | 执行用户的 CurrentUser 与 LocalMachine 均无这张 CA |
| 浏览器控制 | 内置浏览器与原生 Chrome Guest 是独立控制通道 |
| 合成登录 | Keycloak A/B 登录事件均为 0，主站与隔离 LibreChat 尚无 A/B 用户映射 |

身份源 `/health` 返回 404，但 TLS 握手成功。其实际健康及协议检查使用 OIDC discovery，不能把该 HTTP 404 解释成 TLS 失败。

证据在 `.poc/identity/evidence/tls-chain-diagnostics.json`、`browser-connection.json` 和 `manual/*-baseline.json`。

## 窗口状态差异

原生 Chrome 的主进程为 56256，其父进程为控制助手 40072，Windows Session 为 1，窗口句柄为 1249638。这证实原生控制找回了之前由助手打开的窗口。进程参数中没有发现跳过证书错误的标记。Guest 身份来自先前实际窗口界面，进程未带 `--guest` 参数不能反向证明窗口并非 Guest。

浏览器工具另外连接内置浏览器，编号为 2。其验收页位于页签 6。该页签与原生 Chrome 窗口同时存在，互不构成对方证书确认或登录成功的证据。对话链接可能打开内置浏览器，因此后续地址应复制到选定浏览器的地址栏。

目前无法确认用户此前实际完成操作的浏览器资料、页签与会话。不能将全部差异归因于 Guest 丢失 Cookie，也不能将用户看到登录表单当作完成认证。Chrome 配置目录与 Cookie 的关系可参阅 [Chromium 配置目录说明](https://chromium.googlesource.com/chromium/src/+/HEAD/docs/user_data_dir.md)，Guest 清理行为见 [Chrome 官方说明](https://support.google.com/chrome/answer/6130773?hl=en)。

验收页会生成 8 位非秘密标记，并请求 `/p2a-check/control/<标记>`。服务器记下相同标记，用来关联实际浏览器与隔离服务。仅看到登录页不能替代此项关联。

## 可重复的证书方案

使用已核验的项目 CA，并在批准后将其公共证书导入 Windows 当前用户的受信任根证书库。使用固定的独立 Chrome 数据目录 `.poc/identity/private/chrome-p2a`，保留测试 Cookie。服务器继续只监听本机回环地址，OIDC issuer、HTTPS 回调与 Secure Cookie 保持现有配置。

Windows 当前用户的根信任会影响使用该证书库的应用。独立 Chrome 数据目录只隔离浏览器资料，不隔离 Windows 根信任。若需要连当前日常用户的信任范围也隔离，可改用同机独立的 Windows 测试账号，在该账号下执行当前用户级导入。这需要另行安排测试账号及项目访问权限。

Chrome 支持显式安装的本地根证书。当前官方文档未将 CurrentUser 的 Trusted People 列为对应信任来源，因此本方案不依赖该存储位置。[Chromium 本地信任说明](https://chromium.googlesource.com/chromium/src/+/HEAD/net/data/ssl/chrome_root_store/faq.md)

公共 CA 的 SHA-256 为 `406A4422105EC503CA880C3B8A3AA04CC5CA5648BA9DC1C911836C109D561387`。

Windows 指纹为 `8706E08DE1FF9467EDE621D7C994BC9BAE9530F1`。

已经准备的脚本如下。

| 文件 | 用途 |
| --- | --- |
| `.poc/identity/Manage-LocalTrust.ps1` | 默认只读检查；Install 导入固定 CA；Remove 按固定指纹移除 |
| `.poc/identity/Start-P2ABrowser.ps1` | 在 CA 已受信任后，打开固定的独立 Chrome 数据目录 |

安装动作收紧本 POC 的 `ca.key`、`server.key` 文件 ACL，保留当前用户、管理员和 SYSTEM 的访问。只处理这两个生成的测试文件，不读取其内容。根证书移除不会放宽私钥文件权限。

脚本校验 CA 的 SHA-256、指纹、名称、有效期及公共证书属性。本轮 Install 已成功，随后通过 Windows certutil 按指纹完成 Remove。当前状态再次为不信任。证据为 trust-before.json、trust-installed.json 和 trust-rollback.json。

经明确批准后，在项目根目录执行以下操作。

```powershell
pwsh -NoProfile -File .poc/identity/Manage-LocalTrust.ps1 -Action Inspect
pwsh -NoProfile -File .poc/identity/Manage-LocalTrust.ps1 -Action Install
pwsh -NoProfile -File .poc/identity/Start-P2ABrowser.ps1
```

安装后需在独立 Chrome 中验证三个 HTTPS 域名均可直接进入应用。不能仅用脚本显示 Trusted=True 代替浏览器验证。内置浏览器是否继承 Windows 信任尚未确认，正式验收固定使用独立原生 Chrome。

本方案不新增依赖、不配置付费服务。不会设置忽略证书错误参数，也不会把 HTTPS 改成 HTTP。当前叶证书有七天期限，后续续签应保留 CA 与 issuer，仅更新本地叶证书及对应密钥，并重新验证签名、SAN、有效期和实际握手。不要重新运行整个身份初始化来续签，以免混淆数据库凭证及客户端秘密。

回滚时先结束独立测试浏览器，再只移除固定 CA。

```powershell
pwsh -NoProfile -File .poc/identity/Manage-LocalTrust.ps1 -Action Remove
```

该命令仅移除本次固定指纹证书，不删除浏览器资料、账号、会话历史或数据卷。若需要停止整个 P2-A，可执行 `docker compose -f .poc/identity/compose.yaml stop`。现用阿洛保持独立。

## 手动登录验收步骤

以下步骤在本地信任配置获准、生效并验证后执行。仅使用 `p2a-student-a` 和 `p2a-student-b`。密码保存在本机 `.poc/identity/private/accounts.json`，在本机查看和输入，不复制到聊天、报告或证据中。

### S0 关联浏览器

在选定浏览器的地址栏复制输入 `https://chat.p2a.localhost:3443/p2a-check/`。页面应显示“P2-A 手动验收”和 8 位验收标记。把标记发给代理。代理用服务器日志核对该标记，保存 S0 快照。

保留验收页直到结束。它会有意在内存中保留一份 A 的旧令牌，用于模拟退出后的重放。令牌不会进入 localStorage、sessionStorage、IndexedDB、复制结果或服务端证据。关闭或刷新验收页后这份旧令牌与样本引用会丢失，相关重放测试需重新准备。

### S1 主站登录 A

1. 另开页签访问 `https://app.p2a.localhost:3443`。
2. 点击“统一登录”，应进入 `auth.p2a.localhost:3443` 的 Keycloak 表单。
3. 输入 A 的本地合成账号与密码，返回主站验证端。
4. 主站应显示 A 的测试邮箱、身份编号和身份来源。
5. 回复“已完成 S1”。代理采集数据库与事件快照。

通过条件是主站身份接口成功、主站仅建立 A 的账号关联与会话、Keycloak 有 `algoverse-p2a` 的成功认证事件。仅出现表单不计为通过。

### S2 第二端免重复输入密码

1. 从已登录主站点击“进入隔离阿洛”。
2. 观察是否直接进入 LibreChat 聊天界面，记录是否再次要求输入账号密码。
3. 在保留的验收页点击“读取当前身份”，应记录 actor=A。
4. 回复“已完成 S2”，并说明是否再次输入密码。

代理比较 Keycloak 用户 ID、主站 `account.accountId`、LibreChat `openidId` 及 `openidIssuer`。三端 subject 相同、issuer 正确且应用各自会话有效，才可确认身份一致。数据库只保存 subject 哈希作为证据。

### S3 准备 A 的合成样本

1. 验收页点击“保存甲的样本”。
2. 确认原生导入会话、记忆、假 Key 和合成代码附件的结果均为 passed=true。任一失败直接记录失败，不必自行重试。
3. 隔离阿洛刷新后应能打开 `P2A-A-ISOLATION`，内容明确标为合成记录。
4. 最后点击“保留甲的旧会话”，记录令牌自然到期时间。随后尽快做 S4。
5. 点击“复制脱敏结果”，将结果发给代理，回复“已完成 S3”。

验收页调用的均为 LibreChat 原生接口。样本只允许写给精确匹配的 A 邮箱，假 Key 为固定的无效测试字符串。没有供应商校验或模型生成。样本会保留在隔离测试库，便于检查退出后的数据保留。

### S4 从主站退出

1. 在主站验证端点击“退出验证”，完成原生身份源退出返回。
2. 访问或刷新主站 `/api/identity`，应返回 401。
3. 隔离阿洛刷新，观察是否仍能访问 A 的聊天内容。
4. 在保留的验收页点击“重放甲的旧会话”。
5. 将脱敏结果发给代理，回复“已完成 S4”，说明阿洛是否仍显示 A。

通过要求包括主站会话失效、另一端会话受到撤销、旧令牌在自然到期前被拒绝。若旧令牌已经自然过期，结果记为待重测；若返回 200，则旧令牌仍有效，必须记录失败。列表仍然存在于数据库是数据保留证据，不能解释为账号退出失败。

当前配置没有已验证的跨应用 back-channel logout，因此 S4 存在已知联动缺口。出现失败后先保存证据，代理据实际结果补齐。若需要继续独立测试 S5，可以在隔离阿洛再执行一次原生退出完成测试环境清理；这不能让 S4 改记为通过。

### S5 登录 B 并检查隔离

1. 从主站统一入口登录 B，应明确要求选择或输入 B，不能静默恢复 A。
2. 进入隔离阿洛，应显示 B，且无需再次输入 B 的密码。
3. 原生侧边栏不应显示 A 的 `P2A-A-ISOLATION`。
4. 验收页点击“读取当前身份”，应记录 actor=B。
5. 点击“检查甲的数据隔离”，查看历史、记忆、Key 元数据、附件列表及按资源 ID 读取的结果。
6. 所有隔离检查应为 passed=true。null 表示样本缺失或未测，不能记为通过。
7. 浏览器后退、刷新以及已有 A 页签重新访问时，不应呈现可操作的 A 私有数据。
8. 复制脱敏结果发给代理，回复“已完成 S5”。代理采集 B 的身份一致性及隔离快照。

若 B 仍看到 A、原生接口返回 A，或可以读取 A 的资源，应立即保留状态并报告。不要通过删库、删账号或清空全部 Cookie 隐藏该结果。

### S6 反向退出与数据恢复

1. 从隔离阿洛原生菜单退出 B。
2. 刷新主站身份接口，预期为 401。若仍是 B，跨端退出失败。
3. 重新登录 A，进入隔离阿洛，确认其合成会话、记忆与附件仍在。
4. 同时确认 B 未获得 A 的归属。代理比较各阶段资源计数与用户哈希。
5. 记录客户端显示与接口结果，回复“已完成 S6”。

## 代理如何核验

代理在每个阶段运行只读脚本，使用明确阶段名保存快照。

```powershell
node .poc/identity/observe.mjs s0-browser
node .poc/identity/observe.mjs s1-a-main
node .poc/identity/observe.mjs s2-a-both
node .poc/identity/observe.mjs s3-a-fixtures
node .poc/identity/observe.mjs s4-main-logout
node .poc/identity/observe.mjs s5-b-both
node .poc/identity/observe.mjs s6-reverse-logout
```

脚本不读取数据库的密码、Token、Cookie 或 Key 内容。MongoDB 连接在隔离 LibreChat 容器内复用原生连接配置。PostgreSQL 查询包在只读事务中。证据只包含合成账号的身份哈希、映射一致性、活跃会话数、资源数量、指定客户端的认证事件、经过筛选的接口路径及状态码。

请求日志不会保存查询串、认证头、Cookie 或请求体。验收页的 `frozen-user` 和 `isolation` 标签来自白名单，用来关联旧令牌重放及资源边界测试。标签是诊断信息，不能替代服务端认证。

只比较数据归属和会话行数，无法证明客户端缓存清空或旧 JWT 已失效。因此需要同时记录验收页的原生接口响应、手动页面观察与服务端快照。

## 最终验收表

| 项目 | 当前状态 |
| --- | --- |
| 项目 CA 显式校验的 TLS 链 | 通过 |
| 验收页的 8 项服务与安全检查 | 通过 |
| 代理改动后的原有 17 项检查 | 通过 |
| Windows 用户级 CA 安装 | 已执行成功，并已精确回滚 |
| 原生 Chrome 三域名无警告访问 | 完整页面检查被浏览器控制安全策略中断 |
| 同一 issuer 与 subject | 待合成登录 |
| 第二端免重复输入密码 | 待手动观察与事件核验 |
| 双账号列表与直接资源隔离 | 待样本与 B 登录 |
| 主站与阿洛双向退出 | 原生 RP 退出已启用，跨端撤销待补齐及实测 |
| 旧会话凭证重放拒绝 | 待令牌自然到期前实测 |
| A 重登录后样本保留 | 待实测 |

官方参考还包括 [Windows 用户级证书导入](https://learn.microsoft.com/en-us/powershell/module/pki/import-certificate?view=windowsserver2025-ps)、[Keycloak 退出协议](https://www.keycloak.org/securing-apps/oidc-layers)和 [Keycloak 跨客户端退出](https://www.keycloak.org/docs/latest/server_admin/index.html)。
