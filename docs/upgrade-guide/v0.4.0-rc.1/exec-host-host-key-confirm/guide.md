---
kind: upgrade-guide
description: "An unknown SSH host key in the Host connect dialog is a confirm instead of an immediate EXEC_HOST_SSH_HOST_KEY_UNTRUSTED failure."
---

# Unknown SSH host keys are confirmed in the Host connect dialog

English | [中文](guide.zh.md)

## Change

Connecting from the Host bundle to an alias whose key was in neither `known_hosts` nor `ssh.hostKeys` failed with `EXEC_HOST_SSH_HOST_KEY_UNTRUSTED`. The connect dialog now shows the host name, port and fingerprints. Accept records the keys in `$DSH_HOME/state/exec-host-ssh/known_hosts` and continues. Reject leaves the key untrusted. A pinned `hostKeys` fingerprint still skips the prompt. A changed key still fails.

## Migration

1. Enable the Host bundle and open **Add a folder on another machine**.
2. When the dialog asks to trust the host key, compare the fingerprints with the destination, then Accept or Reject.
3. Confirm that a later connect to the same recorded key does not ask again. Allowing a never-connected alias from the Session panel still fails closed until that connect dialog or a pin has trusted the key.
