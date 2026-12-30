/** Operation-time filesystem locations carried by settled tool results. */
import { isAbsoluteWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path'

/**
 * Read one absolute location from opaque persisted result metadata.
 * @param meta - tool-owned result metadata from the Session log.
 * @param field - the file path or command working directory.
 * @returns the recorded path, or undefined for old or malformed metadata.
 */
export function recordedAbsolutePath(meta: unknown, field: 'path' | 'cwd'): string | undefined {
  if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) return undefined
  const value = (meta as Record<string, unknown>)[field]
  return typeof value === 'string' && isAbsoluteWorkspacePath(value) ? value : undefined
}

/**
 * Read the execution host a settled tool result recorded.
 * @param meta - tool-owned result metadata from the Session log.
 * @returns the recorded host id and optional directory, or undefined for old or malformed metadata.
 */
export function recordedHost(meta: unknown): { readonly id: string; readonly cwd?: string } | undefined {
  if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) return undefined
  const host = (meta as Record<string, unknown>).host
  if (host === null || typeof host !== 'object' || Array.isArray(host)) return undefined
  const id = (host as Record<string, unknown>).id
  if (typeof id !== 'string' || id === '') return undefined
  const cwd = (host as Record<string, unknown>).cwd
  return typeof cwd === 'string' && cwd !== '' ? { id, cwd } : { id }
}

/**
 * Read the Session's current execution host for a running tool card.
 * @param useProjection - Session projection reader; omitted in unit tests that render a row without the Session kit.
 * @returns the current host id, or undefined when the Session is local or the reader is absent.
 */
export function projectedHostId(
  useProjection: ((key: string) => unknown) | undefined,
): string | undefined {
  const value = useProjection?.('workingDirectoryHost')
  if (value === null || typeof value !== 'object') return undefined
  const id = (value as { readonly id?: unknown }).id
  return typeof id === 'string' ? id : undefined
}
