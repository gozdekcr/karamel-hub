import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ZodString } from 'zod'
import { errorCodeOf } from '@/data/courses/coursesErrors'
import { firstErrorCode, type CourseErrorCode } from '@/data/courses/coursesSchemas'
import { Button } from '@/shared/ui/Button'
import { TextField } from '@/shared/ui/TextField'
import styles from './CoursesPage.module.css'
import { useCourseErrorText } from './useCourses'

type Props = {
  id: string
  label: string
  submitLabel: string
  initialValue?: string
  /** Zod schema for the text (trims it and checks the limits). */
  schema: ZodString
  /** The schema's maximum length, shown as a counter under the field (UI_UX.md §5). */
  limit: number
  /** A check the database would also make, done first for a quicker answer (taken names). */
  check?: (value: string) => CourseErrorCode | null
  onSubmit: (value: string) => Promise<void>
  /** Shown as a Cancel button when given (edit forms). */
  onCancel?: () => void
  autoFocus?: boolean
  /** Extra fields under the text field, e.g. the course picker when editing a task. */
  children?: ReactNode
}

// One text field with Zod validation (ADR-0015): add course, rename course, add task, edit
// task. Errors are shown next to the field; the database refuses the same input too.
export function TextForm({
  id,
  label,
  submitLabel,
  initialValue = '',
  schema,
  limit,
  check,
  onSubmit,
  onCancel,
  autoFocus,
  children,
}: Props) {
  const { t } = useTranslation('courses')
  const errorText = useCourseErrorText()
  const [value, setValue] = useState(initialValue)
  const [error, setError] = useState<CourseErrorCode | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submitted = value
    const parsed = schema.safeParse(submitted)
    const problem = parsed.success ? (check?.(parsed.data) ?? null) : firstErrorCode(parsed.error)
    if (problem || !parsed.success) {
      setError(problem ?? 'unknown')
      return
    }
    setError(null)
    setBusy(true)
    try {
      await onSubmit(parsed.data)
      // Add forms start empty again, unless the user typed something new while saving.
      if (!initialValue) setValue((current) => (current === submitted ? '' : current))
    } catch (failure) {
      setError(errorCodeOf(failure))
    } finally {
      setBusy(false)
    }
  }

  // Add forms (no Cancel, no extra fields) sit on one line: the field, then the button.
  const inline = !onCancel && !children

  return (
    <form
      noValidate
      className={inline ? `${styles.textForm} ${styles.inlineForm}` : styles.textForm}
      onSubmit={(event) => void submit(event)}
    >
      <TextField
        id={id}
        label={label}
        value={value}
        autoComplete="off"
        autoFocus={autoFocus}
        onChange={(event) => setValue(event.target.value)}
        error={errorText(error)}
        // Counted like the schema and the database: after trimming. Linked as a description,
        // not a live region, so a screen reader does not read it on every key.
        hint={t('counter', { count: value.trim().length, max: limit })}
      />
      {children}
      <div className={styles.formButtons}>
        <Button type="submit" disabled={busy}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            {t('cancel')}
          </Button>
        )}
      </div>
    </form>
  )
}
