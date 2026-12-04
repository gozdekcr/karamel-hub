import type { TimerSession } from '@/domain/timer/elapsed'

// Room shared time (ADR-0005, ADR-0039): wall-clock time with at least two people studying.
// The same definition is in SQL (private.shared_ranges, task 054); both are checked against
// tests/shared-cases/room-shared-time.json (ADR-0024 exception, ADR-0029). Pure TypeScript
// (ADR-0002); times are epoch milliseconds.

/** A half-open span [start, end) in epoch ms. */
export type Span = { start: number; end: number }

/**
 * The studying parts of one session inside [from, to): the session minus its pauses. An
 * open session or pause ends at `to`. Spans are sorted and do not overlap.
 */
export function studySpans(session: TimerSession, from: number, to: number): Span[] {
  const start = Math.max(session.startedAt, from)
  const end = Math.min(session.endedAt ?? to, to)
  if (end <= start) return []
  const pauses = session.pauses
    .map((p) => ({ start: Math.max(p.startedAt, start), end: Math.min(p.endedAt ?? end, end) }))
    .filter((p) => p.end > p.start)
    .sort((a, b) => a.start - b.start)
  const spans: Span[] = []
  let cursor = start
  for (const pause of pauses) {
    if (pause.start > cursor) spans.push({ start: cursor, end: pause.start })
    cursor = Math.max(cursor, pause.end)
  }
  if (end > cursor) spans.push({ start: cursor, end })
  return spans
}

/**
 * Milliseconds during which at least two of the given people were studying. Each entry is
 * one person's spans; a person never counts twice, even if their spans touch or overlap.
 * Sweep-line over the start and end points.
 */
export function sharedMs(people: readonly (readonly Span[])[]): number {
  const events: { at: number; delta: number }[] = []
  for (const spans of people) {
    for (const span of mergeSpans(spans)) {
      events.push({ at: span.start, delta: 1 }, { at: span.end, delta: -1 })
    }
  }
  // The order of events at one instant does not matter: a zero-length overlap adds nothing,
  // so touching spans never count as shared (shared case "touching ends").
  events.sort((a, b) => a.at - b.at)
  let active = 0
  let since = 0
  let total = 0
  for (const event of events) {
    if (active >= 2) total += event.at - since
    active += event.delta
    since = event.at
  }
  return total
}

/** One person's spans merged into sorted, non-overlapping spans. */
function mergeSpans(spans: readonly Span[]): Span[] {
  const sorted = spans.filter((s) => s.end > s.start).sort((a, b) => a.start - b.start)
  const merged: Span[] = []
  for (const span of sorted) {
    const last = merged.at(-1)
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end)
    else merged.push({ ...span })
  }
  return merged
}
