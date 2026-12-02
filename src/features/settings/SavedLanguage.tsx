import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useMySettings } from '@/data/settings/useMySettings'

/**
 * The saved language wins over the browser's after sign-in (CURRENT_STATE "Timezone and
 * language"; domain/language: "a saved user setting replaces this", P1-13). Mounted once in
 * the app layout; renders nothing.
 */
export function SavedLanguage() {
  const { i18n } = useTranslation()
  const { data } = useMySettings()
  const saved = data?.language
  useEffect(() => {
    if (saved && i18n.resolvedLanguage !== saved) void i18n.changeLanguage(saved)
  }, [saved, i18n])
  return null
}
