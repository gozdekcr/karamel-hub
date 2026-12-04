import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'

// The signed-in session for the route guards (auth.tsx). undefined = not known yet (first
// render), null = signed out.
export const SessionContext = createContext<Session | null | undefined>(undefined)

/** The signed-in user's id, or null (signed out or not known yet). */
export function useSessionUserId(): string | null {
  return useContext(SessionContext)?.user.id ?? null
}
