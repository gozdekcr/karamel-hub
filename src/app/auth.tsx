import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { supabase } from '@/data/supabase'

// The signed-in session for the route guards. undefined = not known yet (first render),
// null = signed out. supabase-js keeps the session in localStorage and refreshes the
// 1-hour access token itself (ADR-0027 item 5).
const SessionContext = createContext<Session | null | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    // onAuthStateChange also reports the stored session first (INITIAL_SESSION).
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  return <SessionContext value={session}>{children}</SessionContext>
}

/** Pages for signed-in users. Others go to sign-in and come back here afterwards. */
export function RequireAuth() {
  const session = useContext(SessionContext)
  const location = useLocation()
  if (session === undefined) return null
  if (!session) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />
  return <Outlet />
}

/** Sign-in and sign-up: a signed-in user goes to the page they came for, or Home. */
export function RequireGuest() {
  const session = useContext(SessionContext)
  const location = useLocation()
  if (session === undefined) return null
  if (session) {
    const from = (location.state as { from?: unknown } | null)?.from
    return <Navigate to={typeof from === 'string' ? from : '/'} replace />
  }
  return <Outlet />
}
