/** Remote Session terminals open through the execution-host registry instead of a local shell. */
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import { MemorySessionDataService, registerTestAgent } from '@deepseek-ai/dsh-agent-loop-testkit'
import { TerminalController } from '@deepseek-ai/dsh-api-terminal-controller'
import type { SubprocessTerminalHandle } from '@deepseek-ai/dsh-subprocess'
import SandboxPolicyService from '@deepseek-ai/dsh-sandbox-policy'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import TerminalSessionService from '@deepseek-ai/dsh-terminal'
import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import * as TerminalPanel from '../src/index.ts'
import { agentFor } from './agent.ts'

function fakeHandle() {
  const output = new PassThrough()
  const done = Promise.withResolvers<{ exitCode: number; signal: null }>()
  const terminate = vi.fn(async () => { output.end(); done.resolve({ exitCode: 0, signal: null }) })
  const handle: SubprocessTerminalHandle = {
    pid: 7, output, done: done.promise, write: vi.fn(async () => {}), resize: vi.fn(async () => {}),
    inspectActivity: vi.fn(async () => ({ state: 'unknown' as const, revision: 0 })),
    inspectForeground: async () => undefined, signalForeground: async () => 7,
    terminate,
  }
  return { handle, terminate }
}

describe('remote Session terminals', () => {
  it('opens a login shell on the Session execution host and leaves a local Session on the controller spawn', async () => {
    const ctx = new Context()
    await ctx.plugin(MemorySessionDataService)
    await ctx.plugin(SessionProjectionRegistry)
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(AgentRegistry)
    await ctx.plugin(TerminalSessionService)
    await ctx.plugin(SandboxPolicyService, { mode: 'danger-full-access', workspaceRoot: '/workspace' })
    const { handle, terminate } = fakeHandle()
    const spawnTerminal = vi.fn(async () => handle)
    ctx.provide('execHosts', {
      handle: (value: string) => value,
      spawnTerminal,
    } as never)
    ctx.provide('workingDirectory', {
      host: (session: { id: string }) => session.id === 'remote' ? { id: 'build', cwd: '/srv/app' } : undefined,
      get: () => '/workspace',
      ensure: async () => '/workspace',
    } as never)
    const controller = new TerminalController(ctx, {
      shellCandidates: [], maxTerminals: 8, maxAgentTerminals: 4, maxCols: 500, maxRows: 200, scrollback: 1000,
      maxBufferedBytes: 2_097_152, maxInputBytes: 65_536, disposeGraceMs: 1000, unattendedTimeoutMs: 0,
      activityPollIntervalMs: 30_000, cleanupRetryMs: 60_000,
    })
    await ctx.plugin(TerminalPanel, TerminalPanel.Config({}))
    const remote = await agentFor(ctx, 'remote')
    await registerTestAgent(ctx, remote)
    const created = await controller.create(remote, { id: 'remote-tab' as never, cols: 80, rows: 24 }, new AbortController().signal)
    expect(created).toMatchObject({ cwd: '/srv/app', shell: { name: 'build' } })
    expect(spawnTerminal).toHaveBeenCalledWith('build', expect.objectContaining({ cwd: '/srv/app', cols: 80, rows: 24 }))
    await controller.close(remote, 'remote-tab' as never)
    expect(terminate).toHaveBeenCalled()
    await ctx.fiber.dispose()
  })

  it('fails loud when a remote Session has no execution-host registry', async () => {
    const ctx = new Context()
    await ctx.plugin(MemorySessionDataService)
    await ctx.plugin(SessionProjectionRegistry)
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(AgentRegistry)
    await ctx.plugin(TerminalSessionService)
    await ctx.plugin(SandboxPolicyService, { mode: 'danger-full-access', workspaceRoot: '/workspace' })
    ctx.provide('workingDirectory', {
      host: () => ({ id: 'build', cwd: '/srv/app' }),
      get: () => '/workspace',
      ensure: async () => '/workspace',
    } as never)
    const controller = new TerminalController(ctx, {
      shellCandidates: [], maxTerminals: 8, maxAgentTerminals: 4, maxCols: 500, maxRows: 200, scrollback: 1000,
      maxBufferedBytes: 2_097_152, maxInputBytes: 65_536, disposeGraceMs: 1000, unattendedTimeoutMs: 0,
      activityPollIntervalMs: 30_000, cleanupRetryMs: 60_000,
    })
    await ctx.plugin(TerminalPanel, TerminalPanel.Config({}))
    const remote = await agentFor(ctx, 'remote')
    await registerTestAgent(ctx, remote)
    await expect(controller.create(remote, { id: 'remote-tab' as never, cols: 80, rows: 24 }, new AbortController().signal))
      .rejects.toThrow('Session terminals run on execution host "build", which this composition cannot open')
    await ctx.fiber.dispose()
  })
})
