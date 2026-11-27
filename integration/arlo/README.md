# 阿洛原生接入：本地阶段

本目录只适配入口、教学预设、配色与代理。
聊天界面、认证、SSE、历史、记忆、附件、公式均使用 LibreChat。
不是 iframe，也没有新的自研聊天后端。

## 启动

前提：现有 `.poc/librechat/runtime/compose.yaml`、被忽略的安全环境文件及 Docker Desktop 可用。
沿用原项目名、数据库和卷，不创建新账号，不提取已有 Key。

在项目根目录执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File integration/arlo/Start-Arlo.ps1
```

修改绑定的 `librechat.yaml` 后，显式重载：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File integration/arlo/Start-Arlo.ps1 -ReloadConfig
```

重载会短暂中断正在生成的会话。卷和历史不会删除。

- 主站入口：`http://127.0.0.1:3000/ai-tutor/native`。
- 阿洛原生入口：`http://localhost:3088`。
- 原 POC 直连端口：`http://localhost:3087`。测试期间保留；不是生产旁路设计。
- 两个端口指向同一原生应用和数据库，不是两套账号。
- 原生注册/登录可继续使用 POC 账号。
- 自定义 Key 在原生界面的 Provider API keys 中配置。
- DeepSeek 与百炼北京的 Key 分开保存，端点名保持不变。
- 课程入口先下载上下文，再在原生附件菜单上传。
- 实验结果下载仍需要主站原有游客身份的读取权限。
- 不会自动共享整段旧聊天、答题记录或主站凭据。

## 开关与回滚

| 环境 | 默认行为 |
| --- | --- |
| Next 开发服务 | 新阿洛，地址默认为 localhost:3088 |
| Next 生产服务 | 继续旧版；必须由部署者显式切换 |
| `ALGOVERSE_ARLO_BACKEND=legacy` | 整体回退旧版，包括课程页助教 |
| `ALGOVERSE_ARLO_BACKEND=librechat` | 使用原生入口；故障时显示连接页，不偷偷调用旧模型 |
| `LIBRECHAT_PUBLIC_URL` | 原生站点根地址；生产必须 HTTPS，不接受凭证、查询、片段或子路径 |

生产切换示例仅表示待配置项；本阶段没有部署：

```text
ALGOVERSE_ARLO_BACKEND=librechat
LIBRECHAT_PUBLIC_URL=https://arlo.<正式域名>
```

用户即时回退：访问主站 `/ai-tutor/legacy`。
它设置仅限 `/ai-tutor` 的偏好 Cookie，不是登录凭证。
旧版的历史、新会话及站内链接继续工作。
再次进入 `/ai-tutor/native` 会清除该偏好。

运维全站回退：设置 `ALGOVERSE_ARLO_BACKEND=legacy` 并重新启动 Next 服务。
原生新历史留在 MongoDB，不会写回或覆盖旧历史。

若还需要撤销原生应用的阿洛品牌配置：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File integration/arlo/Start-Arlo.ps1 -Rollback
```

此命令停止 3088 代理，恢复原 POC 配置和 3087 端口。
它不会替代 Next 的全站开关，也不会删除卷。
不要执行卷删除命令。

## 免费检查

```powershell
node integration/arlo/free-checks.mjs
node --test tests/arlo-integration.test.mjs
npm run typecheck
npm run build
```

`free-checks.mjs` 只用 POC 的两个合成测试账号。
它不读取真实 Key，也不调用聊天、标题或模型接口。
它创建并删除自己命名的合成记忆，验证用户隔离。
证据只保存状态、公开配置和本次合成会话元数据。

## 原生功能范围

- 已启用原生历史、流式传输、模型选择、文本附件和数学公式渲染。
- 记忆存储与用户个性化使用原生实现；工具默认未勾选。
- 自动记忆提取 Agent 未配置，自动标题关闭。
- 用户主动打开记忆等工具可能触发额外模型调用。
- 当前教学预设窗口为 32768 Token，输出参数为 `max_tokens: 1024`；可在后续验收后调整。
- Nginx 请求体上限为 20 MiB。原生默认文件配置可能显示更高上限，超过代理限制会返回 413；生产前应统一限额并验证提示。
- 未安装 RAG、向量库、OCR、病毒扫描、Redis、统一身份服务。
- 图片理解要另测具体视觉模型；文件上传成功不等于视觉识别通过。

这套 Compose 仅绑定本机地址，继承原 POC 的无外露 MongoDB。
它不是 Railway 的生产部署模板。
发布前需要 HTTPS、生产身份与注册策略、数据库认证、备份、文件限额及安全验收。
没有新增 npm 包或付费云资源。

## 设计与上游边界

参考 [One Page Love](https://onepagelove.com/) 的字体留白与主操作层级。
新增入口使用纸色纹理、森林绿和不等宽布局，不添加新图标素材。
原生应用通过官方主题配置与独立 CSS 调整颜色、纹理和控件圆角。
没有改动上游源码，也没有重写其渲染器。
更完整的品牌 UI 和统一登录留到后续阶段。

查看根目录 `AI-INTEGRATION-RESULTS.md`，区分实测、源码支持和未验证项。
