import { describe, expect, it } from 'vitest'
import { SUMMARY_INTERVAL_MS, summaryDecision } from './liveSummary'

const c = (online: number, members: number, studying: number) => ({ online, members, studying })

describe('summaryDecision (U10)', () => {
  it('nothing when no count changed', () => {
    expect(summaryDecision(c(2, 5, 1), 0, c(2, 5, 1), 60_000)).toEqual({ kind: 'none' })
    expect(summaryDecision(c(2, 5, 1), null, c(2, 5, 1), 0)).toEqual({ kind: 'none' })
  })

  it('each count counts', () => {
    expect(summaryDecision(c(2, 5, 1), null, c(3, 5, 1), 0).kind).toBe('now')
    expect(summaryDecision(c(2, 5, 1), null, c(2, 6, 1), 0).kind).toBe('now')
    expect(summaryDecision(c(2, 5, 1), null, c(2, 5, 2), 0).kind).toBe('now')
  })

  it('the first change is announced at once', () => {
    expect(summaryDecision(c(2, 5, 1), null, c(3, 5, 1), 1_000)).toEqual({ kind: 'now' })
  })

  it('at most once every 30 seconds: a change inside the interval waits for its end', () => {
    expect(summaryDecision(c(2, 5, 1), 10_000, c(3, 5, 1), 25_000)).toEqual({
      kind: 'later',
      at: 10_000 + SUMMARY_INTERVAL_MS,
    })
    expect(summaryDecision(c(2, 5, 1), 10_000, c(3, 5, 1), 10_000 + SUMMARY_INTERVAL_MS - 1).kind).toBe('later')
    expect(summaryDecision(c(2, 5, 1), 10_000, c(3, 5, 1), 10_000 + SUMMARY_INTERVAL_MS)).toEqual({ kind: 'now' })
  })

  it('changes in between are merged: back to the announced counts means nothing to say', () => {
    expect(summaryDecision(c(2, 5, 1), 10_000, c(2, 5, 1), 40_000)).toEqual({ kind: 'none' })
  })
})
