import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { browserTimezone, signUp } from '@/data/auth/auth'
import { useUsernameAvailability } from '@/data/auth/useUsernameAvailability'
import {
  fieldErrors,
  PASSWORD_MIN,
  signUpSchema,
  USERNAME_MAX,
  USERNAME_MIN,
  type AuthErrorCode,
} from '@/data/auth/authSchemas'
import { Button } from '@/shared/ui/Button'
import styles from './AuthPage.module.css'
import { AuthPage, FormError } from './AuthPage'
import { TextField } from '@/shared/ui/TextField'
import { useErrorText } from './useErrorText'

type Field = 'email' | 'password' | 'username'

// Sign-up with email, password and username (ADR-0033). Timezone and language come from the
// browser (#56). Email confirmation is off (ADR-0027), so the new user is signed in at once
// and the route guard sends them on; the first-login steps come in P5-01.
export function SignUpPage() {
  const { t, i18n } = useTranslation('auth')
  const errorText = useErrorText()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [errors, setErrors] = useState<Partial<Record<Field, AuthErrorCode>>>({})
  const [formError, setFormError] = useState<AuthErrorCode | null>(null)
  const [busy, setBusy] = useState(false)
  const availability = useUsernameAvailability(username)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const parsed = signUpSchema.safeParse({ email, password, username })
    if (!parsed.success) {
      setErrors(fieldErrors<Field>(parsed.error))
      return
    }
    if (availability === 'taken') {
      setErrors({ username: 'usernameTaken' })
      return
    }
    setErrors({})
    setBusy(true)
    const failure = await signUp(parsed.data, {
      timezone: browserTimezone(),
      language: i18n.resolvedLanguage ?? 'en',
    })
    setBusy(false)
    if (failure === 'usernameTaken') setErrors({ username: failure })
    else if (failure === 'emailTaken') setErrors({ email: failure })
    else if (failure) setFormError(failure)
  }

  const usernameStatus =
    availability === 'idle' || availability === 'current' || errors.username
      ? undefined
      : t(`usernameStatus.${availability}`)

  return (
    <AuthPage title={t('signUp.title')}>
      <form noValidate className={styles.form} onSubmit={(event) => void onSubmit(event)}>
        <TextField
          id="email"
          label={t('fields.email')}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errorText(errors.email)}
        />
        <TextField
          id="password"
          label={t('fields.password')}
          type="password"
          autoComplete="new-password"
          hint={t('fields.passwordHint', { min: PASSWORD_MIN })}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errorText(errors.password)}
        />
        <TextField
          id="username"
          label={t('fields.username')}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          hint={t('fields.usernameHint', { min: USERNAME_MIN, max: USERNAME_MAX })}
          value={username}
          onChange={(event) => {
            setUsername(event.target.value)
            setErrors((current) => ({ ...current, username: undefined }))
          }}
          status={usernameStatus}
          error={errorText(errors.username)}
        />
        {formError && <FormError>{errorText(formError)}</FormError>}
        <Button type="submit" fullWidth disabled={busy}>
          {t('signUp.submit')}
        </Button>
      </form>
      <p className={styles.switchLink}>
        {t('signUp.haveAccount')} <Link to="/sign-in">{t('signUp.toSignIn')}</Link>
      </p>
    </AuthPage>
  )
}
