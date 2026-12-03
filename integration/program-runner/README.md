# 程序执行实验室

本地准备一次 `npm run program:prepare`，然后用现有 `npm run dev` 启动。浏览器打开 `/experiments/room/programming`。默认进入自由编程，可从实验下拉打开课内示例和现有的 JupyterLite Notebook。

## 执行与调试

- CodeMirror 编辑 Python、C 和 C++。C 用 Clang 14 按 C17 编译，C++ 按 C++17 编译。Python 自由工作台用容器里的 CPython 3.11。Notebook 继续用仓库自带的 JupyterLite 与 Pyodide。
- 运行时读取预先填写的标准输入，分别显示标准输出、标准错误和编译诊断。编译检查只编译或验证语法。
- 调试运行采集当前代码的实际源码行、调用帧和变量，最多保留 180 步。GDB 13 读取当前 C/C++ 栈地址和指针，Python 使用 `sys.settrace` 采集对象编号。界面可前后查看本轮快照。每轮独立执行，适合查看短程序。
- 助教通过现有 LibreChat 任务接口读当前源代码和真实结果。提出的替换代码需经用户确认。支持只应用修改、运行和调试。输入文本不发送给模型。若编辑器、语言或调试状态改变，先前的待确认操作会失效。

## 本地隔离

- 编译、执行和调试均在一次性容器内进行。服务只接受本地开发端口的同源 JSON 请求。容器使用非 root 用户，清空 Linux capabilities，保留 Docker 默认 seccomp，无网络、无端口映射、无宿主机或 Docker socket 挂载，根文件系统只读。
- 每个容器限 256 MiB 内存、0.8 CPU、32 个进程与线程。16 MiB 临时区允许执行本轮编译产物，并限制文件大小。宿主接口最多并发两轮。容器硬截止 9 秒，子阶段设有更短超时。请求取消或超时仅清理该轮命名容器。
- 镜像使用固定摘要的 Debian Bookworm 基础镜像和 Debian 官方软件包。源代码与输入经标准输入进容器，完成后销毁。服务端不保留草稿或标准输出。

## 验收

`node scripts/check-program-workbench.mjs` 用 Chrome 实测编辑、编译、输出、调试、指针关系、错误恢复和隔离。`node scripts/check-live-experiment-loop.mjs programming` 验证确认执行与过期方案，参数 `programming-edit` 验证仅修改。模型联动测试替换传输，其余执行路径均使用实际工作台。

界面沿用实验室黑白工具栏，借鉴 One Page Love 用简短入口收起次要内容的做法。技术参考见 [CPython 跟踪接口](https://docs.python.org/3/library/sys.html#sys.settrace) 和 [Docker 资源限制](https://docs.docker.com/engine/containers/resource_constraints/)。
