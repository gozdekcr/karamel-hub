import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/Button'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import styles from './HomePage.module.css'

type Props = { state: 'loading' } | { state: 'failed'; retry: () => void }

// Inside a Home card while its data is loading or could not be loaded (UI_UX.md §5): the
// rest of Home, the timer card included, keeps working.
export function CardState(props: Props) {
  const { t } = useTranslation('home')
  if (props.state === 'loading') {
    return (
      <p role="status" className={styles.note}>
        {t('loading')}
      </p>
    )
  }
  return (
    <div className={styles.failed}>
      <p role="alert" className={styles.errorLine}>
        <ErrorIcon />
        {t('loadFailed')}
      </p>
      <div>
        <Button variant="secondary" onClick={props.retry}>
          {t('retry')}
        </Button>
      </div>
    </div>
  )
}
