import { useTranslation } from 'react-i18next'
import { formatClock, stopPlan } from '@/domain/timer/display'
import { Button } from '@/shared/ui/Button'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import styles from './TimerStrip.module.css'
import { isStaleStateError, useTimer, useTimerActions, useTimerErrorText } from './useTimer'

// The timer strip (UI_UX.md §1): on every page except Home while a session is active — the
// mode, the state, the study time so far and Stop. On a Pomodoro break it shows the break's
// remaining time (#68) and Continue (task 027-v2), so the next work phase can start from any
// page.
export function TimerStrip() {
  const { t } = useTranslation('timer')
  const { ready, session, display, now } = useTimer()
  const { end, resume } = useTimerActions()
  const failed = [end, resume].find((action) => action.isError && !isStaleStateError(action.error))
  const busy = end.isPending || resume.isPending
  const errorText = useTimerErrorText()

  if (!ready || !session || !display) return null

  let state: string
  let studying = false
  switch (display.kind) {
    case 'free':
      state = display.paused ? t('state.paused') : t('state.studying')
      studying = !display.paused
      break
    case 'work':
      state = t('state.studying')
      studying = true
      break
    case 'break':
      state = display.breakOver
        ? t('strip.breakOver')
        : t('strip.breakLeft', { left: formatClock(display.remainingMs, 'down') })
      break
  }

  return (
    <section className={styles.strip} aria-label={t('strip.label')}>
      <span className={studying ? styles.dotOn : styles.dotOff} aria-hidden="true" />
      <span className={styles.mode}>{t(`mode.${session.mode}`)}</span>
      <span className={studying ? styles.studying : undefined}>{state}</span>
      <span role="timer" aria-label={t('clockLabel.elapsed')} className={styles.clock}>
        {formatClock(display.elapsedMs)}
      </span>
      {failed && (
        <span className={styles.error} role="alert">
          <ErrorIcon />
          {errorText(failed.error)}
        </span>
      )}
      <span className={styles.spacer} />
      {display.kind === 'break' && (
        // Like the timer card: waits until the break is stored, so there is a pause to end.
        <Button
          variant="secondary"
          disabled={busy || !display.stored}
          onClick={() => resume.mutate([])}
        >
          {t('actions.continue')}
        </Button>
      )}
      <Button
        disabled={busy}
        onClick={() => end.mutate([stopPlan(session, display, now).endedAt])}
      >
        {t('actions.stop')}
      </Button>
    </section>
  )
}
