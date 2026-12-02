import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { rolloverDelay } from '@/domain/stats/rollover'
import { serverNow } from '@/domain/timer/clock'
import { CLOCK_OFFSET_KEY } from '@/data/timer/useActiveSession'
import { STATS_KEY } from './useStats'

/**
 * At the end of today (`dayEndsAt` from get_today, ADR-0036) fetch every ['stats'] query and
 * the clock offset again, so Home and Statistics move to the new day while they stay open
 * (P2-05, task 038-v2). The offset is measured again too, so a wrong clock is corrected
 * before the next wait; a day that is still over waits a minute (domain/stats/rollover.ts).
 * A tab that slept past midnight also refetches on focus (TanStack default).
 */
export function useDayRollover(dayEndsAt: number | undefined, offset: number): void {
  const queryClient = useQueryClient()
  // Counts the timers that fired, so a refetch that returns the same day still schedules
  // the next check (the one-minute retry).
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (dayEndsAt === undefined) return
    const delay = rolloverDelay(dayEndsAt, serverNow(Date.now(), offset))
    const timer = window.setTimeout(() => {
      void queryClient.invalidateQueries({ queryKey: CLOCK_OFFSET_KEY })
      void queryClient.invalidateQueries({ queryKey: STATS_KEY })
      setRound((r) => r + 1)
    }, delay)
    return () => window.clearTimeout(timer)
  }, [dayEndsAt, offset, queryClient, round])
}
