import { execSync } from 'node:child_process'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// The local Supabase stack, for integration and e2e set-up only (task 050, K13). Values come
// from `supabase status`; the service role key never leaves the test process and is never
// used against the hosted project: anything but a loopback URL is refused.

type LocalStack = { url: string; publishableKey: string; serviceRoleKey: string }

let cached: LocalStack | undefined

export function localStack(): LocalStack {
  if (cached) return cached
  // A fixed command, no input from outside (npx needs a shell on Windows).
  const out = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  const env = Object.fromEntries(
    out
      .split(/\r?\n/)
      .map((line) => /^([A-Z_]+)="?([^"]*)"?$/.exec(line))
      .filter((m): m is RegExpExecArray => m !== null)
      .map((m) => [m[1], m[2]]),
  )
  const url = env.API_URL ?? ''
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) {
    throw new Error(`Refusing a non-local Supabase URL: ${url || '(none)'}`)
  }
  if (!env.PUBLISHABLE_KEY || !env.SERVICE_ROLE_KEY) throw new Error('supabase status gave no keys')
  cached = { url, publishableKey: env.PUBLISHABLE_KEY, serviceRoleKey: env.SERVICE_ROLE_KEY }
  return cached
}

export type TestUser = { id: string; email: string; password: string; username: string; client: SupabaseClient }

const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } }

/**
 * New confirmed users through the Auth admin API (no sign-up), each signed in once with its
 * own client. Sign-ins count toward the local limit of 30 per 5 minutes (config.toml), so
 * tests share a few users instead of making many.
 */
export async function createUsers(count: number, prefix = 'it'): Promise<TestUser[]> {
  const { url, publishableKey, serviceRoleKey } = localStack()
  const admin = createClient(url, serviceRoleKey, clientOptions)
  const users: TestUser[] = []
  for (let i = 0; i < count; i += 1) {
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}${i}`
    const username = `${prefix}_${id}`.slice(0, 20)
    const email = `${prefix}-${id}@example.com`
    const password = 'it-pass-123'
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      // English, as the e2e texts; the trigger would fall back to 'tr'.
      user_metadata: { username, language: 'en', timezone: 'UTC' },
    })
    if (created.error) throw created.error
    const client = createClient(url, publishableKey, clientOptions)
    const signedIn = await client.auth.signInWithPassword({ email, password })
    if (signedIn.error) throw signedIn.error
    users.push({ id: created.data.user.id, email, password, username, client })
  }
  return users
}
