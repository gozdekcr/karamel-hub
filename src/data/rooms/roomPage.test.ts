import { beforeEach, describe, expect, it, vi } from 'vitest'

// The room page's reads name exactly what they want (task 049): roommates' rows are readable
// through RLS, so a missing filter would return more than the page needs.

const fake = await vi.hoisted(async () => {
  const { createFakeSupabase } = await import('@/data/testing/fakeSupabase')
  return createFakeSupabase()
})
vi.mock('@/data/supabase', () => ({ supabase: fake.client }))

const { listLiveSessions, listMessages, listMessagesSince, sendMessage } = await import('./roomPage')

const ELIF = '11111111-1111-4111-8111-111111111111'
const ROOM = '22222222-2222-4222-8222-222222222222'
const MSG = '33333333-3333-4333-8333-333333333333'
const callTo = (table: string) => fake.calls.find((call) => call.table === table)
const ops = (table: string) => callTo(table)?.ops ?? []

beforeEach(() => fake.reset())

describe('listLiveSessions', () => {
  it("only the members' open sessions (a session that ended is readable for a minute)", async () => {
    fake.results.set('sessions', {
      data: [
        {
          id: MSG,
          user_id: ELIF,
          started_at: '2026-12-05T10:00:00+00:00',
          ended_at: null,
          session_pauses: [
            { started_at: '2026-12-05T10:30:00+00:00', ended_at: null },
            { started_at: '2026-12-05T10:10:00+00:00', ended_at: '2026-12-05T10:15:00+00:00' },
          ],
        },
      ],
    })
    const [live] = await listLiveSessions([ELIF])
    expect(ops('sessions')).toContainEqual({ method: 'in', args: ['user_id', [ELIF]] })
    expect(ops('sessions')).toContainEqual({ method: 'is', args: ['ended_at', null] })
    expect(live?.userId).toBe(ELIF)
    // Pauses sorted; no mode, course or task is read.
    expect(live?.session.pauses.map((p) => p.startedAt)).toEqual([
      Date.parse('2026-12-05T10:10:00Z'),
      Date.parse('2026-12-05T10:30:00Z'),
    ])
    const select = ops('sessions').find((op) => op.method === 'select')?.args[0] as string
    expect(select).not.toMatch(/session_details|mode|course|task/)
  })

  it('no members: no query', async () => {
    await expect(listLiveSessions([])).resolves.toEqual([])
    expect(fake.calls).toHaveLength(0)
  })
})

const row = (id: string, at: string) => ({ id, user_id: ELIF, body: 'hi', created_at: at })

describe('listMessages', () => {
  it('the latest page of this room, newest first from the database, returned oldest first', async () => {
    fake.results.set('room_messages', {
      data: [row(MSG, '2026-12-05T10:00:02.000002+00:00'), row(ELIF, '2026-12-05T10:00:01+00:00')],
    })
    const messages = await listMessages(ROOM, null)
    expect(ops('room_messages')).toContainEqual({ method: 'eq', args: ['room_id', ROOM] })
    expect(ops('room_messages')).toContainEqual({ method: 'order', args: ['created_at', { ascending: false }] })
    expect(ops('room_messages')).toContainEqual({ method: 'order', args: ['id', { ascending: false }] })
    expect(ops('room_messages')).toContainEqual({ method: 'limit', args: [50] })
    expect(ops('room_messages').some((op) => op.method === 'or')).toBe(false)
    expect(messages.map((m) => m.id)).toEqual([ELIF, MSG])
    // The raw timestamp is kept for the cursor (microseconds).
    expect(messages[1]?.cursor).toBe('2026-12-05T10:00:02.000002+00:00')
  })

  it('older: keyset on (created_at, id) with the exact timestamp, quoted', async () => {
    fake.results.set('room_messages', { data: [] })
    await listMessages(ROOM, { cursor: '2026-12-05T10:00:02.000002+00:00', id: MSG })
    const or = ops('room_messages').find((op) => op.method === 'or')?.args[0]
    expect(or).toBe(
      `created_at.lt."2026-12-05T10:00:02.000002+00:00",and(created_at.eq."2026-12-05T10:00:02.000002+00:00",id.lt.${MSG})`,
    )
  })
})

describe('listMessagesSince (Q4 (a))', () => {
  it('this room, from the given time on', async () => {
    fake.results.set('room_messages', { data: [] })
    await listMessagesSince(ROOM, Date.parse('2026-12-05T10:00:00Z'))
    expect(ops('room_messages')).toContainEqual({ method: 'eq', args: ['room_id', ROOM] })
    expect(ops('room_messages')).toContainEqual({ method: 'gte', args: ['created_at', '2026-12-05T10:00:00.000Z'] })
  })
})

describe('sendMessage', () => {
  it('sends only the room and the trimmed text (user_id and created_at come from the database)', async () => {
    fake.results.set('room_messages', { data: row(MSG, '2026-12-05T10:00:00+00:00') })
    await sendMessage(ROOM, '  hello  ')
    expect(ops('room_messages')).toContainEqual({ method: 'insert', args: [{ room_id: ROOM, body: 'hello' }] })
  })

  it('refuses an empty or too long text before sending', async () => {
    await expect(sendMessage(ROOM, '   ')).rejects.toThrow(/invalid_message/)
    await expect(sendMessage(ROOM, 'a'.repeat(501))).rejects.toThrow(/invalid_message/)
    expect(fake.calls).toHaveLength(0)
  })
})
