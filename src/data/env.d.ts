/// <reference types="vite/client" />

// The only two values that reach the browser (.env.example; SECURITY.md K1, K2).
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
