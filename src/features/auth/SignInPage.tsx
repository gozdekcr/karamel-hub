import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { signIn } from '@/data/auth/auth'
import { fieldErrors, signInSchema, type AuthErrorCode } from '@/data/auth/authSchemas'
import { Button } from '@/shared/ui/Button'
import styles from './AuthPage.module.css'
import { AuthPage, FormError } from './AuthPage'
import { TextField } from '@/shared/ui/TextField'
import { useErrorText } from './useErrorText'

type Field = 'email' | 'password'

// Sign-in with email and password (ADR-0033: the username is not a sign-in name). After a
// successful sign-in the route guard sends the user on (RequireGuest).
export function SignInPage() {
  const { t } = useTranslation('auth')
  const errorText = useErrorText()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Partial<Record<Field, AuthErrorCode>>>({})
  const [formError, setFormError] = useState<AuthErrorCode | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const parsed = signInSchema.safeParse({ email, password })
    if (!parsed.success) {
      setErrors(fieldErrors<Field>(parsed.error))
      return
    }
    setErrors({})
    setBusy(true)
    const failure = await signIn(parsed.data)
    setBusy(false)
    if (failure) setFormError(failure)
  }

  return (
    <AuthPage title={t('signIn.title')}>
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
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errorText(errors.password)}
        />
        {formError && <FormError>{errorText(formError)}</FormError>}
        <Button type="submit" fullWidth disabled={busy}>
          {t('signIn.submit')}
        </Button>
      </form>
      <p className={styles.switchLink}>
        {t('signIn.noAccount')} <Link to="/sign-up">{t('signIn.toSignUp')}</Link>
      </p>
    </AuthPage>
  )
}
