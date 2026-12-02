import { useQuery } from '@tanstack/react-query'
import { getMySettings } from './settings'

// The signed-in user's profile and settings rows, shared by Settings, the Home greeting and
// the saved-language switch. A TanStack Query hook in data/ (ADR-0034).

export const MY_SETTINGS_KEY = ['settings', 'me'] as const

export function useMySettings() {
  return useQuery({ queryKey: MY_SETTINGS_KEY, queryFn: getMySettings })
}
