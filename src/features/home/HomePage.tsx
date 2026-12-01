import { useTranslation } from 'react-i18next'
import { signOut } from '@/data/auth/auth'

// Placeholder until the Home cards arrive (P1-12, Phase 2). The sign-out button moves into
// the app shell's menu in P1-06; after sign-out the route guard shows the sign-in page.
export function HomePage() {
  const { t } = useTranslation(['home', 'common'])
  return (
    <main>
      <h1>{t('home:title')}</h1>
      <p>{t('home:subtitle')}</p>
      <button type="button" onClick={() => void signOut()}>
        {t('common:signOut')}
      </button>
    </main>
  )
}
