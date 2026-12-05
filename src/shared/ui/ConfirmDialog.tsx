import { useRef, type ReactNode } from 'react'
import { Button } from './Button'
import styles from './ConfirmDialog.module.css'
import { Dialog } from './Dialog'
import { ErrorIcon } from './ErrorIcon'

type Props = {
  title: string
  /** What happens, in plain words; may hold a field (e.g. choosing a successor). */
  children: ReactNode
  confirmLabel: string
  pendingLabel: string
  cancelLabel: string
  pending: boolean
  /** A failure text from the caller, shown as an alert above the buttons. */
  error: string | null
  onConfirm: () => void
  onClose: () => void
}

// A confirmation for a hard-to-undo action (UI_UX.md §3.4; U5, ADR-0041; task 058, from the
// pattern of DeleteSessionDialog). Focus starts on Cancel, so Enter right after opening never
// confirms. The caller closes it on success.
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  pendingLabel,
  cancelLabel,
  pending,
  error,
  onConfirm,
  onClose,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  return (
    <Dialog open title={title} onClose={onClose} initialFocus={cancelRef}>
      <div className={styles.body}>
        {children}
        {error && (
          <p className={styles.error} role="alert">
            <ErrorIcon />
            {error}
          </p>
        )}
        <div className={styles.buttons}>
          <Button ref={cancelRef} variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button disabled={pending} onClick={onConfirm}>
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
