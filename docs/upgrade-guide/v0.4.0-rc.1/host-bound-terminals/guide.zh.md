---
kind: upgrade-guide
description: "terminal_* 工具现在在已选执行主机上运行，而不再以 HOST_UNSUPPORTED 失败。"
---

# `terminal_*` 工具在已选执行主机上运行

[English](guide.md) | 中文

## 变更

六个 `terminal_*` 工具原先不支持执行主机。工具调用在非本地主机上运行的 Session 会收到 `HOST_UNSUPPORTED`。它们现在声明 `host: 'bound'`。在实验性终端面板和能够打开 PTY 的执行主机提供方都已挂载时，`terminal_open` 会在所选主机上启动登录 shell，侧栏标签页可以观看并接管它。持久 `bash` 仍只在本地运行。

## 迁移

1. 如果某个组合依赖 `HOST_UNSUPPORTED` 让终端留在本地，请让 Session 留在本机，或去掉这些终端工具。
2. 要打开远程终端，请开启主机 bundle，挂载 `@deepseek-ai/dsh-terminal-panel`，并使用实现了 `spawnTerminal` 的提供方，例如 `@deepseek-ai/dsh-exec-host-ssh`。
3. 确认在已允许的远程主机上调用 `terminal_open` 会返回会话 id，并且侧栏显示该标签页。
