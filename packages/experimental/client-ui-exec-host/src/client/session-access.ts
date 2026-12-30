/** The machines one Session may use, read and changed through the `execHostOption` Remote. */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ExecHostOptionSessionAccess } from '../types.ts'

/** Whether one Session's allow-list is known. */
export type SessionAccessStatus = 'pending' | 'ready' | 'failed'

/** The face that gives the Session panel row one Session's allow-list and the actions that change it. */
export interface SessionAccessFace {
  readonly hooks: {
    /** The Session's allowed machines, bound by the renderer as `useSessionAccess`. */
    readonly sessionAccess: SnapshotStore<ExecHostOptionSessionAccess | undefined>
    /** Whether that list is known, bound by the renderer as `useSessionAccessStatus`. */
    readonly sessionAccessStatus: SnapshotStore<SessionAccessStatus>
  }
  /** Allow one machine; `null` names the local machine. */
  readonly allow: (handle: string | null) => Promise<RemoteResult<ExecHostOptionSessionAccess>>
  /** Remove one machine; the last remaining machine stays. */
  readonly disallow: (handle: string | null) => Promise<RemoteResult<ExecHostOptionSessionAccess>>
  /** Run the Session's following tool calls on one allowed machine. */
  readonly select: (handle: string | null) => Promise<RemoteResult<ExecHostOptionSessionAccess>>
}

interface SessionAccessEntry {
  readonly access: SnapshotStore<ExecHostOptionSessionAccess | undefined>
  readonly status: SnapshotStore<SessionAccessStatus>
  readonly face: SessionAccessFace
}

/**
 * Holds each open Session's allow-list for the page. The first reader of a Session loads it; later mutations replace
 * the stored list with the Host's answer.
 */
export class SessionAccessBook {
  private readonly entries = new Map<string, SessionAccessEntry>()

  /** @param ctx - the plugin context whose `remote:execHostOption` namespace answers. */
  constructor(private readonly ctx: ClientContext) {}

  /**
   * The face of one Session, loading its allow-list on first use.
   * @param sessionId - Session the row belongs to.
   * @returns the Session's list and the actions that change it.
   */
  face(sessionId: SessionId): SessionAccessFace {
    const existing = this.entries.get(sessionId)
    if (existing !== undefined) return existing.face
    const access = createSnapshotStore<ExecHostOptionSessionAccess | undefined>(undefined)
    const status = createSnapshotStore<SessionAccessStatus>('pending')
    const apply = (result: RemoteResult<ExecHostOptionSessionAccess>): RemoteResult<ExecHostOptionSessionAccess> => {
      if (result.ok) {
        access.set(result.value)
        status.set('ready')
      }
      return result
    }
    const face: SessionAccessFace = {
      hooks: { sessionAccess: access, sessionAccessStatus: status },
      allow: async handle => apply(await this.ctx.remote.execHostOption.allowSessionHost(
        sessionId, handle, AbortSignal.timeout(120_000),
      )),
      disallow: async handle => apply(await this.ctx.remote.execHostOption.disallowSessionHost(sessionId, handle)),
      select: async handle => apply(await this.ctx.remote.execHostOption.selectSessionHost(
        sessionId, handle, AbortSignal.timeout(30_000),
      )),
    }
    this.entries.set(sessionId, { access, status, face })
    void this.load(sessionId, access, status)
    return face
  }

  /** Drop every stored list when the plugin unloads. */
  dispose(): void {
    this.entries.clear()
  }

  private async load(
    sessionId: SessionId,
    access: SnapshotStore<ExecHostOptionSessionAccess | undefined>,
    status: SnapshotStore<SessionAccessStatus>,
  ): Promise<void> {
    try {
      const result = await this.ctx.remote.execHostOption.sessionAccess(sessionId)
      if (result.ok) {
        access.set(result.value)
        status.set('ready')
        return
      }
      status.set('failed')
    } catch (error) {
      status.set('failed')
      this.ctx.logger.warn('session execution-host access failed: %s', error)
    }
  }
}
