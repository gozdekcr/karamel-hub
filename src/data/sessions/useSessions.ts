import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { STATS_KEY } from '@/data/stats/useStats'
import { HAS_ANY_SESSION_KEY } from '@/data/timer/useActiveSession'
import { cutPage } from '@/domain/sessions/history'
import type { DateRange } from '@/domain/stats/calendarDate'
import { addManualSession, deleteSession, editSession, getSessions } from './sessions'
import type { SessionInput } from './sessionsSchemas'

// The history list and its writes (P2-07; ADR-0034). The list's key starts with STATS_KEY, so
// the one refresh after a write (or after a session ends, P2-05) reloads it with the charts.

export function useSessionHistory(range: DateRange | null) {
  return useInfiniteQuery({
    queryKey: [...STATS_KEY, 'sessions', range?.from ?? null, range?.to ?? null],
    queryFn: async ({ pageParam }) => cutPage(await getSessions(range!, pageParam)),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextBefore,
    enabled: range !== null,
  })
}

/** After any write: every ['stats'] query (charts, tiles, list) and "has any session". */
function useRefresh() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: STATS_KEY }),
      queryClient.invalidateQueries({ queryKey: HAS_ANY_SESSION_KEY }),
    ])
}

export function useSessionWrites() {
  const refresh = useRefresh()
  const add = useMutation({
    mutationFn: (input: SessionInput) => addManualSession(input),
    onSuccess: refresh,
  })
  const edit = useMutation({
    mutationFn: ([id, input]: [id: string, input: SessionInput]) => editSession(id, input),
    // A session deleted meanwhile (session_not_found) must leave the list too.
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteSession(id),
    // A session that is gone already (another tab) needs the refresh too.
    onSettled: refresh,
  })
  return { add, edit, remove }
}
