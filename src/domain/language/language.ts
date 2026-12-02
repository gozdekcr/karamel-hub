export const SUPPORTED_LANGUAGES = ['tr', 'en'] as const
export type Language = (typeof SUPPORTED_LANGUAGES)[number]

/**
 * Picks the UI language from the browser's preferred languages (e.g. `navigator.languages`).
 * The first supported one wins; English is the fallback. After sign-in the language saved
 * in user_settings replaces it (features/settings/SavedLanguage.tsx, P1-13).
 */
export function pickLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0]
    const match = SUPPORTED_LANGUAGES.find((lang) => lang === base)
    if (match) return match
  }
  return 'en'
}
