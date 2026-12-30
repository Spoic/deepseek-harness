---
kind: upgrade-guide
description: "terminal_* tools now run on a selected execution host instead of failing with HOST_UNSUPPORTED."
---

# `terminal_*` tools run on a selected execution host

English | [中文](guide.zh.md)

## Change

The six `terminal_*` tools declared no execution-host support. A Session whose calls ran on a non-local host received `HOST_UNSUPPORTED`. They now declare `host: 'bound'`. With the experimental terminal panel and an execution-host provider that can open a PTY, `terminal_open` starts a login shell on the selected host and the sidebar tab can watch and take it over. Persistent `bash` remains local-only.

## Migration

1. If a composition relied on `HOST_UNSUPPORTED` to keep terminals local, keep the Session on this machine or omit the terminal tools.
2. To open remote terminals, enable the Host bundle, mount `@deepseek-ai/dsh-terminal-panel`, and use a provider that implements `spawnTerminal`, such as `@deepseek-ai/dsh-exec-host-ssh`.
3. Confirm that `terminal_open` on an allowed remote host returns a session id and that the sidebar shows the tab.
