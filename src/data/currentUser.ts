import { supabase } from '@/data/supabase'

// RLS is for security, not a filter (DATABASE.md "Conventions", task 049): since P3-01 a
// user can read roommates' rows too, so every read of the user's own data adds an explicit
// `.eq('user_id', await requireUserId())`.

/** The signed-in user's id; throws when nobody is signed in. */
export async function requireUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  const id = data.session?.user.id
  if (!id) throw new Error('No signed-in user')
  return id
}
