# 本地启动

本机开发目录是 `D:\智算万象`，使用 `main` 工作区。打开 Windows CMD，运行：

```cmd
cd /d "D:\智算万象"
npm run dev
```

打开 [主站](http://localhost:3000/)。终端会打印源码目录和服务状态。
主站 `/` 保留 `c1e319f` 的摄影首页布局。四个主入口共享黑白导航，系统课程位于 `/knowledge/study`，教材阅读器位于 `/knowledge`。
修改 `src` 后，Next.js 会从当前工作区重新编译。
`npm start`、`npm run dev:all`、旧命令 `npm run dev:legacy` 和 `Start-Dev.cmd` 都走同一个启动器。
`npm run build` 从当前源码生成 `.next` 的生产构建。日常启动使用 `.next/dev`。

- 点「登录 / 注册」，打开站内弹窗。
- 用原阿洛账号登录，即可进入 [AI 助教](http://localhost:3000/ai-tutor)。
- 点「先逛逛」，可继续学习和做实验。
- 游客记录跟随当前浏览器。登录后进入账号自己的记录。完整 AI 聊天需要登录。

## 账号和数据库

主站与阿洛使用同一个 LibreChat 会话。
两个入口都使用 `localhost`，浏览器会共享会话 Cookie。
主站保存学习、练习和实验到阿洛原有的 MongoDB。
记录归属取自 LibreChat 用户 ID 或服务端签发的游客 Cookie。
聊天、附件、模型、记忆和设置继续走 LibreChat 原生路径。

启动使用现有 Node、Docker、原阿洛实例和知识库 PostgreSQL。
知识库使用原数据卷和本机已有的 `.env.development.local` 只读连接。启动器会拉起已停止的知识库容器。
首次启动统一版时，启动器会重新创建 API 容器以挂载记录接口。
它会复用原镜像、数据库和文件卷。数据接口走本机端口，MongoDB 留在 Docker 私有网络。

## 预检和端口

- `npm run dev:all:check` 只核对实例、镜像和数据挂载。
- Ctrl+C 停止本次启动的主站。
- `npm run dev:all:stop` 停止原阿洛组件，保留数据卷。
- 重复启动时，启动器核对现有服务是否由同一个工作区启动。若 3000 被其他服务占用，终端会提示先关闭占用进程。

旧认证实验的 3443、3444 和业务库预览的 3500 属于历史验收。日常开发、启动和访问都使用本页目录和入口。

后续主站开发沿用本目录。启动器会从当前主站同步阿洛的公共导航。LibreChat 聊天界面使用原生主题。
