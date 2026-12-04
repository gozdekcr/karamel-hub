import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { pendingInvite } from '@/data/rooms/pendingInvite'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import styles from './AuthPage.module.css'
import { LanguageSwitch } from './LanguageSwitch'

// The frame of the sign-in and sign-up pages: brand, language switch, title, content. With a
// pending room invite in this tab, a note says why to sign in (task 055, S1 (a)).
export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation('common')
  const { t: tAuth } = useTranslation('auth')
  const [invited] = useState(() => pendingInvite() !== null)
  return (
    <div className={styles.outer}>
      <main className={styles.panel}>
        <div className={styles.top}>
          <span className={styles.brand}>
            {t('brand.first')}
            <span className={styles.brandAccent}>{t('brand.second')}</span>
          </span>
          <LanguageSwitch />
        </div>
        <h1>{title}</h1>
        {invited && <p className={styles.notice}>{tAuth('inviteNotice')}</p>}
        {children}
      </main>
    </div>
  )
}

export function FormError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className={styles.formError}>
      <ErrorIcon />
      {children}
    </p>
  )
}
