import { describe, expect, it } from 'vitest'
import { isInviteToken, PENDING_INVITE_TTL_MS, readPendingInvite, serializePendingInvite } from './invite'

const TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJ-_01234' // 43 base64url characters

describe('isInviteToken', () => {
  it('accepts 43 base64url characters', () => {
    expect(TOKEN).toHaveLength(43)
    expect(isInviteToken(TOKEN)).toBe(true)
  })

  it('refuses other lengths, padding and other characters', () => {
    expect(isInviteToken(TOKEN.slice(1))).toBe(false)
    expect(isInviteToken(`${TOKEN}a`)).toBe(false)
    expect(isInviteToken(`${TOKEN.slice(1)}=`)).toBe(false)
    expect(isInviteToken(`${TOKEN.slice(1)}+`)).toBe(false)
    expect(isInviteToken(`${TOKEN.slice(1)}/`)).toBe(false)
    expect(isInviteToken(`${TOKEN.slice(1)} `)).toBe(false)
    expect(isInviteToken(`x${TOKEN}`.slice(0, 42) + '\n')).toBe(false)
    expect(isInviteToken('')).toBe(false)
  })
})

describe('pending invite', () => {
  const now = 1_800_000_000_000

  it('reads back what was stored', () => {
    expect(readPendingInvite(serializePendingInvite(TOKEN, now), now)).toBe(TOKEN)
  })

  it('expires after one hour, not before', () => {
    const raw = serializePendingInvite(TOKEN, now)
    expect(readPendingInvite(raw, now + PENDING_INVITE_TTL_MS - 1)).toBe(TOKEN)
    expect(readPendingInvite(raw, now + PENDING_INVITE_TTL_MS)).toBeNull()
    expect(PENDING_INVITE_TTL_MS).toBe(60 * 60 * 1000)
  })

  it('refuses an entry dated in the future', () => {
    expect(readPendingInvite(serializePendingInvite(TOKEN, now + 1), now)).toBeNull()
  })

  it('refuses nothing, broken JSON, a malformed token and a missing time', () => {
    expect(readPendingInvite(null, now)).toBeNull()
    expect(readPendingInvite('{', now)).toBeNull()
    expect(readPendingInvite('null', now)).toBeNull()
    expect(readPendingInvite('"text"', now)).toBeNull()
    expect(readPendingInvite(JSON.stringify({ token: 'short', savedAt: now }), now)).toBeNull()
    expect(readPendingInvite(JSON.stringify({ token: TOKEN }), now)).toBeNull()
    expect(readPendingInvite(JSON.stringify({ token: TOKEN, savedAt: 'now' }), now)).toBeNull()
  })
})
