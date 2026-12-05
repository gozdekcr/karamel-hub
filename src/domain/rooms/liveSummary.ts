import type { SummaryCounts } from './memberStatus'

// When the room page announces its live summary (U10; UI_UX.md §2.6, report 047 §3.1): only
// when a count changed since the last announcement, and at most once every 30 seconds.
// Changes in between are merged: when the wait is over, the counts of that moment are
// announced, and nothing if they are back to the announced ones. Pure (ADR-0002); the page
// keeps the state and the timer.

export const SUMMARY_INTERVAL_MS = 30_000

export type SummaryDecision = { kind: 'none' } | { kind: 'now' } | { kind: 'later'; at: number }

export function sameCounts(a: SummaryCounts, b: SummaryCounts): boolean {
  return a.online === b.online && a.members === b.members && a.studying === b.studying
}

/**
 * @param announced the counts last announced (or shown when the page loaded)
 * @param lastAt when the last announcement was made; null if none yet
 */
export function summaryDecision(
  announced: SummaryCounts,
  lastAt: number | null,
  current: SummaryCounts,
  now: number,
): SummaryDecision {
  if (sameCounts(announced, current)) return { kind: 'none' }
  if (lastAt === null || now - lastAt >= SUMMARY_INTERVAL_MS) return { kind: 'now' }
  return { kind: 'later', at: lastAt + SUMMARY_INTERVAL_MS }
}
