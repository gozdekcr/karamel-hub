// A fake Supabase client for unit tests of `data/` (task 049): it records every query builder
// call per table and answers with a result set per table, so a test can check that a read
// carries an explicit `.eq('user_id', …)` filter (DATABASE.md "Conventions").

export type QueryCall = { table: string; ops: { method: string; args: unknown[] }[] }
export type FakeResult = { data?: unknown; error?: unknown; count?: number | null }

export function createFakeSupabase() {
  const calls: QueryCall[] = []
  const results = new Map<string, FakeResult>()
  let userId: string | null = 'user-1'

  function query(table: string) {
    const call: QueryCall = { table, ops: [] }
    calls.push(call)
    const result = () => ({ data: null, error: null, count: null, ...results.get(table) })
    const builder: Record<string | symbol, unknown> = new Proxy(
      {},
      {
        get(_target, prop) {
          // The builder is awaited like supabase-js's query builders.
          if (prop === 'then') {
            return (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
              Promise.resolve(result()).then(resolve, reject)
          }
          return (...args: unknown[]) => {
            call.ops.push({ method: String(prop), args })
            return builder
          }
        },
      },
    )
    return builder
  }

  const client = {
    from: query,
    auth: {
      getSession: async () => ({
        data: { session: userId ? { user: { id: userId } } : null },
        error: null,
      }),
    },
  }

  return {
    client,
    calls,
    results,
    signOut: () => {
      userId = null
    },
    reset: () => {
      calls.length = 0
      results.clear()
      userId = 'user-1'
    },
  }
}

/** Whether the query filtered with `.eq('user_id', userId)`. */
export function filtersByUser(call: QueryCall | undefined, userId = 'user-1'): boolean {
  return (call?.ops ?? []).some(
    (op) => op.method === 'eq' && op.args[0] === 'user_id' && op.args[1] === userId,
  )
}
