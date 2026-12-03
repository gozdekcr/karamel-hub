import { useId, useRef, useState, type FormEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { userErrorCodeOf } from '@/data/apiErrors'
import { useCourses, useTasks } from '@/data/courses/useCourses'
import type { HistorySession } from '@/data/sessions/sessionsSchemas'
import { useSessionWrites } from '@/data/sessions/useSessions'
import { useMySettings } from '@/data/settings/useMySettings'
import { chooseCourse, chooseTask, courseOptions, taskOptions, type Links } from '@/domain/courses/sessionPickers'
import { browserZoneDiffers, checkTimes, type TimesProblem } from '@/domain/sessions/history'
import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import { TextField } from '@/shared/ui/TextField'
import styles from './SessionHistory.module.css'

// Add a session by hand or edit one (P2-07; UI_UX.md §2.4, §5; K7–K9, task 044-v2). Times are
// typed as the saved timezone's wall clock and sent as they are; SQL turns them into instants
// (ADR-0036). The form checks only "both given, end after start"; the future, overlaps and
// times that do not exist come back from the database as codes. On an error the form stays
// open with the message; on success it closes and the statistics refresh (useSessionWrites).

type Props = {
  /** null: add a manual session (mode free, K7); a session: edit its times, course and task. */
  session: HistorySession | null
  onClose: () => void
}

export function SessionDialog({ session, onClose }: Props) {
  const { t } = useTranslation('statistics')
  const startRef = useRef<HTMLInputElement>(null)
  return (
    <Dialog
      open
      title={session ? t('history.form.editTitle') : t('history.form.addTitle')}
      onClose={onClose}
      initialFocus={startRef}
    >
      <SessionForm session={session} onClose={onClose} startRef={startRef} />
    </Dialog>
  )
}

function SessionForm({
  session,
  onClose,
  startRef,
}: Props & { startRef: RefObject<HTMLInputElement | null> }) {
  const { t } = useTranslation('statistics')
  const { t: tCommon } = useTranslation('common')
  const writes = useSessionWrites()
  const settings = useMySettings()
  const courses = useCourses().data ?? []
  const tasks = useTasks().data ?? []
  const id = useId()

  const initial: Links = { courseId: session?.courseId ?? null, taskId: session?.taskId ?? null }
  const [start, setStart] = useState(session?.startLocal ?? '')
  const [end, setEnd] = useState(session?.endLocal ?? '')
  const [links, setLinks] = useState<Links>(initial)
  const [problem, setProblem] = useState<TimesProblem | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  const saving = writes.add.isPending || writes.edit.isPending
  const zone = settings.data?.timezone
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const courseChoices = courseOptions(courses, initial)
  const taskChoices = taskOptions(courses, tasks, initial, links.courseId)

  function submit(event: FormEvent) {
    event.preventDefault()
    setFailure(null)
    const found = checkTimes(start, end)
    setProblem(found)
    if (found) return
    const input = { startLocal: start, endLocal: end, ...links }
    const done = {
      onSuccess: onClose,
      onError: (error: unknown) => {
        const code = userErrorCodeOf(error)
        setFailure(code ? tCommon(`apiErrors.${code}`) : t('history.form.failed'))
      },
    }
    if (session) writes.edit.mutate([session.id, input], done)
    else writes.add.mutate(input, done)
  }

  const startError = problem === 'startRequired' ? t('history.form.errors.startRequired') : undefined
  const endError =
    problem === 'endRequired' || problem === 'endNotAfterStart'
      ? t(`history.form.errors.${problem}`)
      : undefined

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      {zone && (
        <p className={styles.zone} id={`${id}-zone`}>
          {t('history.form.timezone', { zone })}
          {browserZoneDiffers(zone, browserZone) && (
            <>
              {' '}
              <span className={styles.zoneWarning}>{t('history.form.browserZone', { zone: browserZone })}</span>
            </>
          )}
        </p>
      )}
      <div className={styles.times2}>
        <TextField
          ref={startRef}
          id={`${id}-start`}
          label={t('history.form.start')}
          type="datetime-local"
          step={60}
          value={start}
          onChange={(event) => setStart(event.target.value)}
          error={startError}
          aria-describedby={startError ? `${id}-start-error ${id}-zone` : `${id}-zone`}
        />
        <TextField
          id={`${id}-end`}
          label={t('history.form.end')}
          type="datetime-local"
          step={60}
          value={end}
          onChange={(event) => setEnd(event.target.value)}
          error={endError}
          aria-describedby={endError ? `${id}-end-error ${id}-zone` : `${id}-zone`}
        />
      </div>
      <div className={styles.selectField}>
        <label htmlFor={`${id}-course`}>{t('history.form.course')}</label>
        <select
          id={`${id}-course`}
          value={links.courseId ?? ''}
          onChange={(event) => setLinks(chooseCourse(links, event.target.value || null, tasks))}
        >
          <option value="">{t('history.form.noCourse')}</option>
          {courseChoices.map((course) => (
            <option key={course.id} value={course.id}>
              {course.archived_at === null ? course.name : `${course.name} ${t('courses.archived')}`}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.selectField}>
        <label htmlFor={`${id}-task`}>{t('history.form.task')}</label>
        <select
          id={`${id}-task`}
          value={links.taskId ?? ''}
          onChange={(event) => setLinks(chooseTask(links, event.target.value || null, tasks))}
        >
          <option value="">{t('history.form.noTask')}</option>
          {taskChoices.map((task) => (
            <option key={task.id} value={task.id}>
              {task.title}
            </option>
          ))}
        </select>
      </div>
      {session && <p className={styles.zone}>{t('history.form.pauses')}</p>}
      {failure && (
        <p className={styles.error} role="alert">
          <ErrorIcon />
          {failure}
        </p>
      )}
      <div className={styles.buttons}>
        <Button variant="secondary" onClick={onClose}>
          {t('history.form.cancel')}
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? t('history.form.saving') : session ? t('history.form.save') : t('history.form.addSession')}
        </Button>
      </div>
    </form>
  )
}
