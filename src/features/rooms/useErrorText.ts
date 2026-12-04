import { useTranslation } from 'react-i18next'
import { userErrorCodeOf } from '@/data/apiErrors'

/** A message for a failed rooms call: the code's text, or "Something went wrong". */
export function useRoomErrorText(): (error: unknown) => string {
  const { t } = useTranslation('rooms')
  const { t: tCommon } = useTranslation('common')
  return (error) => {
    const code = userErrorCodeOf(error)
    return code ? tCommon(`apiErrors.${code}`) : t('somethingWrong')
  }
}
