import { useQuery } from '@tanstack/react-query'
import type { DateRange } from '@/domain/stats/calendarDate'
import { getCourseMinutes, getDailyMinutes, getStreak, getToday } from './stats'

// Statistics queries shared by Home (P2-05) and the Statistics page (P2-04): TanStack Query
// hooks in data/ (ADR-0034). Every key starts with STATS_KEY, so one
// invalidateQueries({ queryKey: STATS_KEY }) refreshes them all after a session ends (P2-05)
// or is edited, added or deleted (P2-07).

export const STATS_KEY = ['stats'] as const

export function useDailyMinutes(range: DateRange | null) {
  return useQuery({
    queryKey: [...STATS_KEY, 'daily', range?.from ?? null, range?.to ?? null],
    queryFn: () => getDailyMinutes(range!),
    // The range usually comes from useToday(); wait for it.
    enabled: range !== null,
  })
}

export function useCourseMinutes(range: DateRange | null) {
  return useQuery({
    queryKey: [...STATS_KEY, 'courses', range?.from ?? null, range?.to ?? null],
    queryFn: () => getCourseMinutes(range!),
    enabled: range !== null,
  })
}

export function useStreak() {
  return useQuery({ queryKey: [...STATS_KEY, 'streak'], queryFn: getStreak })
}

export function useToday() {
  return useQuery({ queryKey: [...STATS_KEY, 'today'], queryFn: getToday })
}
