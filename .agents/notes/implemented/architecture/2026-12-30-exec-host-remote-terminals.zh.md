# Agent Note: 执行主机上的远程终端

Status: implemented

[English](2026-12-30-exec-host-remote-terminals.md) | 中文

## 问题

执行主机上的交互工作需要一个能跨工具调用存活的 PTY。一次性的远程 `bash` 每次都启动新进程。六个 `terminal_*` 工具原先只能在本地运行，因此工具调用在远程主机上的 Session 会收到 `HOST_UNSUPPORTED`。侧栏终端控制器会在工作区的空占位目录中启动本地 shell，人无法观看或接管远程登录。

## 决定

提供方可以在其执行主机传输实现上提供 `spawnTerminal`。注册表暴露 `ctx.execHosts.spawnTerminal`，它打开登录 shell 的 PTY，并且不启动守护进程。SSH 提供方在与打开守护进程相同的主机密钥信任之后，用 `ssh -tt` 连接；守护进程的标准输入输出仍使用 `-T`。本地提供方启动 `$SHELL -l`。

产品包[终端控制器](../../../../packages/api/terminal-controller/README.zh.md)接受一个 `registerLaunch` 钩子，并且不导入实验包。实验包[终端面板](../../../../packages/experimental/terminal-panel/README.zh.md)注册该钩子：`workingDirectory.host(session)` 已设置的 Session 在该主机上打开 PTY；本地 Session 返回 undefined，并保留本地启动。缺少执行主机注册表时明确失败。六个 [`terminal_*` 工具](../../../../packages/experimental/tool-terminal/README.zh.md)声明 `host: 'bound'`，并用该主机的路径写法解析远程 `cwd`。

PTY 只存在于当前进程：插件重载后仍在，Host 进程结束时结束。面向模型的输入输出仍是 `tool/call` 和 `tool/result`。观看、接管和交还复用现有的侧栏标签页。远程终端跳过本机沙箱，因为约束本地 SSH 客户端并不能约束远程 shell。持久 `bash` 仍只在本地运行。

## 考虑过的替代方案

**让 `bash` 保持远程登录。** 有界工作已经使用一次性 `bash`。把持久登录混进该工具，会把 PTY 藏在命令结果后面，人也没有可接管的标签页。

**让终端控制器导入 exec-host。** 控制器是产品包。通用启动钩子让实验面板拥有远程启动，而不引入该依赖。

**把 `packages/ssh` 当作产品路径。** 这一族会替换整个执行世界。产品路径仍是实验性的 exec-host 插件；只有远程 PTY 机制在 SSH 提供方内部复用。

## 后果

远程的 `terminal_open` 会成为人可以观看并键入的侧栏标签页。Host 重启不会声称该 PTY 仍然存在。`dsh-tool-bash-persistent` 在执行主机上仍是 `HOST_UNSUPPORTED`。
