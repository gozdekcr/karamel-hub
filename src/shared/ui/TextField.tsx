import type { InputHTMLAttributes, ReactNode, Ref } from 'react'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import styles from './TextField.module.css'

type Props = {
  id: string
  label: string
  hint?: ReactNode
  error?: string | undefined
  status?: ReactNode
  /** The input element, e.g. to focus it when a dialog opens (React 19: ref is a prop). */
  ref?: Ref<HTMLInputElement>
} & InputHTMLAttributes<HTMLInputElement>

// A labelled input with an optional hint, live status and error, linked for screen readers.
export function TextField({ id, label, hint, error, status, ...input }: Props) {
  const describedBy = [hint && `${id}-hint`, status && `${id}-status`, error && `${id}-error`]
    .filter(Boolean)
    .join(' ')
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input
        id={id}
        name={id}
        className={styles.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...input}
      />
      {hint && (
        <small id={`${id}-hint`} className={styles.hint}>
          {hint}
        </small>
      )}
      {status && (
        <small id={`${id}-status`} className={styles.status} aria-live="polite">
          {status}
        </small>
      )}
      {error && (
        <small id={`${id}-error`} className={styles.error} role="alert">
          <ErrorIcon />
          {error}
        </small>
      )}
    </div>
  )
}
