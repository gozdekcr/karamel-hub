import { useTranslation } from 'react-i18next'
import { Card } from '@/shared/ui/Card'
import { Page } from '@/shared/ui/Page'

// Placeholder until the Home cards arrive (timer card P1-12; goals, rooms, tasks, calendar
// and achievements in later phases; docs/design/home-mockup.dc.html). Sign-out is in the
// menu (P1-06).
export function HomePage() {
  const { t } = useTranslation('home')
  return (
    <Page title={t('title')} subtitle={t('subtitle')}>
      <Card title={t('emptyTitle')}>
        <p>{t('emptyText')}</p>
      </Card>
    </Page>
  )
}
