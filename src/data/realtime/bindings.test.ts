import { describe, expect, it } from 'vitest'
import { filterOf, PUBLISHED_TABLES, ROOM_CHANNEL_BINDINGS, USER_CHANNEL_BINDINGS } from './bindings'

// The channel rules of task 053 and the quota decision of task 057 (DATABASE.md §6).

const all = [...USER_CHANNEL_BINDINGS, ...ROOM_CHANNEL_BINDINGS]

describe('Realtime bindings', () => {
  it('only published tables (an unpublished one stops the whole channel)', () => {
    for (const binding of all) expect(PUBLISHED_TABLES).toContain(binding.table)
  })

  it('DELETE only on room_memberships, on the user channel (quota, SECURITY.md §2.7)', () => {
    const deletes = all.filter((b) => b.event === 'DELETE')
    expect(deletes).toEqual([{ table: 'room_memberships', event: 'DELETE', filter: null }])
    expect(USER_CHANNEL_BINDINGS).toContainEqual(deletes[0])
  })

  it('sessions and session_pauses: INSERT and UPDATE, unfiltered (no room_id, RLS decides)', () => {
    const sessions = USER_CHANNEL_BINDINGS.filter((b) => b.table === 'sessions' || b.table === 'session_pauses')
    expect(sessions).toEqual([
      { table: 'sessions', event: 'INSERT', filter: null },
      { table: 'sessions', event: 'UPDATE', filter: null },
      { table: 'session_pauses', event: 'INSERT', filter: null },
      { table: 'session_pauses', event: 'UPDATE', filter: null },
    ])
    expect(ROOM_CHANNEL_BINDINGS.some((b) => b.table === 'sessions' || b.table === 'session_pauses')).toBe(false)
  })

  it('the room channel: chat and memberships of that room only', () => {
    expect(ROOM_CHANNEL_BINDINGS.every((b) => b.filter === 'room')).toBe(true)
    expect(ROOM_CHANNEL_BINDINGS.map((b) => `${b.table} ${b.event}`)).toEqual([
      'room_messages INSERT',
      'room_memberships INSERT',
      'room_memberships UPDATE',
    ])
  })

  it('filter strings', () => {
    const ids = { userId: 'u1', roomId: 'r1' }
    expect(filterOf({ table: 'room_memberships', event: 'INSERT', filter: 'user' }, ids)).toBe('user_id=eq.u1')
    expect(filterOf({ table: 'room_messages', event: 'INSERT', filter: 'room' }, ids)).toBe('room_id=eq.r1')
    expect(filterOf({ table: 'sessions', event: 'INSERT', filter: null }, ids)).toBeUndefined()
    expect(() => filterOf({ table: 'room_messages', event: 'INSERT', filter: 'room' }, { userId: 'u1' })).toThrow('room binding without a room id')
  })
})
