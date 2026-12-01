import { useTranslation } from 'react-i18next'
import { Card } from '@/shared/ui/Card'
import { Page } from '@/shared/ui/Page'
import type { MenuItem } from './layout/menu'

// A menu page that is not built yet (task 021). Replaced by the real page in its task.
export function ComingSoonPage({ item }: { item: MenuItem['key'] }) {
  const { t } = useTranslation('common')
  return (
    <Page title={t(`menu.${item}`)}>
      <Card>
        <p>{t('comingSoon')}</p>
      </Card>
    </Page>
  )
}
