/** Tool-owned path and host resolution supplied by the existing toolview registration. */
import type { Context } from '@deepseek-ai/cordis'
import type { ContextMenuTarget } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { listedWorkingDirectory, resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path'
import type { WorkingDirectoryHost } from '@deepseek-ai/dsh-working-directory/types'

/** File paths are resolved when a gesture begins, not when the Slot is mounted. */
export interface ToolFileInjected {
  /** Resolve an argument from the live Session directory. @param path - Recorded path. @returns Host path. */
  resolveFilePath: (path: string) => string
  /** Read the active non-local execution host id at gesture time. */
  resolveFileHost?: () => string | undefined
}

function activeExecutionHost(ctx: Context, sessionId: SessionId): WorkingDirectoryHost | undefined {
  return (ctx.sessions.binding(sessionId)?.session.projections.faceOf('workingDirectoryHost').getSnapshot() as WorkingDirectoryHost | null | undefined) ?? undefined
}

/**
 * Bind a toolview's path and host reader to its originating Session.
 * @param ctx - Tool plugin context.
 * @returns Existing Slot registration's inject callback.
 */
export function toolFileInject(ctx: Context): (sessionId: SessionId) => ToolFileInjected {
  return sessionId => ({
    resolveFilePath: (path) => {
      const host = activeExecutionHost(ctx, sessionId)
      const cwd = host?.cwd ?? listedWorkingDirectory(ctx.sessions.list.getSnapshot(), sessionId)
      return resolveWorkspacePath(cwd, path)
    },
    resolveFileHost: () => activeExecutionHost(ctx, sessionId)?.id,
  })
}

/**
 * Build the file target when a tool row's menu opens.
 * @param sessionId - Session that owns the tool call.
 * @param path - Recorded tool path.
 * @param resolveFilePath - Resolve against the active directory.
 * @param resolveFileHost - Read the active execution host, absent for local files.
 * @param line - Line the row shows, when it names one.
 * @param recorded - Host the settled result recorded; omitted while the call is still running.
 * @returns The menu target with an absolute path.
 */
export function toolFileTarget(
  sessionId: SessionId, path: string, resolveFilePath: ToolFileInjected['resolveFilePath'],
  resolveFileHost: ToolFileInjected['resolveFileHost'], line?: number,
  recorded?: { readonly id: string; readonly cwd?: string },
): ContextMenuTarget {
  const hostId = recorded?.id ?? resolveFileHost?.()
  const resolved = recorded?.cwd === undefined ? resolveFilePath(path) : resolveWorkspacePath(recorded.cwd, path)
  return {
    kind: 'file',
    value: {
      sessionId, path: resolved, ...hostId === undefined ? {} : { hostId }, ...line === undefined ? {} : { line },
    },
  }
}
