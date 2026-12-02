import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TimerMode } from '@/data/timer/timerSchemas'
import { useHasAnySession } from '@/data/timer/useActiveSession'
import { formatClock, stopPlan, type TimerDisplay } from '@/domain/timer/display'
import { WORK_MS } from '@/domain/timer/pomodoro'
import { wholeMinutes } from '@/domain/timer/elapsed'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import styles from './TimerCard.module.css'
import {
  isStaleStateError,
  useCoursePickers,
  useTimer,
  useTimerActions,
  useTimerErrorText,
} from './useTimer'

// The timer card on Home (UI_UX.md §2.2, §3.3; docs/design/home-mockup.dc.html). Before a
// session: mode (Pomodoro / free), optional course and task, Start. While it runs: the time,
// the phase, and the actions of the mode — free: Pause/Resume and Stop; Pomodoro: Stop, and
// Continue on a break (no manual pause, task 025-v2). The break itself is stored by
// PomodoroAutoBreak (in the app layout), so it also happens on other pages.
export function TimerCard() {
  const { t } = useTranslation('timer')
  const timer = useTimer()
  const actions = useTimerActions()
  const errorText = useTimerErrorText()
  const [savedMinutes, setSavedMinutes] = useState<number | null>(null)
  // The choice survives a session, so the next one starts the same way.
  const [choice, setChoice] = useState<Choice>({ mode: 'pomodoro', courseId: null, taskId: null })

  const failed = [actions.start, actions.pause, actions.resume, actions.end].find(
    (action) => action.isError && !isStaleStateError(action.error),
  )
  const busy = [actions.start, actions.pause, actions.resume, actions.end].some(
    (action) => action.isPending,
  )

  let body
  if (timer.loadFailed) {
    body = <Message kind="error">{t('loadFailed')}</Message>
  } else if (!timer.ready) {
    body = null
  } else if (!timer.session || !timer.display) {
    body = (
      <IdleTimer
        choice={choice}
        onChoice={setChoice}
        busy={busy}
        onStart={(mode, courseId, taskId) => {
          setSavedMinutes(null)
          actions.start.mutate([mode, courseId, taskId])
        }}
      />
    )
  } else {
    const { session, display, now } = timer
    body = (
      <RunningTimer
        mode={session.mode}
        courseId={session.courseId}
        taskId={session.taskId}
        display={display}
        busy={busy}
        onPause={() => actions.pause.mutate([undefined])}
        onResume={() => actions.resume.mutate([])}
        onStop={() => {
          const plan = stopPlan(session, display, now)
          actions.end.mutate([plan.endedAt], {
            onSuccess: () => {
              setSavedMinutes(plan.minutes)
              // The next session starts like the one that just ended.
              setChoice({ mode: session.mode, courseId: session.courseId, taskId: session.taskId })
            },
          })
        }}
      />
    )
  }

  return (
    <Card variant="accent" title={t('title')} className={styles.card}>
      {body}
      {failed && <Message kind="error">{errorText(failed.error)}</Message>}
      {/* What Stop saved; the summary card with coins comes in Phase 4 (P4-09). */}
      <p role="status" className={styles.status}>
        {savedMinutes !== null && !timer.session ? t('saved', { minutes: savedMinutes }) : ''}
      </p>
    </Card>
  )
}

function Message({ kind, children }: { kind: 'error'; children: string }) {
  return (
    <p className={styles.message} role={kind === 'error' ? 'alert' : undefined}>
      <span className={styles.messageIcon}>
        <ErrorIcon />
      </span>
      {children}
    </p>
  )
}

// Before a session -----------------------------------------------------------------------

type Choice = { mode: TimerMode; courseId: string | null; taskId: string | null }

type IdleProps = {
  choice: Choice
  onChoice: (choice: Choice) => void
  busy: boolean
  onStart: (mode: TimerMode, courseId: string | null, taskId: string | null) => void
}

function IdleTimer({ choice, onChoice, busy, onStart }: IdleProps) {
  const { t } = useTranslation('timer')
  const { mode, courseId, taskId } = choice
  const { courses, tasks } = useCoursePickers()
  const hasAnySession = useHasAnySession()
  const courseSelectId = useId()
  const taskSelectId = useId()

  // Pickers show what the Courses page shows as open: active courses, open tasks of active
  // courses and tasks without a course (UI_UX.md §2.3: archived courses are hidden).
  const activeCourses = courses.filter((course) => course.archived_at === null)
  const activeIds = new Set(activeCourses.map((course) => course.id))
  const openTasks = tasks.filter(
    (task) => task.done_at === null && (task.course_id === null || activeIds.has(task.course_id)),
  )
  // With a course chosen, only its tasks; with none, every open task.
  const taskOptions = courseId ? openTasks.filter((task) => task.course_id === courseId) : openTasks
  // A course or task that was archived, finished or deleted meanwhile is dropped.
  const course = courseId && activeIds.has(courseId) ? courseId : null
  const task = taskId && taskOptions.some((option) => option.id === taskId) ? taskId : null

  return (
    <>
      <div className={styles.modeRow}>
        <div role="group" aria-label={t('mode.label')} className={styles.modes}>
          {(['pomodoro', 'free'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={mode === option}
              className={styles.mode}
              onClick={() => onChoice({ ...choice, mode: option })}
            >
              {t(`mode.${option}`)}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.clockRow}>
        <p
          role="timer"
          aria-label={mode === 'pomodoro' ? t('clockLabel.focusLeft') : t('clockLabel.elapsed')}
          className={styles.clock}
        >
          {formatClock(mode === 'pomodoro' ? WORK_MS : 0)}
        </p>
        <p className={styles.side}>
          {t(`idle.${mode}`)}
          {/* Empty state (UI_UX.md §4): a line inviting the first session. */}
          {hasAnySession.data === false && (
            <>
              <br />
              <strong>{t('idle.firstSession')}</strong>
            </>
          )}
        </p>
      </div>

      <div className={styles.actionRow}>
        <div className={styles.field}>
          <label htmlFor={courseSelectId}>{t('picker.course')}</label>
          <select
            id={courseSelectId}
            value={course ?? ''}
            onChange={(event) => {
              const next = event.target.value || null
              // A task of another course is dropped.
              const keepTask =
                !next || openTasks.find((option) => option.id === task)?.course_id === next
              onChoice({ mode, courseId: next, taskId: keepTask ? task : null })
            }}
          >
            <option value="">{t('picker.noCourse')}</option>
            {activeCourses.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label htmlFor={taskSelectId}>{t('picker.task')}</label>
          <select
            id={taskSelectId}
            value={task ?? ''}
            onChange={(event) => {
              const next = event.target.value || null
              // A task of a course brings its course along.
              const chosen = openTasks.find((option) => option.id === next)
              onChoice({ mode, courseId: chosen?.course_id ?? course, taskId: next })
            }}
          >
            <option value="">{t('picker.noTask')}</option>
            {taskOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.title}
              </option>
            ))}
          </select>
        </div>
        <span className={styles.spacer} />
        <Button
          className={styles.light}
          disabled={busy}
          onClick={() => onStart(mode, course, task)}
        >
          {t('actions.start')}
        </Button>
      </div>
    </>
  )
}

// While a session runs -------------------------------------------------------------------

type RunningProps = {
  mode: TimerMode
  courseId: string | null
  taskId: string | null
  display: TimerDisplay
  busy: boolean
  onPause: () => void
  onResume: () => void
  onStop: () => void
}

function RunningTimer({
  mode,
  courseId,
  taskId,
  display,
  busy,
  onPause,
  onResume,
  onStop,
}: RunningProps) {
  const { t } = useTranslation('timer')
  const { courses, tasks } = useCoursePickers()
  const courseName = courses.find((course) => course.id === courseId)?.name
  const taskTitle = tasks.find((task) => task.id === taskId)?.title
  const studied = t('state.studied', { minutes: wholeMinutes(display.elapsedMs) })

  let phase: string
  let clock: string
  let clockLabel: string
  let detail: string
  switch (display.kind) {
    case 'free':
      phase = display.paused ? t('state.paused') : t('state.studying')
      clock = formatClock(display.elapsedMs)
      clockLabel = t('clockLabel.elapsed')
      detail = studied
      break
    case 'work':
      phase = t('state.focus', { round: display.round })
      clock = formatClock(display.remainingMs, 'down')
      clockLabel = t('clockLabel.focusLeft')
      detail = t('state.focusPassed', { passed: formatClock(display.phaseElapsedMs) })
      break
    case 'break':
      phase = t('state.break', { round: display.round })
      clock = formatClock(display.remainingMs, 'down')
      clockLabel = t('clockLabel.breakLeft')
      detail = display.breakOver
        ? t('state.breakOver')
        : t('state.breakLeft', { left: formatClock(display.remainingMs, 'down') })
      break
  }

  return (
    <>
      <div className={styles.modeRow}>
        <span className={styles.badge}>{t(`mode.${mode}`)}</span>
        {/* Announced when the phase changes, not every second (#68: in-page phase change). */}
        <p aria-live="polite" className={styles.phase}>
          {phase}
        </p>
      </div>

      <div className={styles.clockRow}>
        <p role="timer" aria-label={clockLabel} className={styles.clock}>
          {clock}
        </p>
        <p className={styles.side}>
          {detail}
          {display.kind !== 'free' && (
            <>
              <br />
              {studied}
            </>
          )}
        </p>
      </div>

      <div className={styles.actionRow}>
        {(courseName || taskTitle) && (
          <p className={styles.linked}>
            {[courseName, taskTitle].filter(Boolean).join(' · ')}
          </p>
        )}
        <span className={styles.spacer} />
        {display.kind === 'free' &&
          (display.paused ? (
            <Button className={styles.light} disabled={busy} onClick={onResume}>
              {t('actions.resume')}
            </Button>
          ) : (
            <Button className={styles.light} disabled={busy} onClick={onPause}>
              {t('actions.pause')}
            </Button>
          ))}
        {display.kind === 'break' && (
          // Continue starts the next 25 minutes; possible before the 5 minutes are over too.
          // Waits until the break is stored, so there is a pause to end.
          <Button className={styles.light} disabled={busy || !display.stored} onClick={onResume}>
            {t('actions.continue')}
          </Button>
        )}
        <Button className={styles.outline} disabled={busy} onClick={onStop}>
          {t('actions.stop')}
        </Button>
      </div>
    </>
  )
}
