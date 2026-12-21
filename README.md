[Uploading README.md…]()
# 智算万象 AlgoVerse | 本地部署指南

## 运行环境准备

以下命令以 64 位 Windows 的命令提示符（CMD）为例。首次运行需要联网下载依赖和镜像。请在包含 `package.json`、`Dockerfile` 和 `compose.yaml` 的项目根目录执行命令。

| 软件 | 何时需要 | 版本与用途 | 官方下载 |
| --- | --- | --- | --- |
| Docker Desktop | 两种方式都需要 | 使用 WSL 2 和 Linux 容器，Docker Compose 需为 v2.24.4 或以上。用于运行项目容器。 | [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) |
| Node.js 和 npm | 使用 npm 启动时 | 推荐 Node.js 24 LTS（24.14 或以上），项目也支持 Node.js 26。使用 npm 11 安装依赖。 | [Node.js](https://nodejs.org/en/download) |

## 本地部署与启动

**两种方式任选其一。** 开发和调试可选 npm，完整部署和日常体验可选 Docker Compose。

| 启动方式 | 主站 | 数据库、阿洛与编程实验服务 |
| --- | --- | --- |
| npm 本地启动 | 由电脑上的 Node.js 运行 | 启动器调用 Docker 运行配套容器 |
| Docker Compose | 与配套服务一同在容器内运行 | 由 Compose 统一启动，电脑无需单独安装 Node.js 或 npm |

### 启动前检查

打开 Docker Desktop，确认使用 Linux 容器。在资源管理器中打开项目根目录，在地址栏输入 `cmd` 并按回车。运行以下命令，确认 Docker 输出包含 `Server` 信息，且 Compose 版本符合要求。

```cmd
docker version
docker compose version
```

全新安装可以使用默认配置。若默认端口被占用，在项目根目录创建本机配置。已有 `.env` 时直接编辑该文件。

```cmd
copy .env.example .env
```

| 变量 | 默认值 | 用途 |
| --- | --- | --- |
| `SITE_PORT` | `3000` | 主站 |
| `ARLO_PORT` | `3088` | 阿洛网页入口 |
| `ARLO_API_PORT` | `3087` | 阿洛的本机 API 端口 |
| `RESOURCE_PORT` | `35433` | 教材 PostgreSQL 的本机端口 |
| `COMPOSE_PROJECT_NAME` | `algoverse` | 容器和数据卷所属的项目 |

修改 `.env` 后再启动。并行运行多套实例时，为每套配置不同的项目名和端口，并使用不同的浏览器配置文件，避免共享同一组登录 Cookie。

### 方式一 · npm 本地启动

在项目根目录的 CMD 中，依次检查 Node.js 和 npm 版本、安装锁定的依赖，再启动项目。每条命令成功后再执行下一条。

```cmd
node -v
npm -v
npm ci
npm run dev
```

首次启动会准备容器、初始化数据库并导入教材。终端显示「智算万象 · 运行中」和主站地址后即可访问。运行期间请保持启动窗口打开。

### 方式二 · Docker Compose 容器化启动

在项目根目录的 CMD 中构建并启动整站，随后查看容器状态。

```cmd
docker compose -f compose.yaml up -d --build --wait
docker compose -f compose.yaml ps -a
```

主站 `site` 显示 `healthy`，一次性初始化任务 `keys` 和 `catalog` 显示 `Exited (0)`，即可访问。容器会在关闭 CMD 后继续运行。

## 网站访问与运行验证

- 主站默认地址为 [http://localhost:3000](http://localhost:3000/)。
- 阿洛可从主站的「AI 助教」进入，也可打开 [http://localhost:3088](http://localhost:3088/)。
- 打开 [主站健康检查](http://localhost:3000/health)。返回 `"status":"ok"` 表示主站有响应。

改过端口时，请使用 `.env` 中对应的新端口。主站和阿洛均使用 `localhost` 访问，以便共享登录状态。

**停止服务。** 使用 npm 方式时，先在启动窗口按 Ctrl+C 停止主站。两种方式均可在项目根目录执行以下命令停止容器。数据卷会保留。

```cmd
docker compose -f compose.yaml stop
```

## 数据库与 AI 模型配置

- **数据库自动初始化。** 首次启动时会生成数据库和会话所需的本地凭据，并将教材导入 PostgreSQL。MongoDB 保存阿洛的账号、对话和个人设置。
- **游客体验。** 打开主站即可浏览课程、阅读教材和运行预设实验，无需登录或配置模型。
- **AI 模型手动配置。** 从主站进入「AI 助教」，注册或登录本机账号。在阿洛中选择服务商和模型，按提示填入对应的 API Key 并保存。发送一条简短消息可确认连接，模型调用按服务商规则计费。

| 服务商 | 预设模型 |
| --- | --- |
| DeepSeek | `deepseek-flash`、`deepseek-v4-pro` |
| 阿里云百炼（华北 2／北京，DashScope-Beijing） | `qwen3.8-flash`、`qwen3.7-plus` |

API Key 在阿洛界面填写，请勿写入源码或 `.env.example`。

## 常见问题

| 现象 | 处理方法 |
| --- | --- |
| Docker 命令找不到，或未显示 `Server` 信息 | 打开 Docker Desktop，确认引擎已运行并使用 Linux 容器。刚安装时请重开 CMD。 |
| npm 找不到清单，或下载依赖失败 | 确认当前目录包含 `package.json` 和 `package-lock.json`。下载失败时，检查网络能否访问 `registry.npmjs.org` 和 `registry.npmmirror.com`。 |
| 启动时报端口被占用 | 先停止占用端口的项目实例，或按「启动前检查」修改 `.env` 中的端口，再重新启动。 |
| 镜像构建失败或容器未就绪 | 检查 Docker 磁盘空间和镜像仓库访问情况。用容器状态和日志定位失败服务。npm 方式的主站日志在启动窗口中查看。 |
| 教材未显示或阿洛无法打开 | 检查 `catalog` 是否成功退出，以及 `api`、`arlo-gateway`、`mongodb` 的状态。浏览器统一使用 `localhost`。 |
| AI 提示密钥无效、余额不足或限流 | 检查服务商、地域、API Key、模型权限和额度。若请求过于频繁，可稍后重试。 |

在项目根目录的 CMD 中执行下列命令，可查看容器状态、教材导入与阿洛服务日志。Docker Compose 方式的主站日志可通过最后一条命令查看。

```cmd
docker compose -f compose.yaml ps -a
docker compose -f compose.yaml logs --tail 60 catalog resources api arlo-gateway mongodb
docker compose -f compose.yaml logs --tail 60 site
```
