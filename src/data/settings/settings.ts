import { requireUserId } from '@/data/currentUser'
import { supabase } from '@/data/supabase'
import type { Language } from '@/domain/language/language'
import { mapSettingsError, SettingsError, type DatabaseErrorLike } from './settingsErrors'
import { mySettingsSchema, type Goals, type MySettings } from './settingsSchemas'

// The signed-in user's profile (username, display name) and private settings (language,
// timezone, goals). Both reads filter by the user's id: profiles are also readable by
// roommates (P3-01), and RLS is for security, not a filter (task 049). The column grants of
// P1-04 allow updating only these columns. Rows exist from sign-up (trigger).

function fail(error: DatabaseErrorLike): never {
  throw new SettingsError(mapSettingsError(error))
}

export async function getMySettings(): Promise<MySettings> {
  const userId = await requireUserId()
  const [profile, settings] = await Promise.all([
    supabase.from('profiles').select('username, display_name').eq('user_id', userId).single(),
    supabase
      .from('user_settings')
      .select('language, timezone, daily_goal_minutes, weekly_goal_minutes')
      .eq('user_id', userId)
      .single(),
  ])
  if (profile.error) throw profile.error
  if (settings.error) throw settings.error
  return mySettingsSchema.parse({
    username: profile.data.username,
    displayName: profile.data.display_name,
    language: settings.data.language,
    timezone: settings.data.timezone,
    dailyGoalMinutes: settings.data.daily_goal_minutes,
    weeklyGoalMinutes: settings.data.weekly_goal_minutes,
  })
}

/** Saves both goals in minutes; null clears a goal (P2-03). Already checked with Zod. */
export async function updateGoals(goals: Goals): Promise<void> {
  const { error } = await supabase
    .from('user_settings')
    .update({ daily_goal_minutes: goals.daily, weekly_goal_minutes: goals.weekly })
    .eq('user_id', await currentUserId())
  if (error) fail(error)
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
