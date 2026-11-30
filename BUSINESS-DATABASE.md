# PostgreSQL 主站业务数据库

第四阶段，2026-11-29。
本轮完成新库与数据接线。
独立验收使用合成数据。
已获批的备份与独立预演已完成。
见 [预演结果](BUSINESS-MIGRATION-REHEARSAL.md)。
后续只读归属核验已完成。
11 组均因缺证据继续隔离。
见 [归属核验与切换方案](BUSINESS-OWNERSHIP-AND-CUTOVER-PLAN.md)。
现已提供 [原浏览器只读核验](OWNERSHIP-CHECK.md)。
凭证匹配不自动确认或绑定归属。
真实主站切换尚未批准。
3000 主站仍用原文件存储。

## 当前入口

| 服务 | 地址与用途 |
| --- | --- |
| 原主站 | <http://127.0.0.1:3000>，保留原数据 |
| 业务库预览 | <http://127.0.0.1:3500>，使用新 PostgreSQL |
| 原完整阿洛 | <http://localhost:3088>，原生账号不变 |
| 业务 PostgreSQL | `127.0.0.1:35432/algoverse_business` |

预览页沿用原页面与引擎。
新库中仅有合成验收记录。
不会在这里冒充原历史。
也没有替换完整阿洛。

## 1 现有存储核对

只统计文件与目录。
没有读取旧记录正文。
没有反查归属目录的摘要。

| 旧集合 | 文件数 | PostgreSQL 接入点 |
| --- | ---: | --- |
| `read-topics` | 11 | `learning_progress` |
| `practice` | 34 | `practice_records` |
| `sessions` | 61 | `records` 的会话集合 |
| `runs` | 68 | `records` 的运行集合 |
| `confirmations` | 51 | 原确认记录 |
| `revisions` | 3 | 原实验修订 |
| `agent-tasks` | 507 | 原任务与版本 |
| `quick-starts` | 4 | 原快捷实验 |
| `workflow-drafts` | 48 | 原工作流草稿 |
| `workbench-views` | 25 | 原工作台视图 |
| `workbench-active` | 2 | 原活动指针 |
| `diagnoses` | 21 | 原实验诊断 |

归属目录共 11 个。
已识别集合共 835 个文件。
其他 138 个文件单独保留。
总计 973 个文件。
这些数量不等于有效记录数。
还没有做内容校验或去重。

学习进度本来就由记录汇总。
本轮保留同一汇总逻辑。
原练习只保留最近一次结果。
新库另记每次提交的历史。
不会凭空补造旧答题历史。

旧游客凭证是随机 Cookie。
目录名是凭证或身份的摘要。
目录名不能证明账号归属。
未来迁移须验证服务端身份。
不能按邮箱或目录名猜测。

原阿洛的数据独立保留。
其 MongoDB、Key 和附件不入此库。

## 2 新数据库结构

本机版本为 PostgreSQL 17.12。
镜像复用现有缓存 digest。
客户端复用已安装的 `pg`。
没有新增 npm 依赖。

| 表 | 用途 |
| --- | --- |
| `business.owners` | 用户及游客归属 |
| `business.learning_progress` | 阅读标记 |
| `business.practice_records` | 每题最近一次结果 |
| `business.practice_attempts` | 每次提交历史 |
| `business.records` | 实验、版本、工作流及工作台 |
| `business.guest_claims` | 已认领游客的审计关系 |
| `public.business_schema_migrations` | 结构版本与校验值 |

复杂实验结果沿用原 JSON 结构。
JSONB 保存真实引擎输出。
不重写引擎或判题规则。
主键包含归属和记录标识。
版本写入保留首次成功者。
后续冲突返回原记录。

新库与认证库完全分开。
也不使用原阿洛数据库。
运行角色为 `algoverse_business_app`。
它不是超级用户。
不能建库、建角色或绕过 RLS。
不能改表、建表或 TRUNCATE。
表结构由独立管理员维护。

内容表强制启用行级策略。
无事务归属上下文时不可读取。
归属上下文只由服务端设置。
接口不接受用户自报 owner ID。
[PostgreSQL 17 行级策略](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)。

每个事务使用同一个连接。
提交或回滚后释放上下文。
不会在连接池中串用身份。
[node-postgres 事务说明](https://node-postgres.com/features/transactions)。

## 3 业务函数接线

入口仍是 `experimentRecords.ts`。
学习页与原 Server Actions 不变。
原历史接口也使用同一存储层。
默认后端仍为 `file`。

```text
ALGOVERSE_BUSINESS_STORAGE=postgres
ALGOVERSE_BUSINESS_DATABASE_URL=本机受限角色连接串
```

业务连接串必须独立提供。
不借用认证用的 `DATABASE_URL`。
目标库和运行角色都会核验。
配置错误或数据库故障时拒绝写入。
不会自动回落到文件存储。
否则会产生两份分叉数据。

用户归属取自已验证会话。
使用主站稳定用户 ID。
同时约束 issuer 和 subject。
不使用邮箱自动合并。
真实账号全链路尚未浏览器验收。
本轮账号隔离使用合成身份。

## 4 游客归属与认领

新游客使用独立 Cookie。
数据库只存凭证摘要。
Cookie 使用 HttpOnly 和 SameSite。
生产模式同时启用 Secure。

新旧活动指针也分开命名。
因为 Cookie 会跨端口共享。
3500 预览不会改写 3000 指针。

登录不会自动认领游客数据。
认领必须同时具备：

- 当前有效的主站登录会话。
- 当前浏览器的游客凭证。
- 同源请求与明确确认。

认领服务在一个事务内执行。
先按固定顺序锁定归属行。
等待已开始的游客写入完成。
再合并学习与练习记录。
实验标识冲突且内容不同时回滚。
既有账号记录不会被覆盖。
重复认领不重复搬运。
其他账号不能再认领同一游客。
旧游客凭证随即失效。
[PostgreSQL 17 行锁说明](https://www.postgresql.org/docs/17/explicit-locking.html)。

真实认领开关默认关闭。
获批并完成认证验收后才开启：

```text
ALGOVERSE_BUSINESS_GUEST_CLAIM_ENABLED=true
```

认领请求为同源 POST：

```text
/api/business/claim
{"confirm":"claim-current-guest"}
```

不能提交用户 ID 或游客 ID。
接口只认服务端会话与 Cookie。
当前开关关闭时返回 409。
本轮只在服务层认领合成记录。

## 5 启动与维护

本机首次部署已执行：

```powershell
npm run business:prepare
npm run business:up
npm run business:migrate
npm run business:check
```

prepare 只生成新库本机配置。
配置保存在受限的忽略目录。
该目录为 `integration/business/.private`。
已有配置不会被重新生成。
已有卷缺失密码时拒绝重置。
不要把私密目录发到聊天。

migrate 当前只建新业务表。
不含任何旧数据导入程序。
重复执行会核验结构校验值。
不会静默接受已改过的迁移文件。

3500 属于历史验收环境。日常主站见 [本地启动](./DEV-ALL.md)。复现历史 PostgreSQL 验收时可运行：

```powershell
node scripts/business-dev.mjs
```

它启动或复用原完整阿洛。
只拉起已有缓存镜像。
不会拉取或安装新依赖。
不会重建已有容器。
也不会自动运行结构迁移。
主站预览使用独立构建目录。
Next 可能更新生成类型声明。
默认首页和业务源文件保持原逻辑。

Ctrl+C 仅停止本次预览主站。
数据库和原阿洛继续运行。
业务卷名为：
`algoverse-business_postgres-data`。
禁止删除这个卷来“修复”启动。

原启动命令继续可用：

```powershell
npm run dev:all
```

它仍启动原 3000 文件主站。
没有为数据库预览更改默认入口。

## 6 API 与验收

新增 API 只在 PostgreSQL 模式开放。
写入要求同源 JSON 请求。
原页面继续使用原有业务函数。

| API | 行为 |
| --- | --- |
| `GET /api/business/progress` | 汇总当前归属的学习进度 |
| `POST /api/business/learning` | 记录阅读或取消阅读 |
| `POST /api/business/practice` | 服务端判题并保存提交 |
| `POST /api/business/experiments` | 分别创建、确认和执行原引擎 |
| `GET /api/business/experiments` | 按 runId 读取当前归属记录 |
| `POST /api/business/claim` | 获准后显式认领 |

免费验收命令：

```powershell
npm run test:business
npm run business:acceptance
npm run typecheck
```

验收仅创建合成记录。
测试数据保留在新库。
不会自动清空任何表。
HTTP 验收需要 3500 预览运行。

首次合成验收结果：

| 独立步骤 | 结果 |
| --- | --- |
| 旧存储核对 | 11 个归属目录，973 个文件 |
| 新库建表与重复执行 | 通过，未导入旧数据 |
| 数据库集成测试 | 11 项通过 |
| HTTP 业务验收 | 26 项通过 |
| 原接入及启动测试 | 16 项通过 |
| 类型检查 | 通过 |
| 新数据库停止后恢复 | 合成记录及归属 ID 保留 |
| 数据库停用时写入 | 返回 503，不转写旧文件 |

排序验收执行原真实引擎。
不是硬编码返回测试结果。
测试包含未确认禁止执行。
也包含跨游客读取及确认拒绝。

没有调用模型。
没有修改证书。
没有创建付费服务。
首次验收没有迁移真实数据。
后续仅在获批独立库预演真实副本。
原阿洛数据始终排除。

## 7 真实主站迁移门槛

新库接线与获批预演均完成。
还不能称真实主站迁移完成。
后续动作须先获具体确认。

已获批并完成备份与预演：

1. 固定清单并检查读取期间无变化。
2. 备份已识别业务集合。
3. 备份放入受限本机目录。
4. 在独立演练库验证导入。
5. 核对内容、ID、版本和归属。
6. 输出可审查的迁移差异。

本轮受限备份位置为：
`integration/business/.private/legacy-rehearsal/<批次>`。
演练库为 `algoverse_business_rehearsal`。
不会覆盖当前新库或原主站。
该目录已保存获批的 835 个副本。
138 个未分类文件先不导入。
其中可能含其他功能的私密数据。
原 AI 凭据与阿洛数据均排除。

目录归属还需单独验证。
游客使用已验证的原 Cookie。
账号使用已验证的外部身份。
未确认归属的记录只进入隔离暂存。
不能直接归给某个现用账号。

真实主站切换另行确认。
切换前需要恢复与回滚演练。
也需要完成第一阶段认证验收。
切换后不能简单改回 file 分叉写入。
应先停写并保留 PostgreSQL 新记录。
此时禁止以旧快照覆盖新数据。

## 本轮证据

- `integration/business/evidence/storage-audit.json`
- `integration/business/evidence/phase-four-acceptance.json`
- `integration/business/http-acceptance.json`
- `integration/business/restart-acceptance.json`
- `integration/business/evidence/legacy-rehearsal-acceptance.json`
- `integration/business/evidence/legacy-ownership-audit.json`

失败 HTTP 用例另留历史文件。
最终通过结果与失败记录分开。
证据不包含 Cookie、Key 或密码。
