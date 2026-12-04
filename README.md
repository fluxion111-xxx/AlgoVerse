# 智算万象 AlgoVerse

智算万象把计算机课程、11 个交互实验模块和 LibreChat 助教连到同一个学习账号。正式首页位于 `/`，采用验收过的 MNT Reform Next 拆解序列。预览地址与首页共用实现。

## 在 Windows CMD 启动

安装 Node.js 24 LTS（建议 24.14 或更高的 24.x）、npm 11 及 Linux 容器引擎。Docker Desktop 是默认方案，也可配置 Podman。打开项目目录的 CMD 后执行以下命令。

```cmd
npm ci
npm run dev
```

打开 [智算万象首页](http://localhost:3000/)。首次运行需要联网下载安装依赖和镜像。常规学习、阅读与实验可以在未配置模型密钥的情况下使用。

| 使用方式 | 命令 |
| --- | --- |
| 开发，自动检查所需服务 | `npm run dev` |
| Windows 使用 Podman 开发 | 启动 Podman machine 后执行 `npm run dev:podman` |
| 本地正式运行 | `npm start`，源码更新时自动构建 |
| 检查 npm 服务 | `npm run dev:all:check` |
| 停止 npm 主站，保留依赖与数据 | `npm run site:stop` |
| 新电脑全部使用 Docker | `docker compose up -d --build` |
| 在原有 POC 数据的电脑使用 Docker | 先运行 `npm run setup`，停止占用 3000 的主站，再运行 `docker compose up -d --build` |
| 导出可交付源码 | `node scripts/release/package.mjs` |

服务架构、密钥配置、数据卷、备份与复现步骤见[中文部署指南](docs/本地部署.md)。本轮结果见[个人中心与部署验收](docs/deployment/个人中心与部署验收.md)。原安全审计见[最终安全审计](docs/最终安全审计.md)。素材及组件来源见[第三方声明](docs/deployment/第三方声明.md)。
