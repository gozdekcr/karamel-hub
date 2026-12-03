import { beforeAll, describe, expect, it } from 'vitest'
import { createUsers, type TestUser } from '../localStack.ts'

// P3-02 races (task 050, P5): calls fired at once through the API against the local stack.
// The locks (the caller's profiles row, then the rooms row) must make the outcome exact.
// Races are probabilistic: each scenario runs several rounds; the mutation check of task 050
// widened the window with pg_sleep to show that the tests fail without the locks.

type RpcResult = { data: unknown; error: { code?: string; message: string } | null }

const rpc = (user: TestUser, fn: string, args: Record<string, unknown>) =>
  user.client.rpc(fn, args) as unknown as Promise<RpcResult>

async function must<T>(call: Promise<RpcResult>): Promise<T> {
  const { data, error } = await call
  if (error) throw new Error(`${error.code}: ${error.message}`)
  return data as T
}

const errorCodes = (results: RpcResult[]) =>
  results.filter((r) => r.error).map((r) => r.error?.message)

async function inviteToken(owner: TestUser, roomId: string): Promise<string> {
  const { data, error } = await owner.client.from('rooms').select('invite_token').eq('id', roomId).single()
  if (error) throw error
  return (data as { invite_token: string }).invite_token
}

async function openMemberIds(member: TestUser, roomId: string): Promise<string[]> {
  const { data, error } = await member.client
    .from('room_memberships')
    .select('user_id')
    .eq('room_id', roomId)
    .is('left_at', null)
  if (error) throw error
  return (data as { user_id: string }[]).map((row) => row.user_id)
}

let users: TestUser[]
beforeAll(async () => {
  users = await createUsers(8)
}, 60_000)

describe('room races (P3-02)', () => {
  it('member limit: six joins at once into two free places, ten rounds', async () => {
    const [owner, ...rest] = users
    const joiners = rest.slice(0, 6)
    for (let round = 0; round < 10; round += 1) {
      const roomId = await must<string>(rpc(owner, 'create_room', { p_name: `Race ${round}`, p_member_limit: 3 }))
      const token = await inviteToken(owner, roomId)
      const results = await Promise.all(joiners.map((u) => rpc(u, 'join_room', { p_token: token })))
      const joined = joiners.filter((_, i) => !results[i].error)
      expect(joined).toHaveLength(2)
      expect(errorCodes(results)).toEqual(Array(4).fill('room_full'))
      expect(await openMemberIds(owner, roomId)).toHaveLength(3)
      for (const u of joined) await must(rpc(u, 'leave_room', { p_room_id: roomId }))
      expect(await must<string>(rpc(owner, 'leave_room', { p_room_id: roomId }))).toBe('room_deleted')
    }
  })

  it('10-room limit: three joins and two creates at once by a user in 9 rooms, five rounds', async () => {
    const owner = users[0]
    const limited = users[7]
    for (let round = 0; round < 5; round += 1) {
      const mine: string[] = []
      for (let i = 0; i < 9; i += 1) {
        mine.push(await must<string>(rpc(limited, 'create_room', { p_name: `Mine ${i}`, p_member_limit: 5 })))
      }
      const targets: string[] = []
      for (let i = 0; i < 3; i += 1) {
        targets.push(await must<string>(rpc(owner, 'create_room', { p_name: `Target ${i}`, p_member_limit: 5 })))
      }
      const tokens = await Promise.all(targets.map((id) => inviteToken(owner, id)))
      const results = await Promise.all([
        ...tokens.map((t) => rpc(limited, 'join_room', { p_token: t })),
        rpc(limited, 'create_room', { p_name: 'Extra A', p_member_limit: 5 }),
        rpc(limited, 'create_room', { p_name: 'Extra B', p_member_limit: 5 }),
      ])
      expect(results.filter((r) => !r.error)).toHaveLength(1)
      expect(errorCodes(results)).toEqual(Array(4).fill('room_limit_reached'))

      // Clean-up: the limited user leaves everything (last member: the room is deleted).
      const { data: open } = await limited.client
        .from('room_memberships')
        .select('room_id')
        .eq('user_id', limited.id)
        .is('left_at', null)
      const openRooms = (open as { room_id: string }[]).map((r) => r.room_id)
      expect(openRooms).toHaveLength(10)
      for (const roomId of openRooms) await must(rpc(limited, 'leave_room', { p_room_id: roomId }))
      for (const roomId of targets) await must(rpc(owner, 'leave_room', { p_room_id: roomId }))
      expect(mine).toHaveLength(9)
    }
  })

  it('the last two members leave at once: never a room without members, ten rounds', async () => {
    const [, a, b] = users
    for (let round = 0; round < 10; round += 1) {
      const roomId = await must<string>(rpc(a, 'create_room', { p_name: `Pair ${round}`, p_member_limit: 2 }))
      await must(rpc(b, 'join_room', { p_token: await inviteToken(a, roomId) }))
      // A (creator) leaves naming B while B leaves.
      const [ra, rb] = await Promise.all([
        rpc(a, 'leave_room', { p_room_id: roomId, p_new_creator_id: b.id }),
        rpc(b, 'leave_room', { p_room_id: roomId }),
      ])
      // Serialized by the room lock: either A went first (A left, B was last: deleted), or B
      // went first (B left, A is last and named a successor: refused, A stays alone).
      const outcome = [ra.error?.message ?? ra.data, rb.error?.message ?? rb.data]
      expect([
        ['left', 'room_deleted'],
        ['new_creator_invalid', 'left'],
      ]).toContainEqual(outcome)
      // When A was refused, A stays as the only member and can then leave (deleting the room).
      const aRefused = outcome[0] === 'new_creator_invalid'
      const remaining = aRefused ? await openMemberIds(a, roomId) : []
      expect(remaining).toEqual(aRefused ? [a.id] : [])
      const last = aRefused ? await must<string>(rpc(a, 'leave_room', { p_room_id: roomId })) : 'room_deleted'
      expect(last).toBe('room_deleted')
    }
  })

  it('join and regenerate at once: afterwards the old token never works, ten rounds', async () => {
    const [owner, , , , joiner, stranger] = users
    for (let round = 0; round < 10; round += 1) {
      const roomId = await must<string>(rpc(owner, 'create_room', { p_name: `Regen ${round}`, p_member_limit: 5 }))
      const oldToken = await inviteToken(owner, roomId)
      const [join, regen] = await Promise.all([
        rpc(joiner, 'join_room', { p_token: oldToken }),
        rpc(owner, 'regenerate_invite_link', { p_room_id: roomId }),
      ])
      expect(regen.error).toBeNull()
      // The join saw either the old row (and joined) or the new one (invite_invalid).
      expect(join.error === null || join.error.message === 'invite_invalid').toBe(true)
      const late = await rpc(stranger, 'join_room', { p_token: oldToken })
      expect(late.error?.message).toBe('invite_invalid')
      const fresh = await rpc(stranger, 'get_invite_room_name', { p_token: regen.data as string })
      expect(fresh.error).toBeNull()
      if (!join.error) await must(rpc(joiner, 'leave_room', { p_room_id: roomId }))
      expect(await must<string>(rpc(owner, 'leave_room', { p_room_id: roomId }))).toBe('room_deleted')
    }
  })
})
