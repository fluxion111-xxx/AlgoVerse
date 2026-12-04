# 智算万象 AlgoVerse

智算万象把计算机课程、11 个交互实验模块和 LibreChat 助教连到同一个学习账号。正式首页位于 `/`，采用验收过的 MNT Reform Next 拆解序列。预览地址与首页共用实现。

## 在 Windows CMD 启动

安装 Node.js 24 LTS（建议 24.14 或更高的 24.x）、npm 11 和支持 Linux 容器的 Docker Desktop。在项目目录执行：

```cmd
npm ci
npm run dev
```

打开 [智算万象首页](http://localhost:3000/)。首次运行需要联网下载安装依赖和镜像。常规学习、阅读与实验可以在未配置模型密钥的情况下使用。

| 使用方式 | 命令 |
| --- | --- |
| 开发，自动检查所需服务 | `npm run dev` |
| 正式构建，再启动 | `npm run build`，然后 `npm start` |
| 新电脑全部使用 Docker | `docker compose up -d --build` |
| 在原有 POC 数据的电脑使用 Docker | 先运行 `npm run setup`，停止占用 3000 的主站，再运行 `docker compose up -d --build` |
| 导出可交付源码 | `node scripts/release/package.mjs` |

服务架构、教程、密钥配置、数据卷、备份和故障排查见 [中文部署指南](docs/本地部署.md)。实际运行结果、修改文件和来源分别见 [交付验收记录](docs/deployment/验收.md)、[修改清单](docs/deployment/修改清单.md) 和 [第三方声明](docs/deployment/第三方声明.md)。
