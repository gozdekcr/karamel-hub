import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { serverNow } from '@/domain/timer/clock'
import { getActiveSession, hasAnySession, measureClockOffset } from './timer'

// The active session and the server clock, shared by the timer (features/timer) and the
// statistics screens (ADR-0034; moved from features/timer in task 037-v4, from P2-05).
// Elapsed time is computed from stored times and the server's clock (ADR-0003), never
// counted.

export const ACTIVE_SESSION_KEY = ['timer', 'activeSession'] as const
export const HAS_ANY_SESSION_KEY = ['timer', 'hasAnySession'] as const
export const CLOCK_OFFSET_KEY = ['timer', 'clockOffset'] as const

export function useActiveSession() {
  // Refetched when the window gets focus again (TanStack default), so a change made in
  // another tab shows up; live updates come with Realtime in Phase 3.
  return useQuery({ queryKey: ACTIVE_SESSION_KEY, queryFn: getActiveSession })
}

/**
 * false only for a user who has never had a session (the first-session line on Home, the
 * Statistics empty state; UI_UX.md §4).
 */
export function useHasAnySession() {
  return useQuery({ queryKey: HAS_ANY_SESSION_KEY, queryFn: hasAnySession })
}

/** server time − local time (ms); see domain/timer/clock.ts. */
export function useClockOffset() {
  return useQuery({
    queryKey: CLOCK_OFFSET_KEY,
    queryFn: () => measureClockOffset(),
    // A computer's clock drifts slowly; measure again every 10 minutes and after a refocus.
    staleTime: 10 * 60_000,
    retry: 2,
  })
}

/** The server's "now", redrawn every `tickMs` (the timer: 250 ms; statistics: 30 s). */
export function useServerNow(offset: number, tickMs: number): number {
  const [localNow, setLocalNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setLocalNow(Date.now()), tickMs)
    return () => window.clearInterval(timer)
  }, [tickMs])
  return serverNow(localNow, offset)
}
