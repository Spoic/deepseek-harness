/**
 * Visible persistent terminals: a terminal registry backend whose sessions are Agent terminals in the
 * Session's sidebar, read-only tools for terminals the user controls, and guidance for both.
 * @module @deepseek-ai/dsh-terminal-panel
 */

import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { TerminalRemoteLaunchRequest } from '@deepseek-ai/dsh-api-terminal-controller'
import type {} from '@deepseek-ai/dsh-api-terminal-controller'
import type {} from '@deepseek-ai/dsh-exec-host'
import type {} from '@deepseek-ai/dsh-sandbox-policy'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-terminal'
import type {} from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-working-directory'
import { PanelTerminalBackend } from './backend.ts'
import { type Config, validateConfig } from './config.ts'
import { registerUserTerminalTools } from './tools.ts'

export { Config } from './config.ts'

/** Cordis plugin name. */
export const name = 'terminal-panel'
/** Terminal registry, sidebar terminals, sandbox policy, tool registry and prompt sections. */
export const inject = ['terminals', 'terminalController', 'sandboxPolicy', 'tools', 'systemPrompt']

/** System-prompt guidance on visible terminals. */
export const GUIDANCE = 'Terminals you open with terminal_open appear in the user\'s side panel. The user can watch them and type into them; once the user types into one, you can only read it until the user hands it back; terminal_list shows control=user for such a terminal and control=agent once it is yours again. After a hand-back, read the terminal before you send, because the user may have left a program running or text on the input line. terminal_close on a terminal the user controls only removes it from your terminal list: its shell and processes keep running for the user, and it can no longer be handed back. Use visible terminals for long-running processes the user should see, such as dev servers and watchers; keep using bash for short commands whose output you need now. Commands in a local terminal run in the session sandbox and cannot request more access; when one is denied permission, run it with bash instead. A terminal on an execution host runs as that host\'s login shell and does not use this machine\'s sandbox. Never type passwords or one-time codes; ask the user to enter them in the terminal.'

/**
 * Register the sidebar terminal backend, its guidance and, when enabled, the user-terminal tools.
 * @param ctx - plugin context.
 * @param config - Schemastery-resolved configuration.
 */
export function apply(ctx: Context, config: Config): void {
  validateConfig(config)
  ctx.terminals.registerBackend(new PanelTerminalBackend({
    open: (agent, request, signal) => ctx.terminalController.openForAgent(agent, request, signal),
    policy: session => ctx.sandboxPolicy.resolve({ session }),
  }, config))
  ctx.effect(() => ctx.terminalController.registerLaunch((agent, request, signal) => openRemote(ctx, agent, request, signal, config.disposeGraceMs)), 'terminal-panel.remote-launch')
  ctx.systemPrompt.section({ name: 'tool:pty-panel', order: ctx.systemPrompt.getSectionOrder('TOOL_PTY_PANEL'), text: GUIDANCE })
  if (config.readUserTerminals) registerUserTerminalTools(ctx, ctx.terminalController, config.maxReadBytes)
}

/**
 * Open a login shell on the Session's selected execution host. Local Sessions keep the controller's spawn.
 * @param ctx - plugin context that may hold the execution-host registry.
 * @param agent - Session owner.
 * @param request - allocation the controller is about to spawn.
 * @param signal - allocation cancellation.
 * @returns the remote handle and tab metadata, or undefined for a local Session.
 */
async function openRemote(
  ctx: Context, agent: Agent, request: TerminalRemoteLaunchRequest, signal: AbortSignal, graceMs: number,
) {
  const workingDirectory = agent.ctx.get('workingDirectory') ?? ctx.get('workingDirectory')
  const selected = workingDirectory?.host(agent.session)
  if (selected === undefined) return undefined
  const execHosts = ctx.get('execHosts')
  if (execHosts === undefined) {
    throw new Error(`Session terminals run on execution host "${selected.id}", which this composition cannot open`)
  }
  const cwd = request.cwd ?? selected.cwd
  const handle = await execHosts.spawnTerminal(execHosts.handle(selected.id), {
    cwd, cols: request.cols, rows: request.rows, terminalType: 'xterm-256color',
    env: { DSH_SESSION_ID: agent.id, ...request.env },
    graceMs, signal,
  })
  return {
    handle,
    info: {
      id: request.id,
      shell: { path: selected.id, name: selected.id, args: [] },
      title: request.title, cwd, cols: request.cols, rows: request.rows,
      state: 'running' as const, exitCode: null, origin: request.origin, control: request.origin,
      ...request.sandboxMode === undefined ? {} : { sandboxMode: request.sandboxMode },
    },
  }
}
