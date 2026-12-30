# Agent Note: Remote terminals on an execution host

Status: implemented

English | [中文](2026-12-30-exec-host-remote-terminals.zh.md)

## Problem

Interactive work on an execution host needs a PTY that survives tool calls. One-shot remote `bash` starts a new process every time. The six `terminal_*` tools were local-only, so a Session whose calls ran on a remote host received `HOST_UNSUPPORTED`. The sidebar terminal controller spawned a local shell in the workspace's empty stand-in directory, so a person could not watch or take over a remote login.

## Decision

A provider may implement `spawnTerminal` on its execution-host transport. The registry exposes `ctx.execHosts.spawnTerminal`, which opens a login-shell PTY and does not start the daemon. The SSH provider connects with `ssh -tt` after the same host-key trust as a daemon open; daemon stdio stays on `-T`. The local provider starts `$SHELL -l`.

The release [terminal controller](../../../../packages/api/terminal-controller/README.md) accepts one `registerLaunch` hook and does not import an experimental package. The experimental [terminal panel](../../../../packages/experimental/terminal-panel/README.md) registers that hook: a Session whose `workingDirectory.host(session)` is set opens the PTY on that host; a local Session returns undefined and keeps the local spawn. A missing execution-host registry fails loud. The six [`terminal_*` tools](../../../../packages/experimental/tool-terminal/README.md) declare `host: 'bound'` and resolve a remote `cwd` with the host's path syntax.

The PTY stays process-local: it survives a plugin reload and ends when the Host process ends. Model-visible I/O stays `tool/call` and `tool/result`. Watch, take-over and hand-back reuse the existing sidebar tabs. A remote terminal skips this machine's sandbox, because confining the local SSH client would not confine the remote shell. Persistent `bash` stays local-only.

## Alternatives considered

**Teach `bash` to keep a remote login.** Bounded work already uses one-shot `bash`. Mixing a persistent login into that tool would hide a PTY behind a command result and would not give the person a tab to take over.

**Import exec-host from the terminal controller.** The controller is a release package. A generic launch hook lets the experimental panel own the remote spawn without that dependency.

**Reuse `packages/ssh` as the product path.** That family swaps a whole execution world. The product path stays the experimental exec-host plugins; only the remote PTY mechanics are reused inside the SSH provider.

## Consequences

A remote `terminal_open` is a sidebar tab the person can watch and type into. Host restart does not claim the PTY survived. `dsh-tool-bash-persistent` remains `HOST_UNSUPPORTED` on an execution host.
