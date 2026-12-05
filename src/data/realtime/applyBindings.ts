import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { filterOf, type Binding } from './bindings'

export type ChangePayload = RealtimePostgresChangesPayload<Record<string, unknown>>

/** Adds the bindings to a channel before it subscribes; the handler gets the binding too. */
export function applyBindings(
  channel: RealtimeChannel,
  bindings: readonly Binding[],
  ids: { userId: string; roomId?: string },
  handler: (binding: Binding, payload: ChangePayload) => void,
): RealtimeChannel {
  let bound = channel
  for (const binding of bindings) {
    const filter = filterOf(binding, ids)
    const spec = { schema: 'public', table: binding.table, event: binding.event, ...(filter ? { filter } : {}) }
    bound = bound.on('postgres_changes', spec, (payload: ChangePayload) => handler(binding, payload))
  }
  return bound
}
