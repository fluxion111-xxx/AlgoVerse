# 本地启动

在项目根目录运行 `npm run dev`。
`npm run dev:all` 和 `Start-Dev.cmd` 也可启动。
终端会列出主站、AI 助教的网址和各服务状态。重复运行时会检查并显示已复用的服务。
打开 [主站](http://localhost:3000/)。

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

启动只需现有 Node、Docker 和原阿洛实例。
首次启动统一版时，启动器会重新创建 API 容器以挂载记录接口。
它会复用原镜像、数据库和文件卷。数据接口走本机端口，MongoDB 留在 Docker 私有网络。

## 预检和旧版

- `npm run dev:all:check` 只核对实例、镜像和挂载。
- Ctrl+C 停止本次启动的主站。
- `npm run dev:all:stop` 停止原阿洛组件，保留数据卷。
- 停止新版主站后，`npm run dev:legacy` 可从 `http://127.0.0.1:3000` 打开旧版主站。
- 旧主站记录留在原位置。这次没有导入或绑定旧记录。

旧的身份验证和业务数据库实验入口仍在仓库。
日常启动只需要本页的命令。

弹窗留白和按钮层级参考了 [One Page Love](https://onepagelove.com/)，沿用原站纸色主题。
