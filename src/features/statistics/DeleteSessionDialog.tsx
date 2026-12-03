import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { userErrorCodeOf } from '@/data/apiErrors'
import type { HistorySession } from '@/data/sessions/sessionsSchemas'
import { useSessionWrites } from '@/data/sessions/useSessions'
import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'
import { ErrorIcon } from '@/shared/ui/ErrorIcon'
import styles from './SessionHistory.module.css'
import { useDescribeSession } from './useDescribeSession'

// Confirming a delete (P2-07, #52; task 044). Focus starts on Cancel, so Enter right after
// opening never deletes. The statistics refresh after the delete (useSessionWrites).
export function DeleteSessionDialog({ session, onClose }: { session: HistorySession; onClose: () => void }) {
  const { t } = useTranslation('statistics')
  const { t: tCommon } = useTranslation('common')
  const { remove } = useSessionWrites()
  const describe = useDescribeSession()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const text = describe(session)

  function confirm() {
    setFailure(null)
    remove.mutate(session.id, {
      onSuccess: onClose,
      onError: (error) => {
        const code = userErrorCodeOf(error)
        setFailure(code ? tCommon(`apiErrors.${code}`) : t('history.form.failed'))
      },
    })
  }

  return (
    <Dialog open title={t('history.remove.title')} onClose={onClose} initialFocus={cancelRef}>
      <div className={styles.form}>
        <p>{t('history.remove.text', { when: text.when, time: text.studied })}</p>
        {failure && (
          <p className={styles.error} role="alert">
            <ErrorIcon />
            {failure}
          </p>
        )}
        <div className={styles.buttons}>
          <Button ref={cancelRef} variant="secondary" onClick={onClose}>
            {t('history.remove.cancel')}
          </Button>
          <Button disabled={remove.isPending} onClick={confirm}>
            {remove.isPending ? t('history.remove.deleting') : t('history.remove.confirm')}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
