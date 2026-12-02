// Server-time offset (ADR-0003; DATABASE.md §7: "the client corrects its clock with the
// server time"). The browser's clock can be minutes off; elapsed time must use the server's
// clock, because started_at and the pauses are server times.
//
// A sample is one request that returned a server timestamp, with the local times when it
// was sent and when the answer arrived. Like NTP, the server time is assumed to belong to
// the middle of the round trip, so the error is at most half the round trip. The samples come
// from the server_time() function (data/timer/timer.ts, P1-12).

export type ClockSample = {
  /** Local Date.now() when the request was sent. */
  sentAt: number
  /** Local Date.now() when the answer arrived. */
  receivedAt: number
  /** The server's time in the answer (epoch ms). */
  serverTime: number
}

/** server time − local time, from one sample. Add it to Date.now() to get server time. */
export function offsetFromSample(sample: ClockSample): number {
  return sample.serverTime - (sample.sentAt + sample.receivedAt) / 2
}

/**
 * The offset from the sample with the shortest round trip (the least uncertain one), or 0
 * when there is no usable sample. Samples whose answer arrived before they were sent (the
 * local clock jumped) are ignored.
 */
export function bestOffset(samples: readonly ClockSample[]): number {
  let best: ClockSample | undefined
  for (const sample of samples) {
    const roundTrip = sample.receivedAt - sample.sentAt
    if (roundTrip < 0) continue
    if (!best || roundTrip < best.receivedAt - best.sentAt) best = sample
  }
  return best ? offsetFromSample(best) : 0
}

/** The server's "now" from the local clock and the offset. */
export function serverNow(localNow: number, offset: number): number {
  return localNow + offset
}
