import { describe, expect, it } from 'vitest'
import { sessionEffect } from './sessionChanges'

const known = new Set(['me', 'elif'])

describe('sessionEffect (R6: an event only triggers a refetch)', () => {
  it("a roommate's session starts: the running sessions", () => {
    expect(sessionEffect({ table: 'sessions', eventType: 'INSERT', new: { user_id: 'elif', ended_at: null } }, known)).toEqual({
      live: true,
      stats: false,
    })
  })

  it('a pause starts or ends: the running sessions only', () => {
    for (const eventType of ['INSERT', 'UPDATE'] as const) {
      expect(sessionEffect({ table: 'session_pauses', eventType, new: { user_id: 'elif', ended_at: 'x' } }, known)).toEqual({
        live: true,
        stats: false,
      })
    }
  })

  it('a session ends: the running sessions and the statistics (it moves into SQL)', () => {
    expect(
      sessionEffect({ table: 'sessions', eventType: 'UPDATE', new: { user_id: 'elif', ended_at: '2026-12-05T10:00:00Z' } }, known),
    ).toEqual({ live: true, stats: true })
  })

  it('own rows count too (the room page shows the viewer)', () => {
    expect(sessionEffect({ table: 'sessions', eventType: 'INSERT', new: { user_id: 'me', ended_at: null } }, known).live).toBe(true)
  })

  it('someone outside the rooms held (a roommate from a room not loaded) is ignored', () => {
    expect(sessionEffect({ table: 'sessions', eventType: 'UPDATE', new: { user_id: 'mert', ended_at: 'x' } }, known)).toEqual({
      live: false,
      stats: false,
    })
  })

  it('a payload without a user is ignored', () => {
    expect(sessionEffect({ table: 'sessions', eventType: 'DELETE', new: {} }, known)).toEqual({ live: false, stats: false })
  })
})
