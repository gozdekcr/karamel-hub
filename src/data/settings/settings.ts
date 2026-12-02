import { supabase } from '@/data/supabase'
import type { Language } from '@/domain/language/language'
import { mapSettingsError, SettingsError, type DatabaseErrorLike } from './settingsErrors'
import { mySettingsSchema, type MySettings } from './settingsSchemas'

// The signed-in user's profile (username, display name) and private settings (language,
// timezone). RLS limits both tables to the user's own row; the column grants of P1-04 allow
// updating only these columns (and the goals, Phase 2). Rows exist from sign-up (trigger).

function fail(error: DatabaseErrorLike): never {
  throw new SettingsError(mapSettingsError(error))
}

export async function getMySettings(): Promise<MySettings> {
  const [profile, settings] = await Promise.all([
    supabase.from('profiles').select('username, display_name').single(),
    supabase.from('user_settings').select('language, timezone').single(),
  ])
  if (profile.error) throw profile.error
  if (settings.error) throw settings.error
  return mySettingsSchema.parse({
    username: profile.data.username,
    displayName: profile.data.display_name,
    language: settings.data.language,
    timezone: settings.data.timezone,
  })
}

async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (error || !id) throw new SettingsError('unknown')
  return id
}

/** Changes the username and/or the display name; inputs are already checked with Zod. */
export async function updateProfile(changes: {
  username?: string
  displayName?: string
}): Promise<void> {
  const row: { username?: string; display_name?: string } = {}
  if (changes.username !== undefined) row.username = changes.username
  if (changes.displayName !== undefined) row.display_name = changes.displayName
  if (Object.keys(row).length === 0) return
  const { error } = await supabase.from('profiles').update(row).eq('user_id', await currentUserId())
  if (error) fail(error)
}

export async function updateLanguage(language: Language): Promise<void> {
  const { error } = await supabase
    .from('user_settings')
    .update({ language })
    .eq('user_id', await currentUserId())
  if (error) fail(error)
}

export async function updateTimezone(timezone: string): Promise<void> {
  const { error } = await supabase
    .from('user_settings')
    .update({ timezone })
    .eq('user_id', await currentUserId())
  if (error) fail(error)
}
