import { createClient } from '@supabase/supabase-js'

// One Supabase client for the whole app (ARCHITECTURE.md §5). Only the project URL and the
// publishable key are used in the browser (ADR-0027 item 8).
const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !publishableKey) {
  throw new Error(
    'VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set (copy .env.example to .env.local).',
  )
}

export const supabase = createClient(url, publishableKey)
