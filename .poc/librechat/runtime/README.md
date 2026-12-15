# LibreChat P1 本地实例

仅为独立技术验证。不接入 AlgoVerse 业务。

## 边界

- 官方应用镜像：`registry.librechat.ai/librechat-ai/librechat:v0.8.9`。
- 镜像已拉取；Compose 已固定标签和摘要。
- 项目名：`algoverse-librechat-poc`。
- 唯一宿主端口：`127.0.0.1:3087`。
- MongoDB 不发布宿主端口。
- 独立数据库：`LibreChatPOC`。
- 所有卷、网络由 Compose 项目隔离。
- 不挂载原项目数据或环境文件。
- 本地测试栈不自动重启。
- 不含自研聊天后端。

## 首轮服务

先运行官方应用和 MongoDB。

历史存储无需 RAG。小文件原生文本解析也无需 RAG。

Meilisearch、RAG、向量库及 Redis 不在首轮栈中。相关功能将分别标注待测。

用户 Key 在原生界面填写，不写入 YAML。

模型清单只表示配置候选。不表示账户权限或模型能力已经实测。

自动标题与自动记忆提取关闭。手动记忆和模型记忆工具待测。

`.env` 存本地随机安全参数。该文件受本目录 `.gitignore` 排除。不要输出其内容。

## 命令

在本目录使用已安装 Docker CLI：

```powershell
docker compose config --quiet
docker compose pull
docker compose up -d
docker compose ps
docker compose stop
```

启动前确认 Docker 引擎正常。主站的安装与部署见[本地部署指南](../../../docs/本地部署.md)。

## 2026-11-27 免费基础测试结果

- 实例与 health 通过。入口 `http://localhost:3087`。
- 原生账号、历史导入及重启恢复通过。
- 双用户所测历史、消息、文件、记忆和 Key 隔离通过。
- 合成 Key 为 v3 密文，重启恢复通过，随后删除。
- 代码、文字 PDF、上游 DOCX 原生提取通过。
- PNG 上传返回宽高。未做视觉识别。
- 原生记忆新增、限额、恢复、开关、删除通过。
- 浏览器注册、登录、模型选择及 DOCX 附件显示通过。
- 用户选择暂不调用模型；千问采用百炼北京候选配置。
- 真实 API Key、供应商请求、模型费用均为零。

`smoke.mjs` 是本地测试客户端，只调用原生 HTTP API。无需安装依赖。合成账号密码放在忽略的 `private/`，不写入报告。

证据位于 `evidence/`。`smoke-verify.json` 保留首次附件下载地址错误的 404；正确地址的复测见 `smoke-files_verify.json`。不要把测试客户端错误当作产品故障。

报告中的通过范围优先于单看 HTTP 状态。附件接口可能以 HTTP 200 返回 SSE error。

不要运行卷删除命令。不要将测试登录、Key 或生成内容提交到 Git。
