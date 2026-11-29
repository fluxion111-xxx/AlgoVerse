# 原浏览器只读归属核验

日期：2026-11-29。
范围：获批 11 组、835 条。
原 3000 仍用文件存储。
逐组清单与操作顺序：
见 [逐组核验清单](OWNERSHIP-CHECKLIST.md)。

## 用法

用当时的浏览器资料打开。
选择当时使用的地址：

- <http://127.0.0.1:3000/ownership-check>
- <http://localhost:3000/ownership-check>

两个主机名要分开核对。
无痕或新资料不带原凭证。
不要清理原浏览器资料。

1. 点击“核对现有凭证”。
2. 查看匹配组号及数量。
3. 记下地址、组号和数量。
4. 换其他原浏览器再核对。

无需登录或粘贴凭据。
不要发送 Cookie 或 Key。
页面不会自动发送核验。
每次点击只发送一个 GET。
页面不保存结果。
刷新后回到待核验状态。

## 结果的含义

| 结果 | 含义 |
| --- | --- |
| 游客凭证匹配 Gxx | 当前浏览器持有该组原凭证 |
| 登录凭证匹配 Gxx | 当前有效登录的身份链匹配该组 |
| 本站尚未启用 | 原 3000 没有开启统一身份 |
| 尚未匹配 | 凭证缺失、无效或不属于本批次 |
| 凭证有歧义 | 同名凭证重复或无法解析，拒绝核验 |
| 暂不可用 | 清单或身份校验失败，不推测结果 |

只显示当前凭证匹配的组。
不列出其他组的目录或内容。
数量以密封备份为准。
不代表实时新增记录数。

匹配只证明凭证控制权。
共享浏览器还需说明使用关系。
真实个人归属仍需确认。
组的状态仍为 `unresolved`。
本入口没有绑定操作。

游客与登录凭证分别核验。
二者匹配时分别显示。
不把游客数据归给登录账号。
原存储仍优先使用有效账号。

## 实页观察

2026-11-29 13:51，北京时间。
内置浏览器在原 127.0.0.1 主站：
游客凭证匹配 **G11，18 条**。
登录核验显示“本站尚未启用”。

这只是一次凭证控制证明。
没有据此确认具体个人。
也没有写入归属映射。
11 组继续隔离。
其他浏览器须各自核对。

2026-11-29 14:03:26，北京时间。
同一内置浏览器在 localhost 主站：
游客凭证匹配 **G08，22 条**。
登录核验仍为“本站尚未启用”。
G08 与 G11 均只记凭证匹配。
真实归属仍为 0/11 组确认。
其余 9 组、795 条待凭证核验。
全部 835 条继续隔离。

## 只读边界

页面采用独立 HTML 路由。
不挂载原登录组件。
不请求通用身份或登录接口。
不触发会话自动刷新。
不使用 Cookie 或存储 API。
不加载图片、字体或统计服务。

服务端只读密封清单元数据。
不读取业务或排除项正文。
不读取 AI 凭据或原阿洛数据。
批次固定为已批准备份。
核验清单摘要及 835/11 数量。
清单缺失或变化时拒绝核验。
不转而扫描其他数据。

仅原本机 3000、file 模式可用。
3500 和认证测试域不开放。
不接受 owner、账号或组号参数。
拒绝跨站请求和写入方法。
响应禁止缓存和跨站嵌入。
不返回 Set-Cookie。

游客规则保持原有优先级。
生产模式优先 secure Cookie。
无效 secure 值不会降级绕过。
`v1.` 前缀原样参与摘要。
不创建、续期或清除 Cookie。
不签发新游客凭证。

登录核验复用现有签名算法。
不调用通用 `getSession`。
其过期分支可能清理记录。
专用查询采用 `BEGIN READ ONLY`。
核对会话有效期与唯一身份关联。
也核对 issuer 与 subject。
结束始终回滚只读事务。
不续期、更新或清理会话。
不返回 Token 或用户主键。

页面发送的接口为：

```text
GET /api/business/ownership/check
X-AlgoVerse-Ownership-Check: read-only-v1
```

固定标记不需要用户填写。
页面没有凭据输入框。
没有 owner 请求参数。

私密目录排除在构建追踪之外。
发布产物不携带备份与清单。
入口需要原本机密封清单。

## 验收

| 检查 | 结果 |
| --- | --- |
| 针对性规则及客户端测试 | 11 项通过 |
| TypeScript 类型检查 | 通过 |
| 实际 HTTP 检查 | 14 项通过 |
| 所检响应的 Set-Cookie | 0 |
| 初始自动核验请求 | 0 |
| 内置浏览器实页 | G11、18 条，显示成功 |
| 原件及备份摘要 | 835/835 保持 |
| 138 个排除项元数据 | 保持；正文未读 |
| 演练库绑定归属 | 0 |
| 现用业务库及演练库 | 只读复核，未改动 |
| 首页、原引擎、原阿洛 | 原备份基线指纹一致 |
| 3000 存储模式 | 仍为 file |
| 依赖、证书、付费或模型调用 | 均无新增 |

样例凭证只使用合成值。
未索取或导出真实 Cookie。
登录的过期与撤销分支：
通过只读查询规则测试验证。
3000 的登录功能仍关闭。
本次不代替第一阶段认证验收。

复查命令：

```powershell
node --test tests/ownership-check.test.mjs
npm run typecheck
node integration/business/ownership-entry-checks.mjs
```

HTTP 检查会更新证据文件。
它不获取真实浏览器凭据。
数据库检查全部只读。
浏览器观察单独留证。
重跑不会伪造新控制证明。

## 设计与证据

参考 [One Page Love](https://onepagelove.com/) 的单页层级。
左侧放短标题与主要动作。
右侧窄栏放核验说明。
背景为纸色渐变与细纹。
无图片、图标或新增 UI 包。
原首页与全局样式未改。

- [页面路由](src/app/ownership-check/route.ts)
- [只读 API](src/app/api/business/ownership/check/route.ts)
- [清单及游客核验](src/lib/server/ownershipCheck.ts)
- [只读会话核验](src/lib/server/ownershipSession.ts)
- [HTTP 验收结果](integration/business/evidence/ownership-entry-acceptance.json)
- [浏览器实页观察](integration/business/evidence/ownership-entry-browser-observation.json)
- [localhost 实页观察](integration/business/evidence/ownership-entry-browser-localhost-observation.json)
- [后续迁移方案](BUSINESS-OWNERSHIP-AND-CUTOVER-PLAN.md)
