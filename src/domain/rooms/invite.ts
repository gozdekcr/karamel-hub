// The invite link /invite/<token> (UI_UX.md §3.2; task 055). The token is 32 random bytes,
// base64url without padding: 43 characters (ADR-0027 item 2). A token that does not look like
// one is never stored or sent. Pure TypeScript (ADR-0002).
//
// A pending invite is kept in the tab's session storage while the user signs in or signs up
// (K12; task 055, S7 (a)): it expires after one hour and is removed once the invite page has
// shown its outcome (S6 (a)).

const INVITE_TOKEN = /^[A-Za-z0-9_-]{43}$/

export const PENDING_INVITE_TTL_MS = 60 * 60 * 1000

export function isInviteToken(value: string): boolean {
  return INVITE_TOKEN.test(value)
}

/** The stored form of a pending invite. */
export function serializePendingInvite(token: string, now: number): string {
  return JSON.stringify({ token, savedAt: now })
}

/**
 * The token of a stored pending invite, or null when there is none, it is malformed, it does
 * not hold a token, or it is older than the TTL (or dated in the future: a changed clock).
 */
export function readPendingInvite(raw: string | null, now: number): string | null {
  if (raw === null) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const { token, savedAt } = value as { token?: unknown; savedAt?: unknown }
  if (typeof token !== 'string' || !isInviteToken(token)) return null
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt)) return null
  const age = now - savedAt
  if (age < 0 || age >= PENDING_INVITE_TTL_MS) return null
  return token
}
