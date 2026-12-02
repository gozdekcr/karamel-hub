// When the client fetches its day values again (P2-05, task 038-v2). Today's bounds come from
// SQL (get_today, ADR-0036); at `dayEndsAt` the day is over and Home and Statistics fetch
// get_today, the day values, the streak and the clock offset again. `now` is the server's
// time (the local clock corrected by the server_time() offset).

/** A second after midnight, so the database is surely in the new day. */
export const ROLLOVER_MARGIN_MS = 1_000

/**
 * If the day is already over when this is asked (a refetch that still returned the old day,
 * e.g. because the clock offset was off), try again after a minute instead of at once, so a
 * wrong clock can never cause a loop of requests.
 */
export const ROLLOVER_RETRY_MS = 60_000

/** Milliseconds to wait before fetching the new day. */
export function rolloverDelay(dayEndsAt: number, now: number): number {
  if (now >= dayEndsAt) return ROLLOVER_RETRY_MS
  return dayEndsAt - now + ROLLOVER_MARGIN_MS
}
