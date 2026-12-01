import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { isUsernameAvailable } from '@/data/auth/auth'
import { usernameSchema } from '@/data/auth/authSchemas'

const DEBOUNCE_MS = 400

export type UsernameAvailability = 'idle' | 'checking' | 'available' | 'taken'

/**
 * Live "this username is taken" check for the sign-up form (ADR-0033). Asks the database
 * only for a well-formed name, after the user stops typing for a moment.
 */
export function useUsernameAvailability(raw: string): UsernameAvailability {
  const parsed = usernameSchema.safeParse(raw)
  const candidate = parsed.success ? parsed.data : null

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

  if (candidate === null) return 'idle'
  if (debounced !== candidate || query.isPending) return 'checking'
  if (query.isError) return 'idle' // the sign-up itself still checks the name
  return query.data ? 'available' : 'taken'
}
