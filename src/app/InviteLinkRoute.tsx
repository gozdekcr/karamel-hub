import { Navigate, useParams } from 'react-router'
import { clearPendingInvite, savePendingInvite } from '@/data/rooms/pendingInvite'

// /invite/<token> (UI_UX.md §3.2; K12; task 055). Outside both route guards, so the token
// never reaches the guards' `from` state. It is moved into the tab's session storage and the
// address bar is replaced by /invite at once (the history entry is replaced, not added). A
// malformed token is not stored; /invite then shows "invalid". /invite needs a signed-in
// user: a signed-out one signs in or signs up first and comes back to it (RequireGuest).
export function InviteLinkRoute() {
  const { token = '' } = useParams()
  if (!savePendingInvite(token)) clearPendingInvite()
  return <Navigate to="/invite" replace />
}
