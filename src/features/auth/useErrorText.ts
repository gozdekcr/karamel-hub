import { useTranslation } from 'react-i18next'
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  USERNAME_MAX,
  USERNAME_MIN,
  type AuthErrorCode,
} from '@/data/auth/authSchemas'

/** Turns an error code into translated text with the right limits filled in. */
export function useErrorText() {
  const { t } = useTranslation('auth')
  return (code: AuthErrorCode | undefined): string | undefined => {
    if (!code) return undefined
    const limits = code.startsWith('password')
      ? { min: PASSWORD_MIN, max: PASSWORD_MAX }
      : { min: USERNAME_MIN, max: USERNAME_MAX }
    return t(`errors.${code}`, limits)
  }
}
