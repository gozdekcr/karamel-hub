import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import styles from './CoursesPage.module.css'
import { useCourseErrorText } from './useCourses'

// "Could not save" next to a button whose write failed (UI_UX.md §5: no raw database text).
export function WriteFailed() {
  const errorText = useCourseErrorText()
  return (
    <small className={styles.error} role="alert">
      <ErrorIcon />
      {errorText('unknown')}
    </small>
  )
}
