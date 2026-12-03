import { describe, expect, it } from 'vitest'
import { ApiError, apiErrorCodeOf, mapApiError, userErrorCodeOf } from './apiErrors'

describe('mapApiError', () => {
  it('maps the codes the timer functions raise', () => {
    expect(mapApiError({ code: 'P0001', message: 'session_already_active' })).toBe(
      'session_already_active',
    )
    expect(mapApiError({ code: 'P0001', message: 'invalid_pause_time' })).toBe('invalid_pause_time')
    expect(mapApiError({ code: 'P0001', message: 'no_active_session' })).toBe('no_active_session')
  })

  it('maps the codes of the session edit and history functions', () => {
    for (const code of [
      'session_not_found',
      'session_active',
      'invalid_session_time',
      'session_in_future',
      'session_overlap',
      'task_course_mismatch',
      'invalid_local_time',
    ]) {
      expect(mapApiError({ code: 'P0001', message: code })).toBe(code)
    }
  })

  it('maps the codes of the room functions (P3-01, P3-02, P3-03)', () => {
    for (const code of [
      'room_creator_not_owner',
      'invalid_room_name',
      'invalid_member_limit',
      'room_limit_reached',
      'invite_invalid',
      'room_full',
      'not_room_member',
      'not_room_owner',
      'new_creator_required',
      'new_creator_invalid',
      'not_room_creator',
      'invalid_role',
      'target_is_self',
      'member_not_found',
      'creator_protected',
      'creator_must_hand_over',
      'member_limit_below_count',
    ]) {
      expect(mapApiError({ code: 'P0001', message: code })).toBe(code)
    }
  })

  it('treats an unknown message or another SQLSTATE as unknown', () => {
    expect(mapApiError({ code: 'P0001', message: 'something else' })).toBe('unknown')
    // A raw exclusion violation is not the mapped overlap code.
    expect(mapApiError({ code: '23P01', message: 'session_overlap' })).toBe('unknown')
    expect(mapApiError({})).toBe('unknown')
  })
})

describe('apiErrorCodeOf', () => {
  it('reads the code of an ApiError and treats anything else as unknown', () => {
    expect(apiErrorCodeOf(new ApiError('not_paused'))).toBe('not_paused')
    expect(apiErrorCodeOf(new Error('network'))).toBe('unknown')
  })
})

describe('userErrorCodeOf', () => {
  it('keeps the codes a user can act on', () => {
    expect(userErrorCodeOf(new ApiError('session_overlap'))).toBe('session_overlap')
    expect(userErrorCodeOf(new ApiError('task_course_mismatch'))).toBe('task_course_mismatch')
    expect(userErrorCodeOf(new ApiError('invalid_local_time'))).toBe('invalid_local_time')
  })

  it('gives null for programming errors and anything that is not an ApiError', () => {
    expect(userErrorCodeOf(new ApiError('invalid_mode'))).toBeNull()
    expect(userErrorCodeOf(new ApiError('unknown'))).toBeNull()
    expect(userErrorCodeOf(new Error('network'))).toBeNull()
  })
})
