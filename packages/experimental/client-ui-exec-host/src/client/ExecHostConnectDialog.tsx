/** Progress and failure of opening an execution host, shown before its directory browser. */

import { useCallback, useId, useRef, type ReactNode } from 'react'
import { Button, CodeBlock, Modal, StateDot, focusWithoutRing } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RemoteFailure } from '@deepseek-ai/dsh-typert-protocol'
import type { ExecHostOptionConnectStage } from '../types.ts'
import type { Opening } from './host-connection.ts'
import type { NS } from './locales.ts'
import css from './ExecHostConnectDialog.module.css'

/** Stages in the order a connection enters them; the bar fills by the entered stage's position. */
const STAGES = ['connect', 'platform', 'node', 'daemon', 'ripgrep', 'start'] as const satisfies readonly ExecHostOptionConnectStage[]

type Translate = PropsLocale<typeof NS>['t']

/** Props of the connection dialog. */
export interface ExecHostConnectDialogProps {
  /** The attempt to show: its host, the progress it reported, and its failure once it failed. */
  readonly opening: Opening
  /** Start the connection again. */
  readonly onRetry: () => void
  /** Abandon the attempt and close the dialog. */
  readonly onCancel: () => void
  /** Answer the host-key question the attempt is waiting on. */
  readonly onAnswer?: (id: string, accepted: boolean) => void
  /** This plugin's copy. */
  readonly t: Translate
}

/**
 * The localized failure sentence for one connection attempt, with recovery instructions for known setup failures.
 * @param failure - the failed call.
 * @param host - user-facing execution-host name.
 * @param t - copy.
 * @returns the sentence to show as the alert.
 */
function failureTextOf(failure: RemoteFailure, host: string, t: Translate): string {
  if (failure.code === 'execHostOption/unavailable' && failure.details.reason !== undefined) {
    return t(failure.details.reason, { host })
  }
  if (failure.code === 'execHostOption/unknown-host') return t('hostUnavailable', { host })
  return t('connectFailedBody', { host })
}

/**
 * Render the connection modal: the stage in progress over a bar while the attempt runs, the reason once it failed,
 * and the attempt's diagnostic log in both states. The card keeps one size, and the log scrolls inside it with its
 * newest line in view.
 * @param props - the attempt, actions, and copy.
 * @returns the modal.
 */
export function ExecHostConnectDialog({ opening, onRetry, onCancel, onAnswer, t }: ExecHostConnectDialogProps): ReactNode {
  const { stage, failure, confirm } = opening
  const host = opening.host.displayName
  const stageId = useId()
  const cancel = useRef<HTMLButtonElement | null>(null)
  const stageLabel = t(stage === undefined ? 'connectWaiting' : `stage.${stage}`)
  const entered = stage === undefined ? 0 : STAGES.indexOf(stage)
  /** Retry from the button that the running state removes, so the keyboard moves to Cancel first. */
  const retry = useCallback((): void => {
    /* v8 ignore next -- React assigns the ref before a click can reach the handler. */
    if (cancel.current !== null) focusWithoutRing(cancel.current, { preventScroll: true })
    onRetry()
  }, [onRetry])
  const confirmId = confirm?.id
  const rejectKey = useCallback((): void => {
    if (confirmId !== undefined) onAnswer?.(confirmId, false)
  }, [confirmId, onAnswer])
  const acceptKey = useCallback((): void => {
    if (confirmId !== undefined) onAnswer?.(confirmId, true)
  }, [confirmId, onAnswer])
  return (
    <Modal
      open
      onClose={onCancel}
      title={t(failure !== undefined ? 'connectFailedTitle' : confirm === undefined ? 'connectTitle' : 'confirmTitle', { host })}
      closeLabel={t('close')}
      {...failure === undefined ? {} : { tone: 'warning' }}
      className={css.dialog as string}
      contentClassName={css.content as string}
      footer={(
        <>
          <Button variant="outline" ref={cancel} data-modal-autofocus="" onClick={onCancel}>{t('cancel')}</Button>
          {confirm !== undefined && failure === undefined
            ? (
              <>
                <Button variant="outline" onClick={rejectKey}>{t('confirmReject')}</Button>
                <Button variant="primary" onClick={acceptKey}>{t('confirmAccept')}</Button>
              </>
            )
            : failure === undefined ? null : <Button variant="primary" onClick={retry}>{t('connectRetry')}</Button>}
        </>
      )}
    >
      {failure !== undefined
        ? <p className={css.lead} role="alert">{failureTextOf(failure, host, t)}</p>
        : confirm !== undefined
          ? (
            <>
              <p className={css.lead}>{t('confirmHint')}</p>
              <p className={css.lead}>{confirm.hostname}:{confirm.port}</p>
              <ul>
                {confirm.keys.map(key => <li key={`${key.type}:${key.fingerprint}`}>{key.type} {key.fingerprint}</li>)}
              </ul>
            </>
          )
          : (
            <>
              <p className={css.lead}>{t('connectHint')}</p>
              <div id={stageId} className={css.stage} role="status">
                <StateDot state="ongoing" size={14} />
                {stageLabel}
              </div>
              <progress className={css.bar} aria-labelledby={stageId} max={STAGES.length} value={entered} />
            </>
          )}
      <div className={css.log} role="region" aria-label={t('connectLogTitle')} tabIndex={0}>
        <CodeBlock
          className={css.logCard}
          code={opening.logs.join('\n')}
          toolbarLabels={{ codeLabel: t('connectLogTitle'), wrapLabel: t('logWrap'), unwrapLabel: t('logUnwrap') }}
          copyLabel={t('logCopy')}
          copiedLabel={t('logCopied')}
        />
      </div>
    </Modal>
  )
}
