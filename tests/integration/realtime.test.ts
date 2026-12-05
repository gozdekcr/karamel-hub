import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUsers, type TestUser } from '../localStack.ts'
import { inviteToken, must, rpc } from './rpc.ts'

// P3-04 Realtime (task 053, RT1–RT8) against the local stack: private channels, the
// realtime.messages policies (ADR-0017, ADR-0040) and Postgres Changes under RLS. "Nothing
// arrives" is checked over a quiet window; delivery within a timeout. A refused channel is
// removed at once (ADR-0040, item 5).

// Waits end as soon as the event is there. Under load (e2e running just before) a delivery
// took longer than 5 s (task 060); the "nothing arrives" checks use QUIET_MS instead.
const DELIVERY_MS = 15_000
const QUIET_MS = 3_000
// A refused join answered after about 5 s locally (experiments E1 and E4), so refusals get a
// longer wait than deliveries.
const REFUSAL_MS = 12_000
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type Change = { table: string; type: string; id: string | undefined; ended: boolean }

async function waitFor(check: () => boolean, ms = DELIVERY_MS): Promise<boolean> {
  const until = Date.now() + ms
  while (Date.now() < until) {
    if (check()) return true
    await sleep(50)
  }
  return check()
}

async function authorize(user: TestUser): Promise<void> {
  const { data } = await user.client.auth.getSession()
  await user.client.realtime.setAuth(data.session?.access_token ?? null)
}

/** Subscribes a private channel; resolves with the first status other than CLOSED. */
async function join(
  user: TestUser,
  topic: string,
  setup: (channel: RealtimeChannel) => void,
  presenceKey?: string,
  waitMs = DELIVERY_MS,
): Promise<{ channel: RealtimeChannel; status: string }> {
  const channel = user.client.channel(topic, {
    config: { private: true, ...(presenceKey ? { presence: { key: presenceKey } } : {}) },
  })
  setup(channel)
  const status = await Promise.race([
    new Promise<string>((resolve) => {
      channel.subscribe((s, err) => {
        if (s !== 'CLOSED') resolve(err ? `${s}: ${err.message}` : s)
      })
    }),
    sleep(waitMs).then(() => 'TIMED_OUT'),
  ])
  if (status !== 'SUBSCRIBED') await user.client.removeChannel(channel)
  return { channel, status }
}

const onChanges = (tables: string[], into: Change[], filter?: string) => (channel: RealtimeChannel) => {
  for (const table of tables) {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) },
      (p: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
        // Delete events reach every subscriber, without RLS (SECURITY §2.7): rooms deleted by
        // other suites running at the same time arrive here too (task 060). These tests never
        // delete a row (leaving and removing close the membership with an UPDATE), so a
        // delete event is never theirs.
        if (p.eventType === 'DELETE') return
        const row = p.new as Record<string, unknown>
        into.push({ table, type: p.eventType, id: row.id as string | undefined, ended: Boolean(row.ended_at) })
      },
    )
  }
}

let a: TestUser // starts sessions, writes
let b: TestUser // roommate
let c: TestUser // stranger
let d: TestUser // member who fakes A's presence key (RT8)
let roomId: string

beforeAll(async () => {
  ;[a, b, c, d] = await createUsers(4, 'rt')
  for (const u of [a, b, c, d]) await authorize(u)
  roomId = await must<string>(rpc(a, 'create_room', { p_name: 'Realtime', p_member_limit: 10 }))
  const token = await inviteToken(a, roomId)
  await must(rpc(b, 'join_room', { p_token: token }))
  await must(rpc(d, 'join_room', { p_token: token }))
}, 60_000)

afterAll(async () => {
  for (const u of [a, b, c, d]) await u.client.removeAllChannels()
})

describe('Realtime (P3-04)', () => {
  const bChanges: Change[] = []
  const cChanges: Change[] = []
  let bRoom: RealtimeChannel
  const bMessages: Change[] = []

  it('RT1: a stranger cannot join the room topic or another user\'s topic', async () => {
    expect((await join(c, `room:${roomId}`, (ch) => ch.on('presence', { event: 'sync' }, () => {}), undefined, REFUSAL_MS)).status).toMatch(/^CHANNEL_ERROR: Unauthorized/)
    expect((await join(c, `user:${b.id}`, onChanges(['sessions'], []), undefined, REFUSAL_MS)).status).toMatch(/^CHANNEL_ERROR: Unauthorized/)
    expect((await join(c, `room:${roomId}`, onChanges(['room_messages'], []), undefined, REFUSAL_MS)).status).toMatch(/^CHANNEL_ERROR: Unauthorized/)
  })

  it('RT2: roommates see each other online through Presence', async () => {
    const aRoom = await join(a, `room:${roomId}`, (ch) => ch.on('presence', { event: 'sync' }, () => {}), a.id)
    const bJoin = await join(
      b,
      `room:${roomId}`,
      (ch) => {
        ch.on('presence', { event: 'sync' }, () => {})
        onChanges(['room_messages'], bMessages, `room_id=eq.${roomId}`)(ch)
      },
      b.id,
    )
    expect([aRoom.status, bJoin.status]).toEqual(['SUBSCRIBED', 'SUBSCRIBED'])
    bRoom = bJoin.channel
    await aRoom.channel.track({})
    await bRoom.track({})
    expect(await waitFor(() => a.id in bRoom.presenceState())).toBe(true)
  })

  it('RT8: a member can track another member\'s key (accepted limitation T7, SECURITY §2.6)', async () => {
    // Documents E1 (task 053-v2): policies cannot see the presence key. If this starts failing,
    // Realtime changed: revisit T7.
    const fake = await join(d, `room:${roomId}`, (ch) => ch.on('presence', { event: 'sync' }, () => {}), a.id)
    expect(fake.status).toBe('SUBSCRIBED')
    await fake.channel.track({})
    expect(await waitFor(() => (bRoom.presenceState()[a.id]?.length ?? 0) === 2)).toBe(true)
    await d.client.removeChannel(fake.channel)
  })

  it('RT3: a roommate receives session changes; a stranger receives none', async () => {
    expect((await join(b, `user:${b.id}`, onChanges(['sessions', 'session_pauses', 'room_memberships', 'room_messages'], bChanges))).status).toBe('SUBSCRIBED')
    expect((await join(c, `user:${c.id}`, onChanges(['sessions', 'session_pauses', 'room_messages', 'room_memberships'], cChanges))).status).toBe('SUBSCRIBED')
    await sleep(1_000)
    await must(rpc(a, 'start_session', { p_mode: 'free', p_course_id: null, p_task_id: null }))
    await must(rpc(a, 'pause_session', {}))
    await must(rpc(a, 'resume_session', {}))
    expect(await waitFor(() => bChanges.filter((ch) => ch.table === 'session_pauses').length >= 2)).toBe(true)
    expect(bChanges.map((ch) => `${ch.table}:${ch.type}`)).toEqual([
      'sessions:INSERT',
      'session_pauses:INSERT',
      'session_pauses:UPDATE',
    ])
    await sleep(QUIET_MS)
    expect(cChanges).toEqual([])
  })

  it('RT4: chat reaches members only', async () => {
    const dChanges: Change[] = []
    await must(rpc(d, 'leave_room', { p_room_id: roomId }))
    expect((await join(d, `user:${d.id}`, onChanges(['room_messages'], dChanges))).status).toBe('SUBSCRIBED')
    const { error } = await a.client.from('room_messages').insert({ room_id: roomId, body: 'hello' })
    expect(error).toBeNull()
    expect(await waitFor(() => bMessages.some((m) => m.type === 'INSERT'))).toBe(true)
    await sleep(QUIET_MS)
    expect(cChanges).toEqual([])
    expect(dChanges).toEqual([])
  })

  it('RT5: private tables are not published: Realtime refuses to subscribe to them', async () => {
    // Realtime answers a subscription to an unpublished table with a system error, and the
    // channel's other Postgres Changes stop too (task 053). A published table is accepted.
    async function pgStatus(table: string): Promise<string> {
      let message = 'none'
      const { channel, status } = await join(a, `user:${a.id}`, (ch) => {
        onChanges([table], [])(ch)
        ch.on('system', {}, (p: { status?: string; message?: string }) => {
          if (message === 'none') message = `${p.status}: ${p.message}`
        })
      })
      expect(status).toBe('SUBSCRIBED')
      await waitFor(() => message !== 'none')
      await a.client.removeChannel(channel)
      return message
    }
    expect(await pgStatus('room_messages')).toMatch(/^ok: Subscribed to PostgreSQL/)
    for (const table of ['session_details', 'courses', 'tasks', 'user_settings', 'profiles', 'rooms']) {
      // The table name in the compared object shows which one failed.
      expect({ table, status: await pgStatus(table) }).toEqual({
        table,
        status: expect.stringMatching(/^error: Unable to subscribe to changes/),
      })
    }
  })

  it('RT7: the end of a session reaches the roommate (one-minute policy, R1 (a))', async () => {
    bChanges.length = 0
    await must(rpc(a, 'end_session', {}))
    expect(await waitFor(() => bChanges.some((ch) => ch.table === 'sessions' && ch.type === 'UPDATE' && ch.ended))).toBe(true)
    await sleep(QUIET_MS)
    expect(cChanges).toEqual([])
  })

  it('RT6: a removed member learns of it, is closed out on a new token and receives nothing after', async () => {
    // The user topic is matched exactly (ADR-0040).
    expect((await join(b, `user:${b.id}:m`, onChanges(['sessions'], []), undefined, REFUSAL_MS)).status).toMatch(/^CHANNEL_ERROR: Unauthorized/)
    bChanges.length = 0

    await must(rpc(a, 'remove_member', { p_room_id: roomId, p_user_id: b.id }))
    // K6: B's own closed membership row is still readable, so its update arrives.
    expect(await waitFor(() => bChanges.some((ch) => ch.table === 'room_memberships' && ch.type === 'UPDATE'))).toBe(true)

    // R5 (b): the client refreshes its session; Realtime then closes the room channel.
    const closed = new Promise<boolean>((resolve) => {
      bRoom.on('system', {}, (p: { status?: string }) => {
        if (p.status === 'error') resolve(true)
      })
    })
    const { data } = await b.client.auth.refreshSession()
    await b.client.realtime.setAuth(data.session?.access_token ?? null)
    expect(await Promise.race([closed, sleep(DELIVERY_MS).then(() => false)])).toBe(true)
    await b.client.removeChannel(bRoom) // ADR-0040 item 5: a refused channel is removed
    expect((await join(b, `room:${roomId}`, (ch) => ch.on('presence', { event: 'sync' }, () => {}), b.id, REFUSAL_MS)).status).toMatch(/^CHANNEL_ERROR: Unauthorized/)

    bChanges.length = 0
    await must(rpc(a, 'start_session', { p_mode: 'free', p_course_id: null, p_task_id: null }))
    const { error } = await a.client.from('room_messages').insert({ room_id: roomId, body: 'after removal' })
    expect(error).toBeNull()
    await sleep(QUIET_MS)
    // Nothing reaches B any more: no session row, no chat message (RLS per change).
    expect(bChanges).toEqual([])
    await must(rpc(a, 'end_session', {}))
  })
})
