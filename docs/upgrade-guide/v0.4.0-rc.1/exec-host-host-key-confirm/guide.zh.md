---
kind: upgrade-guide
description: "主机连接对话框中的未知 SSH 主机密钥改为请人确认，而不再立即以 EXEC_HOST_SSH_HOST_KEY_UNTRUSTED 失败。"
---

# 未知的 SSH 主机密钥在主机连接对话框中确认

[English](guide.md) | 中文

## 变更

从主机 bundle 连接一个密钥既不在 `known_hosts` 中、也不在 `ssh.hostKeys` 中的别名时，原先会以 `EXEC_HOST_SSH_HOST_KEY_UNTRUSTED` 失败。连接对话框现在显示主机名、端口和指纹。接受会把密钥写入 `$DSH_HOME/state/exec-host-ssh/known_hosts` 并继续。拒绝则保持该密钥不受信任。固定在 `hostKeys` 中的指纹仍会跳过这次确认。变化的密钥仍会失败。

## 迁移

1. 开启主机 bundle，并打开**添加其他机器上的文件夹**。
2. 对话框请人信任主机密钥时，对照目标机器核对指纹，然后接受或拒绝。
3. 确认之后再次连接同一已记录密钥时不再询问。从会话面板允许一台从未连接过的别名时，在该连接对话框或固定指纹信任该密钥之前，仍会失败关闭。
