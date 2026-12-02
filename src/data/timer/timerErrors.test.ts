import { describe, expect, it } from 'vitest'
import { mapTimerError, TimerError, timerErrorCodeOf } from './timerErrors'

describe('mapTimerError', () => {
  it('maps the codes the timer functions raise', () => {
    expect(mapTimerError({ code: 'P0001', message: 'session_already_active' })).toBe(
      'session_already_active',
    )
    expect(mapTimerError({ code: 'P0001', message: 'invalid_pause_time' })).toBe('invalid_pause_time')
    expect(mapTimerError({ code: 'P0001', message: 'no_active_session' })).toBe('no_active_session')
  })

  it('treats an unknown message or another SQLSTATE as unknown', () => {
    expect(mapTimerError({ code: 'P0001', message: 'something else' })).toBe('unknown')
    expect(mapTimerError({ code: '23P01', message: 'session_already_active' })).toBe('unknown')
    expect(mapTimerError({})).toBe('unknown')
  })
})

describe('timerErrorCodeOf', () => {
  it('reads the code of a TimerError and treats anything else as unknown', () => {
    expect(timerErrorCodeOf(new TimerError('not_paused'))).toBe('not_paused')
    expect(timerErrorCodeOf(new Error('network'))).toBe('unknown')
  })
})
