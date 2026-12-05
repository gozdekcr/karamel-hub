import { matchQuery } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { LIVE_KEY, liveKey, myRoomsLiveKey, ROOMS_KEY } from './useRooms'

// Only the query keys are tested: the real client is never loaded, so the test also runs
// without VITE_SUPABASE_* (CI's check job, task 065).
vi.mock('@/data/supabase', () => ({ supabase: {} }))

// The user channel refetches running sessions with invalidateQueries({ queryKey: LIVE_KEY })
// (data/realtime/useUserChannel.ts). The live room cards (P3-09, task 062) rely on that: their
// one query must sit under LIVE_KEY, and never be taken for a room's own query.

const query = (queryKey: readonly unknown[]) =>
  ({ queryKey, queryHash: JSON.stringify(queryKey) }) as unknown as Parameters<typeof matchQuery>[1]

describe('myRoomsLiveKey', () => {
  it('is refetched by a session event, as the room page query is', () => {
    expect(matchQuery({ queryKey: LIVE_KEY }, query(myRoomsLiveKey('a,b')))).toBe(true)
    expect(matchQuery({ queryKey: ROOMS_KEY }, query(myRoomsLiveKey('a,b')))).toBe(true)
  })

  it('is not under any room id', () => {
    const roomId = '00000000-0000-4000-8000-000000000001'
    expect(matchQuery({ queryKey: liveKey(roomId) }, query(myRoomsLiveKey('a,b')))).toBe(false)
  })
})
