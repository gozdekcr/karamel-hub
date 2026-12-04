import { isInviteToken, readPendingInvite, serializePendingInvite } from '@/domain/rooms/invite'

// The pending invite in the tab's session storage (K12; task 055): it survives sign-in and
// sign-up in this tab, never reaches the address bar or another tab, and ends with the tab,
// after one hour, or once the invite page has shown its outcome. Session storage can be
// unavailable (blocked storage): then the invite is simply not kept.

const KEY = 'karamel.pendingInvite'

function storage(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

/** Stores a well-formed token; returns false for anything else (nothing is stored). */
export function savePendingInvite(token: string, now = Date.now()): boolean {
  if (!isInviteToken(token)) return false
  try {
    storage()?.setItem(KEY, serializePendingInvite(token, now))
  } catch {
    // Quota or blocked storage: the user opens the link again after signing in.
  }
  return true
}

/** The pending token, or null; an expired or malformed entry is removed. */
export function pendingInvite(now = Date.now()): string | null {
  const store = storage()
  const raw = store?.getItem(KEY) ?? null
  const token = readPendingInvite(raw, now)
  if (token === null && raw !== null) store?.removeItem(KEY)
  return token
}

export function clearPendingInvite(): void {
  storage()?.removeItem(KEY)
}
