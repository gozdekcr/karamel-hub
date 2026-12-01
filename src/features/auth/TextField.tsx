import type { InputHTMLAttributes, ReactNode } from 'react'

type Props = {
  id: string
  label: string
  hint?: ReactNode
  error?: string | undefined
  status?: ReactNode
} & InputHTMLAttributes<HTMLInputElement>

// A labelled input with an optional hint, live status and error, linked for screen readers.
// Styling comes with the shared UI components (P1-06).
export function TextField({ id, label, hint, error, status, ...input }: Props) {
  const describedBy = [hint && `${id}-hint`, status && `${id}-status`, error && `${id}-error`]
    .filter(Boolean)
    .join(' ')
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <br />
      <input
        id={id}
        name={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...input}
      />
      {hint && (
        <>
          <br />
          <small id={`${id}-hint`}>{hint}</small>
        </>
      )}
      {status && (
        <>
          <br />
          <small id={`${id}-status`} aria-live="polite">
            {status}
          </small>
        </>
      )}
      {error && (
        <>
          <br />
          <small id={`${id}-error`} role="alert">
            {error}
          </small>
        </>
      )}
    </div>
  )
}
