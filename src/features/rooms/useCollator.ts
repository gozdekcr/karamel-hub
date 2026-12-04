import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/** Compares names in the UI language (rooms by name, U7; members by display name, K4). */
export function useNameCompare(): (a: string, b: string) => number {
  const { i18n } = useTranslation()
  return useMemo(() => new Intl.Collator(i18n.language, { sensitivity: 'base' }).compare, [i18n.language])
}
