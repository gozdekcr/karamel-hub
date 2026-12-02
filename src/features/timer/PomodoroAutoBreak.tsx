import { useEffect, useRef } from 'react'
import { useTimer, useTimerActions } from './useTimer'

/** Minimum time between two tries, e.g. when the server's clock is a moment behind ours. */
const RETRY_MS = 1500

// Stores the automatic Pomodoro break (UI_UX.md §3.3, #68): when the 25-minute work phase is
// over and no break is stored, it calls pause_session with the exact phase end. That is also
// what happens when the page was closed at that moment: the break is stored from the phase
// end as soon as the app is open again. Mounted once in the app layout, so it works on every
// page; renders nothing.
//
// A refused try is simply repeated: "invalid_pause_time" when our estimate of the server's
// clock is a little ahead, "already_paused" when another tab stored the break first (the
// session is refetched after every try, so the break then shows as stored).
export function PomodoroAutoBreak() {
  const { display } = useTimer()
  const { pause } = useTimerActions()
  const lastTry = useRef(0)
  const dueAt = display?.kind === 'break' && !display.stored ? display.breakStartedAt : null

  useEffect(() => {
    if (dueAt === null || pause.isPending) return
    if (Date.now() - lastTry.current < RETRY_MS) return
    lastTry.current = Date.now()
    pause.mutate([dueAt])
  })

  return null
}
