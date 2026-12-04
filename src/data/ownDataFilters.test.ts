import { beforeEach, describe, expect, it, vi } from 'vitest'
import { filtersByUser } from '@/data/testing/fakeSupabase'

// Every read of the user's own data carries an explicit user filter: RLS is for security, not
// a filter (task 049). Since P3-01, profiles, sessions and session_pauses are also readable by
// roommates, so a read without the filter would return their rows too.

const fake = await vi.hoisted(async () => {
  const { createFakeSupabase } = await import('@/data/testing/fakeSupabase')
  return createFakeSupabase()
})
vi.mock('@/data/supabase', () => ({ supabase: fake.client }))

const { getActiveSession, hasAnySession } = await import('@/data/timer/timer')
const { getMySettings } = await import('@/data/settings/settings')
const { listCourses, listTasks } = await import('@/data/courses/courses')
const { listMyRooms } = await import('@/data/rooms/rooms')

const callTo = (table: string) => fake.calls.find((call) => call.table === table)

beforeEach(() => fake.reset())

describe('reads of own data filter by user_id', () => {
  it('getActiveSession', async () => {
    await expect(getActiveSession()).resolves.toBeNull()
    expect(filtersByUser(callTo('sessions'))).toBe(true)
  })

  it('hasAnySession', async () => {
    fake.results.set('sessions', { count: 0 })
    await expect(hasAnySession()).resolves.toBe(false)
    expect(filtersByUser(callTo('sessions'))).toBe(true)
  })

  it('getMySettings: the profile (greeting) and the settings', async () => {
    fake.results.set('profiles', { data: { username: 'gozde', display_name: 'Gözde' } })
    fake.results.set('user_settings', {
      data: { language: 'tr', timezone: 'Europe/Istanbul', daily_goal_minutes: null, weekly_goal_minutes: null },
    })
    await expect(getMySettings()).resolves.toMatchObject({ displayName: 'Gözde' })
    expect(filtersByUser(callTo('profiles'))).toBe(true)
    expect(filtersByUser(callTo('user_settings'))).toBe(true)
  })

  it('listCourses and listTasks', async () => {
    fake.results.set('courses', { data: [] })
    fake.results.set('tasks', { data: [] })
    await listCourses()
    await listTasks()
    expect(filtersByUser(callTo('courses'))).toBe(true)
    expect(filtersByUser(callTo('tasks'))).toBe(true)
  })

  it('listMyRooms: own open memberships (roommates rows are readable too, K6)', async () => {
    fake.results.set('room_memberships', { data: [] })
    await expect(listMyRooms()).resolves.toEqual([])
    const call = callTo('room_memberships')
    expect(filtersByUser(call)).toBe(true)
    expect(call?.ops).toContainEqual({ method: 'is', args: ['left_at', null] })
  })

  it('a read without a signed-in user fails before any query', async () => {
    fake.signOut()
    await expect(getActiveSession()).rejects.toThrow('No signed-in user')
    await expect(listCourses()).rejects.toThrow('No signed-in user')
    await expect(listMyRooms()).rejects.toThrow('No signed-in user')
    expect(fake.calls).toHaveLength(0)
  })
})

describe('filtersByUser', () => {
  it('needs eq on user_id with the signed-in id', () => {
    const op = (method: string, ...args: unknown[]) => ({ method, args })
    expect(filtersByUser({ table: 't', ops: [op('select', '*')] })).toBe(false)
    expect(filtersByUser({ table: 't', ops: [op('eq', 'id', 'user-1')] })).toBe(false)
    expect(filtersByUser({ table: 't', ops: [op('eq', 'user_id', 'other')] })).toBe(false)
    expect(filtersByUser({ table: 't', ops: [op('eq', 'user_id', 'user-1')] })).toBe(true)
  })
})
