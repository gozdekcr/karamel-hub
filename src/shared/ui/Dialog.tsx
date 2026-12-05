import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import styles from './Dialog.module.css'

type Props = {
  open: boolean
  title: string
  /** Called for Esc and for the caller's own Cancel/Close buttons. */
  onClose: () => void
  /** Focused when the dialog opens; otherwise the browser focuses the first focusable element. */
  initialFocus?: RefObject<HTMLElement | null>
  /** Makes the title focusable (tabindex -1), e.g. to start on it or to come back to it. */
  titleRef?: RefObject<HTMLHeadingElement | null>
  children: ReactNode
}

// A modal dialog (task 044; UI_UX.md §6.5). The native <dialog> with showModal() makes the
// page behind it inert, so focus stays inside, and Esc fires `cancel`, handled here as
// onClose. Focus goes to `initialFocus` on open and back to the element that had it before when
// the dialog closes or is removed (if that element is still on the page).
export function Dialog({ open, title, onClose, initialFocus, titleRef, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!open || !dialog) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (!dialog.open) dialog.showModal()
    initialFocus?.current?.focus()
    return () => {
      if (dialog.open) dialog.close()
      if (previous?.isConnected) previous.focus()
    }
  }, [open, initialFocus])

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Esc: the parent decides (it owns `open`), so the dialog is not closed behind its back.
        event.preventDefault()
        onClose()
      }}
    >
      {open && (
        <>
          <h2 id={titleId} ref={titleRef} tabIndex={titleRef ? -1 : undefined} className={styles.title}>
            {title}
          </h2>
          {children}
        </>
      )}
    </dialog>
  )
}
