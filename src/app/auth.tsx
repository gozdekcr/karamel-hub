import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { pendingInvite } from '@/data/rooms/pendingInvite'
import { supabase } from '@/data/supabase'
import { SessionContext } from '@/app/sessionContext'

// The signed-in session for the route guards (SessionContext). supabase-js keeps the session
// in localStorage and refreshes the 1-hour access token itself (ADR-0027 item 5).

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const queryClient = useQueryClient()

  useEffect(() => {
    let userId: string | null | undefined // undefined: not known yet
    // onAuthStateChange also reports the stored session first (INITIAL_SESSION).
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      const nextId = next?.user.id ?? null
      // Signed out, or another user (also signed in from another tab): nothing of the
      // previous account may show, not even for one frame (task 056). Query keys do not
      // carry the user, so the whole cache goes, before the new session is rendered; the
      // previous user's Realtime channels close too. Not awaited: no Supabase call may be
      // awaited inside this callback (it runs under the auth lock).
      if (userId !== undefined && nextId !== userId) {
        queryClient.clear()
        void supabase.removeAllChannels()
      }
      userId = nextId
      setSession(next)
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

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

/**
 * Sign-in and sign-up: a signed-in user goes to the page they came for, or Home. A pending
 * invite of this tab comes first, also after switching between sign-in and sign-up, which
 * drops the router state (task 055, K12).
 */
export function RequireGuest() {
  const session = useContext(SessionContext)
  const location = useLocation()
  if (session === undefined) return null
  if (session) {
    if (pendingInvite() !== null) return <Navigate to="/invite" replace />
    const from = (location.state as { from?: unknown } | null)?.from
    return <Navigate to={typeof from === 'string' ? from : '/'} replace />
  }
  return <Outlet />
}
