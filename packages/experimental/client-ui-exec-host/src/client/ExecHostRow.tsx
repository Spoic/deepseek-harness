/** Session panel row: the execution host the Session's tool calls run on now, and the machines it may use. */

import { useCallback, useState, type ReactNode } from 'react'
import { Checkbox, IconHubOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-panel/client'
import type {} from '@deepseek-ai/dsh-working-directory/types'
import type { ExecHostOptionHost, ExecHostOptionSessionMachine } from '../types.ts'
import type { ExecHostListFace } from './hosts.ts'
import type { NS } from './locales.ts'
import type { SessionAccessFace, SessionAccessStatus } from './session-access.ts'
import css from './ExecHostRow.module.css'

/** Full props of the row. */
export type ExecHostRowProps =
  PropsRuntime<'conversation.session.panel.environment.row'>
  & InjectFace<ExecHostListFace & SessionAccessFace>
  & PropsLocale<typeof NS>

function machineHandle(machine: ExecHostOptionSessionMachine): string | null {
  return machine.kind === 'local' ? null : machine.id
}

function machineName(machine: ExecHostOptionSessionMachine, local: string): string {
  return machine.kind === 'local' ? local : machine.displayName
}

function allowedHandle(allowed: readonly ExecHostOptionSessionMachine[], handle: string | null): boolean {
  return allowed.some(machine => machineHandle(machine) === handle)
}

/**
 * Render where the Session's tool calls run now: the selected execution host's name and its directory, or this
 * machine. Hovering, focusing, or tapping the row explains it. The selection follows the Session's log, so a change
 * shows here as it commits; the host's name comes from the hosts the Host lists for the page, so the row asks the
 * Host nothing for that name. A host the list does not hold keeps its handle, and so does every host once the list's
 * stream failed. The row shows nothing until the Session's projection and the Host's list have arrived, and while the
 * Host lists no execution host and none is selected.
 *
 * While the Host lists at least one execution host, the row also lists the machines the Session may use. Checking a
 * machine allows it; unchecking removes it unless it is the last remaining one. Choosing an allowed machine selects
 * it. The Session never receives every listed alias unless a person allows each one.
 * @param props - the Session's execution-host projection, the listed execution hosts, the Session allow-list, and copy.
 * @returns the row, or null when there is nothing to choose between.
 */
export function ExecHostRow({
  useProjection, useExecHosts, useExecHostsStatus, useSessionAccess, useSessionAccessStatus,
  allow, disallow, select, t,
}: ExecHostRowProps): ReactNode {
  const selection = useProjection('workingDirectoryHost')
  const hosts = useExecHosts(value => value)
  const status = useExecHostsStatus(value => value)
  const access = useSessionAccess(value => value)
  const accessStatus = useSessionAccessStatus(value => value)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)
  const change = useCallback(async (work: () => Promise<{ ok: boolean }>): Promise<void> => {
    setBusy(true)
    setError(undefined)
    try {
      const result = await work()
      if (!result.ok) setError(t('allowFailed'))
    } catch {
      setError(t('allowFailed'))
    } finally {
      setBusy(false)
    }
  }, [t])
  if (selection === undefined || status === 'pending') return null
  if (selection === null && hosts.length === 0) return null
  let name = t('label')
  let tip = t('tipLocal')
  let directory: string | undefined
  if (selection !== null) {
    const listed = hosts.find(host => host.handle === selection.id)
    name = listed?.displayName ?? selection.id
    // Only a list the Host sent can say that it no longer holds the host.
    tip = status === 'listed' && listed === undefined
      ? t('tipStale', { handle: selection.id, cwd: selection.cwd })
      : t('tipHost', { host: name, cwd: selection.cwd })
    directory = selection.cwd
  }
  const currentHandle = selection === null ? null : selection.id
  const candidates: readonly { handle: string | null; name: string }[] = [
    { handle: null, name: t('label') },
    ...hosts.map((host: ExecHostOptionHost) => ({ handle: host.handle, name: host.displayName })),
  ]
  return (
    <div data-session-panel-row="" data-session-panel-exec-host="">
      <span data-row-part="body">
        <span data-row-part="icon" aria-hidden="true"><IconHubOutlineRegular size={16} /></span>
        <span data-row-part="content">
          <Tooltip label={tip} side="left" delayMs={500} openOnClick>
            <span className={css.place} tabIndex={0}>
              <span className={css.name}>{name}</span>
              {directory !== undefined && <span className={css.directory}>{directory}</span>}
            </span>
          </Tooltip>
          {hosts.length > 0 && accessStatus === 'ready' && access !== undefined && (
            <fieldset className={css.allow} disabled={busy}>
              <legend className={css.allowTitle}>{t('allowTitle')}</legend>
              <p className={css.allowHint}>{t('allowHint')}</p>
              {candidates.map(candidate => (
                <AllowCandidate
                  key={candidate.handle ?? 'local'}
                  candidate={candidate}
                  checked={allowedHandle(access.allowed, candidate.handle)}
                  last={allowedHandle(access.allowed, candidate.handle) && access.allowed.length === 1}
                  busy={busy}
                  current={currentHandle === candidate.handle}
                  lastTitle={t('allowLast')}
                  selectLabel={t('allowSelect', { host: candidate.name })}
                  allow={allow}
                  disallow={disallow}
                  select={select}
                  change={change}
                />
              ))}
              {access.allowed.filter((machine): machine is Extract<ExecHostOptionSessionMachine, { kind: 'exec-host' }> => (
                machine.kind === 'exec-host' && !hosts.some(host => host.handle === machine.id)
              )).map(machine => (
                <StaleAllowRow
                  key={machine.id}
                  id={machine.id}
                  label={machineName(machine, t('label'))}
                  last={access.allowed.length === 1}
                  busy={busy}
                  disallow={disallow}
                  change={change}
                />
              ))}
              {error !== undefined && <p className={css.allowError} role="alert">{error}</p>}
            </fieldset>
          )}
        </span>
      </span>
    </div>
  )
}

function AllowCandidate({
  candidate, checked, last, busy, current, lastTitle, selectLabel, allow, disallow, select, change,
}: {
  readonly candidate: { readonly handle: string | null; readonly name: string }
  readonly checked: boolean
  readonly last: boolean
  readonly busy: boolean
  readonly current: boolean
  readonly lastTitle: string
  readonly selectLabel: string
  readonly allow: SessionAccessFace['allow']
  readonly disallow: SessionAccessFace['disallow']
  readonly select: SessionAccessFace['select']
  readonly change: (work: () => Promise<{ ok: boolean }>) => Promise<void>
}): ReactNode {
  const onChange = useCallback((next: boolean) => {
    void change(() => next ? allow(candidate.handle) : disallow(candidate.handle))
  }, [allow, candidate.handle, change, disallow])
  const onSelect = useCallback(() => {
    void change(() => select(candidate.handle))
  }, [candidate.handle, change, select])
  return (
    <div className={css.allowRow}>
      <Checkbox
        checked={checked}
        disabled={busy || last}
        title={last ? lastTitle : undefined}
        label={candidate.name}
        onChange={onChange}
      />
      {checked && (
        <button
          type="button"
          className={css.select}
          disabled={busy || current}
          onClick={onSelect}
        >
          {selectLabel}
        </button>
      )}
    </div>
  )
}

function StaleAllowRow({
  id, label, last, busy, disallow, change,
}: {
  readonly id: string
  readonly label: string
  readonly last: boolean
  readonly busy: boolean
  readonly disallow: SessionAccessFace['disallow']
  readonly change: (work: () => Promise<{ ok: boolean }>) => Promise<void>
}): ReactNode {
  const onChange = useCallback(() => {
    void change(() => disallow(id))
  }, [change, disallow, id])
  return (
    <div className={css.allowRow}>
      <Checkbox checked disabled={busy || last} label={label} onChange={onChange} />
    </div>
  )
}

export type { SessionAccessStatus }
