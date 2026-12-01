import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import styles from './AuthPage.module.css'
import { LanguageSwitch } from './LanguageSwitch'

// The frame of the sign-in and sign-up pages: brand, language switch, title, content.
export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation('common')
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
