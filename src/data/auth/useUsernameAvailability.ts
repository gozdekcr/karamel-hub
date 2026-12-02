import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { isUsernameAvailable } from './auth'
import { usernameSchema } from './authSchemas'

// Live username availability check (ADR-0033), shared by the sign-up form and Settings.
// A TanStack Query hook in data/ (ADR-0034): no component, no feature import.

const DEBOUNCE_MS = 400

/** 'current': the name is the user's own current username (Settings only). */
export type UsernameAvailability = 'idle' | 'current' | 'checking' | 'available' | 'taken'

/**
 * Asks the database only for a well-formed name, after the user stops typing for a moment.
 * With `current` (Settings), the user's own username is 'current', not 'taken':
 * is_username_available answers false for a name that is in use, the user's own included.
 * The final check is the save itself (sign-up trigger, profiles unique index).
 */
export function useUsernameAvailability(raw: string, current?: string): UsernameAvailability {
  const parsed = usernameSchema.safeParse(raw)
  const isCurrent = parsed.success && current !== undefined && parsed.data === current
  const candidate = parsed.success && !isCurrent ? parsed.data : null

  const [debounced, setDebounced] = useState<string | null>(candidate)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(candidate), DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [candidate])

  const query = useQuery({
    queryKey: ['auth', 'usernameAvailable', debounced],
    queryFn: () => isUsernameAvailable(debounced ?? ''),
    enabled: debounced !== null,
    staleTime: 10_000,
    retry: false,
  })

  if (isCurrent) return 'current'
  if (candidate === null) return 'idle'
  if (debounced !== candidate || query.isPending) return 'checking'
  if (query.isError) return 'idle'
  return query.data ? 'available' : 'taken'
}
