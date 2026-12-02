import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  updateGoals,
  updateLanguage,
  updateProfile,
  updateTimezone,
} from '@/data/settings/settings'
import type { MySettings } from '@/data/settings/settingsSchemas'
import { MY_SETTINGS_KEY as SETTINGS_KEY } from '@/data/settings/useMySettings'
import type { Language } from '@/domain/language/language'

// Writes of the Settings page (ADR-0009). The read is useMySettings in data/settings
// (shared with the Home greeting, ADR-0034); every write refetches it.

function useSettingsWrite<Args extends unknown[]>(write: (...args: Args) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (args: Args) => write(...args),
    onSettled: () => queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }),
  })
}

export function useSettingsWrites() {
  const { i18n } = useTranslation()
  const queryClient = useQueryClient()
  return {
    profile: useSettingsWrite(updateProfile),
    timezone: useSettingsWrite(updateTimezone),
    goals: useSettingsWrite(updateGoals),
    // The UI switches as soon as the database has the new language.
    language: useMutation({
      mutationFn: (language: Language) => updateLanguage(language),
      onSuccess: async (_result, language) => {
        queryClient.setQueryData<MySettings>(SETTINGS_KEY, (current) =>
          current ? { ...current, language } : current,
        )
        await i18n.changeLanguage(language)
      },
      onSettled: () => queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }),
    }),
  }
}
